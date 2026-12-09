import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

/** Storage 업로드·공개 주소 조립에 쓰는 프로젝트 주소와 anon 키. */
export const supabaseUrl = rawUrl;
export const supabaseAnonKey = rawKey;

/** URL·키가 모두 있어야 실제 백엔드에 붙는다. 없으면 시드 폴백으로만 동작한다. */
export const isSupabaseConfigured = Boolean(
  rawUrl && rawKey && /^https?:\/\//i.test(rawUrl) && !rawUrl.includes('YOUR-PROJECT'),
);

function createSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  try {
    return createClient(rawUrl, rawKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
      global: {
        headers: { 'x-application-name': 'ltpa-apps-gallery' },
      },
    });
  } catch {
    return null;
  }
}

export const supabase = createSupabaseClient();

const DEFAULT_ADMIN_EMAILS = 'learntopiaco@gmail.com';

/** 관리자 이메일 목록(VITE_ADMIN_EMAILS). 클라이언트 판별은 편의용이고 최종 방어선은 RLS다. */
export const adminEmails: string[] = (import.meta.env.VITE_ADMIN_EMAILS || DEFAULT_ADMIN_EMAILS)
  .split(',')
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return adminEmails.includes(email.trim().toLowerCase());
}

/** 관리자 화면이 돌아올 주소. Supabase Auth의 Redirect URL 허용 목록에 이 주소가 있어야 한다.
 *  도메인이 바뀌어도(예: ltpa-apps.vercel.app) 그 사이트에서 계산되므로 고정 주소가 필요 없다. */
export const adminRedirectUrl = `${window.location.origin}/admin`;
