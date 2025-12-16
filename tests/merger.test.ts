import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  loadExisting,
  resolveValues,
  computeChanges,
  getExtraVariables,
} from '../src/merger.js';
import type { ParsedTemplate } from '../src/types.js';
import { defaultMetadata } from '../src/types.js';

const simpleTemplate: ParsedTemplate = {
  variables: [
    {
      name: 'DATABASE_URL',
      metadata: defaultMetadata(),
      precedingComments: [],
      lineNumber: 1,
    },
    {
      name: 'PORT',
      templateValue: '3000',
      metadata: { ...defaultMetadata(), default: '3000' },
      precedingComments: [],
      lineNumber: 2,
    },
    {
      name: 'DEBUG',
      templateValue: 'false',
      metadata: defaultMetadata(),
      precedingComments: [],
      lineNumber: 3,
    },
  ],
  headerComments: [],
};

describe('loadExisting', () => {
  const testFile = join(tmpdir(), `test-${Date.now()}.env`);

  afterEach(() => {
    if (existsSync(testFile)) {
      unlinkSync(testFile);
    }
  });

  it('should load simple .env file', () => {
    writeFileSync(testFile, 'DATABASE_URL=postgres://localhost/db\nPORT=8080\n');
    const result = loadExisting(testFile);
    expect(result['DATABASE_URL']).toBe('postgres://localhost/db');
    expect(result['PORT']).toBe('8080');
  });

  it('should return empty object for nonexistent file', () => {
    const result = loadExisting('/nonexistent/path');
    expect(result).toEqual({});
  });

  it('should skip comments', () => {
    writeFileSync(testFile, '# This is a comment\nKEY=value\n');
    const result = loadExisting(testFile);
    expect(Object.keys(result)).toHaveLength(1);
    expect(result['KEY']).toBe('value');
  });

  it('should skip empty lines', () => {
    writeFileSync(testFile, 'KEY1=value1\n\n\nKEY2=value2\n');
    const result = loadExisting(testFile);
    expect(Object.keys(result)).toHaveLength(2);
  });

  it('should handle quoted values', () => {
    writeFileSync(testFile, 'MESSAGE="Hello World"\n');
    const result = loadExisting(testFile);
    expect(result['MESSAGE']).toBe('Hello World');
  });
});

describe('resolveValues', () => {
  it('should give CLI vars highest priority', () => {
    const result = resolveValues(
      simpleTemplate,
      { PORT: '8080' },
      { PORT: '9000' },
      { PORT: '5000' }
    );
    const portVar = result.find(v => v.name === 'PORT');
    expect(portVar?.value).toBe('5000');
    expect(portVar?.source).toBe('cli');
  });

  it('should prefer user input over existing', () => {
    const result = resolveValues(
      simpleTemplate,
      { PORT: '8080' },
      { PORT: '9000' },
      {}
    );
    const portVar = result.find(v => v.name === 'PORT');
    expect(portVar?.value).toBe('9000');
    expect(portVar?.source).toBe('user');
  });

  it('should prefer existing over default', () => {
    const result = resolveValues(
      simpleTemplate,
      { PORT: '8080' },
      {},
      {}
    );
    const portVar = result.find(v => v.name === 'PORT');
    expect(portVar?.value).toBe('8080');
    expect(portVar?.source).toBe('existing');
  });

  it('should fall back to default', () => {
    const result = resolveValues(
      simpleTemplate,
      {},
      {},
      {}
    );
    const portVar = result.find(v => v.name === 'PORT');
    expect(portVar?.value).toBe('3000');
    expect(portVar?.source).toBe('default');
  });

  it('should use template value as default', () => {
    const result = resolveValues(
      simpleTemplate,
      {},
      {},
      {}
    );
    const debugVar = result.find(v => v.name === 'DEBUG');
    expect(debugVar?.value).toBe('false');
  });
});

describe('computeChanges', () => {
  it('should detect added variables', () => {
    const resolved = [{ name: 'DATABASE_URL', value: 'postgres://localhost', source: 'user' as const }];
    const changes = computeChanges(simpleTemplate, {}, resolved);
    expect(changes[0].action).toBe('added');
  });

  it('should detect changed variables', () => {
    const resolved = [{ name: 'PORT', value: '9000', source: 'user' as const }];
    const changes = computeChanges(simpleTemplate, { PORT: '3000' }, resolved);
    expect(changes[0].action).toBe('changed');
    expect(changes[0].oldValue).toBe('3000');
    expect(changes[0].newValue).toBe('9000');
  });

  it('should detect unchanged variables', () => {
    const resolved = [{ name: 'PORT', value: '3000', source: 'existing' as const }];
    const changes = computeChanges(simpleTemplate, { PORT: '3000' }, resolved);
    expect(changes[0].action).toBe('unchanged');
  });
});

describe('getExtraVariables', () => {
  it('should find extra variables', () => {
    const existing = {
      DATABASE_URL: 'postgres://localhost',
      CUSTOM_VAR: 'custom',
      ANOTHER_VAR: 'another',
    };
    const result = getExtraVariables(existing, simpleTemplate);
    expect(result['CUSTOM_VAR']).toBe('custom');
    expect(result['ANOTHER_VAR']).toBe('another');
    expect(result['DATABASE_URL']).toBeUndefined();
  });

  it('should return empty object when no extras', () => {
    const existing = { DATABASE_URL: 'postgres://localhost' };
    const result = getExtraVariables(existing, simpleTemplate);
    expect(Object.keys(result)).toHaveLength(0);
  });
});
