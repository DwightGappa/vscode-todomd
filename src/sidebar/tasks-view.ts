import * as vscode from 'vscode';
import * as path from 'path';
import { ConfigStore } from '../core/config';
import { TodoStore } from '../core/todo-store';
import { TodoService } from '../core/todo-service';
import { TagFilter, Filter, CompositeFilter } from '../core/filter';
import { SortType, Sorter, DefaultSorter, SorterFactory } from '../core/sorter';
import { TaskTreeItem } from './task-tree-item';
import { TaskItem } from '../core/task-item';

export class TasksView implements vscode.TreeDataProvider<TaskTreeItem>, vscode.Disposable {
    private _onDidChangeTreeData: vscode.EventEmitter<TaskTreeItem | undefined | null | void> = new vscode.EventEmitter<TaskTreeItem | undefined | null | void>();
    readonly onDidChangeTreeData: vscode.Event<TaskTreeItem | undefined | null | void> = this._onDidChangeTreeData.event;
    private treeView: vscode.TreeView<any>;

    // View State
    private _sortType: SortType = 'None';
    private isFlat: boolean = false;
    private sorter: Sorter = new DefaultSorter();
    private filter: CompositeFilter = new CompositeFilter();
    private currentSingleFilter: Filter | undefined;

    constructor(
        private context: vscode.ExtensionContext,
        private config: ConfigStore,
        private store: TodoStore,
        private editor: TodoService
    ) {
        this.treeView = vscode.window.createTreeView('todomd.treeView', {
            treeDataProvider: this,
            manageCheckboxStateManually: true
        });

        // Internal subscriptions
        this.context.subscriptions.push(this.treeView);
        this.context.subscriptions.push(this.store.onDidChangeTasks(() => this.refresh()));

        this.registerEvents();
        this.registerCommands();
    }

    public dispose() {
        this.treeView.dispose();
    }

    /**
     * Refreshes the tree view.
     */
    public refresh(): void {
        this._onDidChangeTreeData.fire();
    }

    /**
     * Gets the current sort type.
     */
    public get sortType(): SortType {
        return this._sortType;
    }

    public get provider() {
        return this;
    }

    private registerCommands() {
        this.context.subscriptions.push(
            // View
            vscode.commands.registerCommand('todomd.view.toggleFlat', () => this.toggleFlat()),
            // Sort
            vscode.commands.registerCommand('todomd.view.sort.none', () => this.updateSort('None')),
            vscode.commands.registerCommand('todomd.view.sort.priority', () => this.updateSort('Priority')),
            vscode.commands.registerCommand('todomd.view.sort.dueDate', () => this.updateSort('DueDate')),
            // Filter
            vscode.commands.registerCommand('todomd.view.filter.tag', async () => {
                const tags = this.store.getAllTags();
                if (tags.length === 0) {
                    vscode.window.showInformationMessage('No tags found in the current todo file.');
                    return;
                }

                const items = tags.map(tag => ({
                    label: `$(tag) ${tag}`,
                    tag: tag
                }));

                const selected = await vscode.window.showQuickPick(items, {
                    placeHolder: 'Select a tag to filter by'
                });

                if (selected) {
                    this.setFilter(new TagFilter(selected.tag));
                    this.updateViewDescription();
                }
            }),
            vscode.commands.registerCommand('todomd.view.filter.clear', () => {
                this.clearFilter();
                this.updateViewDescription();
            })
        );
    }

    private registerEvents() {
        this.context.subscriptions.push(
            this.treeView.onDidChangeCheckboxState(async (event) => {
                const editor = vscode.window.activeTextEditor;
                let targetEditor = editor;

                // Ensure the correct doc is open
                if (vscode.workspace.workspaceFolders) {
                    const todoUri = vscode.Uri.file(path.join(vscode.workspace.workspaceFolders[0].uri.fsPath, this.config.todoFile));

                    if (!targetEditor || targetEditor.document.uri.fsPath.toLowerCase() !== todoUri.fsPath.toLowerCase()) {
                        const doc = await vscode.workspace.openTextDocument(todoUri);
                        targetEditor = await vscode.window.showTextDocument(doc, { preserveFocus: true, preview: false });
                    }
                }

                if (targetEditor) {
                    for (const [item, state] of event.items) {
                        if (state === vscode.TreeItemCheckboxState.Checked) {
                            await this.editor.closeTask(targetEditor, item.task.lineIndex);
                        } else {
                            await this.editor.openTask(targetEditor, item.task.lineIndex);
                        }
                    }
                }
            })
        );
    }

