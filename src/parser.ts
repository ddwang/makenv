/**
 * Template parsing with annotation extraction.
 */

import { readFileSync } from 'node:fs';
import type { ParsedTemplate, TemplateVar, VarMetadata, VarType } from './types.js';
import { defaultMetadata } from './types.js';
import { stripAnnotations } from './annotations.js';

// Regex patterns for annotation extraction
const ANNOTATION_REQUIRED = /@required(?:\s+(true|false))?/i;
const ANNOTATION_SECRET = /@secret(?:\s+(true|false))?/i;
const ANNOTATION_TYPE = /@type\s+(\w+)/i;
const ANNOTATION_ENUM = /@enum\s+([^\s@]+)/i;
const ANNOTATION_DEFAULT = /@default\s+([^\s@]+)/i;

// Pattern for KEY=VALUE line
const LINE_PATTERN = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*((?:[^#"']|"[^"]*"|'[^']*')*?)(?:\s*#\s*(.*))?$/;

// Pattern for KEY without value
const KEY_ONLY_PATTERN = /^([A-Za-z_][A-Za-z0-9_]*)\s*$/;

/**
 * Parse template content into structured representation.
 */
export function parseTemplate(content: string): ParsedTemplate {
  const lines = content.split('\n');
  const variables: TemplateVar[] = [];
  const headerComments: string[] = [];
  let pendingComments: string[] = [];
  let foundFirstVar = false;

  for (let lineNumber = 1; lineNumber <= lines.length; lineNumber++) {
    const line = lines[lineNumber - 1];
    const stripped = line.trim();

    // Empty line
    if (!stripped) {
      if (pendingComments.length > 0 || foundFirstVar) {
        pendingComments.push(line);
      } else {
        headerComments.push(line);
      }
      continue;
    }

    // Comment line
    if (stripped.startsWith('#')) {
      pendingComments.push(line);
      continue;
    }

    // Try to parse as variable line
    const variable = parseVariableLine(stripped, lineNumber, pendingComments);
    if (variable) {
      foundFirstVar = true;
      variables.push(variable);
      pendingComments = [];
    } else {
      // Non-parseable line, treat as comment/preserve
      pendingComments.push(line);
    }
  }

  return {
    variables,
    headerComments,
  };
}

/**
 * Parse a template file.
 */
export function parseFile(path: string): ParsedTemplate {
  const content = readFileSync(path, 'utf-8');
  const template = parseTemplate(content);
  return {
    ...template,
    sourcePath: path,
  };
}

/**
 * Parse a single variable line.
 */
function parseVariableLine(
  line: string,
  lineNumber: number,
  precedingComments: string[]
): TemplateVar | null {
  // Try KEY=VALUE pattern
  let match = LINE_PATTERN.exec(line);
  if (match) {
    const name = match[1];
    const rawValue = match[2]?.trim();
    const value = rawValue ? unquote(rawValue) : undefined;
    const inlineComment = match[3];

    const metadata = extractAnnotations(precedingComments, inlineComment);

    return {
      name,
      templateValue: value || undefined,
      metadata,
      precedingComments: [...precedingComments],
      inlineComment,
      lineNumber,
    };
  }

  // Try KEY only pattern
  match = KEY_ONLY_PATTERN.exec(line);
  if (match) {
    const name = match[1];
    const metadata = extractAnnotations(precedingComments, undefined);

    return {
      name,
      templateValue: undefined,
      metadata,
      precedingComments: [...precedingComments],
      inlineComment: undefined,
      lineNumber,
    };
  }

  return null;
}

/**
 * Extract annotation metadata from comments.
 */
function extractAnnotations(
  comments: string[],
  inlineComment: string | undefined
): VarMetadata {
  const metadata = defaultMetadata();
  const descriptionParts: string[] = [];

  // Combine all text sources for annotation scanning
  const allText: string[] = [];
  for (const comment of comments) {
    const text = comment.trim().replace(/^#\s*/, '');
    allText.push(text);
  }
  if (inlineComment) {
    allText.push(inlineComment);
  }

  const fullText = allText.join(' ');

  // Extract @required
  let m = ANNOTATION_REQUIRED.exec(fullText);
  if (m) {
    const flag = m[1];
    metadata.required = flag === undefined || flag.toLowerCase() === 'true';
  }

  // Extract @secret
  m = ANNOTATION_SECRET.exec(fullText);
  if (m) {
    const flag = m[1];
    metadata.secret = flag === undefined || flag.toLowerCase() === 'true';
  }

  // Extract @type
  m = ANNOTATION_TYPE.exec(fullText);
  if (m) {
    const typeStr = m[1].toLowerCase() as VarType;
    if (['string', 'number', 'boolean', 'url', 'enum'].includes(typeStr)) {
      metadata.varType = typeStr;
    }
  }

  // Extract @enum
  m = ANNOTATION_ENUM.exec(fullText);
  if (m) {
    const valuesStr = m[1];
    metadata.enumValues = valuesStr.split(',').map(v => v.trim()).filter(Boolean);
    if (metadata.enumValues.length > 0) {
      metadata.varType = 'enum';
    }
  }

  // Extract @default
  m = ANNOTATION_DEFAULT.exec(fullText);
  if (m) {
    metadata.default = m[1];
  }

  // Build description from non-annotation comment lines
  for (const text of allText) {
    const cleaned = stripAnnotations(text);
    if (cleaned && !cleaned.startsWith('@')) {
      descriptionParts.push(cleaned);
    }
  }

  if (descriptionParts.length > 0) {
    metadata.description = descriptionParts.join(' ');
  }

  return metadata;
}

/**
 * Remove surrounding quotes from a value.
 */
function unquote(value: string): string {
  if (value.length >= 2) {
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
      return value.slice(1, -1);
    }
  }
  return value;
}
