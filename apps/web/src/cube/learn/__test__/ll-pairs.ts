// 시험 도우미: 강 덩어리 글이 말하는 「어느 짝이 흐트러졌나」를 엔진 상태로 맞춰 보기(전체 OLL·PLL 강, docs/57 3절 4).
// 짝은 F2L 자리 넷(앞-오른쪽·앞-왼쪽·뒤-오른쪽·뒤-왼쪽)이고, 그 자리 코너 블럭·엣지 블럭 스티커가 지금 센터 색과 모두 같으면
// 제자리다(큐브 돌리기 y 뒤에는 돌린 방향의 이름).
import { faceColors } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

// 면 번호(엔진 차례 U R F D L B)
const R = 1;
const F = 2;
const D = 3;
const L = 4;
const B = 5;

export const PAIR_NAMES = [
  "앞-오른쪽",
  "앞-왼쪽",
  "뒤-오른쪽",
  "뒤-왼쪽",
] as const;
export type PairName = (typeof PAIR_NAMES)[number];

const STICKERS: Record<PairName, [number, number][]> = {
  "앞-오른쪽": [
    [F, 5],
    [F, 8],
    [R, 3],
    [R, 6],
    [D, 2],
  ],
  "앞-왼쪽": [
    [F, 3],
    [F, 6],
    [L, 5],
    [L, 8],
    [D, 0],
  ],
  "뒤-오른쪽": [
    [R, 5],
    [R, 8],
    [B, 3],
    [B, 6],
    [D, 8],
  ],
  "뒤-왼쪽": [
    [B, 5],
    [B, 8],
    [L, 3],
    [L, 6],
    [D, 6],
  ],
};

/** 지금 흐트러진 짝(3×3) */
export function brokenPairs(s: PuzzleState): PairName[] {
  const c = faceColors(3, s);
  return PAIR_NAMES.filter((p) =>
    STICKERS[p].some(([f, i]) => c[f * 9 + i] !== c[f * 9 + 4]),
  );
}

const NAME = "(?:앞|뒤)-(?:오른쪽|왼쪽)";
const LIST = `(${NAME}(?:·${NAME})*)`;

/** 글이 말하는 짝 흐트러짐: 정확히 그 짝들(exact)이거나 적어도 그 짝들(atLeast), 모두 제자리(none) */
export type PairClaim =
  | { kind: "exact"; pairs: PairName[] }
  | { kind: "atLeast"; pairs: PairName[] }
  | { kind: "fixed"; pairs: PairName[] }
  | { kind: "none" };

const split = (s: string) => s.split("·") as PairName[];

export function pairClaims(says: string): PairClaim[] {
  const out: PairClaim[] = [];
  for (const m of says.matchAll(
    new RegExp(`${LIST} 짝(?:만 흐트러|뿐이에요)`, "g"),
  ))
    out.push({ kind: "exact", pairs: split(m[1] as string) });
  for (const m of says.matchAll(
    new RegExp(`${LIST} 짝(?:이|도|까지|을) 흐트러`, "g"),
  ))
    out.push({ kind: "atLeast", pairs: split(m[1] as string) });
  for (const m of says.matchAll(new RegExp(`${LIST} 짝을 위 층으로 꺼내`, "g")))
    out.push({ kind: "atLeast", pairs: split(m[1] as string) });
  // 「앞-오른쪽 짝을 위 층으로 꺼내요. 다른 짝은 제자리예요.」는 정확히 그 짝들
  for (const m of says.matchAll(
    new RegExp(`${LIST} 짝을 위 층으로 꺼내요\\. 다른 짝은 제자리예요`, "g"),
  ))
    out.push({ kind: "exact", pairs: split(m[1] as string) });
  for (const m of says.matchAll(
    new RegExp(`${LIST} 짝은 제자리로 돌아(?:와|오)`, "g"),
  ))
    out.push({ kind: "fixed", pairs: split(m[1] as string) });
  if (/네 짝 모두 흐트러져/.test(says))
    out.push({ kind: "exact", pairs: [...PAIR_NAMES] });
  if (/짝을 (?:모두 |한꺼번에 )?제자리에 넣어요/.test(says))
    out.push({ kind: "none" });
  return out;
}

/** 글의 짝 주장이 상태와 맞나(틀린 주장 설명 목록, 맞으면 빈 배열) */
export function pairClaimErrors(says: string, s: PuzzleState): string[] {
  const now = brokenPairs(s);
  const errs: string[] = [];
  for (const c of pairClaims(says)) {
    if (c.kind === "none" && now.length > 0)
      errs.push(`제자리라 했는데 흐트러짐: ${now.join("·")}`);
    if (
      c.kind === "exact" &&
      [...c.pairs].sort().join() !== [...now].sort().join()
    )
      errs.push(`${c.pairs.join("·")}만이라 했는데 ${now.join("·") || "없음"}`);
    if (c.kind === "fixed" && c.pairs.some((p) => now.includes(p)))
      errs.push(
        `${c.pairs.join("·")}이 돌아왔다 했는데 흐트러짐: ${now.join("·")}`,
      );
    if (c.kind === "atLeast" && !c.pairs.every((p) => now.includes(p)))
      errs.push(
        `${c.pairs.join("·")}이 흐트러졌다 했는데 ${now.join("·") || "없음"}`,
      );
  }
  return errs;
}
