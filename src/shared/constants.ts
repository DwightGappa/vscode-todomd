
/**
 * Shared constants for Todo MMD extension.
 */

// Symbols
export const CONTEXT_SYMBOL = '@';
export const PROJECT_SYMBOL = '+';
export const TAG_SYMBOL = '#';

// Keys
export const TAG_KEY = 'tag';
export const DUE_KEY = 'due';
export const COMPLETED_KEY = 'completed';

// Regex Patterns
// Task lines: "- [ ] " or "- [x] "
export const TASK_LINE_PATTERN = /^\s*-\s*\[([ xX])\]/;
// Completed Task lines: "- [x] " or "- [X] "
export const COMPLETED_TASK_PATTERN = /^\s*-\s*\[[xX]\]/;
// List lines that are NOT tasks: "- "
export const LIST_LINE_PATTERN = /^\s*-\s+(?!\[[ xX]\])/;
// Projects: +Project
export const PROJECT_PATTERN = /\+\S+/g;
// Contexts: @Context
export const CONTEXT_PATTERN = /@\S+/g;
// Priority: (A) - (Z) at the beginning of the text
export const PRIORITY_PATTERN = /^\s*(\([A-Z]\))\s+/;
// Metadata: key:value
export const META_PATTERN = /[^:\s]+:[^:\s]+/g;
// Tags: #tag
export const TAG_PATTERN = /(^|\s)#([a-zA-Z0-9_-]+)/g;
