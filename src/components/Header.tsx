import Link from "next/link";
import { Suspense } from "react";
import { logout } from "@/app/actions";
import { getCurrentMember } from "@/lib/auth";
import styles from "./header.module.css";

// 로그인 상태는 접속할 때마다 달라지므로 이 부분만 Suspense 안에서 읽는다.
async function UserMenu() {
  let member = null;
  try {
    member = await getCurrentMember();
  } catch {
    // DB 연결이 안 될 때도 상단 바는 보이게 한다.
  }

  if (!member) {
    return (
      <nav className={styles.nav}>
        <Link href="/login" className={styles.link}>로그인</Link>
        <Link href="/signup" className={styles.button}>회원가입</Link>
      </nav>
    );
  }

  return (
    <nav className={styles.nav}>
      <span className={styles.user}>
        <strong>{member.nickname}</strong> 님
      </span>
      {member.isAdmin && <Link href="/admin" className={styles.link}>관리자</Link>}
      <Link href="/posts/new" className={styles.button}>글쓰기</Link>
      <form action={logout}>
        <button type="submit" className={styles.link}>로그아웃</button>
      </form>
    </nav>
  );
}

export default function Header() {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.logo}>바이브코딩 게시판</Link>
        <Suspense fallback={<span className={styles.placeholder} />}>
          <UserMenu />
        </Suspense>
      </div>
    </header>
  );
}
