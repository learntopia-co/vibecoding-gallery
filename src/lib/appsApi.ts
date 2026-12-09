import { supabase, supabaseAnonKey, supabaseUrl } from './supabase';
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
 *        · html_storage_url text null · preview_mode text('live'|'screenshot') · sort_order int
 *        · created_at · updated_at
 *
 * url 은 비어 있을 수 있다 — 그때는 HTML 문서(html_content 또는 html_storage_url)로만 등록되고
 * 공개 화면의 연결링크는 `/view/{id}` 를 가리킨다.
 *
 * HTML 문서는 1MB까지는 DB text 컬럼(html_content)에 넣고, 그보다 크면 Supabase Storage
 * (`html-docs` 버킷)에 올린 뒤 공개 주소만 html_storage_url 에 둔다.
 */

const TABLE = 'apps';
const FETCH_TIMEOUT_MS = 9000;
const UPLOAD_TIMEOUT_MS = 60_000;
/** 만든 도구 배지는 줄바꿈으로 온전히 보여 주므로, 저장할 때 잘라 두는 길이도 넉넉히 둔다. */
const ENGINE_MAX = 48;
/** HTML 파일 상한 — Storage 버킷 file_size_limit(50MB)과 같은 값. */
export const HTML_MAX = 50 * 1024 * 1024;
/** 이 크기까지는 DB text 컬럼에 직접 넣고, 넘으면 Storage에 올린다. */
export const HTML_INLINE_MAX = 1024 * 1024;
/** 대용량 HTML을 담아 두는 공개 버킷 이름. */
export const HTML_STORAGE_BUCKET = 'html-docs';
/** 목록·뷰어·관리자가 함께 읽는 컬럼 목록 — 대용량 문서 주소(html_storage_url)까지 명시한다. */
const SELECT_COLUMNS =
  'id, title, url, category, description, engine, html_content, html_storage_url, status, preview_mode, sort_order, created_at, updated_at';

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
  /** 새로 올린 HTML 문서. null/빈 값이면 새 파일이 없는 것으로 본다. */
  htmlContent?: string | null;
  /**
   * 수정 시 유지할 기존 Storage 문서 주소. 새 파일을 올리지 않았고 지우지도 않았다면
   * 기존 htmlStorageUrl 을 그대로 넘겨 잃지 않게 한다. 없으면 HTML 을 지운다.
   */
  htmlStorageUrl?: string | null;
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
  const htmlStorageUrl =
    typeof row.html_storage_url === 'string' && row.html_storage_url.trim() ? row.html_storage_url.trim() : null;
  // 주소도 HTML 문서도 없으면 보여 줄 것이 없다.
  if (!id || !title || (!url && !htmlContent && !htmlStorageUrl) || !isCategory(row.category)) return null;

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
    htmlStorageUrl,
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
        .select(SELECT_COLUMNS)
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
  const response = await withTimeout(supabase.from(TABLE).select(SELECT_COLUMNS).eq('id', id).limit(1));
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
      .select(SELECT_COLUMNS)
      .order('status', { ascending: true })
      .order('sort_order', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true }),
  );
  if (response.error) throw new AppDataError(errorText(response.error));
  return ((response.data ?? []) as unknown[]).map(toRecord).filter((app): app is WebApp => app !== null);
}

/** Storage 객체 이름 — 주소가 겹치지 않도록 시각 + 무작위 값. */
function newObjectPath(): string {
  const random =
    (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 12) ||
    Math.random().toString(36).slice(2, 14);
  return `${Date.now()}-${random}.html`;
}

/** 공개 버킷 주소 — 받는 쪽(미리보기·뷰어)은 이 주소를 그대로 fetch 한다. */
export function htmlStoragePublicUrl(objectPath: string): string {
  return `${supabaseUrl}/storage/v1/object/public/${HTML_STORAGE_BUCKET}/${objectPath}`;
}

/**
 * 1MB를 넘는 HTML을 Supabase Storage 에 올리고 공개 주소를 돌려준다.
 * 버킷 정책상 쓰기는 관리자만 가능하므로, 로그인 세션의 access_token 을 그대로 쓴다.
 */
