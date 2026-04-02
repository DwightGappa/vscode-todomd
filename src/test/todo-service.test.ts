import assert from 'assert';
import { TodoService } from '../core/todo-service';
import { ConfigStore } from '../core/config';

suite('TodoService Text Modification Test Suite', () => {
    // We test the private text modification methods by casting to any
    // since we want to avoid mocking the entire vscode.TextEditor for unit tests.

    const mockConfig = { todoTxtCompatibility: false } as unknown as ConfigStore;
    const service = new TodoService(mockConfig) as any;

    test('getToggledText', () => {
        // To completed
        assert.strictEqual(service.getToggledText('- [ ] Task', true), '- [x] Task');
        assert.strictEqual(service.getToggledText('  - [ ] Indented', true), '  - [x] Indented');

        // To incomplete
        assert.strictEqual(service.getToggledText('- [x] Task', false), '- [ ] Task');
        assert.strictEqual(service.getToggledText('- [X] Task', false), '- [ ] Task');

        // Ignore non-tasks
        assert.strictEqual(service.getToggledText('Not a task', true), 'Not a task');
    });

    test('getToggledText Todo.txt', () => {
        const mockConfigTodoTxt = { todoTxtCompatibility: true } as unknown as ConfigStore;
        const serviceTodoTxt = new TodoService(mockConfigTodoTxt) as any;

        // To completed
        const result = serviceTodoTxt.getToggledText('Task', true);
        assert(result.startsWith('x '), 'Should add x and date');
        assert(result.includes('Task'), 'Should include original text');

        // To incomplete
        const completed = 'x 2024-01-01 Task';
        assert.strictEqual(serviceTodoTxt.getToggledText(completed, false), 'Task');
    });

    test('updateMetadata (Priority)', () => {
        const line = '- [ ] Task';

        // Add A
        let updated = service.updateMetadata(line, 'priority', 'A');
        assert.strictEqual(updated, '- [ ] (A) Task');

        // Change A to B
        updated = service.updateMetadata(updated, 'priority', 'B');
        assert.strictEqual(updated, '- [ ] (B) Task');

        // Remove priority
        updated = service.updateMetadata(updated, 'priority', undefined);
        assert.strictEqual(updated, '- [ ] Task');
    });

    test('updateMetadata (Due Date)', () => {
        const line = '- [ ] Task';

        // Add due date
        let updated = service.updateMetadata(line, 'due', '2024-12-31');
        assert.strictEqual(updated, '- [ ] Task due:2024-12-31');

        // Change due date
        updated = service.updateMetadata(updated, 'due', '2025-01-01');
        assert.strictEqual(updated, '- [ ] Task due:2025-01-01');

        // Remove due date
        updated = service.updateMetadata(updated, 'due', undefined);
        assert.strictEqual(updated, '- [ ] Task');
    });
});
