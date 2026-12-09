-- 런토피아 웹앱 갤러리 — 초기 13개 목록 (seed.ts 와 같은 내용)
-- supabase/schema.sql 을 먼저 실행한 뒤 SQL Editor 에서 실행하세요.
-- 이미 있는 주소(url)는 건너뜁니다.

insert into public.apps (title, url, category, description, engine, status, sort_order)
values
  ('팀리더 리더십 역량 검사', 'https://learntopia-co.github.io/teamleader/', 'business', '관리자·육성자 리더십 역량 진단 (GitHub Pages 배포)', 'Gemini Canvas', 'active', 10),
  ('팀리더 리더십 역량 검사', 'http://ver0-4-849142632994.us-west1.run.app/', 'business', '관리자·육성자 리더십 역량 진단 (Cloud Run 배포)', 'AI Studio', 'active', 20),
  ('팀리더 리더십 역량 검사', 'https://teamleader-ltpa.vercel.app', 'business', '관리자·육성자 리더십 역량 진단 (Vercel 배포)', 'Vercel', 'active', 30),
  ('팀리더 검사 컴포넌트', 'https://teamleader-component.vercel.app', 'business', '리더십 역량 검사 모듈', null, 'active', 40),
  ('영화로 보는 리더십 성격 유형 검사', 'https://learntopia-co.github.io/movieleadership/', 'business', 'MBTI & Movie 성격 유형 검사 · 리더십 코칭', 'Gemini Canvas', 'active', 50),
  ('MBTI & Movie 성격 유형 검사', 'https://mbti-849142632994.asia-east1.run.app/', 'business', 'MBTI & Movie 성격 유형 검사 (Cloud Run 배포)', 'Apps Script', 'active', 60),
  ('경력의 닻 직업가치관 검사', 'https://learntopia-co.github.io/careeranchor/', 'business', '직장인 경력개발 · 경력의 닻 진단', 'Gemini Canvas', 'active', 70),
  ('팔로워십 역량 자가 검사', 'https://learntopia-co.github.io/followership/', 'business', '직장인 팔로워십 역량 자가 진단', 'Gemini Canvas', 'active', 80),
  ('실시간 Q&A 데모', 'https://service-4-190039339770.us-west1.run.app/', 'business', '강의용 실시간 질문 게시판 데모', 'Apps Script', 'active', 90),
  ('바이브 보안 점검', 'https://vibe-security-check.vercel.app/', 'business', '내 앱 URL 넣고 취약점 확인하기', 'Claude', 'active', 100),
  ('A4 서류 스캔 & PDF', 'https://a4-scanner.vercel.app', 'business', '종이 서류 4점 자동 감지 · A4 PDF 저장/공유', null, 'active', 110),
  ('성탄절 카드 메이커', 'https://christmas-card-app-tau.vercel.app', 'life', '4가지 테마 · 사진 비율 맞춤 성탄절 카드 PNG 생성', null, 'active', 120),
  ('아침 뉴스 브리핑', 'https://service-727818467324.us-west1.run.app/', 'life', 'AI 뉴스 클리퍼 · 모닝 브리프', 'AI Studio', 'active', 130)
on conflict (url) do nothing;
