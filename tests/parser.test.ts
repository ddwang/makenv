import { describe, it, expect } from 'vitest';
import { parseTemplate } from '../src/parser.js';

describe('parseTemplate', () => {
  it('should parse empty template', () => {
    const result = parseTemplate('');
    expect(result.variables).toHaveLength(0);
  });

  it('should parse simple variable', () => {
    const result = parseTemplate('DATABASE_URL=postgres://localhost/db');
    expect(result.variables).toHaveLength(1);
    expect(result.variables[0].name).toBe('DATABASE_URL');
    expect(result.variables[0].templateValue).toBe('postgres://localhost/db');
  });

  it('should parse empty value', () => {
    const result = parseTemplate('API_KEY=');
    expect(result.variables).toHaveLength(1);
    expect(result.variables[0].name).toBe('API_KEY');
    expect(result.variables[0].templateValue).toBeUndefined();
  });

  it('should parse key only', () => {
    const result = parseTemplate('API_KEY');
    expect(result.variables).toHaveLength(1);
    expect(result.variables[0].name).toBe('API_KEY');
    expect(result.variables[0].templateValue).toBeUndefined();
  });

  it('should parse quoted value', () => {
    const result = parseTemplate('MESSAGE="Hello World"');
    expect(result.variables[0].templateValue).toBe('Hello World');
  });

  it('should parse single-quoted value', () => {
    const result = parseTemplate("MESSAGE='Hello World'");
    expect(result.variables[0].templateValue).toBe('Hello World');
  });

  it('should preserve comments', () => {
    const template = `# This is a description
# Another line
DATABASE_URL=`;
    const result = parseTemplate(template);
    expect(result.variables[0].precedingComments).toHaveLength(2);
  });

  it('should parse inline comment', () => {
    const result = parseTemplate('PORT=3000  # server port');
    expect(result.variables[0].inlineComment).toBe('server port');
  });
});

describe('annotation parsing', () => {
  it('should parse @required annotation', () => {
    const template = `# @required
API_KEY=`;
    const result = parseTemplate(template);
    expect(result.variables[0].metadata.required).toBe(true);
  });

  it('should parse @required false', () => {
    const template = `# @required false
API_KEY=`;
    const result = parseTemplate(template);
    expect(result.variables[0].metadata.required).toBe(false);
  });

  it('should parse @type number', () => {
    const template = `# @type number
PORT=`;
    const result = parseTemplate(template);
    expect(result.variables[0].metadata.varType).toBe('number');
  });

  it('should parse @type boolean', () => {
    const template = `# @type boolean
DEBUG=`;
    const result = parseTemplate(template);
    expect(result.variables[0].metadata.varType).toBe('boolean');
  });

  it('should parse @type url', () => {
    const template = `# @type url
CALLBACK_URL=`;
    const result = parseTemplate(template);
    expect(result.variables[0].metadata.varType).toBe('url');
  });

  it('should parse @enum annotation', () => {
    const template = `# @enum development,staging,production
ENVIRONMENT=`;
    const result = parseTemplate(template);
    expect(result.variables[0].metadata.varType).toBe('enum');
    expect(result.variables[0].metadata.enumValues).toEqual(['development', 'staging', 'production']);
  });

  it('should parse @default annotation', () => {
    const template = `# @default localhost
HOST=`;
    const result = parseTemplate(template);
    expect(result.variables[0].metadata.default).toBe('localhost');
  });

  it('should parse @secret annotation', () => {
    const template = `# @secret
API_KEY=`;
    const result = parseTemplate(template);
    expect(result.variables[0].metadata.secret).toBe(true);
  });

  it('should parse multiple annotations', () => {
    const template = `# @required
# @type url
# @secret
DATABASE_URL=`;
    const result = parseTemplate(template);
    const meta = result.variables[0].metadata;
    expect(meta.required).toBe(true);
    expect(meta.varType).toBe('url');
    expect(meta.secret).toBe(true);
  });

  it('should parse inline annotations', () => {
    const template = 'PORT=3000  # @type number @default 3000';
    const result = parseTemplate(template);
    const meta = result.variables[0].metadata;
    expect(meta.varType).toBe('number');
    expect(meta.default).toBe('3000');
  });

  it('should extract description from comment', () => {
    const template = `# Database connection string
# @required
DATABASE_URL=`;
    const result = parseTemplate(template);
    expect(result.variables[0].metadata.description).toContain('Database connection string');
  });
});

describe('multiple variables', () => {
  it('should parse multiple variables', () => {
    const template = `DATABASE_URL=
PORT=3000
DEBUG=false`;
    const result = parseTemplate(template);
    expect(result.variables).toHaveLength(3);
    expect(result.variables[0].name).toBe('DATABASE_URL');
    expect(result.variables[1].name).toBe('PORT');
    expect(result.variables[2].name).toBe('DEBUG');
  });

  it('should preserve order', () => {
    const template = `ZEBRA=1
APPLE=2
MANGO=3`;
    const result = parseTemplate(template);
    const names = result.variables.map(v => v.name);
    expect(names).toEqual(['ZEBRA', 'APPLE', 'MANGO']);
  });

  it('should track line numbers', () => {
    const template = `# Comment
DATABASE_URL=
PORT=3000`;
    const result = parseTemplate(template);
    expect(result.variables[0].lineNumber).toBe(2);
    expect(result.variables[1].lineNumber).toBe(3);
  });
});
