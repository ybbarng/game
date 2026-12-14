/*
 * 수 배우기 문제에서 「정답 보기」를 누른 뒤 매 수 보일 다음 수(docs/23).
 * 문제 데이터에는 첫 수만 있고, 그 뒤 수는 판정(`judgeMove`)이 맞다고 하는 수로 정한다.
 * 보일 수는 판정이 맞다고 하는 수 가운데 하나이고, 화면은 보인 그 수 하나만 두게 한다.
 */

export type Verdict = "solved" | "next" | "wrong";

/**
 * 후보 차례로 다음 수를 고른다: 바로 끝내는 수(`finishes`가 거르고 판정이 「푼 것」이라 하는 수)가 있으면 그 수,
 * 없으면 판정이 맞다고 하는 첫 수. 맞는 수가 없으면 null.
 * `finishes`는 판정보다 가벼운 거르기다(판정이 무거운 게임에서 모든 후보를 두 번 판정하지 않게)
 */
export function nextAccepted<M>(
  candidates: readonly M[],
  judge: (move: M) => Verdict,
  finishes: (move: M) => boolean,
): M | null {
  const done = candidates.find((m) => finishes(m) && judge(m) === "solved");
  if (done !== undefined) return done;
  return candidates.find((m) => judge(m) !== "wrong") ?? null;
}
