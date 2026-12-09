-- 런토피아 웹앱 갤러리 — Supabase 스키마 (참고용)
-- Supabase 대시보드 → SQL Editor 에서 그대로 실행해도 되고, 이미 만든 테이블이 있다면
-- 정책(policy) 부분만 골라 실행해도 됩니다. 여러 번 실행해도 안전하도록 작성했습니다.

-- ── 확장 ─────────────────────────────────────────────────────────────
create extension if not exists "pgcrypto";

-- ── 관리자 목록 ───────────────────────────────────────────────────────
-- RLS 판별에 쓰는 서버 쪽 목록입니다. 클라이언트의 VITE_ADMIN_EMAILS 와 같은 값을 넣어 두세요.
create table if not exists public.admins (
  email text primary key,
  created_at timestamptz not null default now()
);

insert into public.admins (email)
values ('learntopiaco@gmail.com')
on conflict (email) do nothing;

alter table public.admins enable row level security;
-- 정책을 두지 않는다 → anon/authenticated 는 직접 읽을 수 없고,
-- 아래 security definer 함수로만 판별한다.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.admins a
     where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ── 앱 테이블 ─────────────────────────────────────────────────────────
-- url 은 비어 있을 수 있습니다 — 업로드한 단일 HTML 문서(html_content 또는 html_storage_url)만으로도 등록됩니다.
--   · 카테고리: business(비즈니스) · html(HTML) · life(라이프), 이 순서로 보여 줍니다.
--   · url 이 없으면 공개 화면의 연결링크가 /view/{id} (HTML 전용 뷰어)를 가리킵니다.
create table if not exists public.apps (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  url         text unique,
  category    text not null check (category in ('business', 'html', 'life')),
  description text not null default '',
  engine      text,
  -- 업로드한 단일 HTML 문서 원문 (1MB 이하만 여기에, 없으면 null)
  html_content text,
  -- 1MB를 넘는 대용량 HTML의 Storage 공개 주소 (없으면 null)
  html_storage_url text,
  status      text not null default 'active' check (status in ('active', 'archived')),
  -- 공개 화면 미리보기 방식: live = 라이브 먼저(실패 시 스크린샷), screenshot = 항상 스크린샷
  preview_mode text not null default 'live' check (preview_mode in ('live', 'screenshot')),
  sort_order  int  not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 이미 만든 테이블에도 같은 컬럼을 더한다(여러 번 실행해도 안전).
alter table public.apps
  add column if not exists preview_mode text not null default 'live'
  check (preview_mode in ('live', 'screenshot'));
alter table public.apps
  add column if not exists html_content text;
-- 1MB를 넘는 HTML은 html-docs 버킷에 올리고 그 공개 주소만 남긴다.
alter table public.apps
  add column if not exists html_storage_url text;
-- HTML 파일만 등록할 수 있도록 url 의 NOT NULL 을 푼다 (unique 는 유지 — null 은 여러 행 허용).
alter table public.apps
  alter column url drop not null;
-- 카테고리 제한에 html 을 더한다.
alter table public.apps
  drop constraint if exists apps_category_check;
alter table public.apps
  add constraint apps_category_check check (category in ('business', 'html', 'life'));

create index if not exists apps_active_order_idx on public.apps (status, sort_order, created_at);

-- updated_at 자동 갱신
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists apps_set_updated_at on public.apps;
create trigger apps_set_updated_at
  before update on public.apps
  for each row
  execute function public.set_updated_at();

-- ── RLS ───────────────────────────────────────────────────────────────
alter table public.apps enable row level security;

drop policy if exists "apps: 공개 읽기(활성)" on public.apps;
create policy "apps: 공개 읽기(활성)"
  on public.apps
  for select
  to anon, authenticated
  using (status = 'active');

drop policy if exists "apps: 관리자 전체 읽기" on public.apps;
create policy "apps: 관리자 전체 읽기"
  on public.apps
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "apps: 관리자 추가" on public.apps;
create policy "apps: 관리자 추가"
  on public.apps
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "apps: 관리자 수정" on public.apps;
create policy "apps: 관리자 수정"
  on public.apps
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "apps: 관리자 삭제" on public.apps;
create policy "apps: 관리자 삭제"
  on public.apps
  for delete
  to authenticated
  using (public.is_admin());

-- ── Storage: 대용량 HTML 문서 ─────────────────────────────────────────
-- 단일 HTML 파일을 50MB까지 담는 공개 버킷입니다(웹앱 갤러리 · HTML 카테고리).
-- 1MB를 넘는 문서는 이 버킷에 올리고, public.apps.html_storage_url 에 공개 주소만 남깁니다.
-- 읽기는 누구나(공개 버킷), 쓰기·수정·삭제는 관리자만 할 수 있습니다.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'html-docs', 'html-docs', true, 52428800,
  array['text/html', 'application/xhtml+xml', 'text/plain']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 52428800,
      allowed_mime_types = array['text/html', 'application/xhtml+xml', 'text/plain'];

drop policy if exists "html-docs: 공개 읽기" on storage.objects;
create policy "html-docs: 공개 읽기"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'html-docs');

drop policy if exists "html-docs: 관리자 추가" on storage.objects;
create policy "html-docs: 관리자 추가"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'html-docs' and public.is_admin());

drop policy if exists "html-docs: 관리자 수정" on storage.objects;
create policy "html-docs: 관리자 수정"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'html-docs' and public.is_admin())
  with check (bucket_id = 'html-docs' and public.is_admin());

drop policy if exists "html-docs: 관리자 삭제" on storage.objects;
create policy "html-docs: 관리자 삭제"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'html-docs' and public.is_admin());
