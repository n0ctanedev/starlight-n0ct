import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SEARCH_PRIORITY,
  dedupeSearchResults,
  getSearchResultTargetUrl,
  isSearchPathWithinPrefix,
  normalizeN0ctSearchConfig,
  normalizeSearchPath,
  rankSearchResults,
} from './search-ranking.js';

const results = (urls: string[]) => urls.map((url) => ({ url }));

describe('Pagefind result targets', () => {
  it('opens the best matching section instead of the top of the page', () => {
    expect(getSearchResultTargetUrl({
      url: '/guides/astro/',
      sub_results: [
        { url: '/guides/astro/#configuration', title: 'Configuration' },
        { url: '/guides/astro/#deployment', title: 'Deployment' },
      ],
    })).toBe('/guides/astro/#configuration');
  });

  it('falls back to the page URL when the index has no usable section URL', () => {
    expect(getSearchResultTargetUrl({
      url: '/guides/astro/',
      sub_results: [{ url: '' }, {}],
    })).toBe('/guides/astro/');
    expect(getSearchResultTargetUrl({ url: '/guides/astro/' }))
      .toBe('/guides/astro/');
  });
});

describe('N0ctane contextual search ranking', () => {
  it('uses same-page, same-directory, nearest-parent, then global priority', () => {
    const ranked = rankSearchResults(
      results([
        '/reference/api/',
        '/guides/nearby/',
        '/guides/current/',
        '/guides/current/child/',
        '/guides/',
        '/guides/other/deep/',
      ]),
      '/guides/current/',
      normalizeN0ctSearchConfig() as any,
    );

    expect(ranked.map(({ result }) => result.url)).toEqual([
      '/guides/current/',
      '/guides/nearby/',
      '/guides/',
      '/guides/current/child/',
      '/guides/other/deep/',
      '/reference/api/',
    ]);
    expect(ranked.map(({ scope }) => scope)).toEqual([
      'same-page',
      'same-directory',
      'same-directory',
      'same-parent',
      'same-parent',
      'global',
    ]);
  });

  it('orders same-parent matches by nearest shared path before Pagefind relevance', () => {
    const ranked = rankSearchResults(
      results(['/guides/other/deep/page/', '/guides/other/', '/guides/sibling/']),
      '/guides/current/topic/',
      normalizeN0ctSearchConfig() as any,
    );

    expect(ranked.map(({ result }) => result.url)).toEqual([
      '/guides/other/',
      '/guides/sibling/',
      '/guides/other/deep/page/',
    ]);
    expect(ranked.every(({ scope }) => scope === 'same-parent')).toBe(true);
  });

  it('keeps Pagefind relevance order when contextual ranking is disabled', () => {
    const input = results(['/z/', '/a/', '/m/']);
    const ranked = rankSearchResults(input, '/a/', normalizeN0ctSearchConfig({ proximity: false }) as any);

    expect(ranked.map(({ result }) => result.url)).toEqual(['/z/', '/a/', '/m/']);
  });

  it('supports a configurable scope order without changing same-parent distance sorting', () => {
    const config = normalizeN0ctSearchConfig({
      proximity: {
        priority: ['global', 'same-parent', 'same-directory', 'same-page'],
      },
    });
    const ranked = rankSearchResults(
      results(['/elsewhere/', '/guides/sibling/', '/guides/current/']),
      '/guides/current/',
      config as any,
    );

    expect(ranked.map(({ result }) => result.url)).toEqual([
      '/elsewhere/',
      '/guides/sibling/',
      '/guides/current/',
    ]);
  });

  it('normalizes Astro base paths, trailing slashes, query strings, hashes, and encoded segments', () => {
    expect(normalizeSearchPath('/docs/guides/a%20b/?q=x#top', '/docs/')).toBe('/guides/a b');
    expect(normalizeSearchPath('https://example.com/docs/guides/a/', '/docs')).toBe('/guides/a');
  });

  it('matches nested Blog prefixes without matching similarly named docs routes', () => {
    expect(isSearchPathWithinPrefix('/docs/news/', 'news', '/docs/')).toBe(true);
    expect(isSearchPathWithinPrefix('/docs/news/updates/post/', 'news', '/docs/')).toBe(true);
    expect(isSearchPathWithinPrefix('/news/releases/', 'news', '/')).toBe(true);
    expect(isSearchPathWithinPrefix('/docs/newsroom/', 'news', '/docs/')).toBe(false);
    expect(isSearchPathWithinPrefix('/docs/guides/news/', 'news', '/docs/')).toBe(false);
    expect(isSearchPathWithinPrefix('/docs/newsletter/', 'news', '/docs/')).toBe(false);
  });

  it('removes duplicate page hits across URL variants before assigning search scopes', () => {
    const input = [
      { url: 'https://example.com/docs/guides/current/?q=search#first', title: 'First hit' },
      { url: '/docs/guides/current/#second', title: 'Duplicate hit' },
      { url: '/guides/current', title: 'Base-path duplicate' },
      { url: '/guides/other/', title: 'Different page' },
    ];

    const unique = dedupeSearchResults(input, '/docs/');
    expect(unique).toEqual([input[0], input[3]]);

    const ranked = rankSearchResults(input, '/docs/guides/current/', normalizeN0ctSearchConfig() as any, '/docs/');
    expect(ranked.map(({ result }) => result.title)).toEqual(['First hit', 'Different page']);
    expect(ranked.map(({ scope }) => scope)).toEqual(['same-page', 'same-directory']);
  });

  it('collapses index.html and .html aliases while merging unique section matches', () => {
    const input = [
      {
        url: '/docs/guides/current/index.html?q=search#first',
        title: 'First hit',
        excerpt: 'Best-ranked excerpt',
        sub_results: [
          { url: '/docs/guides/current/index.html#overview', title: 'Overview' },
          { url: '/docs/guides/current/index.html#setup', title: 'Setup' },
        ],
      },
      {
        url: '/docs/guides/current.html?source=alternate#second',
        title: 'Duplicate hit',
        excerpt: 'Secondary excerpt',
        sub_results: [
          { url: '/docs/guides/current/#setup', title: 'Duplicate setup' },
          { url: '/docs/guides/current/#troubleshooting', title: 'Troubleshooting' },
        ],
      },
      {
        url: '/docs/guides/current/?source=directory',
        title: 'Directory alias',
        sub_results: [],
      },
    ];

    const unique = dedupeSearchResults(input, '/docs/');
    expect(unique).toHaveLength(1);
    expect(unique[0]?.title).toBe('First hit');
    expect(unique[0]?.excerpt).toBe('Best-ranked excerpt');
    expect(unique[0]?.sub_results?.map((section) => section.title)).toEqual([
      'Overview',
      'Setup',
      'Troubleshooting',
    ]);
  });

  it('keeps contextual ranking independently protected against canonical aliases', () => {
    const ranked = rankSearchResults(
      [
        { url: '/docs/guides/current/', title: 'First hit' },
        { url: '/docs/guides/current/index.html?source=alternate', title: 'Duplicate hit' },
      ],
      '/docs/guides/current/',
      normalizeN0ctSearchConfig() as any,
      '/docs/',
    );

    expect(ranked).toHaveLength(1);
    expect(ranked[0]?.result.title).toBe('First hit');
  });

  it('limits same-parent matches to the configured ancestor depth', () => {
    const config = normalizeN0ctSearchConfig({ proximity: { maxParentLevels: 0 } });
    const ranked = rankSearchResults(
      results(['/guides/other/', '/reference/']),
      '/guides/current/topic/',
      config as any,
    );

    expect(ranked.find(({ result }) => result.url === '/guides/other/')?.scope).toBe('global');
    expect(ranked.find(({ result }) => result.url === '/reference/')?.scope).toBe('global');
  });

  it('boosts tag metadata when the tags integration is enabled and allows overrides', () => {
    expect(normalizeN0ctSearchConfig(undefined, { tagsEnabled: true }))
      .toMatchObject({ ranking: { metaWeights: { tags: 6 } } });
    expect(normalizeN0ctSearchConfig(undefined, { tagsEnabled: false })).not.toHaveProperty('ranking');
    expect(normalizeN0ctSearchConfig({
      ranking: { metaWeights: { tags: 11 } },
    }, { tagsEnabled: true })).toMatchObject({ ranking: { metaWeights: { tags: 11 } } });
  });

  it('validates configurable priorities and search bounds', () => {
    expect(DEFAULT_SEARCH_PRIORITY).toEqual(['same-page', 'same-directory', 'same-parent', 'global']);
    expect(() => normalizeN0ctSearchConfig({
      proximity: { priority: ['same-page', 'same-directory', 'global'] as any },
    })).toThrow(/each scope exactly once/);
    expect(() => normalizeN0ctSearchConfig({ maxResults: 0 })).toThrow(/maxResults/);
    expect(() => normalizeN0ctSearchConfig({ debounceMs: 1500 })).toThrow(/debounceMs/);
    expect(() => normalizeN0ctSearchConfig({ ranking: { pageLength: 2 } })).toThrow(/pageLength/);
  });
});
