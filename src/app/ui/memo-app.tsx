"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Memo = {
  id: string;
  title: string;
  content: string;
  createdAt: number;
  updatedAt: number;
};

const STORAGE_KEY = "local-memo-app:v1";

function now() {
  return Date.now();
}

function makeId() {
  // good enough for local, offline-only app
  return `${now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function loadMemos(): Memo[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((m) => {
        const mm = m as Partial<Memo>;
        if (!mm.id) return null;
        return {
          id: String(mm.id),
          title: String(mm.title ?? ""),
          content: String(mm.content ?? ""),
          createdAt: Number(mm.createdAt ?? now()),
          updatedAt: Number(mm.updatedAt ?? now()),
        } satisfies Memo;
      })
      .filter(Boolean) as Memo[];
  } catch {
    return [];
  }
}

function saveMemos(memos: Memo[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(memos));
}

function formatTime(ts: number) {
  try {
    return new Intl.DateTimeFormat("ko-KR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

function clampTitle(s: string) {
  const t = s.trim();
  if (!t) return "제목 없음";
  return t.length > 60 ? `${t.slice(0, 60)}…` : t;
}

export default function MemoApp() {
  const [memos, setMemos] = useState<Memo[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [isLoaded, setIsLoaded] = useState(false);

  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");

  const saveTimer = useRef<number | null>(null);

  useEffect(() => {
    const initial = loadMemos().sort((a, b) => b.updatedAt - a.updatedAt);
    setMemos(initial);
    setSelectedId(initial[0]?.id ?? null);
    setIsLoaded(true);
  }, []);

  const selected = useMemo(
    () => memos.find((m) => m.id === selectedId) ?? null,
    [memos, selectedId],
  );

  useEffect(() => {
    if (!selected) {
      setDraftTitle("");
      setDraftContent("");
      return;
    }
    setDraftTitle(selected.title);
    setDraftContent(selected.content);
  }, [selectedId]); // intentionally not depending on `selected` to avoid overwriting draft mid-edit

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = [...memos].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return base;
    return base.filter((m) => {
      const hay = `${m.title}\n${m.content}`.toLowerCase();
      return hay.includes(q);
    });
  }, [memos, query]);

  function schedulePersist(next: Memo[]) {
    saveMemos(next);
  }

  function upsertMemo(id: string, patch: Partial<Pick<Memo, "title" | "content">>) {
    setMemos((prev) => {
      const idx = prev.findIndex((m) => m.id === id);
      if (idx === -1) return prev;
      const t = now();
      const next = prev.slice();
      next[idx] = { ...next[idx], ...patch, updatedAt: t };
      next.sort((a, b) => b.updatedAt - a.updatedAt);
      schedulePersist(next);
      return next;
    });
  }

  function persistDraftDebounced(nextTitle: string, nextContent: string) {
    if (!selectedId) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      upsertMemo(selectedId, { title: nextTitle, content: nextContent });
    }, 350);
  }

  function createMemo() {
    const t = now();
    const m: Memo = {
      id: makeId(),
      title: "",
      content: "",
      createdAt: t,
      updatedAt: t,
    };
    setMemos((prev) => {
      const next = [m, ...prev];
      schedulePersist(next);
      return next;
    });
    setSelectedId(m.id);
    setDraftTitle("");
    setDraftContent("");
  }

  function deleteSelected() {
    if (!selectedId) return;
    setMemos((prev) => {
      const next = prev.filter((m) => m.id !== selectedId);
      schedulePersist(next);
      return next;
    });
    setSelectedId((prevId) => {
      if (prevId !== selectedId) return prevId;
      const remaining = memos.filter((m) => m.id !== selectedId).sort((a, b) => b.updatedAt - a.updatedAt);
      return remaining[0]?.id ?? null;
    });
  }

  const canEdit = Boolean(selectedId);

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/80 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/70">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-semibold tracking-tight">로컬 메모</span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">localStorage 저장</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={createMemo}
              className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-white"
            >
              새 메모
            </button>
            <button
              type="button"
              onClick={deleteSelected}
              disabled={!selectedId}
              className="rounded-md border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
            >
              삭제
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 py-4 md:flex-row">
        {/* Left: list */}
        <aside className="flex w-full flex-col gap-3 md:w-[320px]">
          <div className="rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/30">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-300">검색</label>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="제목/내용 검색…"
              className="mt-2 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-800 dark:bg-zinc-950 dark:ring-zinc-600"
            />
            <div className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
              {isLoaded ? `메모 ${memos.length}개` : "불러오는 중…"}
            </div>
          </div>

          <div className="flex-1 overflow-auto rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/30">
            {filtered.length === 0 ? (
              <div className="p-4 text-sm text-zinc-500 dark:text-zinc-400">
                {query.trim() ? "검색 결과가 없어요." : "아직 메모가 없어요. ‘새 메모’를 눌러 시작해요."}
              </div>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {filtered.map((m) => {
                  const active = m.id === selectedId;
                  return (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(m.id)}
                        className={[
                          "w-full px-3 py-3 text-left transition-colors",
                          active
                            ? "bg-zinc-100 dark:bg-zinc-800/60"
                            : "hover:bg-zinc-50 dark:hover:bg-zinc-800/30",
                        ].join(" ")}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium">
                              {clampTitle(m.title || m.content.split("\n")[0] || "")}
                            </div>
                            <div className="mt-1 line-clamp-2 text-xs text-zinc-500 dark:text-zinc-400">
                              {(m.content || "").trim() ? m.content.trim() : "내용 없음"}
                            </div>
                          </div>
                          <div className="shrink-0 text-[11px] text-zinc-500 dark:text-zinc-400">
                            {formatTime(m.updatedAt)}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Right: editor */}
        <main className="flex flex-1 flex-col gap-3">
          <div className="rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/30">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs text-zinc-500 dark:text-zinc-400">제목</div>
                <input
                  value={draftTitle}
                  onChange={(e) => {
                    const v = e.target.value;
                    setDraftTitle(v);
                    persistDraftDebounced(v, draftContent);
                  }}
                  disabled={!canEdit}
                  placeholder={selected ? "제목을 입력…" : "메모를 선택하거나 새로 만들어주세요"}
                  className="mt-2 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-zinc-400 focus:ring-2 disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-950 dark:ring-zinc-600"
                />
              </div>
              <div className="shrink-0 text-right text-xs text-zinc-500 dark:text-zinc-400">
                {selected ? (
                  <>
                    <div>생성: {formatTime(selected.createdAt)}</div>
                    <div>수정: {formatTime(selected.updatedAt)}</div>
                  </>
                ) : (
                  <div>선택된 메모 없음</div>
                )}
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/30">
            <div className="flex h-full flex-col">
              <div className="border-b border-zinc-100 px-3 py-2 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                내용 (자동 저장)
              </div>
              <textarea
                value={draftContent}
                onChange={(e) => {
                  const v = e.target.value;
                  setDraftContent(v);
                  persistDraftDebounced(draftTitle, v);
                }}
                disabled={!canEdit}
                placeholder={selected ? "여기에 메모를 입력…" : "왼쪽에서 메모를 선택하거나 ‘새 메모’를 눌러주세요"}
                className="h-full w-full resize-none bg-transparent px-3 py-3 text-sm leading-6 outline-none disabled:opacity-60"
              />
            </div>
          </div>
        </main>
      </div>

      <footer className="border-t border-zinc-200 px-4 py-3 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        데이터는 이 브라우저의 <span className="font-medium">localStorage</span>에만 저장됩니다.
      </footer>
    </div>
  );
}

