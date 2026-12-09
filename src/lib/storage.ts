import type { WebApp } from '../types';
import { isCategory } from '../types';

/**
 * DB에 붙기 전 갤러리(localStorage)에서 쓰던 순수 함수들.
 * 지금은 주소 정규화와 JSON 백업(내보내기·가져오기)에만 쓴다.
 */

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

/** 같은 주소를 가리키는지 비교할 때 쓰는 키. */
export function urlKey(url: string): string {
  return (normalizeUrl(url) ?? url).replace(/\/+$/, '').toLowerCase();
}

export function toWebApp(value: unknown): WebApp | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const url = typeof raw.url === 'string' ? normalizeUrl(raw.url) : null;
  const description = typeof raw.description === 'string' ? raw.description.trim() : '';
  if (!title || !url || !isCategory(raw.category)) return null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : newId();
  const engine = typeof raw.engine === 'string' && raw.engine.trim() ? raw.engine.trim().slice(0, 48) : undefined;
  return { id, title, url, category: raw.category, description, ...(engine ? { engine } : {}) };
}

export function toExportJson(apps: WebApp[]): string {
  const payload = {
    app: 'ltpa-apps-gallery',
    version: 2,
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
    if (!app || !app.url || seen.has(urlKey(app.url))) {
      skipped += 1;
      continue;
    }
    seen.add(urlKey(app.url));
    apps.push(app);
  }
  return { apps, skipped };
}
