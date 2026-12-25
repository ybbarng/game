import { realClock } from "@game/fair-play/clock";
import { useEffect, useState } from "react";

import { KeepJosa } from "@/components/KeepJosa";
import { KickButton } from "@/components/KickButton";
import { LiveBox } from "@/components/LiveBox";
import { useRematch } from "@/net/rematch-store";

/** 첫 판을 나누는 데 이보다 오래 걸리면 친구 줄을 보인다. 금방 나뉘는 판에서는 줄이 깜빡이지 않는다 */
export const SLOW_DEAL_MS = 5_000;

/** 낮은 화면에서는 결과 상자가 굴러가 새로 나온 줄이 상자 밖에 놓인다. 나올 때 한 번 보이는 곳으로 굴린다 */
const intoView = (note: Element | null | undefined): void =>
  note?.scrollIntoView?.({ block: "nearest" });

/** 친구가 많아 까닭과 친구 줄이 다 들어가지 않으면 앞의 까닭부터 보인다 */
const listIntoView = (list: Element | null): void => {
  intoView(list);
  intoView(list?.previousElementSibling);
};

/**
 * 방장의 결과 화면에서 「한 판 더」가 시작되지 못했을 때, 단추 줄 아래에 까닭과 친구들을 보인다. 끊긴 친구를 내보내면
 * 기다리지 않고 다시 시작할 수 있다. 감싸는 단추 줄은 `flex-wrap`이다
 */
export function RematchFriends() {
  const { busy, waiting, kick } = useRematch();
  const dealing = waiting?.why === "dealing";
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!dealing) return;
    const cancel = realClock.after(SLOW_DEAL_MS, () => setSlow(true));
    return () => {
      cancel();
      setSlow(false);
    };
  }, [dealing]);
  const stopped = waiting?.why === "stopped" && !busy ? waiting : null;
  const friends = (stopped ?? (dealing && slow ? waiting : null))?.friends;
  return (
    <>
      <LiveBox className="order-last basis-full">
        {stopped?.text && (
          <p
            ref={intoView}
            data-rematch-note
            className="break-keep rounded-xl bg-amber-700/80 px-3 py-2 text-center text-sm text-white wrap-anywhere"
          >
            <KeepJosa text={stopped.text} />
          </p>
        )}
      </LiveBox>
      {friends && friends.length > 0 && (
        <ul
          ref={listIntoView}
          data-rematch-note
          aria-label="함께하던 친구"
          className="order-last flex basis-full flex-col gap-1"
        >
          {friends.map((f) => (
            <li
              key={f.seat}
              className="flex min-h-11 items-center justify-between gap-2 rounded-lg bg-black/40 px-3 py-2 text-left text-sm text-white"
            >
              <span className="break-keep wrap-anywhere">{f.name}</span>
              <span className="flex shrink-0 items-center gap-2 text-white/70 text-xs">
                {f.connected ? "들어옴" : "연결 끊김"}
                <KickButton onClick={() => kick?.(f.seat)} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
