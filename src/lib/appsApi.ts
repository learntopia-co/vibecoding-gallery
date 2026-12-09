import { supabase } from './supabase';
import { seedApps } from '../data/seed';
import {
  isCategory,
  isPreviewMode,
  isStatus,
  type AppStatus,
  type Category,
  type PreviewMode,
  type WebApp,
} from '../types';
import { normalizeUrl, urlKey } from './storage';

/**
 * public.apps 테이블 접근 계층.
 * 스키마: id uuid · title text · url text null unique · category text('business'|'html'|'life')
 *        · description text · engine text null · html_content text null · status text('active'|'archived')
 *        · preview_mode text('live'|'screenshot') · sort_order int · created_at · updated_at
 *
 * url 은 비어 있을 수 있다 — 그때는 html_content(업로드한 단일 HTML 문서)로만 등록되고
 * 공개 화면의 연결링크는 `/view/{id}` 를 가리킨다.
 */

const TABLE = 'apps';
const FETCH_TIMEOUT_MS = 9000;
/** 만든 도구 배지는 줄바꿈으로 온전히 보여 주므로, 저장할 때 잘라 두는 길이도 넉넉히 둔다. */
const ENGINE_MAX = 48;
/** HTML 문서는 DB text 컬럼에 그대로 넣는다. 실손실을 막기 위해 넉넉한 상한만 둔다. */
export const HTML_MAX = 3_000_000;

export class AppDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AppDataError';
  }
}

export type AppSource = 'db' | 'seed';
export type SeedReason = 'unconfigured' | 'error' | 'empty';

export interface AppListResult {
  apps: WebApp[];
  source: AppSource;
  /** source가 'seed'일 때만 채워진다. */
  reason?: SeedReason;
  /** 콘솔·주석용 원문 메시지 */
  detail?: string;
}

export interface AppDraft {
  title: string;
  /** 빈 문자열이면 htmlContent 만으로 등록한다(url 은 null). */
  url: string;
  category: Category;
  description: string;
  engine?: string;
  /** 업로드한 HTML 문서. null/빈 값이면 HTML 을 지운다. */
  htmlContent?: string | null;
  /** 없으면 기존 값을 건드리지 않는다(새 앱은 DB 기본값 'live'). */
  previewMode?: PreviewMode;
}

function withTimeout<T>(thenable: PromiseLike<T>, ms = FETCH_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new AppDataError('서버 응답이 늦어 목록을 불러오지 못했습니다.')),
      ms,
    );
    thenable.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        window.clearTimeout(timer);
        reject(error instanceof Error ? error : new AppDataError('목록을 불러오지 못했습니다.'));
      },
    );
  });
}

function errorText(error: { message?: string; code?: string; details?: string | null } | null): string {
  if (!error) return '알 수 없는 오류';
  const code = error.code ? `[${error.code}] ` : '';
  return `${code}${error.message ?? '알 수 없는 오류'}`;
}

/** DB 행(또는 시드 항목)을 화면 모델로 바꾼다. 형식이 어긋난 행은 버린다. */
function toRecord(raw: unknown): WebApp | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  const title = typeof row.title === 'string' ? row.title.trim() : '';
  const url = typeof row.url === 'string' && row.url.trim() ? normalizeUrl(row.url) : null;
  const description = typeof row.description === 'string' ? row.description.trim() : '';
  const htmlContent =
    typeof row.html_content === 'string' && row.html_content.trim() ? row.html_content : null;
  // 주소도 HTML 문서도 없으면 보여 줄 것이 없다.
  if (!id || !title || (!url && !htmlContent) || !isCategory(row.category)) return null;

  const engine =
    typeof row.engine === 'string' && row.engine.trim() ? row.engine.trim().slice(0, ENGINE_MAX) : undefined;
  const status: AppStatus = isStatus(row.status) ? row.status : 'active';
  const previewMode: PreviewMode = isPreviewMode(row.preview_mode) ? row.preview_mode : 'live';
  const sortOrder = typeof row.sort_order === 'number' && Number.isFinite(row.sort_order) ? row.sort_order : null;
  const createdAt = typeof row.created_at === 'string' ? row.created_at : null;
  const updatedAt = typeof row.updated_at === 'string' ? row.updated_at : null;

  return {
    id,
    title,
    url,
    category: row.category,
    description,
    ...(engine ? { engine } : {}),
    htmlContent,
    status,
    previewMode,
    sortOrder,
    createdAt,
    updatedAt,
  };
}

