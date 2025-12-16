/**
 * Output formatters for console display.
 */

import chalk from 'chalk';
import Table from 'cli-table3';
import type { ChangeRecord, ResolvedVar } from './types.js';

/**
 * Display a summary table of changes.
 */
export function printChangesSummary(changes: ChangeRecord[], targetPath?: string): void {
  const table = new Table({
    head: [
      chalk.bold('Variable'),
      chalk.bold('Old Value'),
      chalk.bold('New Value'),
      chalk.bold('Status'),
    ],
    style: { head: [], border: [] },
  });

  for (const change of changes) {
    const oldDisplay = maskIfSecret(change.oldValue, change.isSecret) ?? '-';
    const newDisplay = maskIfSecret(change.newValue, change.isSecret) ?? '-';

    let status: string;
    let oldStyled = oldDisplay;
    let newStyled = newDisplay;

    switch (change.action) {
      case 'added':
        status = chalk.green('Added');
        newStyled = chalk.green(newDisplay);
        break;
      case 'changed':
        status = chalk.yellow('Changed');
        oldStyled = chalk.red(oldDisplay);
        newStyled = chalk.green(newDisplay);
        break;
      default:
        status = chalk.dim('Unchanged');
        oldStyled = chalk.dim(oldDisplay);
        newStyled = chalk.dim(newDisplay);
    }

    table.push([
      chalk.cyan(change.name),
      oldStyled,
      newStyled,
      status,
    ]);
  }

  const title = targetPath ? `Changes Summary (${targetPath})` : 'Changes Summary';
  console.log('\n' + chalk.bold(title));
  console.log(table.toString());
}

/**
 * Display a colored diff between old and new content.
 */
export function printDiff(oldContent: string | null, newContent: string): void {
  if (oldContent === null) {
    console.log(chalk.bold.green('\n=== New File ==='));
    console.log(newContent);
    console.log(chalk.bold.green('=== End ==='));
    return;
  }

  const oldLines = oldContent.split('\n');
  const newLines = newContent.split('\n');

  console.log(chalk.bold.blue('\n=== Changes Preview ==='));

  // Simple line-by-line diff
  const maxLines = Math.max(oldLines.length, newLines.length);
  for (let i = 0; i < maxLines; i++) {
    const oldLine = oldLines[i];
    const newLine = newLines[i];

    if (oldLine === undefined) {
      console.log(chalk.green(`+ ${newLine}`));
    } else if (newLine === undefined) {
      console.log(chalk.red(`- ${oldLine}`));
    } else if (oldLine !== newLine) {
      console.log(chalk.red(`- ${oldLine}`));
      console.log(chalk.green(`+ ${newLine}`));
    }
  }

  console.log(chalk.bold.blue('=== End ==='));
}

/**
 * Display validation errors.
 */
export function printValidationErrors(errors: Array<[string, string]>): void {
  console.log(chalk.bold.red('\nValidation Errors:'));
  for (const [varName, error] of errors) {
    console.log(`  ${chalk.cyan(varName)}: ${chalk.red(error)}`);
  }
}

/**
 * Display missing required variables error.
 */
export function printMissingRequired(missing: string[]): void {
  console.log(chalk.bold.red('\nMissing required variables:'));
  for (const name of missing) {
    console.log(`  ${chalk.cyan(name)}`);
  }
  console.log(chalk.dim('\nProvide values via --var or --vars-file, or run interactively.'));
}

/**
 * Display a success message.
 */
export function printSuccess(message: string): void {
  console.log(`${chalk.green('✓')} ${message}`);
}

/**
 * Display an error message.
 */
export function printError(message: string): void {
  console.log(`${chalk.red('✗')} ${message}`);
}

/**
 * Display a warning message.
 */
export function printWarning(message: string): void {
  console.log(`${chalk.yellow('!')} ${message}`);
}

/**
 * Format output as JSON for machine consumption.
 */
export function formatJsonOutput(
  targets: Array<{ targetPath: string; resolved: ResolvedVar[]; changes: ChangeRecord[] }>,
  filesWritten: string[]
): string {
  const data = {
    success: true,
    files_written: filesWritten,
    targets: targets.map(t => ({
      target_path: t.targetPath,
      variables: Object.fromEntries(
        t.resolved.map(v => [v.name, { value: v.value, source: v.source }])
      ),
      changes: {
        added: t.changes.filter(c => c.action === 'added').map(c => c.name),
        changed: t.changes.filter(c => c.action === 'changed').map(c => c.name),
        unchanged: t.changes.filter(c => c.action === 'unchanged').map(c => c.name),
      },
    })),
  };
  return JSON.stringify(data, null, 2);
}

/**
 * Mask a value if it's a secret.
 */
function maskIfSecret(value: string | undefined, isSecret: boolean): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (isSecret && value) {
    return '***';
  }
  return value;
}
