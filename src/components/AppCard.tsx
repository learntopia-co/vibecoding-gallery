import type { KeyboardEvent } from 'react';
import { CATEGORY_LABEL, type PreviewMode, type WebApp } from '../types';
import { displayUrl } from '../lib/preview';
import { Icon } from './Icon';
import { PreviewSurface } from './PreviewSurface';

interface AppCardProps {
  app: WebApp;
  index: number;
  mode: PreviewMode;
  onModeChange: (appId: string, mode: PreviewMode) => void;
  onPreview: (appId: string) => void;
  onEdit: (app: WebApp) => void;
  onDelete: (app: WebApp) => void;
}

export function AppCard({ app, index, mode, onModeChange, onPreview, onEdit, onDelete }: AppCardProps) {
  const openPreview = () => onPreview(app.id);
  const onPreviewKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openPreview();
    }
  };

  return (
    <article
      className="app-card"
      data-app-id={app.id}
      data-category={app.category}
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
    >
      <div className="card-top">
        <span className="card-index">{String(index + 1).padStart(2, '0')}</span>
        <span className={`badge ${app.category}`}>
          <span className="dot" />
          {CATEGORY_LABEL[app.category]}
        </span>
        {app.engine && (
          <span className="badge engine" title={`${app.engine}로 제작한 버전`}>
            {app.engine}
          </span>
        )}
        <div className="mode-switch" role="group" aria-label={`${app.title} 미리보기 모드`}>
          <button
            type="button"
            aria-pressed={mode === 'screenshot'}
            title="스크린샷 미리보기 (thum.io 캡처)"
            onClick={() => onModeChange(app.id, 'screenshot')}
          >
            <Icon name="image" size={11} />
            스크린샷
          </button>
          <button
            type="button"
            aria-pressed={mode === 'live'}
            title="라이브 임베드 (사이트를 직접 불러옵니다)"
            onClick={() => onModeChange(app.id, 'live')}
          >
            <Icon name="monitor" size={11} />
            라이브
          </button>
        </div>
      </div>

      <div
        className="preview-hit"
        role="button"
        tabIndex={0}
        aria-label={`${app.title} 미리보기 크게 보기`}
        onClick={openPreview}
        onKeyDown={onPreviewKeyDown}
      >
        <PreviewSurface app={app} mode={mode} />
        <span className="expand-hint">
          <Icon name="expand" size={11} />
          크게 보기
        </span>
      </div>

      <div className="card-body">
        <h3 className="card-title">{app.title}</h3>
        <p className={`card-desc${app.description ? '' : ' is-empty'}`}>
          {app.description || '설명이 아직 없어요.'}
        </p>
        <span className="card-url" title={app.url}>
          <Icon name="link" size={11} />
          <span>{displayUrl(app.url)}</span>
        </span>
      </div>

      <div className="card-foot">
        <a className="open-link" href={app.url} target="_blank" rel="noopener noreferrer">
          <span>사이트 열기</span>
          <Icon name="external" size={13} />
        </a>
        <div className="card-actions">
          <button type="button" className="icon-btn" title="수정" aria-label={`${app.title} 수정`} onClick={() => onEdit(app)}>
            <Icon name="edit" size={15} />
          </button>
          <button
            type="button"
            className="icon-btn danger"
            title="삭제"
            aria-label={`${app.title} 삭제`}
            onClick={() => onDelete(app)}
          >
            <Icon name="trash" size={15} />
          </button>
        </div>
      </div>
    </article>
  );
}
