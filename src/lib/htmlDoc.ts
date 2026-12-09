import { useEffect, useState } from 'react';
import type { WebApp } from '../types';

/**
 * 대용량 HTML 문서(html_storage_url) 읽기.
 *
 * 1MB를 넘는 HTML은 DB text 컬럼이 아니라 Supabase Storage(`html-docs` 버킷)에 있고,
 * DB 에는 공개 주소만 남는다. 카드 미리보기·확대 보기·`/view/{id}` 가 같은 문서를
 * 여러 번 받지 않도록 주소별로 한 번만 받아 캐시한다(같은 문서를 카드와 모달이 함께 쓴다).
 */

export type HtmlDocState =
  | { status: 'loading' }
  | { status: 'ready'; html: string }
  | { status: 'error'; message: string };

const FETCH_TIMEOUT_MS = 30_000;
/** 문서 하나가 수 MB라 캐시는 최근 몇 개만 남긴다(삽입 순서 = 최근 사용 순). */
const CACHE_MAX = 12;

const cache = new Map<string, string>();
const pending = new Map<string, Promise<string>>();

function remember(url: string, html: string) {
  cache.delete(url);
  cache.set(url, html);
  while (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

/** Storage 공개 주소에서 HTML 원문을 받는다. 같은 주소를 동시에 요청하면 한 번만 나간다. */
export async function fetchHtmlFromStorage(url: string): Promise<string> {
  const cached = cache.get(url);
  if (cached !== undefined) return cached;
  const inflight = pending.get(url);
  if (inflight) return inflight;

  const request = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        credentials: 'omit',
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`HTML 문서를 받지 못했습니다. (${response.status})`);
      }
      const html = await response.text();
      if (!html.trim()) throw new Error('HTML 문서가 비어 있습니다.');
      remember(url, html);
      return html;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new Error('HTML 문서를 받는 데 시간이 너무 오래 걸렸습니다.');
      }
      throw error instanceof Error ? error : new Error('HTML 문서를 받지 못했습니다.');
    } finally {
      window.clearTimeout(timer);
    }
  })();

  pending.set(url, request);
  try {
    return await request;
  } finally {
    pending.delete(url);
  }
}

/**
 * 앱의 HTML 원문 상태 — DB에 원문이 있으면 그대로, Storage 주소만 있으면 받아서 돌려준다.
 * 아직 받는 중이면 loading, 실패하면 error(사유) 로 알린다.
 */
export function useHtmlDoc(app: WebApp): HtmlDocState {
  const inline = app.htmlContent && app.htmlContent.trim() ? app.htmlContent : null;
  const url = app.htmlStorageUrl && app.htmlStorageUrl.trim() ? app.htmlStorageUrl.trim() : null;

  const [state, setState] = useState<HtmlDocState>(() => {
    if (inline) return { status: 'ready', html: inline };
    if (url) return cache.has(url) ? { status: 'ready', html: cache.get(url) as string } : { status: 'loading' };
    return { status: 'error', message: 'HTML 문서가 없습니다.' };
  });

  useEffect(() => {
    if (inline) {
      setState({ status: 'ready', html: inline });
      return undefined;
    }
    if (!url) {
      setState({ status: 'error', message: 'HTML 문서가 없습니다.' });
      return undefined;
    }
    const cached = cache.get(url);
    if (cached !== undefined) {
      setState({ status: 'ready', html: cached });
      return undefined;
    }

    let alive = true;
    setState({ status: 'loading' });
    void fetchHtmlFromStorage(url).then(
      (html) => {
        if (alive) setState({ status: 'ready', html });
      },
      (error: unknown) => {
        if (!alive) return;
        setState({
          status: 'error',
          message: error instanceof Error && error.message ? error.message : 'HTML 문서를 받지 못했습니다.',
        });
      },
    );
    return () => {
      alive = false;
    };
  }, [inline, url]);

  return state;
}
