import { z } from 'astro/zod';

/** Default Pagefind boost for matches in the page's tags metadata. */
export const DEFAULT_TAG_SEARCH_WEIGHT = 6;

/**
 * Schema extension for Starlight's docs collection.
 *
 * Merge this into docsSchema({ extend }) so page frontmatter can declare
 * `tags: ['guide', 'astro']`. Tags are trimmed, de-duplicated, and capped.
 */
export const n0ctTagsSchema = z.object({
  tags: z.array(z.string().trim().min(1).max(64)).max(20).default([])
    .transform((tags) => [...new Set(tags)]),
});
