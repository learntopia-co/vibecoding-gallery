import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORY_LABEL, type CategoryFilter, type PreviewMode, type WebApp } from '../types';
import { fetchActiveApps, type SeedReason } from '../lib/appsApi';
import { displayUrl } from '../lib/preview';
import { Header } from '../components/Header';
import { Hero } from '../components/Hero';
import { Toolbar } from '../components/Toolbar';
import { AppCard } from '../components/AppCard';
import { PreviewModal } from '../components/PreviewModal';
import { Toast, type ToastState } from '../components/Toast';
import { Icon } from '../components/Icon';
import type { LiveFallbackReason } from '../components/PreviewSurface';

type Source = 'loading' | 'db' | 'seed';

const FALLBACK_NOTICE = '라이브 미리보기가 막혀 스크린샷으로 표시';

const SEED_MESSAGE: Record<SeedReason, { title: string; body: string }> = {
  unconfigured: {
    title: '기본 목록으로 표시 중',
    body: 'Supabase 연결 정보(VITE_SUPABASE_URL · VITE_SUPABASE_ANON_KEY)가 없어 기본 목록 13개를 보여 드리고 있습니다.',
  },
  error: {
    title: '기본 목록으로 표시 중',
    body: '서버에서 목록을 불러오지 못해 기본 목록 13개로 대신 보여 드리고 있습니다.',
  },
  empty: {
    title: '기본 목록으로 표시 중',
    body: '아직 서버에 등록된 앱이 없어 기본 목록 13개를 보여 드리고 있습니다.',
  },
};

function matchesQuery(app: WebApp, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [app.title, app.description, app.url, app.engine ?? '', displayUrl(app.url)]
    .join(' ')
    .toLowerCase()
    .includes(needle);
}

