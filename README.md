This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## 로그 보는 법

규칙 전체는 `CLAUDE.md`의 "로깅 규칙" 절에 있습니다.

- **형식**: 로그 한 줄이 JSON 하나입니다. 주요 필드는 `level`, `side`(server·client), `event`(예: `post.create`, `comment.create.reject`), `requestId`, `actorId`(회원 id), `path`, `durationMs`, `meta`, `error`입니다.
- **어디서 보나**: 로컬은 `npm run dev`를 실행한 터미널(서버 로그)과 브라우저 개발자 도구 콘솔(클라이언트 로그)입니다. 브라우저의 warn·error 로그는 `/api/logs`로 서버에도 보내져 서버 로그에 `"side":"client"`로 함께 남습니다.
- **레벨 바꾸기**: 서버는 `LOG_LEVEL`, 브라우저는 `NEXT_PUBLIC_LOG_LEVEL` 환경변수(`debug`·`info`·`warn`·`error`)로 정합니다. 값이 없으면 운영은 `info`, 개발은 `debug`부터 남깁니다. 운영에서 바꾸면 재배포해야 적용되고, `NEXT_PUBLIC_LOG_LEVEL`은 빌드할 때 코드에 들어가므로 특히 재배포가 필요합니다. 조사가 끝나면 원래대로 되돌립니다.
- **운영 로그 검색**: Vercel 대시보드 → `vibe-coding-board-3sqi` → Logs에서 Request ID나 `"event":"post.create"` 같은 문자열로 검색합니다. 사용자 화면의 "(요청 번호: …)"와 API 오류 응답의 `requestId`가 Logs의 Request ID와 같습니다.
- **보관 기간**: Vercel Hobby 요금제는 런타임 로그를 1시간만 보관합니다.
