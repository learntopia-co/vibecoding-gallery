/**
 * 주소 · 도메인 · 파비콘 · 스크린샷 URL을 만드는 순수 함수 모음.
 */

export const SCREENSHOT_WIDTH = 800;
export const SCREENSHOT_HEIGHT = 600;

/** thum.io 로 4:3(800×600) 스크린샷을 요청한다. */
export function screenshotUrl(url: string): string {
  return `https://image.thum.io/get/width/${SCREENSHOT_WIDTH}/crop/${SCREENSHOT_HEIGHT}/noanimate/${url}`;
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return url.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  }
}

/** 카드에 보여 줄 짧은 주소 (도메인 + 경로). */
export function displayUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/$/, '');
    return `${hostOf(url)}${path}${parsed.search}`;
  } catch {
    return url;
  }
}

/** 주소에서 사람이 읽을 만한 제목 후보를 만든다. (예: a4-scanner.vercel.app → A4 Scanner) */
export function suggestTitle(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const host = new URL(candidate).hostname.replace(/^www\./i, '');
    const label = host.split('.')[0] ?? '';
    if (!label) return '';
    return label
      .split(/[-_.]+/)
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  } catch {
    return '';
  }
}
