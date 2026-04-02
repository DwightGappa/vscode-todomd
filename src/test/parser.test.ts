import * as assert from 'assert';
import { TaskParser, TodoParser } from '../core/parser';
import { ConfigStore } from '../core/config';

suite('TaskParser Test Suite', () => {
    // Mock Config
    const mockConfig = {
        todoFile: 'TODO.md',
        autoCloseParent: true,
        autoCloseChildren: true,
        metadataKeys: [],
        todoTxtCompatibility: false
    } as unknown as ConfigStore;

    const parser = new TodoParser(mockConfig);

    test('Parse single task', () => {
        const input = '- [ ] Task 1';
        const tasks = parser.parse(input, 4);
        assert.strictEqual(tasks.length, 1);
        assert.strictEqual(tasks[0].label, 'Task 1');
        assert.strictEqual(tasks[0].isCompleted, false);
    });

    test('Parse completed task', () => {
        const input = '- [x] Task 1';
        const tasks = parser.parse(input, 4);
        assert.strictEqual(tasks.length, 1);
        assert.strictEqual(tasks[0].isCompleted, true);
    });

    test('Parse nested tasks', () => {
        const input = [
            '- [ ] Parent',
            '    - [ ] Child 1',
            '    - [ ] Child 2'
        ].join('\n');
        const tasks = parser.parse(input, 4);
        assert.strictEqual(tasks.length, 1);
        assert.strictEqual(tasks[0].children.length, 2);
        assert.strictEqual(tasks[0].children[0].label, 'Child 1');
    });

    test('Parse metadata', () => {
        const input = '- [ ] Task +Project @Context #tag due:2024-01-01';
        const tasks = parser.parse(input, 4);
        const t = tasks[0];
        assert.deepStrictEqual(t.projects, ['Project']);
        assert.deepStrictEqual(t.contexts, ['Context']);
        assert.deepStrictEqual(t.tags, ['tag']);
        assert.strictEqual(t.due, '2024-01-01');
    });

    test('Parse Todo.txt format', () => {
        const mockConfigTodoTxt = {
            todoFile: 'TODO.md',
            autoCloseParent: true,
            autoCloseChildren: true,
            metadataKeys: [],
            todoTxtCompatibility: true
        } as unknown as ConfigStore;

        const parserTodoTxt = new TodoParser(mockConfigTodoTxt);
        const input = 'x (A) 2011-03-03 2011-03-02 Call Mom @phone +Family';
        const tasks = parserTodoTxt.parse(input, 4);
        assert.strictEqual(tasks.length, 1);
        const t = tasks[0];
        assert.strictEqual(t.label, 'Call Mom');
        assert.strictEqual(t.isCompleted, true);
        assert.strictEqual(t.priority, 'A');
        assert.deepStrictEqual(t.contexts, ['phone']);
        assert.deepStrictEqual(t.projects, ['Family']);
        assert.strictEqual(t.completedAt, '2011-03-03');
    });

});
