// @ts-check
/**
 * N0ctane demo configuration.
 * @satisfies {import('./src/types.js').N0ctConfig}
 */
const config = {
  favicon: '/favicons/n0ctane.svg',
  title: 'N0ctane',
  description: 'A modern, readable documentation theme for Astro Starlight.',
  sidebar: {
    topicDisplay: 'dropdown',
    topics: [
      { label: 'Start here', id: 'start', icon: 'lucide:rocket', link: '/getting-started/', items: ['getting-started', 'contributing', 'changelog'] },
      { label: 'Guides', id: 'guides', icon: 'lucide:book-open', link: '/guides' },
      { label: 'Integrations', id: 'integrations', icon: 'lucide:blocks', link: '/integrations' },
      { label: 'Components', id: 'components', icon: 'lucide:blocks', link: '/components' },
      { label: 'Showcase', id: 'showcase', icon: 'lucide:sparkles', link: '/showcase' },
      { label: 'Reference', id: 'reference', icon: 'lucide:library', link: '/reference' },
    ],
  },
  versioning: {
    versions: [
      { slug: '1.5.0', label: 'v1.5.0', redirect: 'same-page' },
      { slug: '1.4.0', label: 'v1.4.0', redirect: 'same-page' },
      { slug: '0.2.0', label: 'v0.2.0', redirect: 'same-page' },
    ],
    current: { label: 'v1.5.1', redirect: 'same-page' },
    exclude: ['blog/**'],
  },
  integrations: {
    basePath: {},
    announcement: {
      displayMode: 'stack',
      announcements: [
        {
          id: 'n0ctane-v150-release',
          variant: 'tip',
          content: 'Starlight-N0ct v1.5.0 adds server-originated Web Push notifications powered by Cloudflare Workers and GitHub deployment webhooks.',
        },
        {
          id: 'n0ctane-v130-release',
          content: 'Starlight-N0ct v1.3.0 adds installable PWA support, offline caching, and browser install controls.',
        },
        {
          id: 'n0ctane-v120-release',
          content: 'Starlight-N0ct v1.2.0 adds KaTeX + mhchem, interactive quizzes, Mermaid diagrams, and advanced code blocks.',
        },
        {
          id: 'demo-notification-note',
          variant: 'note',
          content: 'Demo notice: <strong>rich announcement content</strong> is being tested alongside PWA notification delivery.',
          link: { text: 'Explore PWA settings', href: '/integrations/pwa/' },
          dismissible: true,
        },
        {
          id: 'demo-notification-caution',
          variant: 'caution',
          content: 'Scheduled demo notice: this banner tests announcement date windows and the Updates notification channel.',
          startDate: '2026-12-11',
          endDate: '2027-01-31',
          dismissible: false,
        },
        {
          id: 'demo-notification-danger',
          variant: 'danger',
          content: 'Demo-only danger style check. This is a visual test banner, not an active security warning.',
          dismissible: true,
        },
        {
          id: 'pwa-push-test-2026-12-11',
          variant: 'note',
          content: 'TEST: N0ctane Web Push is being tested. This temporary announcement checks whether published Updates can trigger a notification on subscribed PWAs.',
          startDate: '2026-12-11',
          endDate: '2026-12-18',
          link: { text: 'Read the test post', href: '/blog/pwa-web-push-live-test/' },
          dismissible: true,
        },
        {
          id: 'pwa-push-test-channels-2026-12-11',
          variant: 'tip',
          content: 'PWA TEST: Updates channel check. This separate announcement verifies that multiple announcement IDs are detected and delivered independently.',
          startDate: '2026-12-11',
          endDate: '2026-12-18',
          link: { text: 'Read the channel test', href: '/blog/pwa-web-push-channel-test/' },
          dismissible: true,
        },
        {
          id: 'pwa-push-test-clickthrough-2026-12-11',
          variant: 'note',
          content: 'PWA TEST: Notification click-through check. Open this update from your installed app and confirm it navigates to the linked Blog article.',
          startDate: '2026-12-11',
          endDate: '2026-12-18',
          link: { text: 'Test notification links', href: '/blog/pwa-web-push-clickthrough-test/' },
          dismissible: true,
        },
        {
          id: 'pwa-github-feed-verified-2026-12-11',
          variant: 'tip',
          content: 'LIVE TEST: This is a new announcement published after the Cloudflare notification baseline. It verifies the GitHub deployment webhook, manifest feed, and automatic Updates notification path.',
          startDate: '2026-12-11',
          endDate: '2026-12-18',
          link: { text: 'Read the Blog feed test', href: '/blog/pwa-github-blog-feed-verification/' },
          dismissible: true,
        },
        {
          id: 'pwa-github-feed-retry-2026-12-11',
          variant: 'tip',
          content: 'LIVE RETRY TEST: This announcement was published after the webhook recovery update. It checks that a fresh GitHub Pages deployment is scanned and the Updates channel is queued.',
          startDate: '2026-12-11',
          endDate: '2026-12-18',
          link: { text: 'Read the feed recovery test', href: '/blog/pwa-github-feed-retry-verification/' },
          dismissible: true,
        },
      ],
    },
    // The keyboard layout selector appears in the header only when explicitly enabled.
    kbd: { globalPicker: true },
    llmsTxt: {},
    scrollToTop: { smoothScroll: true },
    llmActions: {},
    sidebarSwipe: {},
    linksValidator: {
      // Blog routes are generated by a separate plugin and are not Starlight docs pages.
      // Ignore their links, including paths rewritten with Astro's base prefix.
      exclude: ({ link }) => /(?:^|\/)blog(?:\/|$)/.test(link.split(/[?#]/, 1)[0] ?? link),
    },
    blog: {
      navigation: 'header-start',
      metrics: { readingTime: true, words: 'rounded' },
      authors: {
        team: {
          name: 'N0ctane._.Dev',
          title: 'Creator and maintainer',
          picture: 'https://avatars.githubusercontent.com/u/190913700?v=4',
          url: 'https://github.com/n0ctanedev',
        },
      },
    },
    imageZoom: {},
    quiz: {},
    codeblocks: {},
    katex: {},
    mermaid: {},
    // Enable installability, offline support, and opt-in PWA update notifications.
    pwa: {
      notifications: {
        push: { endpoint: "https://n0ctane-pwa-push.n0ctanedev.workers.dev" },
        blog: { sender: 'News' },
        announcements: { sender: 'Updates' },
      },
    },
  },
  icons: {
    iconDir: './src/icons',
    include: { lucide: ['*'] },
  },
  footer: {
    text: 'Built with Starlight-N0ct',
    links: [
      { label: 'N0ctane._.Dev', link: 'https://github.com/n0ctanedev', newTab: true },
      { label: 'GitHub', link: 'https://github.com/n0ctanedev/starlight-n0ct', newTab: true },
      { label: 'Blog', link: '/blog/' },
    ],
    icons: [
      { icon: 'lucide:github', link: 'https://github.com/n0ctanedev/starlight-n0ct', label: 'GitHub', newTab: true },
    ],
  },
  theme: {
    defaultTheme: 'n0ctane',
    themes: {
      n0ctane: {
        label: 'N0ctane',
        favicon: '/favicons/n0ctane.svg',
        logo: { dark: '/logos/n0ctane-dark.svg', light: '/logos/n0ctane-light.svg' },
        colors: {
          dark: {
            brandGradient: 'linear-gradient(115deg, #F25CFF 0%, #8C42FF 52%, #00E5FF 100%)',
            palette: {
              primary: '#F25CFF', secondary: '#8C42FF', accent: '#00E5FF',
              surface: '#131626', text: '#E6EAF8', highlight: '#2A85FF',
              highlightText: '#080A15', background: '#0B0D17',
            },
            codePalette: {
              background: '#0D1020', foreground: '#E6EAF8',
              comment: '#A3AED1', keyword: '#FF8DD6', string: '#9FE6B8',
              number: '#FFD18A', function: '#79DDF8', type: '#BDAAFF',
              variable: '#E8ECFA', tag: '#72DCEB', attribute: '#F6A8D8',
              punctuation: '#C0CBE5', invalid: '#FF829A',
            },
          },
          light: {
            brandGradient: 'linear-gradient(115deg, #B72DBF 0%, #7540CE 52%, #00AFC2 100%)',
            palette: {
              primary: '#B72DBF', secondary: '#7540CE', accent: '#00AFC2',
              surface: '#FFFFFF', text: '#211D32', highlight: '#286DCE',
              highlightText: '#FFFFFF', background: '#F6F5FB',
            },
            codePalette: {
              background: '#F3F1F8', foreground: '#29253D',
              comment: '#68627F', keyword: '#92247E', string: '#08764D',
              number: '#875400', function: '#00688F', type: '#5D3BA5',
              variable: '#29253D', tag: '#006F88', attribute: '#92266B',
              punctuation: '#514B64', invalid: '#B42345',
            },
          },
        },
      },
      github: {
        label: 'GitHub',
        favicon: '/favicons/github.svg',
        logo: { dark: '/logos/github-dark.svg', light: '/logos/github-light.svg' },
        colors: {
          dark: {
            brandGradient: 'linear-gradient(115deg, #4493F8 0%, #8957E5 52%, #3FB950 100%)',
            palette: {
              primary: '#4493F8', secondary: '#8957E5', accent: '#3FB950',
              surface: '#161B22', text: '#E6EDF3', highlight: '#1F6FEB',
              highlightText: '#FFFFFF', background: '#0D1117',
            },
          },
          light: {
            brandGradient: 'linear-gradient(115deg, #0969DA 0%, #8250DF 52%, #1A7F37 100%)',
            palette: {
              primary: '#0969DA', secondary: '#8250DF', accent: '#1A7F37',
              surface: '#FFFFFF', text: '#1F2328', highlight: '#DDF4FF',
              highlightText: '#0550AE', background: '#F6F8FA',
            },
          },
        },
      },

      catppuccin: {
        label: 'Catppuccin',
        favicon: '/favicons/catppuccin.svg',
        logo: { dark: '/logos/catppuccin-dark.svg', light: '/logos/catppuccin-light.svg' },
        colors: {
          dark: {
            brandGradient: 'linear-gradient(115deg, #CBA6F7 0%, #F5C2E7 52%, #89DCEB 100%)',
            palette: {
              primary: '#CBA6F7', secondary: '#F5C2E7', accent: '#89DCEB',
              surface: '#313244', text: '#CDD6F4', highlight: '#89B4FA',
              highlightText: '#1E1E2E', background: '#1E1E2E',
            },
            codePalette: {
              background: '#1E1E2E', foreground: '#CDD6F4',
              comment: '#6C7086', keyword: '#CBA6F7', string: '#A6E3A1',
              number: '#FAB387', function: '#89B4FA', type: '#F9E2AF',
              variable: '#CDD6F4', tag: '#F38BA8', attribute: '#89DCEB',
              punctuation: '#BAC2DE', invalid: '#F38BA8',
            },
          },
          light: {
            brandGradient: 'linear-gradient(115deg, #8839EF 0%, #EA76CB 52%, #179299 100%)',
            palette: {
              primary: '#8839EF', secondary: '#EA76CB', accent: '#179299',
              surface: '#E6E9EF', text: '#4C4F69', highlight: '#1E66F5',
              highlightText: '#FFFFFF', background: '#EFF1F5',
            },
            codePalette: {
              background: '#EFF1F5', foreground: '#4C4F69',
              comment: '#9CA0B0', keyword: '#8839EF', string: '#40A02B',
              number: '#FE640B', function: '#1E66F5', type: '#DF8E1D',
              variable: '#4C4F69', tag: '#D20F39', attribute: '#179299',
              punctuation: '#5C5F77', invalid: '#D20F39',
            },
          },
        },
      },
      'rose-pine': {
        label: 'Rosé Pine',
        favicon: '/favicons/rose-pine.svg',
        logo: { dark: '/logos/rose-pine-dark.svg', light: '/logos/rose-pine-light.svg' },
        colors: {
          dark: {
            brandGradient: 'linear-gradient(115deg, #C4A7E7 0%, #EBBCBA 52%, #9CCFD8 100%)',
            palette: {
              primary: '#C4A7E7', secondary: '#EBBCBA', accent: '#9CCFD8',
              surface: '#1F1D2E', text: '#E0DEF4', highlight: '#403D52',
              highlightText: '#E0DEF4', background: '#191724',
            },
            codePalette: {
              background: '#191724', foreground: '#E0DEF4',
              comment: '#6E6A86', keyword: '#C4A7E7', string: '#9CCFD8',
              number: '#F6C177', function: '#31748F', type: '#EBBCBA',
              variable: '#E0DEF4', tag: '#EB6F92', attribute: '#9CCFD8',
              punctuation: '#908CAA', invalid: '#EB6F92',
            },
          },
          light: {
            brandGradient: 'linear-gradient(115deg, #907AA9 0%, #D7827E 52%, #56949F 100%)',
            palette: {
              primary: '#907AA9', secondary: '#D7827E', accent: '#56949F',
              surface: '#FFFAF3', text: '#464261', highlight: '#CEC9D6',
              highlightText: '#464261', background: '#FAF4ED',
            },
            codePalette: {
              background: '#FAF4ED', foreground: '#464261',
              comment: '#9893A5', keyword: '#907AA9', string: '#286983',
              number: '#EA9D34', function: '#286983', type: '#D7827E',
              variable: '#464261', tag: '#B4637A', attribute: '#56949F',
              punctuation: '#797593', invalid: '#B4637A',
            },
          },
        },
      },
      dracula: {
        label: 'Dracula',
        favicon: '/favicons/dracula.svg',
        logo: { dark: '/logos/dracula-dark.svg', light: '/logos/dracula-light.svg' },
        colors: {
          dark: {
            brandGradient: 'linear-gradient(115deg, #BD93F9 0%, #FF79C6 52%, #8BE9FD 100%)',
            palette: {
              primary: '#BD93F9', secondary: '#FF79C6', accent: '#8BE9FD',
              surface: '#343746', text: '#F8F8F2', highlight: '#44475A',
              highlightText: '#F8F8F2', background: '#282A36',
            },
            codePalette: {
              background: '#282A36', foreground: '#F8F8F2',
              comment: '#6272A4', keyword: '#FF79C6', string: '#F1FA8C',
              number: '#FFB86C', function: '#50FA7B', type: '#8BE9FD',
              variable: '#F8F8F2', tag: '#FF79C6', attribute: '#8BE9FD',
              punctuation: '#F8F8F2', invalid: '#FF5555',
            },
          },
          light: {
            brandGradient: 'linear-gradient(115deg, #644AC9 0%, #A3144D 52%, #036A96 100%)',
            palette: {
              primary: '#644AC9', secondary: '#A3144D', accent: '#036A96',
              surface: '#ECE9DF', text: '#1F1F1F', highlight: '#CFCFDE',
              highlightText: '#1F1F1F', background: '#FFFBEB',
            },
            codePalette: {
              background: '#FFFBEB', foreground: '#1F1F1F',
              comment: '#6C664B', keyword: '#A3144D', string: '#846E15',
              number: '#A34D14', function: '#14710A', type: '#036A96',
              variable: '#1F1F1F', tag: '#A3144D', attribute: '#036A96',
              punctuation: '#1F1F1F', invalid: '#CB3A2A',
            },
          },
        },
      },
      nord: {
        label: 'Nord',
        favicon: '/favicons/nord.svg',
        logo: { dark: '/logos/nord-dark.svg', light: '/logos/nord-light.svg' },
        colors: {
          dark: {
            brandGradient: 'linear-gradient(110deg, #88C0D0 0%, #81A1C1 55%, #8FBCBB 100%)',
            palette: {
              primary: '#88C0D0', secondary: '#81A1C1', accent: '#8FBCBB',
              surface: '#3B4252', text: '#ECEFF4', highlight: '#5E81AC',
              highlightText: '#ECEFF4', background: '#2E3440',
            },
            codePalette: {
              background: '#2E3440', foreground: '#ECEFF4',
              comment: '#7B88A1', keyword: '#81A1C1', string: '#A3BE8C',
              number: '#B48EAD', function: '#88C0D0', type: '#EBCB8B',
              variable: '#ECEFF4', tag: '#8FBCBB', attribute: '#D08770',
              punctuation: '#D8DEE9', invalid: '#BF616A',
            },
          },
          light: {
            brandGradient: 'linear-gradient(110deg, #5E81AC 0%, #81A1C1 55%, #5E9FA6 100%)',
            palette: {
              primary: '#5E81AC', secondary: '#81A1C1', accent: '#5E9FA6',
              surface: '#E5E9F0', text: '#2E3440', highlight: '#D8DEE9',
              highlightText: '#2E3440', background: '#ECEFF4',
            },
            codePalette: {
              background: '#ECEFF4', foreground: '#2E3440',
              comment: '#68758A', keyword: '#5E81AC', string: '#3B6B45',
              number: '#8C5B76', function: '#4C789E', type: '#8A641E',
              variable: '#2E3440', tag: '#397B78', attribute: '#985B45',
              punctuation: '#4C566A', invalid: '#B5484D',
            },
          },
        },
      },
      flexoki: {
        label: 'Flexoki',
        favicon: '/favicons/flexoki.svg',
        logo: { dark: '/logos/flexoki-dark.svg', light: '/logos/flexoki-light.svg' },
        colors: {
          dark: {
            brandGradient: 'linear-gradient(110deg, #DA702C 0%, #D0A215 52%, #879A39 100%)',
            palette: {
              primary: '#DA702C', secondary: '#D0A215', accent: '#879A39',
              surface: '#1C1B1A', text: '#CECDC3', highlight: '#4385BE',
              highlightText: '#100F0F', background: '#100F0F',
            },
            codePalette: {
              background: '#100F0F', foreground: '#CECDC3',
              comment: '#878580', keyword: '#DA702C', string: '#879A39',
              number: '#D0A215', function: '#4385BE', type: '#BC5215',
              variable: '#CECDC3', tag: '#66800B', attribute: '#CE5D97',
              punctuation: '#B7B5AC', invalid: '#D14D41',
            },
          },
          light: {
            brandGradient: 'linear-gradient(110deg, #BC5215 0%, #DA702C 52%, #66800B 100%)',
            palette: {
              primary: '#BC5215', secondary: '#4385BE', accent: '#66800B',
              surface: '#F2F0E5', text: '#100F0F', highlight: '#DAD8CE',
              highlightText: '#100F0F', background: '#FFFCF0',
            },
            codePalette: {
              background: '#FFFCF0', foreground: '#100F0F',
              comment: '#6F6E69', keyword: '#BC5215', string: '#66800B',
              number: '#8A6A00', function: '#205EA6', type: '#AF3029',
              variable: '#100F0F', tag: '#3D6B3D', attribute: '#A02F6F',
              punctuation: '#575653', invalid: '#AF3029',
            },
          },
        },
      },
    },
    glow: 'balanced',
    contentWidth: '58rem',
    sidebarWidth: '17rem',
  },
  starlight: {
    logo: {
      src: './src/assets/n0ctane.svg',
      alt: 'N0ctane logo',
    },
    lastUpdated: true,
    editLink: { baseUrl: 'https://github.com/n0ctanedev/starlight-n0ct/edit/main/docs/' },
  },
};
export default config;
