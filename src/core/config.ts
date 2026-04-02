import * as vscode from 'vscode';

export interface ConfigStore {
    todoFile: string;
    showProjects: boolean;
    showContexts: boolean;
    showTags: boolean;
    showDates: boolean;
    dateDisplayFormat: string;
    metadataKeys: string[];
    todoTxtCompatibility: boolean;
    readonly onDidChangeConfig: vscode.Event<void>;
}

export class Config implements ConfigStore {
    public todoFile: string = 'todo.md';
    public showProjects: boolean = true;
    public showContexts: boolean = true;
    public showTags: boolean = true;
    public showDates: boolean = true;
    public dateDisplayFormat: string = 'relative';
    public metadataKeys: string[] = [];
    public todoTxtCompatibility: boolean = false;

    private _onDidChangeConfig: vscode.EventEmitter<void> = new vscode.EventEmitter<void>();
    public readonly onDidChangeConfig: vscode.Event<void> = this._onDidChangeConfig.event;

    public constructor() {
        this.load();

        // Event listener for configuration changes
        vscode.workspace.onDidChangeConfiguration(e => {
            if (e.affectsConfiguration('todomd')) {
                this.load();
                this._onDidChangeConfig.fire();
            }
        });
    }

    public load(): void {
        const config = vscode.workspace.getConfiguration('todomd');
        this.todoFile = config.get<string>('todoFile', 'todo.md');
        this.showProjects = config.get<boolean>('showProjects', true);
        this.showContexts = config.get<boolean>('showContexts', true);
        this.showTags = config.get<boolean>('showTags', true);
        this.showDates = config.get<boolean>('showDates', true);
        this.dateDisplayFormat = config.get<string>('dateDisplayFormat', 'relative');
        this.metadataKeys = config.get<string[]>('metadataKeys', []);
        this.todoTxtCompatibility = config.get<boolean>('todoTxtCompatibility', false);
    }
}
