# 바이브코딩 갤러리 (vibecoding-gallery)

직접 만든 웹앱을 한 화면에서 훑어보는 개인 갤러리입니다.
Vite + React + TypeScript로 만들었고, 서버 없이 브라우저 안에서만 동작합니다.

## 기능

- **한 화면 갤러리** — 반응형 카드 그리드(데스크톱 3열 / 모바일 1열), 카드마다 번호·카테고리 배지·미리보기·제목·설명·주소·열기 버튼
- **카테고리 필터** — `전체` / `비즈니스`(인디고) / `라이프`(민트) 탭과 개수 배지, 히어로의 컬렉션 요약 패널(분포 바 + 클릭 필터)
- **검색** — 제목·설명·주소를 한 번에 검색. `⌘K` / `Ctrl+K` 또는 `/` 로 검색창 포커스
- **4:3 미리보기** — 모든 카드의 미리보기 프레임은 `aspect-ratio: 4 / 3` (Tailwind 표기로 `aspect-[4/3]`, 800×600). 계산된 비율 1.333 검증 완료
- **두 가지 미리보기 모드** — 카드 상단에서 `스크린샷` / `라이브` 전환
  - 스크린샷: `https://image.thum.io/get/width/800/crop/600/noanimate/{url}`
  - 라이브: 1280×960 iframe을 카드 폭에 맞춰 축소(`transform: scale`). 카드에서는 클릭이 모달로 전달되도록 실드를 덮고, 확대 모달에서는 사이트를 직접 조작할 수 있음
  - 이미지 로드 실패·빈 캡처(예: 카메라 권한이 필요한 앱)면 도메인 + 모노그램 폴백 UI
- **확대 보기** — 카드의 미리보기를 누르면 4:3 큰 화면 모달. 모드 전환·사이트 열기 지원
- **추가 / 수정 / 삭제** — URL·제목·카테고리·한 줄 설명 입력. 주소만 넣으면 제목 자동 제안, 중복 주소 검증, 삭제 시 `되돌리기` 토스트
- **영구 저장** — `localStorage` 키 `vibecoding-gallery:v1` (JSON)
- **백업** — JSON 내보내기 / 가져오기(형식 검증·중복 건너뛰기) / 기본값(시드 4개) 복원
- **접근성** — 탭/라디오/모달 ARIA, ESC·배경 클릭 닫기, 포커스 복원, `prefers-reduced-motion` 대응

## 실행

```bash
export PATH=/workspace/.local/node/bin:$PATH
npm install
npm run dev      # 개발 서버 http://localhost:5173
npm run build    # tsc -b && vite build  (에러 0)
npm run preview  # 빌드 결과 미리보기 http://localhost:4173
```

## 구조

```
src/
  App.tsx                 상태·필터·저장·모달 오케스트레이션
  types.ts                WebApp / Category / PreviewMode
  data/seed.ts            초기 4개 앱 (A4 스캔, 팀리더 검사 2종, 성탄절 카드)
  lib/preview.ts          스크린샷 URL·도메인·표시 주소·제목 제안
  lib/storage.ts          localStorage 로드/저장, URL 정규화, JSON 가져오기
  components/             Header, Hero, Toolbar, AppCard, PreviewSurface,
                          AppFormModal, PreviewModal, ConfirmDialog, Toast, Modal, Icon
  styles.css              디자인 토큰 + 전체 스타일 (Pretendard 가변 폰트 셀프호스트)
public/fonts/PretendardVariable.woff2
```

## 검증

`/workspace/.pw/verify-vibecoding-gallery.mjs` — 내장 정적 서버로 `dist/`를 띄운 뒤 Playwright(Chromium)로 데스크톱 1440×900·모바일 390×844에서 다음을 확인합니다.

- 콘솔 에러 0건, 페이지 에러 0건
- 카드 4개, 미리보기 비율 4:3, 폰트 로드
- 카테고리 필터(전체/비즈니스/라이프) 개수
- 검색 결과·빈 상태
- 추가 → localStorage 저장 → 새로고침 후 유지 → 수정 → 삭제/되돌리기
- 확대 모달 4:3, 스크린샷↔라이브 전환(iframe 존재)
- JSON 내보내기·가져오기·기본값 복원
- 키보드 단축키, 가로 오버플로 없음
- 스크린샷: `downloads/vibecoding-gallery-desktop.png`, `downloads/vibecoding-gallery-mobile.png`

```bash
export PATH=/workspace/.local/node/bin:$PATH
export LD_LIBRARY_PATH=/workspace/apt/root/usr/lib/x86_64-linux-gnu:/workspace/apt/root/lib/x86_64-linux-gnu
node /workspace/.pw/verify-vibecoding-gallery.mjs
```
