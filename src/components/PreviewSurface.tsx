import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { hasHtmlDoc, type PreviewMode, type WebApp } from '../types';
import { displayUrl, screenshotUrl } from '../lib/preview';
import { useHtmlDoc } from '../lib/htmlDoc';
import { Icon } from './Icon';

/** 라이브 iframe이 이 시간 안에 load되지 않으면 스크린샷으로 자동 전환한다. */
export const LIVE_TIMEOUT_MS = 4000;
const LIVE_SLOW_MS = 1800;

export type LiveFallbackReason = 'timeout' | 'blank';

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
      <span className="pf-domain">{app.url ? displayUrl(app.url) : 'HTML 파일'}</span>
      <span className="pf-msg">
        {reason === 'blank' ? '이 앱은 미리보기가 비어 있어요' : '미리보기를 불러오지 못했어요'}
      </span>
      <span className="pf-hint">
        <Icon name="monitor" size={11} /> 사이트를 열어 확인해 보세요
      </span>
    </div>
  );
}

function ScreenshotPreview({ app }: { app: WebApp }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed' | 'blank'>('loading');
  const shotUrl = app.url ? screenshotUrl(app.url) : '';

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
        key={shotUrl}
        ref={attachRef}
        className={`shot${status === 'ready' ? ' is-loaded' : ''}`}
        src={shotUrl}
        alt={`${app.title} 미리보기 이미지`}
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

function LivePreview({
  app,
  interactive,
  showStatus,
  onFallback,
}: {
  app: WebApp;
  interactive: boolean;
  showStatus: boolean;
  onFallback?: (reason: LiveFallbackReason) => void;
}) {  const wrapRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const onFallbackRef = useRef(onFallback);
  const reportedRef = useRef(false);
  const [scale, setScale] = useState(0.4);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    onFallbackRef.current = onFallback;
  }, [onFallback]);

  useLayoutEffect(() => {
    const element = wrapRef.current;
    if (!element) return undefined;
    const update = () => {
      const width = element.clientWidth;
      if (width > 0) setScale(width / 1280);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // 주소가 바뀌면 상태 초기화
  useEffect(() => {
    setLoaded(false);
    setSlow(false);
    reportedRef.current = false;
  }, [app.url]);
  // 화면에 가까워진 뒤에야 시간을 재기 시작한다 (lazy iframe이 늦게 뜨는 것을 실패로 보지 않도록).
  useEffect(() => {
    const element = wrapRef.current;
    if (!element || visible) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '240px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [visible, app.url]);

  const report = useCallback((reason: LiveFallbackReason) => {
    if (reportedRef.current) return;
    reportedRef.current = true;
    onFallbackRef.current?.(reason);
  }, []);

  useEffect(() => {
    if (!visible || loaded) return undefined;
    const slowTimer = window.setTimeout(() => setSlow(true), LIVE_SLOW_MS);
    const fallbackTimer = window.setTimeout(() => report('timeout'), LIVE_TIMEOUT_MS);
    return () => {
      window.clearTimeout(slowTimer);
      window.clearTimeout(fallbackTimer);
    };
  }, [visible, loaded, report]);

  const handleLoad = () => {
    if (reportedRef.current) return;
    setLoaded(true);
    // 같은 출처라면 내용이 비었는지 확인할 수 있다. 교차 출처는 확인하지 않고 그대로 둔다.
    try {
      const doc = frameRef.current?.contentDocument;
      const body = doc?.body;
      if (body && !body.textContent?.trim() && body.children.length === 0) report('blank');
    } catch {
      /* 교차 출처 — 판단 보류 */
    }
  };

  return (
    <div className="live-wrap" ref={wrapRef}>
      {!loaded && <span className="shimmer" aria-hidden="true" />}
      <iframe
        key={app.url ?? app.id}
        ref={frameRef}
        src={app.url ?? 'about:blank'}
        title={`${app.title} 미리보기`}
        loading="lazy"
        referrerPolicy="no-referrer"
        tabIndex={interactive ? 0 : -1}
        onLoad={handleLoad}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
        style={{ width: 1280, height: 960, transform: `scale(${scale})` }}
      />
      {showStatus && <span className="live-chip">LIVE</span>}
      {slow && !loaded && <span className="live-slow">사이트 응답을 기다리는 중…</span>}
      {!interactive && <span className="live-shield" aria-hidden="true" />}
    </div>
  );
}

interface PreviewSurfaceProps {
  app: WebApp;
  mode: PreviewMode;
  interactive?: boolean;
  /**
   * 모드 표시(LIVE 배지·폴백 안내 칩)를 그릴지.
   * 공개 갤러리는 false — 이용자에게는 4:3 미리보기만 보인다.
   */
  showStatus?: boolean;
  onFallback?: (reason: LiveFallbackReason) => void;
}

/**
 * 업로드한 HTML 문서를 그 자리에서 그리는 4:3 미리보기.
 * 외부 사이트가 아니라 srcDoc 이므로 X-Frame-Options 에 막히지 않고 바로 뜬다.
 * 1MB를 넘는 문서는 DB에 원문이 없고 Storage 주소만 있으므로, 받아 온 뒤 같은 srcDoc 으로 그린다.
 * sandbox 에서 allow-same-origin 은 주지 않는다 — 문서가 이 사이트의 저장소·쿠키에 손대지 못하게 한다.
 */
function HtmlPreview({ app, interactive }: { app: WebApp; interactive: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  const doc = useHtmlDoc(app);

  useLayoutEffect(() => {
    const element = wrapRef.current;
    if (!element) return undefined;
    const update = () => {
      const width = element.clientWidth;
      if (width > 0) setScale(width / 1280);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="live-wrap html-wrap" ref={wrapRef} data-html-doc={doc.status}>
      {doc.status === 'ready' ? (
        <iframe
          key={app.id}
          className="html-frame"
          title={`${app.title} HTML 미리보기`}
          srcDoc={doc.html}
          loading="lazy"
          tabIndex={interactive ? 0 : -1}
          sandbox="allow-scripts allow-forms allow-popups allow-modals"
          style={{ width: 1280, height: 960, transform: `scale(${scale})` }}
        />
      ) : (
        <div className="html-doc-status" role="status">
          {doc.status === 'loading' ? (
            <>
              <span className="shimmer" aria-hidden="true" />
              <span className="html-doc-chip">
                <span className="admin-spinner" aria-hidden="true" />
                대용량 HTML 불러오는 중…
              </span>
            </>
          ) : (
            <span className="html-doc-chip is-error">
              <Icon name="alert" size={12} />
              {doc.message}
            </span>
          )}
        </div>
      )}
      {!interactive && <span className="live-shield" aria-hidden="true" />}
      <span className="html-chip">HTML</span>
    </div>
  );
}

/** 카드와 확대 모달이 함께 쓰는 4:3 미리보기 화면. */
export function PreviewSurface({ app, mode, interactive = false, showStatus = false, onFallback }: PreviewSurfaceProps) {
  const embedded = hasHtmlDoc(app);
  return (
    <div
      className={`preview-frame aspect-[4/3] ${mode === 'live' || embedded ? 'is-live' : ''}`}
      data-preview-mode={embedded ? 'html' : mode}
      data-preview-ratio="4:3"
      data-category={app.category}
    >
      {embedded ? (
        <HtmlPreview app={app} interactive={interactive} />
      ) : mode === 'screenshot' ? (
        <ScreenshotPreview app={app} />
      ) : (
        <LivePreview app={app} interactive={interactive} showStatus={showStatus} onFallback={onFallback} />
      )}
    </div>
  );
}
