import { useEffect, useState } from 'react';
import { fetchAppById } from '../lib/appsApi';
import { fetchHtmlFromStorage } from '../lib/htmlDoc';
import { hasHtmlDoc } from '../types';
import { Icon } from '../components/Icon';

type ViewState =
  | { status: 'loading' }
  | { status: 'ready'; html: string; title: string }
  | { status: 'missing' }
  | { status: 'error'; message: string };

/**
 * `/view/{id}` — 업로드한 HTML 문서 하나를 화면 가득 그리는 전용 뷰어.
 * 카드의 연결링크가 이 주소를 가리키므로, 주소를 복사해 다른 사람에게 보내도 그대로 열린다.
 * 외부 사이트가 아니라 Supabase에서 읽은 문서를 srcDoc 으로 그리므로 X-Frame-Options 에 막히지 않는다.
 */
export function HtmlViewPage({ id }: { id: string }) {
  const [state, setState] = useState<ViewState>({ status: 'loading' });

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    void (async () => {
      try {
        const app = await fetchAppById(id);
        if (!alive) return;
        if (!app || !hasHtmlDoc(app)) {
          setState({ status: 'missing' });
          return;
        }
        // 1MB를 넘는 문서는 DB에 원문이 없고 Storage 주소만 있다 — 그 주소에서 받아 온다.
        const inline = app.htmlContent && app.htmlContent.trim() ? app.htmlContent : null;
        const html = inline ?? (await fetchHtmlFromStorage((app.htmlStorageUrl as string).trim()));
        if (!alive) return;
        setState({ status: 'ready', html, title: app.title });
      } catch (error) {
        if (!alive) return;
        setState({
          status: 'error',
          message: error instanceof Error && error.message ? error.message : 'HTML을 불러오지 못했습니다.',
        });
      }
    })();
    return () => {
      alive = false;
    };
  }, [id]);

  useEffect(() => {
    document.title =
      state.status === 'ready' ? `${state.title} — 런토피아 웹앱 갤러리` : 'HTML 뷰어 — 런토피아 웹앱 갤러리';
  }, [state]);

  if (state.status === 'ready') {
    return (
      <div className="html-view" data-view-id={id}>
        <iframe
          className="html-view-frame"
          title={state.title}
          srcDoc={state.html}
          sandbox="allow-scripts allow-forms allow-popups allow-modals"
        />
      </div>
    );
  }

  return (
    <div className="html-view is-status" data-view-id={id} data-view-state={state.status}>
      <div className="html-view-card" role="status">
        {state.status === 'loading' ? (
          <>
            <span className="admin-spinner" aria-hidden="true" />
            <strong>HTML을 불러오는 중입니다…</strong>
          </>
        ) : (
          <>
            <span className="html-view-ico" aria-hidden="true">
              <Icon name={state.status === 'missing' ? 'monitor' : 'alert'} size={18} />
            </span>
            <strong>{state.status === 'missing' ? '이 HTML 문서를 찾을 수 없습니다' : 'HTML을 불러오지 못했습니다'}</strong>
            <p>
              {state.status === 'missing'
                ? '주소가 맞는지, 또는 이 앱이 아직 공개 상태인지 확인해 주세요.'
                : state.message}
            </p>
            <a className="btn btn-ghost btn-sm" href="/">
              갤러리로 돌아가기
            </a>
          </>
        )}
      </div>
    </div>
  );
}
