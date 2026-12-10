"use client";
// 관리자 — 공지 수정. 시트에 한 줄만 두는 구조라 "추가"가 아니라 항상 덮어쓴다.
// 주소를 적으면 홈 공지에 지도가 따라 붙는다.
// 시간·상대팀·경기장은 저장할 때 다음 경기에도 같이 들어간다(경기 수정에 또 적지 않게).

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil } from "lucide-react";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "../ui/drawer";
import { koreanDate } from "../../lib/format-date";

export interface NoticeMatch {
  id: number;
  date: string;
  time: string;
  opponent: string;
  location: string;
}

const decided = (v: string) => (v === "미정" ? "" : v);

export default function NoticeEditor({
  initial,
  match,
  open: controlledOpen,
  onOpenChange,
}: {
  initial: { title: string; content: string; important: boolean; location: string };
  /** 같이 고칠 다음 경기. 없으면 공지만 저장한다. */
  match: NoticeMatch | null;
  /** 주면 바깥(계정 메뉴·소식 시트)이 연다. 이때는 자체 "편집" 버튼을 그리지 않는다. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const [ownOpen, setOwnOpen] = useState(false);
  const controlled = controlledOpen !== undefined;
  const open = controlled ? controlledOpen : ownOpen;
  const setOpen = (next: boolean) => (controlled ? onOpenChange?.(next) : setOwnOpen(next));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState(initial);
  const [game, setGame] = useState({
    time: decided(match?.time ?? ""),
    opponent: decided(match?.opponent ?? ""),
    location: decided(match?.location ?? ""),
  });

  const save = async () => {
    if (!form.title.trim() || !form.content.trim()) {
      setError("제목과 내용은 필수입니다.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/notice", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(match ? { ...form, match: { id: match.id, ...game } } : form),
      });
      if (!res.ok) throw new Error((await res.json()).error || "저장 실패");
      router.refresh();
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장 실패");
    } finally {
      setSaving(false);
    }
  };

  const field = "app-field-surface app-control-md w-full rounded-xl px-3.5 py-2.5 font-medium";
  const label = "app-section-label mb-1.5 block text-[11px]";

  return (
    <>
      {!controlled && (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="공지 수정"
        title="공지 수정"
        className="flex w-10 shrink-0 flex-col items-center gap-0.5 whitespace-nowrap py-0.5 text-gray-400 active:opacity-60 dark:text-white/55"
      >
        <Pencil width={20} height={20} strokeWidth={2} />
        <span className="text-[11px] font-black leading-none">편집</span>
      </button>
      )}

      <Drawer open={open} onOpenChange={setOpen} repositionInputs={false}>
        <DrawerContent className="max-h-[88dvh] bg-white dark:bg-[#161618]">
          <DrawerHeader className="pb-0">
            <DrawerTitle className="text-[15px] font-bold text-gray-900 dark:text-white">
              공지사항 수정
            </DrawerTitle>
          </DrawerHeader>

          <div className="overflow-y-auto px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-4">
            <div className="flex flex-col gap-3.5">
                <div>
                  <span className={label}>제목 *</span>
                  <input
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="공지 제목"
                    enterKeyHint="next"
                    autoComplete="off"
                    className={field}
                  />
                </div>
                <div>
                  <span className={label}>내용 *</span>
                  <textarea
                    value={form.content}
                    onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
                    rows={5}
                    placeholder="공지 내용"
                    autoComplete="off"
                    className={`${field} resize-none leading-[1.7]`}
                  />
                </div>
                {match && (
                  <div className="flex flex-col gap-3 rounded-2xl border border-gray-200 p-3.5 dark:border-white/10">
                    <p className="text-[12px] font-bold text-gray-500 dark:text-white/60">
                      {koreanDate(match.date)} 경기에도 같이 저장돼요
                    </p>
                    <label>
                      <span className={label}>시작 시간</span>
                      <input
                        type="time"
                        value={game.time}
                        onChange={(e) => setGame((p) => ({ ...p, time: e.target.value }))}
                        className={field}
                      />
                    </label>
                    <label>
                      <span className={label}>상대팀</span>
                      <input
                        value={game.opponent}
                        onChange={(e) => setGame((p) => ({ ...p, opponent: e.target.value }))}
                        placeholder="상대팀 이름"
                        enterKeyHint="next"
                        autoComplete="off"
                        className={field}
                      />
                    </label>
                    <label>
                      <span className={label}>경기장</span>
                      <input
                        value={game.location}
                        onChange={(e) => {
                          const location = e.target.value;
                          setGame((p) => ({ ...p, location }));
                          // 구장이 바뀌면 지난 공지의 주소는 틀린 주소다. 새로 적은 주소는 두고 그것만 비운다.
                          setForm((p) => (p.location === initial.location ? { ...p, location: "" } : p));
                        }}
                        placeholder="예: 숭실대 대운동장"
                        enterKeyHint="next"
                        autoComplete="off"
                        className={field}
                      />
                    </label>
                  </div>
                )}
                <div>
                  <span className={label}>
                    주소{" "}
                    <span className="font-medium normal-case tracking-normal text-gray-400 dark:text-gray-600">
                      (선택 — 적으면 공지에 지도 표시)
                    </span>
                  </span>
                  <input
                    value={form.location}
                    onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                    placeholder="예: 상도동 511"
                    enterKeyHint="done"
                    autoComplete="off"
                    className={field}
                  />
                </div>

                <label className="flex items-center gap-2 text-[13px] font-bold text-gray-700 dark:text-white/70">
                  <input
                    type="checkbox"
                    checked={form.important}
                    onChange={(e) => setForm((p) => ({ ...p, important: e.target.checked }))}
                    className="h-4 w-4 accent-[var(--ud-primary)]"
                  />
                  중요 공지로 표시
                </label>

                {error && <p className="text-[12px] font-bold text-red-500">{error}</p>}

                <button
                  type="button"
                  onClick={save}
                  disabled={saving}
                  className="app-action-primary app-cta-md mt-1 flex items-center justify-center gap-1.5 rounded-2xl py-3 font-black disabled:opacity-40"
                >
                  {saving && <Loader2 width={15} height={15} className="animate-spin" />}
                  저장하기
                </button>
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
