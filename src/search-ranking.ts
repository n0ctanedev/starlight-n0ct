import type { N0ctPagefindRanking, N0ctSearchConfig, N0ctSearchScope } from './types.js';


/** Default Pagefind metadata weight for page tags when the tags integration is enabled. */
export const DEFAULT_TAG_SEARCH_WEIGHT = 6;

export const DEFAULT_SEARCH_PRIORITY: readonly N0ctSearchScope[] = [
  'same-page',
  'same-directory',
  'same-parent',
  'global',
];

export interface NormalizedN0ctSearchConfig {
  maxResults: number;
  minQueryLength: number;
  debounceMs: number;
  proximity: false | {
    priority: N0ctSearchScope[];
    maxParentLevels?: number;
  };
  ranking?: N0ctPagefindRanking;
}

export interface RankedSearchResult<T> {
  result: T;
  scope: N0ctSearchScope;
  distance: number;
  relevance: number;
}

const validScopes = new Set<N0ctSearchScope>(DEFAULT_SEARCH_PRIORITY);

function assertIntegerRange(
  value: number | undefined,
  fallback: number,
  name: string,
  minimum: number,
  maximum: number,
): number {
  const resolved = value ?? fallback;
  if (!Number.isInteger(resolved) || resolved < minimum || resolved > maximum) {
    throw new Error('N0ctane search.' + name + ' must be an integer between ' + minimum + ' and ' + maximum + '.');
  }
  return resolved;
}

function normalizeRanking(
  ranking?: N0ctPagefindRanking,
  tagsEnabled = false,
): N0ctPagefindRanking | undefined {
  if (!ranking && !tagsEnabled) return undefined;
  const configured = ranking ?? {};
  const metaWeights = {
    ...(tagsEnabled ? { tags: DEFAULT_TAG_SEARCH_WEIGHT } : {}),
    ...(configured.metaWeights ?? {}),
  };

  const ranges: Record<string, [number, number]> = {
    pageLength: [0, 1],
    termFrequency: [0, 1],
    termSimilarity: [0, 1],
    termSaturation: [0, 2],
    diacriticSimilarity: [0, 1],
  };

  for (const [key, [minimum, maximum]] of Object.entries(ranges)) {
    const value = configured[key as keyof N0ctPagefindRanking];
    if (value !== undefined && (
      typeof value !== 'number' ||
      !Number.isFinite(value) ||
      value < minimum ||
      value > maximum
    )) {
      throw new Error('N0ctane search.ranking.' + key + ' must be a finite number between ' + minimum + ' and ' + maximum + '.');
    }
  }

  for (const [key, value] of Object.entries(metaWeights)) {
    if (!Number.isFinite(value) || value < 0) {
      throw new Error('N0ctane search.ranking.metaWeights.' + key + ' must be a finite non-negative number.');
    }
  }

  return {
    ...configured,
    ...(Object.keys(metaWeights).length ? { metaWeights } : {}),
  };
}

