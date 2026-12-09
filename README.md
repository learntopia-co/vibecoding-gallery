# 런토피아 웹앱 갤러리 (ltpa-apps-gallery)

런토피아가 만들어 온 웹앱을 한 화면에서 훑어보는 갤러리입니다.
Vite + React + TypeScript, 데이터는 **Supabase**에 저장하고, 편집은 **Google 로그인 관리자 페이지(`/admin`)** 에서 합니다.

- 한글 이름: **런토피아 웹앱 갤러리**
- 영문 이름: **LTPA Apps Gallery**
- 배포 주소: `https://ltpa-apps.vercel.app` (이전 주소 `vibecoding-gallery-ten.vercel.app`)

## 기능

- **한 화면 갤러리** — 반응형 카드 그리드(데스크톱 3열 / 모바일 1열), 카드마다 번호·카테고리 배지·만든 도구 배지·4:3 미리보기·제목·설명·주소·열기 버튼
  - 만든 도구 배지(`Pickle, Github, Vercel` 처럼 긴 이름 포함)는 **절대 잘리지 않습니다.** 폭이 모자라면 배지가 다음 줄로 내려가고, 그래도 길면 배지 안에서 줄바꿈해 전체 이름을 보여 줍니다(데스크톱·모바일 공통).
- **카테고리 필터** — `전체` / `비즈니스`(인디고) / `라이프`(민트) 탭과 개수 배지, 히어로의 컬렉션 요약 패널(분포 바 + 클릭 필터)
- **검색** — 제목·설명·주소·만든 도구를 한 번에 검색. `⌘K` / `Ctrl+K` 또는 `/` 로 검색창 포커스
- **4:3 미리보기 — 기본값이 라이브(iframe 임베드)**
  - 카드 상단의 `스크린샷` / `라이브` 토글로 언제든 직접 바꿀 수 있습니다.
  - 라이브 iframe이 **4초 안에 열리지 않으면** 자동으로 스크린샷(`thum.io`)으로 바꾸고, 카드에 `라이브 미리보기가 막혀 스크린샷으로 표시` 안내를 붙입니다.
  - 같은 출처의 iframe이 비어 있으면(내용 없음)에도 스크린샷으로 바꿉니다.
  - `X-Frame-Options`·CSP `frame-ancestors` 로 임베드를 거부하는 사이트는 브라우저가 오류 페이지를 그리며 `load` 이벤트가 정상 발생해 클라이언트에서 자동 판별이 불가능합니다. 이 경우 흰 화면이 보이면 `스크린샷` 탭을 눌러 주세요.
  - 확대 보기 모달도 같은 규칙으로 동작합니다(모달 머리에도 카테고리·만든 도구 배지).
- **Google 로그인 관리자 페이지 (`/admin`)**
  - Supabase Auth 의 Google OAuth 로 로그인, `window.location.pathname` 기반 라우팅(Vercel rewrite 는 `vercel.json`)
  - `VITE_ADMIN_EMAILS` 목록에 없는 계정은 “관리자 권한이 없습니다” + 로그아웃
  - 앱 목록 표(활성 / 보관 / 전체 필터), 행마다 **수정 · 보관(복원) · 삭제**
  - **목록 순서 바꾸기** — 표의 `순서` 열에 있는 **↑ / ↓ 버튼**으로 행을 위아래로 옮깁니다. 순서를 바꾸면 `public.apps.sort_order` 가 `10, 20, 30…` 으로 다시 매겨져 Supabase 에 **PATCH 로 즉시 저장**되고, 공개 갤러리도 같은 순서(`sort_order` 오름차순)로 보입니다. 저장 중에는 버튼이 잠기고 “순서를 저장하는 중…” 이 표시되며, 실패하면 원래 순서로 되돌리고 오류 토스트를 띄웁니다. 버튼은 키보드(Tab → Enter/Space)로도 동작하고 모바일에서는 세로로 쌓여 좁은 화면에서도 누를 수 있습니다.
  - 새 웹앱 추가(주소·제목·카테고리·설명·만든 도구), 수정 저장, 삭제 확인 다이얼로그
  - 저장·보관·삭제는 Supabase 에 반영하고 목록을 다시 읽어 갱신. RLS 로 거부되면 오류 토스트
  - JSON 내보내기(`ltpa-apps-gallery-YYYYMMDD.json`) / 가져오기(이미 있는 주소는 건너뛰고 새 항목만 추가)
- **기본 목록 폴백** — 환경변수가 없거나 DB 를 읽지 못하면 `src/data/seed.ts` 의 13개 목록으로 보여 주고 상단에 “기본 목록으로 표시 중” 배너(다시 시도 버튼)를 띄웁니다. 앱은 절대 깨지지 않습니다.
- **접근성** — 탭/라디오/모달 ARIA, 순서 변경 상태 `aria-live` 안내, ESC·배경 클릭 닫기, 포커스 복원, `prefers-reduced-motion` 대응

