import { Icon } from './Icon';

interface HeaderProps {
  onAdd: () => void;
  onExport: () => void;
  onImport: () => void;
  onRestore: () => void;
}

export function Header({ onAdd, onExport, onImport, onRestore }: HeaderProps) {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <a className="brand" href="#top" aria-label="바이브코딩 갤러리 맨 위로">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
              <rect x="3.2" y="3.2" width="11.4" height="11.4" rx="3" fill="currentColor" opacity="0.95" />
              <rect x="9.6" y="9.6" width="11.2" height="11.2" rx="3" fill="currentColor" opacity="0.55" />
            </svg>
          </span>
          <span className="brand-text">
            <strong>바이브코딩 갤러리</strong>
            <span className="brand-sub">VIBE CODING ARCHIVE</span>
          </span>
        </a>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onExport}
            title="JSON으로 내보내기"
            aria-label="JSON으로 내보내기"
          >
            <Icon name="download" size={15} />
            <span className="btn-label">내보내기</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onImport}
            title="JSON 가져오기"
            aria-label="JSON 가져오기"
          >
            <Icon name="upload" size={15} />
            <span className="btn-label">가져오기</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-restore"
            onClick={onRestore}
            title="기본 목록으로 복원"
            aria-label="기본 목록으로 복원"
          >
            <Icon name="restore" size={15} />
            <span className="btn-label">기본값</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={onAdd} aria-label="웹앱 추가">
            <Icon name="plus" size={16} />
            <span className="btn-label">웹앱 추가</span>
          </button>
        </div>
      </div>
    </header>
  );
}
