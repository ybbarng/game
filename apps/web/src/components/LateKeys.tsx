"use client";

import { cn } from "@/lib/cn";
import { lateKeysText, OLD_HOST_WAIT, useFairBar } from "@/net/fair-bar";

/** 암호화방: 카드 열쇠가 오래 오지 않는 사람이나 예전 화면인 방장을 알린다. 방장은 게임을 끝낼 수 있다. `LiveBox` 안에 둔다 */
export function LateKeys({
  nameOf,
  className,
}: {
  nameOf: (seat: number) => string;
  className: string;
}) {
  const { lateKeys, offline, incident, endGame, oldHost } = useFairBar();
  const text = oldHost
    ? OLD_HOST_WAIT
    : lateKeysText(lateKeys, offline, nameOf);
  if (!text || incident) return null;
  return (
    <div
      data-fair-notice="late"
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
