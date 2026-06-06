/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Menlo', 'monospace'],
      },
      colors: {
        aegis: {
          bg: '#0d1117',
          surface: '#161b22',
          card: '#1c2128',
          border: '#30363d',
          text: '#e6edf3',
          textMuted: '#7d8590',
          accent: '#2188ff',
          accentDim: '#1a6fd4',
          muted: '#484f58',
        },
        risk: {
          low: '#22c55e',
          moderate: '#f59e0b',
          high: '#f97316',
          critical: '#ef4444',
        },
      },
    },
  },
  plugins: [],
};
