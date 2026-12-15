import designSystemPreset from '@zetsite/design-system/tailwind-preset';

/** @type {import('tailwindcss').Config} */
export default {
  presets: [designSystemPreset],
  content: ['./index.html', './content.ts', './src/**/*.ts'],
};
