/**
 * Interactive wizard for filling template variables.
 */

import inquirer from 'inquirer';
import chalk from 'chalk';
import type { ParsedTemplate, TemplateVar } from './types.js';
import { parseBooleanLike, validate } from './validator.js';

/**
 * Run the interactive wizard.
 */
export async function runWizard(
  template: ParsedTemplate,
  existing: Record<string, string>
): Promise<Record<string, string>> {
  console.log();
  console.log(chalk.bold('Environment Configuration Wizard'));
  console.log(chalk.dim('Press Enter to keep current/default value'));
  console.log();

  const results: Record<string, string> = {};

  for (const variable of template.variables) {
    const current = existing[variable.name];
    const value = await promptVariable(variable, current);
    if (value !== null) {
      results[variable.name] = value;
    }
  }

  return results;
}

/**
 * Prompt for a single variable value.
 */
async function promptVariable(
  variable: TemplateVar,
  current: string | undefined
): Promise<string | null> {
  displayVariableInfo(variable, current);

  // Determine effective default
  const effectiveDefault = current ?? variable.metadata.default ?? variable.templateValue;

  while (true) {
    let userInput: string;

    if (variable.metadata.varType === 'enum' && variable.metadata.enumValues.length > 0) {
      // Use select for enum types
      const choices = variable.metadata.enumValues.map(v => ({
        name: v,
        value: v,
      }));

      // Add "keep current" option if there's a default
      if (effectiveDefault) {
        choices.unshift({
          name: chalk.dim(`Keep current: ${effectiveDefault}`),
          value: effectiveDefault,
        });
      }

      const answer = await inquirer.prompt([{
        type: 'list',
        name: 'value',
        message: 'Select value:',
        choices,
        default: effectiveDefault,
      }]);
      userInput = answer.value;
    } else if (variable.metadata.varType === 'boolean') {
      // Use confirm for boolean types
      const currentBool = effectiveDefault ? (parseBooleanLike(effectiveDefault) ?? false) : false;

      const answer = await inquirer.prompt([{
        type: 'confirm',
        name: 'value',
        message: 'Enable?',
        default: currentBool,
      }]);
      userInput = answer.value ? 'true' : 'false';
    } else {
      // Use input for other types
      const answer = await inquirer.prompt([{
        type: variable.metadata.secret ? 'password' : 'input',
        name: 'value',
        message: buildPromptMessage(variable, effectiveDefault),
        default: effectiveDefault ?? '',
      }]);
      userInput = answer.value.trim();
    }

    // Empty input means use default
    if (!userInput) {
      if (effectiveDefault) {
        return effectiveDefault;
      }
      if (!variable.metadata.required) {
        return null;
      }
      console.log(chalk.red('  This field is required'));
      continue;
    }

    // Validate input
    const result = validate(userInput, variable.metadata);
    if (result.valid) {
      return result.normalized ?? userInput;
    }

    // Show error and retry
    console.log(chalk.red(`  Error: ${result.error}`));
  }
}

/**
 * Display information about a variable.
 */
function displayVariableInfo(variable: TemplateVar, current: string | undefined): void {
  // Build header
  let header = chalk.bold.cyan(variable.name);

  // Add type info
  const typeParts: string[] = [];
  if (variable.metadata.required) {
    typeParts.push('required');
  }
  if (variable.metadata.varType !== 'string') {
    typeParts.push(variable.metadata.varType);
  }
  if (variable.metadata.secret) {
    typeParts.push('secret');
  }

  if (typeParts.length > 0) {
    header += chalk.dim(` (${typeParts.join(', ')})`);
  }

  console.log(header);

  // Show description
  if (variable.metadata.description) {
    console.log(chalk.dim(`  ${variable.metadata.description}`));
  }

  // Show enum options
  if (variable.metadata.varType === 'enum' && variable.metadata.enumValues.length > 0) {
    console.log(chalk.dim(`  Options: ${variable.metadata.enumValues.join(', ')}`));
  }

  // Show current value
  if (current) {
    const displayCurrent = variable.metadata.secret ? '***' : current;
    console.log(chalk.dim(`  Current: ${displayCurrent}`));
  }

  // Show default
  const defaultValue = variable.metadata.default ?? variable.templateValue;
  if (defaultValue && defaultValue !== current) {
    console.log(chalk.dim(`  Default: ${defaultValue}`));
  }
}

/**
 * Build the input prompt message.
 */
function buildPromptMessage(variable: TemplateVar, defaultValue: string | undefined): string {
  if (defaultValue) {
    return `Enter value (default: ${defaultValue}):`;
  } else if (variable.metadata.required) {
    return chalk.red('Enter value (required):');
  } else {
    return 'Enter value (optional):';
  }
}

/**
 * Ask user to confirm applying changes.
 */
export async function confirmChanges(): Promise<boolean> {
  const answer = await inquirer.prompt([{
    type: 'confirm',
    name: 'confirm',
    message: 'Apply changes?',
    default: false,
  }]);
  return answer.confirm;
}
