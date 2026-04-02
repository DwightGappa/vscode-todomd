import * as vscode from 'vscode';
import * as path from 'path';
import { TaskItem } from './task-item';
import { ConfigStore } from './config';
import { TodoStore } from './todo-store';
import { TaskParser, TodoParser } from './parser';
import { getTodayDateString } from '../shared/utils';
import { TASK_LINE_PATTERN, COMPLETED_TASK_PATTERN } from '../shared/constants';

/**
 * Service class responsible for editing operations on todo tasks.
 * Handles toggling, closing, and opening tasks in the editor.
 */
export class TodoService {
    constructor(private _config: ConfigStore) {
    }

    /**
     * Toggles the completion status of a task at the specified line.
     * 
     * @param editor The active text editor.
     * @param targetLine Optional line number to toggle. If omitted, uses the cursor position.
     */
    public async toggleTask(editor: vscode.TextEditor, targetLine?: number): Promise<void> {
        if (targetLine !== undefined) {
            await this.toggleSingleLine(editor, targetLine);
            return;
        }

        const selection = editor.selection;
        if (selection.isEmpty) {
            await this.toggleSingleLine(editor, selection.active.line);
            return;
        }

        // Multi-line selection
        const startLine = selection.start.line;
        const endLine = selection.end.line;
        const linesToToggle: number[] = [];

        // 1. Analyze selection: Check if ANY task is incomplete
        let hasIncomplete = false;
        for (let i = startLine; i <= endLine; i++) {
            const lineText = editor.document.lineAt(i).text;
            if (TASK_LINE_PATTERN.test(lineText)) { // Check if it's a task at all
                linesToToggle.push(i);
                if (!COMPLETED_TASK_PATTERN.test(lineText)) {
                    hasIncomplete = true;
                }
            }
        }

        if (linesToToggle.length === 0) return;

        // 2. Determine target state
        // If hasIncomplete -> Complete All
        // Else (All completed) -> Open All
        const shouldComplete = hasIncomplete;

        // 3. Prepare edits
        const edits: { range: vscode.Range, newText: string }[] = [];
        const doc = editor.document;

        for (const lineIndex of linesToToggle) {
            const line = doc.lineAt(lineIndex);
            const isCurrentlyCompleted = COMPLETED_TASK_PATTERN.test(line.text);

            let newText: string | undefined;

            if (shouldComplete && !isCurrentlyCompleted) {
                newText = this.getToggledText(line.text, true);
            } else if (!shouldComplete && isCurrentlyCompleted) {
                newText = this.getToggledText(line.text, false);
            }

            if (newText !== undefined) {
                edits.push({ range: line.range, newText });
            }
        }

        // 4. Apply all edits in a single transaction
        if (edits.length > 0) {
            await this.applyEdits(editor, edits);
        }
    }

    private async toggleSingleLine(editor: vscode.TextEditor, lineIndex: number) {
        const lineText = editor.document.lineAt(lineIndex).text;
        const isCompleted = COMPLETED_TASK_PATTERN.test(lineText);

        if (isCompleted) {
            await this.openTask(editor, lineIndex);
        } else {
            await this.closeTask(editor, lineIndex);
        }
    }

    /**
     * Marks a task as completed.
     * 
     * @param editor The active text editor.
     * @param targetLine The line number of the task.
     */
    public async closeTask(editor: vscode.TextEditor, targetLine: number): Promise<void> {
        const context = this.getTaskContext(editor, targetLine);
        if (!context) return;
        const { task, doc } = context;

        if (task.isCompleted) return;

        const line = doc.lineAt(task.lineIndex);
        const edits: { range: vscode.Range, newText: string }[] = [];
        edits.push({ range: line.range, newText: this.getToggledText(line.text, true) });
        await this.applyEdits(editor, edits);
    }

    /**
     * Reopens a completed task.
     * 
     * @param editor The active text editor.
     * @param targetLine The line number of the task.
     */
    public async openTask(editor: vscode.TextEditor, targetLine: number): Promise<void> {
        const Context = this.getTaskContext(editor, targetLine);
        if (!Context) return;
        const { task, doc } = Context;

        if (!task.isCompleted) return;

        const line = doc.lineAt(task.lineIndex);
        const edits: { range: vscode.Range, newText: string }[] = [];
        edits.push({ range: line.range, newText: this.getToggledText(line.text, false) });
        await this.applyEdits(editor, edits);
    }

    private getTaskContext(editor: vscode.TextEditor, targetLine: number): { task: TaskItem, parent: TaskItem | null, doc: vscode.TextDocument } | undefined {
        const doc = editor.document;
        const text = doc.getText();
        const tabSize = Number(editor.options.tabSize) || 4;
        const parser = new TodoParser(this._config);
        const rootTasks = parser.parse(text, tabSize);

        const found = TodoParser.findTaskItem(rootTasks, targetLine);
        if (!found) return undefined;

        return { task: found.task, parent: found.parent, doc };
    }

    private async applyEdits(editor: vscode.TextEditor, edits: { range: vscode.Range, newText: string }[]) {
        if (edits.length > 0) {
            await editor.edit(editBuilder => {
                edits.forEach(e => editBuilder.replace(e.range, e.newText));
            });
        }
    }

