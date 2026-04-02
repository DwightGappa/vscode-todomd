import * as vscode from 'vscode';
import { ConfigStore } from '../core/config';
import { PROJECT_PATTERN, CONTEXT_PATTERN, TAG_PATTERN, META_PATTERN, TASK_LINE_PATTERN, TAG_KEY, DUE_KEY, COMPLETED_KEY } from '../shared/constants';

export function setupDecorator(context: vscode.ExtensionContext, config: ConfigStore) {
    const decorator = new Decorator(context, config);
    context.subscriptions.push(decorator);

    // Initial highlighting
    if (vscode.window.activeTextEditor && vscode.window.activeTextEditor.document.languageId === 'markdown') {
        decorator.update(vscode.window.activeTextEditor);
    }
}

/**
 * Handles highlight decorations for tasks, metadata, and projects.
 */
export class Decorator implements vscode.Disposable {
    private projectType: vscode.TextEditorDecorationType;
    private contextType: vscode.TextEditorDecorationType;
    private metaType: vscode.TextEditorDecorationType;
    private completedType: vscode.TextEditorDecorationType;
    private tagType: vscode.TextEditorDecorationType;
    private priorityAType: vscode.TextEditorDecorationType;
    private priorityBType: vscode.TextEditorDecorationType;
    private priorityCType: vscode.TextEditorDecorationType;
    private priorityOtherType: vscode.TextEditorDecorationType;
    private config: ConfigStore;
    private disposables: vscode.Disposable[] = [];

    constructor(
        private context: vscode.ExtensionContext,
        config: ConfigStore
    ) {
        this.config = config;
        this.projectType = vscode.window.createTextEditorDecorationType({
            color: new vscode.ThemeColor('todomd.project'),
            fontWeight: 'bold'
        });
        this.contextType = vscode.window.createTextEditorDecorationType({
            color: new vscode.ThemeColor('todomd.context'),
            fontWeight: 'bold'
        });
        this.metaType = vscode.window.createTextEditorDecorationType({
            color: new vscode.ThemeColor('todomd.metadata'),
            fontStyle: 'italic'
        });
        this.completedType = vscode.window.createTextEditorDecorationType({
            textDecoration: 'line-through',
            opacity: '0.5'
        });
        this.tagType = vscode.window.createTextEditorDecorationType({
            color: new vscode.ThemeColor('todomd.tag'),
            fontWeight: 'bold'
        });
        this.priorityAType = vscode.window.createTextEditorDecorationType({
            color: new vscode.ThemeColor('todomd.priorityA'),
            fontWeight: 'bold'
        });
        this.priorityBType = vscode.window.createTextEditorDecorationType({
            color: new vscode.ThemeColor('todomd.priorityB'),
            fontWeight: 'bold'
        });
        this.priorityCType = vscode.window.createTextEditorDecorationType({
            color: new vscode.ThemeColor('todomd.priorityC'),
            fontWeight: 'bold'
        });
        this.priorityOtherType = vscode.window.createTextEditorDecorationType({
            color: new vscode.ThemeColor('todomd.priority'),
        });
        this.registerEvents();
    }

    /**
     * Registers event listeners for editor events.
     */
    private registerEvents() {
        // Active editor changed
        this.disposables.push(
            vscode.window.onDidChangeActiveTextEditor(editor => {
                if (editor && editor.document.languageId === 'markdown') {
                    this.update(editor);
                }
            })
        );

        // Text changed (typing)
        this.disposables.push(
            vscode.workspace.onDidChangeTextDocument(event => {
                if (vscode.window.activeTextEditor &&
                    event.document === vscode.window.activeTextEditor.document &&
                    event.document.languageId === 'markdown'
                ) {
                    this.update(vscode.window.activeTextEditor);
                }
            })
        );

        // Configuration changed
        this.disposables.push(
            this.config.onDidChangeConfig(() => {
                this.reloadConfig();
                if (vscode.window.activeTextEditor && vscode.window.activeTextEditor.document.languageId === 'markdown') {
                    this.update(vscode.window.activeTextEditor);
                }
            })
        );
    }

    /**
     * Reloads configuration if needed.
     */
    public reloadConfig() {
        // Logic to recreate decoration types if needed (e.g. valid colors changed)
    }

