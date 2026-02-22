import { TaskItem } from '../core/task-item';

/**
 * Filter interface
 */
export interface Filter {
    /**
     * Determines if a task should be included.
     */
    shouldInclude(task: TaskItem): boolean;
}

/**
 * Filters tasks by a specific tag using exact match.
 */
export class TagFilter implements Filter {
    constructor(public readonly tag: string) { }

    shouldInclude(task: TaskItem): boolean {
        return task.hasTag(this.tag);
    }
}

/**
 * Composite filter that combines multiple filters.
 * Returns true only if ALL filters match.
 */
export class CompositeFilter implements Filter {
    private filters: Filter[] = [];

    add(filter: Filter) {
        this.filters.push(filter);
    }

    remove(filter: Filter) {
        this.filters = this.filters.filter(f => f !== filter);
    }

    clear() {
        this.filters = [];
    }

    isEmpty(): boolean {
        return this.filters.length === 0;
    }

    shouldInclude(task: TaskItem): boolean {
        return this.filters.every(f => f.shouldInclude(task));
    }
}
