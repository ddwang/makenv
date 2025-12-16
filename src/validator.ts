/**
 * Value validation for environment variables.
 */

import type { ParsedTemplate, ResolvedVar, ValidationResult, VarMetadata } from './types.js';

const SPECIAL_FLOAT_RE = /^[+-]?(?:nan|inf|infinity)$/i;
const DIGITS = '[0-9](?:_?[0-9])*';
const EXP = `[eE][+-]?${DIGITS}`;
const FLOAT_RE = new RegExp(`^[+-]?(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:${EXP})?$`);

const TRUE_LITERALS = new Set(['true', '1', 'yes', 'on']);
const FALSE_LITERALS = new Set(['false', '0', 'no', 'off']);

function invalidNumber(value: string): ValidationResult {
  return {
    valid: false,
    error: `'${value}' is not a valid number`,
  };
}

function invalidUrlMissingSchemeOrHost(value: string): ValidationResult {
  return {
    valid: false,
    error: `'${value}' is not a valid URL (missing scheme or host)`,
  };
}

/**
 * Parse common boolean-like values.
 * Returns null if value is not a recognized boolean literal.
 */
export function parseBooleanLike(value: string): boolean | null {
  const normalized = value.toLowerCase().trim();
  if (TRUE_LITERALS.has(normalized)) return true;
  if (FALSE_LITERALS.has(normalized)) return false;
  return null;
}

/**
 * Validate a value against its metadata constraints.
 */
export function validate(value: string, metadata: VarMetadata): ValidationResult {
  // Check required constraint
  if (metadata.required && !value) {
    return {
      valid: false,
      error: 'Value is required',
    };
  }

  // Empty value is valid for non-required fields
  if (!value) {
    return { valid: true, normalized: value };
  }

  // Type-specific validation
  switch (metadata.varType) {
    case 'string':
      return validateString(value);
    case 'number':
      return validateNumber(value);
    case 'boolean':
      return validateBoolean(value);
    case 'url':
      return validateUrl(value);
    case 'enum':
      return validateEnum(value, metadata.enumValues);
    default:
      return validateString(value);
  }
}

/**
 * Validate a string value (always valid).
 */
export function validateString(value: string): ValidationResult {
  return { valid: true, normalized: value };
}

/**
 * Validate a numeric value (int or float).
 */
export function validateNumber(value: string): ValidationResult {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return invalidNumber(value);
  }

  // Match Python's `float(...)` behavior for special values.
  if (SPECIAL_FLOAT_RE.test(trimmed)) {
    return { valid: true, normalized: value };
  }

  // Match Python's decimal-float parsing, including underscores between digits.
  // Examples accepted by Python: "1_0", "1_0.5_0", "1.e+2_0", " 1 "
  if (!FLOAT_RE.test(trimmed)) {
    return invalidNumber(value);
  }

  const cleaned = trimmed.replace(/_/g, '');
  const num = Number(cleaned);
  if (Number.isNaN(num)) {
    return invalidNumber(value);
  }

  return { valid: true, normalized: value };
}

/**
 * Validate and normalize a boolean value.
 * Accepts: true, false, True, False, TRUE, FALSE, 1, 0, yes, no
 * Normalizes to: true or false
 */
export function validateBoolean(value: string): ValidationResult {
  const parsed = parseBooleanLike(value);
  if (parsed === true) return { valid: true, normalized: 'true' };
  if (parsed === false) return { valid: true, normalized: 'false' };

  return {
    valid: false,
    error: `'${value}' is not a valid boolean (expected true/false/1/0/yes/no)`,
  };
}

/**
 * Validate a URL value.
 */
export function validateUrl(value: string): ValidationResult {
  // Match Python's `urllib.parse.urlparse`-based validation:
  // valid if it has a scheme and either a netloc ("//host") or a path ("scheme:path").
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):(.*)$/.exec(value);
  if (!schemeMatch) {
    return invalidUrlMissingSchemeOrHost(value);
  }

  const rest = schemeMatch[2] ?? '';
  if (rest.startsWith('//')) {
    const afterSlashes = rest.slice(2);
    const firstDelim = afterSlashes.search(/[/?#]/);
    const netloc = firstDelim === -1 ? afterSlashes : afterSlashes.slice(0, firstDelim);
    const pathPlus = firstDelim === -1 ? '' : afterSlashes.slice(firstDelim);
    const path = pathPlus.split(/[?#]/, 1)[0] ?? '';

    if (netloc.length > 0 || path.length > 0) {
      return { valid: true, normalized: value };
    }

    return invalidUrlMissingSchemeOrHost(value);
  }

  const path = rest.split(/[?#]/, 1)[0] ?? '';
  if (path.length > 0) {
    return { valid: true, normalized: value };
  }

  return invalidUrlMissingSchemeOrHost(value);
}

/**
 * Validate a value against allowed enum values.
 */
export function validateEnum(value: string, allowed: string[]): ValidationResult {
  if (allowed.length === 0) {
    // No enum values defined, treat as string
    return { valid: true, normalized: value };
  }

  if (allowed.includes(value)) {
    return { valid: true, normalized: value };
  }

  const options = allowed.join(', ');
  return {
    valid: false,
    error: `'${value}' is not valid (expected one of: ${options})`,
  };
}

export interface TemplateValidationSummary {
  missingRequired: string[];
  errors: Array<[string, string]>;
}

/**
 * Validate an env record against a template's metadata.
 * Missing required values are reported separately from validation errors.
 */
export function validateTemplateValues(
  template: ParsedTemplate,
  values: Record<string, string | undefined>
): TemplateValidationSummary {
  const missingRequired: string[] = [];
  const errors: Array<[string, string]> = [];

  for (const variable of template.variables) {
    const value = values[variable.name] ?? '';

    if (variable.metadata.required && !value) {
      missingRequired.push(variable.name);
      continue;
    }

    if (!value) continue;

    const result = validate(value, variable.metadata);
    if (!result.valid && result.error) {
      errors.push([variable.name, result.error]);
    }
  }

  return { missingRequired, errors };
}

/**
 * Validate resolved values against a template.
 */
export function validateResolvedValues(
  template: ParsedTemplate,
  resolved: ResolvedVar[]
): TemplateValidationSummary {
  const values = new Map(resolved.map(v => [v.name, v.value]));
  const record: Record<string, string | undefined> = {};
  for (const variable of template.variables) {
    record[variable.name] = values.get(variable.name);
  }
  return validateTemplateValues(template, record);
}
