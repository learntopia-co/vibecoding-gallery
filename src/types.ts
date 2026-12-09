export type Category = 'business' | 'life';

export type CategoryFilter = 'all' | Category;

export type PreviewMode = 'screenshot' | 'live';

export interface WebApp {
  id: string;
  title: string;
  url: string;
  category: Category;
  description: string;
}

export const CATEGORY_LABEL: Record<Category, string> = {
  business: '비즈니스',
  life: '라이프',
};

export const CATEGORY_HINT: Record<Category, string> = {
  business: '업무 · 서비스 · 도구',
  life: '일상 · 취미 · 기록',
};
