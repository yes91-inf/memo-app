import MemoApp from "./ui/memo-app";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col bg-zinc-50 text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
      <MemoApp />
    </div>
  );
}
