import * as vscode from 'vscode';
import { TASK_LINE_PATTERN } from '../shared/constants';

/**
 * Registers event listeners for editor events.
 * @param context The extension context.
 */
export function registerEditorEvents(context: vscode.ExtensionContext) {
    context.subscriptions.push(
        vscode.window.onDidChangeTextEditorSelection(e => updateContextKey(e.textEditor)),
        vscode.window.onDidChangeActiveTextEditor(e => updateContextKey(e))
    );
    // Update context key for the currently active editor
    updateContextKey(vscode.window.activeTextEditor);
}

/**
 * Updates the 'todomd.isTaskLine' context key based on the current selection.
 * @param editor The editor to update the context key for.
 */
function updateContextKey(editor: vscode.TextEditor | undefined) {
    if (!editor || editor.document.languageId !== 'markdown') {
        vscode.commands.executeCommand('setContext', 'todomd.isTaskLine', false);
        return;
    }
    const line = editor.document.lineAt(editor.selection.active.line);
    const isTask = TASK_LINE_PATTERN.test(line.text);
    vscode.commands.executeCommand('setContext', 'todomd.isTaskLine', isTask);
}
