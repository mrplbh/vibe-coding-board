"use client";

import { useActionState, useState } from "react";
import { reportPost } from "@/app/reports/actions";
import { initialFormState, type FormState } from "@/lib/form-state";
import { clientLog } from "@/lib/logger.client";
import { ALREADY_REPORTED, REPORT_DETAIL_MAX, REPORT_REASONS } from "@/lib/report-options";
import SubmitButton from "./SubmitButton";
import actionStyles from "./post-actions.module.css";
import styles from "./reports.module.css";

// 게시물 신고. 이미 신고한 글이면 "이미 접수된 신고입니다"만 보여 준다.
export default function ReportButton({ postId, reported }: { postId: number; reported: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(async (prev: FormState, formData: FormData) => {
    const reasonCode = String(formData.get("reason") ?? "") || null;
    clientLog.info("report.create.submit", { postId, reasonCode });
    const result = await reportPost(postId, prev, formData);
    if (result.error) clientLog.warn("report.create.fail", { postId, reasonCode, message: result.error });
    return result;
  }, initialFormState);

  if (state.message) return <p className={styles.notice} role="status">{state.message}</p>;
  if (reported || state.error === ALREADY_REPORTED) {
    return <p className={styles.notice}>{ALREADY_REPORTED}</p>;
  }

  if (!open) {
    return (
      <button type="button" className={`${actionStyles.action} ${styles.trigger}`} onClick={() => {
          clientLog.info("report.create.click", { postId });
          setOpen(true);
        }}>
        신고
      </button>
    );
  }

  return (
    <form action={formAction} className={styles.form}>
      <p className={styles.title}>이 글을 신고하는 이유를 골라 주세요.</p>
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <div className={styles.reasons} role="radiogroup" aria-label="신고 사유">
        {REPORT_REASONS.map((r) => (
          <label key={r.value}>
            <input type="radio" name="reason" value={r.value} defaultChecked={state.values?.reason === r.value} required />
            {r.label}
          </label>
        ))}
      </div>
      <textarea
        name="detail"
        rows={2}
        maxLength={REPORT_DETAIL_MAX}
        placeholder={`상세 설명 (선택, ${REPORT_DETAIL_MAX}자 이하)`}
        aria-label="상세 설명"
        defaultValue={state.values?.detail ?? ""}
      />
      <div className={styles.actions}>
        <button type="button" className={actionStyles.action} onClick={() => setOpen(false)}>취소</button>
        <SubmitButton pendingText="접수 중…">신고하기</SubmitButton>
      </div>
    </form>
  );
}
