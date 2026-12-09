export type Category = 'business' | 'life';

export type CategoryFilter = 'all' | Category;

export type PreviewMode = 'screenshot' | 'live';

/** public.apps.status — 갤러리에 보이는지, 보관함에 있는지 */
export type AppStatus = 'active' | 'archived';

export interface WebApp {
  id: string;
  title: string;
  url: string;
  category: Category;
  description: string;
  /** 만든 도구·버전 (예: Gemini Canvas, AI Studio, Apps Script, Claude) */
  engine?: string;
  /** DB에서 읽은 값. 시드(폴백) 항목처럼 값이 없으면 'active'로 본다. */
  status?: AppStatus;
  /**
   * 공개 화면이 이 앱을 어떻게 보여 줄지 — 'live'(라이브 먼저, 실패하면 스크린샷) 또는
   * 'screenshot'(처음부터 스크린샷). 값이 없으면 'live'로 본다.
   */
  previewMode?: PreviewMode;
  sortOrder?: number | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export const CATEGORY_LABEL: Record<Category, string> = {
  business: '비즈니스',
  life: '라이프',
};

export const CATEGORY_HINT: Record<Category, string> = {
  business: '업무 · 서비스 · 도구',
  life: '일상 · 취미 · 기록',
};

export const STATUS_LABEL: Record<AppStatus, string> = {
  active: '활성',
  archived: '보관',
};

export const PREVIEW_MODE_LABEL: Record<PreviewMode, string> = {
  live: '라이브',
  screenshot: '스크린샷',
};

export function isPreviewMode(value: unknown): value is PreviewMode {
  return value === 'live' || value === 'screenshot';
}

export function previewModeOf(app: WebApp): PreviewMode {
  return app.previewMode ?? 'live';
}

export function isCategory(value: unknown): value is Category {
  return value === 'business' || value === 'life';
}

export function isStatus(value: unknown): value is AppStatus {
  return value === 'active' || value === 'archived';
}

export function statusOf(app: WebApp): AppStatus {
  return app.status ?? 'active';
}
