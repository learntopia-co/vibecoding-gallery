import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { useAuth } from '../lib/auth';
import { adminEmails, isSupabaseConfigured } from '../lib/supabase';
import {
  createApp,
  deleteApp,
  fetchAllApps,
  insertMissingApps,
  setAppStatus,
  updateApp,
  updateAppOrder,
  type AppDraft,
} from '../lib/appsApi';
import { parseImport, toExportJson, urlKey } from '../lib/storage';
import { displayUrl } from '../lib/preview';
import { CATEGORY_LABEL, STATUS_LABEL, statusOf, type AppStatus, type WebApp } from '../types';
import { Icon } from '../components/Icon';
import { AppFormModal } from '../components/AppFormModal';
import { ConfirmDialog, type ConfirmState } from '../components/ConfirmDialog';
import { Toast, type ToastState } from '../components/Toast';

type EditorState = { mode: 'add' } | { mode: 'edit'; app: WebApp };
type Filter = 'active' | 'archived' | 'all';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'active', label: STATUS_LABEL.active },
  { id: 'archived', label: STATUS_LABEL.archived },
  { id: 'all', label: '전체' },
];

const ENV_SAMPLE = `VITE_SUPABASE_URL=https://<프로젝트>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon public 키>
VITE_ADMIN_EMAILS=${adminEmails.join(',')}`;

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        fill="#4285F4"
        d="M47.5 24.5c0-1.6-.1-3.2-.4-4.7H24v9h13.2c-.6 3-2.4 5.6-5.1 7.3v6h8.2c4.8-4.4 7.2-10.9 7.2-17.6Z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.5 0 11.9-2.1 15.8-5.8l-8.2-6c-2.3 1.5-5.2 2.5-8.6 2.5-6.3 0-11.6-4.2-13.5-9.9l-8.4 6.5C5.6 42.6 14 48 24 48Z"
      />
      <path fill="#FBBC05" d="M10.5 28.8a14.4 14.4 0 0 1 0-9.6l-8.4-6.5a24 24 0 0 0 0 22.6l8.4-6.5Z" />
      <path
        fill="#EA4335"
        d="M24 9.5c3.6 0 6.8 1.2 9.3 3.6l6.9-6.9C36.2 2.1 30.7 0 24 0 14 0 5.6 5.4 2.1 13.3l8.4 6.5C12.4 13.7 17.7 9.5 24 9.5Z"
      />
    </svg>
  );
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('ko-KR', { year: '2-digit', month: '2-digit', day: '2-digit' });
}

