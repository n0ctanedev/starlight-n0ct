// @ts-check

/**
 * N0ctane Starlight configuration.
 * @satisfies {import('@n0ctanedev/starlight-n0ct').N0ctConfig}
 */
const config = {
  favicon: '/favicons/n0ctane.svg',
  title: 'My Publication',
  description: 'A blog and documentation publication powered by Starlight-N0ct.',
  versioning: false,
  sidebar: {
    topicDisplay: 'dropdown',
    topicOptions: { exclude: ['/blog', '/blog/**/*'] },
    topics: [
      {
        label: 'Start here',
        id: 'start',
        icon: 'lucide:rocket',
        link: '/getting-started/',
        items: ['getting-started'],
      },
      {
        label: 'Guides',
        id: 'guides',
        icon: 'lucide:book-open',
        link: '/guides/',
        directory: 'guides',
      },
      {
        label: 'Reference',
        id: 'reference',
        icon: 'lucide:library',
        link: '/reference/',
        directory: 'reference',
      },
    ],
  },
  integrations: {
    basePath: false,
    announcement: false,
    kbd: false,
    llmsTxt: {},
    scrollToTop: {},
    llmActions: false,
    sidebarSwipe: {},
    linksValidator: {
      exclude: ({ link }) => {
        const path = link.split(/[?#]/, 1)[0];
        const prefix = '/blog';
        return path === 'blog' || path === prefix || path.startsWith('blog/') || path.endsWith(prefix) || path.includes(prefix + '/');
      },
    },
    blog: {
      title: 'Blog',
      prefix: 'blog',
      navigation: 'header-start',
      metrics: { readingTime: true, words: 'rounded' },
      authors: {
        team: {
          name: 'Your publication',
          title: 'Editorial team',
          url: 'https://example.com/about',
        },
      },
    },
    tags: false,
    astroGallery: false,
    quiz: {},
    codeblocks: {},
    katex: {},
    mermaid: {},
    pwa: false,
  },
  starlight: {
    logo: {
      dark: './src/assets/n0ctane-dark.svg',
      light: './src/assets/n0ctane-dark.svg',
      alt: 'N0ctane logo',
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
        logo: { dark: '/logos/n0ctane-dark.svg', light: '/logos/n0ctane-dark.svg' },
        colors: {
          dark: {
            brandGradient: 'linear-gradient(115deg, #F25CFF 0%, #8C42FF 52%, #00E5FF 100%)',
            palette: { primary: '#F25CFF', secondary: '#8C42FF', accent: '#00E5FF', surface: '#131626', text: '#E6EAF8', highlight: '#2A85FF', highlightText: '#080A15', background: '#0B0D17' },
            codePalette: { background: '#0D1020', foreground: '#E6EAF8', comment: '#A3AED1', keyword: '#FF8DD6', string: '#9FE6B8' },
          },
          light: {
            brandGradient: 'linear-gradient(115deg, #B72DBF 0%, #7540CE 52%, #00AFC2 100%)',
            palette: { primary: '#B72DBF', secondary: '#7540CE', accent: '#00AFC2', surface: '#FFFFFF', text: '#211D32', highlight: '#286DCE', highlightText: '#FFFFFF', background: '#F6F5FB' },
            codePalette: { background: '#F3F1F8', foreground: '#29253D', comment: '#68627F', keyword: '#92247E', string: '#08764D' },
          },
        },
      },
      evergreen: {
        label: 'Evergreen',
        colors: {
          dark: {
            brandGradient: 'linear-gradient(115deg, #A9C89B 0%, #C5C69A 52%, #85B9A0 100%)',
            palette: { primary: '#A9C89B', secondary: '#C5C69A', accent: '#85B9A0', surface: '#1B2921', text: '#E1E9DF', highlight: '#31473A', highlightText: '#ECF2E8', background: '#111A15' },
            codePalette: { background: '#151F19', foreground: '#E1E9DF' },
          },
          light: {
            brandGradient: 'linear-gradient(115deg, #52764C 0%, #7A7442 52%, #367761 100%)',
            palette: { primary: '#52764C', secondary: '#7A7442', accent: '#367761', surface: '#FBFCF7', text: '#29372C', highlight: '#DFE9D9', highlightText: '#2D3B2E', background: '#F1F5ED' },
            codePalette: { background: '#F4F7EF', foreground: '#29372C' },
          },
        },
      },
      ember: {
        label: 'Ember',
        colors: {
          dark: {
            brandGradient: 'linear-gradient(115deg, #E6A18B 0%, #D98C83 52%, #CDA4A0 100%)',
            palette: { primary: '#E6A18B', secondary: '#D98C83', accent: '#CDA4A0', surface: '#2B2021', text: '#F0E3DE', highlight: '#4A3032', highlightText: '#F5E9E4', background: '#191314' },
            codePalette: { background: '#211719', foreground: '#F0E3DE' },
          },
          light: {
            brandGradient: 'linear-gradient(115deg, #A84E4B 0%, #A85F53 52%, #875B63 100%)',
            palette: { primary: '#A84E4B', secondary: '#A85F53', accent: '#875B63', surface: '#FFF9F5', text: '#392A2A', highlight: '#F1DEDA', highlightText: '#442A2B', background: '#FAF2ED' },
            codePalette: { background: '#FFF6F1', foreground: '#392A2A' },
          },
        },
      },
      saffron: {
        label: 'Saffron',
        colors: {
          dark: {
            brandGradient: 'linear-gradient(115deg, #E2C27A 0%, #D9A76D 52%, #B9BD8C 100%)',
            palette: { primary: '#E2C27A', secondary: '#D9A76D', accent: '#B9BD8C', surface: '#2B261B', text: '#EEE7D7', highlight: '#4A402B', highlightText: '#F2EBD7', background: '#19170F' },
            codePalette: { background: '#211D13', foreground: '#EEE7D7' },
          },
          light: {
            brandGradient: 'linear-gradient(115deg, #896629 0%, #96653A 52%, #667344 100%)',
            palette: { primary: '#896629', secondary: '#96653A', accent: '#667344', surface: '#FFFCF4', text: '#383022', highlight: '#EFE4C8', highlightText: '#40331D', background: '#F8F4E8' },
            codePalette: { background: '#FCF8ED', foreground: '#383022' },
          },
        },
      },
      blush: {
        label: 'Blush',
        colors: {
          dark: {
            brandGradient: 'linear-gradient(115deg, #DDA7C4 0%, #C79DBA 52%, #B9A4D0 100%)',
            palette: { primary: '#DDA7C4', secondary: '#C79DBA', accent: '#B9A4D0', surface: '#2A2029', text: '#EFE3EC', highlight: '#493447', highlightText: '#F5EAF2', background: '#19131A' },
            codePalette: { background: '#211821', foreground: '#EFE3EC' },
          },
          light: {
            brandGradient: 'linear-gradient(115deg, #99577C 0%, #986486 52%, #75628D 100%)',
            palette: { primary: '#99577C', secondary: '#986486', accent: '#75628D', surface: '#FFFAFC', text: '#3B2D38', highlight: '#F0DFE8', highlightText: '#43303B', background: '#F8F1F5' },
            codePalette: { background: '#FCF5F8', foreground: '#3B2D38' },
          },
        },
      },
    },
    glow: 'balanced',
    contentWidth: '55rem',
    sidebarWidth: '17rem',
  },
};

export default config;