    /**
     * Toggles between Flat View (List) and Tree View (Hierarchy).
     */
    public toggleFlat() {
        this.isFlat = !this.isFlat;
        this.updateViewDescription();
        this.refresh();
    }

    /**
     * Updates the sort type. If the same type is selected, it toggles to 'None'.
     * @param type The sort type to apply.
     */
    public updateSort(type: SortType) {
        const current = this.sortType;
        const newType = (current === type && type !== 'None') ? 'None' : type;

        this.setSortType(newType);
        this.updateViewDescription();
    }

    /**
     * Sets the sort type explicitly.
     * @param type The sort type to set.
     */
    public setSortType(type: SortType) {
        this._sortType = type;
        this.sorter = SorterFactory.create(type);
        this.refresh();
    }

    /**
     * Sets a filter to the view.
     * @param filter The filter to apply.
     */
    public setFilter(filter: Filter) {
        this.filter.clear();
        this.currentSingleFilter = filter;
        try {
            this.filter.add(filter);
        } catch (e) { }
        this.refresh();
    }

    /**
     * Clears the current filter.
     */
    public clearFilter() {
        this.filter.clear();
        this.currentSingleFilter = undefined;
        this.refresh();
    }

    /**
     * Gets the currently active single filter (if any).
     */
    public getFilter(): Filter | undefined {
        if (this.filter.isEmpty()) {
            return undefined;
        }
        return this.currentSingleFilter;
    }

    /**
     * Updates the TreeView description to show current state (Sort/Filter/Flat).
     */
    public updateViewDescription() {
        const parts: string[] = [];

        // View Mode
        if (this.isFlat) {
            parts.push('Flat');
        }

        // Sort
        const sortType = this.sortType;
        if (sortType !== 'None') {
            parts.push(`Sort: ${sortType}`);
        }

        // Filter
        const filter = this.getFilter();
        if (filter) {
            if (filter instanceof TagFilter) {
                parts.push(`Filter: ${filter.tag}`);
            } else {
                parts.push(`Filter: Active`);
            }
        }

        this.treeView.description = parts.join(' | ');
    }

    getTreeItem(element: TaskTreeItem): vscode.TreeItem {
        return element;
    }

    getChildren(element?: TaskTreeItem): Thenable<TaskTreeItem[]> {
        if (!vscode.workspace.workspaceFolders) {
            return Promise.resolve([]);
        }

        const workspaceRoot = vscode.workspace.workspaceFolders[0].uri.fsPath;
        const todoPath = path.join(workspaceRoot, this.config.todoFile);

        let tasks: TaskItem[] = [];

        if (this.isFlat) {
            // Flat Mode: Flatten all tasks
            if (element) {
                return Promise.resolve([]);
            } else {
                tasks = this.flattenTasks(this.store.tasks);
            }
        } else {
            // Tree Mode
            if (element) {
                tasks = [...element.task.children];
            } else {
                tasks = [...this.store.tasks];
            }
        }

        // Filter Logic
        if (!this.filter.isEmpty()) {
            tasks = this.filterTasks(tasks);
        }

        // Sort
        tasks.sort((a, b) => this.sorter.compare(a, b));

        const items = tasks.map(task => {
            const item = new TaskTreeItem(
                task,
                todoPath,
                this.config
            );
            // In Flat Mode, disable collapsibility to enforce flat look
            if (this.isFlat) {
                item.collapsibleState = vscode.TreeItemCollapsibleState.None;
            }
            return item;
        });

        return Promise.resolve(items);
    }

    /**
     * Recursively flattens the task hierarchy into a single array.
     */
    private flattenTasks(tasks: TaskItem[]): TaskItem[] {
        const flattened: TaskItem[] = [];
        for (const task of tasks) {
            flattened.push(task);
            if (task.children.length > 0) {
                flattened.push(...this.flattenTasks(task.children));
            }
        }
        return flattened;
    }

    /**
     * Filters a list of tasks based on the current active filter.
     */
    private filterTasks(tasks: TaskItem[]): TaskItem[] {
        const visibleTasks: TaskItem[] = [];

        for (const task of tasks) {
            if (this.shouldShow(task)) {
                visibleTasks.push(task);
            }
        }
        return visibleTasks;
    }

    /**
     * Determines if a task should be shown.
     * Recursively checks children to ensure parents of matching children are also shown (in Tree Mode).
     */
    private shouldShow(task: TaskItem): boolean {
        // 1. Check Self
        if (this.filter.shouldInclude(task)) {
            return true;
        }
        // 2. Check Children (Recursive)
        if (task.children && task.children.length > 0) {
            return task.children.some(child => this.shouldShow(child));
        }
        return false;
    }
}
