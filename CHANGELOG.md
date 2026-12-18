## 2.2.0

- Make Starlight Image Zoom a core feature and wrap themed SVGs with the accessible `Zoom` component.
- Add optional Astro Gallery integration and CLI support, plus a complete image-features showcase.
- Fix N0ctOS showcase artwork, add Preview/Code tabs, and refine the selected code-tab styling.
- Preserve starter `.gitignore` files in npm packages and generated projects.
- Make npm publishing manual-only so merging this version does not publish it.

## 2.1.0

- Add the reusable `ThemeSvg` component for palette-aware inline SVGs, collision-safe fragment ID rewriting and viewport-fit sizing.
- Give semantic Callouts a softly tinted top-left-to-bottom-right gradient, with muted red, yellow, green, blue and neutral tones across the full panel.
- Keep the N0ctane dark-mode logo in both appearance modes and remove the unused light-logo asset from docs and starter templates.
- Expand the docs showcase with themed STEM SVGs, raster/remote images and an Image Zoom demonstration.

## 2.0.3

- Remove the experimental sidebar auto-collapse option and its runtime code, restoring standard Starlight group expansion and persisted sidebar state.

## 2.0.2

- Request visible, non-silent Web Push alerts with persistent notification presentation and vibration where supported; operating-system notification preferences remain authoritative.
- Track unread push notifications in IndexedDB so app-icon badges persist across service-worker events and remain accurate when notifications with the same tag replace one another.
- Clear persisted unread state and the app badge when a notification is opened or dismissed, or when the installed PWA becomes visible; serialize state changes to avoid lost updates.
- Synchronize the package and demo service-worker assets and add Blog/announcement fixtures for pop-up, badge, and notification-click testing.

# Changelog

## 2.0.1

- Fix the mobile install-query flow by moving the install dialog out of the responsive header before opening it, preventing an invisible modal from blocking page interaction.
- Add regression coverage to ensure the dialog is reparented to `document.body` before `showModal()` is called.

## 2.0.0

- Make the navbar Share action independently configurable with `shareButton`, and available whether or not PWA support is enabled.
- Add `n0ct-install=1` to links shared from PWA-enabled sites; opening the link displays an install panel with a user-activated native install action where supported.
- Show a visible clipboard confirmation when native sharing is unavailable, and retain a clean URL for non-PWA sites.
- Reuse the configured favicon as the manifest and Web Push notification icon/badge source, and derive Chromium's 192×192 and 512×512 install fallbacks from that same file instead of maintaining separate artwork.
- Keep custom manifest paths and optional Apple touch icons supported.

## 1.9.0

- Add a conditional **Share** action to the right-side navbar whenever PWA support is enabled.
- Query native sharing support with `navigator.canShare()` before invoking `navigator.share()`; copy the current page URL when native sharing is unavailable or the data is unsupported.
- Share the current document title, description, and page URL without requiring a separate share backend.

## 1.8.0

- Use the PWA's full-colour app icon for Web Push notifications and a dedicated transparent monochrome icon for compact notification badges.
- Sync unread Web Push notifications to the installed app's icon through the Badging API, clear the count when notifications are dismissed, and reset it when the app is opened.
- Generate and install the monochrome badge asset for new PWA setups; upgrade all existing 1.x projects through the feature CLI without replacing customised files.

## 1.7.1

- Keep browser-native PWA installation exclusive to the existing navbar control.
- Preserve the existing navbar install prompt and installed-app detection.

## 1.7.0

- Fix search result navigation so the main result card opens the best-matching Pagefind section instead of always starting at the top of the page.
- Fix the CLI upgrade path so existing 1.6.x projects, including 1.6.4 and 1.6.5, can be upgraded to the current package release.
- Hide the navbar install action for installed PWAs using standalone-mode and related-app detection.

## 1.6.5

- Keep the browser's native PWA install promotion enabled by default instead of intercepting `beforeinstallprompt` for a custom header button.
- Retain the N0ctane header install button as an explicit `integrations.pwa.installButton: true` opt-in and document Chrome's manifest requirements and browser-managed install flow.

## 1.6.4

- Expose the contextual search and duplicate-result helpers through a browser-safe package subpath.
- Build the search module independently from Astro integrations and native Tailwind dependencies to support client-side use.

## 1.6.3

- Fix duplicate search cards across directory-index and HTML URL aliases, query strings, fragments, trailing slashes, and deployment base paths.
- Merge unique Pagefind section matches from duplicate page hits while preserving the highest-ranked page result.
- Add two independent deduplication guards: one immediately after Pagefind results are loaded and another in contextual ranking.

