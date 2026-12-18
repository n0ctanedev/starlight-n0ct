import { describe, expect, it } from 'vitest';
import { normalizeN0ctConfig, topicToSidebar } from './config.js';
import { n0ctane, n0ctaneAstro } from './index.js';
import { getBlogRouteExclusions } from './sidebar-topics.js';

describe('N0ctane configuration expansion', () => {
  it('excludes the configured Blog route from topic sidebar routing', () => {
    expect(getBlogRouteExclusions({ blog: { prefix: 'journal/releases' } })).toEqual([
      '/journal/releases',
      '/journal/releases/**/*',
    ]);
    expect(getBlogRouteExclusions({ blog: false })).toEqual([]);
  });

  it('validates global and named-theme favicon paths', () => {
    expect(() => normalizeN0ctConfig({ title: 'Docs', favicon: '../outside.svg' })).toThrow(/public/);
    expect(() => normalizeN0ctConfig({
      title: 'Docs',
      theme: { themes: { n0ctane: { favicon: '/../../outside.svg' } } },
    })).toThrow(/public/);
  });

  it('composes the Image Zoom runtime with Blog MarkdownContent by default', () => {
    const config = n0ctane({ title: 'Docs' });
    expect(config.components?.MarkdownContent).toContain('BlogImageZoomMarkdownContent.astro');
  });

  it('preserves a user-provided MarkdownContent override', () => {
    const customMarkdownContent = './src/components/MyMarkdownContent.astro';
    const config = n0ctane({
      title: 'Docs',
      starlight: { components: { MarkdownContent: customMarkdownContent } },
    });
    expect(config.components?.MarkdownContent).toBe(customMarkdownContent);
  });

  it('leaves MarkdownContent to Image Zoom when Blog is disabled', () => {
    const config = n0ctane({ title: 'Docs', integrations: { blog: false } });
    expect(config.components?.MarkdownContent).toBeUndefined();
  });

  it('keeps the native Starlight header and installs code-block enhancements by default', () => {
    const config = n0ctane({ title: 'Docs', integrations: { blog: false } });
    expect(config.plugins?.some((plugin) => plugin.name === 'starlight-codeblocks')).toBe(true);
  });

  it('keeps PWA installation in the navbar only', () => {
    const enabled = n0ctane({ title: 'Docs', integrations: { blog: false, pwa: {} } });

    expect(enabled.components?.Hero).toBeUndefined();
    expect(enabled.components?.SocialIcons).toContain('/components/PwaSocialIcons.astro');
  });

  it('installs contextual search by default and preserves the native opt-out', () => {
    const contextual = n0ctane({ title: 'Docs' });
    const native = n0ctane({ title: 'Docs', search: false });
    const pagefindDisabled = n0ctane({ title: 'Docs', starlight: { pagefind: false } });

    expect(contextual.components?.Search).toContain('/components/Search.astro');
    expect(native.components?.Search).toBeUndefined();
    expect(pagefindDisabled.components?.Search).toBeUndefined();
  });

  it('allows an advanced Starlight header override to take precedence', () => {
    const config = n0ctane({
      title: 'Docs',
      integrations: { blog: false },
      starlight: { components: { Header: './src/components/MyHeader.astro' } },
    });
    expect(config.components?.Header).toBe('./src/components/MyHeader.astro');
  });

  it('preserves the global favicon and composes LLM actions with version notices', () => {
    const plain = n0ctane({ title: 'Docs', favicon: '/brand.svg', integrations: { blog: false } });
    expect(plain.favicon).toBe('/brand.svg');
    expect(plain.components?.PageTitle).toContain('PageTitle.astro');

    const versioned = n0ctane({
      title: 'Docs',
      versioning: { versions: [{ slug: '1.0' }] },
      integrations: { blog: false, llmActions: {} },
    });
    expect(versioned.components?.PageTitle).toContain('VersionedPageTitle.astro');
  });

  it('keeps Expressive Code built-in copy controls enabled by default', () => {
    const config = n0ctane({ title: 'Docs', integrations: { blog: false } });
    expect(config.expressiveCode).not.toMatchObject({ frames: { showCopyToClipboardButton: false } });
  });

  it('keeps Quiz opt-in for projects that do not declare the integration', () => {
    const existing = n0ctane({ title: 'Docs', integrations: { blog: false } });
    const enabled = n0ctane({ title: 'Docs', integrations: { blog: false, quiz: {} } });

    expect(existing.plugins?.some((plugin) => plugin.name === 'starlight-quiz')).toBe(false);
    expect(enabled.plugins?.some((plugin) => plugin.name === 'starlight-quiz')).toBe(true);
  });

  it('composes the Quiz mobile progress widget with the N0ctane footer', () => {
    const withoutQuiz = n0ctane({ title: 'Docs', integrations: { blog: false } });
    const withQuiz = n0ctane({ title: 'Docs', integrations: { blog: false, quiz: {} } });

    expect(withoutQuiz.components?.Footer).toContain('/components/Footer.astro');
    expect(withQuiz.components?.Footer).toContain('/components/QuizFooter.astro');
  });

  it('keeps Codeblocks enabled by default and allows its explicit disable switch', () => {
    const enabled = n0ctane({ title: 'Docs', integrations: { blog: false } });
    const disabled = n0ctane({ title: 'Docs', integrations: { blog: false, codeblocks: false } });

    expect(enabled.plugins?.some((plugin) => plugin.name === 'starlight-codeblocks')).toBe(true);
    expect(disabled.plugins?.some((plugin) => plugin.name === 'starlight-codeblocks')).toBe(false);
  });

  it('registers KaTeX and Mermaid together through the Astro integration helper', () => {
    const enabled = n0ctaneAstro({
      title: 'Docs',
      integrations: { katex: {}, mermaid: {} },
    });
    const disabled = n0ctaneAstro({
      title: 'Docs',
      integrations: { katex: false, mermaid: false },
    });

    expect(enabled.map((integration) => integration.name)).toEqual(['starlight-n0ct-astro-integrations']);
    expect(disabled).toHaveLength(0);
    expect(n0ctaneAstro({ title: 'Docs' })).toHaveLength(0);
  });

  it('shows the keyboard layout picker only when globalPicker is explicitly enabled', () => {
    const hidden = n0ctane({ title: 'Docs', integrations: { blog: false } });
    const enabled = n0ctane({ title: 'Docs', integrations: { blog: false, kbd: { globalPicker: true } } });
    expect(hidden.components?.ThemeSelect).toContain('/components/ThemeSelect.astro');
    expect(enabled.components?.ThemeSelect).toContain('/components/KbdThemeSelect.astro');

    const blogEnabled = n0ctane({
      title: 'Docs',
      integrations: { blog: { navigation: 'header-end' }, kbd: { globalPicker: true } },
    });
    expect(blogEnabled.components?.ThemeSelect).toContain('/components/BlogKbdThemeSelect.astro');
  });

  it('omits code-block enhancements only when Expressive Code is explicitly disabled', () => {
    const config = n0ctane({
      title: 'Docs',
      integrations: { blog: false },
      starlight: { expressiveCode: false },
    });
    expect(config.expressiveCode).toBe(false);
    expect(config.plugins?.some((plugin) => plugin.name === 'starlight-codeblocks')).toBe(false);
  });

  it('leaves the Starlight default sidebar untouched when topics are omitted', () => {
    expect(normalizeN0ctConfig({ title: 'Docs' }).sidebar).toBeUndefined();
  });

  it('rejects a native advanced sidebar when list/dropdown mode delegates sidebar ownership upstream', () => {
    expect(() => n0ctane({
      title: 'Docs',
      sidebar: { topicDisplay: 'list', topics: ['guides'] },
      starlight: { sidebar: [] },
    })).toThrow(/delegates sidebar routing to starlight-sidebar-topics/);
  });

  it('supports collapsible, list, and dropdown root topic presentations', () => {
    expect(normalizeN0ctConfig({ title: 'Docs' }).sidebarTopicDisplay).toBe('collapsible');
    expect(normalizeN0ctConfig({ title: 'Docs', sidebar: { topicDisplay: 'list', topics: ['guides'] } }).sidebarTopicDisplay).toBe('list');
    expect(normalizeN0ctConfig({ title: 'Docs', sidebar: { topicDisplay: 'dropdown', topics: ['guides'] } }).sidebarTopicDisplay).toBe('dropdown');
    expect(() => normalizeN0ctConfig({ title: 'Docs', sidebar: { topicDisplay: 'tabs' as never } })).toThrow(/topicDisplay/);
  });

  it('passes shorthand topics into the native Starlight sidebar configuration', () => {
    const config = n0ctane({
      title: 'Docs',
      sidebar: { topics: ['chem'] },
      integrations: { blog: false },
    });

    expect(config.sidebar).toEqual([
      { label: 'Chem', items: [{ autogenerate: { directory: 'chem' } }] },
    ]);
  });

  it('rejects a custom Sidebar override in plugin-backed modes', () => {
    expect(() => n0ctane({
      title: 'Docs',
      sidebar: { topicDisplay: 'dropdown', topics: ['guides'] },
      starlight: { components: { Sidebar: './src/components/MySidebar.astro' } },
    })).toThrow(/starlight\.components\.Sidebar replaces the topic selector/);
  });

  it('uses the recursive snapshot sidebar in every topic display mode', () => {
    const collapsible = n0ctane({
      title: 'Docs',
      sidebar: { topicDisplay: 'collapsible', topics: ['guides'] },
      integrations: { blog: false },
    });
    const list = n0ctane({
      title: 'Docs',
      sidebar: { topicDisplay: 'list', topics: ['guides'] },
      integrations: { blog: false },
    });

    expect(collapsible.components?.Sidebar).toContain('Sidebar.astro');
    const dropdown = n0ctane({
      title: 'Docs',
      sidebar: { topicDisplay: 'dropdown', topics: ['guides'] },
      integrations: { blog: false },
    });

    expect(list.components?.Sidebar).toContain('Sidebar.astro');
    expect(dropdown.components?.Sidebar).toContain('Sidebar.astro');
  });

  it('uses the upstream version selector wrapper only when versioning is enabled', () => {
    const versioned = n0ctane({
      title: 'Docs',
      versioning: { versions: [{ slug: '1.0', label: 'v1.0' }] },
      integrations: { blog: false },
    });
    expect(versioned.components?.Sidebar).toContain('VersionedSidebar.astro');
    expect(versioned.components?.ThemeSelect).toContain('ThemeSelect.astro');
    expect(versioned.components?.ThemeSelect).not.toContain('VersionedThemeSelect');
  });

  it('turns string topics into title-cased autogenerate groups', () => {
    const result = normalizeN0ctConfig({ title: 'Docs', sidebar: { topics: ['reference', 'api-guides'] } });
    const sidebar = result.sidebar ?? [];
    expect(sidebar[0]).toMatchObject({ label: 'Reference', items: [{ autogenerate: { directory: 'reference' } }] });
    const second = sidebar[1];
    const secondLabel = typeof second === 'object' && second !== null && 'label' in second ? second.label : undefined;
    expect(secondLabel).toBe('Api Guides');
  });

  it('infers the autogenerate directory from an object link', () => {
    expect(topicToSidebar({ label: 'Guides', link: '/guides' })).toMatchObject({
      label: 'Guides', items: [{ autogenerate: { directory: 'guides' } }],
    });
  });

  it('converts standalone internal topic links to Starlight slug links', () => {
    expect(topicToSidebar({ label: 'Getting started', link: '/getting-started/', autogenerate: false })).toEqual({
      label: 'Getting started', slug: 'getting-started',
    });
  });

  it('supports icon shorthand and manual children', () => {
    expect(topicToSidebar({ label: 'Guides', icon: 'lucide:book-open', items: [{ label: 'Start', link: '/start' }] })).toMatchObject({
      label: '[lucide:book-open] Guides', items: [{ label: 'Start', link: '/start' }],
    });
  });

  it('supports an explicit autogenerate directory object', () => {
    expect(topicToSidebar({ label: 'Manuals', autogenerate: { directory: 'docs/manuals' } })).toMatchObject({
      label: 'Manuals', items: [{ autogenerate: { directory: 'docs/manuals' } }],
    });
  });

  it('allows explicit autogeneration with provided items', () => {
    const generated = topicToSidebar({ label: 'Guides', link: '/guides', items: [{ label: 'Intro', link: '/guides/' }], autogenerate: true });
    expect(typeof generated === 'object' && generated !== null && 'items' in generated ? generated.items : []).toHaveLength(2);
  });

  it('does not infer content directories from external links', () => {
    expect(topicToSidebar({ label: 'Community', link: 'https://example.com' })).toMatchObject({
      label: 'Community', link: 'https://example.com',
    });
  });

  it('rejects empty labels and unsafe topic paths', () => {
    expect(() => topicToSidebar({ label: '  ', link: '/x', autogenerate: false })).toThrow(/labels must not be empty/);
    expect(() => topicToSidebar({ label: 'Unsafe', link: 'file:///etc/passwd', autogenerate: false })).toThrow(/URL scheme/);
    expect(() => topicToSidebar('')).toThrow(/non-empty path/);
    expect(() => topicToSidebar('../secrets')).toThrow(/dot segments/);
  });

  it('requires a directory when autogeneration is enabled', () => {
    expect(() => topicToSidebar({ label: 'Unresolved', autogenerate: true })).toThrow(/has no directory/);
  });

  it('leaves validation of versioning options to starlight-versions', () => {
    expect(normalizeN0ctConfig({ title: 'Docs', versioning: false })).toMatchObject({ title: 'Docs' });
  });
  it('builds two-state named syntax themes and disables automatic appearance switching', () => {
    const config = n0ctane({
      title: 'Docs',
      integrations: { blog: false },
      theme: {
        defaultTheme: 'github',
        themes: {
          n0ctane: {},
          github: { label: 'GitHub' },
        },
      },
    });
    const expressiveCode = config.expressiveCode as {
      themes?: Array<{ name: string }>;
      useStarlightDarkModeSwitch?: boolean;
      useDarkModeMediaQuery?: boolean;
      themeCssSelector?: (theme: { name: string }) => string;
    };

    expect(expressiveCode.themes?.map(({ name }) => name)).toEqual([
      'n0ctane-dark',
      'n0ctane-light',
      'github-dark',
      'github-light',
    ]);
    expect(expressiveCode.useStarlightDarkModeSwitch).toBe(false);
    expect(expressiveCode.useDarkModeMediaQuery).toBe(false);
    expect(expressiveCode.themeCssSelector?.({ name: 'github-dark' }))
      .toBe('[data-n0ct-code-theme="github-dark"]');
  });

});
