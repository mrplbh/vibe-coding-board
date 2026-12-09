import type { Metadata } from "next";
import BoardList from "@/components/BoardList";

export const metadata: Metadata = { title: "전체 글 | 바이브코딩 게시판" };

export default function PostsPage(props: PageProps<"/posts">) {
  return <BoardList basePath="/posts" searchParams={props.searchParams} />;
}
