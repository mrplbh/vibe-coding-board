import "server-only";
import { del, head } from "@vercel/blob";
import type { Prisma } from "@prisma/client";
import { rulesFor, type AttachmentInput, type AttachmentKind } from "./attachment-options";
import { FILE_NAME_MAX, truncate } from "./log-format";
import type { RequestLogger } from "./logger.server";

type ReadResult = { items: AttachmentInput[] } | { error: string; reason: string };

// 폼에서 받은 첨부 목록(JSON)을 읽고 검사한다. 문제가 있으면 { error(화면 문구), reason(로그용) }.
// - 새로 올린 첨부는 실제로 우리 Blob 저장소에 있는지 head()로 확인하고, 크기·형식을 서버 값으로 다시 잰다.
// - 이미 저장된 첨부(id 있음)는 이 글에 속한 것만 인정한다(keepIds로 넘겨 받은 것).
export async function readAttachments(
  raw: string,
  existing: { id: number; kind: string }[],
  log: RequestLogger,
): Promise<ReadResult> {
  let parsed: unknown;
  try {
    parsed = raw ? JSON.parse(raw) : [];
  } catch (error) {
    log.warn("attachment.input.reject", { reason: "invalid_json", lengthChars: raw.length, errorName: (error as Error).name });
    return { error: "첨부 정보가 올바르지 않아요. 다시 시도해 주세요.", reason: "invalid_json" };
  }
  if (!Array.isArray(parsed)) return { error: "첨부 정보가 올바르지 않아요.", reason: "invalid_attachments" };

  const existingIds = new Map(existing.map((a) => [a.id, a.kind]));
  const items: AttachmentInput[] = [];
  for (const entry of parsed as Partial<AttachmentInput>[]) {
    const kind: AttachmentKind = entry.kind === "image" ? "image" : "file";
    if (typeof entry.id === "number") {
      if (!existingIds.has(entry.id)) return { error: "다른 글의 첨부는 사용할 수 없어요.", reason: "foreign_attachment" };
      items.push({ ...(entry as AttachmentInput), kind: existingIds.get(entry.id) as AttachmentKind });
      continue;
    }
    if (typeof entry.url !== "string" || typeof entry.fileName !== "string") {
      return { error: "첨부 정보가 올바르지 않아요.", reason: "invalid_attachments" };
    }
    let url: URL;
    try {
      url = new URL(entry.url);
    } catch (error) {
      log.warn("attachment.input.reject", { reason: "invalid_url", errorName: (error as Error).name });
      return { error: "첨부 주소가 올바르지 않아요.", reason: "invalid_url" };
    }
    if (!url.hostname.endsWith(".public.blob.vercel-storage.com") || !url.pathname.startsWith("/posts/")) {
      return { error: "허용되지 않은 첨부 주소예요.", reason: "invalid_path" };
    }
    const rules = rulesFor(kind);
    const fileName = truncate(entry.fileName, FILE_NAME_MAX);
    let info;
    log.debug("storage.head", { kind, fileName, pathname: url.pathname });
    try {
      info = await head(entry.url);
    } catch (error) {
      log.error("storage.head", error, { kind, fileName, pathname: url.pathname });
      return { error: `${entry.fileName} 파일을 찾을 수 없어요. 다시 올려 주세요.`, reason: "file_missing" };
    }
    if (info.size > rules.maxBytes) {
      log.warn("attachment.input.reject", { reason: "too_large", kind, fileName, sizeBytes: info.size, limitBytes: rules.maxBytes });
      return { error: `${entry.fileName}: ${rules.label} 크기 제한을 넘었어요.`, reason: "too_large" };
    }
    if (!rules.types.includes(info.contentType)) {
      log.warn("attachment.input.reject", { reason: "unsupported_type", kind, fileName, contentType: info.contentType });
      return { error: `${entry.fileName}: 허용되지 않은 형식이에요.`, reason: "unsupported_type" };
    }
    items.push({
      kind,
      url: info.url,
      pathname: info.pathname,
      fileName: entry.fileName.slice(0, 200),
      contentType: info.contentType,
      size: info.size,
    });
  }

  for (const kind of ["image", "file"] as const) {
    const rules = rulesFor(kind);
    if (items.filter((i) => i.kind === kind).length > rules.maxCount) {
      return { error: `${rules.label}는 최대 ${rules.maxCount}개까지 첨부할 수 있어요.`, reason: "too_many" };
    }
  }
  return { items };
}

// 글의 첨부를 폼 목록과 같게 맞춘다(새 것 추가, 빠진 것 삭제, 순서 갱신). 트랜잭션 안에서 호출.
// 지워진 첨부의 Blob 주소를 돌려준다 → DB 반영(커밋) 직후 removeBlobs로 실제 파일을 지운다.
export async function syncAttachments(tx: Prisma.TransactionClient, postId: bigint, items: AttachmentInput[]) {
  const keepIds = items.filter((i) => i.id !== undefined).map((i) => BigInt(i.id as number));
  const removed = await tx.postAttachment.findMany({
    where: { postId, id: { notIn: keepIds } },
    select: { url: true },
  });
  if (removed.length) await tx.postAttachment.deleteMany({ where: { postId, id: { notIn: keepIds } } });

  for (const kind of ["image", "file"] as const) {
    const list = items.filter((i) => i.kind === kind);
    for (const [order, item] of list.entries()) {
      if (item.id !== undefined) {
        await tx.postAttachment.update({ where: { id: BigInt(item.id) }, data: { sortOrder: order } });
      } else {
        await tx.postAttachment.create({
          data: {
            postId,
            kind,
            url: item.url,
            pathname: item.pathname,
            fileName: item.fileName,
            contentType: item.contentType,
            size: item.size,
            sortOrder: order,
          },
        });
      }
    }
  }
  return removed.map((r) => r.url);
}

// Vercel Blob에서 파일을 지운다. 실패해도 글 저장은 이미 끝났으므로 기록만 남긴다.
// 실패하면 남은 파일을 사람이 지워야 하므로 error로 남기고 경로 앞 5개를 적는다.
export async function removeBlobs(urls: string[], log: RequestLogger, postId: number) {
  if (urls.length === 0) return;
  const paths = urls.slice(0, 5).map((u) => new URL(u).pathname).join(",");
  log.debug("storage.delete", { count: urls.length, postId, paths });
  try {
    await del(urls);
    log.info("storage.delete", { count: urls.length, postId });
  } catch (error) {
    log.error("storage.delete", error, { count: urls.length, postId, paths });
  }
}
