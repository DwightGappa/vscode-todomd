import * as assert from 'assert';
import { TaskItem } from '../core/task-item';
import { TagFilter } from '../core/filter';
import { PrioritySorter, DueDateSorter } from '../core/sorter';

console.log('--- Running Core Logic Tests ---');

let passed = 0;
let failed = 0;

function runTest(name: string, fn: () => void) {
    try {
        fn();
        console.log(`✅ PASS: ${name}`);
        passed++;
    } catch (e: any) {
        console.error(`❌ FAIL: ${name}`);
        console.error(`   ${e.message}`);
        failed++;
    }
}

// task-item.test.ts
runTest('TaskItem - Overdue Calculation', () => {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 2);
    const overdueTask = new TaskItem({ label: 'Task', lineIndex: 0, isCompleted: false });
    overdueTask.due = pastDate.toISOString().split('T')[0];

    const isOverdue = (task: TaskItem) => {
        if (!task.due || task.isCompleted) return false;
        const today = new Date().toISOString().split('T')[0];
        return task.due < today;
    };

    assert.strictEqual(isOverdue(overdueTask), true, 'Task should be overdue');
    overdueTask.isCompleted = true;
    assert.strictEqual(isOverdue(overdueTask), false, 'Completed task should not be overdue');

    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 2);
    const futureTask = new TaskItem({ label: 'Task', lineIndex: 0, isCompleted: false });
    futureTask.due = futureDate.toISOString().split('T')[0];
    assert.strictEqual(isOverdue(futureTask), false, 'Future task should not be overdue');
});

runTest('TaskItem - Tag check', () => {
    const task = new TaskItem({ label: 'Task', lineIndex: 0, isCompleted: false });
    task.tags = ['bug', 'feature'];
    const hasTag = (t: TaskItem, tag: string) => t.tags.includes(tag);
    assert.strictEqual(hasTag(task, 'bug'), true);
    assert.strictEqual(hasTag(task, 'feature'), true);
    assert.strictEqual(hasTag(task, 'docs'), false);
});

// filter.test.ts
runTest('Filter - TagFilter', () => {
    const filter = new TagFilter('urgent');
    const taskWithTag = new TaskItem({ label: 'Task', lineIndex: 0, isCompleted: false });
    taskWithTag.tags = ['urgent', 'bug'];
    const taskWithoutTag = new TaskItem({ label: 'Task', lineIndex: 0, isCompleted: false });
    taskWithoutTag.tags = ['feature'];

    assert.strictEqual(filter.shouldInclude(taskWithTag), true);
    assert.strictEqual(filter.shouldInclude(taskWithoutTag), false);
});

// sorter.test.ts
runTest('Sorter - PrioritySorter', () => {
    const sorter = new PrioritySorter();

    const taskA = new TaskItem({ label: 'Task', lineIndex: 0, isCompleted: false }); taskA.priority = 'A';
    const taskB = new TaskItem({ label: 'Task', lineIndex: 0, isCompleted: false }); taskB.priority = 'B';
    const taskNone = new TaskItem({ label: 'Task', lineIndex: 0, isCompleted: false });

    assert.strictEqual(sorter.compare(taskA, taskB) < 0, true);
    assert.strictEqual(sorter.compare(taskB, taskA) > 0, true);
    assert.strictEqual(sorter.compare(taskA, taskNone) < 0, true);
    assert.strictEqual(sorter.compare(taskNone, taskB) > 0, true);

    const taskA2 = new TaskItem({ label: 'Task', lineIndex: 0, isCompleted: false }); taskA2.priority = 'A';
    assert.strictEqual(sorter.compare(taskA, taskA2), 0);
});

runTest('Sorter - DueDateSorter', () => {
    const sorter = new DueDateSorter();

    const taskFar = new TaskItem({ label: 'Task', lineIndex: 0, isCompleted: false }); taskFar.due = '2025-01-01';
    const taskNear = new TaskItem({ label: 'Task', lineIndex: 0, isCompleted: false }); taskNear.due = '2024-01-01';
    const taskNone = new TaskItem({ label: 'Task', lineIndex: 0, isCompleted: false });

    assert.strictEqual(sorter.compare(taskNear, taskFar) < 0, true);
    assert.strictEqual(sorter.compare(taskFar, taskNear) > 0, true);
    assert.strictEqual(sorter.compare(taskNear, taskNone) < 0, true);
    assert.strictEqual(sorter.compare(taskNone, taskNear) > 0, true);

    const taskNear2 = new TaskItem({ label: 'Task', lineIndex: 0, isCompleted: false }); taskNear2.due = '2024-01-01';
    assert.strictEqual(sorter.compare(taskNear, taskNear2), 0);
});

console.log(`\nResults: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
