import { describe, it, expect } from 'vitest';
import {
  generateContent,
  needsQuoting,
  quoteValue,
} from '../src/writer.js';
import type { ParsedTemplate, ResolvedVar } from '../src/types.js';
import { defaultMetadata } from '../src/types.js';

const simpleTemplate: ParsedTemplate = {
  variables: [
    {
      name: 'DATABASE_URL',
      metadata: defaultMetadata(),
      precedingComments: ['# Database connection'],
      lineNumber: 2,
    },
    {
      name: 'PORT',
      templateValue: '3000',
      metadata: defaultMetadata(),
      precedingComments: [],
      lineNumber: 3,
    },
  ],
  headerComments: ['# Application Config'],
};

describe('needsQuoting', () => {
  it('should not quote simple value', () => {
    expect(needsQuoting('hello')).toBe(false);
  });

  it('should not quote empty value', () => {
    expect(needsQuoting('')).toBe(false);
  });

  it('should quote value with space', () => {
    expect(needsQuoting('hello world')).toBe(true);
  });

  it('should quote value with hash', () => {
    expect(needsQuoting('value#comment')).toBe(true);
  });

  it('should quote value with tab', () => {
    expect(needsQuoting('hello\tworld')).toBe(true);
  });

  it('should quote value starting with quote', () => {
    expect(needsQuoting('"hello')).toBe(true);
    expect(needsQuoting("'hello")).toBe(true);
  });
});

describe('quoteValue', () => {
  it('should wrap value in quotes', () => {
    expect(quoteValue('hello')).toBe('"hello"');
  });

  it('should escape internal quotes', () => {
    expect(quoteValue('say "hello"')).toBe('"say \\"hello\\""');
  });

  it('should escape backslashes', () => {
    expect(quoteValue('path\\to\\file')).toBe('"path\\\\to\\\\file"');
  });
});

describe('generateContent', () => {
  it('should generate simple content', () => {
    const resolved: ResolvedVar[] = [
      { name: 'DATABASE_URL', value: 'postgres://localhost', source: 'user' },
      { name: 'PORT', value: '8080', source: 'user' },
    ];
    const content = generateContent(simpleTemplate, resolved);
    expect(content).toContain('DATABASE_URL=postgres://localhost');
    expect(content).toContain('PORT=8080');
  });

  it('should preserve header comments', () => {
    const resolved: ResolvedVar[] = [
      { name: 'DATABASE_URL', value: 'postgres://localhost', source: 'user' },
      { name: 'PORT', value: '8080', source: 'user' },
    ];
    const content = generateContent(simpleTemplate, resolved);
    expect(content).toContain('# Application Config');
  });

  it('should preserve variable comments', () => {
    const resolved: ResolvedVar[] = [
      { name: 'DATABASE_URL', value: 'postgres://localhost', source: 'user' },
      { name: 'PORT', value: '8080', source: 'user' },
    ];
    const content = generateContent(simpleTemplate, resolved);
    expect(content).toContain('# Database connection');
  });

  it('should quote values with spaces', () => {
    const resolved: ResolvedVar[] = [
      { name: 'DATABASE_URL', value: 'hello world', source: 'user' },
      { name: 'PORT', value: '8080', source: 'user' },
    ];
    const content = generateContent(simpleTemplate, resolved);
    expect(content).toContain('DATABASE_URL="hello world"');
  });

  it('should include extra vars', () => {
    const resolved: ResolvedVar[] = [
      { name: 'DATABASE_URL', value: 'postgres://localhost', source: 'user' },
      { name: 'PORT', value: '8080', source: 'user' },
    ];
    const extra = { CUSTOM_VAR: 'custom_value' };
    const content = generateContent(simpleTemplate, resolved, extra);
    expect(content).toContain('CUSTOM_VAR=custom_value');
  });

  it('should end with trailing newline', () => {
    const resolved: ResolvedVar[] = [
      { name: 'DATABASE_URL', value: 'postgres://localhost', source: 'user' },
      { name: 'PORT', value: '8080', source: 'user' },
    ];
    const content = generateContent(simpleTemplate, resolved);
    expect(content.endsWith('\n')).toBe(true);
  });
});
