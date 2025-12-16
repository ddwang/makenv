/**
 * Shared helpers for working with template annotations.
 */

const ANNOTATION_TOKEN_RE = /@\w+(?:\s+[^\s@]+)?/g;

/**
 * Remove @annotations (and their single-token arguments) from text.
 */
export function stripAnnotations(text: string): string {
  return text.replace(ANNOTATION_TOKEN_RE, '').trim();
}
