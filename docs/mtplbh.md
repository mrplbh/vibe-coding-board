# Supabase + Next.js + Prisma 6 실습 작업 정리

> 7일차 실습(`supabase-prisma-lab-for-students.md`)을 Claude Code와 함께 진행한 기록입니다.
> 비밀번호, 연결 문자열, API 키, 이메일 주소는 이 문서에 적지 않았습니다.

## 한눈에 보기

| 항목 | 내용 |
| :-- | :-- |
| Supabase 프로젝트 | `vibe-coding Project` (ref `gjqagpjlrvggcjgvkzud`) |
| 서버 위치 | `us-west-2` (미국 서부, 안내서의 서울과 다름) |
| 웹 프로젝트 위치 | `C:\클로드교육2\강의자료\7일차 강의자료\supabase-board` |
| 사용 기술 | Next.js 16.5.0, Prisma 6.19.3, Supabase(Postgres 17) |
| 개발 서버 | `http://localhost:3200` (3000번은 다른 프로젝트가 사용 중) |
| 현재 데이터 | 회원 10명 · 게시물 10개 · 댓글 12개 |

데이터가 흐르는 구조는 다음과 같습니다.

```text
Supabase (테이블 + RLS)  →  Prisma 6 (서버에서만 실행)  →  Next.js 화면
```

---

## 1. 12월 3일: 실습 0~9단계

### 0~2단계. 프로젝트와 커넥터 연결

- Supabase 프로젝트를 만들고, Claude 데스크톱 앱의 **Supabase 커넥터**를 연결했습니다.
- 로그인과 접근 허용(Authorize)은 수강생이 직접 했습니다.
- 연결 확인 결과, 상태는 `ACTIVE_HEALTHY`였고 테이블은 0개였습니다.

### 3단계. 테이블 3개 만들기 (마이그레이션 `create_members_posts_comments`)

| 테이블 | 컬럼 | 연결 |
| :-- | :-- | :-- |
| `members` | `id`, `email`(고유), `nickname`, `role`(`user`/`admin`, 기본 `user`), `created_at` | 없음 |
| `posts` | `id`, `member_id`, `title`, `content`, `created_at`, `updated_at` | 회원 |
| `comments` | `id`, `post_id`, `member_id`, `content`, `created_at` | 게시물, 회원 |

- **번호:** 모든 `id`는 `bigint generated always as identity`입니다.
- **함께 지우기:** 모든 외래키에 `on delete cascade`를 걸었습니다. 회원을 지우면 그 회원의 글과 댓글도 지워집니다.
- **인덱스:** 외래키 컬럼에 인덱스를 만들었습니다.
- **잠금장치:** 세 테이블 모두 RLS를 켜고, 정책은 만들지 않았습니다.

> **RLS를 켜고 정책을 비워 둔 이유**
> - 브라우저에 공개되는 키로는 데이터를 읽거나 쓸 수 없습니다.
> - 서버(Prisma)와 Supabase 대시보드는 더 높은 권한으로 접속하므로 데이터를 볼 수 있습니다.

### 4단계. 초기 데이터 넣기, 이후 5개씩 추가

- **처음:** 회원 4명(관리자 1명), 게시물 5개(공지 1개, 후기 4개), 댓글 7개를 넣었습니다.
- **수강생 요청으로 추가:** 회원, 게시물, 댓글을 **5개씩 더** 넣어서 9명 · 10개 · 12개가 되었습니다.
- **연결 방법:** `id` 번호를 직접 적지 않고, 회원은 이메일로, 게시물은 제목으로 찾아 연결했습니다.
- **가짜 데이터:** 이메일은 모두 `@example.com`을 썼습니다.

### 5단계. 확인 쿼리와 보안 점검

- 개수, 게시물별 글쓴이와 댓글 수, 첫 게시물의 댓글을 SELECT로 확인했습니다.
- 보안 점검에는 **RLS Enabled No Policy**(INFO) 안내만 나왔습니다. 서버 전용 구조라서 의도한 상태입니다.

### 6단계. Next.js + Prisma 6 프로젝트 구성