## 1.6.2

- Restore distinct, elevated search result cards with visible borders, rounded corners, and comfortable spacing while retaining full-row links and section breadcrumbs.
- Rotate configured announcement banners automatically every 3 seconds using the announcement plugin's native carousel mode.
- Add `integrations.blog.title` to rename the Blog navbar link and matching search filter; the Blog checkbox appears only when the integration is enabled and includes Blog routes when checked.
- Upgrade existing 1.6.0 and 1.6.1 projects to 1.6.2 through the feature CLI.

## 1.6.1

- Make each search result row a direct, full-width link to its page instead of requiring a click on the title alone.
- Render section matches as compact, accessible `Page › Heading` breadcrumbs that navigate to the exact Pagefind section URL.
- Replace oversized result cards with compact rows that keep excerpts and scope labels readable.
- Deduplicate Pagefind hits by canonical URL before contextual ranking, ignoring URL query strings, fragments, and trailing-slash differences while preserving the first/highest-relevance hit.
- Extend the existing-project CLI upgrade path to move 1.6.0 projects to 1.6.1.

## 1.6.0

- Replace the default search UI with a N0ctane-styled Pagefind interface that ranks results by page proximity: same page, same directory, nearest shared parents, then global results.
- Make the scope priority order, parent depth, result count, query length, debounce delay, and Pagefind relevance weights configurable from n0ct.config.mjs.
- Keep Pagefind's static index and original relevance as the stable tie-breaker; add regression tests for scope assignment, nearest-parent ordering, base paths, and configuration validation.
- Add opt-in page-frontmatter tags, a reusable docs-schema helper, tag chips, Pagefind metadata weight defaults, and `n0ct add tags` support for existing projects.


## 1.5.3

- Create Cloudflare KV namespaces with a project-specific `<project>-SUBSCRIPTIONS` name to avoid collisions with generic or other projects' namespaces, while keeping the Worker binding named `SUBSCRIPTIONS`.
- Add CLI regression tests for namespace naming and binding compatibility.

## 1.5.2

- Fix KV namespace ID parsing for Wrangler's human-readable `Created namespace ... with ID \"...\"` output; the old parser incorrectly required `id:` or `id=` and could abort before saving project settings.
- Persist the detected project URL, GitHub repository, deployment workflow, branch, VAPID settings, and provisioned KV namespace into the Wrangler config before queue/secret operations, so interrupted setup cannot leave stale template values behind.
- Validate the saved Worker configuration before deployment and add regression coverage for generated settings and placeholder rejection.
- Guard generated GitHub Actions deployments against unconfigured template values; run Worker type-checks on pull requests without attempting production deployment.

## 1.5.1

- Fix `n0ct pwa push setup` so it inspects deployed Worker secrets and generates a fresh matching VAPID key pair when the private key is missing.
- Add additional demo Blog posts and announcements to test multiple Web Push messages, sender labels, and notification click-through.
- Snapshot the v1.5.0 documentation before beginning v1.5.1 development.

## 1.5.0

- Replace best-effort client polling and Periodic Background Sync with server-originated Web Push notifications.
- Add a Cloudflare Worker backend that validates GitHub deployment webhooks, tracks published Blog/announcement content in KV, queues fan-out deliveries with retries, and sends encrypted VAPID Web Push.
- Add n0ct pwa push setup to scaffold and deploy the Worker, provision KV, generate secrets, configure the site endpoint, and register the GitHub webhook when GitHub CLI is available.
- Add automatic Cloudflare Worker redeployment workflow and a complete PWA Web Push setup guide using Starlight Steps.
- Remove visitor-configurable polling intervals and request notification permission after PWA installation/first standalone launch.
- Snapshot the v1.4.0 documentation before beginning v1.5.0 development.

## 1.4.0

- Refresh the 1.2.0 / 1.3.0 / 1.4.0 release announcement set and documentation showcase.
- Update starter templates and the existing-project feature updater to target package version 1.4.0.
- Add opt-in PWA notifications for Blog RSS and hardcoded announcements, with configurable sender labels, visitor channel preferences, and a developer-defined polling interval.

## 1.3.0

- Add opt-in Progressive Web App support with a base-path-aware web app manifest, PNG install icons, scoped service worker, and offline fallback page.
- Add a Chromium install button that appears only after the browser reports the site is installable, while preserving native browser install behavior on unsupported platforms.
- Extend the interactive project installer and n0ct add pwa to scaffold PWA files in new and existing N0ctane projects without overwriting existing custom assets.
- Add PWA integration documentation, CLI guidance, and automated scaffold/lifecycle coverage.

