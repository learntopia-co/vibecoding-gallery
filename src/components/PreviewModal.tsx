import { CATEGORY_LABEL, type PreviewMode, type WebApp } from '../types';
import { displayUrl } from '../lib/preview';
import { Modal } from './Modal';
import { Icon } from './Icon';
import { PreviewSurface, type LiveFallbackReason } from './PreviewSurface';

interface PreviewModalProps {
  app: WebApp;
  mode: PreviewMode;
  notice?: string;
  onModeChange: (appId: string, mode: PreviewMode) => void;
  onFallback: (appId: string, reason: LiveFallbackReason) => void;
  onClose: () => void;
}

export function PreviewModal({ app, mode, notice, onModeChange, onFallback, onClose }: PreviewModalProps) {
  return (
    <Modal onClose={onClose} className="preview-panel" labelledBy="preview-title">
      <div className="preview-head">
        <div className="preview-heading">
          <div className="preview-meta">
            <span className={`badge ${app.category}`}>
              <span className="dot" />
              {CATEGORY_LABEL[app.category]}
            </span>
            {app.engine && (
              <span className="badge engine" title={`${app.engine}로 제작한 버전`}>
                {app.engine}
              </span>
            )}
            <span className="preview-domain" title={app.url}>
              {displayUrl(app.url)}
            </span>
          </div>
          <h2 id="preview-title">{app.title}</h2>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="미리보기 닫기">
          <Icon name="close" size={18} />
        </button>
      </div>

      <PreviewSurface
        app={app}
        mode={mode}
        notice={notice}
        interactive
        onFallback={(reason) => onFallback(app.id, reason)}
      />

      <div className="preview-foot">
        <p className="preview-note">
          <Icon name="monitor" size={12} />
          라이브 미리보기가 열리지 않으면 스크린샷으로 바꿔 보여 드립니다.
        </p>
        <div className="preview-actions">
          <div className="mode-switch lg" role="group" aria-label="미리보기 모드">
            <button type="button" aria-pressed={mode === 'screenshot'} onClick={() => onModeChange(app.id, 'screenshot')}>
              <Icon name="image" size={12} />
              스크린샷
            </button>
            <button type="button" aria-pressed={mode === 'live'} onClick={() => onModeChange(app.id, 'live')}>
              <Icon name="monitor" size={12} />
              라이브
            </button>
          </div>
          <a className="btn btn-primary" href={app.url} target="_blank" rel="noopener noreferrer">
            사이트 열기
            <Icon name="external" size={14} />
          </a>
        </div>
      </div>
    </Modal>
  );
}