## 실행

```bash
export PATH=/workspace/.local/node/bin:$PATH
npm install
npm run dev      # 개발 서버 http://localhost:5173
npm run build    # tsc -b && vite build
npm run preview  # 빌드 결과 http://localhost:4173
```

환경변수 없이도 그대로 실행됩니다(시드 13개 + 폴백 배너). 관리자 기능만 설정이 필요합니다.

## 환경변수

`.env.example` 을 복사해 `.env.local`(또는 `.env`)로 쓰세요. **`.env` 는 커밋하지 않습니다.**

| 이름 | 필수 | 설명 |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | 관리자 기능 사용 시 | `https://<프로젝트ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | 관리자 기능 사용 시 | Supabase anon(public) 키 |
| `VITE_ADMIN_EMAILS` | 선택 | 관리자 이메일, 쉼표 구분. 기본값 `learntopiaco@gmail.com` |

사이트 주소를 코드에 넣지 않았습니다. 관리자 로그인 후 돌아올 주소는 `window.location.origin + '/admin'` 으로 계산하므로 `ltpa-apps.vercel.app` 이든 미리보기 도메인이든 그 사이트 주소로 자동 동작합니다. (Supabase 쪽 허용 목록에 그 주소가 들어 있어야 합니다 — 아래 참고)

## Supabase 설정

1. **테이블·RLS** — SQL Editor 에서 `supabase/schema.sql` 실행
   - `public.apps` (id uuid · title · url unique · category `business`|`life` · description · engine · status `active`|`archived` · sort_order · created_at · updated_at)
   - `public.admins` (RLS 판별용 이메일 목록) + `public.is_admin()` 함수
   - 정책: 공개는 `status='active'` 만 읽기, 추가·수정·삭제·전체 읽기는 관리자만 (`sort_order` 변경도 수정 권한)
   - `updated_at` 자동 갱신 트리거
2. **초기 13개 넣기(선택)** — `supabase/seed.sql` 실행 (`url` 기준 중복은 건너뜀)
3. **Google 로그인** — Authentication → Providers → Google 켜기
   - Google Cloud OAuth 클라이언트의 승인된 리디렉션 URI: `https://<프로젝트ref>.supabase.co/auth/v1/callback`
   - Supabase Authentication → URL Configuration
     - Site URL: `https://ltpa-apps.vercel.app`
     - Redirect URLs: `https://ltpa-apps.vercel.app/admin`, (필요 시) 이전/미리보기 주소의 `/admin`, 로컬은 `http://localhost:5173/admin`

## 배포 (Vercel)

`vercel.json` 이 `/admin` → `/index.html` 로 rewrite 합니다.

Vercel 프로젝트 → Settings → Environment Variables 에 아래 값을 넣고 재배포하세요.

| 변수 | 값 |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://<프로젝트ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | anon public 키 |
| `VITE_ADMIN_EMAILS` | `learntopiaco@gmail.com` (쉼표 구분, 여러 명 가능) |

Vite 는 빌드 시점에 값을 인라인하므로, 값을 바꾼 뒤에는 **Redeploy** 가 필요합니다.
프로젝트 이름을 `ltpa-apps` 로 바꾸면 주소가 `https://ltpa-apps.vercel.app` 이 됩니다. 주소가 바뀐 뒤에는 Supabase 의 Redirect URLs 에 새 `/admin` 주소를 추가해야 관리자 로그인이 돌아옵니다.

## 구조

```
src/
  App.tsx                   경로(/admin)로 화면 선택
  pages/GalleryPage.tsx     공개 갤러리 — 읽기·검색·필터·미리보기
  pages/AdminPage.tsx       관리자 — 로그인 게이트, 목록 표, 순서 변경(↑↓), 추가·수정·보관·삭제·JSON
  components/
    PreviewSurface.tsx      4:3 미리보기(라이브 기본, 4초 타임아웃 자동 폴백)
    PreviewModal.tsx        확대 보기
    AppCard.tsx             카드
    AppFormModal.tsx        추가·수정 폼 (Supabase 저장, 실패 시 인라인 오류)
    Header.tsx Hero.tsx Toolbar.tsx Modal.tsx ConfirmDialog.tsx Toast.tsx Icon.tsx
  lib/
    supabase.ts             클라이언트 생성, 관리자 이메일 판별, 동적 /admin redirect
    appsApi.ts              public.apps 읽기/쓰기, 순서 저장(updateAppOrder), 시드 폴백
    auth.ts                 useAuth — 세션 구독, Google 로그인/로그아웃
    storage.ts              주소 정규화, JSON 내보내기·가져오기
    preview.ts              스크린샷 URL·표시 주소·제목 제안
  data/seed.ts              기본 13개 (DB가 비었거나 연결 전일 때만 사용)
supabase/
  schema.sql                테이블·RLS·트리거·관리자 함수
  seed.sql                  초기 13개 insert
```
