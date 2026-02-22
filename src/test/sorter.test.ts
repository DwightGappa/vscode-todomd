import * as assert from 'assert';
import { TaskItem } from '../core/task-item';
import { PrioritySorter, DueDateSorter } from '../core/sorter';

suite('Sorter Test Suite', () => {

    const createTask = (): TaskItem => {
        const t = new TaskItem({ label: 'Task', lineIndex: 0, isCompleted: false });
        t.children = [];
        t.tags = [];
        t.projects = [];
        t.contexts = [];
        return t;
    };

    test('PrioritySorter sorts correctly', () => {
        const sorter = new PrioritySorter();

        const taskA = createTask(); taskA.priority = 'A';
        const taskB = createTask(); taskB.priority = 'B';
        const taskNone = createTask();

        // A is smaller than B (comes first)
        assert.strictEqual(sorter.compare(taskA, taskB) < 0, true);
        assert.strictEqual(sorter.compare(taskB, taskA) > 0, true);

        // A is smaller than None
        assert.strictEqual(sorter.compare(taskA, taskNone) < 0, true);

        // None is larger than B
        assert.strictEqual(sorter.compare(taskNone, taskB) > 0, true);

        // Equal priorities
        const taskA2 = createTask(); taskA2.priority = 'A';
        assert.strictEqual(sorter.compare(taskA, taskA2), 0);
    });

    test('DueDateSorter sorts correctly', () => {
        const sorter = new DueDateSorter();

        const taskFar = createTask(); taskFar.due = '2025-01-01';
        const taskNear = createTask(); taskNear.due = '2024-01-01';
        const taskNone = createTask();

        // Near date comes first (ascending order)
        assert.strictEqual(sorter.compare(taskNear, taskFar) < 0, true);
        assert.strictEqual(sorter.compare(taskFar, taskNear) > 0, true);

        // Date comes before None
        assert.strictEqual(sorter.compare(taskNear, taskNone) < 0, true);
        assert.strictEqual(sorter.compare(taskNone, taskNear) > 0, true);

        // Equal dates
        const taskNear2 = createTask(); taskNear2.due = '2024-01-01';
        assert.strictEqual(sorter.compare(taskNear, taskNear2), 0);
    });
});
