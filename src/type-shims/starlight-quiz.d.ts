declare module 'starlight-quiz' {
  import type { StarlightPlugin } from '@astrojs/starlight/types';

  export interface StarlightQuizOptions {
    injectStyles?: boolean;
    progressTracker?: boolean;
    progressPosition?: 'top' | 'bottom';
    manifest?: boolean | string;
    validate?: boolean;
    quizDefaults?: Partial<{
      autoSubmit: boolean;
      disableAfterSubmit: boolean;
      showCorrect: boolean;
      shuffle: boolean;
      confetti: boolean;
      autoNumber: boolean;
    }>;
  }

  export default function starlightQuiz(options?: StarlightQuizOptions): StarlightPlugin;
}
