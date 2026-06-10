import type { Config } from 'tailwindcss';

// Tailwind scans these files for class names and only ships the ones it sees.
// If a class is built dynamically (e.g. `bg-${color}-500`), it WON'T be detected;
// either use a safelist or stick to fully-spelled-out class strings.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Brand tokens go here later. Keep minimal until needed.
    },
  },
  plugins: [],
} satisfies Config;
