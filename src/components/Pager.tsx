import Link from "next/link";
import styles from "./board-controls.module.css";

// 현재 페이지 앞뒤로 최대 2개씩 번호를 보여 준다.
function pageNumbers(page: number, totalPages: number) {
  const start = Math.max(1, Math.min(page - 2, totalPages - 4));
  const end = Math.min(totalPages, start + 4);
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

// 게시판 목록과 관리자 화면에서 함께 쓰는 페이지 이동 버튼
export default function Pager({
  page,
  totalPages,
  href,
}: {
  page: number;
  totalPages: number;
  href: (page: number) => string;
}) {
  if (totalPages <= 1) return null;
  const prev = page > 1;
  const next = page < totalPages;

  return (
    <nav aria-label="페이지">
      <ul className={styles.pager}>
        <li>
          {prev ? <Link href={href(page - 1)}>이전</Link> : <span className={styles.disabled}>이전</span>}
        </li>
        {pageNumbers(page, totalPages).map((n) => (
          <li key={n}>
            {n === page ? <span aria-current="page">{n}</span> : <Link href={href(n)}>{n}</Link>}
          </li>
        ))}
        <li>
          {next ? <Link href={href(page + 1)}>다음</Link> : <span className={styles.disabled}>다음</span>}
        </li>
      </ul>
    </nav>
  );
}
