// 시험 도우미(시험에서만 불러 쓴다): 화투 「남은 패 세기·확률」의 확률을 공용 셈(count-core.ts)을 쓰지 않고 늘어놓고 센다.
// 고스톱 count-lessons.test.ts·민화투 count-lessons.test.ts가 함께 쓴다.
import { type Month, monthOf } from "@game/hwatu";

/**
 * 늘어놓고 세기: 못 본 카드를 하나씩 보며, 남 손패의 모르는 자리(`hidden`장)에 들어가는 묶음을
 * 그 달 카드가 몇 장 들었는지로 나눠 센다. 묶음마다 나머지 `rest` = `unseenIds.length` − `hidden`장은 남은 자리이고,
 * `flip`은 남은 자리 카드 가운데 어느 것이든 같은 몫으로 맨 위에 올 때 그 카드가 ○월일 확률이다.
 * `hidden`에 남 모두의 손패를 넣으면 남은 자리는 더미 전체라 `flip`은 다음 뒤집을 카드의 확률이 된다
 * (`hidden`을 한 사람 손패로만 넣으면 남은 자리에 다른 사람 손패가 섞여 `flip`은 뒤집을 카드의 확률이 아니다)
 */
export function enumerateOdds(
  unseenIds: readonly string[],
  hidden: number,
  m: Month,
) {
  const ways: number[][] = Array.from({ length: hidden + 1 }, () =>
    Array.from({ length: 5 }, () => 0),
  );
  (ways[0] as number[])[0] = 1;
  for (const id of unseenIds) {
    const isM = monthOf(id) === m ? 1 : 0;
    for (let j = hidden; j >= 1; j--)
      for (let k = 4; k >= isM; k--)
        (ways[j] as number[])[k] =
          ((ways[j] as number[])[k] ?? 0) +
          ((ways[j - 1] as number[])[k - isM] ?? 0);
  }
  const row = ways[hidden] as number[];
  const all = row.reduce((a, b) => a + b, 0);
  const u = unseenIds.filter((id) => monthOf(id) === m).length;
  const rest = unseenIds.length - hidden;
  return {
    none: (row[0] ?? 0) / all,
    held: row.slice(1).reduce((a, b) => a + b, 0) / all,
    /** 남은 자리 맨 위가 ○월일 확률(남은 자리가 없으면 0) */
    flip:
      rest === 0
        ? 0
        : row.reduce((p, w, k) => p + (w * (u - k)) / rest, 0) / all,
  };
}
