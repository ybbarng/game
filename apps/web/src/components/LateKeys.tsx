"use client";

import { cn } from "@/lib/cn";
import { lateKeysText, useFairBar } from "@/net/fair-bar";

/** 암호화방: 카드 열쇠가 오래 오지 않는 사람을 알린다. 방장은 게임을 끝낼 수 있다 */
export function LateKeys({
  nameOf,
  className,
}: {
  nameOf: (seat: number) => string;
  className: string;
}) {
  const { lateKeys, offline, incident, endGame } = useFairBar();
  const text = incident ? null : lateKeysText(lateKeys, offline, nameOf);
  if (!text) return null;
  return (
    <div
      role="status"
      className={cn(
        "wrap-anywhere flex flex-wrap items-center justify-center gap-2 break-keep text-center text-sm",
        className,
      )}
    >
      {text}
      {endGame && (
        <button
          type="button"
          onClick={endGame}
          className="rounded-lg bg-rose-500 px-3 py-1 font-semibold"
        >
          그만하기
        </button>
      )}
    </div>
  );
}
