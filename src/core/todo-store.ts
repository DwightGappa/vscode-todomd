import * as fs from 'fs';
import * as vscode from 'vscode';
import * as path from 'path';
import { TaskItem } from './task-item';
import { ConfigStore } from './config';
import { TodoParser } from './parser';

export interface TodoStore {
    readonly tasks: TaskItem[];
    readonly config: ConfigStore;
    readonly onDidChangeTasks: vscode.Event<void>;
    refresh(): void;
    getAllTags(): string[];
    getTasksByTag(tag: string): TaskItem[];
    getAllProjects(): string[];
    getTasksByProject(project: string): TaskItem[];
    getAllContexts(): string[];
    getTasksByContext(context: string): TaskItem[];
    getUniqueMetadata(): { contexts: string[], projects: string[], tags: string[] };
}

/**
 * Store class responsible for managing the state of todo tasks.
 * Handles task parsing and data retrieval.
 */
export class Todo implements TodoStore {
    private _tasks: TaskItem[] = [];
    private _config: ConfigStore;

    private _onDidChangeTasks: vscode.EventEmitter<void> = new vscode.EventEmitter<void>();
    /** Event fired when the tasks list is updated. */
    public readonly onDidChangeTasks: vscode.Event<void> = this._onDidChangeTasks.event;

    constructor(config: ConfigStore) {
        this._config = config;
        this.refresh();
    }

    /**
     * Gets the current list of tasks.
     */
    public get tasks(): TaskItem[] {
        return this._tasks;
    }

    public get config(): ConfigStore {
        return this._config;
    }

    /**
     * Reloads tasks from the todo file.
     */
    public refresh(): void {
        if (!this._config) {
            return;
        }

        if (!vscode.workspace.workspaceFolders) {
            this._tasks = [];
            this._onDidChangeTasks.fire();
            return;
        }

        const workspaceRoot = vscode.workspace.workspaceFolders[0].uri.fsPath;
        const todoPath = path.join(workspaceRoot, this._config.todoFile);

        try {
            // Priority: Open Document (Dirty or not) -> File System
            const openDoc = vscode.workspace.textDocuments.find(d => d.uri.fsPath.toLowerCase() === todoPath.toLowerCase());

            let fileContent = '';
            if (openDoc) {
                fileContent = openDoc.getText();
            } else if (fs.existsSync(todoPath)) {
                fileContent = fs.readFileSync(todoPath, 'utf-8');
            } else {
                this._tasks = [];
                this._onDidChangeTasks.fire();
                return;
            }

            const tabSize = vscode.workspace.getConfiguration('editor').get<number>('tabSize', 4);
            const parser = new TodoParser(this._config);
            this._tasks = parser.parse(fileContent, tabSize);
            this._onDidChangeTasks.fire();
        } catch (error) {
            console.error(error);
            this._tasks = [];
            this._onDidChangeTasks.fire();
        }
    }

    /**
     * Gets all unique tags found in the tasks.
     */
    public getAllTags(): string[] {
        return this.getUniqueMetadata().tags;
    }

    /**
     * Returns a flat list of tasks that contain the specified tag.
     */
    public getTasksByTag(tag: string): TaskItem[] {
        const results: TaskItem[] = [];
        const traverse = (tasks: TaskItem[]) => {
            tasks.forEach(t => {
                if (t.tags.includes(tag)) {
                    results.push(t);
                }
                traverse(t.children);
            });
        };
        traverse(this._tasks);
        return results;
    }

    /**
     * Gets all unique projects found in the tasks.
     */
    public getAllProjects(): string[] {
        return this.getUniqueMetadata().projects;
    }

    /**
     * Returns a flat list of tasks that contain the specified project.
     */
    public getTasksByProject(project: string): TaskItem[] {
        const results: TaskItem[] = [];
        const traverse = (tasks: TaskItem[]) => {
            tasks.forEach(t => {
                if (t.projects.includes(project)) {
                    results.push(t);
                }
                traverse(t.children);
            });
        };
        traverse(this._tasks);
        return results;
    }

    /**
     * Gets all unique contexts found in the tasks.
     */
    public getAllContexts(): string[] {
        return this.getUniqueMetadata().contexts;
    }

    /**
     * Returns a flat list of tasks that contain the specified context.
     */
    public getTasksByContext(context: string): TaskItem[] {
        const results: TaskItem[] = [];
        const traverse = (tasks: TaskItem[]) => {
            tasks.forEach(t => {
                if (t.contexts.includes(context)) {
                    results.push(t);
                }
                traverse(t.children);
            });
        };
        traverse(this._tasks);
        return results;
    }

    /**
     * Aggregates all unique metadata (contexts, projects, tags) from tasks.
     */
    public getUniqueMetadata(): { contexts: string[], projects: string[], tags: string[] } {
        const contexts = new Set<string>();
        const projects = new Set<string>();
        const tags = new Set<string>();

        const traverse = (tasks: TaskItem[]) => {
            tasks.forEach(t => {
                t.contexts.forEach(c => contexts.add(c));
                t.projects.forEach(p => projects.add(p));
                t.tags.forEach(g => tags.add(g));
                traverse(t.children);
            });
        };
        traverse(this._tasks);

        return {
            contexts: Array.from(contexts).sort(),
            projects: Array.from(projects).sort(),
            tags: Array.from(tags).sort()
        };
    }
}
