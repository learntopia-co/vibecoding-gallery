import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PreviewMode, WebApp } from '../types';
import { displayUrl, screenshotUrl } from '../lib/preview';
import { Icon } from './Icon';

/**
 * 스크린샷을 캔버스에 축소해 그려 보고, 거의 단색(빈 화면)이면 폴백 UI로 바꾼다.
 * (예: 카메라 권한이 필요한 앱은 헤드리스 캡처에서 새하얀 이미지가 온다.)
 */
function isNearlyBlank(image: HTMLImageElement): boolean {
  if (!image.naturalWidth || !image.naturalHeight) return true;
  try {
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return false;
    context.drawImage(image, 0, 0, size, size);
    const { data } = context.getImageData(0, 0, size, size);
    let min = 255;
    let max = 0;
    let sum = 0;
    let sumSquares = 0;
    let count = 0;
    for (let index = 0; index < data.length; index += 4) {
      const luminance = data[index] * 0.299 + data[index + 1] * 0.587 + data[index + 2] * 0.114;
      if (luminance < min) min = luminance;
      if (luminance > max) max = luminance;
      sum += luminance;
      sumSquares += luminance * luminance;
      count += 1;
    }
    const mean = sum / count;
    const deviation = Math.sqrt(Math.max(0, sumSquares / count - mean * mean));
    return max - min < 8 && deviation < 2;
  } catch {
    // 다른 출처 이미지로 캔버스가 오염되면 판단할 수 없으니 그대로 보여 준다.
    return false;
  }
}

function Fallback({ app, reason }: { app: WebApp; reason: 'failed' | 'blank' }) {
  return (
    <div className="preview-fallback">
      <span className="pf-mono">{app.title.trim().charAt(0) || 'W'}</span>
      <span className="pf-domain">{displayUrl(app.url)}</span>
      <span className="pf-msg">
        {reason === 'blank' ? '이 앱은 자동 캡처가 비어 있어요' : '미리보기를 불러오지 못했어요'}
      </span>
      <span className="pf-hint">
        <Icon name="monitor" size={11} /> 라이브로 확인하거나 사이트를 열어 보세요
      </span>
    </div>
  );
}

function ScreenshotPreview({ app }: { app: WebApp }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed' | 'blank'>('loading');

  useEffect(() => {
    setStatus('loading');
  }, [app.url]);

  const settle = (image: HTMLImageElement) => {
    if (!image.complete) return;
    if (!image.naturalWidth) {
      setStatus('failed');
      return;
    }
    setStatus(isNearlyBlank(image) ? 'blank' : 'ready');
  };

  // 캐시에 있던 이미지는 load 이벤트가 이미 지나가 버릴 수 있어 마운트 시점에 한 번 확인한다.
  const attachRef = useCallback((node: HTMLImageElement | null) => {
    if (node) settle(node);
  }, []);

  return (
    <>
      <img
        key={app.url}
        ref={attachRef}
        className={`shot${status === 'ready' ? ' is-loaded' : ''}`}
        src={screenshotUrl(app.url)}
        alt={`${app.title} 스크린샷`}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        crossOrigin="anonymous"
        draggable={false}
        onLoad={(event) => settle(event.currentTarget)}
        onError={() => setStatus('failed')}
      />
      {status === 'loading' && <span className="shimmer" aria-hidden="true" />}
      {(status === 'failed' || status === 'blank') && <Fallback app={app} reason={status} />}
    </>
  );
}

function LivePreview({ app, interactive }: { app: WebApp; interactive: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);

  useLayoutEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const update = () => {
      const width = element.clientWidth;
      if (width > 0) setScale(width / 1280);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setLoaded(false);
    setSlow(false);
    const timer = window.setTimeout(() => setSlow(true), 9000);
    return () => window.clearTimeout(timer);
  }, [app.url]);

  return (
    <div className="live-wrap" ref={wrapRef}>
      {!loaded && <span className="shimmer" aria-hidden="true" />}
      <iframe
        key={app.url}
        src={app.url}
        title={`${app.title} 라이브 미리보기`}
        loading="lazy"
        referrerPolicy="no-referrer"
        tabIndex={interactive ? 0 : -1}
        onLoad={() => setLoaded(true)}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
        style={{ width: 1280, height: 960, transform: `scale(${scale})` }}
      />
      <span className="live-chip">LIVE</span>
      {slow && !loaded && <span className="live-slow">사이트 응답을 기다리는 중…</span>}
      {!interactive && <span className="live-shield" aria-hidden="true" />}
    </div>
  );
}

interface PreviewSurfaceProps {
  app: WebApp;
  mode: PreviewMode;
  interactive?: boolean;
}

/** 카드와 확대 모달이 함께 쓰는 4:3 미리보기 화면. */
export function PreviewSurface({ app, mode, interactive = false }: PreviewSurfaceProps) {
  return (
    <div
      className={`preview-frame aspect-[4/3] ${mode === 'live' ? 'is-live' : ''}`}
      data-preview-mode={mode}
      data-preview-ratio="4:3"
      data-category={app.category}
    >
      {mode === 'screenshot' ? (
        <ScreenshotPreview app={app} />
      ) : (
        <LivePreview app={app} interactive={interactive} />
      )}
    </div>
  );
}
