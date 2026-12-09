import type { Category, WebApp } from '../types';
import { seedApps } from '../data/seed';

export const STORAGE_KEY = 'vibecoding-gallery:v1';

const STORAGE_VERSION = 5;

interface StoredPayload {
  version: number;
  apps: WebApp[];
}

class QuotaError extends Error {}

export function normalizeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed.replace(/^\/+/, '')}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname.includes('.')) return null;
    if (/\s/.test(parsed.hostname)) return null;
    const href = parsed.toString();
    return href.endsWith('/') && !parsed.search && !parsed.hash ? href.slice(0, -1) : href;
  } catch {
    return null;
  }
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `app-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isCategory(value: unknown): value is Category {
  return value === 'business' || value === 'life';
}

export function toWebApp(value: unknown): WebApp | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const url = typeof raw.url === 'string' ? normalizeUrl(raw.url) : null;
  const description = typeof raw.description === 'string' ? raw.description.trim() : '';
  if (!title || !url || !isCategory(raw.category)) return null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : newId();
  const engine = typeof raw.engine === 'string' && raw.engine.trim() ? raw.engine.trim().slice(0, 24) : undefined;
  return { id, title, url, category: raw.category, description, ...(engine ? { engine } : {}) };
}

export function loadApps(): WebApp[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedApps();
    const parsed: unknown = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : (parsed as { apps?: unknown } | null)?.apps;
    if (!Array.isArray(list)) return seedApps();
    const apps = dedupeByUrl(list.map(toWebApp).filter((app): app is WebApp => app !== null));
    const version = Array.isArray(parsed) ? 1 : Number((parsed as { version?: unknown } | null)?.version ?? 1);
    if (version >= STORAGE_VERSION) return apps;
    // 이전 버전 저장분: 사용자가 직접 추가·수정한 항목은 그대로 두고,
    // 새로 정리된 기본 목록(정규화한 주소 기준)을 뒤에 채워 넣는다.
    // 제목·설명은 유지하고, 비어 있는 '만든 도구'만 seed 값으로 채운다.
    const seeds = seedApps();
    const seedByUrl = new Map(seeds.map((seed) => [urlKey(seed.url), seed]));
    const known = new Set(apps.map((app) => urlKey(app.url)));
    const upgraded = apps.map((app) => {
      const seed = seedByUrl.get(urlKey(app.url));
      if (!seed || app.engine) return app;
      return seed.engine ? { ...app, engine: seed.engine } : app;
    });
    // 기본 목록 순서대로 정렬하고, 사용자가 직접 추가한 항목은 뒤에 둔다.
    const order = new Map(seeds.map((seed, index) => [urlKey(seed.url), index]));
    const ordered = [...upgraded].sort((a, b) => {
      const ai = order.get(urlKey(a.url)) ?? Number.MAX_SAFE_INTEGER;
      const bi = order.get(urlKey(b.url)) ?? Number.MAX_SAFE_INTEGER;
      return ai - bi;
    });
    return [...ordered, ...seeds.filter((seed) => !known.has(urlKey(seed.url)))];
  } catch {
    return seedApps();
  }
}

/** 같은 주소의 중복 카드를 하나로 줄인다. (예: 끝 슬래시만 다른 경우) */
function dedupeByUrl(apps: WebApp[]): WebApp[] {
  const seen = new Set<string>();
  const out: WebApp[] = [];
  for (const app of apps) {
    const key = urlKey(app.url);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(app);
  }
  return out;
}

function urlKey(url: string): string {
  return (normalizeUrl(url) ?? url).replace(/\/+$/, '').toLowerCase();
}

export function saveApps(apps: WebApp[]): void {
  try {
    const payload: StoredPayload = { version: STORAGE_VERSION, apps };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    throw new QuotaError('저장 공간이 가득 찼어요');
  }
}

export function toExportJson(apps: WebApp[]): string {
  const payload = {
    app: 'vibecoding-gallery',
    version: 1,
    exportedAt: new Date().toISOString(),
    apps,
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export interface ImportResult {
  apps: WebApp[];
  skipped: number;
}

export function parseImport(text: string): ImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { apps: [], skipped: 0 };
  }
  const list = Array.isArray(parsed) ? parsed : (parsed as { apps?: unknown } | null)?.apps;
  if (!Array.isArray(list)) return { apps: [], skipped: 0 };
  const apps: WebApp[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const item of list) {
    const app = toWebApp(item);
    if (!app || seen.has(app.url)) {
      skipped += 1;
      continue;
    }
    seen.add(app.url);
    apps.push(app);
  }
  return { apps, skipped };
}
