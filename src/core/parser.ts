import { TaskItem } from './task-item';
import type { ConfigStore } from './config';

/**
 * regex patterns and constants for parsing tasks.
 */
import {
    CONTEXT_SYMBOL,
    PROJECT_SYMBOL,
    TAG_SYMBOL,
    TAG_KEY,
    DUE_KEY,
    COMPLETED_KEY,
    TASK_LINE_PATTERN,
    LIST_LINE_PATTERN,
    PROJECT_PATTERN,
    CONTEXT_PATTERN,
    PRIORITY_PATTERN,
    META_PATTERN,
    TAG_PATTERN
} from '../shared/constants';

/**
 * Result of metadata parsing.
 */
export interface ParsedMetadata {
    priority?: string;
    projects: string[];
    contexts: string[];
    tags: string[];
    due?: string;
    completedAt?: string;
    isCompleted?: boolean;
    metadata: Record<string, string>;
    cleanText: string;
}

/**
 * Service class responsible for parsing the todo document structure.
 */
export class TodoParser {
    private _lineParser: TaskParser;

    constructor(config: ConfigStore) {
        this._lineParser = new TaskParser(config);
    }

    /**
     * Parses the todo file content into a tree of TaskItems.
     * 
     * @param content The content of the todo file.
     * @param tabSize The number of spaces per tab for indentation.
     * @returns An array of root TaskItems.
     */
    public parse(content: string, tabSize: number): TaskItem[] {
        const lines = content.split(/\r?\n/);
        const rootTasks: TaskItem[] = [];

        // Stack: { level: indentation level, task: TaskItem }
        const stack: { level: number, task: TaskItem }[] = [];
        let inCodeBlock = false;

        lines.forEach((line, index) => {
            // Skip code block
            if (/^\s*```/.test(line)) {
                inCodeBlock = !inCodeBlock;
                return; // Skip fence line
            }
            if (inCodeBlock) {
                return; // Skip lines inside code block
            }

            // Check if Todo.txt compatibility is enabled
            if (this._lineParser.isTodoTxtCompatibility()) {
                // Parse all non-empty lines as tasks
                const trimmed = line.trim();
                if (trimmed.length > 0) {
                    const parsed = this._lineParser.parseLine(line);
                    const newTask = new TaskItem({
                        label: parsed.cleanText || line,
                        isCompleted: parsed.isCompleted || false,
                        lineIndex: index,
                        priority: parsed.priority,
                        projects: parsed.projects,
                        contexts: parsed.contexts,
                        tags: parsed.tags,
                        due: parsed.due,
                        completedAt: parsed.completedAt,
                        metadata: parsed.metadata
                    });
                    rootTasks.push(newTask);
                }
                return;
            }

            // Calculate indentation level
            let level = 0;
            const match = line.match(/^(\s*)/);
            if (match) {
                const spaces = match[1];
                for (const char of spaces) {
                    if (char === '\t') {
                        level += tabSize;
                    } else {
                        level += 1;
                    }
                }
            }

            const isTask = TASK_LINE_PATTERN.test(line);
            const isList = LIST_LINE_PATTERN.test(line);

            // Parse task line
            if (isTask) {
                const isCompleted = line.includes('[x]') || line.includes('[X]');
                const label = line.replace(/^\s*-\s*\[[ xX]\]\s*/, '');
                const parsed = this._lineParser.parseLine(label);
                const newTask = new TaskItem({
                    label: parsed.cleanText || label,
                    isCompleted,
                    lineIndex: index,
                    priority: parsed.priority,
                    projects: parsed.projects,
                    contexts: parsed.contexts,
                    tags: parsed.tags,
                    due: parsed.due,
                    completedAt: parsed.completedAt,
                    metadata: parsed.metadata
                });

                // Find parent
                while (stack.length > 0 && stack[stack.length - 1].level >= level) {
                    stack.pop();
                }

                if (stack.length === 0) {
                    // Root level
                    rootTasks.push(newTask);
                } else {
                    // Add to parent's children
                    stack[stack.length - 1].task.children.push(newTask);
                }

                // Push self to stack
                stack.push({ level, task: newTask });

            } else if (isList) {
                while (stack.length > 0 && stack[stack.length - 1].level >= level) {
                    stack.pop();
                }

                if (stack.length > 0) {
                    // Parent found
                    const parentTask = stack[stack.length - 1].task;

                    const content = line.replace(/^\s*-\s+/, '');
                    const extracted = this._lineParser.parseLine(content);

                    // Merge metadata into parent
                    this.mergeMetadata(parentTask, extracted);
                }
            }
        });
        return rootTasks;
    }

    /**
    * Merges child metadata into the parent task.
    */
    private mergeMetadata(parent: TaskItem, childMeta: ParsedMetadata): void {
        // Accumulate Projects & Contexts
        parent.projects.push(...childMeta.projects);
        parent.contexts.push(...childMeta.contexts);

        // Accumulate Tags (Unique)
        const tagSet = new Set(parent.tags);
        childMeta.tags.forEach(t => tagSet.add(t));
        parent.tags = Array.from(tagSet);

        // Update Due (Earliest wins)
        if (childMeta.due) {
            if (!parent.due || childMeta.due < parent.due) {
                parent.due = childMeta.due;
            }
        }

        // Update CompletedAt (Latest wins)
        if (childMeta.completedAt) {
            if (!parent.completedAt || childMeta.completedAt > parent.completedAt) {
                parent.completedAt = childMeta.completedAt;
            }
        }

        // Override other metadata
        Object.assign(parent.metadata, childMeta.metadata);
    }

    /**
     * Finds a task node by its line number.
     */
    public static findTaskItem(tasks: TaskItem[], targetLine: number): { task: TaskItem, parent: TaskItem | null } | undefined {
        for (const task of tasks) {

            if (task.lineIndex === targetLine) {
                return { task, parent: null };
            }
            // Recursive search in children
            if (task.children.length > 0) {
                const result = TodoParser.findTaskItem(task.children, targetLine);
                if (result) {
                    return { task: result.task, parent: result.parent || task };
                }
            }
        }
        return undefined;
    }
}

/**
 * Service class responsible for parsing single task lines.
 */
export class TaskParser {
    private _config: ConfigStore;

    constructor(config: ConfigStore) {
        this._config = config;
    }

    public isTodoTxtCompatibility(): boolean {
        return this._config.todoTxtCompatibility;
    }

    /**
     * Parses a single line of text to extract metadata.
     * 
     * @param text The text to parse.
     * @returns An object containing the extracted priority, projects, contexts, tags, due date, completion date, generic metadata, and the cleaned text.
     */
    public parseLine(text: string): ParsedMetadata {
        if (this._config.todoTxtCompatibility) {
            return this.parseTodoTxtLine(text);
        }

        const allowedKeys = this._config.metadataKeys;

        // Mask markdown
        const maskedText = TaskParser.maskMarkdown(text);

        // Track ranges to remove from the text (to generate clean label)
        const rangesToRemove: { start: number, end: number }[] = [];
        const markForRemoval = (index: number, length: number) => {
            rangesToRemove.push({ start: index, end: index + length });
        };

        // Extract priority
        let priority: string | undefined;
        const priorityMatch = PRIORITY_PATTERN.exec(maskedText);
        if (priorityMatch) {
            priority = priorityMatch[1].replace(/[()]/g, '');
            markForRemoval(priorityMatch.index, priorityMatch[0].length);
        }

        const projects: string[] = [];
        const contexts: string[] = [];
        const tags: string[] = [];
        let due: string | undefined;
        let completedAt: string | undefined;
        const metadata: Record<string, string> = {};

        // Helper for iterative regex extraction
        const extractMatches = (regex: RegExp, callback: (match: RegExpExecArray) => void) => {
            let m;
            regex.lastIndex = 0;
            while ((m = regex.exec(maskedText)) !== null) {
                callback(m);
                if (regex.lastIndex === m.index) {
                    regex.lastIndex++;
                }
            }
        };


        // Projects
        extractMatches(PROJECT_PATTERN, (m) => {
            projects.push(m[0].substring(1));
            markForRemoval(m.index, m[0].length);
        });

        // Contexts
        extractMatches(CONTEXT_PATTERN, (m) => {
            contexts.push(m[0].substring(1));
            markForRemoval(m.index, m[0].length);
        });

        // Hashtags
        extractMatches(TAG_PATTERN, (m) => {
            tags.push(m[2]);
            markForRemoval(m.index, m[0].length);
        });

        // Metadata (key:value)
        extractMatches(META_PATTERN, (m) => {
            const fullMatch = m[0];
            const [key, value] = fullMatch.split(':');

            if (key && value) {
                const isStandard = ([TAG_KEY, DUE_KEY, COMPLETED_KEY] as string[]).includes(key);

                // Filter
                if (allowedKeys.length > 0 && !isStandard && !allowedKeys.includes(key)) {
                    return;
                }

                // Assign
                if (key === TAG_KEY) {
                    tags.push(value);
                } else if (key === DUE_KEY) {
                    due = value;
                } else if (key === COMPLETED_KEY) {
                    completedAt = value;
                } else {
                    metadata[key] = value;
                }

                markForRemoval(m.index, fullMatch.length);
            }
        });

        // Generate clean text
        const cleanText = TaskParser.generateCleanText(text, rangesToRemove);

        return { priority, projects, contexts, tags, due, completedAt, metadata, cleanText };
    }

    /**
     * Parses a line in Todo.txt format.
     * Format: [x] [priority] [completion date] [creation date] description [contexts] [projects]
     */
    private parseTodoTxtLine(text: string): ParsedMetadata {
        const trimmed = text.trim();
        if (!trimmed) {
            return {
                projects: [],
                contexts: [],
                tags: [],
                metadata: {},
                cleanText: ''
            };
        }

        let remaining = trimmed;
        let isCompleted = false;
        let priority: string | undefined;
        let completedAt: string | undefined;
        let createdAt: string | undefined;

        // Check for completion marker
        if (remaining.startsWith('x ')) {
            isCompleted = true;
            remaining = remaining.substring(2);
        }

        // Check for priority (A)-(Z)
        const priorityMatch = remaining.match(/^\(([A-Z])\)\s+/);
        if (priorityMatch) {
            priority = priorityMatch[1];
            remaining = remaining.substring(priorityMatch[0].length);
        }

        // Check for dates (YYYY-MM-DD)
        const datePattern = /^\d{4}-\d{2}-\d{2}\s+/;
        let dateMatch = remaining.match(datePattern);
        if (dateMatch) {
            if (isCompleted) {
                completedAt = dateMatch[0].trim();
            } else {
                createdAt = dateMatch[0].trim();
            }
            remaining = remaining.substring(dateMatch[0].length);

            // Second date if completed
            if (isCompleted) {
                dateMatch = remaining.match(datePattern);
                if (dateMatch) {
                    createdAt = dateMatch[0].trim();
                    remaining = remaining.substring(dateMatch[0].length);
                }
            }
        }

        // Now parse contexts and projects from remaining
        const projects: string[] = [];
        const contexts: string[] = [];
        const tags: string[] = [];

        // Extract projects and contexts
        const words = remaining.split(/\s+/);
        const cleanWords: string[] = [];

        for (const word of words) {
            if (word.startsWith('+')) {
                projects.push(word.substring(1));
            } else if (word.startsWith('@')) {
                contexts.push(word.substring(1));
            } else {
                cleanWords.push(word);
            }
        }

        const cleanText = cleanWords.join(' ');

        return {
            priority,
            projects,
            contexts,
            tags,
            due: undefined, // Todo.txt doesn't have due dates
            completedAt,
            isCompleted,
            metadata: createdAt ? { created: createdAt } : {},
            cleanText
        };
    }

    /**
     * Masks markdown code blocks and links in the text.
     */
    private static maskMarkdown(text: string): string {
        let maskedText = text;
        // Mask code blocks
        maskedText = maskedText.replace(/(`{1,3})[\s\S]*?\1/g, match => ' '.repeat(match.length));
        // Mask links: [label](url) -> [label](       )
        maskedText = maskedText.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (match, label, url) => {
            return `[${label}](${' '.repeat(url.length)})`;
        });
        return maskedText;
    }

    /**
     * Removes specified ranges from the text and cleans up extra spaces.
     */
    private static generateCleanText(text: string, rangesToRemove: { start: number, end: number }[]): string {
        rangesToRemove.sort((a, b) => b.start - a.start);

        let currentText = text;
        for (const range of rangesToRemove) {
            if (range.start >= 0 && range.end <= currentText.length) {
                currentText = currentText.substring(0, range.start) + currentText.substring(range.end);
            }
        }
        return currentText.replace(/\s+/g, ' ').trim();
    }
}

