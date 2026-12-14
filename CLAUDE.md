@AGENTS.md

# 작업 규칙

## 네이밍 규칙

- DB 테이블명은 영문 소문자 복수형 `snake_case`를 쓴다 (`members`, `posts`, `comments`).
- DB 컬럼명은 영문 소문자 `snake_case`를 쓴다 (`member_id`, `created_at`).
- Prisma 모델명은 단수형 `PascalCase`, 필드명은 `camelCase`를 쓰고, `@@map`과 `@map`으로 DB 이름에 연결한다.

## DB 접근

- DB 접근은 서버 코드에서만 한다. DB를 다루는 파일은 `server-only` 패키지로 막는다.
- 브라우저용 공개 키로 데이터를 조회하지 않고, RLS 공개 정책도 만들지 않는다.

## Prisma

- Prisma는 6 버전을 유지한다.
- `prisma migrate`와 `prisma db push`는 수강생이 요청할 때만 실행한다.

## 비밀 정보

- `.env.local`의 내용은 어떤 방식으로도 출력하지 않는다.

## 로깅 규칙 (클라이언트 · 서버 공통)

좋은 로그는 나중에 문제가 생겼을 때 로그만 보고 무슨 일이 있었는지 알 수 있는 로그입니다. 기능을 새로 만들거나 고칠 때 아래 규칙에 맞춰 로그도 함께 넣습니다.

- 서버 로거: `src/lib/logger.server.ts` (서버 전용. 클라이언트 번들에 들어가지 않게 막습니다)
- 클라이언트 로거: `src/lib/logger.client.ts`
- 두 로거가 함께 쓰는 타입과 형식: `src/lib/log-format.ts`

### 1. 형식: 한 줄 JSON

- `console.log("...")`를 직접 쓰지 않고 위 로거를 씁니다.
- 로그 한 줄에 JSON 하나를 남깁니다. 사람이 읽을 수 있고, `"actorId":42`처럼 검색·필터링할 수 있고, AI에게 붙여 넣어도 정확히 해석됩니다.

```json
{"timestamp":"2026-12-11T09:00:00.000Z","level":"warn","side":"client","event":"upload.file.reject","requestId":"8vwbv-1796991975784-b3b1e2167985","actorId":42,"path":"/posts/new","meta":{"kind":"image","fileName":"a.png","contentType":"image/png","sizeBytes":12582912,"limitBytes":10485760,"reason":"too_large"}}
```

| 필드 | 내용 |
|---|---|
| `timestamp` | ISO 8601 UTC 문자열 (`new Date().toISOString()`) |
| `level` | `"debug"`, `"info"`, `"warn"`, `"error"` |
| `side` | `"server"` 또는 `"client"` (로그가 생긴 곳) |
| `event` | `도메인.대상.동작` 형식의 소문자 이름. 결과 접미사는 아래 3번 |
| `requestId` | 한 요청을 묶는 id. 아래 8번 |
| `actorId` | 로그인한 사용자 id(이 프로젝트의 id 형식 그대로: 숫자(`members.id`)), 비로그인이면 `null` |
| `path` | 페이지 경로나 API 경로. 쿼리스트링은 넣지 않습니다 |
| `durationMs` | (선택) 처리 시간. 서버 작업의 끝 로그와 실패 로그에 넣습니다 |
| `meta` | (선택) 대상 id, 개수, 크기, 종류, `reason` 같은 맥락. 값은 문자열·숫자·불리언·`null`만 씁니다 |
| `error` | (예외를 잡았을 때) `{ name, message, code, stack }`. `code`는 DB·라이브러리 오류 코드가 있을 때만, `stack`은 서버 로그에만 넣습니다 |

### 2. 로그 레벨

