import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50:  '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
        },
        // Auriul Inginerii Creierului (#B08A3C) — pentru insigne și puncte.
        aur: {
          50:  '#fbf7ee',
          100: '#f4ead2',
          200: '#e7d2a4',
          300: '#d7b66f',
          400: '#c69e4d',
          500: '#b08a3c',
          600: '#956f2f',
          700: '#775628',
          800: '#5e4426',
          900: '#4d3822',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}

export default config
