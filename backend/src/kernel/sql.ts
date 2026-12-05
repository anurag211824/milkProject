/** Escapes LIKE wildcards in user input and wraps it for a "contains" match. */
export function likePattern(search: string): string {
  return `%${search.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}
