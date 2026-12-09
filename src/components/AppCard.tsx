import type { KeyboardEvent } from 'react';
import { CATEGORY_LABEL, appHref, appLinkLabel, statusOf, type PreviewMode, type WebApp } from '../types';
import { displayUrl } from '../lib/preview';
import { Icon } from './Icon';
import { PreviewSurface, type LiveFallbackReason } from './PreviewSurface';

interface AppCardProps {
  app: WebApp;
  index: number;
  /** 내부 미리보기 모드 — 이용자에게는 버튼으로 노출하지 않는다. */
  mode: PreviewMode;
  onPreview: (appId: string) => void;
  onFallback: (appId: string, reason: LiveFallbackReason) => void;
}

export function AppCard({ app, index, mode, onPreview, onFallback }: AppCardProps) {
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
      data-app-status={statusOf(app)}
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
      </div>

      <div
        className="preview-hit"
        role="button"
        tabIndex={0}
        aria-label={`${app.title} 미리보기 크게 보기`}
        onClick={openPreview}
        onKeyDown={onPreviewKeyDown}
      >
        <PreviewSurface
          app={app}
          mode={mode}
          onFallback={(reason) => onFallback(app.id, reason)}
        />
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
        <span className="card-url" title={app.url ?? '업로드한 HTML 문서'}>
          <Icon name={app.url ? 'link' : 'monitor'} size={11} />
          <span>{app.url ? displayUrl(app.url) : '내장 HTML 문서'}</span>
        </span>
      </div>

      <div className="card-foot">
        <a className="open-link" href={appHref(app)} target="_blank" rel="noopener noreferrer">
          <span>{appLinkLabel(app)}</span>
          <Icon name="external" size={13} />
        </a>
      </div>
    </article>
  );
}
