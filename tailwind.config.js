/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        sudene: {
          green: '#2E6B4E',
          greenDark: '#1F4E37',
          greenLight: '#E9F3EE',
          olive: '#9A8C38',
          oliveDark: '#7C7029',
          oliveLight: '#F6F4E8',
        },
      },
    },
  },
  plugins: [],
};
