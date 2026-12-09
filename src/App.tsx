import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { CATEGORY_LABEL, type CategoryFilter, type PreviewMode, type WebApp } from './types';
import { seedApps } from './data/seed';
import { loadApps, newId, normalizeUrl, parseImport, saveApps, toExportJson } from './lib/storage';
import { displayUrl } from './lib/preview';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { Toolbar } from './components/Toolbar';
import { AppCard } from './components/AppCard';
import { AppFormModal } from './components/AppFormModal';
import { PreviewModal } from './components/PreviewModal';
import { ConfirmDialog, type ConfirmState } from './components/ConfirmDialog';
import { Toast, type ToastState } from './components/Toast';
import { Icon } from './components/Icon';

type EditorState = { mode: 'add' } | { mode: 'edit'; app: WebApp };

function matchesQuery(app: WebApp, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [app.title, app.description, app.url, displayUrl(app.url)]
    .join(' ')
    .toLowerCase()
    .includes(needle);
}

export default function App() {
  const [apps, setApps] = useState<WebApp[]>(() => loadApps());
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');
  const [modes, setModes] = useState<Record<string, PreviewMode>>({});
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      saveApps(apps);
    } catch {
      setToast({ id: Date.now(), message: '저장 공간이 부족해 변경을 저장하지 못했어요.' });
    }
  }, [apps]);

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

  const pushToast = (message: string, action?: ToastState['action']) => {
    setToast({ id: Date.now(), message, action });
  };

  const modeFor = (appId: string): PreviewMode => modes[appId] ?? 'screenshot';

  const setMode = (appId: string, mode: PreviewMode) => {
    setModes((previous) => ({ ...previous, [appId]: mode }));
  };

  const handleSave = (draft: { title: string; url: string; category: WebApp['category']; description: string; engine?: string }) => {
    if (editor?.mode === 'edit') {
      const target = editor.app;
      setApps((previous) =>
        previous.map((app) =>
          app.id === target.id
            ? { ...app, ...draft, engine: draft.engine ?? undefined }
            : app,
        ),
      );
      pushToast('웹앱 정보를 수정했어요');
    } else {
      const app: WebApp = { id: newId(), ...draft };
      setApps((previous) => [app, ...previous]);
      setCategory('all');
      setQuery('');
      pushToast(`‘${app.title}’을(를) 갤러리에 추가했어요`);
    }
    setEditor(null);
  };

  const askDelete = (app: WebApp) => {
    const index = apps.findIndex((item) => item.id === app.id);
    setConfirm({
      title: `‘${app.title}’를 삭제할까요?`,
      message: '이 브라우저의 갤러리에서만 사라집니다. 실제 웹사이트는 그대로 남아 있어요.',
      confirmLabel: '삭제',
      tone: 'danger',
      onConfirm: () => {
        setApps((previous) => previous.filter((item) => item.id !== app.id));
        if (previewId === app.id) setPreviewId(null);
        pushToast(`‘${app.title}’를 삭제했어요`, {
          label: '되돌리기',
          run: () =>
            setApps((previous) => {
              if (previous.some((item) => item.id === app.id)) return previous;
              const next = [...previous];
              next.splice(Math.max(0, Math.min(index, next.length)), 0, app);
              return next;
            }),
        });
      },
    });
  };

  const askRestore = () => {
    setConfirm({
      title: '기본 목록으로 복원할까요?',
      message: `지금 목록(${apps.length}개)을 지우고 처음 4개 앱으로 되돌립니다. 추가하거나 고친 내용은 사라져요.`,
      confirmLabel: '복원',
      onConfirm: () => {
        setApps(seedApps());
        setCategory('all');
        setQuery('');
        setModes({});
        pushToast('기본 앱 4개로 복원했어요');
      },
    });
  };

  const handleExport = () => {
    const blob = new Blob([toExportJson(apps)], { type: 'application/json' });
    const href = URL.createObjectURL(blob);
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.download = `vibecoding-gallery-${stamp}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 1500);
    pushToast(`${apps.length}개 앱을 JSON으로 내보냈어요`);
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = parseImport(text);
      if (result.apps.length === 0) {
        pushToast('가져올 수 있는 앱이 없어요. JSON 형식을 확인해 주세요.');
        return;
      }
      const skippedNote = result.skipped > 0 ? ` 형식이 맞지 않는 ${result.skipped}개는 건너뜁니다.` : '';
      setConfirm({
        title: '가져온 목록으로 교체할까요?',
        message: `${result.apps.length}개 앱을 가져옵니다. 지금 목록(${apps.length}개)은 이 브라우저에서 교체돼요.${skippedNote}`,
        confirmLabel: '가져오기',
        onConfirm: () => {
          setApps(result.apps);
          setCategory('all');
          setQuery('');
          setModes({});
          pushToast(`${result.apps.length}개 앱을 가져왔어요`);
        },
      });
    } catch {
      pushToast('파일을 읽지 못했어요. 다시 시도해 주세요.');
    }
  };

  const existingUrls = useMemo(
    () => apps.map((app) => normalizeUrl(app.url)).filter((url): url is string => Boolean(url)),
    [apps],
  );

  const resetFilters = () => {
    setCategory('all');
    setQuery('');
  };

  const activeLabel = category === 'all' ? '전체' : CATEGORY_LABEL[category];
  const resultLabel = query.trim()
    ? `‘${query.trim()}’ 검색 결과 ${visibleApps.length}개`
    : `${activeLabel} ${visibleApps.length}개`;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#app-grid">
        갤러리로 바로 가기
      </a>

      <Header
        onAdd={() => setEditor({ mode: 'add' })}
        onExport={handleExport}
        onImport={() => fileInputRef.current?.click()}
        onRestore={askRestore}
      />

      <main>
        <Hero
          business={counts.business}
          life={counts.life}
          total={counts.all}
          picked={category}
          onPick={setCategory}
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
                {resultLabel}
              </p>
              <p className="grid-hint">
                <Icon name="expand" size={11} /> 카드를 누르면 크게 볼 수 있어요
              </p>
            </div>

            {visibleApps.length > 0 ? (
              <div className="app-grid" id="app-grid" role="tabpanel" aria-label={`${activeLabel} 웹앱`}>
                {visibleApps.map((app, index) => (
                  <AppCard
                    key={app.id}
                    app={app}
                    index={index}
                    mode={modeFor(app.id)}
                    onModeChange={setMode}
                    onPreview={setPreviewId}
                    onEdit={(target) => setEditor({ mode: 'edit', app: target })}
                    onDelete={askDelete}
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
                    : '새 웹앱을 추가하면 이 자리에 카드가 나타납니다.'}
                </p>
                <div className="empty-actions">
                  <button type="button" className="btn btn-ghost" onClick={resetFilters}>
                    필터 초기화
                  </button>
                  <button type="button" className="btn btn-primary" onClick={() => setEditor({ mode: 'add' })}>
                    <Icon name="plus" size={15} />
                    웹앱 추가
                  </button>
                </div>
              </div>
            )}

            <button type="button" className="add-bar" onClick={() => setEditor({ mode: 'add' })}>
              <span className="add-bar-icon" aria-hidden="true">
                <Icon name="plus" size={17} />
              </span>
              <span className="add-bar-text">
                <strong>새 웹앱 추가</strong>
                <span>주소만 넣으면 4:3 미리보기가 자동으로 붙어요</span>
              </span>
              <span className="add-bar-hint" aria-hidden="true">
                URL · 제목 · 카테고리
              </span>
            </button>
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
            <button type="button" onClick={handleExport}>
              JSON 내보내기
            </button>
            <span className="sep" aria-hidden="true">
              ·
            </span>
            <button type="button" onClick={() => fileInputRef.current?.click()}>
              가져오기
            </button>
            <span className="sep" aria-hidden="true">
              ·
            </span>
            <button type="button" onClick={askRestore}>
              기본값 복원
            </button>
          </div>
        </div>
      </footer>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={handleImportFile}
        aria-hidden="true"
        tabIndex={-1}
      />

      {editor && (
        <AppFormModal
          initial={editor.mode === 'edit' ? editor.app : null}
          existingUrls={existingUrls.filter(
            (url) => editor.mode !== 'edit' || url !== normalizeUrl(editor.app.url),
          )}
          onClose={() => setEditor(null)}
          onSave={handleSave}
        />
      )}

      {previewApp && (
        <PreviewModal
          app={previewApp}
          mode={modeFor(previewApp.id)}
          onModeChange={setMode}
          onClose={() => setPreviewId(null)}
        />
      )}

      {confirm && <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />}

      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