    private getToggledText(lineText: string, toCompleted: boolean): string {
        // Check if Todo.txt compatibility is enabled
        if (this._config.todoTxtCompatibility) {
            return this.getToggledTextTodoTxt(lineText, toCompleted);
        }

        const m = lineText.match(/^(\s*-\s*\[)([\sxX])(\].*)$/);
        if (!m) return lineText;

        const prefix = m[1];
        const suffix = m[3];
        const today = new Date();
        const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

        if (toCompleted) {
            let n = `${prefix}x${suffix}`;
            if (!n.includes('completed:')) {
                n = n.trimEnd() + ` completed:${todayStr}`;
            }
            return n;
        } else {
            let n = `${prefix} ${suffix}`;
            // Remove completed:YYYY-MM-DD
            n = n.replace(/\s*completed:\d{4}-\d{2}-\d{2}/g, '');
            return n;
        }
    }

    private getToggledTextTodoTxt(lineText: string, toCompleted: boolean): string {
        const trimmed = lineText.trim();
        const leadingSpace = lineText.match(/^(\s*)/)?.[1] || '';

        if (toCompleted) {
            if (trimmed.startsWith('x ')) {
                return lineText; // Already completed
            }
            const today = new Date();
            const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
            return leadingSpace + `x ${todayStr} ` + trimmed;
        } else {
            if (!trimmed.startsWith('x ')) {
                return lineText; // Already not completed
            }
            // Remove 'x YYYY-MM-DD ' from the beginning
            const withoutX = trimmed.replace(/^x\s+\d{4}-\d{2}-\d{2}\s+/, '');
            return leadingSpace + withoutX;
        }
    }


    /**
     * Sets the priority of the task.
     * @param editor The active text editor.
     * @param priority The priority string (e.g. "(A)"), or empty to remove.
     */
    public async setPriority(editor: vscode.TextEditor, priority: string): Promise<void> {
        await this.modifyTask(editor, (text) => {
            // Remove existing priority
            let newText = text.replace(/^\s*-\s*\[([ xX])\]\s(\([A-Z]\)\s)?/, (match, state) => {
                return `- [${state}] `;
            });

            if (priority) {
                newText = newText.replace(/^(- \[[ xX]\] )/, `$1${priority} `);
            }
            return newText;
        });
    }

    /**
     * Sets the due date of the task.
     * @param editor The active text editor.
     * @param date The date string (YYYY-MM-DD), or empty to remove.
     */
    public async setDueDate(editor: vscode.TextEditor, date: string): Promise<void> {
        await this.applyBlockEdit(editor, (lines) => {
            // 1. Check if due exists in the block
            let foundIndex = -1;
            for (let i = 0; i < lines.length; i++) {
                if (/due:\d{4}-\d{2}-\d{2}/.test(lines[i].text)) {
                    foundIndex = i;
                    break;
                }
            }

            const edits: { index: number, newText: string }[] = [];

            if (foundIndex !== -1) {
                // Update existing
                const line = lines[foundIndex];
                let newText = line.text;
                if (!date) {
                    newText = newText.replace(/\s*due:\d{4}-\d{2}-\d{2}/, '');
                } else {
                    newText = newText.replace(/due:\d{4}-\d{2}-\d{2}/, `due:${date}`);
                }
                if (newText !== line.text) {
                    edits.push({ index: foundIndex, newText });
                }
            } else {
                // Not found, append to main line (index 0) if date is provided
                if (date) {
                    const main = lines[0];
                    edits.push({ index: 0, newText: `${main.text} due:${date}` });
                }
            }
            return edits;
        });
    }

