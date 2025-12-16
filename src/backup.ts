/**
 * Backup file management.
 */

import { copyFileSync, existsSync } from 'node:fs';

export type BackupOptions =
  | string
  | {
      suffix?: string;
      unique?: boolean;
    };

/**
 * Create a backup of a file if it exists.
 * Returns the backup path or null if original doesn't exist.
 */
export function createBackup(path: string, options: BackupOptions = '.bak'): string | null {
  if (!existsSync(path)) {
    return null;
  }

  const suffix = typeof options === 'string' ? options : (options.suffix ?? '.bak');
  const unique = typeof options === 'string' ? true : (options.unique ?? true);

  const backupPath = unique
    ? `${path}${suffix}.${new Date().toISOString().replace(/[:.]/g, '').slice(0, 15)}`
    : `${path}${suffix}`;

  copyFileSync(path, backupPath);
  return backupPath;
}

/**
 * Create a simple .bak backup (overwrites existing backup).
 */
export function createSimpleBackup(path: string): string | null {
  return createBackup(path, { suffix: '.bak', unique: false });
}
