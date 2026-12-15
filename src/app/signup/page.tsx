import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/form.module.css";
import SignupForm from "./SignupForm";

export const metadata: Metadata = { title: "회원가입 | 바이브코딩 게시판" };

export default function SignupPage() {
  return (
    <main className={styles.page}>
      <h1>회원가입</h1>
      <p className={styles.lead}>이메일 인증 후 가입하면 게시글을 쓰고 고칠 수 있어요.</p>
      <SignupForm />
      <p className={styles.switch}>
        이미 회원이신가요? <Link href="/login">로그인</Link>
      </p>
    </main>
  );
}
