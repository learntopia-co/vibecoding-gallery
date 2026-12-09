import type { WebApp } from '../types';

/** 사용자가 그동안 만든 공개 웹앱 — 갤러리의 초기 목록. */
export const SEED_APPS: WebApp[] = [
  {
    id: 'seed-a4-scanner',
    title: 'A4 서류 스캔 & PDF',
    url: 'https://a4-scanner.vercel.app',
    category: 'business',
    description: '종이 서류 4점 자동 감지 · A4 PDF 저장/공유',
  },
  {
    id: 'seed-teamleader-ltpa',
    title: '팀리더 리더십 역량 검사',
    url: 'https://teamleader-ltpa.vercel.app',
    category: 'business',
    description: '리더십 역량 진단 웹앱',
  },
  {
    id: 'seed-teamleader-component',
    title: '팀리더 검사 컴포넌트',
    url: 'https://teamleader-component.vercel.app',
    category: 'business',
    description: '리더십 역량 검사 모듈',
  },
  {
    id: 'seed-christmas-card',
    title: '성탄절 카드 메이커',
    url: 'https://christmas-card-app-tau.vercel.app',
    category: 'life',
    description: '4가지 테마 · 사진 비율 맞춤 성탄절 카드 PNG 생성',
  },
];

export function seedApps(): WebApp[] {
  return SEED_APPS.map((app) => ({ ...app }));
}
