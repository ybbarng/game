// 첫 화면 연출의 2×2 「처음 맞추기 해법」(`2-algs`, docs/47 16-57 「2×2 홈 시연도 강의 길로」). 2×2 처음 맞추기 강의
// 경우별 정해진 길(`beginner-path-222.ts` `solve222`, 첫 층 → 윗면 → 위 층 자리)이 낸 수를 연출이 읽는 사람 해법 꼴
// (`HumanSolve`: 수 하나씩, 단계 경계, 살피는 자리)로 바꾼다. 경우 고르기와 공식은 강 자료 그대로다.
//
// - 첫 면 색: 처음 맞추기 해법이라 늘 흰색(docs/47 0절, 고정 규칙 2-1 「자동 맞추기 첫 면」). 강의 길도 흰색으로 짠다.
// - 단계: 첫 층(`first-layer`, 흰 면 위) → 윗면(`top-face`) → 위 층 자리(`top-layer`). 강이 윗면 단계 앞에 두는 뒤집기
//   z2는 첫 층 마지막 걸음 끝에 붙인다(3×3을 아는 사람 해법 `solveBeginner2`처럼 첫 층 단계가 흰 면을 아래로 내리고
//   끝난다. 연출은 첫 층 단계의 큐브 돌리기를 제 돌리기로 바꾸므로 윗면 단계 앞에 두면 두 번 뒤집힌다).
// - 살피는 자리: 걸음(경우 하나: 쥐기 + 공식)마다. 단계 첫 수는 넣지 않는다. 쥐는 수 끝과 공식 첫 수만 같은 층이면
//   합친다(아랫면을 돌려 코너 블럭을 옮긴 `D` 바로 뒤 공식이 `D'`로 시작하면 둘 다 사라진다). 공식을 n번 칠 때의 이음매는
//   합치지 않는다(윗면 공식 두 번이 `… U2 R'` + `R U …`에서 섞여 한 덩이로 보이지 않게).
// Cubie 코어 `path222.rs` `solve_222_beginner_human`이 같은 값을 낸다(공통 자료 `fixtures/hero-show.json`).
import { type HumanSolve, mergeMoves, type StageName } from "@game/cube-ai";
import { formatMove, parseMoves } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

import {
  BEGINNER_222_STAGES,
  type Path222StageId,
  type Path222Step,
  solve222,
} from "./beginner-path-222";

const STAGE_OF: Readonly<Partial<Record<Path222StageId, StageName>>> = {
  "first-layer": "first-layer",
  "top-face": "top-face",
  "top-layer": "top-layer",
};

const parse = (text: string) => (text.trim() ? parseMoves(2, text) : []);

/**
 * 걸음 하나의 수: 쥐는 수 + 공식 그대로. 쥐는 수 끝과 공식 첫 수가 같은 층이면 그 둘만 합친다(`D` + `D' R' D R` →
 * `R' D R`). 공식을 여러 번 칠 때 이음매(`… R'` + `R …`)는 합치지 않아 강에서 배운 공식이 n번 그대로 보인다
 */
function stepTokens(st: Path222Step): string[] {
  const hold = parse(st.hold);
  const alg = parse(st.alg);
  const seam = mergeMoves([...hold.slice(-1), ...alg.slice(0, 1)]);
  return [...hold.slice(0, -1), ...seam, ...alg.slice(1)].map((m) =>
    formatMove(2, m),
  );
}

/** 섞인 2×2를 2×2 처음 맞추기 강의 길로. `until`이면 그 단계까지만 낸다 */
export function solve222Human(
  state: PuzzleState,
  until?: StageName,
): HumanSolve {
  const r = solve222(state, BEGINNER_222_STAGES);
  const groups = BEGINNER_222_STAGES.map((id, i) => ({
    name: STAGE_OF[id] as StageName,
    steps: (r.steps[i] ?? []).map((st) => stepTokens(st)),
  }));
  // 강은 윗면 단계 앞에 z2를 둔다(`solve222`의 둘째 단계 수 첫머리): 첫 층 마지막 걸음 끝으로 옮긴다
  const first = groups[0]?.steps as string[][];
  if (first.length) first.at(-1)?.push("z2");
  else first.push(["z2"]);

  const moves: string[] = [];
  const stages: HumanSolve["stages"] = [];
  const looks: number[] = [];
  for (const g of groups) {
    const start = moves.length;
    for (const t of g.steps) {
      if (!t.length) continue;
      if (moves.length > start) looks.push(moves.length);
      moves.push(...t);
    }
    stages.push({ name: g.name, start, end: moves.length });
    if (g.name === until) break;
  }
  return { moves, stages, looks };
}
