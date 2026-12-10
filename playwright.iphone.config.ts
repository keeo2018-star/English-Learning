import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

export default defineConfig({
  ...base,
  testMatch: ['**/japanese.spec.ts', '**/ux-completion.spec.ts', '**/library-rhythm.spec.ts', '**/global-ux.spec.ts', '**/global-explore.spec.ts', '**/review-reveal.spec.ts', '**/random-review.spec.ts', '**/explore.spec.ts', '**/dictionary-swipe.spec.ts', '**/ai-connections.spec.ts', '**/quick-translation.spec.ts', '**/dictionary-compare.spec.ts', '**/add-reference-cards.spec.ts', '**/autocomplete-touch.spec.ts', '**/dictionary-casing-refinement.spec.ts', '**/ai-button-review-examples.spec.ts', '**/dictionary-review-refinement.spec.ts', '**/keyboard-page.spec.ts', '**/button-system.spec.ts', '**/compact-vocabulary.spec.ts', '**/editorial-spacing.spec.ts', '**/learning-quality-refinement.spec.ts', '**/round04.spec.ts', '**/round05.spec.ts', '**/collections-learning.spec.ts', '**/collections-foundation.spec.ts', '**/quiet-ui.spec.ts', '**/unified-add.spec.ts', '**/bilingual-product.spec.ts', '**/quick-add-semantic.spec.ts', '**/responsive-audit.spec.ts', '**/context-examples.spec.ts', '**/dictionary-flow.spec.ts', '**/random-pronunciation.spec.ts', '**/expression-audio-type.spec.ts', '**/chinese-ime.spec.ts', '**/add-review-refinement.spec.ts', '**/adaptive-add.spec.ts', '**/related-words.spec.ts', '**/visual-refinements.spec.ts', '**/voice-notes.spec.ts', '**/review-spacing.spec.ts', '**/layout-refinement.spec.ts', '**/discover.spec.ts', '**/home-design.spec.ts', '**/smart-add.spec.ts', '**/video-context.spec.ts', '**/review-controls-stability.spec.ts', '**/dictionary-edit.spec.ts', '**/library-performance.spec.ts', '**/learning-progress.spec.ts', '**/mobile-selection-inputs.spec.ts', '**/review-audio.spec.ts', '**/dictionary-highlight.spec.ts', '**/dictionary-controls.spec.ts', '**/pronunciation-consistency.spec.ts'],
  use: {
    ...base.use,
    ...devices['iPhone 13'],
    browserName: 'webkit',
    // UI fixtures mock Supabase; service-worker behavior is tested separately.
    serviceWorkers: 'block',
  },
});
