/**
 * `%<text>%` for `ILIKE … ESCAPE '\'`, with `\`, `%` and `_` escaped so every character of the
 * text matches only itself (S06.1 AC3). Bind the result as a parameter; never put it in the SQL.
 */
export function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, '\\$&')}%`;
}