function seedFallback(reason: SeedReason, detail?: string): AppListResult {
  return {
    apps: seedApps().map((app) => ({ ...app, status: app.status ?? 'active', previewMode: app.previewMode ?? 'live' })),
    source: 'seed',
    reason,
    detail,
  };
}

/** 공개 갤러리: status='active'만, sort_order → created_at 순. 로그인 없이 읽는다. */
export async function fetchActiveApps(): Promise<AppListResult> {
  if (!supabase) return seedFallback('unconfigured');
  try {
    const response = await withTimeout(
      supabase
        .from(TABLE)
        .select('*')
        .eq('status', 'active')
        .order('sort_order', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: true }),
    );
    if (response.error) {
      return seedFallback('error', errorText(response.error));
    }
    const apps = ((response.data ?? []) as unknown[])
      .map(toRecord)
      .filter((app): app is WebApp => app !== null);
    if (apps.length === 0) return seedFallback('empty');
    return { apps, source: 'db' };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return seedFallback('error', detail);
  }
}

/** `/view/{id}` 전용 뷰어 — 공개 정책상 보이는(활성) 앱 하나를 id로 읽는다. */
export async function fetchAppById(id: string): Promise<WebApp | null> {
  if (!supabase) return null;
  const response = await withTimeout(supabase.from(TABLE).select('*').eq('id', id).limit(1));
  if (response.error) throw new AppDataError(errorText(response.error));
  const row = ((response.data ?? []) as unknown[])[0];
  return toRecord(row);
}

/** 관리자: 보관 항목까지 전부 읽는다. 실패는 숨기지 않고 던진다. */
export async function fetchAllApps(): Promise<WebApp[]> {
  if (!supabase) throw new AppDataError('Supabase가 설정되지 않았습니다.');
  const response = await withTimeout(
    supabase
      .from(TABLE)
      .select('*')
      .order('status', { ascending: true })
      .order('sort_order', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true }),
  );
  if (response.error) throw new AppDataError(errorText(response.error));
  return ((response.data ?? []) as unknown[]).map(toRecord).filter((app): app is WebApp => app !== null);
}

function draftToRow(draft: AppDraft) {
  const rawUrl = draft.url.trim();
  const htmlContent = draft.htmlContent && draft.htmlContent.trim() ? draft.htmlContent : null;
  const url = rawUrl ? normalizeUrl(rawUrl) : null;
  if (rawUrl && !url) throw new AppDataError('주소 형식을 확인해 주세요.');
  if (!url && !htmlContent) throw new AppDataError('주소 또는 HTML 파일 중 하나는 있어야 합니다.');
  if (htmlContent && htmlContent.length > HTML_MAX) {
    throw new AppDataError('HTML 파일이 너무 큽니다. 3MB 이하 파일을 올려 주세요.');
  }
  return {
    title: draft.title.trim().slice(0, 60),
    url,
    category: draft.category,
    description: draft.description.trim().slice(0, 90),
    engine: draft.engine?.trim() ? draft.engine.trim().slice(0, ENGINE_MAX) : null,
    html_content: htmlContent,
    ...(draft.previewMode ? { preview_mode: draft.previewMode } : {}),
  };
}

/** 새 앱 — 목록 맨 끝 order 값 + 10으로 넣는다. */
export async function createApp(draft: AppDraft, sortOrder: number): Promise<WebApp> {
  if (!supabase) throw new AppDataError('Supabase가 설정되지 않았습니다.');
  const response = await withTimeout(
    supabase
      .from(TABLE)
      .insert({
        ...draftToRow(draft),
        status: 'active',
        preview_mode: draft.previewMode ?? 'live',
        sort_order: sortOrder,
      })
      .select('*')
      .single(),
  );
  if (response.error) throw new AppDataError(errorText(response.error));
  const app = toRecord(response.data);
  if (!app) throw new AppDataError('저장 결과를 읽지 못했습니다.');
  return app;
}

