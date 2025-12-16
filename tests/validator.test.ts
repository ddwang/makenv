import { describe, it, expect } from 'vitest';
import {
  validate,
  validateString,
  validateNumber,
  validateBoolean,
  validateUrl,
  validateEnum,
  validateResolvedValues,
  validateTemplateValues,
} from '../src/validator.js';
import { defaultMetadata } from '../src/types.js';
import type { ParsedTemplate, ResolvedVar } from '../src/types.js';

describe('validateString', () => {
  it('should accept any string', () => {
    const result = validateString('hello world');
    expect(result.valid).toBe(true);
  });

  it('should accept empty string', () => {
    const result = validateString('');
    expect(result.valid).toBe(true);
  });

  it('should accept special characters', () => {
    const result = validateString('!@#$%^&*()');
    expect(result.valid).toBe(true);
  });
});

describe('validateNumber', () => {
  it('should accept integer', () => {
    const result = validateNumber('42');
    expect(result.valid).toBe(true);
  });

  it('should accept float', () => {
    const result = validateNumber('3.14');
    expect(result.valid).toBe(true);
  });

  it('should accept negative number', () => {
    const result = validateNumber('-17');
    expect(result.valid).toBe(true);
  });

  it('should accept zero', () => {
    const result = validateNumber('0');
    expect(result.valid).toBe(true);
  });

  it('should reject non-numeric string', () => {
    const result = validateNumber('abc');
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();
  });

  it('should reject empty string', () => {
    const result = validateNumber('');
    expect(result.valid).toBe(false);
  });

  it('should reject whitespace-only string', () => {
    const result = validateNumber('   ');
    expect(result.valid).toBe(false);
  });

  it('should accept underscores between digits', () => {
    const result = validateNumber('1_0.5_0');
    expect(result.valid).toBe(true);
  });

  it.each(['nan', 'NaN', 'inf', '-inf', 'Infinity', '-Infinity', '+infinity'])(
    'should accept special float token %s',
    (value) => {
      const result = validateNumber(value);
      expect(result.valid).toBe(true);
    }
  );
});

describe('validateBoolean', () => {
  it.each(['true', 'True', 'TRUE'])('should accept %s as true', (value) => {
    const result = validateBoolean(value);
    expect(result.valid).toBe(true);
    expect(result.normalized).toBe('true');
  });

  it.each(['false', 'False', 'FALSE'])('should accept %s as false', (value) => {
    const result = validateBoolean(value);
    expect(result.valid).toBe(true);
    expect(result.normalized).toBe('false');
  });

  it('should normalize 1 to true', () => {
    const result = validateBoolean('1');
    expect(result.valid).toBe(true);
    expect(result.normalized).toBe('true');
  });

  it('should normalize 0 to false', () => {
    const result = validateBoolean('0');
    expect(result.valid).toBe(true);
    expect(result.normalized).toBe('false');
  });

  it('should normalize yes to true', () => {
    const result = validateBoolean('yes');
    expect(result.valid).toBe(true);
    expect(result.normalized).toBe('true');
  });

  it('should normalize no to false', () => {
    const result = validateBoolean('no');
    expect(result.valid).toBe(true);
    expect(result.normalized).toBe('false');
  });

  it('should reject invalid boolean', () => {
    const result = validateBoolean('maybe');
    expect(result.valid).toBe(false);
  });
});

describe('validateUrl', () => {
  it('should accept HTTP URL', () => {
    const result = validateUrl('http://example.com');
    expect(result.valid).toBe(true);
  });

  it('should accept HTTPS URL', () => {
    const result = validateUrl('https://example.com/path?query=1');
    expect(result.valid).toBe(true);
  });

  it('should accept PostgreSQL URL', () => {
    const result = validateUrl('postgres://user:pass@localhost:5432/db');
    expect(result.valid).toBe(true);
  });

  it('should accept MySQL URL', () => {
    const result = validateUrl('mysql://localhost/db');
    expect(result.valid).toBe(true);
  });

  it('should reject invalid URL', () => {
    const result = validateUrl('not-a-url');
    expect(result.valid).toBe(false);
  });

  it('should reject empty URL', () => {
    const result = validateUrl('');
    expect(result.valid).toBe(false);
  });
});

describe('validateEnum', () => {
  it('should accept valid enum value', () => {
    const result = validateEnum('development', ['development', 'staging', 'production']);
    expect(result.valid).toBe(true);
  });

  it('should reject invalid enum value', () => {
    const result = validateEnum('testing', ['development', 'staging', 'production']);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('testing');
  });

  it('should be case-sensitive', () => {
    const result = validateEnum('DEVELOPMENT', ['development', 'staging', 'production']);
    expect(result.valid).toBe(false);
  });

  it('should allow any value with empty enum list', () => {
    const result = validateEnum('anything', []);
    expect(result.valid).toBe(true);
  });
});

describe('validate with metadata', () => {
  it('should fail on required empty value', () => {
    const metadata = { ...defaultMetadata(), required: true };
    const result = validate('', metadata);
    expect(result.valid).toBe(false);
    expect(result.error?.toLowerCase()).toContain('required');
  });

  it('should pass on required with value', () => {
    const metadata = { ...defaultMetadata(), required: true };
    const result = validate('value', metadata);
    expect(result.valid).toBe(true);
  });

  it('should pass on optional empty value', () => {
    const metadata = { ...defaultMetadata(), required: false };
    const result = validate('', metadata);
    expect(result.valid).toBe(true);
  });

  it('should use number validation for number type', () => {
    const metadata = { ...defaultMetadata(), varType: 'number' as const };
    const result = validate('abc', metadata);
    expect(result.valid).toBe(false);
  });

  it('should normalize boolean value', () => {
    const metadata = { ...defaultMetadata(), varType: 'boolean' as const };
    const result = validate('yes', metadata);
    expect(result.valid).toBe(true);
    expect(result.normalized).toBe('true');
  });

  it('should validate enum with metadata', () => {
    const metadata = {
      ...defaultMetadata(),
      varType: 'enum' as const,
      enumValues: ['a', 'b', 'c'],
    };
    const result = validate('d', metadata);
    expect(result.valid).toBe(false);
  });
});

describe('template-level validation helpers', () => {
  const template: ParsedTemplate = {
    headerComments: [],
    variables: [
      {
        name: 'REQUIRED',
        metadata: { ...defaultMetadata(), required: true },
        precedingComments: [],
        lineNumber: 1,
      },
      {
        name: 'PORT',
        metadata: { ...defaultMetadata(), varType: 'number' },
        precedingComments: [],
        lineNumber: 2,
      },
    ],
  };

  it('should report missing required separately from validation errors (record)', () => {
    const result = validateTemplateValues(template, { REQUIRED: '', PORT: 'abc' });
    expect(result.missingRequired).toEqual(['REQUIRED']);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.[0]).toBe('PORT');
  });

  it('should validate resolved values', () => {
    const resolved: ResolvedVar[] = [
      { name: 'REQUIRED', value: 'ok', source: 'user' },
      { name: 'PORT', value: '3000', source: 'default' },
    ];
    const result = validateResolvedValues(template, resolved);
    expect(result.missingRequired).toEqual([]);
    expect(result.errors).toEqual([]);
  });
});
