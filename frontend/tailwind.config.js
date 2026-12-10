/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#10172a',
        canvas: '#f5f7fb',
        accent: '#5d5fef',
      },
      boxShadow: {
        card: '0 12px 32px rgba(16, 23, 42, 0.06)',
      },
    },
  },
  plugins: [],
};
