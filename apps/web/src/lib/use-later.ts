import { type Clock, realClock } from "@game/fair-play";
import { useCallback, useEffect, useRef } from "react";

/** 타이머를 건다. 돌려준 함수를 부르면 그것 하나만 먼저 끈다 */
export type Later = (ms: number, fn: () => void) => () => void;

/**
 * 누르거나 소식을 받은 때에 거는 타이머. 화면이 사라지면 걸어 둔 것을 모두 끄고, 그 뒤에 거는 것은 받지 않는다.
 * 떠난 화면의 소리가 나거나 다른 화면으로 옮겨 가는 일을 막는다. 돌려준 함수는 `clock`이 같으면 그대로다
 */
export function useLater(clock: Clock = realClock): Later {
  const stops = useRef(new Set<() => void>());
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    const running = stops.current;
    return () => {
      gone.current = true;
      for (const stop of running) stop();
      running.clear();
    };
  }, []);
  return useCallback(
    (ms, fn) => {
      if (gone.current) return () => {};
      const stop = clock.after(ms, () => {
        stops.current.delete(stop);
        fn();
      });
      stops.current.add(stop);
      return () => {
        stops.current.delete(stop);
        stop();
      };
    },
    [clock],
  );
}
