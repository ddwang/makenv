#!/usr/bin/env node
/**
 * Command-line interface for makenv.
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Command } from 'commander';
import chalk from 'chalk';
import { createSimpleBackup } from './backup.js';
import {
  computeChanges,
  getExtraVariables,
  loadExisting,
  loadVarsFile,
  resolveValues,
} from './merger.js';
import {
  formatJsonOutput,
  printChangesSummary,
  printDiff,
  printError,
  printMissingRequired,
  printSuccess,
  printValidationErrors,
} from './output.js';
import { parseFile } from './parser.js';
import { validateResolvedValues, validateTemplateValues } from './validator.js';
import { runWizard, confirmChanges } from './wizard.js';
import { generateContent, writeFile } from './writer.js';

// Get version from package.json
const packageJson = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf-8')
);
const VERSION = packageJson.version;

const program = new Command();

program
  .name('makenv')
  .description('CLI wizard for managing .env files from templates')
  .version(VERSION, '-V, --version', 'Show version');

program
  .command('generate')
  .description('Generate or update .env file(s) from a template')
  .option('-t, --template <path>', 'Template file path (auto-detects sample.env or .env.example)')
  .option('-o, --target <paths...>', 'Target .env file(s)', ['.env'])
  .option('--non-interactive, --ci', 'Non-interactive mode for CI/scripts')
  .option('-e, --var <vars...>', 'Set variable: KEY=VALUE')
  .option('--vars-file <path>', 'JSON or .env file with variable values')
  .option('--backup', 'Create .bak backup before overwriting', true)
  .option('--no-backup', 'Skip creating backup')
  .option('-n, --dry-run', 'Preview changes without writing files')
  .option('--output-json <path>', 'Write JSON summary to file')
  .option('-q, --quiet', 'Minimal output')
  .action(async (options) => {
    await generateCommand(options);
  });

program
  .command('validate')
  .description('Validate an .env file against a template')
  .argument('<template>', 'Template file to validate against')
  .argument('[env-file]', '.env file to validate', '.env')
  .action(async (template, envFile) => {
    await validateCommand(template, envFile);
  });

async function generateCommand(options: {
  template?: string;
  target: string[];
  nonInteractive?: boolean;
  var?: string[];
  varsFile?: string;
  backup: boolean;
  dryRun?: boolean;
  outputJson?: string;
  quiet?: boolean;
}): Promise<void> {
  const nonInteractive = Boolean(options.nonInteractive);
  const quiet = options.quiet;

  // Resolve template path
  const templatePath = resolveTemplate(options.template);
  if (!templatePath) {
    printError('No template found. Specify with --template or create sample.env');
    process.exit(1);
  }

  // Parse template
  let parsedTemplate;
  try {
    parsedTemplate = parseFile(templatePath);
  } catch (e) {
    printError(`Failed to parse template: ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  }

  if (!quiet) {
    console.log(`Using template: ${chalk.cyan(templatePath)}`);
    console.log(`Target file(s): ${chalk.cyan(options.target.join(', '))}`);
  }

  // Parse CLI vars
  const cliVars = parseCliVars(options.var);

  // Load vars from file
  let fileVars: Record<string, string> = {};
  if (options.varsFile) {
    try {
      fileVars = loadVarsFile(options.varsFile);
    } catch (e) {
      printError(`Failed to load vars file: ${e instanceof Error ? e.message : e}`);
      process.exit(1);
    }
  }

  // Merge CLI vars and file vars (CLI takes precedence)
  const allCliVars = { ...fileVars, ...cliVars };

  // Process each target
  const filesWritten: string[] = [];
  const jsonTargets: Array<{
    targetPath: string;
    resolved: ReturnType<typeof resolveValues>;
    changes: ReturnType<typeof computeChanges>;
  }> = [];

  for (const targetPath of options.target) {
    // Load existing values
    const existing = loadExisting(targetPath);

    // Get user input (or skip in non-interactive mode)
    let userInput: Record<string, string> = {};
    if (!nonInteractive) {
      try {
        userInput = await runWizard(parsedTemplate, existing);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ERR_USE_AFTER_CLOSE') {
          console.log(chalk.yellow('\nCancelled'));
          process.exit(130);
        }
        throw e;
      }
    }

    // Resolve all values
    const resolved = resolveValues(parsedTemplate, existing, userInput, allCliVars);

    const { missingRequired, errors } = validateResolvedValues(parsedTemplate, resolved);

    // Handle validation failures
    if (missingRequired.length > 0) printMissingRequired(missingRequired);
    if (errors.length > 0) printValidationErrors(errors);
    if (missingRequired.length > 0 || errors.length > 0) process.exit(1);

    // Compute changes
    const changes = computeChanges(parsedTemplate, existing, resolved);
    jsonTargets.push({ targetPath, resolved, changes });

    // Get extra variables to preserve
    const extraVars = getExtraVariables(existing, parsedTemplate);

    // Generate content
    const content = generateContent(parsedTemplate, resolved, extraVars);

    // Show summary
    if (!quiet) {
      printChangesSummary(changes, targetPath);
    }

    // Show diff in dry-run mode
    if (options.dryRun) {
      const oldContent = existsSync(targetPath) ? readFileSync(targetPath, 'utf-8') : null;
      printDiff(oldContent, content);
      continue;
    }

    // Confirm in interactive mode
    if (!nonInteractive) {
      const confirmed = await confirmChanges();
      if (!confirmed) {
        console.log(chalk.yellow('Changes not applied'));
        continue;
      }
    }

    // Create backup
    if (options.backup && existsSync(targetPath)) {
      const backupPath = createSimpleBackup(targetPath);
      if (backupPath && !quiet) {
        console.log(chalk.dim(`Backup created: ${backupPath}`));
      }
    }

    // Write file
    writeFile(targetPath, content);
    filesWritten.push(targetPath);

    if (!quiet) {
      printSuccess(`Written: ${targetPath}`);
    }
  }

  // Write JSON output
  if (options.outputJson && jsonTargets.length > 0) {
    const jsonContent = formatJsonOutput(jsonTargets, filesWritten);
    writeFile(options.outputJson, jsonContent);
    if (!quiet) {
      console.log(chalk.dim(`JSON summary written: ${options.outputJson}`));
    }
  }

  // Dry-run summary
  if (options.dryRun && !quiet) {
    console.log(chalk.yellow('\nDry run - no files written'));
  }
}

async function validateCommand(template: string, envFile: string): Promise<void> {
  // Parse template
  let parsedTemplate;
  try {
    parsedTemplate = parseFile(template);
  } catch (e) {
    printError(`Failed to parse template: ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  }

  // Load env file
  if (!existsSync(envFile)) {
    printError(`File not found: ${envFile}`);
    process.exit(1);
  }

  const existing = loadExisting(envFile);

  const { missingRequired, errors } = validateTemplateValues(parsedTemplate, existing);

  // Report results
  if (missingRequired.length > 0) printMissingRequired(missingRequired);
  if (errors.length > 0) printValidationErrors(errors);
  if (missingRequired.length > 0 || errors.length > 0) {
    process.exit(1);
  }

  printSuccess(`Validation passed: ${envFile}`);
}

/**
 * Resolve template path with auto-detection.
 */
function resolveTemplate(template: string | undefined): string | null {
  if (template !== undefined) {
    if (existsSync(template)) {
      return resolve(template);
    }
    return null;
  }

  // Auto-detect
  const candidates = [
    'sample.env',
    '.env.example',
    '.env.template',
    'env.template',
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return resolve(candidate);
    }
  }

  return null;
}

/**
 * Parse CLI --var arguments into a record.
 */
function parseCliVars(varList: string[] | undefined): Record<string, string> {
  if (!varList) {
    return {};
  }

  const result: Record<string, string> = {};
  for (const item of varList) {
    const eqIndex = item.indexOf('=');
    if (eqIndex !== -1) {
      const key = item.slice(0, eqIndex).trim();
      const value = item.slice(eqIndex + 1);
      result[key] = value;
    } else {
      // Treat as KEY with empty value
      result[item.trim()] = '';
    }
  }

  return result;
}

// Run CLI
program.parse();
