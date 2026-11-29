/**
 * 테마 색: 앱의 회색 계열을 몇 가지 중에서 고른다 (설정 → 화면 → 테마 색).
 * tailwind.config.js 의 zinc 단계가 CSS 변수(--zinc-*)를 읽으므로 변수만 바꾸면 앱 전체에 반영된다.
 * 학교 보라색(hs)과 의미 색(빨강·주황·초록)은 테마와 상관없이 고정.
 * 로그아웃해도 남도록 계정 설정(config)이 아니라 이 기기 localStorage 에 저장한다.
 */

export const SHADES = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'] as const;
export type Shade = (typeof SHADES)[number];
export type GrayScale = Record<Shade, string>;

export interface ThemeColor {
  id: string;
  name: string;
  colors: GrayScale;
}

const scale = (hex: string[]): GrayScale =>
  Object.fromEntries(SHADES.map((s, i) => [s, hex[i]])) as GrayScale;

export const THEME_COLORS: ThemeColor[] = [
  {
    id: 'soft-violet',
    name: '기본',
    colors: scale(['#F7F7F9', '#EFEFF3', '#E2E1E8', '#C9C7D1', '#9A97A6', '#6E6A7B', '#55515F', '#403C49', '#28252E', '#18161C', '#0F0E12']),
  },
  {
    id: 'violet',
    name: '보라',
    // 500은 흐린 글자(on-surface-muted)가 배경 위 4.5:1 을 넘도록 이전 #7A6C8C 에서 조금 진하게
    colors: scale(['#F8F5FB', '#F0EAF6', '#E2D9EC', '#CBBFD9', '#9C8EAF', '#786A8A', '#5E516F', '#463B55', '#2A2036', '#181220', '#0E0A12']),
  },
  {
    id: 'neutral',
    name: '무채색',
    colors: scale(['#FAFAFA', '#F5F5F5', '#E5E5E5', '#D4D4D4', '#A3A3A3', '#737373', '#525252', '#404040', '#262626', '#171717', '#0A0A0A']),
  },
  {
    id: 'slate',
    name: '푸른 회색',
    colors: scale(['#F8FAFC', '#F1F5F9', '#E2E8F0', '#CBD5E1', '#94A3B8', '#64748B', '#475569', '#334155', '#1E293B', '#0F172A', '#020617']),
  },
  {
    id: 'stone',
    name: '따뜻한 회색',
    colors: scale(['#FAFAF9', '#F5F5F4', '#E7E5E4', '#D6D3D1', '#A8A29E', '#78716C', '#57534E', '#44403C', '#292524', '#1C1917', '#0C0A09']),
  },
];

/** index.css 의 :root 기본값과 같아야 함 (첫 화면 깜빡임 방지) */
export const DEFAULT_THEME_COLOR = 'soft-violet';

const STORAGE_KEY = 'themeColor';

export function getThemeColor(id: string): ThemeColor {
  return THEME_COLORS.find(t => t.id === id) ?? THEME_COLORS.find(t => t.id === DEFAULT_THEME_COLOR)!;
}

export function loadThemeColor(): string {
  try {
    const id = localStorage.getItem(STORAGE_KEY);
    return id && THEME_COLORS.some(t => t.id === id) ? id : DEFAULT_THEME_COLOR;
  } catch {
    return DEFAULT_THEME_COLOR;
  }
}

export function saveThemeColor(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // 저장이 막혀도 이번 실행에서는 적용된 채로 둔다
  }
}

export function isHexScale(v: unknown): v is GrayScale {
  return !!v && typeof v === 'object' && SHADES.every(s => /^#[0-9A-Fa-f]{6}$/.test((v as Record<string, unknown>)[s] as string));
}

/** '#RRGGBB' → 'R G B' (Tailwind 투명도 표기 bg-zinc-800/60 이 동작하도록) */
function hexToChannels(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

export function applyGray(gray: GrayScale): void {
  const root = document.documentElement.style;
  for (const s of SHADES) root.setProperty(`--zinc-${s}`, hexToChannels(gray[s]));
}

export function applyThemeColor(id: string): void {
  applyGray(getThemeColor(id).colors);
}
