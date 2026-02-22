import * as vscode from 'vscode';
import * as path from 'path';
import { TodoStore } from '../core/todo-store';
import { TaskTreeItem } from './task-tree-item';
import { TaskItem } from '../core/task-item';
import { TodoService } from '../core/todo-service';
import { ConfigStore } from '../core/config';

/**
 * MetadataView abstract class
 */
export abstract class MetadataView implements vscode.TreeDataProvider<MetadataTreeItem | TaskTreeItem>, vscode.Disposable {
    private _onDidChangeTreeData: vscode.EventEmitter<MetadataTreeItem | TaskTreeItem | undefined | null | void> = new vscode.EventEmitter<MetadataTreeItem | TaskTreeItem | undefined | null | void>();
    readonly onDidChangeTreeData: vscode.Event<MetadataTreeItem | TaskTreeItem | undefined | null | void> = this._onDidChangeTreeData.event;
    private treeView: vscode.TreeView<MetadataTreeItem | TaskTreeItem>;

    constructor(
        protected context: vscode.ExtensionContext,
        protected store: TodoStore,
        protected editor: TodoService,
        protected config: ConfigStore,
        viewId: string
    ) {
        this.treeView = vscode.window.createTreeView(viewId, {
            treeDataProvider: this,
            manageCheckboxStateManually: true,
            showCollapseAll: true
        });

        this.context.subscriptions.push(this.treeView);
        this.context.subscriptions.push(this.store.onDidChangeTasks(() => this.refresh()));

        this.registerEvents();
    }

    public dispose() {
        this.treeView.dispose();
    }

    public refresh(): void {
        this._onDidChangeTreeData.fire();
    }

    public async expandAll() {
        const roots = await this.getChildren();
        if (roots) {
            for (const root of roots) {
                if (root instanceof MetadataTreeItem) {
                    try {
                        await this.treeView.reveal(root, { expand: true });
                    } catch (e) {
                        console.error(`Failed to reveal item: ${root.name}`, e);
                    }
                }
            }
        }
    }

    public async rename(item: MetadataTreeItem) {
        if (!item || !(item instanceof MetadataTreeItem)) {
            return;
        }

        const newName = await vscode.window.showInputBox({
            prompt: `Enter new name (without prefix)`,
            value: item.name
        });

        if (!newName || newName === item.name) {
            return;
        }

        try {
            const success = await this.editor.renameMetadata(item.name, newName, this.getPrefixes());
            if (!success) {
                vscode.window.showErrorMessage(`Failed to rename.`);
            }
        } catch (e) {
            vscode.window.showErrorMessage(`Failed to open todo file for renaming.`);
        }
    }

    private registerEvents() {
        this.context.subscriptions.push(
            this.treeView.onDidChangeCheckboxState(async (event) => {
                const activeEditor = vscode.window.activeTextEditor;
                let targetEditor = activeEditor;

                if (vscode.workspace.workspaceFolders) {
                    const todoUri = vscode.Uri.file(path.join(vscode.workspace.workspaceFolders[0].uri.fsPath, this.config.todoFile));
                    if (!targetEditor || targetEditor.document.uri.fsPath.toLowerCase() !== todoUri.fsPath.toLowerCase()) {
                        const doc = await vscode.workspace.openTextDocument(todoUri);
                        targetEditor = await vscode.window.showTextDocument(doc, { preserveFocus: true, preview: false });
                    }
                }

                if (targetEditor) {
                    for (const [item, state] of event.items) {
                        if (item instanceof TaskTreeItem) {
                            if (state === vscode.TreeItemCheckboxState.Checked) {
                                await this.editor.closeTask(targetEditor, item.task.lineIndex);
                            } else {
                                await this.editor.openTask(targetEditor, item.task.lineIndex);
                            }
                        }
                    }
                }
            })
        );
    }

    getTreeItem(element: MetadataTreeItem | TaskTreeItem): vscode.TreeItem {
        return element;
    }

    getChildren(element?: MetadataTreeItem | TaskTreeItem): vscode.ProviderResult<(MetadataTreeItem | TaskTreeItem)[]> {
        if (!element) {
            const list = this.getMetadataList();
            return list.map(name => {
                const tasks = this.getTasksByMetadata(name);
                return new MetadataTreeItem(name, tasks.length, this.getIconName(), this.getContextValue());
            });
        } else if (element instanceof MetadataTreeItem) {
            return this.getTasksByMetadata(element.name).map(task => {
                const workspaceRoot = vscode.workspace.workspaceFolders ? vscode.workspace.workspaceFolders[0].uri.fsPath : '';
                const todoPath = path.join(workspaceRoot, this.config.todoFile);
                const item = new TaskTreeItem(task, todoPath, this.config);
                item.collapsibleState = vscode.TreeItemCollapsibleState.None;
                return item;
            });
        } else {
            return [];
        }
    }

    getParent(element: MetadataTreeItem | TaskTreeItem): vscode.ProviderResult<MetadataTreeItem | TaskTreeItem> {
        if (element instanceof MetadataTreeItem) {
            return null;
        }
        return null;
    }

    protected abstract getMetadataList(): string[];
    protected abstract getTasksByMetadata(name: string): TaskItem[];
    protected abstract getPrefixes(): string[];
    protected abstract getIconName(): string;
    protected abstract getContextValue(): string;
}

export class MetadataTreeItem extends vscode.TreeItem {
    constructor(
        public readonly name: string,
        public readonly count: number,
        iconName: string,
        contextValueName: string
    ) {
        super(name, vscode.TreeItemCollapsibleState.Collapsed);
        this.description = String(count);
        this.id = `${contextValueName}:${name}`;
        this.contextValue = contextValueName;
        this.iconPath = new vscode.ThemeIcon(iconName);
    }
}
