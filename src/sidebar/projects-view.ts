import * as vscode from 'vscode';
import { TodoStore } from '../core/todo-store';
import { TaskItem } from '../core/task-item';
import { TodoService } from '../core/todo-service';
import { ConfigStore } from '../core/config';
import { MetadataView, MetadataTreeItem } from './metadata-view';

/**
 * Projects Tree View implementation.
 */
export class ProjectsView extends MetadataView {
    constructor(
        context: vscode.ExtensionContext,
        store: TodoStore,
        editor: TodoService,
        config: ConfigStore
    ) {
        super(context, store, editor, config, 'todomd.projectsView');
        this.registerCommands();
    }

    private registerCommands() {
        this.context.subscriptions.push(
            vscode.commands.registerCommand('todomd.view.projects.expandAll', () => this.expandAll()),
            vscode.commands.registerCommand('todomd.renameProject', async (item: MetadataTreeItem) => this.rename(item))
        );
    }

    protected getMetadataList(): string[] {
        return this.store.getAllProjects();
    }

    protected getTasksByMetadata(name: string): TaskItem[] {
        return this.store.getTasksByProject(name);
    }

    protected getPrefixes(): string[] {
        return ['+'];
    }

    protected getIconName(): string {
        return 'repo';
    }

    protected getContextValue(): string {
        return 'project';
    }
}
