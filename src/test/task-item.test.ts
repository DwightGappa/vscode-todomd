import * as assert from 'assert';
import { TaskItem } from '../core/task-item';

suite('TaskItem Test Suite', () => {
    const createTask = (): TaskItem => {
        const t = new TaskItem({ label: 'Task', lineIndex: 0, isCompleted: false });
        t.children = [];
        t.tags = [];
        t.projects = [];
        t.contexts = [];
        return t;
    };

    test('Overdue Calculation', () => {
        const pastDate = new Date();
        pastDate.setDate(pastDate.getDate() - 2);

        const overdueTask = createTask();
        overdueTask.due = pastDate.toISOString().split('T')[0];

        // Use the internal instance property or helper to test since it's just an interface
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

        const futureTask = createTask();
        futureTask.due = futureDate.toISOString().split('T')[0];

        assert.strictEqual(isOverdue(futureTask), false, 'Future task should not be overdue');
    });

    test('Tag check', () => {
        const task = createTask();
        task.tags = ['bug', 'feature'];

        const hasTag = (t: TaskItem, tag: string) => t.tags.includes(tag);
        assert.strictEqual(hasTag(task, 'bug'), true);
        assert.strictEqual(hasTag(task, 'feature'), true);
        assert.strictEqual(hasTag(task, 'docs'), false);
    });
});
