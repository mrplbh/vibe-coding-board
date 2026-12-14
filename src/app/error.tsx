"use client";

import { useEffect } from "react";
import { clientLog } from "@/lib/logger.client";
import styles from "@/components/form.module.css";

// 화면을 그리다 오류가 나면 보여 주는 안내. 내부 오류 내용은 보여 주지 않고 오류 번호(digest)만 알려 준다.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest =
    typeof error === "object" && error !== null && "digest" in error ? String((error as { digest: unknown }).digest) : null;

  useEffect(() => {
    clientLog.error("ui.render.fail", error, {
      digest,
      message: error instanceof Error ? error.message : String(error),
    });
  }, [error, digest]);

  return (
    <main className={styles.page}>
      <h1>문제가 생겼어요</h1>
      <p className={styles.lead}>
        처리하지 못했습니다. 잠시 후 다시 시도해 주세요.
        {digest && ` (오류 번호: ${digest})`}
      </p>
      <div className={styles.actions}>
        <button type="button" className={styles.primary} onClick={() => retry()}>
          다시 시도
        </button>
      </div>
    </main>
  );
}
