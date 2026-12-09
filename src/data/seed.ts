import type { WebApp } from '../types';

/**
 * 사용자가 그동안 만든 공개 웹앱 — 갤러리의 초기 목록.
 * Notion 「자체 개발 '교육용 웹앱' 개발」(2026-12-09)에 정리된 링크를 분류해 반영했다.
 * 같은 앱의 다른 버전(Gemini Canvas / AI Studio 배포본)은 대표 주소 하나만 담았다.
 */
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
    description: '관리자·육성자 리더십 역량 진단 웹앱',
  },
  {
    id: 'seed-teamleader-component',
    title: '팀리더 검사 컴포넌트',
    url: 'https://teamleader-component.vercel.app',
    category: 'business',
    description: '리더십 역량 검사 모듈',
  },
  {
    id: 'seed-movieleadership',
    title: '영화로 보는 리더십 성격 유형 검사',
    url: 'https://learntopia-co.github.io/movieleadership/',
    category: 'business',
    description: 'MBTI & Movie 성격 유형 검사 · 리더십 코칭',
  },
  {
    id: 'seed-careeranchor',
    title: '경력의 닻 직업가치관 검사',
    url: 'https://learntopia-co.github.io/careeranchor/',
    category: 'business',
    description: '직장인 경력개발 · 경력의 닻 진단',
  },
  {
    id: 'seed-followership',
    title: '팔로워십 역량 자가 검사',
    url: 'https://learntopia-co.github.io/followership/',
    category: 'business',
    description: '직장인 팔로워십 역량 자가 진단',
  },
  {
    id: 'seed-qna-demo',
    title: '실시간 Q&A 데모',
    url: 'https://service-4-190039339770.us-west1.run.app/',
    category: 'business',
    description: '강의용 실시간 질문 게시판 데모',
  },
  {
    id: 'seed-vibe-security',
    title: '바이브 보안 점검',
    url: 'https://vibe-security-check.vercel.app/',
    category: 'business',
    description: '내 앱 URL 넣고 취약점 확인하기',
  },
  {
    id: 'seed-christmas-card',
    title: '성탄절 카드 메이커',
    url: 'https://christmas-card-app-tau.vercel.app',
    category: 'life',
    description: '4가지 테마 · 사진 비율 맞춤 성탄절 카드 PNG 생성',
  },
  {
    id: 'seed-morning-brief',
    title: '아침 뉴스 브리핑',
    url: 'https://service-727818467324.us-west1.run.app/',
    category: 'life',
    description: 'AI 뉴스 클리퍼 · 모닝 브리프',
  },
];

export function seedApps(): WebApp[] {
  return SEED_APPS.map((app) => ({ ...app }));
}
