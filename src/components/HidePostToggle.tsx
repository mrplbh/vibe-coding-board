"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import styles from "@/app/admin/admin.module.css";
import { clientLog } from "@/lib/logger.client";

// 관리자 화면의 숨기기/되살리기 버튼. /api/admin/posts/:id 를 호출한다.
export default function HidePostToggle({ postId, hidden }: { postId: number; hidden: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function toggle() {
    const message = hidden ? "이 글을 되살릴까요?" : "이 글을 숨길까요? 일반 목록에서 사라져요.";
    if (!window.confirm(message)) return;
    const event = hidden ? "admin.post.restore" : "admin.post.hide";
    clientLog.info(`${event}.click`, { postId });
    startTransition(async () => {
      try {
        const res = await fetch(`/api/admin/posts/${postId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ hidden: !hidden }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          clientLog.warn(`${event}.fail`, { postId, status: res.status, requestId: data?.requestId ?? null });
          window.alert(data?.error ?? "처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
          return;
        }
        router.refresh();
      } catch (error) {
        clientLog.error(`${event}.fail`, error, { postId });
        window.alert("처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
      }
    });
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      className={`${styles.toggle} ${hidden ? styles.restore : styles.hide}`}
    >
      {pending ? "처리 중…" : hidden ? "되살리기" : "숨기기"}
    </button>
  );
}
