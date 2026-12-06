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
