import "server-only";
import type { Prisma } from "@prisma/client";
import { getCurrentMember } from "./auth";
import { changePostVisibility } from "./moderation";
import { getPrisma } from "./prisma";
import type { AdminQuery } from "./admin-query";

// /api/admin/* 에서 쓴다. 관리자가 아니면 403 응답을, 관리자면 null을 돌려준다.
export async function forbidUnlessAdmin() {
  return (await getAdmin()) ? null : forbiddenResponse();
}

// 관리자면 회원 정보를, 아니면 null을 돌려준다. (처리자 기록이 필요한 API에서 쓴다)
export async function getAdmin() {
  const member = await getCurrentMember().catch(() => null);
  return member?.isAdmin ? member : null;
}

export function forbiddenResponse() {
  return Response.json({ error: "관리자만 사용할 수 있어요." }, { status: 403 });
}

// 지원하지 않는 메서드도 관리자가 아니면 405 대신 403으로 막는다.
export async function adminMethodNotAllowed() {
  return (await forbidUnlessAdmin()) ?? Response.json({ error: "지원하지 않는 요청이에요." }, { status: 405 });
}

// 숨김(삭제된) 글까지 포함해 조회한다. 목록과 전체 개수를 동시에 가져온다.
export async function getAdminPosts(query: AdminQuery) {
  const prisma = getPrisma();
  const where: Prisma.PostWhereInput = {
    ...(query.status === "visible" && { deletedAt: null }),
    ...(query.status === "hidden" && { deletedAt: { not: null } }),
    ...(query.q && {
      OR: [
        { title: { contains: query.q, mode: "insensitive" } },
        { content: { contains: query.q, mode: "insensitive" } },
      ],
    }),
  };

  const [posts, total] = await Promise.all([
    prisma.post.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        member: { select: { nickname: true } },
        _count: { select: { comments: true } },
      },
    }),
    prisma.post.count({ where }),
  ]);

  return {
    total,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    posts: posts.map((post) => ({
      id: Number(post.id),
      category: post.category,
      title: post.title,
      nickname: post.member.nickname,
      commentCount: post._count.comments,
      createdAt: post.createdAt.toISOString(),
      deletedAt: post.deletedAt?.toISOString() ?? null,
    })),
  };
}

// 관리자가 글을 숨기거나(Soft Delete) 되살린다. 글이 없으면 false. 바뀌면 숨김 이력에 admin으로 남는다.
export async function setPostHidden(id: number, hidden: boolean, adminId: number) {
  if (!Number.isSafeInteger(id) || id <= 0) return false;
  const prisma = getPrisma();
  const exists = await prisma.post.count({ where: { id: BigInt(id) } });
  if (!exists) return false;
  await prisma.$transaction((tx) =>
    changePostVisibility(tx, { postId: BigInt(id), hidden, source: "admin", actorId: adminId }),
  );
  return true;
}
