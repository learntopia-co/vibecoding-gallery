import { Icon } from './Icon';

/** 공개 갤러리 상단 바 — 추가·수정·삭제는 /admin 으로 옮겼다. */
export function Header() {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <a className="brand" href="/" aria-label="런토피아 웹앱 갤러리 맨 위로">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
              <rect x="3.2" y="3.2" width="11.4" height="11.4" rx="3" fill="currentColor" opacity="0.95" />
              <rect x="9.6" y="9.6" width="11.2" height="11.2" rx="3" fill="currentColor" opacity="0.55" />
            </svg>
          </span>
          <span className="brand-text">
            <strong>런토피아 웹앱 갤러리</strong>
            <span className="brand-sub">LTPA APPS GALLERY</span>
          </span>
        </a>

        <div className="header-actions">
          <a className="btn btn-ghost btn-admin-link" href="/admin" title="관리자 페이지 (Google 로그인)">
            <Icon name="lock" size={14} />
            <span className="btn-label">관리자</span>
          </a>
        </div>
      </div>
    </header>
  );
}
