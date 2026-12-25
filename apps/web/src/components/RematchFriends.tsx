import { realClock } from "@game/fair-play/clock";
import { useEffect, useState } from "react";

import { KeepJosa } from "@/components/KeepJosa";
import { KickButton } from "@/components/KickButton";
import { LiveBox } from "@/components/LiveBox";
import { useRematch } from "@/net/rematch-store";

/** 첫 판을 나누는 데 이보다 오래 걸리면 끊긴 친구의 줄을 보인다. 금방 나뉘는 판에서는 줄이 깜빡이지 않는다 */
export const SLOW_DEAL_MS = 5_000;
/** 이보다 오래 걸리면 이어져 있지만 답이 없는 친구의 줄도 보인다. 줄이 나올지는 `SLOW_DEAL_MS`마다 본다 */
export const SILENT_FRIEND_MS = 30_000;

/** 친구가 있어야 하는 게임인데 방에 친구가 없다. 대기실의 시작 단추와 결과 화면이 함께 쓴다 */
export const FRIEND_NEEDED = "친구가 들어오면 시작할 수 있어요.";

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
  const { blocked, busy, waiting, kick } = useRematch();
  const dealing = waiting?.why === "dealing";
  // 첫 판을 나누기 시작한 뒤 지난 시간
  const [waited, setWaited] = useState(0);
  useEffect(() => {
    if (!dealing) return;
    let cancel = () => {};
    const next = () => {
      cancel = realClock.after(SLOW_DEAL_MS, () => {
        setWaited((ms) => ms + SLOW_DEAL_MS);
        next();
      });
    };
    next();
    return () => {
      cancel();
      setWaited(0);
    };
  }, [dealing]);
  const stopped = waiting?.why === "stopped" && !busy ? waiting : null;
  // 답한 친구가 없어 기다리는 글이 있으면, 그 글이 말하는 친구 줄도 바로 보인다
  const silence = dealing && waiting.text ? waiting : null;
  const late = silence ?? (dealing && waited > 0 ? waiting : null);
  const silent =
    late && (silence || waited >= SILENT_FRIEND_MS) ? late.waitsFor() : [];
  const friends =
    stopped?.friends ??
    late?.friends.filter((f) => !f.connected || silent.includes(f.seat)) ??
    [];
  // 친구가 있어야 하는 게임인데 방에 친구가 한 명도 없어 「한 판 더」가 꺼져 있다
  const alone = blocked && !busy && (waiting?.friends.length ?? 0) === 0;
  const notes = [(stopped ?? silence)?.text, alone && FRIEND_NEEDED].filter(
    (t) => !!t,
  );
  return (
    <LiveBox partly className="order-last flex basis-full flex-col gap-2">
      {(notes as string[]).map((text) => (
        <p
          key={text}
          ref={intoView}
          data-rematch-note
          className="break-keep rounded-xl bg-amber-700/80 px-3 py-2 text-center text-sm text-white wrap-anywhere"
        >
          <KeepJosa text={text} />
        </p>
      ))}
      {friends.length > 0 && (
        <ul
          ref={listIntoView}
          data-rematch-note
          aria-label="함께하던 친구"
          className="flex flex-col gap-1"
        >
          {friends.map((f) => (
            <li
              key={f.seat}
              className="flex min-h-11 items-center justify-between gap-2 rounded-lg bg-black/40 px-3 py-2 text-left text-sm text-white"
            >
              <span className="break-keep wrap-anywhere">{f.name}</span>
              <span className="flex shrink-0 items-center gap-2 text-white/70 text-xs">
                {f.connected ? "들어옴" : "연결 끊김"}
                <KickButton name={f.name} onClick={() => kick?.(f.seat)} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </LiveBox>
  );
}
