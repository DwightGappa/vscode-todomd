import * as vscode from 'vscode';
import { Config } from './core/config';
import { TodoService } from './core/todo-service';
import { Todo } from './core/todo-store';
import { setupDecorator } from './editor/decorator';
import { setupCompletion } from './editor/completion';
import { registerEditorCommands } from './editor/commands';
import { registerEditorEvents } from './editor/events';
import { registerFileWatcher as setupFileWatcher } from './core/watcher';
import { TasksView } from './sidebar/tasks-view';
import { TagsView } from './sidebar/tags-view';
import { ProjectsView } from './sidebar/projects-view';
import { ContextsView } from './sidebar/contexts-view';

/**
 * Activates the extension.
 */
export function activate(context: vscode.ExtensionContext) {
    const configStore = new Config();
    const todoStore = new Todo(configStore);
    const todoService = new TodoService(configStore);

    // Editor setup
    registerEditorEvents(context);
    registerEditorCommands(context, todoService, todoStore, configStore);
    // Decorator setup
    setupDecorator(context, configStore);
    // Completion setup
    setupCompletion(context, todoStore);
    // Todo file watcher setup
    setupFileWatcher(context, configStore, todoStore);
    // Sidebar setup
    new TasksView(context, configStore, todoStore, todoService);
    new TagsView(context, todoStore, todoService, configStore);
    new ProjectsView(context, todoStore, todoService, configStore);
    new ContextsView(context, todoStore, todoService, configStore);
}

export function deactivate() { }
