import BoardList from "@/components/BoardList";

export default function Home(props: PageProps<"/">) {
  return <BoardList basePath="/" searchParams={props.searchParams} />;
}
