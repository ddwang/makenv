/**
 * File writing with format preservation.
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { ParsedTemplate, ResolvedVar } from './types.js';
import { stripAnnotations } from './annotations.js';

/**
 * Generate .env file content preserving template structure.
 */
export function generateContent(
  template: ParsedTemplate,
  resolved: ResolvedVar[],
  extraVars?: Record<string, string>
): string {
  const lines: string[] = [];

  // Add header comments
  for (const comment of template.headerComments) {
    lines.push(comment);
  }

  // Build resolved value lookup
  const resolvedMap = new Map(resolved.map(v => [v.name, v.value]));

  // Add variables in template order
  for (const variable of template.variables) {
    // Add preceding comments
    for (const comment of variable.precedingComments) {
      lines.push(comment);
    }

    // Get resolved value
    const value = resolvedMap.get(variable.name) ?? '';

    // Format the line
    const formattedValue = needsQuoting(value) ? quoteValue(value) : value;
    let line = `${variable.name}=${formattedValue}`;

    // Add inline comment if present (strip annotations for cleaner output)
    if (variable.inlineComment) {
      const cleanComment = stripAnnotations(variable.inlineComment);
      if (cleanComment) {
        line = `${line}  # ${cleanComment}`;
      }
    }

    lines.push(line);
  }

  // Add extra variables not in template
  if (extraVars && Object.keys(extraVars).length > 0) {
    if (lines.length > 0 && lines[lines.length - 1] !== '') {
      lines.push('');
    }
    lines.push('# Additional variables (not in template)');
    for (const [name, value] of Object.entries(extraVars)) {
      const formattedValue = needsQuoting(value) ? quoteValue(value) : value;
      lines.push(`${name}=${formattedValue}`);
    }
  }

  // Join with newline, ensure trailing newline
  let content = lines.join('\n');
  if (content && !content.endsWith('\n')) {
    content += '\n';
  }

  return content;
}

/**
 * Write content to file with normalized line endings.
 */
export function writeFile(path: string, content: string): void {
  // Normalize to Unix line endings
  content = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Ensure parent directory exists
  const dir = dirname(path);
  mkdirSync(dir, { recursive: true });

  writeFileSync(path, content, 'utf-8');
}

/**
 * Check if a value needs to be quoted.
 */
export function needsQuoting(value: string): boolean {
  if (!value) {
    return false;
  }

  // Quote if contains spaces, tabs, newlines, or hash
  if (/[\s#]/.test(value)) {
    return true;
  }

  // Quote if starts with a quote character
  if (value.startsWith('"') || value.startsWith("'")) {
    return true;
  }

  return false;
}

/**
 * Quote a value with double quotes.
 */
export function quoteValue(value: string): string {
  // Escape backslashes and quotes
  const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `"${escaped}"`;
}