    /**
     * Adds metadata to the task.
     * @param editor The active text editor.
     * @param prefix The prefix char (e.g. @, +, #).
     * @param value The value to append.
     */
    public async addMetadata(editor: vscode.TextEditor, prefix: string, value: string): Promise<void> {
        await this.applyBlockEdit(editor, (lines) => {
            // Check for existence in ANY line of the block
            // Use regex to ensure distinct word matching
            const escaped = (prefix + value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const regex = new RegExp(`(^|\\s)${escaped}(\\s|$)`);

            const exists = lines.some(l => regex.test(l.text));
            if (exists) {
                return []; // Do nothing
            }

            // Append to main line
            const main = lines[0];
            return [{ index: 0, newText: `${main.text} ${prefix}${value}` }];
        });
    }

    /**
     * Helper to apply edits to task blocks.
     * Iterates over selected tasks, identifies their blocks, and applies line edits.
     */
    private async applyBlockEdit(
        editor: vscode.TextEditor,
        handler: (lines: { text: string, lineIndex: number }[]) => { index: number, newText: string }[]
    ) {
        const selection = editor.selection;
        const startLine = selection.start.line;
        const endLine = selection.end.line;
        const doc = editor.document;

        const allEdits: { range: vscode.Range, newText: string }[] = [];

        for (let i = startLine; i <= endLine; i++) {
            const lineText = doc.lineAt(i).text;

            // Start of a task
            if (TASK_LINE_PATTERN.test(lineText)) {
                // Identify Block
                const block = this.getTaskMetadataBlock(doc, i);

                // Run handler
                const lineEdits = handler(block);

                // Convert to VS Code edits
                for (const edit of lineEdits) {
                    const targetLineIndex = block[edit.index].lineIndex;
                    const range = doc.lineAt(targetLineIndex).range;
                    allEdits.push({ range, newText: edit.newText });
                }

                // Skip processing lines that are part of this block to avoid double processing
                // (Set loop index to validation logic? No, simple loop continues.
                // We should be careful not to process checks if selection spans multiple lines that are part of same block?
                // But getTaskMetadataBlock only starts at TaskLine.
                // Child lines are NOT TaskLines (unless they are nested tasks).
                // If nested tasks are selected, they are processed independently. This is correct behavior.
            }
        }

        if (allEdits.length > 0) {
            await this.applyEdits(editor, allEdits);
        }
    }

    /**
     * Retrieves the lines belonging to a task's metadata scope.
     * Includes the task line itself and subsequent indented non-task lines.
     */
    private getTaskMetadataBlock(doc: vscode.TextDocument, startLine: number): { text: string, lineIndex: number }[] {
        const lines: { text: string, lineIndex: number }[] = [];

        const rootLine = doc.lineAt(startLine);
        lines.push({ text: rootLine.text, lineIndex: startLine });

        const rootIndent = this.getIndentLevel(rootLine.text);

        for (let i = startLine + 1; i < doc.lineCount; i++) {
            const line = doc.lineAt(i);
            const text = line.text;

            // Stop if empty line? (Maybe not, todo.md might allow dense)
            if (text.trim() === '') continue;

            const indent = this.getIndentLevel(text);

            // If indent is less or equal to root, it's a sibling or parent -> Stop
            if (indent <= rootIndent) break;

            // If it is a new TASK, it's a child task, NOT metadata of this task -> Stop
            if (TASK_LINE_PATTERN.test(text)) break; // actually, metadata block shouldn't bleed into child COMPLETED/UNCOMPLETED tasks.

            // It is indented and NOT a task -> It is metadata/description
            lines.push({ text, lineIndex: i });
        }

        return lines;
    }

    private getIndentLevel(text: string): number {
        const match = text.match(/^(\s*)/);
        if (!match) return 0;
        // Simple char count, sufficient for comparison if tabs/spaces consistent
        return match[1].length;
    }

    /**
    * Helper to extract due date and return today's date if needed.
    */
    public getTaskDate(editor: vscode.TextEditor): { current: string | undefined, today: string } {
        const lineText = editor.document.lineAt(editor.selection.active.line).text;
        const dueMatch = lineText.match(/due:(\d{4}-\d{2}-\d{2})/);
        const current = dueMatch ? dueMatch[1] : undefined;
        const today = getTodayDateString();
        return { current, today };
    }



    private async modifyTask(editor: vscode.TextEditor, callback: (text: string) => string) {
        const selection = editor.selection;
        const startLine = selection.start.line;
        const endLine = selection.end.line;

        const edits: { range: vscode.Range, newText: string }[] = [];

        for (let i = startLine; i <= endLine; i++) {
            const line = editor.document.lineAt(i);
            const text = line.text;

            // Only modify task lines
            if (TASK_LINE_PATTERN.test(text)) {
                const newText = callback(text);
                if (newText !== text) {
                    edits.push({ range: line.range, newText });
                }
            }
        }

        if (edits.length > 0) {
            await this.applyEdits(editor, edits);
        }
    }

    /**
     * Renames metadata across all tasks in the todo file.
     * @param oldName The old metadata name.
     * @param newName The new metadata name.
     * @param prefixes The array of prefixes to match (e.g. ['#', 'tag:']).
     */
    public async renameMetadata(oldName: string, newName: string, prefixes: string[]): Promise<boolean> {
        const workspaceRoot = vscode.workspace.workspaceFolders ? vscode.workspace.workspaceFolders[0].uri.fsPath : '';
        if (!workspaceRoot) {
            return false;
        }

        const todoPath = path.join(workspaceRoot, this._config.todoFile);
        try {
            const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(todoPath));
            const edit = new vscode.WorkspaceEdit();

            const escapeRegExp = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const prefixGroup = prefixes.map(escapeRegExp).join('|');
            const regex = new RegExp(`(?<=^|\\s)(${prefixGroup})${escapeRegExp(oldName)}(?=\\s|$)`, 'g');

            for (let i = 0; i < doc.lineCount; i++) {
                const line = doc.lineAt(i);
                let match;
                while ((match = regex.exec(line.text)) !== null) {
                    const startPos = new vscode.Position(i, match.index);
                    const endPos = new vscode.Position(i, match.index + match[0].length);
                    const matchedPrefix = match[1];
                    edit.replace(doc.uri, new vscode.Range(startPos, endPos), `${matchedPrefix}${newName}`);
                }
            }

            const success = await vscode.workspace.applyEdit(edit);
            if (success) {
                await doc.save();
            }
            return success;
        } catch (e) {
            console.error('Failed to rename metadata', e);
            throw e;
        }
    }
}
