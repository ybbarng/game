import { useEffect, useState } from "react";

/**
 * 온 지 `ms`가 안 된 것만 돌려준다(채팅 말풍선, 은하 반응). `items`는 온 차례다. 가장 먼저 끝날 것에 맞춰 다시 그려,
 * 뒤에 새것이 와도 먼저 온 것은 제때 사라진다
 */
export function useRecent<T extends { at: number }>(
  items: readonly T[],
  ms: number,
): T[] {
  const [drawn, setDrawn] = useState(0);
  const recent = items.filter((item) => Date.now() - item.at < ms);
  const end = recent[0] ? recent[0].at + ms : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: 타이머가 조금 일찍 울려 아직 남았으면 다시 건다(drawn)
  useEffect(() => {
    if (end === null) return;
    const id = setTimeout(() => setDrawn((n) => n + 1), end - Date.now());
    return () => clearTimeout(id);
  }, [end, drawn]);
  return recent;
}
