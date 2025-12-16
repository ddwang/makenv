/**
 * TypeScript types/interfaces for makenv.
 */

/** Supported variable types for validation. */
export type VarType = 'string' | 'number' | 'boolean' | 'url' | 'enum';

/** Parsed annotation metadata for a template variable. */
export interface VarMetadata {
  required: boolean;
  varType: VarType;
  default?: string;
  enumValues: string[];
  secret: boolean;
  description?: string;
}

/** A single variable definition from the template. */
export interface TemplateVar {
  name: string;
  templateValue?: string;
  metadata: VarMetadata;
  precedingComments: string[];
  inlineComment?: string;
  lineNumber: number;
}

/** Complete parsed template with all variables and metadata. */
export interface ParsedTemplate {
  variables: TemplateVar[];
  headerComments: string[];
  sourcePath?: string;
}

/** A variable with its resolved value and source. */
export interface ResolvedVar {
  name: string;
  value: string;
  source: 'default' | 'existing' | 'user' | 'cli';
}

/** Record of a change for diff display. */
export interface ChangeRecord {
  name: string;
  action: 'added' | 'changed' | 'unchanged';
  oldValue?: string;
  newValue?: string;
  isSecret: boolean;
}

/** Result of validating a value against its type. */
export interface ValidationResult {
  valid: boolean;
  error?: string;
  normalized?: string;
}

/** Default metadata values. */
export function defaultMetadata(): VarMetadata {
  return {
    required: false,
    varType: 'string',
    enumValues: [],
    secret: false,
  };
}
