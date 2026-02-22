import { getRelativeDate } from '../shared/utils';

/**
 * Represents a single task item in the todo list.
 */
export class TaskItem {
    label: string;
    isCompleted: boolean;
    lineIndex: number;
    children: TaskItem[];
    priority?: string;
    projects: string[];
    contexts: string[];
    tags: string[];
    due?: string;
    completedAt?: string;
    metadata: Record<string, string>;

    constructor(data: Partial<TaskItem> & { label: string; lineIndex: number; isCompleted: boolean }) {
        this.label = data.label;
        this.lineIndex = data.lineIndex;
        this.isCompleted = data.isCompleted;
        this.children = data.children || [];
        this.priority = data.priority;
        this.projects = data.projects || [];
        this.contexts = data.contexts || [];
        this.tags = data.tags || [];
        this.due = data.due;
        this.completedAt = data.completedAt;
        this.metadata = data.metadata || {};
    }

    /**
     * Checks if the task is overdue relative to the given date (default: today).
     */
    public isOverdue(referenceDate: Date = new Date()): boolean {
        if (!this.due || this.isCompleted) {
            return false;
        }
        const dueDate = new Date(this.due);
        // Compare dates only (ignore time)
        const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
        const target = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());

        return target < today;
    }

    /**
     * Checks if the task has a specific tag.
     */
    public hasTag(tag: string): boolean {
        return this.tags.includes(tag);
    }

    /**
     * Gets the relative due date string (e.g. "Today", "+1 day").
     */
    public getRelativeDue(): string | undefined {
        if (!this.due) {
            return undefined;
        }
        return getRelativeDate(this.due);
    }
}