| 레벨 | 언제 | 예 |
|---|---|---|
| `error` | 실제로 실패했고 사람이 봐야 하는 것 | catch로 잡은 예외, DB·외부 서비스 호출 실패, 5xx 응답, 지우지 못하고 남은 업로드 파일 |
| `warn` | 동작은 했지만 이상한 것, 정책상 거부한 것 | 권한 없음, 입력 검증 실패, 중복 요청, 이미 처리된 대상, 느린 DB 쿼리, 재시도 발생, 기본값으로 대체, 서버가 실패를 돌려준 클라이언트 동작 |
| `info` | 주요 이벤트의 성공 | 가입, 로그인, 로그아웃, 글·댓글 작성·수정·삭제, 좋아요, 신고, 관리자 처리, 업로드 완료 |
| `debug` | 개발 중에만 필요한 상세 값 | DB·외부 호출 직전의 입력 요약, 조회 조건 |

- 출력 기준은 서버 `LOG_LEVEL`, 클라이언트 `NEXT_PUBLIC_LOG_LEVEL` 환경변수로 정합니다. 값이 없으면 운영(`NODE_ENV=production`)은 `info` 이상, 개발은 `debug` 이상을 남깁니다.
- 운영에서 문제를 조사할 때만 배포 환경의 환경변수로 `debug`를 켜고, 조사가 끝나면 끕니다. 환경변수는 바꾼 뒤 재배포해야 적용되고, `NEXT_PUBLIC_LOG_LEVEL`은 빌드할 때 코드에 들어가므로 특히 재배포가 필요합니다.

### 3. 이벤트 이름

- 성공은 `comment.create`(info)처럼 씁니다.
- 정책·검증 때문에 거부했으면 `.reject`를 붙이고(warn), `meta.reason`에 짧은 영어 snake_case 코드를 넣습니다. 예: `login_required`, `not_owner`, `too_long`, `duplicate`.
- 예외는 성공과 같은 이름에 level만 `error`로 남깁니다. 예: `comment.create` + `error`.
- 클라이언트의 사용자 동작은 `.click`, `.submit`을 붙이고(info), 서버가 실패를 돌려준 경우는 `.fail`을 붙입니다(warn).
- 이미 쓰고 있는 이벤트 이름은 바꾸지 않습니다.

### 4. 로그를 남기는 위치

- **경계 지점**: Server Action, Route Handler 같은 서버 진입점은 결과를 한 번 남깁니다(성공 info, 거부 warn, 예외 error). 끝 로그에는 `durationMs`를 넣습니다.
- **외부 호출**: DB 트랜잭션, 파일 저장소, 외부 API 호출은 호출 직전에 입력 요약을 debug로 남기고, 실패하면 error로 남깁니다.
- **분기점**: 대상이 없음, 이미 처리됨, 권한 없음, 기본값으로 대체처럼 예상 밖 경로로 빠질 때 warn과 `reason`을 남깁니다.
- **에러를 잡는 곳**: 모든 catch에서 기록합니다. Next.js의 `redirect()`, `notFound()`는 내부 오류를 던지므로, 이 둘을 부를 수 있는 try의 catch는 첫 줄에서 `unstable_rethrow(error)`를 부른 뒤 기록합니다.
- **처리되지 않은 오류**: 서버는 `instrumentation`의 `onRequestError`, 화면은 `error.tsx`와 `global-error.tsx`, 브라우저는 `window`의 `error`·`unhandledrejection` 이벤트에서 기록합니다.
- **남기지 않는 곳**: 반복문 안, 컴포넌트 렌더링 본문(렌더링할 때마다 찍힙니다), 단순 조회 페이지의 매 요청. 반복 처리는 끝난 뒤 개수로 한 번만 남깁니다.

### 5. 맥락: 누가, 어떤 입력으로, 왜

- **누가, 어떤 요청에서**: `actorId`, `requestId`, `path`
- **어떤 입력으로**: 대상 id(`postId`, `commentId` 등), 길이·개수·크기(`titleLength`, `contentLength`, `fileCount`, `sizeBytes`), 종류(`category`, `contentType`, `kind`), 한도(`limitBytes`)
- **왜 실패했는지**: `meta.reason` 코드와 `error`(`name`, `message`, `code`, `stack`)
- 나쁨: `{"event":"upload.fail"}`
- 좋음: 위 1번의 예시처럼 누가(`actorId`), 어떤 요청(`requestId`, `path`), 어떤 파일(`fileName`, `contentType`, `sizeBytes`), 왜(`reason`, `limitBytes`)가 모두 들어 있는 로그

