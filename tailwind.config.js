/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // 회색은 CSS 변수(R G B)로: 기본값은 src/index.css, 디자인 실험 화면(utils/designLab.ts)에서 바꿔 볼 수 있음
        zinc: Object.fromEntries(
          ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950']
            .map(s => [s, `rgb(var(--zinc-${s}) / <alpha-value>)`]),
        ),
        hs: {
          50: '#F6EEFB',
          100: '#EBD9F6',
          200: '#D9B8EE',
          300: '#B67CF0',
          400: '#A35CE0',
          500: '#7A1FB8',
          600: '#6A0FA3',
          700: '#5C088C',
          800: '#490772',
          900: '#36055A',
          950: '#230338',
        },
      },
      // 카드(rounded-2xl)와 버튼·입력창(rounded-xl) 모서리도 CSS 변수로
      borderRadius: {
        xl: 'var(--radius-control)',
        '2xl': 'var(--radius-card)',
      },
    },
  },
  plugins: [],
}
