export type Category = 'business' | 'html' | 'life';

export type CategoryFilter = 'all' | Category;

export type PreviewMode = 'screenshot' | 'live';

/** public.apps.status — 갤러리에 보이는지, 보관함에 있는지 */
export type AppStatus = 'active' | 'archived';

export interface WebApp {
  id: string;
  title: string;
  /** 외부 사이트 주소. HTML 파일만 등록한 앱은 null 이고 `/view/{id}` 로 연다. */
  url: string | null;
  category: Category;
  description: string;
  /** 만든 도구·버전 (예: Gemini Canvas, AI Studio, Apps Script, Claude) */
  engine?: string;
  /** 업로드한 단일 HTML 문서 원문. 있으면 미리보기를 이 문서로 그리고 `/view/{id}` 에서 연다. */
  htmlContent?: string | null;
  /**
   * 1MB를 넘는 대용량 HTML은 Supabase Storage(`html-docs` 버킷)에 올리고
   * 그 공개 주소만 여기에 둔다. 있으면 미리보기·뷰어가 이 주소에서 문서를 받아 그린다.
   */
  htmlStorageUrl?: string | null;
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
  html: 'HTML',
  life: '라이프',
};

export const CATEGORY_HINT: Record<Category, string> = {
  business: '업무 · 서비스 · 도구',
  html: '단일 HTML · 문서 · 인터랙티브',
  life: '일상 · 취미 · 기록',
};

/** 카테고리를 나열하는 기본 순서 — 비즈니스 → HTML → 라이프. */
export const CATEGORY_ORDER: Category[] = ['business', 'html', 'life'];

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
  return value === 'business' || value === 'html' || value === 'life';
}

export function isStatus(value: unknown): value is AppStatus {
  return value === 'active' || value === 'archived';
}

export function statusOf(app: WebApp): AppStatus {
  return app.status ?? 'active';
}

/** 업로드한 HTML 문서가 있으면 미리보기를 그 문서로 그린다. */
export function hasHtmlDoc(app: WebApp): boolean {
  return Boolean((app.htmlContent && app.htmlContent.trim()) || (app.htmlStorageUrl && app.htmlStorageUrl.trim()));
}

/** Storage에만 있는 대용량 문서인지 — 화면에는 원문 대신 주소로 표시한다. */
export function isStorageHtmlDoc(app: WebApp): boolean {
  return !app.htmlContent?.trim() && Boolean(app.htmlStorageUrl && app.htmlStorageUrl.trim());
}

/** 카드·모달의 연결링크 주소 — 외부 주소가 없으면 전용 뷰어(`/view/{id}`)로 연다. */
export function appHref(app: WebApp): string {
  return app.url ?? `/view/${app.id}`;
}

/** 연결링크 버튼 문구. */
export function appLinkLabel(app: WebApp): string {
  if (app.url) return '사이트 열기';
  return 'HTML 열기';
}
