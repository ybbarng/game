import { vi } from "vitest";

/** 시험용: 화면에 차례를 넘긴 횟수를 센다. 쓴 뒤 `vi.unstubAllGlobals()` */
export function countTurns(): () => number {
  let turns = 0;
  const Real = MessageChannel;
  vi.stubGlobal(
    "MessageChannel",
    class extends Real {
      constructor() {
        super();
        turns++;
      }
    },
  );
  return () => turns;
}

/** 시험용: 시계를 볼 때마다 1초가 지난 것으로 해, 넘길 수 있는 자리마다 차례를 넘기게 한다. 쓴 뒤 `vi.restoreAllMocks()` */
export function slowClock(): void {
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => {
    now += 1000;
    return now;
  });
}
