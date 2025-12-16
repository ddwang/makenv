/**
 * Value merging and resolution logic.
 */

import { readFileSync, existsSync } from 'node:fs';
import type { ChangeRecord, ParsedTemplate, ResolvedVar } from './types.js';

/**
 * Load key=value pairs from an existing .env file.
 */
export function loadExisting(path: string): Record<string, string> {
  if (!existsSync(path)) {
    return {};
  }

  const values: Record<string, string> = {};
  const content = readFileSync(path, 'utf-8');

  for (const line of content.split('\n')) {
    const stripped = line.trim();
    if (!stripped || stripped.startsWith('#')) {
      continue;
    }

    // Parse KEY=VALUE
    const eqIndex = stripped.indexOf('=');
    if (eqIndex !== -1) {
      const key = stripped.slice(0, eqIndex).trim();
      let value = stripped.slice(eqIndex + 1).trim();
      value = parseValue(value);
      values[key] = value;
    }
  }

  return values;
}

/**
 * Load variables from a JSON or .env file.
 */
export function loadVarsFile(path: string): Record<string, string> {
  const content = readFileSync(path, 'utf-8');

  // Try JSON first
  if (path.toLowerCase().endsWith('.json')) {
    try {
      const data = JSON.parse(content);
      if (typeof data !== 'object' || data === null || Array.isArray(data)) {
        throw new Error(`JSON file must contain an object, got ${typeof data}`);
      }
      const result: Record<string, string> = {};
      for (const [k, v] of Object.entries(data)) {
        result[k] = String(v);
      }
      return result;
    } catch (e) {
      throw new Error(`Invalid JSON: ${e instanceof Error ? e.message : e}`);
    }
  }

  // Treat as .env format
  return loadExisting(path);
}

/**
 * Resolve values for all template variables.
 *
 * Resolution priority (highest to lowest):
 * 1. CLI --var overrides
 * 2. User input from wizard
 * 3. Existing values from target file
 * 4. Template @default annotation
 * 5. Template value (right side of KEY=VALUE)
 */
export function resolveValues(
  template: ParsedTemplate,
  existing: Record<string, string>,
  userInput: Record<string, string>,
  cliVars: Record<string, string>
): ResolvedVar[] {
  const resolved: ResolvedVar[] = [];

  for (const variable of template.variables) {
    const name = variable.name;
    let value: string;
    let source: ResolvedVar['source'];

    if (name in cliVars) {
      value = cliVars[name];
      source = 'cli';
    } else if (name in userInput) {
      value = userInput[name];
      source = 'user';
    } else if (name in existing) {
      value = existing[name];
      source = 'existing';
    } else if (variable.metadata.default !== undefined) {
      value = variable.metadata.default;
      source = 'default';
    } else if (variable.templateValue !== undefined) {
      value = variable.templateValue;
      source = 'default';
    } else {
      value = '';
      source = 'default';
    }

    resolved.push({ name, value, source });
  }

  return resolved;
}

/**
 * Compute changes between existing and resolved values.
 */
export function computeChanges(
  template: ParsedTemplate,
  existing: Record<string, string>,
  resolved: ResolvedVar[]
): ChangeRecord[] {
  // Build metadata lookup
  const metadataMap = new Map(
    template.variables.map(v => [v.name, v.metadata])
  );

  const changes: ChangeRecord[] = [];

  for (const res of resolved) {
    const oldValue = existing[res.name];
    const isSecret = metadataMap.get(res.name)?.secret ?? false;

    let action: ChangeRecord['action'];
    if (oldValue === undefined) {
      action = 'added';
    } else if (oldValue !== res.value) {
      action = 'changed';
    } else {
      action = 'unchanged';
    }

    changes.push({
      name: res.name,
      action,
      oldValue,
      newValue: res.value,
      isSecret,
    });
  }

  return changes;
}

/**
 * Get variables that exist in target but not in template.
 */
export function getExtraVariables(
  existing: Record<string, string>,
  template: ParsedTemplate
): Record<string, string> {
  const templateNames = new Set(template.variables.map(v => v.name));
  const extra: Record<string, string> = {};

  for (const [key, value] of Object.entries(existing)) {
    if (!templateNames.has(key)) {
      extra[key] = value;
    }
  }

  return extra;
}

/**
 * Parse a value, handling quotes and inline comments.
 */
function parseValue(value: string): string {
  if (!value) {
    return '';
  }

  // Handle quoted values
  if (value.startsWith('"')) {
    const match = value.match(/^"([^"\\]*(?:\\.[^"\\]*)*)"/)
    if (match) {
      return match[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    }
  } else if (value.startsWith("'")) {
    const match = value.match(/^'([^']*)'/)
    if (match) {
      return match[1];
    }
  }

  // Unquoted value - remove inline comment
  if (value.includes('#')) {
    value = value.split('#')[0].trim();
  }

  return value;
}
