import * as vscode from 'vscode';
import { TodoService } from '../core/todo-service';
import { Todo } from '../core/todo-store';
import { formatDate, getTomorrow, getThisFriday, getNextWeek, getNextFriday, getEndOfMonth, getSecondSaturdayOfNextMonth } from '../shared/utils';

import { ConfigStore } from '../core/config';

export function registerEditorCommands(context: vscode.ExtensionContext, todoService: TodoService, todo: Todo, config: ConfigStore) {
    context.subscriptions.push(
        vscode.commands.registerCommand('todomd.toggle', () => toggleTask(todoService, config)),
        vscode.commands.registerCommand('todomd.setPriority', () => setPriority(todoService, config)),
        vscode.commands.registerCommand('todomd.setDue', () => setDueDate(todoService, config)),
        vscode.commands.registerCommand('todomd.setContext', () => addMetadata(todo, todoService, 'context', '@', config)),
        vscode.commands.registerCommand('todomd.setProject', () => addMetadata(todo, todoService, 'project', '+', config)),
        vscode.commands.registerCommand('todomd.setTag', () => addMetadata(todo, todoService, 'tag', '#', config))
    );
}

/**
 * Checks if the active editor is a todo file.
 * @param editor The editor to check.
 * @param config The configuration.
 * @returns True if the editor is a todo file, false otherwise.
 */
function isTodoFile(editor: vscode.TextEditor, config: ConfigStore): boolean {
    const normalizedFileName = editor.document.fileName.replace(/\\/g, '/');
    const normalizedConfigPath = config.todoFile.replace(/\\/g, '/');
    return normalizedFileName.endsWith('/' + normalizedConfigPath) || normalizedFileName === normalizedConfigPath;
}

/**
 * Toggles the task at the current cursor position.
 * @param todoService The todo service.
 * @param config The configuration.
 */
export async function toggleTask(todoService: TodoService, config: ConfigStore) {
    try {
        const editor = vscode.window.activeTextEditor;
        if (!editor || !isTodoFile(editor, config)) return;
        await todoService.toggleTask(editor);
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to toggle task: ${error instanceof Error ? error.message : String(error)}`);
    }
}

/**
 * Sets the priority of the task at the current cursor position.
 * @param todoService The todo service.
 * @param config The configuration.
 */
export async function setPriority(todoService: TodoService, config: ConfigStore) {
    try {
        const editor = vscode.window.activeTextEditor;
        if (!editor || !isTodoFile(editor, config)) return;

        const priorities = Array.from({ length: 26 }, (_, i) => `(${String.fromCharCode(65 + i)})`);
        const selected = await vscode.window.showQuickPick(['(None)', ...priorities], {
            placeHolder: 'Select Priority'
        });

        if (!selected) return;

        const priority = selected === '(None)' ? '' : selected;
        await todoService.setPriority(editor, priority);
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to set priority: ${error instanceof Error ? error.message : String(error)}`);
    }
}

/**
 * Sets the due date of the task at the current cursor position.
 * @param todoService The todo service.
 * @param config The configuration.
 */
export async function setDueDate(todoService: TodoService, config: ConfigStore) {
    try {
        const editor = vscode.window.activeTextEditor;
        if (!editor || !isTodoFile(editor, config)) return;

        const { current, today } = todoService.getTaskDate(editor);
        const now = new Date();
        const tomorrow = getTomorrow(now);
        const thisFriday = getThisFriday(now);
        const nextWeek = getNextWeek(now);
        const nextFriday = getNextFriday(now);
        const endOfMonth = getEndOfMonth(now);
        const secondSatNextMonth = getSecondSaturdayOfNextMonth(now);
        const items: vscode.QuickPickItem[] = [
            { label: '$(calendar) Today', description: today, detail: 'Due today' },
            { label: '$(calendar) Tomorrow', description: formatDate(tomorrow), detail: 'Due tomorrow' },
            { label: '$(calendar) This Friday', description: formatDate(thisFriday), detail: 'Weekend' },
            { label: '$(calendar) Next Week', description: formatDate(nextWeek), detail: '+7 days' },
            { label: '$(calendar) Next Weekend', description: formatDate(nextFriday), detail: 'Next Friday' },
            { label: '$(calendar) End of Month', description: formatDate(endOfMonth), detail: 'Last day of month' },
            { label: '$(calendar) 2nd Sat of Next Month', description: formatDate(secondSatNextMonth), detail: 'Community day?' },
            { label: '$(close) Remove Due Date', description: '', detail: 'Clear due date' },
            { label: '$(pencil) Custom', description: '', detail: 'Enter manually' }
        ];
        const selected = await vscode.window.showQuickPick(items, { placeHolder: 'Select Due Date' });

        if (!selected) return;

        let input = selected.description;
        if (selected.label === '$(pencil) Custom') {
            input = await vscode.window.showInputBox({
                placeHolder: 'YYYY-MM-DD',
                value: current || today,
                prompt: 'Set Due Date (YYYY-MM-DD)'
            });
        }

        if (input === undefined) return; // Cancelled

        await todoService.setDueDate(editor, input || '');
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to set due date: ${error instanceof Error ? error.message : String(error)}`);
    }
}

/**
 * Adds metadata to the task at the current cursor position.
 * @param store The todo store.
 * @param editorService The editor service.
 * @param type The type of metadata to add.
 * @param prefix The prefix for the metadata.
 * @param config The configuration.
 */
export async function addMetadata(store: Todo, editorService: TodoService, type: 'context' | 'project' | 'tag', prefix: string, config: ConfigStore) {
    try {
        const editor = vscode.window.activeTextEditor;
        if (!editor || !isTodoFile(editor, config)) return;

        interface MetadataPickItem extends vscode.QuickPickItem {
            value?: string;
            type: 'item' | 'new' | 'separator';
        }

        const metadata = store.getUniqueMetadata();
        let items: string[] = [];
        let icon = '$(tag)';

        if (type === 'context') {
            items = metadata.contexts;
            icon = '$(mention)';
        }
        if (type === 'project') {
            items = metadata.projects;
            icon = '$(project)';
        }
        if (type === 'tag') {
            items = metadata.tags;
            icon = '$(tag)';
        }

        const quickPickItems: MetadataPickItem[] = [
            // Add new
            { label: '$(add) New', description: `Add new ${type}`, type: 'new' },
            { label: '', kind: vscode.QuickPickItemKind.Separator, type: 'separator' },
            // Existing data
            ...items.map(label => ({ label: `${icon} ${label}`, value: label, type: 'item' } as MetadataPickItem))
        ];

        const selected = await vscode.window.showQuickPick(quickPickItems, {
            // searchbar placeholder
            placeHolder: `Select ${type}`
        });

        if (!selected) return;

        let value = selected.value;

        // Add new
        if (selected.type === 'new') {
            const input = await vscode.window.showInputBox({ prompt: `Enter new ${type} name` });
            if (!input) return;
            value = input;
        }

        if (value) {
            await editorService.addMetadata(editor, prefix, value);
        }
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to set ${type}: ${error instanceof Error ? error.message : String(error)}`);
    }
}
