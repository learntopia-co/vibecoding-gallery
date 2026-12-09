import { useEffect } from 'react';
import { GalleryPage } from './pages/GalleryPage';
import { AdminPage } from './pages/AdminPage';

/**
 * 라우터 없이 경로만 보고 화면을 고른다.
 * /admin → 관리자, 그 밖의 경로 → 공개 갤러리. (Vercel rewrite: vercel.json)
 */
function currentPath(): string {
  const path = window.location.pathname.replace(/\/+$/, '');
  return path || '/';
}

export default function App() {
  const path = currentPath();
  const isAdmin = path === '/admin';

  useEffect(() => {
    document.title = isAdmin
      ? '관리자 페이지 — 런토피아 웹앱 갤러리'
      : '런토피아 웹앱 갤러리 — 사업과 생활에 도움이 되는 앱 모음';
  }, [isAdmin]);

  return isAdmin ? <AdminPage /> : <GalleryPage />;
}