export async function updateApp(id: string, draft: AppDraft): Promise<WebApp> {
  if (!supabase) throw new AppDataError('Supabase가 설정되지 않았습니다.');
  const response = await withTimeout(
    supabase
      .from(TABLE)
      .update({ ...draftToRow(draft), updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('*')
      .single(),
  );
  if (response.error) throw new AppDataError(errorText(response.error));
  const app = toRecord(response.data);
  if (!app) throw new AppDataError('수정 결과를 읽지 못했습니다.');
  return app;
}

/**
 * 관리자: 목록 순서를 바꾼다. 바뀐 행만 sort_order 를 차례로 PATCH 하므로
 * REST 에는 행 수만큼의 PATCH 요청이 간다. 중간에 실패하면 던져서 화면이 되돌릴 수 있게 한다.
 */
export async function updateAppOrder(changes: { id: string; sortOrder: number }[]): Promise<void> {
  if (!supabase) throw new AppDataError('Supabase가 설정되지 않았습니다.');
  for (const change of changes) {
    if (!Number.isFinite(change.sortOrder)) continue;
    const response = await withTimeout(
      supabase.from(TABLE).update({ sort_order: change.sortOrder }).eq('id', change.id),
    );
    if (response.error) throw new AppDataError(errorText(response.error));
  }
}

/**
 * 관리자: 공개 화면 미리보기 방식을 바꾼다. '스크린샷'을 고르면 공개 카드·모달이
 * 라이브 iframe 없이 곧바로 스크린샷으로 그려진다. 바뀐 값만 PATCH 한다.
 */
export async function setAppPreviewMode(id: string, mode: PreviewMode): Promise<void> {
  if (!supabase) throw new AppDataError('Supabase가 설정되지 않았습니다.');
  const response = await withTimeout(
    supabase.from(TABLE).update({ preview_mode: mode }).eq('id', id),
  );
  if (response.error) throw new AppDataError(errorText(response.error));
}

export async function setAppStatus(id: string, status: AppStatus): Promise<void> {
  if (!supabase) throw new AppDataError('Supabase가 설정되지 않았습니다.');
  const response = await withTimeout(
    supabase.from(TABLE).update({ status, updated_at: new Date().toISOString() }).eq('id', id),
  );
  if (response.error) throw new AppDataError(errorText(response.error));
}

export async function deleteApp(id: string): Promise<void> {
  if (!supabase) throw new AppDataError('Supabase가 설정되지 않았습니다.');
  const response = await withTimeout(supabase.from(TABLE).delete().eq('id', id));
  if (response.error) throw new AppDataError(errorText(response.error));
}

/** JSON 가져오기 — 이미 있는 주소는 건너뛰고 새 항목만 넣는다. */
export async function insertMissingApps(drafts: AppDraft[], startOrder: number, existingApps: WebApp[]) {
  if (!supabase) throw new AppDataError('Supabase가 설정되지 않았습니다.');
  const known = new Set(existingApps.filter((app) => app.url).map((app) => urlKey(app.url as string)));
  const fresh: AppDraft[] = [];
  let skipped = 0;
  for (const draft of drafts) {
    const key = urlKey(draft.url);
    if (known.has(key)) {
      skipped += 1;
      continue;
    }
    known.add(key);
    fresh.push(draft);
  }
  if (fresh.length === 0) return { inserted: 0, skipped };

  const rows = fresh.map((draft, index) => ({
    ...draftToRow(draft),
    status: 'active' as const,
    sort_order: startOrder + index * 10,
  }));
  const response = await withTimeout(supabase.from(TABLE).insert(rows).select('id'));
  if (response.error) throw new AppDataError(errorText(response.error));
  return { inserted: rows.length, skipped };
}
