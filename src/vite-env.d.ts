/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Supabase 프로젝트 URL (예: https://abcdefgh.supabase.co) */
  readonly VITE_SUPABASE_URL?: string;
  /** Supabase anon(public) 키 */
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** 관리자 이메일 목록 — 쉼표로 구분 */
  readonly VITE_ADMIN_EMAILS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
