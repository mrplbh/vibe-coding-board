"use client";

import { useEffect } from "react";
import { clientLog } from "@/lib/logger.client";
import "./globals.css";

// 최상위 레이아웃까지 실패했을 때 보여 주는 안내. html·body를 직접 그린다.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest =
    typeof error === "object" && error !== null && "digest" in error ? String((error as { digest: unknown }).digest) : null;

  useEffect(() => {
    clientLog.error("ui.render.fail", error, {
      digest,
      message: error instanceof Error ? error.message : String(error),
      global: true,
    });
  }, [error, digest]);

  return (
    <html lang="ko">
      <body>
        <main style={{ maxWidth: 520, margin: "80px auto", padding: "0 20px" }}>
          <title>문제가 생겼어요 | 바이브코딩 게시판</title>
          <h1>문제가 생겼어요</h1>
          <p style={{ margin: "12px 0 20px", color: "var(--muted)" }}>
            처리하지 못했습니다. 잠시 후 다시 시도해 주세요.
            {digest && ` (오류 번호: ${digest})`}
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ padding: "10px 16px", border: "none", borderRadius: 8, background: "var(--accent)", color: "#fff", fontWeight: 600, cursor: "pointer" }}
          >
            다시 시도
          </button>
        </main>
      </body>
    </html>
  );
}
