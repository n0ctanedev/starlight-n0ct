import { describe, expect, it } from 'vitest';
import { n0ctTagsSchema } from './tags.js';

describe('N0ctane tags frontmatter schema', () => {
  it('defaults tags to an empty array', () => {
    expect(n0ctTagsSchema.parse({})).toEqual({ tags: [] });
  });

  it('trims values and removes duplicates without changing the original order', () => {
    expect(n0ctTagsSchema.parse({ tags: [' Astro ', 'search', 'Astro'] })).toEqual({
      tags: ['Astro', 'search'],
    });
  });

  it('rejects empty tags, tags longer than 64 characters, and more than 20 tags', () => {
    expect(() => n0ctTagsSchema.parse({ tags: ['   '] })).toThrow();
    expect(() => n0ctTagsSchema.parse({ tags: ['x'.repeat(65)] })).toThrow();
    expect(() => n0ctTagsSchema.parse({ tags: Array.from({ length: 21 }, (_, index) => 'tag-' + index) })).toThrow();
  });
});