### 6. 민감한 정보를 남기지 않는다

- **절대 남기지 않는 값**: 비밀번호와 비밀번호 해시, 세션 쿠키·JWT·액세스 토큰·리프레시 토큰, 세션 서명 키, DB 접속 문자열, API 키, 서비스 키(예: Supabase service role key), 파일 저장소 토큰, 주민등록번호, 카드번호
- **필요한 만큼만 남기는 값**: 이메일은 `maskEmail()`로 `h***@example.com`처럼 가립니다. 글·댓글 본문, 신고 사유 설명, 검색어는 길이만 남깁니다. 파일 이름은 100자까지만 남깁니다.
- **통째로 찍지 않는 것**: 요청 본문(`formData`, `request.json()` 결과), 사용자 객체, 세션, 오류 객체 전체, DB 쿼리 인자. `meta`가 객체·배열을 받지 못하게 타입으로 막아 두었으니, 필요한 값만 골라 넣습니다.

### 7. 에러를 삼키지 않는다

- 에러를 잡았으면 반드시 로그를 남기고, 사용자에게 보여 줄 메시지는 따로 만듭니다.
- 로그는 상세하게(`error.name`, `message`, `code`, `stack`), 사용자 화면에는 안전하고 간단하게(`처리하지 못했습니다. 잠시 후 다시 시도해 주세요. (요청 번호: …)`) 보여 줍니다. 내부 `stack`이나 DB 오류 원문은 화면·API 응답에 내보내지 않습니다.
- 5xx API 응답 JSON에는 `requestId`를 함께 넣어, 사용자가 알려 준 요청 번호로 로그를 찾을 수 있게 합니다.
- 로그인 실패처럼 이유를 화면에 자세히 알리면 안 되는 경우에도 로그에는 실제 이유(`unknown_email`, `wrong_password`)를 남깁니다.

### 8. 한 요청을 따라갈 수 있다

- **서버**: 서버 진입점은 시작할 때 `createRequestLogger()`로 로거를 하나 만들고, 그 요청 안에서는 이 로거만 씁니다. 이 로거는 `requestId`, `actorId`, `path`, 시작 시각을 묶어 두고 `durationMs`를 계산합니다. 다른 서버 함수가 로그를 남겨야 하면 로거를 인자로 넘겨받습니다.
- **requestId 정하는 법**: Vercel에서는 요청마다 붙는 `x-vercel-id` 헤더에서 마지막 `::` 뒤의 값을 씁니다. 이 값은 Vercel 대시보드 Logs의 Request ID와 같아서 그대로 검색할 수 있습니다. 그 밖의 환경에서는 `x-request-id` 헤더가 있으면 그 값을, 없으면(로컬 개발 포함) `crypto.randomUUID()`를 씁니다. `onRequestError`도 같은 방법으로 요청 헤더에서 꺼냅니다.
- **클라이언트 → 서버**: 클라이언트의 warn·error 로그는 `navigator.sendBeacon("/api/logs")`로 서버에 보내 서버 로그에도 남깁니다. info·debug는 브라우저 콘솔에만 남깁니다.
- **`/api/logs`가 확인하는 것**: level은 warn·error만, 한 번에 10건 이하, 본문 8KB 이하, event 형식 검사, meta는 원시 값만(문자열은 200자에서 자름). `actorId`는 클라이언트가 보낸 값을 쓰지 않고 서버가 로그인 정보에서 정합니다. 클라이언트는 같은 event와 reason을 10초 안에 다시 보내지 않습니다.
- **운영 로그 보기**: Vercel 대시보드 → `vibe-coding-board-3sqi` → Logs (Hobby 요금제는 1시간 보관)에서 Request ID나 `"event":"comment.create"` 같은 문자열로 검색합니다.
