import * as vscode from 'vscode';
import { TodoStore } from '../core/todo-store';
import { TaskItem } from '../core/task-item';
import { TodoService } from '../core/todo-service';
import { ConfigStore } from '../core/config';
import { MetadataView, MetadataTreeItem } from './metadata-view';

/**
 * Tags Tree View implementation.
 */
export class TagsView extends MetadataView {
    constructor(
        context: vscode.ExtensionContext,
        store: TodoStore,
        editor: TodoService,
        config: ConfigStore
    ) {
        // Pass 'todomd.tagsView' as the viewId for the extension
        super(context, store, editor, config, 'todomd.tagsView');
        this.registerCommands();
    }

    private registerCommands() {
        this.context.subscriptions.push(
            vscode.commands.registerCommand('todomd.view.tags.expandAll', () => this.expandAll()),
            vscode.commands.registerCommand('todomd.renameTag', async (item: MetadataTreeItem) => this.rename(item))
        );
    }

    protected getMetadataList(): string[] {
        return this.store.getAllTags();
    }

    protected getTasksByMetadata(name: string): TaskItem[] {
        return this.store.getTasksByTag(name);
    }

    protected getPrefixes(): string[] {
        return ['#', 'tag:'];
    }

    protected getIconName(): string {
        return 'tag';
    }

    protected getContextValue(): string {
        return 'tag';
    }
}


