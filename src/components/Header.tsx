import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { applyTheme, readTheme, saveTheme, type ThemeMode } from '../lib/theme';

/** 공개 갤러리 상단 바 — 런토피아 링크·화면 모드·관리자 입구. */
export function Header() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const current = document.documentElement.dataset.theme;
    return current === 'dark' || current === 'light' ? current : readTheme();
  });

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const nextTheme: ThemeMode = theme === 'dark' ? 'light' : 'dark';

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
          <a
            className="btn btn-ghost btn-ltpa"
            href="https://learntopia.co.kr"
            target="_blank"
            rel="noopener noreferrer"
            title="런토피아 홈페이지 (새 창)"
          >
            <Icon name="external" size={14} />
            <span className="btn-label">런토피아</span>
          </a>
          <button
            type="button"
            className="btn btn-ghost theme-toggle"
            onClick={() => {
              saveTheme(nextTheme);
              setTheme(nextTheme);
            }}
            aria-pressed={theme === 'dark'}
            aria-label={nextTheme === 'dark' ? '다크 모드로 전환' : '라이트 모드로 전환'}
            title={nextTheme === 'dark' ? '다크 모드로 보기' : '라이트 모드로 보기'}
            data-theme-mode={theme}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={14} />
            <span className="btn-label">화면모드</span>
          </button>
        </div>
      </div>
    </header>
  );
}
