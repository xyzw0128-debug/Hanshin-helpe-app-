/** 색 역할: index.css 의 'R G B' 변수를 읽어 bg-primary/10 같은 투명도 표기가 동작하게 */
const role = name => `rgb(var(--${name}) / <alpha-value>)`;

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
        // 색 역할 (docs/design-tokens.md 3.2). 값과 라이트/다크 전환은 src/index.css
        surface: { DEFAULT: role('surface'), container: role('surface-container'), 'container-high': role('surface-container-high') },
        outline: { DEFAULT: role('outline'), variant: role('outline-variant') },
        'on-surface': { DEFAULT: role('on-surface'), variant: role('on-surface-variant'), muted: role('on-surface-muted') },
        primary: { DEFAULT: role('primary'), container: role('primary-container') },
        'on-primary': { DEFAULT: role('on-primary'), container: role('on-primary-container') },
        urgent: { DEFAULT: role('urgent'), container: role('urgent-container') },
        soon: { DEFAULT: role('soon'), container: role('soon-container') },
        done: { DEFAULT: role('done'), container: role('done-container') },
        'on-urgent': role('on-urgent'),
        'on-soon': role('on-soon'),
        'on-done': role('on-done'),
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
        card: 'var(--radius-card)',
        control: 'var(--radius-control)',
        chip: 'var(--radius-chip)',
        sheet: 'var(--radius-sheet)',
      },
      // 글자 단계 (docs/design-tokens.md 3.3). 최소 11px, 본문 14px
      fontSize: {
        num: ['28px', { lineHeight: '34px', fontWeight: '800' }],
        'title-l': ['20px', { lineHeight: '28px', fontWeight: '700' }],
        'title-m': ['16px', { lineHeight: '22px', fontWeight: '700' }],
        'body-l': ['16px', { lineHeight: '24px' }],
        'body-m': ['14px', { lineHeight: '20px' }],
        'body-s': ['13px', { lineHeight: '18px' }],
        'label-m': ['12px', { lineHeight: '16px', fontWeight: '500' }],
        'label-s': ['11px', { lineHeight: '14px', fontWeight: '600' }],
      },
    },
  },
  plugins: [],
}
