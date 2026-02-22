import * as vscode from 'vscode';
import { TodoStore } from '../core/todo-store';
import { TaskItem } from '../core/task-item';
import { TodoService } from '../core/todo-service';
import { ConfigStore } from '../core/config';
import { MetadataView, MetadataTreeItem } from './metadata-view';

/**
 * Contexts Tree View implementation.
 */
export class ContextsView extends MetadataView {
    constructor(
        context: vscode.ExtensionContext,
        store: TodoStore,
        editor: TodoService,
        config: ConfigStore
    ) {
        super(context, store, editor, config, 'todomd.contextsView');
        this.registerCommands();
    }

    private registerCommands() {
        this.context.subscriptions.push(
            vscode.commands.registerCommand('todomd.view.contexts.expandAll', () => this.expandAll()),
            vscode.commands.registerCommand('todomd.renameContext', async (item: MetadataTreeItem) => this.rename(item))
        );
    }

    protected getMetadataList(): string[] {
        return this.store.getAllContexts();
    }

    protected getTasksByMetadata(name: string): TaskItem[] {
        return this.store.getTasksByContext(name);
    }

    protected getPrefixes(): string[] {
        return ['@'];
    }

    protected getIconName(): string {
        return 'mention';
    }

    protected getContextValue(): string {
        return 'context';
    }
}
