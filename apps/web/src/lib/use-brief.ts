import { useEffect, useRef, useState } from "react";

/**
 * 자리마다 잠깐 띄우는 표시(「원카드!」 말풍선, 「뽕!」). `step`이 바뀔 때마다 `next`에 든 자리를 `ms` 동안 띄운다.
 * 떠 있는 동안 다음 걸음이 와도 먼저 뜬 것은 제때 사라지고, 같은 자리에 새로 뜬 것은 처음부터 다시 잰다.
 * `step`은 걸음마다 한 번만 바뀌는 값이다(그릴 때마다 새로 만든 배열을 넘기면 계속 다시 뜬다)
 */
export function useBrief<V>(
  next: ReadonlyMap<number, V>,
  step: unknown,
  ms: number,
): ReadonlyMap<number, V> {
  const [shown, setShown] = useState<ReadonlyMap<number, { value: V }>>(
    new Map(),
  );
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  // biome-ignore lint/correctness/useExhaustiveDependencies: 새 걸음이 올 때만 띄운다
  useEffect(() => {
    if (next.size === 0) return;
    const added = new Map([...next].map(([seat, value]) => [seat, { value }]));
    setShown((old) => new Map([...old, ...added]));
    const id = setTimeout(() => {
      timers.current.delete(id);
      setShown(
        (old) =>
          new Map([...old].filter(([seat, it]) => added.get(seat) !== it)),
      );
    }, ms);
    // 여기서 정리 함수로 끄면 다음 걸음이 올 때 지울 타이머가 꺼져 표시가 계속 남는다
    timers.current.add(id);
  }, [step]);
  useEffect(() => {
    const running = timers.current;
    return () => {
      for (const id of running) clearTimeout(id);
      running.clear();
    };
  }, []);
  return new Map([...shown].map(([seat, it]) => [seat, it.value]));
}
