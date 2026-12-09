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

export function isCategory(value: unknown): value is Category {
  return value === 'business' || value === 'life';
}

export function isStatus(value: unknown): value is AppStatus {
  return value === 'active' || value === 'archived';
}

export function statusOf(app: WebApp): AppStatus {
  return app.status ?? 'active';
}
