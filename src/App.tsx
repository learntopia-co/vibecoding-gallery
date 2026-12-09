import { useEffect } from 'react';
import { GalleryPage } from './pages/GalleryPage';
import { AdminPage } from './pages/AdminPage';
import { HtmlViewPage } from './pages/HtmlViewPage';

/**
 * 라우터 없이 경로만 보고 화면을 고른다.
 * /admin → 관리자, /view/{id} → 업로드한 HTML 전용 뷰어, 그 밖의 경로 → 공개 갤러리.
 * (Vercel rewrite: vercel.json)
 */
function currentPath(): string {
  const path = window.location.pathname.replace(/\/+$/, '');
  return path || '/';
}

export default function App() {
  const path = currentPath();
  const isAdmin = path === '/admin';
  const viewMatch = /^\/view\/([^/]+)$/.exec(path);
  const viewId = viewMatch ? decodeURIComponent(viewMatch[1]) : null;

  useEffect(() => {
    if (!isAdmin && !viewId) {
      document.title = '런토피아 웹앱 갤러리 — 사업과 생활에 도움이 되는 앱 모음';
    }
  }, [isAdmin, viewId]);

  if (viewId) return <HtmlViewPage id={viewId} />;
  return isAdmin ? <AdminPage /> : <GalleryPage />;
}
