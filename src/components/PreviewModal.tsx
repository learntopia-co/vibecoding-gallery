import { CATEGORY_LABEL, type PreviewMode, type WebApp } from '../types';
import { displayUrl } from '../lib/preview';
import { Modal } from './Modal';
import { Icon } from './Icon';
import { PreviewSurface, type LiveFallbackReason } from './PreviewSurface';

interface PreviewModalProps {
  app: WebApp;
  /** 내부 미리보기 모드. 공개 화면에서는 이용자에게 모드 이름을 보여 주지 않는다. */
  mode: PreviewMode;
  onFallback: (appId: string, reason: LiveFallbackReason) => void;
  onClose: () => void;
  /**
   * 관리자 확인용 모드. 켜면 미리보기 모드를 바꿔 볼 수 있는 컨트롤과
   * 현재 모드(라이브 / 스크린샷) 배지가 함께 보인다.
   */
  admin?: boolean;
  onModeChange?: (appId: string, mode: PreviewMode) => void;
}

export function PreviewModal({
  app,
  mode,
  onFallback,
  onClose,
  admin = false,
  onModeChange,
}: PreviewModalProps) {
  const modeLabel = mode === 'live' ? '라이브' : '스크린샷';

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
            {admin && <span className="badge is-admin">관리자 확인</span>}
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
        showStatus={admin}
        interactive
        onFallback={(reason) => onFallback(app.id, reason)}
      />

      <div className={`preview-foot${admin ? '' : ' is-plain'}`}>
        {admin && (
          <p className="preview-admin-note">
            <span className={`preview-mode-badge ${mode}`} data-preview-mode-label={mode}>
              {mode === 'live' ? <Icon name="monitor" size={11} /> : <Icon name="image" size={11} />}
              {modeLabel}
            </span>
            <span className="preview-note">
              {mode === 'live'
                ? '4초 안에 열리지 않으면 자동으로 스크린샷으로 바뀝니다.'
                : '스크린샷으로 표시 중입니다. 라이브로 바꿔 확인해 볼 수 있습니다.'}
            </span>
          </p>
        )}
        <div className="preview-actions">
          {admin && onModeChange && (
            <div className="mode-switch lg" role="group" aria-label="미리보기 모드">
              <button
                type="button"
                aria-pressed={mode === 'screenshot'}
                onClick={() => onModeChange(app.id, 'screenshot')}
              >
                <Icon name="image" size={12} />
                스크린샷
              </button>
              <button type="button" aria-pressed={mode === 'live'} onClick={() => onModeChange(app.id, 'live')}>
                <Icon name="monitor" size={12} />
                라이브
              </button>
            </div>
          )}
          <a className="btn btn-primary" href={app.url} target="_blank" rel="noopener noreferrer">
            사이트 열기
            <Icon name="external" size={14} />
          </a>
        </div>
      </div>
    </Modal>
  );
}
