"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import styles from "@/app/admin/admin.module.css";
import { clientLog } from "@/lib/logger.client";

// 운영자 신고 처리 버튼. /api/admin/reports/:id 를 호출한다.
export default function ReportHandleButtons({ reportId }: { reportId: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function handle(action: "resolve" | "dismiss") {
    const message =
      action === "resolve"
        ? "글을 숨기고 신고를 처리 완료할까요? 이 글의 다른 대기 신고도 함께 처리돼요."
        : "이 신고를 반려할까요? 글은 그대로 남아요.";
    if (!window.confirm(message)) return;
    const event = `admin.report.${action}`;
    clientLog.info(`${event}.click`, { reportId });
    startTransition(async () => {
      try {
        const res = await fetch(`/api/admin/reports/${reportId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          clientLog.warn(`${event}.fail`, { reportId, status: res.status, requestId: data?.requestId ?? null });
          window.alert(data?.error ?? "처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
        }
      } catch (error) {
        clientLog.error(`${event}.fail`, error, { reportId });
        window.alert("처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
      }
      router.refresh();
    });
  }

  return (
    <div className={styles.buttonRow}>
      <button type="button" disabled={pending} onClick={() => handle("resolve")} className={`${styles.toggle} ${styles.hide}`}>
        {pending ? "처리 중…" : "숨김 + 처리 완료"}
      </button>
      <button type="button" disabled={pending} onClick={() => handle("dismiss")} className={styles.toggle}>
        반려
      </button>
    </div>
  );
}
