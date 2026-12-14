import type {
  AttackKind,
  EndgameMaterial,
  TableRule,
} from "@game/janggi-ai/endgame-table";

/*
 * 장기 끝내기 승패표가 다루는 조합(docs/60 2-4절 「남은 기물로 외통할 수 있나」).
 * 공격 쪽(초)은 궁 밖에 기물 하나나 둘(차·포·마·상·졸·사), 막는 쪽(한)은 궁만·궁과 사 하나·궁과 사 둘.
 * bench(endgame-table.strength.ts)는 묶음 하나씩 돈다(`GROUP=one` 등, 한 번에 25분 안쪽).
 */

const PIECES: readonly AttackKind[] = ["R", "C", "N", "E", "P"];

/** 같은 조합을 두 번 넣지 않는 기물 둘(종류 차례대로) */
const pairs = (kinds: readonly AttackKind[]): AttackKind[][] => {
  const out: AttackKind[][] = [];
  kinds.forEach((a, i) => {
    for (const b of kinds.slice(i)) out.push([a, b]);
  });
  return out;
};

export interface EndgameEntry {
  material: EndgameMaterial;
  rule: TableRule;
}

const both = (materials: EndgameMaterial[]): EndgameEntry[] =>
  (["score", "forbidden"] as const).flatMap((rule) =>
    materials.map((material) => ({ material, rule })),
  );

/** 묶음: 이름 → 표들 */
export const ENDGAME_GROUPS: Record<string, EndgameEntry[]> = {
  // 공격 기물 하나 × 막는 쪽 셋
  one: both(
    PIECES.flatMap((k) =>
      ([0, 1, 2] as const).map((guards) => ({ attack: [k], guards })),
    ),
  ),
  // 공격 기물 둘(사 포함) × 궁만, × 궁과 사 하나, 사가 든 둘 × 궁과 사 둘
  pair0: both(
    pairs([...PIECES, "A"]).map((attack) => ({ attack, guards: 0 as const })),
  ),
  pair1: both(
    pairs([...PIECES, "A"]).map((attack) => ({ attack, guards: 1 as const })),
  ),
  "pair-a2": both(
    pairs([...PIECES, "A"])
      .filter((a) => a.includes("A"))
      .map((attack) => ({ attack, guards: 2 as const })),
  ),
  // 사가 아닌 둘 × 궁과 사 둘(표 하나가 1억 판이 넘어 셋으로 나눈다)
  "big-r": both(
    pairs(PIECES)
      .filter((a) => a[0] === "R")
      .map((attack) => ({ attack, guards: 2 as const })),
  ),
  "big-c": both(
    pairs(PIECES)
      .filter((a) => a[0] === "C")
      .map((attack) => ({ attack, guards: 2 as const })),
  ),
  "big-nep": both(
    pairs(PIECES)
      .filter((a) => a[0] !== "R" && a[0] !== "C")
      .map((attack) => ({ attack, guards: 2 as const })),
  ),
};
