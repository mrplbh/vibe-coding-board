// 첨부 규칙. 서버(검사)와 브라우저(선택 화면)에서 함께 쓴다.

export type AttachmentKind = "image" | "file";

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024; // 5MB
export const IMAGE_MAX_COUNT = 5;

// 브라우저가 형식을 모르는 파일(.hwp 등)은 application/octet-stream으로 올린다.
export const FILE_TYPES = [
  "application/pdf",
  "application/zip",
  "application/x-zip-compressed",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/x-hwp",
  "application/haansofthwp",
  "application/vnd.hancom.hwp",
  "application/vnd.hancom.hwpx",
  "application/octet-stream",
  ...IMAGE_TYPES,
];
export const FILE_MAX_BYTES = 10 * 1024 * 1024; // 10MB
export const FILE_MAX_COUNT = 3;

export const FILE_ACCEPT = ".pdf,.zip,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.hwp,.hwpx,.jpg,.jpeg,.png,.gif,.webp";

export function rulesFor(kind: AttachmentKind) {
  return kind === "image"
    ? { types: IMAGE_TYPES, maxBytes: IMAGE_MAX_BYTES, maxCount: IMAGE_MAX_COUNT, label: "이미지" }
    : { types: FILE_TYPES, maxBytes: FILE_MAX_BYTES, maxCount: FILE_MAX_COUNT, label: "첨부파일" };
}

// 폼에서 서버로 보내는 첨부 한 건. id가 있으면 이미 저장된 첨부, 없으면 이번에 새로 올린 것.
export type AttachmentInput = {
  id?: number;
  kind: AttachmentKind;
  url: string;
  pathname: string;
  fileName: string;
  contentType: string;
  size: number;
};

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}