/** Resolve defaults and validate the public search configuration once at build time. */
export function normalizeN0ctSearchConfig(
  input?: false | N0ctSearchConfig,
  options: { tagsEnabled?: boolean } = {},
): NormalizedN0ctSearchConfig | false {
  if (input === false) return false;

  const proximity = input?.proximity;
  let normalizedProximity: NormalizedN0ctSearchConfig['proximity'] = false;

  if (proximity !== false) {
    const priority = proximity?.priority ? [...proximity.priority] : [...DEFAULT_SEARCH_PRIORITY];
    if (
      priority.length !== DEFAULT_SEARCH_PRIORITY.length ||
      new Set(priority).size !== DEFAULT_SEARCH_PRIORITY.length ||
      priority.some((scope) => !validScopes.has(scope))
    ) {
      throw new Error(
        'N0ctane search.proximity.priority must contain each scope exactly once: same-page, same-directory, same-parent, global.',
      );
    }

    const maxParentLevels = proximity?.maxParentLevels;
    if (
      maxParentLevels !== undefined &&
      (!Number.isInteger(maxParentLevels) || maxParentLevels < 0 || maxParentLevels > 100)
    ) {
      throw new Error('N0ctane search.proximity.maxParentLevels must be an integer between 0 and 100.');
    }

    normalizedProximity = {
      priority,
      ...(maxParentLevels !== undefined ? { maxParentLevels } : {}),
    };
  }

  const ranking = normalizeRanking(input?.ranking, options.tagsEnabled === true);

  return {
    maxResults: assertIntegerRange(input?.maxResults, 10, 'maxResults', 1, 50),
    minQueryLength: assertIntegerRange(input?.minQueryLength, 2, 'minQueryLength', 1, 5),
    debounceMs: assertIntegerRange(input?.debounceMs, 140, 'debounceMs', 0, 1000),
    proximity: normalizedProximity,
    ...(ranking ? { ranking } : {}),
  };
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function pathSegments(value: string, basePath = '/'): string[] {
  let pathname = value || '/';
  try {
    pathname = new URL(pathname, 'https://n0ctane.invalid').pathname;
  } catch {
    pathname = pathname.split(/[?#]/, 1)[0] || '/';
  }

  let segments = pathname.split('/').filter(Boolean).map(decodeSegment);
  const baseSegments = basePath.split(/[?#]/, 1)[0].split('/').filter(Boolean).map(decodeSegment);

  if (
    baseSegments.length > 0 &&
    baseSegments.every((segment, index) => segments[index] === segment)
  ) {
    segments = segments.slice(baseSegments.length);
  }

  return segments;
}

/** Normalize a Pagefind URL and remove Astro's configured deployment base path. */
export function normalizeSearchPath(value: string, basePath = '/'): string {
  const segments = pathSegments(value, basePath);
  return segments.length ? '/' + segments.join('/') : '/';
}

/** Check whether a Pagefind URL belongs to a configured route prefix. */
export function isSearchPathWithinPrefix(value: string, prefix: string, basePath = '/'): boolean {
  const cleanPrefix = prefix.trim().split('/').filter(Boolean).join('/');
  if (!cleanPrefix) return false;

  const normalizedPrefix = normalizeSearchPath('/' + cleanPrefix, basePath);
  const normalizedPath = normalizeSearchPath(value, basePath);
  return normalizedPath === normalizedPrefix || normalizedPath.startsWith(normalizedPrefix + '/');
}

/**
 * Use Pagefind's best matching section as the primary search result target.
 * Pagefind guarantees at least one sub-result and uses heading URLs with
 * fragments for matches inside a section. Fall back to the page URL for
 * older indexes or malformed/empty section entries.
 */
export function getSearchResultTargetUrl<T extends {
  url: string;
  sub_results?: Array<{ url?: string }>;
}>(result: T): string {
  return result.sub_results?.find((section) =>
    typeof section.url === 'string' && section.url.trim().length > 0
  )?.url ?? result.url;
}

type SearchSection = {
  url: string;
  title?: string;
  excerpt?: string;
  plain_excerpt?: string;
};

/** Canonical page identity for HTML exports and directory index aliases. */
function canonicalSearchPath(value: string, basePath = '/'): string {
  const normalized = normalizeSearchPath(value, basePath);
  return normalized
    .replace(/\/index(?:\.html?)?$/i, '')
    .replace(/\.html?$/i, '')
    .replace(/\/+$/, '') || '/';
}

function sectionIdentity(value: string, basePath: string): string {
  let hash = '';
  try {
    hash = new URL(value, 'https://n0ctane.invalid').hash;
  } catch {
    const hashIndex = value.indexOf('#');
    hash = hashIndex >= 0 ? value.slice(hashIndex).split('?')[0] : '';
  }
  return canonicalSearchPath(value, basePath) + hash;
}

/**
 * Consolidate Pagefind hits for the same canonical page.
 *
 * Query strings, fragments, base paths, trailing slashes, HTML files and
 * directory index aliases do not create separate page cards. Keep the first
 * (most relevant) page metadata and merge its distinct section matches.
 */
export function dedupeSearchResults<T extends { url: string }>(
  results: T[],
  basePath = '/',
): T[] {
  const positions = new Map<string, number>();
  const unique: T[] = [];

  for (const result of results) {
    const key = canonicalSearchPath(result.url, basePath);
    const position = positions.get(key);

    if (position === undefined) {
      positions.set(key, unique.length);
      unique.push(result);
      continue;
    }

    const existing = unique[position] as T & {
      excerpt?: string;
      plain_excerpt?: string;
      sub_results?: SearchSection[];
    };
    const duplicate = result as T & {
      excerpt?: string;
      plain_excerpt?: string;
      sub_results?: SearchSection[];
    };

    const hasSections = Array.isArray(existing.sub_results) || Array.isArray(duplicate.sub_results);
    const mergedSections = new Map<string, SearchSection>();
    if (hasSections) {
      for (const section of [...(existing.sub_results ?? []), ...(duplicate.sub_results ?? [])]) {
        if (!section?.url) continue;
        const sectionKey = sectionIdentity(section.url, basePath);
        if (!mergedSections.has(sectionKey)) mergedSections.set(sectionKey, section);
      }
    }

    unique[position] = {
      ...existing,
      ...(existing.excerpt ? {} : duplicate.excerpt ? { excerpt: duplicate.excerpt } : {}),
      ...(existing.plain_excerpt ? {} : duplicate.plain_excerpt ? { plain_excerpt: duplicate.plain_excerpt } : {}),
      ...(hasSections ? { sub_results: [...mergedSections.values()] } : {}),
    } as T;
  }

  return unique;
}

function equalSegments(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((segment, index) => segment === right[index]);
}

function commonPrefixLength(left: string[], right: string[]): number {
  let index = 0;
  while (index < left.length && index < right.length && left[index] === right[index]) index++;
  return index;
}

function classifyPath(
  resultUrl: string,
  currentPath: string,
  basePath: string,
  maxParentLevels?: number,
): { scope: N0ctSearchScope; distance: number } {
  const current = pathSegments(currentPath, basePath);
  const target = pathSegments(resultUrl, basePath);

  if (equalSegments(current, target)) return { scope: 'same-page', distance: 0 };

  const currentDirectory = current.slice(0, -1);
  const targetDirectory = target.slice(0, -1);

  // Directory landing pages and direct children belong to the current directory.
  if (
    equalSegments(targetDirectory, currentDirectory) ||
    equalSegments(target, currentDirectory)
  ) {
    return { scope: 'same-directory', distance: 0 };
  }

  const shared = commonPrefixLength(current, target);
  if (shared === 0) return { scope: 'global', distance: Number.POSITIVE_INFINITY };

  // Count only ancestors above the page's immediate directory.
  const parentLevelsAboveDirectory = Math.max(0, currentDirectory.length - shared);
  if (maxParentLevels !== undefined && parentLevelsAboveDirectory > maxParentLevels) {
    return { scope: 'global', distance: Number.POSITIVE_INFINITY };
  }

  const distance = current.length + target.length - (2 * shared);
  return { scope: 'same-parent', distance };
}

/**
 * Stable context-first ranking. Pagefind's original relevance order is retained
 * inside a scope; shared-parent results are first ordered by URL-tree distance.
 */
export function rankSearchResults<T extends { url: string }>(
  results: T[],
  currentPath: string,
  config: Pick<NormalizedN0ctSearchConfig, 'proximity'>,
  basePath = '/',
): RankedSearchResult<T>[] {
  const uniqueResults = dedupeSearchResults(results, basePath);

  if (config.proximity === false) {
    return uniqueResults.map((result, relevance) => ({
      result,
      scope: 'global',
      distance: Number.POSITIVE_INFINITY,
      relevance,
    }));
  }

  const maxParentLevels = config.proximity.maxParentLevels;
  const priority = new Map(config.proximity.priority.map((scope, index) => [scope, index]));

  return uniqueResults
    .map((result, relevance) => ({
      result,
      relevance,
      ...classifyPath(result.url, currentPath, basePath, maxParentLevels),
    }))
    .sort((left, right) => {
      const scopeDifference = (priority.get(left.scope) ?? 99) - (priority.get(right.scope) ?? 99);
      if (scopeDifference !== 0) return scopeDifference;

      if (left.scope === 'same-parent' && right.scope === 'same-parent' && left.distance !== right.distance) {
        return left.distance - right.distance;
      }

      return left.relevance - right.relevance;
    });
}