async function uploadHtmlToStorage(html: string): Promise<string> {
  if (!supabase || !supabaseUrl || !supabaseAnonKey) {
    throw new AppDataError('Supabase가 설정되지 않았습니다.');
  }
  const { data, error } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (error || !token) {
    throw new AppDataError('로그인 세션이 없어 대용량 HTML을 올릴 수 없습니다. 다시 로그인해 주세요.');
  }

  const objectPath = newObjectPath();
  let response: Response;
  try {
    response = await withTimeout(
      fetch(`${supabaseUrl}/storage/v1/object/${HTML_STORAGE_BUCKET}/${objectPath}`, {
        method: 'POST',
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'text/html; charset=utf-8',
        },
        body: html,
      }),
      UPLOAD_TIMEOUT_MS,
    );
  } catch (error) {
    const detail = error instanceof Error && error.message ? error.message : '업로드에 실패했습니다.';
    throw new AppDataError(`대용량 HTML을 Storage에 올리지 못했습니다. ${detail}`);
  }

  if (!response.ok) {
    let detail = '';
    try {
      detail = (await response.text()).slice(0, 200);
    } catch {
      /* 본문을 읽지 못해도 상태 코드로 알린다 */
    }
    throw new AppDataError(
      `대용량 HTML을 Storage에 올리지 못했습니다. (${response.status})${detail ? ` ${detail}` : ''}`,
    );
  }

  return htmlStoragePublicUrl(objectPath);
}

/**
 * HTML 문서를 어디에 둘지 정한다.
 *   · 새 파일이 1MB 이하 → html_content 에 직접, Storage 주소는 비운다.
 *   · 새 파일이 1MB 초과 → Storage 에 올리고 공개 주소만 남긴다.
 *   · 새 파일이 없으면 → 기존 Storage 주소를 그대로 유지(지우지도 않았다면), 없으면 HTML 없음.
 */
async function resolveHtml(draft: AppDraft): Promise<{ html_content: string | null; html_storage_url: string | null }> {
  const fresh = draft.htmlContent && draft.htmlContent.trim() ? draft.htmlContent : null;
  const kept = draft.htmlStorageUrl && draft.htmlStorageUrl.trim() ? draft.htmlStorageUrl.trim() : null;

  if (!fresh) return { html_content: null, html_storage_url: kept };
  if (fresh.length > HTML_MAX) {
    throw new AppDataError('HTML 파일이 너무 큽니다. 50MB 이하 파일을 올려 주세요.');
  }
  if (fresh.length <= HTML_INLINE_MAX) return { html_content: fresh, html_storage_url: null };

  const storageUrl = await uploadHtmlToStorage(fresh);
  return { html_content: null, html_storage_url: storageUrl };
}

async function draftToRow(draft: AppDraft) {
  const rawUrl = draft.url.trim();
  const url = rawUrl ? normalizeUrl(rawUrl) : null;
  if (rawUrl && !url) throw new AppDataError('주소 형식을 확인해 주세요.');
  const html = await resolveHtml(draft);
  if (!url && !html.html_content && !html.html_storage_url) {
    throw new AppDataError('주소 또는 HTML 파일 중 하나는 있어야 합니다.');
  }
  return {
    title: draft.title.trim().slice(0, 60),
    url,
    category: draft.category,
    description: draft.description.trim().slice(0, 90),
    engine: draft.engine?.trim() ? draft.engine.trim().slice(0, ENGINE_MAX) : null,
    html_content: html.html_content,
    html_storage_url: html.html_storage_url,
    ...(draft.previewMode ? { preview_mode: draft.previewMode } : {}),
  };
}

/** 새 앱 — 목록 맨 끝 order 값 + 10으로 넣는다. */
export async function createApp(draft: AppDraft, sortOrder: number): Promise<WebApp> {
  if (!supabase) throw new AppDataError('Supabase가 설정되지 않았습니다.');
  const row = await draftToRow(draft);
  const response = await withTimeout(
    supabase
      .from(TABLE)
      .insert({
        ...row,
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
  const row = await draftToRow(draft);
  const response = await withTimeout(
    supabase
      .from(TABLE)
      .update({ ...row, updated_at: new Date().toISOString() })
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

  // 대용량 HTML은 순서대로 하나씩 Storage에 올린다(한 요청에 몰아 보내지 않는다).
  const rows = [];
  for (const [index, draft] of fresh.entries()) {
    rows.push({
      ...(await draftToRow(draft)),
      status: 'active' as const,
      sort_order: startOrder + index * 10,
    });
  }
  const response = await withTimeout(supabase.from(TABLE).insert(rows).select('id'));
  if (response.error) throw new AppDataError(errorText(response.error));
  return { inserted: rows.length, skipped };
}
