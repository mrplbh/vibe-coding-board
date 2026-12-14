"use client";

import { upload } from "@vercel/blob/client";
import { useEffect, useRef, useState } from "react";
import {
  FILE_ACCEPT,
  IMAGE_TYPES,
  formatBytes,
  rulesFor,
  type AttachmentInput,
  type AttachmentKind,
} from "@/lib/attachment-options";
import { FILE_NAME_MAX, truncate } from "@/lib/log-format";
import { clientLog } from "@/lib/logger.client";
import styles from "./attachments.module.css";

type Item = AttachmentInput & { key: string; status: "uploading" | "done" | "error"; progress: number; message?: string };

let seq = 0;
const newKey = () => `a${Date.now()}-${seq++}`;

// 파일 이름은 DB에 그대로 두고, 저장 경로는 영문·숫자만 쓴다(확장자만 유지).
function blobPath(file: File) {
  const ext = (file.name.match(/\.([a-zA-Z0-9]{1,8})$/)?.[1] ?? "bin").toLowerCase();
  return `posts/${Date.now()}.${ext}`;
}

// 글쓰기·수정 폼의 이미지·첨부파일 선택 영역.
// 고르는 즉시 브라우저에서 Vercel Blob으로 올리고, 완료된 목록을 숨은 입력(attachments)에 JSON으로 담는다.
export default function AttachmentPicker({
  defaultItems,
  onBusyChange,
}: {
  defaultItems: AttachmentInput[];
  onBusyChange: (busy: boolean) => void;
}) {
  const [items, setItems] = useState<Item[]>(() =>
    defaultItems.map((a) => ({ ...a, key: newKey(), status: "done", progress: 100 })),
  );
  const [notice, setNotice] = useState("");
  const imageInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // 올리는 중인 파일이 있는지 부모(폼)에 알려 등록 버튼을 막게 한다.
  const busy = items.some((i) => i.status === "uploading");
  useEffect(() => {
    onBusyChange(busy);
  }, [busy, onBusyChange]);

  function update(key: string, patch: Partial<Item>) {
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  }

  function add(kind: AttachmentKind, files: FileList | null) {
    if (!files?.length) return;
    const rules = rulesFor(kind);
    const current = items.filter((i) => i.kind === kind && i.status !== "error").length;
    const picked = Array.from(files);
    const problems: string[] = [];
    const accepted: File[] = [];
    const fileMeta = (file: File) => ({
      kind,
      fileName: truncate(file.name, FILE_NAME_MAX),
      contentType: file.type || "application/octet-stream",
      sizeBytes: file.size,
    });
    for (const file of picked) {
      if (current + accepted.length >= rules.maxCount) {
        clientLog.warn("upload.file.reject", { ...fileMeta(file), reason: "too_many", limitCount: rules.maxCount });
        problems.push(`${rules.label}는 최대 ${rules.maxCount}개까지예요.`);
        break;
      }
      if (file.size > rules.maxBytes) {
        clientLog.warn("upload.file.reject", { ...fileMeta(file), reason: "too_large", limitBytes: rules.maxBytes });
        problems.push(`${file.name}: ${formatBytes(rules.maxBytes)} 이하만 올릴 수 있어요.`);
        continue;
      }
      if (kind === "image" && !IMAGE_TYPES.includes(file.type)) {
        clientLog.warn("upload.file.reject", { ...fileMeta(file), reason: "unsupported_type" });
        problems.push(`${file.name}: JPG·PNG·GIF·WEBP 이미지만 올릴 수 있어요.`);
        continue;
      }
      accepted.push(file);
    }
    setNotice(problems.join(" "));

    for (const file of accepted) {
      const key = newKey();
      const contentType = file.type || "application/octet-stream";
      const item: Item = { key, kind, url: "", pathname: "", fileName: file.name, contentType, size: file.size, status: "uploading", progress: 0 };
      setItems((list) => [...list, item]);
      const started = Date.now();
      clientLog.info("upload.file.start", fileMeta(file));
      upload(blobPath(file), file, {
        access: "public",
        handleUploadUrl: "/api/upload",
        clientPayload: kind,
        contentType,
        onUploadProgress: ({ percentage }) => update(key, { progress: Math.round(percentage) }),
      })
        .then((blob) => {
          clientLog.info("upload.file.done", { ...fileMeta(file), durationMs: Date.now() - started, pathname: blob.pathname });
          update(key, { status: "done", progress: 100, url: blob.url, pathname: blob.pathname });
        })
        .catch((error: unknown) => {
          clientLog.error("upload.file.fail", error, { ...fileMeta(file), durationMs: Date.now() - started });
          update(key, { status: "error", message: error instanceof Error ? error.message : "업로드하지 못했어요." });
        });
    }
  }

  function remove(key: string) {
    setItems((list) => list.filter((i) => i.key !== key));
  }

  const value = JSON.stringify(
    items
      .filter((i) => i.status === "done")
      .map(({ id, kind, url, pathname, fileName, contentType, size }) => ({ id, kind, url, pathname, fileName, contentType, size })),
  );
  const images = items.filter((i) => i.kind === "image");
  const files = items.filter((i) => i.kind === "file");
  const imageRules = rulesFor("image");
  const fileRules = rulesFor("file");

  return (
    <div className={styles.picker}>
      <input type="hidden" name="attachments" value={value} />

      <div className={styles.section}>
        <div className={styles.sectionHead}>
          <span>이미지 <small>({images.length}/{imageRules.maxCount}, 장당 {formatBytes(imageRules.maxBytes)} 이하)</small></span>
          <button type="button" className={styles.add} onClick={() => imageInput.current?.click()} disabled={images.length >= imageRules.maxCount}>
            + 이미지 추가
          </button>
          <input
            ref={imageInput}
            type="file"
            accept={IMAGE_TYPES.join(",")}
            multiple
            hidden
            onChange={(e) => {
              add("image", e.target.files);
              e.target.value = "";
            }}
          />
        </div>
        {images.length > 0 && (
          <ul className={styles.thumbs}>
            {images.map((i) => (
              <li key={i.key} className={styles.thumb}>
                {i.status === "done" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={i.url} alt={i.fileName} />
                ) : (
                  <span className={i.status === "error" ? styles.thumbError : styles.thumbLoading}>
                    {i.status === "error" ? "실패" : `${i.progress}%`}
                  </span>
                )}
                <button type="button" className={styles.remove} onClick={() => remove(i.key)} aria-label={`${i.fileName} 빼기`}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={styles.section}>
        <div className={styles.sectionHead}>
          <span>첨부파일 <small>({files.length}/{fileRules.maxCount}, 개당 {formatBytes(fileRules.maxBytes)} 이하)</small></span>
          <button type="button" className={styles.add} onClick={() => fileInput.current?.click()} disabled={files.length >= fileRules.maxCount}>
            + 파일 추가
          </button>
          <input
            ref={fileInput}
            type="file"
            accept={FILE_ACCEPT}
            multiple
            hidden
            onChange={(e) => {
              add("file", e.target.files);
              e.target.value = "";
            }}
          />
        </div>
        {files.length > 0 && (
          <ul className={styles.fileList}>
            {files.map((i) => (
              <li key={i.key}>
                <span className={styles.fileName}>📎 {i.fileName}</span>
                <span className={styles.fileMeta}>
                  {i.status === "uploading" && `올리는 중 ${i.progress}%`}
                  {i.status === "done" && formatBytes(i.size)}
                  {i.status === "error" && <span className={styles.errorText}>{i.message ?? "실패"}</span>}
                </span>
                <button type="button" className={styles.removeText} onClick={() => remove(i.key)}>
                  빼기
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {notice && <p className={styles.errorText} role="alert">{notice}</p>}
    </div>
  );
}
