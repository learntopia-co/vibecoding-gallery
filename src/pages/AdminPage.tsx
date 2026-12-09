import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { useAuth } from '../lib/auth';
import { adminEmails, isSupabaseConfigured } from '../lib/supabase';
import {
  createApp,
  deleteApp,
  fetchAllApps,
  insertMissingApps,
  setAppPreviewMode,
  setAppStatus,
  updateApp,
  updateAppOrder,
  type AppDraft,
} from '../lib/appsApi';
import { parseImport, toExportJson, urlKey } from '../lib/storage';
import { displayUrl } from '../lib/preview';
import {
  CATEGORY_HINT,
  CATEGORY_LABEL,
  CATEGORY_ORDER,
  hasHtmlDoc,
  STATUS_LABEL,
  appHref,
  previewModeOf,
  statusOf,
  type AppStatus,
  type Category,
  type PreviewMode,
  type WebApp,
} from '../types';
import { Icon } from '../components/Icon';
import logoSquare from '../assets/brand/learntopia-logo-square.svg';
import { AppFormModal } from '../components/AppFormModal';
import { ConfirmDialog, type ConfirmState } from '../components/ConfirmDialog';
import { PreviewModal } from '../components/PreviewModal';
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

/** 활성 탭에서 섹션을 나누는 순서 — 비즈니스 → HTML → 라이프 */
/** sort_order 오름차순, 같으면 만든 날짜 순 — 서버 정렬과 같은 규칙. */
function bySortOrder(a: WebApp, b: WebApp): number {
  const left = a.sortOrder ?? Number.POSITIVE_INFINITY;
  const right = b.sortOrder ?? Number.POSITIVE_INFINITY;
  if (left !== right) return left - right;
  return (a.createdAt ?? '').localeCompare(b.createdAt ?? '');
}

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
  /**
   * 저장 전 잠깐 보여 줄 모드. 저장된 값(preview_mode)이 기본이고,
   * 토글을 누른 즉시 화면을 바꿔 두었다가 PATCH 결과에 따라 확정/되돌린다.
   */
  const [previewModes, setPreviewModes] = useState<Record<string, PreviewMode>>({});
  /** 모달 안에서만 쓰는 자동 폴백 — 저장된 설정은 건드리지 않는다. */
  const [fallbackModes, setFallbackModes] = useState<Record<string, PreviewMode>>({});
  const [previewId, setPreviewId] = useState<string | null>(null);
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

  /** 활성 탭 — 카테고리별로 나누어 보여 준다. */
  const activeSections = useMemo(() => {
    const build = (category: Category) =>
      records.filter((app) => statusOf(app) === 'active' && app.category === category).sort(bySortOrder);
    const sections = {} as Record<Category, WebApp[]>;
    for (const category of CATEGORY_ORDER) sections[category] = build(category);
    return sections;
  }, [records]);

  const activeTotal = CATEGORY_ORDER.reduce((total, category) => total + activeSections[category].length, 0);

  const previewApp = previewId ? records.find((app) => app.id === previewId) ?? null : null;

  /** 이 앱의 미리보기 모드 — 저장된 값(공개 화면과 같은 값)이 기본 */
  const previewModeFor = (app: WebApp): PreviewMode => previewModes[app.id] ?? previewModeOf(app);

  /** 모달은 자동 폴백까지 반영한 모드로 보여 준다(표의 버튼은 저장된 값 그대로). */
  const modalModeFor = (app: WebApp): PreviewMode => fallbackModes[app.id] ?? previewModeFor(app);

  const clearFallback = (appId: string) => {
    setFallbackModes((previous) => {
      if (!(appId in previous)) return previous;
      const next = { ...previous };
      delete next[appId];
      return next;
    });
  };

  /**
   * 미리보기 모드 선택을 public.apps.preview_mode 에 바로 저장한다.
   * '스크린샷'을 고르면 공개 갤러리 카드·크게 보기가 라이브 iframe 없이 스크린샷으로 그려진다.
   */
  const changePreviewMode = async (app: WebApp, mode: PreviewMode) => {
    const previousStored = previewModeOf(app);
    clearFallback(app.id);
    if (previousStored === mode) {
      setPreviewModes((previous) => ({ ...previous, [app.id]: mode }));
      return;
    }
    setPreviewModes((previous) => ({ ...previous, [app.id]: mode }));
    try {
      await setAppPreviewMode(app.id, mode);
      setRecords((previous) => previous.map((item) => (item.id === app.id ? { ...item, previewMode: mode } : item)));
      pushToast(
        mode === 'screenshot'
          ? `‘${app.title}’을(를) 스크린샷으로 표시합니다 — 공개 화면에도 바로 반영됩니다`
          : `‘${app.title}’을(를) 라이브로 표시합니다 — 공개 화면에도 바로 반영됩니다`,
      );
    } catch (error) {
      setPreviewModes((previous) => ({ ...previous, [app.id]: previousStored }));
      pushToast(
        `미리보기 방식을 저장하지 못했습니다. ${error instanceof Error ? error.message : ''}`.trim(),
        'error',
      );
    }
  };

  const nextSortOrder = useMemo(() => {
    const max = records.reduce((value, app) => Math.max(value, app.sortOrder ?? 0), 0);
    return max + 10;
  }, [records]);

  const existingUrls = useMemo(
    () => records.filter((app) => app.url).map((app) => urlKey(app.url as string)),
    [records],
  );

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

  /**
   * 활성 탭의 카테고리 섹션 안에서 순서를 바꾼다.
   * 같은 섹션의 이웃 앱과 sort_order 값만 맞바꾸므로 다른 앱의 순서는 건드리지 않는다.
   * sort_order 가 비어 있는 행이 끼어 있으면 전체를 10, 20, 30… 으로 다시 매긴다.
   */
  const moveAppInSection = async (app: WebApp, direction: 'up' | 'down') => {
    if (orderBusy) return;
    const list = activeSections[app.category];
    const index = list.findIndex((item) => item.id === app.id);
    const step = direction === 'up' ? -1 : 1;
    const neighbour = list[index + step];
    if (index < 0 || !neighbour) return;

    const snapshot = records;
    const label = CATEGORY_LABEL[app.category];
    const newPosition = index + step + 1;
    const from = app.sortOrder;
    const to = neighbour.sortOrder;

    let changes: { id: string; sortOrder: number }[] = [];
    let nextRecords: WebApp[] = records;

    if (typeof from === 'number' && typeof to === 'number' && from !== to) {
      changes = [
        { id: app.id, sortOrder: to },
        { id: neighbour.id, sortOrder: from },
      ];
      nextRecords = records.map((item) => {
        if (item.id === app.id) return { ...item, sortOrder: to };
        if (item.id === neighbour.id) return { ...item, sortOrder: from };
        return item;
      });
    } else {
      // 두 항목의 자리를 맞바꾼 뒤 전체 순서를 10, 20, 30… 으로 정리한다.
      // (sort_order 가 비어 있거나 두 행의 값이 같을 때)
      const ordered = [...records]
        .sort((a, b) => {
          const left = statusOf(a) === 'active' ? 0 : 1;
          const right = statusOf(b) === 'active' ? 0 : 1;
          return left - right || bySortOrder(a, b);
        })
        .map((item) => ({ ...item }));
      const at = ordered.findIndex((item) => item.id === app.id);
      const other = ordered.findIndex((item) => item.id === neighbour.id);
      if (at < 0 || other < 0) return;
      [ordered[at], ordered[other]] = [ordered[other], ordered[at]];
      const numbered = ordered.map((item, position) => ({ ...item, sortOrder: (position + 1) * 10 }));
      const before = new Map(records.map((item) => [item.id, item.sortOrder ?? null]));
      changes = numbered
        .filter((item) => (before.get(item.id) ?? null) !== item.sortOrder)
        .map((item) => ({ id: item.id, sortOrder: item.sortOrder as number }));
      nextRecords = numbered;
    }

    if (changes.length === 0) return;

    setOrderNote('');
    setRecords(nextRecords);
    setOrderBusy(true);
    try {
      await updateAppOrder(changes);
      await load(true);
      setOrderNote(`‘${app.title}’을(를) ${label} 목록 ${newPosition}번째로 옮겼습니다.`);
    } catch (error) {
      setRecords(snapshot);
      pushToast(`순서를 저장하지 못했습니다. ${error instanceof Error ? error.message : ''}`.trim(), 'error');
    } finally {
      setOrderBusy(false);
    }
  };

  /**
   * '맨 위' / '맨 아래' — 해당 목록(섹션 또는 현재 탭)의 처음/끝으로 옮긴다.
   * 목록 안의 행 자리 순서만 새로 배열하고 sort_order 를 10, 20, 30… 으로 다시 매겨
   * 값이 겹치지 않게 한다. 실패하면 화면을 원래 순서로 되돌린다.
   */
  const moveAppToEdge = async (app: WebApp, edge: 'top' | 'bottom', section?: Category) => {
    if (orderBusy) return;
    const list = section ? activeSections[section] : visible;
    const index = list.findIndex((item) => item.id === app.id);
    if (index < 0) return;
    if ((edge === 'top' && index === 0) || (edge === 'bottom' && index === list.length - 1)) return;

    const reordered = [...list];
    const [moving] = reordered.splice(index, 1);
    if (edge === 'top') reordered.unshift(moving);
    else reordered.push(moving);

    // records 를 활성 → 보관, sort_order 순으로 정렬한 뒤 옮길 목록의 자리만 새 순서로 채운다.
    const ordered = [...records].sort((a, b) => {
      const left = statusOf(a) === 'active' ? 0 : 1;
      const right = statusOf(b) === 'active' ? 0 : 1;
      return left - right || bySortOrder(a, b);
    });
    const inList = new Set(list.map((item) => item.id));
    const queue = [...reordered];
    const next = ordered.map((item) => (inList.has(item.id) ? (queue.shift() as WebApp) : item));
    const numbered = next.map((item, position) => ({ ...item, sortOrder: (position + 1) * 10 }));

    const before = new Map(records.map((item) => [item.id, item.sortOrder ?? null]));
    const changes = numbered
      .filter((item) => (before.get(item.id) ?? null) !== item.sortOrder)
      .map((item) => ({ id: item.id, sortOrder: item.sortOrder as number }));
    if (changes.length === 0) return;

    const snapshot = records;
    const label = section ? `${CATEGORY_LABEL[section]} 목록` : filter === 'archived' ? '보관 목록' : '전체 목록';
    setOrderNote('');
    setRecords(numbered);
    setOrderBusy(true);
    try {
      await updateAppOrder(changes);
      await load(true);
      setOrderNote(
        `‘${app.title}’을(를) ${label} ${edge === 'top' ? '맨 위' : '맨 아래'}로 옮겼습니다. 공개 갤러리에도 같은 순서로 보입니다.`,
      );
    } catch (error) {
      setRecords(snapshot);
      pushToast(`순서를 저장하지 못했습니다. ${error instanceof Error ? error.message : ''}`.trim(), 'error');
    } finally {
      setOrderBusy(false);
    }
  };

  /** 활성 탭의 카테고리 섹션 표 + 다른 탭의 단일 표가 함께 쓰는 표 렌더러. */
  const renderList = (list: WebApp[], section?: Category) => {
    const move = section ? moveAppInSection : moveApp;
    return (
      <div className="admin-table-wrap">
        <table className="admin-table" data-admin-section={section ?? 'all'}>
          <thead>
            <tr>
              <th scope="col" className="col-no">#</th>
              <th scope="col">앱</th>
              <th scope="col" className="col-cat">카테고리</th>
              <th scope="col" className="col-preview">미리보기</th>
              <th scope="col" className="col-order">순서</th>
              <th scope="col" className="col-status">상태</th>
              <th scope="col" className="col-date">수정일</th>
              <th scope="col" className="col-actions">관리</th>
            </tr>
          </thead>
          <tbody>
            {list.map((app, index) => {
              const status = statusOf(app);
              const busy = pendingId === app.id;
              const mode = previewModeFor(app);
              return (
                <tr key={app.id} data-app-id={app.id} data-status={status} data-category={app.category}>
                  <td className="col-no mono">{String(index + 1).padStart(2, '0')}</td>
                  <td>
                    <div className="admin-app">
                      <strong>{app.title}</strong>
                      <span className="admin-app-meta">
                        {app.engine && <span className="badge engine">{app.engine}</span>}
                        <a
                          href={appHref(app)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={app.url ?? '업로드한 HTML 문서 (/view)'}
                        >
                          <Icon name={app.url ? 'link' : 'monitor'} size={10} />
                          {app.url ? displayUrl(app.url) : '내장 HTML · /view'}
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
                  <td className="col-preview">
                    <div className="admin-preview-cell">
                      {hasHtmlDoc(app) ? (
                        <span className="mode-switch admin-mode is-html" title="업로드한 HTML 문서를 그대로 미리보기로 그립니다">
                          <Icon name="monitor" size={11} />
                          <span className="mode-label">HTML</span>
                        </span>
                      ) : (
                        <div className="mode-switch admin-mode" role="group" aria-label={`${app.title} 미리보기 모드`}>
                          <button
                            type="button"
                            aria-pressed={mode === 'live'}
                            title="라이브로 표시 (공개 화면에 바로 반영)"
                            onClick={() => void changePreviewMode(app, 'live')}
                            disabled={busy}
                          >
                            <Icon name="monitor" size={11} />
                            <span className="mode-label">라이브</span>
                          </button>
                          <button
                            type="button"
                            aria-pressed={mode === 'screenshot'}
                            title="스크린샷으로 표시 (공개 화면에 바로 반영)"
                            onClick={() => void changePreviewMode(app, 'screenshot')}
                            disabled={busy}
                          >
                            <Icon name="image" size={11} />
                            <span className="mode-label">스크린샷</span>
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        className="icon-btn preview-open"
                        title="이 모드로 미리보기 확인"
                        aria-label={`${app.title} 미리보기 확인`}
                        onClick={() => {
                          clearFallback(app.id);
                          setPreviewId(app.id);
                        }}
                        disabled={busy}
                      >
                        <Icon name="expand" size={14} />
                      </button>
                    </div>
                  </td>
                  <td className="col-order">
                    <div className="order-cell">
                      <span className="order-value mono" title={`sort_order ${app.sortOrder ?? '없음'}`}>
                        {app.sortOrder ?? '—'}
                      </span>
                      <span className="order-move">
                        <button
                          type="button"
                          className="order-btn edge"
                          title={section ? `${CATEGORY_LABEL[section]} 목록 맨 위로` : '목록 맨 위로'}
                          aria-label={`${app.title} 맨 위로 이동`}
                          onClick={() => void moveAppToEdge(app, 'top', section)}
                          disabled={orderBusy || index === 0}
                        >
                          <Icon name="toTop" size={13} strokeWidth={2} />
                        </button>
                        <button
                          type="button"
                          className="order-btn"
                          title={section ? `${CATEGORY_LABEL[section]} 목록에서 위로 이동` : '위로 이동'}
                          aria-label={`${app.title} 위로 이동`}
                          onClick={() => void move(app, 'up')}
                          disabled={orderBusy || index === 0}
                        >
                          <Icon name="arrowUp" size={13} />
                        </button>
                        <button
                          type="button"
                          className="order-btn"
                          title={section ? `${CATEGORY_LABEL[section]} 목록에서 아래로 이동` : '아래로 이동'}
                          aria-label={`${app.title} 아래로 이동`}
                          onClick={() => void move(app, 'down')}
                          disabled={orderBusy || index === list.length - 1}
                        >
                          <Icon name="arrowDown" size={13} />
                        </button>
                        <button
                          type="button"
                          className="order-btn edge"
                          title={section ? `${CATEGORY_LABEL[section]} 목록 맨 아래로` : '목록 맨 아래로'}
                          aria-label={`${app.title} 맨 아래로 이동`}
                          onClick={() => void moveAppToEdge(app, 'bottom', section)}
                          disabled={orderBusy || index === list.length - 1}
                        >
                          <Icon name="toBottom" size={13} strokeWidth={2} />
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
    );
  };

  const askDelete = (app: WebApp) => {    setConfirm({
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
        url: app.url ?? '',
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
              <img className="brand-mark-img" src={logoSquare} alt="" width={36} height={36} />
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
            <img className="footer-logo" src={logoSquare} alt="" width={15} height={15} aria-hidden="true" />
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
                앱을 추가·수정하거나 보관·삭제할 수 있습니다. 활성 탭은 비즈니스·HTML·라이프 세 목록으로 나뉘고,
                각 목록의 맨 위·위로·아래로·맨 아래 버튼으로 그 안에서 순서를 바꾸면 공개 갤러리에 바로 반영됩니다.
                HTML 파일을 올린 앱은 카드 미리보기가 그 문서로 그려지고, 주소가 없으면 연결링크가 /view/… 로 열립니다.
                미리보기 열에서 <strong>스크린샷</strong>을 고르면 공개 화면도 라이브 없이 스크린샷으로 보입니다.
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
            ) : filter === 'active' ? (
              activeTotal === 0 ? (
                <div className="admin-empty">
                  <strong>표시할 앱이 없습니다</strong>
                  <p>새 웹앱을 추가하면 목록에 나타납니다.</p>
                  <button type="button" className="btn btn-primary" onClick={() => setEditor({ mode: 'add' })}>
                    <Icon name="plus" size={15} />
                    새 웹앱 추가
                  </button>
                </div>
              ) : (
                <div className="admin-groups">
                  {CATEGORY_ORDER.map((category) => (
                    <section
                      key={category}
                      className="admin-group"
                      data-admin-group={category}
                      aria-labelledby={`admin-group-${category}`}
                    >
                      <div className="admin-group-head">
                        <h2 className="admin-group-title" id={`admin-group-${category}`}>
                          {CATEGORY_LABEL[category]}
                          <span className="admin-group-count" aria-label={`${activeSections[category].length}개`}>
                            {activeSections[category].length}
                          </span>
                        </h2>
                        <p className="admin-group-hint">
                          {CATEGORY_HINT[category]} · 순서는 이 목록 안에서만 바뀝니다
                        </p>
                      </div>
                      {activeSections[category].length === 0 ? (
                        <p className="admin-group-empty">
                          {CATEGORY_LABEL[category]} 카테고리에 활성 앱이 아직 없습니다.
                        </p>
                      ) : (
                        renderList(activeSections[category], category)
                      )}
                    </section>
                  ))}
                </div>
              )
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
              renderList(visible)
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
          existingUrls={
            editor.mode === 'edit'
              ? existingUrls.filter((url) => url !== (editor.app.url ? urlKey(editor.app.url) : ''))
              : existingUrls
          }
          onClose={() => setEditor(null)}
          onSave={handleSave}
        />
      )}

      {confirm && <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />}
      {previewApp && (
        <PreviewModal
          app={previewApp}
          mode={modalModeFor(previewApp)}
          admin
          onModeChange={(appId, mode) => {
            const target = records.find((item) => item.id === appId);
            if (target) void changePreviewMode(target, mode);
          }}
          onFallback={(appId) => {
            // 자동 폴백은 저장하지 않는다 — 저장된 설정은 관리자가 고른 값 그대로 둔다.
            setFallbackModes((previous) => (previous[appId] === 'screenshot' ? previous : { ...previous, [appId]: 'screenshot' }));
          }}
          onClose={() => setPreviewId(null)}
        />
      )}
      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
    </>,
  );
}