| 파일 | 역할 |
| :-- | :-- |
| `CLAUDE.md` | 작업 규칙(네이밍, 서버 전용 DB 접근, Prisma 6 유지, `.env.local` 출력 금지) |
| `prisma/schema.prisma` | 실제 테이블 구조를 그대로 옮긴 모델 (`Member`, `Post`, `Comment` + `@@map`/`@map`) |
| `prisma.config.ts` | Prisma CLI가 `.env.local`을 읽도록 설정 |
| `src/lib/prisma.ts` | Prisma 클라이언트 싱글톤 (`server-only`) |
| `src/lib/board.ts` | 게시물·댓글 조회 (`server-only`, bigint를 number로 변환) |
| `src/app/page.tsx` | 홈 화면 (`connection()` + `<Suspense>`, "불러오는 중…") |

- `prisma generate`, 타입 검사, 린트를 모두 통과했습니다.
- **보안 경고:** `npm audit`에서 Prisma CLI 쪽 high 경고가 4건 나왔습니다. 자동 수정은 Prisma 7로 올리는 방식이라 적용하지 않았습니다.

### 7단계. `.env.local` 입력과 형식 점검

수강생이 값을 직접 입력했고, Claude는 **값을 출력하지 않는 스크립트**로 형식만 점검했습니다.

| 항목 | `DATABASE_URL` | `DIRECT_URL` |
| :-- | :-- | :-- |
| 사용자 | `postgres.<ref>` | `postgres.<ref>` |
| 호스트 | `…pooler.supabase.com` | `…pooler.supabase.com` |
| 포트 | `6543` | `5432` |
| 옵션 | `?pgbouncer=true` | 없음 |

**입력하면서 겪은 문제**
- `DIRECT_URL`을 비워 둔 채 저장했습니다.
- 두 줄의 포트를 똑같이 바꿨습니다.
- `?pgbouncer=true`를 빠뜨리거나, `??`처럼 물음표를 두 번 넣었습니다.
- 대부분은 **저장(Ctrl + S)을 하지 않아서** 생긴 문제였습니다.

### 8단계. 화면 확인

- 홈 화면에 "회원 9명 · 게시물 10개 · 댓글 12개", 카드 10개, 댓글 12개가 보였습니다.
- 서버와 브라우저 모두 오류가 없었습니다.

### 9단계. 마무리

- 실습 파일을 `C:\클로드교육2\강의자료\7일차 강의자료`로 옮겼습니다.

---

## 2. 12월 6일: 새 폴더에서 다시 점검

### 1~5단계 다시 확인 (조회만)

- 커넥터는 그대로 연결되어 있었고, 실습 테이블 3개와 데이터도 그대로였습니다.
- **실습 밖에서 생긴 테이블 `vibe-coding-org`를 발견했습니다.**
  - 데이터 0행, RLS 켜짐 상태입니다.
  - 실습 테이블과 겹치지 않아서 건드리지 않았습니다.
  - 이름의 `-`는 실습 네이밍 규칙(`snake_case`)과 다릅니다.

### 6단계. 새 폴더의 프로젝트 점검

같은 날 저녁, 다른 작업에서 기능이 추가되어 있었습니다. 원래 화면 코드는 `supabase-board-src-백업-20261206` 폴더에 백업되어 있습니다.

| 기능 | 화면 |
| :-- | :-- |
| 회원가입 · 로그인 · 로그아웃 (Supabase Auth) | `/signup`, `/login`, `/auth/callback` |
| 글쓰기 | `/posts/new` |
| 글 수정 · 삭제 (작성자 또는 관리자만, 서버에서 다시 확인) | `/posts/[id]/edit`, 삭제 버튼 |
| 목록 순서 | 최신 글이 위 |

**규칙 점검 결과**
- 데이터 읽기와 쓰기는 서버의 Prisma로만 합니다.
- Supabase 공개 키(publishable key)는 **로그인에만** 씁니다.

**막혔던 점과 해결**
- **증상:** `prisma generate`가 `EPERM` 오류로 실패했습니다.
- **원인:** 이 프로젝트의 개발 서버(3200번)가 켜져 있어서 Prisma 엔진 파일이 잠겨 있었습니다.
- **해결:** 수강생 동의를 받아 서버를 끈 뒤 다시 실행했고 통과했습니다.

