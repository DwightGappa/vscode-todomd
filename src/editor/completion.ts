import * as vscode from 'vscode';
import { TodoStore } from '../core/todo-store';
import { formatDate, getTomorrow, getThisFriday, getNextWeek, getNextFriday, getEndOfMonth, getSecondSaturdayOfNextMonth } from '../shared/utils';
import { CONTEXT_SYMBOL, PROJECT_SYMBOL, TAG_SYMBOL, DUE_KEY } from '../shared/constants';

export function setupCompletion(context: vscode.ExtensionContext, store: TodoStore) {
    const completionProvider = new CompletionProvider(store);
    context.subscriptions.push(
        vscode.languages.registerCompletionItemProvider(
            ['markdown', 'plaintext'],
            completionProvider,
            CONTEXT_SYMBOL, PROJECT_SYMBOL, TAG_SYMBOL, ':'
        )
    );
}

/**
 * Provides completion items for metadata (projects, contexts, tags, due dates).
 */
export class CompletionProvider implements vscode.CompletionItemProvider {
    constructor(private store: TodoStore) { }

    public provideCompletionItems(
        document: vscode.TextDocument,
        position: vscode.Position,
        token: vscode.CancellationToken,
        context: vscode.CompletionContext
    ): vscode.ProviderResult<vscode.CompletionItem[]> {

        const line = document.lineAt(position);
        const lineText = line.text;

        const charBefore = lineText.charAt(position.character - 1);
        const metadata = this.store.getUniqueMetadata();
        let items: vscode.CompletionItem[] = [];

        if (charBefore === CONTEXT_SYMBOL) {
            // Contexts
            items = metadata.contexts.map(c => {
                const item = new vscode.CompletionItem(c.replace(new RegExp(`^${CONTEXT_SYMBOL}`), ''), vscode.CompletionItemKind.Keyword);
                item.detail = 'Context';
                return item;
            });
        } else if (charBefore === PROJECT_SYMBOL) {
            // Projects
            items = metadata.projects.map(p => {
                const item = new vscode.CompletionItem(p.replace(new RegExp(`^\\${PROJECT_SYMBOL}`), ''), vscode.CompletionItemKind.Field);
                item.detail = 'Project';
                return item;
            });
        } else if (charBefore === TAG_SYMBOL) {
            // Tags
            items = metadata.tags.map(t => {
                const item = new vscode.CompletionItem(t.replace(new RegExp(`^${TAG_SYMBOL}`), ''), vscode.CompletionItemKind.Constant);
                item.detail = 'Tag';
                return item;
            });
        } else if (charBefore === ':') {
            // Due Date
            // Check if preceded by dueKey
            const prefix = lineText.substring(0, position.character);
            if (prefix.endsWith(`${DUE_KEY}:`)) {
                items = this.getDueDateItems();
            }
        }

        return items;
    }

    private getDueDateItems(): vscode.CompletionItem[] {
        const today = new Date();
        const tomorrow = getTomorrow(today);
        const thisFriday = getThisFriday(today);
        const nextWeek = getNextWeek(today);
        const nextFriday = getNextFriday(today);
        const endOfMonth = getEndOfMonth(today);
        const secondSatNextMonth = getSecondSaturdayOfNextMonth(today);

        const createItem = (label: string, date: Date, description: string): vscode.CompletionItem => {
            const dateStr = formatDate(date);
            const item = new vscode.CompletionItem(dateStr, vscode.CompletionItemKind.Value);
            item.detail = description;
            item.sortText = dateStr;
            item.filterText = `${dateStr} ${label}`;
            item.documentation = `${label} (${dateStr})`;
            return item;
        };

        return [
            createItem('Today', today, 'Due today'),
            createItem('Tomorrow', tomorrow, 'Due tomorrow'),
            createItem('This Friday', thisFriday, 'Weekend'),
            createItem('Next Week', nextWeek, '+7 days'),
            createItem('Next Weekend', nextFriday, 'Next Friday'),
            createItem('End of Month', endOfMonth, 'Last day of month'),
            createItem('2nd Sat of Next Month', secondSatNextMonth, 'Community day?')
        ];
    }
}