export function GalleryPage() {
  const [apps, setApps] = useState<WebApp[]>([]);
  const [source, setSource] = useState<Source>('loading');
  const [seedReason, setSeedReason] = useState<SeedReason | undefined>(undefined);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');
  const [modes, setModes] = useState<Record<string, PreviewMode>>({});
  const [notices, setNotices] = useState<Record<string, string>>({});
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setSource('loading');
    const result = await fetchActiveApps();
    setApps(result.apps);
    setSource(result.source);
    setSeedReason(result.reason);
    if (result.detail) console.warn('[gallery] 목록을 DB에서 읽지 못했습니다:', result.detail);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), toast.action ? 8000 : 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (event.key === '/' && !typing) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const counts = useMemo(() => {
    const business = apps.filter((app) => app.category === 'business').length;
    return { all: apps.length, business, life: apps.length - business };
  }, [apps]);

  const visibleApps = useMemo(
    () =>
      apps.filter(
        (app) => (category === 'all' || app.category === category) && matchesQuery(app, query),
      ),
    [apps, category, query],
  );

  const previewApp = previewId ? apps.find((app) => app.id === previewId) ?? null : null;

  /** 기본 미리보기 모드는 라이브. 사용자가 직접 바꾼 값이 있으면 그 값을 따른다. */
  const modeFor = (appId: string): PreviewMode => modes[appId] ?? 'live';

  const setMode = (appId: string, mode: PreviewMode) => {
    setModes((previous) => ({ ...previous, [appId]: mode }));
    if (mode === 'live') {
      // 직접 라이브를 다시 눌렀다면 자동 폴백 안내를 지우고 새로 시도한다.
      setNotices((previous) => {
        if (!previous[appId]) return previous;
        const next = { ...previous };
        delete next[appId];
        return next;
      });
    }
  };

  const handleFallback = (appId: string, reason: LiveFallbackReason) => {
    setModes((previous) => ({ ...previous, [appId]: 'screenshot' }));
    setNotices((previous) => ({ ...previous, [appId]: FALLBACK_NOTICE }));
    if (reason === 'timeout') {
      console.info('[gallery] 라이브 미리보기 응답이 없어 스크린샷으로 전환했습니다:', appId);
    }
  };

  const resetFilters = () => {
    setCategory('all');
    setQuery('');
  };

  const activeLabel = category === 'all' ? '전체' : CATEGORY_LABEL[category];
  const resultLabel = query.trim()
    ? `‘${query.trim()}’ 검색 결과 ${visibleApps.length}개`
    : `${activeLabel} ${visibleApps.length}개`;
  const banner = seedReason ? SEED_MESSAGE[seedReason] : null;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#app-grid">
        갤러리로 바로 가기
      </a>

      <Header />

      <main>
        {source === 'seed' && banner && (
          <div className="container">
            <div className="data-banner" role="status">
              <span className="data-banner-icon" aria-hidden="true">
                <Icon name="database" size={15} />
              </span>
              <div className="data-banner-text">
                <strong>{banner.title}</strong>
                <span>{banner.body}</span>
              </div>
              {seedReason === 'error' ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    void load();
                    setToast({ id: Date.now(), message: '목록을 다시 불러오는 중입니다' });
                  }}
                >
                  <Icon name="restore" size={13} />
                  다시 시도
                </button>
              ) : (
                <a className="btn btn-ghost btn-sm" href="/admin">
                  <Icon name="lock" size={13} />
                  관리자 페이지
                </a>
              )}
            </div>
          </div>
        )}

        <Hero
          business={counts.business}
          life={counts.life}
          total={counts.all}
          picked={category}
          onPick={setCategory}
          storageLabel={source === 'db' ? '서버에 저장됨' : source === 'seed' ? '기본 목록 표시 중' : '목록 불러오는 중'}
          storageValue={source === 'db' ? 'Supabase' : source === 'seed' ? 'seed' : '…'}
        />

        <section className="gallery" aria-label="웹앱 갤러리">
          <div className="container">
            <Toolbar
              category={category}
              onCategoryChange={setCategory}
              counts={counts}
              query={query}
              onQueryChange={setQuery}
              searchRef={searchRef}
            />

            <div className="grid-head">
              <p className="grid-result" aria-live="polite">
                {source === 'loading' ? '목록을 불러오는 중입니다…' : resultLabel}
              </p>
              <p className="grid-hint">
                <Icon name="expand" size={11} /> 카드를 누르면 크게 볼 수 있어요
              </p>
            </div>

            {source === 'loading' ? (
              <div className="app-grid" aria-hidden="true">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div className="skeleton-card" key={index}>
                    <div className="skeleton-frame" />
                    <div className="skeleton-line w-60" />
                    <div className="skeleton-line w-90" />
                    <div className="skeleton-line w-40" />
                  </div>
                ))}
              </div>
            ) : visibleApps.length > 0 ? (
              <div className="app-grid" id="app-grid" role="tabpanel" aria-label={`${activeLabel} 웹앱`}>
                {visibleApps.map((app, index) => (
                  <AppCard
                    key={app.id}
                    app={app}
                    index={index}
                    mode={modeFor(app.id)}
                    notice={notices[app.id]}
                    onModeChange={setMode}
                    onPreview={setPreviewId}
                    onFallback={handleFallback}
                  />
                ))}
              </div>
            ) : (
              <div className="empty" id="app-grid" role="tabpanel" aria-label="빈 갤러리">
                <span className="empty-icon" aria-hidden="true">
                  <Icon name="layers" size={22} />
                </span>
                <strong>
                  {query.trim()
                    ? '검색어와 맞는 앱이 없어요'
                    : apps.length === 0
                      ? '아직 담긴 웹앱이 없어요'
                      : '이 카테고리는 아직 비어 있어요'}
                </strong>
                <p>
                  {query.trim()
                    ? '다른 검색어로 찾아보거나 필터를 풀어 보세요.'
                    : '관리자 페이지에서 새 웹앱을 추가하면 이 자리에 카드가 나타납니다.'}
                </p>
                <div className="empty-actions">
                  <button type="button" className="btn btn-ghost" onClick={resetFilters}>
                    필터 초기화
                  </button>
                  <a className="btn btn-primary" href="/admin">
                    <Icon name="lock" size={14} />
                    관리자 페이지
                  </a>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <Icon name="layers" size={13} />
            <span className="footer-word">VIBECODING GALLERY</span>
            <span className="footer-copy">© 2026 LEARNTOPIA All Rights Reserved</span>
          </div>
          <div className="footer-admin">
            <a href="/admin">관리자 페이지</a>
            <span className="sep" aria-hidden="true">
              ·
            </span>
            <span>Supabase · Google 로그인</span>
          </div>
        </div>
      </footer>

      {previewApp && (
        <PreviewModal
          app={previewApp}
          mode={modeFor(previewApp.id)}
          notice={notices[previewApp.id]}
          onModeChange={setMode}
          onFallback={handleFallback}
          onClose={() => setPreviewId(null)}
        />
      )}

      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