### 7단계. `.env.local` 다시 점검

새 폴더의 `.env.local`은 **다른 Supabase 프로젝트**를 가리키고 있었습니다.

| 항목 | 처리 |
| :-- | :-- |
| `DATABASE_URL` | 수강생이 이 프로젝트 값으로 다시 입력 → 통과 |
| `NEXT_PUBLIC_SUPABASE_URL` | 수강생 동의를 받아 Claude가 커넥터에서 받아 입력 → 통과 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_` 키를 위와 같은 방법으로 입력 → 통과 (비밀 키 아님) |
| `DIRECT_URL` | **아직 다른 프로젝트를 가리킴** (아래 "남은 일" 참고) |

### 8단계. 화면 확인 (3200번 포트)

- 목록 화면에 이 프로젝트의 데이터가 정상으로 보였습니다.
- 로그인과 회원가입 화면도 열리는 것을 확인했습니다.
- 수강생이 직접 회원가입을 해서 회원이 10명이 되었습니다. 아직 **가입 확인 메일**의 링크를 누르지 않아서 로그인은 되지 않는 상태입니다.

### 흰색 테마와 상단 메뉴 수정

- **테마:** 이미 흰색 테마(`color-scheme: light`)였습니다. 컴퓨터가 다크 모드여도 흰 배경으로 보이는 것을 확인했습니다.
- **상단 메뉴:** 좁은 화면에서 깨지던 부분을 `src/components/header.module.css`에서 고쳤습니다.
  - 버튼 글자가 줄바꿈되지 않게 했습니다(`white-space: nowrap`).
  - 메뉴가 줄어들지 않게 했습니다(`flex-shrink: 0`).
  - 로고가 단어 단위로 줄바꿈되게 했습니다(`word-break: keep-all`).
  - 폭 360px 이하에서는 여백과 글자 크기를 줄였습니다.
- **검사:** 타입 검사와 린트를 통과했습니다.

---

## 3. 남은 일

1. **`DIRECT_URL`을 이 프로젝트 값으로 고치기**
   - 지금 상태로 테이블 구조를 바꾸는 Prisma 명령을 실행하면 **다른 프로젝트가 바뀔 수 있습니다.**
   - `DATABASE_URL` 값을 복사한 뒤, 포트를 `5432`로 바꾸고 `?pgbouncer=true`를 지웁니다.
2. **가입 확인 메일의 링크 누르기**
   - 링크를 누른 뒤 `/login`에서 로그인합니다.
   - 그다음 글 등록, 수정, 삭제를 직접 해 봅니다.
3. **확인 메일 링크가 3000번의 다른 프로젝트로 열릴 때**
   - Supabase **Authentication → URL Configuration → Redirect URLs**에 `http://localhost:3200/**`를 추가합니다.
4. **`vibe-coding-org` 테이블 정리**
   - 필요 없다면 대시보드에서 직접 지웁니다.
5. **보안 경고 다시 점검**
   - 인터넷에 공개하기 전에 `npm audit` 경고 4건을 다시 확인합니다.
   - `npm audit fix --force`는 Prisma를 7로 올리므로 실행하지 않습니다.

## 4. 기억할 점

- **`.env.local`:** 비밀번호가 들어 있으므로 git에 올리거나 다른 사람과 공유하지 않습니다(`.gitignore`의 `.env*`).
- **비밀번호가 노출되었을 때:** **Project Settings → Database → Reset database password**에서 바꿉니다.
- **공개 키와 비밀 키:** `sb_publishable_` 키는 공개해도 됩니다. `sb_secret_` 키는 절대 `NEXT_PUBLIC_…`에 넣지 않습니다.
- **개발 서버:** 켜져 있는 동안에는 같은 네트워크에 있는 사람도 화면을 열 수 있습니다.
- **Prisma 6 유지:** `prisma migrate`와 `prisma db push`는 필요할 때만 직접 요청해서 실행합니다.
