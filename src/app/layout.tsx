import type { Metadata } from "next";
import BrowserErrorLogger from "@/components/BrowserErrorLogger";
import Header from "@/components/Header";
import "./globals.css";

export const metadata: Metadata = {
  title: "바이브코딩 게시판",
  description: "Supabase와 Prisma로 만든 실습 게시판",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>
        <BrowserErrorLogger />
        <Header />
        {children}
      </body>
    </html>
  );
}
