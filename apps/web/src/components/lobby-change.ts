import { type Clock, realClock } from "@game/fair-play/clock";
import { useEffect, useRef, useState } from "react";

/** 바뀐 것을 밝혀 두는 시간 */
export const CHANGE_SHOWN_MS = 3_000;

/** 바뀐 것을 밝히는 모습. 노란 단추처럼 보이지 않게 옅은 바탕과 왼쪽 막대로 하고, 글자 자리는 옮기지 않는다 */
export const CHANGED_LOOK =
  "bg-amber-300/20 shadow-[inset_3px_0_0_var(--color-amber-300)]";

/** 일반방의 뜻 */
export const HOST_HAS_ALL = "방장 기기에 모든 패가 있어요.";

/** 방 종류(암호화방이면 true)를 견준다. 같으면 null */
export const fairChange = (
  before: boolean,
  now: boolean,
): { spoken: string } | null =>
  before === now
    ? null
    : {
        spoken: now
          ? "방장이 암호화방으로 바꿨어요."
          : `방장이 일반방으로 바꿨어요. ${HOST_HAS_ALL}`,
      };

/** 화면이 보이는 동안 `ms`가 지나면 `fn`을 한 번 부른다. 가려지면 멈추고, 다시 보이면 처음부터 센다. 끄는 함수를 돌려준다 */
export function afterSeen(
  clock: Clock,
  ms: number,
  fn: () => void,
): () => void {
  let cancel = () => {};
  const restart = () => {
    cancel();
    cancel =
      document.visibilityState === "visible"
        ? clock.after(ms, () => {
            stop();
            fn();
          })
        : () => {};
  };
  const stop = () => {
    document.removeEventListener("visibilitychange", restart);
    cancel();
  };
  restart();
  document.addEventListener("visibilitychange", restart);
  return stop;
}

/**
 * 대기실에서 보고 있는 값이 바뀌면 바뀐 것을 돌려준다. `shown`은 화면이 보이는 동안 `CHANGE_SHOWN_MS`가 지나면 꺼지고,
 * 읽을 글은 낭독기가 도중에 끊지 않게 다음에 바뀔 때까지 둔다. 처음 받은 값은 바뀐 것이 아니다
 */
export function useLobbyChange<T, Change extends { spoken: string }>(
  value: T,
  /** 앞 값과 견주는 함수. 그릴 때마다 새로 만들지 않는다 */
  compare: (before: T, now: T) => Change | null,
  clock: Clock = realClock,
): { shown: Change | null; spoken: string } {
  const before = useRef(value);
  const [change, setChange] = useState<Change | null>(null);
  const [seen, setSeen] = useState<Change | null>(null);
  // 대기실 소식(누가 들어옴 등)마다 값을 새로 만들므로 매번 내용으로 견준다
  useEffect(() => {
    const next = compare(before.current, value);
    before.current = value;
    if (next) setChange(next);
  }, [value, compare]);
  useEffect(() => {
    if (!change) return;
    return afterSeen(clock, CHANGE_SHOWN_MS, () => setSeen(change));
  }, [change, clock]);
  return {
    shown: change === seen ? null : change,
    spoken: change?.spoken ?? "",
  };
}
