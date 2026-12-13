"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { getCurrentMember } from "@/lib/auth";
import { text, type FormState } from "@/lib/form-state";
import { getPrisma } from "@/lib/prisma";
import { ALREADY_REPORTED, REPORT_DETAIL_MAX, isReportReason } from "@/lib/report-options";

// 로그인한 회원이 남의 공개 글을 신고한다. 접수되면 status는 pending(대기).
export async function reportPost(postId: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const member = await getCurrentMember();
  if (!member) redirect("/login");

  const reason = text(formData, "reason");
  const detail = text(formData, "detail");
  const values = { reason, detail };
  if (!isReportReason(reason)) return { error: "신고 사유를 골라 주세요.", values };
  if (detail.length > REPORT_DETAIL_MAX) {
    return { error: `상세 설명은 ${REPORT_DETAIL_MAX}자 이하로 입력해 주세요.`, values };
  }

  if (!Number.isSafeInteger(postId) || postId <= 0) return { error: "잘못된 요청이에요." };
  const prisma = getPrisma();
  // 공개 글(숨김이 아닌 글)만 신고할 수 있다.
  const post = await prisma.post.findFirst({
    where: { id: BigInt(postId), deletedAt: null },
    select: { memberId: true },
  });
  if (!post) return { error: "글을 찾을 수 없어요. 삭제되었을 수 있어요." };
  if (Number(post.memberId) === member.id) return { error: "내가 쓴 글은 신고할 수 없어요." };

  try {
    await prisma.postReport.create({
      data: { postId: BigInt(postId), reporterId: BigInt(member.id), reason, detail: detail || null },
    });
  } catch (error) {
    // 같은 회원·같은 글 조합은 DB UNIQUE 제약으로 한 번만 저장된다.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: ALREADY_REPORTED };
    }
    throw error;
  }

  revalidatePath("/");
  return { message: "신고가 접수되었어요. 운영자가 확인할게요." };
}
