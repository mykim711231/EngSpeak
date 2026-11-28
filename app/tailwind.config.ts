export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#0759a5',
          50: '#eff7ff',
          100: '#dbeeff',
          200: '#b8dcfa',
          700: '#064684',
        },
        paper: '#f8fafc',
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
        en: ['var(--font-en)'],
      },
    },
  },
  plugins: [],
};
