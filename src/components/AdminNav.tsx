import Link from "next/link";
import styles from "@/app/admin/admin.module.css";

// 관리자 화면 상단 메뉴
export default function AdminNav({ current }: { current: "posts" | "reports" }) {
  return (
    <nav className={styles.tabs} aria-label="관리자 메뉴">
      <Link href="/admin" aria-current={current === "posts" ? "page" : undefined}>글 관리</Link>
      <Link href="/admin/reports" aria-current={current === "reports" ? "page" : undefined}>신고 관리</Link>
    </nav>
  );
}