    /**
     * Updates highlights for the active editor.
     * 
     * @param editor The editor to update.
     */
    public update(editor: vscode.TextEditor) {
        if (!editor || editor.document.languageId !== 'markdown') { return; }

        const normalizedFileName = editor.document.fileName.replace(/\\/g, '/');
        const normalizedConfigPath = this.config.todoFile.replace(/\\/g, '/');
        if (!normalizedFileName.endsWith('/' + normalizedConfigPath) && normalizedFileName !== normalizedConfigPath) { return; }

        const text = editor.document.getText();
        // Helper to collect decorations
        const decorateMatches = (regex: RegExp, callback?: (match: RegExpExecArray) => vscode.Range | null) => {
            const ranges: vscode.DecorationOptions[] = [];
            regex.lastIndex = 0;
            let match;
            while ((match = regex.exec(text))) {
                if (callback) {
                    const range = callback(match);
                    if (range) { ranges.push({ range }); }
                } else {
                    const startPos = editor.document.positionAt(match.index);
                    const endPos = editor.document.positionAt(match.index + match[0].length);
                    ranges.push({ range: new vscode.Range(startPos, endPos) });
                }
            }
            return ranges;
        };

        const completedDecs: vscode.DecorationOptions[] = [];
        const priorityADecs: vscode.DecorationOptions[] = [];
        const priorityBDecs: vscode.DecorationOptions[] = [];
        const priorityCDecs: vscode.DecorationOptions[] = [];
        const priorityOtherDecs: vscode.DecorationOptions[] = [];

        // Projects
        const projectDecs = decorateMatches(PROJECT_PATTERN);

        // Contexts
        const contextDecs = decorateMatches(CONTEXT_PATTERN);

        // Tags
        const tagDecs = decorateMatches(TAG_PATTERN, (match) => {
            const fullMatch = match[0];
            const hashIndex = fullMatch.indexOf('#');
            const startPos = editor.document.positionAt(match.index + hashIndex);
            const endPos = editor.document.positionAt(match.index + fullMatch.length);
            return new vscode.Range(startPos, endPos);
        });

        // Metadata
        const allowedKeys = this.config.metadataKeys || [];
        const isStandard = (k: string) => ([
            TAG_KEY,
            DUE_KEY,
            COMPLETED_KEY
        ] as string[]).includes(k);

        const metaDecs = decorateMatches(META_PATTERN, (match) => {
            const fullMatch = match[0];
            const [key] = fullMatch.split(':');
            if (allowedKeys.length > 0 && !isStandard(key) && !allowedKeys.includes(key)) {
                return null;
            }
            const startPos = editor.document.positionAt(match.index);
            const endPos = editor.document.positionAt(match.index + match[0].length);
            return new vscode.Range(startPos, endPos);
        });

        // Completed Tasks & Priorities
        for (let i = 0; i < editor.document.lineCount; i++) {
            const line = editor.document.lineAt(i);

            // Task check
            const taskMatch = line.text.match(TASK_LINE_PATTERN);
            let isTodoTxtTask = false;
            let contentStart = 0;

            if (taskMatch) {
                contentStart = taskMatch[0].length;
            } else if (this.config.todoTxtCompatibility && line.text.trim().length > 0) {
                // Todo.txt: any non-empty line is a task
                isTodoTxtTask = true;
                contentStart = line.text.match(/^(\s*)/)?.[0].length || 0;
            }

            if (taskMatch || isTodoTxtTask) {
                // Completed?
                let isCompleted = false;
                if (taskMatch && (line.text.includes('[x]') || line.text.includes('[X]'))) {
                    isCompleted = true;
                } else if (isTodoTxtTask && line.text.trim().startsWith('x ')) {
                    isCompleted = true;
                }

                if (isCompleted) {
                    completedDecs.push({ range: line.range });
                }

                // Priority Check
                const content = line.text.substring(contentStart);
                let priorityMatch: RegExpMatchArray | null = null;

                if (taskMatch) {
                    // Markdown: - [ ] (A) ...
                    priorityMatch = content.match(/^\s*(\([A-Z]\))/);
                } else if (isTodoTxtTask) {
                    // Todo.txt: x (A) ... or (A) ...
                    priorityMatch = content.match(/^\s*(\([A-Z]\))/);
                }

                if (priorityMatch) {
                    const priorityFn = priorityMatch[1]; // "(A)"
                    const priorityChar = priorityMatch[1][1]; // "A"

                    const matchStartInContent = priorityMatch.index || 0;
                    const offsetInMatch = priorityMatch[0].indexOf(priorityFn);

                    const pStart = contentStart + matchStartInContent + offsetInMatch;
                    const pEnd = pStart + priorityFn.length;

                    const range = new vscode.Range(i, pStart, i, pEnd);

                    if (priorityChar === 'A') {
                        priorityADecs.push({ range });
                    } else if (priorityChar === 'B') {
                        priorityBDecs.push({ range });
                    } else if (priorityChar === 'C') {
                        priorityCDecs.push({ range });
                    } else {
                        priorityOtherDecs.push({ range });
                    }
                }
            }
        }

        editor.setDecorations(this.projectType, projectDecs);
        editor.setDecorations(this.contextType, contextDecs);
        editor.setDecorations(this.metaType, metaDecs);
        editor.setDecorations(this.completedType, completedDecs);
        editor.setDecorations(this.priorityAType, priorityADecs);
        editor.setDecorations(this.priorityBType, priorityBDecs);
        editor.setDecorations(this.priorityCType, priorityCDecs);
        editor.setDecorations(this.priorityOtherType, priorityOtherDecs);
        editor.setDecorations(this.tagType, tagDecs);
    }

    public dispose() {
        this.projectType.dispose();
        this.contextType.dispose();
        this.metaType.dispose();
        this.completedType.dispose();
        this.priorityAType.dispose();
        this.priorityBType.dispose();
        this.priorityCType.dispose();
        this.priorityOtherType.dispose();
        this.tagType.dispose();
        this.disposables.forEach(d => d.dispose());
    }
}
