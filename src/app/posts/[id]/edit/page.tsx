import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import PostForm from "@/components/PostForm";
import styles from "@/components/form.module.css";
import { createRequestLogger } from "@/lib/logger.server";
import { getPostForEdit } from "@/lib/board";
import { updatePost } from "./actions";

export const metadata: Metadata = { title: "글 수정 | 바이브코딩 게시판" };

async function EditPostForm({ params }: { params: PageProps<"/posts/[id]/edit">["params"] }) {
  const { id } = await params;
  const log = await createRequestLogger({ path: "/posts/[id]/edit" });
  const member = log.member;
  if (!member) {
    log.warn("post.update.reject", { reason: "login_required", postId: Number(id) || null });
    redirect("/login");
  }

  const post = await getPostForEdit(Number(id));

  if (!post) {
    log.warn("post.update.reject", { reason: "not_found", postId: Number(id) || null });
    return (
      <p className={styles.error}>
        글을 찾을 수 없어요. <Link href="/">목록으로 돌아가기</Link>
      </p>
    );
  }

  // 주소를 직접 입력해 남의 글을 열어도 막는다.
  if (post.memberId !== member.id && !member.isAdmin) {
    log.warn("post.update.reject", { reason: "not_owner", postId: post.id });
    return (
      <p className={styles.error}>
        내가 쓴 글만 수정할 수 있어요. <Link href="/">목록으로 돌아가기</Link>
      </p>
    );
  }

  return (
    <PostForm
      action={updatePost.bind(null, post.id)}
      mode="update"
      postId={post.id}
      submitLabel="수정하기"
      pendingLabel="저장하는 중…"
      isAdmin={member.isAdmin}
      defaultCategory={post.category}
      defaultTitle={post.title}
      defaultContent={post.content}
      defaultAttachments={post.attachments}
    />
  );
}

export default function EditPostPage(props: PageProps<"/posts/[id]/edit">) {
  return (
    <main className={`${styles.page} ${styles.wide}`}>
      <h1>글 수정</h1>
      <p className={styles.lead}>내용을 고친 뒤 수정하기를 누르세요.</p>
      <Suspense fallback={<p className={styles.lead}>불러오는 중…</p>}>
        <EditPostForm params={props.params} />
      </Suspense>
    </main>
  );
}
