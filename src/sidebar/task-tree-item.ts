import * as vscode from 'vscode';
import { TaskItem } from '../core/task-item';
import { ConfigStore } from '../core/config';

/**
 * Represents a node in the Todo List TreeView.
 */
export class TaskTreeItem extends vscode.TreeItem {
    constructor(
        /** The underlying task item. */
        public readonly task: TaskItem,
        private readonly todoPath: string,
        private readonly config: ConfigStore
    ) {
        // If the task has children, it should be expanded
        const collapsibleState = task.children.length > 0
            ? vscode.TreeItemCollapsibleState.Expanded
            : vscode.TreeItemCollapsibleState.None;
        super(task.label, collapsibleState);
        this.tooltip = this.getTooltip();
        this.description = this.getDescription();
        this.command = {
            command: 'vscode.open',
            title: 'Open File',
            arguments: [vscode.Uri.file(this.todoPath), { selection: new vscode.Range(task.lineIndex, 0, task.lineIndex, 0) }]
        };
        this.checkboxState = task.isCompleted
            ? vscode.TreeItemCheckboxState.Checked
            : vscode.TreeItemCheckboxState.Unchecked;
    }

    private getTooltip(): string {
        const { task } = this;
        const parts: string[] = [];

        if (task.priority) parts.push(`Priority: ${task.priority}`);
        if (task.projects.length > 0) parts.push(`Projects: ${task.projects.join(', ')}`);
        if (task.contexts.length > 0) parts.push(`Contexts: ${task.contexts.join(', ')}`);
        if (task.tags && task.tags.length > 0) parts.push(`Tags: ${task.tags.join(', ')}`);
        if (task.due) parts.push(`Due: ${task.due}`);
        if (task.completedAt) parts.push(`Completed: ${task.completedAt}`);

        const metaEntries = Object.entries(task.metadata);
        if (metaEntries.length > 0) {
            const metaStr = metaEntries.map(([k, v]) => `${k}:${v}`).join(', ');
            parts.push(`Metadata: ${metaStr}`);
        }

        return parts.length > 0 ? `${task.label}\n---\n${parts.join('\n')}` : `${task.label}`;
    }

    private getDescription(): string {
        if (this.task.isCompleted) {
            return 'Completed';
        }

        if (!this.config.showDates || !this.task.due) {
            return '';
        }

        if (this.config.dateDisplayFormat === 'iso') {
            return this.task.due;
        } else if (this.config.dateDisplayFormat === 'relative') {
            const relative = this.task.getRelativeDue();
            return relative ? relative : '';
        }

        return '';
    }
}
