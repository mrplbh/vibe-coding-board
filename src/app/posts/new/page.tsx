import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import PostForm from "@/components/PostForm";
import styles from "@/components/form.module.css";
import { createRequestLogger } from "@/lib/logger.server";
import { createPost } from "./actions";

export const metadata: Metadata = { title: "글쓰기 | 바이브코딩 게시판" };

// 로그인한 사람만 폼을 볼 수 있다. 로그인하지 않았으면 로그인 화면으로 보낸다.
async function NewPostForm() {
  const log = await createRequestLogger({ path: "/posts/new" });
  const member = log.member;
  if (!member) {
    log.warn("post.create.reject", { reason: "login_required" });
    redirect("/login");
  }

  return (
    <PostForm action={createPost} mode="create" submitLabel="등록하기" pendingLabel="등록하는 중…" isAdmin={member.isAdmin} />
  );
}

export default function NewPostPage() {
  return (
    <main className={`${styles.page} ${styles.wide}`}>
      <h1>글쓰기</h1>
      <p className={styles.lead}>제목과 내용을 입력하고 등록하세요.</p>
      <Suspense fallback={<p className={styles.lead}>확인하는 중…</p>}>
        <NewPostForm />
      </Suspense>
    </main>
  );
}
