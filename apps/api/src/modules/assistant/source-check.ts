import type { AssistantSource } from '@labsafe/shared';

/**
 * The sources of an answer that may be linked (E07 design "Data models", S07.1 AC5): only the
 * slugs `get_safety_page` returned a page for in this question (`read`), in the model's order,
 * each once, with the name as read. Anything else the model cites (a page it only found, a
 * pending, deleted or unknown slug) is dropped. Pure.
 */
export function checkSources(
  cited: readonly string[],
  read: ReadonlyMap<string, AssistantSource>,
): AssistantSource[] {
  const kept = new Map<string, AssistantSource>();
  for (const slug of cited) {
    const source = read.get(slug);
    if (source !== undefined && !kept.has(slug)) kept.set(slug, source);
  }
  return [...kept.values()];
}
