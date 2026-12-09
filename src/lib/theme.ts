/**
 * 화면 모드(Light / Dark) — 선택을 localStorage 에 남기고 <html data-theme> 로 적용한다.
 * 첫 페인트 전 깜빡임은 index.html 의 인라인 스크립트가 막는다(같은 키를 읽는다).
 */

export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'ltpa-theme';

export function readTheme(): ThemeMode {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(mode: ThemeMode): void {
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.style.colorScheme = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', mode === 'dark' ? '#0f1115' : '#f4f1e9');
}

export function saveTheme(mode: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    /* 저장이 막힌 브라우저(사생활 모드 등)에서도 이번 화면에는 적용한다. */
  }
  applyTheme(mode);
}
