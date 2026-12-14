"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import AttachmentPicker from "./AttachmentPicker";
import SubmitButton from "./SubmitButton";
import styles from "./form.module.css";
import { initialFormState, type FormState } from "@/lib/form-state";
import { CATEGORIES } from "@/lib/list-query";
import type { AttachmentInput } from "@/lib/attachment-options";
import { clientLog } from "@/lib/logger.client";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  // 로그 이벤트 이름에 쓴다: post.create.submit / post.update.submit
  mode: "create" | "update";
  postId?: number;
  submitLabel: string;
  pendingLabel: string;
  isAdmin: boolean;
  defaultCategory?: string;
  defaultTitle?: string;
  defaultContent?: string;
  defaultAttachments?: AttachmentInput[];
};

function parseAttachments(raw: string | undefined, fallback: AttachmentInput[]) {
  if (raw === undefined) return fallback;
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? (list as AttachmentInput[]) : fallback;
  } catch (error) {
    // 기본값(처음 목록)으로 대체한다.
    clientLog.warn("post.attachments.parse", { reason: "invalid_json", errorName: (error as Error).name });
    return fallback;
  }
}

// 글쓰기와 글 수정에서 함께 쓰는 입력 폼
export default function PostForm({
  action,
  mode,
  postId,
  submitLabel,
  pendingLabel,
  isAdmin,
  defaultCategory = "free",
  defaultTitle = "",
  defaultContent = "",
  defaultAttachments = [],
}: Props) {
  const [state, formAction] = useActionState(async (prev: FormState, formData: FormData) => {
    let attachmentCount = 0;
    try {
      const list = JSON.parse(String(formData.get("attachments") ?? "[]"));
      attachmentCount = Array.isArray(list) ? list.length : 0;
    } catch (error) {
      clientLog.warn("post.attachments.parse", { reason: "invalid_json", errorName: (error as Error).name });
    }
    const meta = {
      postId: postId ?? null,
      category: String(formData.get("category") ?? ""),
      titleLength: String(formData.get("title") ?? "").trim().length,
      contentLength: String(formData.get("content") ?? "").trim().length,
      attachmentCount,
    };
    clientLog.info(`post.${mode}.submit`, meta);
    const result = await action(prev, formData);
    if (result.error) clientLog.warn(`post.${mode}.fail`, { ...meta, message: result.error });
    return result;
  }, initialFormState);
  // 파일을 올리는 중에는 등록 버튼을 막는다.
  const [uploading, setUploading] = useState(false);
  const attachments = parseAttachments(state.values?.attachments, defaultAttachments);
  const category = state.values?.category ?? defaultCategory;
  // 공지는 관리자만 고를 수 있다. (이미 공지인 글은 그대로 보여 준다)
  const options = CATEGORIES.filter((c) => c.value !== "notice" || isAdmin || category === "notice");

  return (
    <form action={formAction} className={styles.form}>
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <label className={styles.field}>
        분류
        <select name="category" defaultValue={category} key={category} required>
          {options.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
      </label>
      <label className={styles.field}>
        제목
        <input name="title" type="text" maxLength={100} defaultValue={state.values?.title ?? defaultTitle} required />
      </label>
      <label className={styles.field}>
        내용
        <textarea name="content" maxLength={5000} defaultValue={state.values?.content ?? defaultContent} required />
      </label>
      <div className={styles.field}>
        이미지·첨부파일
        {/* 오류로 다시 그릴 때 사용자가 고른 목록이 유지되도록 key를 입력값에 맞춘다. */}
        <AttachmentPicker
          key={state.values?.attachments ?? "initial"}
          defaultItems={attachments}
          onBusyChange={setUploading}
        />
      </div>
      <div className={styles.actions}>
        <Link href="/" className={styles.secondary}>취소</Link>
        <SubmitButton pendingText={pendingLabel} disabled={uploading}>
          {uploading ? "파일 올리는 중…" : submitLabel}
        </SubmitButton>
      </div>
    </form>
  );
}
