import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/form.module.css";
import ForgotPasswordForm from "./ForgotPasswordForm";

export const metadata: Metadata = { title: "비밀번호 찾기 | 바이브코딩 게시판" };

export default function ForgotPasswordPage() {
  return (
    <main className={styles.page}>
      <h1>비밀번호 찾기</h1>
      <p className={styles.lead}>가입한 이메일로 인증코드를 받아 새 비밀번호를 정하세요.</p>
      <ForgotPasswordForm />
      <p className={styles.switch}>
        비밀번호가 생각나셨나요? <Link href="/login">로그인</Link>
      </p>
    </main>
  );
}
