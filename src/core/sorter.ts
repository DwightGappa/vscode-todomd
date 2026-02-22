import { TaskItem } from '../core/task-item';

/**
 * Sorter interface
 */
export interface Sorter {
    /**
     * Compares two tasks for sorting.
     */
    compare(a: TaskItem, b: TaskItem): number;
}

/**
 * Default sorter: Sorts by line number (original order).
 */
export class DefaultSorter implements Sorter {
    compare(a: TaskItem, b: TaskItem): number {
        return a.lineIndex - b.lineIndex;
    }
}

/**
 * Priority sorter: Sorts by priority (A > B > C ...).
 */
export class PrioritySorter implements Sorter {
    compare(a: TaskItem, b: TaskItem): number {
        // (A) < (B) < (C) < None
        const pA = a.priority || 'ZZ';
        const pB = b.priority || 'ZZ';
        if (pA !== pB) {
            return pA.localeCompare(pB);
        }
        // Stability fallback
        return a.lineIndex - b.lineIndex;
    }
}

/**
 * Due Date sorter: Sorts by due date (ascending).
 */
export class DueDateSorter implements Sorter {
    compare(a: TaskItem, b: TaskItem): number {
        // Date asc. None at bottom.
        const dA = a.due || '9999-99-99';
        const dB = b.due || '9999-99-99';
        if (dA !== dB) {
            return dA.localeCompare(dB);
        }
        // Stability fallback
        return a.lineIndex - b.lineIndex;
    }
}

export type SortType = 'None' | 'Priority' | 'DueDate';

export class SorterFactory {
    static create(type: SortType): Sorter {
        switch (type) {
            case 'Priority': return new PrioritySorter();
            case 'DueDate': return new DueDateSorter();
            case 'None':
            default: return new DefaultSorter();
        }
    }
}
