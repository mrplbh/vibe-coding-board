"use client";

import { logout } from "@/app/actions";
import { clientLog } from "@/lib/logger.client";

// 로그아웃 버튼. 누를 때 로그를 남기고 서버 액션을 부른다.
export default function LogoutButton({ className }: { className?: string }) {
  return (
    <form action={logout} onSubmit={() => clientLog.info("auth.logout.submit")}>
      <button type="submit" className={className}>로그아웃</button>
    </form>
  );
}
