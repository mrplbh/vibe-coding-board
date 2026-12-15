import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/form.module.css";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "로그인 | 바이브코딩 게시판" };

export default function LoginPage() {
  return (
    <main className={styles.page}>
      <h1>로그인</h1>
      <p className={styles.lead}>가입한 이메일과 비밀번호를 입력하세요.</p>
      <LoginForm />
      <p className={styles.switch}>
        <Link href="/forgot-password">비밀번호를 잊으셨나요?</Link>
      </p>
      <p className={styles.switch}>
        아직 회원이 아니신가요? <Link href="/signup">회원가입</Link>
      </p>
    </main>
  );
}