export function AdminPage() {
  const auth = useAuth();
  const [records, setRecords] = useState<WebApp[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('active');
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderNote, setOrderNote] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const pushToast = useCallback((message: string, tone: 'success' | 'error' = 'success', action?: ToastState['action']) => {
    setToast({ id: Date.now(), message, tone, action });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), toast.action ? 8000 : 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const list = await fetchAllApps();
      setRecords(list);
    } catch (error) {
      const message = error instanceof Error ? error.message : '목록을 불러오지 못했습니다.';
      setLoadError(message);
      if (!silent) setRecords([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const ready = auth.state.status === 'ready';

  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  const counts = useMemo(
    () => ({
      all: records.length,
      active: records.filter((app) => statusOf(app) === 'active').length,
      archived: records.filter((app) => statusOf(app) === 'archived').length,
    }),
    [records],
  );

  const visible = useMemo(
    () => (filter === 'all' ? records : records.filter((app) => statusOf(app) === filter)),
    [records, filter],
  );

  const nextSortOrder = useMemo(() => {
    const max = records.reduce((value, app) => Math.max(value, app.sortOrder ?? 0), 0);
    return max + 10;
  }, [records]);

  const existingUrls = useMemo(() => records.map((app) => urlKey(app.url)), [records]);

  const handleSave = async (draft: AppDraft) => {
    if (editor?.mode === 'edit') {
      await updateApp(editor.app.id, draft);
      await load(true);
      setEditor(null);
      pushToast('수정 내용을 저장했습니다');
      return;
    }
    await createApp(draft, nextSortOrder);
    await load(true);
    setEditor(null);
    setFilter('active');
    pushToast(`‘${draft.title}’을(를) 갤러리에 추가했습니다`);
  };

  const runStatus = async (app: WebApp, status: AppStatus) => {
    setPendingId(app.id);
    try {
      await setAppStatus(app.id, status);
      await load(true);
      pushToast(
        status === 'archived' ? `‘${app.title}’을(를) 보관함으로 옮겼습니다` : `‘${app.title}’을(를) 다시 공개했습니다`,
        'success',
      );
    } catch (error) {
      pushToast(`변경하지 못했습니다. ${error instanceof Error ? error.message : ''}`.trim(), 'error');
    } finally {
      setPendingId(null);
    }
  };

  /**
   * 위/아래 버튼으로 순서를 바꾸고 public.apps.sort_order 에 저장한다.
   * 화면에는 바로 반영(낙관적 갱신)하고, 실패하면 원래 순서로 되돌린다.
   */
  const moveApp = async (app: WebApp, direction: 'up' | 'down') => {
    if (orderBusy) return;
    const step = direction === 'up' ? -1 : 1;
    const visibleIndex = visible.findIndex((item) => item.id === app.id);
    const neighbour = visible[visibleIndex + step];
    if (visibleIndex < 0 || !neighbour) return;

    const next = [...records];
    const from = next.findIndex((item) => item.id === app.id);
    const to = next.findIndex((item) => item.id === neighbour.id);
    if (from < 0 || to < 0 || from === to) return;
    [next[from], next[to]] = [next[to], next[from]];

    // 목록 전체를 10, 20, 30… 으로 정리해 sort_order 가 겹치지 않게 한다.
    const numbered = next.map((item, index) => ({ ...item, sortOrder: (index + 1) * 10 }));
    const before = new Map(records.map((item) => [item.id, item.sortOrder ?? null]));
    const changes = numbered
      .filter((item) => (before.get(item.id) ?? null) !== item.sortOrder)
      .map((item) => ({ id: item.id, sortOrder: item.sortOrder as number }));
    if (changes.length === 0) return;

    const snapshot = records;
    const newPosition = visibleIndex + step + 1;
    setOrderNote('');
    setRecords(numbered);
    setOrderBusy(true);
    try {
      await updateAppOrder(changes);
      await load(true);
      setOrderNote(`‘${app.title}’ 자리를 ${newPosition}번째로 옮겼습니다. 공개 갤러리에도 같은 순서로 보입니다.`);
    } catch (error) {
      setRecords(snapshot);
      pushToast(`순서를 저장하지 못했습니다. ${error instanceof Error ? error.message : ''}`.trim(), 'error');
    } finally {
      setOrderBusy(false);
    }
  };

  const askDelete = (app: WebApp) => {
    setConfirm({
      title: `‘${app.title}’을(를) 삭제할까요?`,
      message: '삭제하면 되돌릴 수 없습니다. 공개 갤러리와 관리자 목록에서 완전히 사라집니다.',
      confirmLabel: '삭제',
      tone: 'danger',
      onConfirm: () => {
        setPendingId(app.id);
        void (async () => {
          try {
            await deleteApp(app.id);
            await load(true);
            pushToast(`‘${app.title}’을(를) 삭제했습니다`);
          } catch (error) {
            pushToast(`삭제하지 못했습니다. ${error instanceof Error ? error.message : ''}`.trim(), 'error');
          } finally {
            setPendingId(null);
          }
        })();
      },
    });
  };

  const handleExport = () => {
    const blob = new Blob([toExportJson(records)], { type: 'application/json' });
    const href = URL.createObjectURL(blob);
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.download = `ltpa-apps-gallery-${stamp}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 1500);
    pushToast(`${records.length}개 앱을 JSON으로 내보냈습니다`);
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = parseImport(text);
      if (result.apps.length === 0) {
        pushToast('가져올 수 있는 앱이 없습니다. JSON 형식을 확인해 주세요.', 'error');
        return;
      }
      const drafts: AppDraft[] = result.apps.map((app) => ({
        title: app.title,
        url: app.url,
        category: app.category,
        description: app.description,
        ...(app.engine ? { engine: app.engine } : {}),
      }));
      const skippedNote = result.skipped > 0 ? ` 형식이 맞지 않는 ${result.skipped}개는 건너뜁니다.` : '';
      setConfirm({
        title: '가져온 목록을 추가할까요?',
        message: `${drafts.length}개 앱을 추가합니다. 이미 있는 주소는 건너뜁니다.${skippedNote}`,
        confirmLabel: '가져오기',
        onConfirm: () => {
          void (async () => {
            try {
              const { inserted, skipped } = await insertMissingApps(drafts, nextSortOrder, records);
              await load(true);
              pushToast(
                inserted > 0
                  ? `${inserted}개 앱을 추가했습니다${skipped > 0 ? ` (이미 있는 ${skipped}개는 건너뜀)` : ''}`
                  : `새로 추가할 앱이 없습니다 (이미 있는 ${skipped}개)`,
              );
            } catch (error) {
              pushToast(`가져오지 못했습니다. ${error instanceof Error ? error.message : ''}`.trim(), 'error');
            }
          })();
        },
      });
    } catch {
      pushToast('파일을 읽지 못했습니다. 다시 시도해 주세요.', 'error');
    }
  };

  const goGallery = (
    <a className="btn btn-ghost" href="/">
      <Icon name="arrow" size={14} />
      갤러리로 돌아가기
    </a>
  );

  const shell = (children: ReactNode) => (
    <div className="app-shell admin-shell">
      <header className="site-header admin-header">
        <div className="container header-inner">
          <a className="brand" href="/" aria-label="런토피아 웹앱 갤러리로 돌아가기">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
                <rect x="3.2" y="3.2" width="11.4" height="11.4" rx="3" fill="currentColor" opacity="0.95" />
                <rect x="9.6" y="9.6" width="11.2" height="11.2" rx="3" fill="currentColor" opacity="0.55" />
              </svg>
            </span>
            <span className="brand-text">
              <strong>런토피아 웹앱 갤러리</strong>
              <span className="brand-sub">ADMIN</span>
            </span>
          </a>
          <div className="header-actions">
            {auth.state.email && <span className="admin-email">{auth.state.email}</span>}
            {goGallery}
            {ready && (
              <button type="button" className="btn btn-ghost" onClick={() => void auth.signOut()} disabled={auth.busy}>
                <Icon name="logout" size={14} />
                <span className="btn-label">로그아웃</span>
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="admin-main">
        <div className="container">{children}</div>
      </main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <Icon name="lock" size={12} />
            <span className="footer-word">ADMIN · LTPA APPS GALLERY</span>
            <span className="footer-copy">© 2026 LEARNTOPIA All Rights Reserved</span>
          </div>
          <div className="footer-admin">
            <a href="/">공개 갤러리</a>
          </div>
        </div>
      </footer>
    </div>
  );

  /* ── Supabase 미설정 ─────────────────────────────── */
  if (!isSupabaseConfigured || auth.state.status === 'unconfigured') {
    return shell(
      <div className="admin-gate">
        <span className="admin-gate-icon" aria-hidden="true">
          <Icon name="database" size={20} />
        </span>
        <p className="panel-eyebrow">Setup needed</p>
        <h1 className="admin-gate-title">관리자 페이지를 쓰려면 Supabase 연결이 필요합니다</h1>
        <p className="admin-gate-text">
          아직 연결 정보가 없어 공개 갤러리는 기본 목록으로 동작합니다. 아래 값을 환경변수로 넣고 다시
          빌드하시면 Google 로그인과 관리자 화면이 열립니다.
        </p>
        <pre className="admin-code">{ENV_SAMPLE}</pre>
        <ul className="admin-gate-list">
          <li>Supabase 대시보드 → Authentication → Providers 에서 Google 을 켜 주세요.</li>
          <li>Redirect URL 허용 목록에 이 사이트의 <code>/admin</code> 주소를 넣어 주세요.</li>
          <li>
            테이블 <code>public.apps</code> 와 RLS 정책은 <code>supabase/schema.sql</code> 에 정리해 두었습니다.
          </li>
        </ul>
        <div className="admin-gate-actions">{goGallery}</div>
      </div>,
    );
  }

  /* ── 로그인 확인 중 ─────────────────────────────── */
  if (auth.state.status === 'loading') {
    return shell(
      <div className="admin-gate is-compact">
        <span className="admin-spinner" aria-hidden="true" />
        <h1 className="admin-gate-title">로그인 상태를 확인하는 중입니다…</h1>
        <p className="admin-gate-text">잠시만 기다려 주세요.</p>
      </div>,
    );
  }

  /* ── 로그인 전 ──────────────────────────────────── */
  if (auth.state.status === 'signedOut') {
    return shell(
      <div className="admin-gate">
        <span className="admin-gate-icon is-google" aria-hidden="true">
          <GoogleMark />
        </span>
        <p className="panel-eyebrow">Admin only</p>
        <h1 className="admin-gate-title">관리자 페이지</h1>
        <p className="admin-gate-text">
          갤러리에 웹앱을 추가·수정·보관하려면 등록된 관리자 Google 계정으로 로그인해 주세요.
        </p>
        {auth.error && (
          <p className="admin-alert" role="alert">
            <Icon name="alert" size={13} />
            {auth.error}
          </p>
        )}
        <div className="admin-gate-actions">
          <button type="button" className="btn btn-primary btn-google" onClick={() => void auth.signIn()} disabled={auth.busy}>
            <GoogleMark />
            {auth.busy ? 'Google로 이동하는 중…' : 'Google로 로그인'}
          </button>
          {goGallery}
        </div>
      </div>,
    );
  }

  /* ── 관리자 아님 ────────────────────────────────── */
  if (auth.state.status === 'forbidden') {
    return shell(
      <div className="admin-gate">
        <span className="admin-gate-icon is-warn" aria-hidden="true">
          <Icon name="lock" size={20} />
        </span>
        <p className="panel-eyebrow">No access</p>
        <h1 className="admin-gate-title">관리자 권한이 없습니다</h1>
        <p className="admin-gate-text">
          <strong>{auth.state.email}</strong> 계정으로 로그인되어 있습니다. 이 계정은 관리자 목록(
          <code>VITE_ADMIN_EMAILS</code>)에 없습니다. 로그아웃한 뒤 관리자 계정으로 다시 로그인해 주세요.
        </p>
        <div className="admin-gate-actions">
          <button type="button" className="btn btn-ghost" onClick={() => void auth.signOut()} disabled={auth.busy}>
            <Icon name="logout" size={14} />
            로그아웃
          </button>
          {goGallery}
        </div>
      </div>,
    );
  }

  /* ── 관리자 화면 ────────────────────────────────── */
  return shell(
    <>
      <div className="admin-head">
            <div>
              <p className="eyebrow">Gallery admin</p>
              <h1 className="admin-title">관리자 페이지</h1>
              <p className="admin-sub">
                앱을 추가·수정하거나 보관·삭제할 수 있습니다. 순서 열의 ↑ ↓ 버튼으로 목록 순서를 바꾸면
                공개 갤러리에 바로 반영됩니다.
              </p>
            </div>
            <button type="button" className="btn btn-primary" onClick={() => setEditor({ mode: 'add' })}>
              <Icon name="plus" size={15} />
              새 웹앱 추가
            </button>
          </div>

          <div className="admin-board">
            <div className="admin-board-top">
              <div className="tabs admin-tabs" role="tablist" aria-label="보관 상태 필터">
                {FILTERS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    className="tab"
                    aria-selected={filter === tab.id}
                    onClick={() => setFilter(tab.id)}
                  >
                    {tab.label}
                    <span className="tab-count">{counts[tab.id]}</span>
                  </button>
                ))}
              </div>
              <div className="admin-tools">
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleExport} disabled={records.length === 0}>
                  <Icon name="download" size={13} />
                  JSON 내보내기
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileInputRef.current?.click()}>
                  <Icon name="upload" size={13} />
                  JSON 가져오기
                </button>
              </div>
            </div>

            {loadError && (
              <div className="admin-alert is-wide" role="alert">
                <Icon name="alert" size={13} />
                <span>
                  목록을 불러오지 못했습니다. {loadError}
                  <br />
                  테이블·RLS 설정과 로그인 권한을 확인해 주세요.
                </span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()}>
                  다시 시도
                </button>
              </div>
            )}

            {loading ? (
              <div className="admin-loading" aria-live="polite">
                <span className="admin-spinner" aria-hidden="true" />
                목록을 불러오는 중입니다…
              </div>
            ) : visible.length === 0 ? (
              <div className="admin-empty">
                <strong>{filter === 'archived' ? '보관된 앱이 없습니다' : '표시할 앱이 없습니다'}</strong>
                <p>
                  {filter === 'archived'
                    ? '앱을 보관하면 이곳에 모입니다.'
                    : '새 웹앱을 추가하면 목록에 나타납니다.'}
                </p>
                {filter !== 'archived' && (
                  <button type="button" className="btn btn-primary" onClick={() => setEditor({ mode: 'add' })}>
                    <Icon name="plus" size={15} />
                    새 웹앱 추가
                  </button>
                )}
              </div>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th scope="col" className="col-no">#</th>
                      <th scope="col">앱</th>
                      <th scope="col" className="col-cat">카테고리</th>
                      <th scope="col" className="col-order">순서</th>
                      <th scope="col" className="col-status">상태</th>
                      <th scope="col" className="col-date">수정일</th>
                      <th scope="col" className="col-actions">관리</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((app, index) => {
                      const status = statusOf(app);
                      const busy = pendingId === app.id;
                      return (
                        <tr key={app.id} data-app-id={app.id} data-status={status}>
                          <td className="col-no mono">{String(index + 1).padStart(2, '0')}</td>
                          <td>
                            <div className="admin-app">
                              <strong>{app.title}</strong>
                              <span className="admin-app-meta">
                                {app.engine && <span className="badge engine">{app.engine}</span>}
                                <a href={app.url} target="_blank" rel="noopener noreferrer" title={app.url}>
                                  <Icon name="link" size={10} />
                                  {displayUrl(app.url)}
                                </a>
                              </span>
                              {app.description && <span className="admin-app-desc">{app.description}</span>}
                            </div>
                          </td>
                          <td className="col-cat">
                            <span className={`badge ${app.category}`}>
                              <span className="dot" />
                              {CATEGORY_LABEL[app.category]}
                            </span>
                          </td>
                          <td className="col-order">
                            <div className="order-cell">
                              <span className="order-value mono" title={`sort_order ${app.sortOrder ?? '없음'}`}>
                                {app.sortOrder ?? '—'}
                              </span>
                              <span className="order-move">
                                <button
                                  type="button"
                                  className="order-btn"
                                  title="위로 이동"
                                  aria-label={`${app.title} 위로 이동`}
                                  onClick={() => void moveApp(app, 'up')}
                                  disabled={orderBusy || index === 0}
                                >
                                  <Icon name="arrowUp" size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="order-btn"
                                  title="아래로 이동"
                                  aria-label={`${app.title} 아래로 이동`}
                                  onClick={() => void moveApp(app, 'down')}
                                  disabled={orderBusy || index === visible.length - 1}
                                >
                                  <Icon name="arrowDown" size={13} />
                                </button>
                              </span>
                            </div>
                          </td>
                          <td className="col-status">
                            <span className={`status-pill ${status}`}>{STATUS_LABEL[status]}</span>
                          </td>
                          <td className="col-date mono">{formatDate(app.updatedAt ?? app.createdAt)}</td>
                          <td className="col-actions">
                            <div className="row-actions">
                              <button
                                type="button"
                                className="icon-btn"
                                title="수정"
                                aria-label={`${app.title} 수정`}
                                onClick={() => setEditor({ mode: 'edit', app })}
                                disabled={busy}
                              >
                                <Icon name="edit" size={14} />
                              </button>
                              {status === 'active' ? (
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="보관 (공개 갤러리에서 숨기기)"
                                  aria-label={`${app.title} 보관`}
                                  onClick={() => void runStatus(app, 'archived')}
                                  disabled={busy}
                                >
                                  <Icon name="archive" size={14} />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="복원 (다시 공개)"
                                  aria-label={`${app.title} 복원`}
                                  onClick={() => void runStatus(app, 'active')}
                                  disabled={busy}
                                >
                                  <Icon name="restore" size={14} />
                                </button>
                              )}
                              <button
                                type="button"
                                className="icon-btn danger"
                                title="삭제"
                                aria-label={`${app.title} 삭제`}
                                onClick={() => askDelete(app)}
                                disabled={busy}
                              >
                                <Icon name="trash" size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="admin-board-foot">
              <span>
                총 {counts.all}개 · 활성 {counts.active} · 보관 {counts.archived}
              </span>
              <span className="admin-order-note" role="status" aria-live="polite">
                {orderBusy ? '순서를 저장하는 중…' : orderNote}
              </span>
              <span className="admin-hint">보관한 앱은 공개 갤러리에 보이지 않습니다 · 삭제는 되돌릴 수 없습니다</span>
            </div>
          </div>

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
          existingUrls={editor.mode === 'edit' ? existingUrls.filter((url) => url !== urlKey(editor.app.url)) : existingUrls}
          onClose={() => setEditor(null)}
          onSave={handleSave}
        />
      )}

      {confirm && <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />}
      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
    </>,
  );
}
