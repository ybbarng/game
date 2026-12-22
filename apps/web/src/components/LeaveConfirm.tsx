"use client";

import { useEffect, useRef } from "react";

import { useLeaveConfirm } from "@/game/screen-history";

/**
 * 온라인 판을 뒤로가기로 떠나려 할 때 묻는 페이지 안 확인창(useScreenHistory 가 연다).
 * 브라우저의 confirm()은 쓰지 않는다.
 */
export function LeaveConfirm() {
  const open = useLeaveConfirm((s) => s.open);
  const close = useLeaveConfirm((s) => s.close);
  const stay = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    // 실수로 나가지 않게 "계속하기"에 먼저 초점을 둔다
    stay.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!open) return null;
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="leave-confirm-title"
      data-leave-confirm
      // 판 층(화투 판 230·알림 350·설정 500)보다 위에 둔다. 전에는 100이라 화투 판에서 「나가기」가 가려졌다
      className="wrap-anywhere fixed inset-0 z-[900] grid place-items-center break-keep bg-black/60 p-4"
    >
      <div className="flex w-full max-w-xs flex-col gap-4 rounded-2xl border border-white/15 bg-neutral-900 p-5 text-center shadow-2xl">
        <p id="leave-confirm-title" className="font-bold">
          {open.message}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            ref={stay}
            onClick={close}
            className="rounded-xl bg-white/10 px-3 py-2.5 hover:bg-white/15"
          >
            계속하기
          </button>
          <button
            type="button"
            onClick={() => {
              const leave = open.onLeave;
              close();
              leave();
            }}
            className="rounded-xl bg-red-600 px-3 py-2.5 font-bold hover:bg-red-500"
          >
            나가기
          </button>
        </div>
      </div>
    </div>
  );
}