## 1.2.0

- Add KaTeX math rendering with the mhchem extension for chemical formulae, reactions, and ions.
- Add Starlight Quiz for interactive questions, page progress tracking, and quiz results.
- Add the Starlight Codeblocks configuration surface while preserving N0ctane's existing curated code-block defaults.
- Add Mermaid diagrams through the Astro Mermaid integration, with a shared Astro config hook so Mermaid and KaTeX can compose on the same Unified Markdown processor.
- Expose n0ctaneAstro(n0ctConfig) for the Astro-side integrations and include it in both project templates.
- Extend the interactive installer and n0ct add to configure Quiz, Codeblocks, KaTeX, and Mermaid in existing N0ctane projects. Upgrading from a 1.1.x dependency updates the N0ctane package to ^1.2.0.
- Add dedicated integration guides, upstream documentation links, and a live showcase for equations, chemistry notation, quizzes, diagrams, and advanced code examples.
- Pin KaTeX to the patched 0.19.1 release through package overrides.

## 1.0.0

First stable release of N0ctane for Astro Starlight.

- Rework the documentation information architecture and add dedicated component references with usage and CSS hooks.
- Replace the theme playground with a focused editor, live component preview, reset controls, and copyable configuration.
- Add keyboard-driven installer menus for template and integration selection, with descriptions for every optional integration.
- Add a dedicated Blog + Documentation template alongside the general documentation starter.
- Add global and per-theme favicon selection, matching footer branding, and palette-aware brand gradients.
- Compose LLM Page Actions with Starlight Versions so both page features can render together.
- Refresh the README, screenshots section, homepage, and release metadata.

## 0.2.0

- Add stable mode-qualified color tokens such as --n0ct-dark-base and --n0ct-light-surface.
- Add independent dark and light syntax palettes through theme.colors.*.codePalette, sharing the resolver with UI colors.
- Improve default light/dark documentation contrast, badges, heading accents, and code-frame styling.
- Remove the standalone Command component in favor of standard Expressive Code fences.
- Restore macOS-style terminal title-bar dots, remove the extra copy button, and clean up duplicate code-frame outlines.
- Expand the demo with active blog, versioning, announcement, keyboard, image zoom, and showcase content.
- Bump the package version to 0.2.0.

## 0.1.4

- Normalize version matching when deployed with or without trailing slashes and verify the Astro base-path boundary.
- Gate CI and publishing on the full root and demo dependency audits at low severity and above.
- Bump the package patch version after the compatibility and release-pipeline fixes.

## 0.1.3

- Force the patched esbuild 0.28.x line to avoid the reported vulnerable 0.27.7 build.
- Add a production dependency audit gate to the full validation command and release workflows.
- Insert generated theme tokens before project custom CSS so user overrides retain precedence.
- Trim and validate sidebar/version labels; reject duplicate historical version labels.
- Validate footer and sidebar URLs to reject unsafe schemes and malformed path inputs.
- Update Lucide collection dependency and npm install-script guidance.
- Tighten release documentation and package metadata.

## 0.1.2

- Fix strict TypeScript resolution around Starlight plugin package source declarations.
- Preserve native Starlight sidebar restore markers in the custom sidebar renderer.
- Correct sidebar topic expansion to emit only native Starlight group/link shapes.
- Keep theme cycling compatible with Starlight 0.43's ThemeProvider.
- Preserve native Starlight sidebar group restore markers and reject duplicate version paths.
- Update package and repository metadata to @n0ctanedev/starlight-n0ct.

## 0.1.1

- Rename the package to @n0ctanedev/starlight-n0ct.
- Align GitHub metadata and demo deployment with n0ctanedev/starlight-n0ct.
- Fix strict TypeScript checking of upstream plugin source exports with isolated plugin type shims.
- Type the generated Starlight config and Expressive Code options explicitly.
- Improve normalized sidebar typing and config validation.
- Approve the esbuild install script through npm's project allowScripts policy.
- Bundle the Lucide Iconify collection as a runtime dependency and enable it by default.

## 0.1.0

- Initial N0ctane theme package scaffold.
- Add Space Grotesk and Space Mono typography.
- Add neon purple/blue theme tokens and reduced-motion support.
- Add Starlight component overrides, version selector, icon-aware sidebar and custom callout.
- Add concise n0ct.config.mjs expansion and nine configurable Starlight plugins.
- Add demo documentation and GitHub workflows.
