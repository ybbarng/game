// Cubie 공식 연습의 3×3 다른 해법 단계(docs/47 16-53). 사이트 공식 연습(stages.ts)에 없는 해법이고 Cubie에만 보인다.
// 상황은 그 해법 강이 단계 첫머리에서 모든 경우를 훑는 경우 표(learn/beginner-cases.ts)를 그대로 옮긴다: 상황 id·이름은
// 표의 경우 id·그림 글, 상황 만들기는 표 그림을 만드는 수(맞춘 큐브에서, 단계의 쥐기를 뺀 나머지), 가리기는 표의 가리기.
// 공식은 새로 짓지 않는다. 그 시작 모양에서 강의 경우별 정해진 길(learn/*-path.ts)이 내는 수 그대로다(쥐는 y·U까지).
// 그래서 강이 「이 모양이면 → 이렇게 쥐고 → 이 공식 n번」으로 가르친 것을 그대로 되풀이한다.
import { applyMoves, parseMoves, solvedCube } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

import {
  BEGINNER_CASE_SHEETS,
  type BeginnerCaseSheet,
} from "../learn/beginner-cases";
import { goalMet } from "../learn/judge";
import {
  EO_CHECK,
  PETRUS_EO_FOUR,
  PETRUS_EO_QUIZ,
  PETRUS_EO_TWO,
} from "../learn/lessons-zz";
import { setupFor } from "../learn/notation";
import {
  type OneAlgStageId,
  oneAlgMoves,
  runOneAlgStage,
} from "../learn/one-alg-path";
import {
  runPetrusBlock,
  runPetrusEo,
  runPetrusF2l,
  stepMovesPetrusBlock,
  stepMovesPetrusEo,
  stepMovesPetrusF2l,
} from "../learn/petrus-path";
import {
  runTwistFirstStage,
  type TwistFirstStageId,
  twistFirstMoves,
} from "../learn/twist-first-path";
import type { GoalName, MaskName } from "../learn/types";
import { nextEo, runZz, stepMovesZz } from "../learn/zz-path";
import type { AnyStage, DrillCase, MoreMethod } from "./types";

/** 해법 묶음 이름(사이트 해법 카드 이름, learn/solve-map.ts) */
export const MORE_METHOD_TITLE: Record<MoreMethod, string> = {
  "twist-first": "처음 맞추기(코너 방향 먼저)",
  "one-alg": "공식 하나로 맞추기",
  petrus: "페트루스",
};

type SheetId = keyof typeof BEGINNER_CASE_SHEETS;
/** 경우 표에서 연습 단계가 읽는 것 */
type CaseTable = Pick<BeginnerCaseSheet, "title" | "mask" | "cases">;

interface SheetSpec {
  id: string;
  title: string;
  /** 사이트 공식 연습에 있는 해법(ZZ)이면 그 해법 묶음에 든다 */
  method: MoreMethod | "zz";
  /**
   * 경우 표(여럿이면 차례대로 잇고, 표마다 모양 묶음으로 가른다). 경우 표가 없는 단계는 강 쪽이 보여 주는 상황으로
   * 같은 꼴의 표를 직접 둔다
   */
  sheets: readonly (SheetId | CaseTable)[];
  hold: "" | "z2";
  goal: GoalName;
  /** 그 시작 모양에서 강의 정해진 길이 내는 수 */
  solve: (s: PuzzleState) => string;
  /** 표에 있어도 연습 상황이 아닌 경우: 윗면만 돌리면 끝나는 그림(시작이 이미 통과 모양). 「끝」 그림은 늘 뺀다 */
  skip?: readonly string[];
}

const join = (xs: string[]) => xs.filter(Boolean).join(" ");

/** 표 그림을 만드는 수에서 단계의 쥐기를 뗀다(표는 맞춘 큐브에서 쥐기까지 친 수다) */
function setupOf(spec: SheetSpec, alg: string): string {
  const words = alg.split(/\s+/).filter(Boolean);
  if (!spec.hold) {
    if (/^[xyz]/.test(words[0] ?? ""))
      throw new Error(`${spec.id}: 쥐기 없는 단계인데 큐브 돌리기로 시작함`);
    return words.join(" ");
  }
  if (words[0] !== spec.hold)
    throw new Error(`${spec.id}: 그림 수가 쥐기(${spec.hold})로 시작하지 않음`);
  return words.slice(1).join(" ");
}

function sheetStage(spec: SheetSpec): AnyStage {
  const sheets: CaseTable[] = spec.sheets.map((s) =>
    typeof s === "string" ? BEGINNER_CASE_SHEETS[s] : s,
  );
  const masks = [...new Set(sheets.map((s) => s.mask ?? "all"))];
  if (masks.length !== 1) throw new Error(`${spec.id}: 표마다 가리기가 다름`);
  const skip = new Set(["done", ...(spec.skip ?? [])]);
  const seen = new Set<string>();
  const cases: DrillCase[] = [];
  for (const sheet of sheets)
    for (const c of sheet.cases) {
      if (skip.has(c.id)) continue;
      // 같은 경우가 다른 모습으로 한 번 더 나오면(아랫면을 돌려 둔 그림) 뒤에 숫자를 붙여 가른다
      let id = `${spec.id}-${c.id}`;
      for (let k = 2; seen.has(id); k++) id = `${spec.id}-${c.id}-${k}`;
      seen.add(id);
      const setup = setupOf(spec, c.alg);
      const start = applyMoves(
        3,
        solvedCube(3),
        parseMoves(3, join([spec.hold, setup])),
      );
      const alg = spec.solve(start);
      if (!alg) throw new Error(`${id}: 정해진 길이 수를 내지 않음`);
      cases.push({
        id,
        name: c.caption,
        ...(sheets.length > 1 ? { group: sheet.title } : {}),
        algs: [alg],
        setup,
      });
    }
  return {
    id: spec.id,
    title: spec.title,
    method: spec.method,
    hold: spec.hold,
    mask: masks[0] as MaskName,
    // 흰 면 아래로 쥔 단계는 윗면을 돌려 둔 채 낸다(Cubie 상황 만들기와 같다)
    auf: spec.hold === "z2",
    goal: () => spec.goal,
    cases,
  };
}

const twistFirst =
  (stage: TwistFirstStageId) =>
  (s: PuzzleState): string =>
    join(runTwistFirstStage(stage, s).steps.map(twistFirstMoves));

const oneAlg =
  (stage: OneAlgStageId) =>
  (s: PuzzleState): string =>
    join(runOneAlgStage(stage, s).steps.map(oneAlgMoves));

const petrusF2l = (s: PuzzleState): string =>
  join(runPetrusF2l(s).steps.map(stepMovesPetrusF2l));

const petrusBlock =
  (until: "222" | "223") =>
  (s: PuzzleState): string =>
    join(runPetrusBlock(s, until).steps.map(stepMovesPetrusBlock));

const petrusEo = (s: PuzzleState): string =>
  join(runPetrusEo(s).steps.map(stepMovesPetrusEo));

const zzEo = (s: PuzzleState): string =>
  join(runZz(s, nextEo).steps.map(stepMovesZz));

/**
 * ZZ 엣지 방향도 경우 표 없이 규칙을 글로 가르친다(lessons-zz.ts 「엣지 방향」). 강의 해 보기 둘을 표로 둔다. 이름은 강
 * 글이 그 상황을 부르는 말이다
 */
const ZZ_EO_TABLE: CaseTable = {
  title: "엣지 방향",
  mask: "eo-edges",
  cases: [
    {
      id: "front-three",
      alg: setupFor("U F", "z2"),
      caption: "나쁜 엣지 셋이 앞면에, 하나가 위 층",
      action: "",
    },
    {
      id: "scattered",
      alg: setupFor(EO_CHECK, "z2"),
      caption: "나쁜 엣지가 여럿 흩어짐",
      action: "",
    },
  ],
};

/**
 * 페트루스 엣지 방향은 경우 표 없이 규칙을 글로 가르친다(lessons-zz.ts). 강이 보여 주는 상황 셋(물음 하나, 해 보기
 * 둘)을 표로 둔다. 이름은 강 글이 그 상황을 부르는 말(나쁜 엣지 자리)이다
 */
const PETRUS_EO_TABLE: CaseTable = {
  title: "엣지 방향",
  mask: "eo-edges",
  cases: [
    {
      id: "two-ub",
      alg: PETRUS_EO_QUIZ,
      caption: "나쁜 엣지 둘: 앞-오른쪽, 위-뒤",
      action: "",
    },
    {
      id: "two-dr",
      alg: PETRUS_EO_TWO,
      caption: "나쁜 엣지 둘: 아래-오른쪽, 위-왼쪽",
      action: "",
    },
    {
      id: "four",
      alg: PETRUS_EO_FOUR,
      caption: "나쁜 엣지 넷: 앞-오른쪽, 위-왼쪽, 뒤-오른쪽, 위-앞",
      action: "",
    },
  ],
};

const SPECS: SheetSpec[] = [
  // 처음 맞추기(코너 방향 먼저, lessons-twist-first.ts): 흰 십자·첫 층 코너는 흰 면 위, 둘째 층부터 흰 면 아래
  {
    id: "tf-cross",
    title: "흰 십자",
    method: "twist-first",
    sheets: ["beginner-tf-cross"],
    hold: "",
    goal: "white-cross",
    solve: twistFirst("cross"),
  },
  {
    id: "tf-corners",
    title: "첫 층 코너",
    method: "twist-first",
    sheets: ["beginner-tf-corners"],
    hold: "",
    goal: "first-layer",
    solve: twistFirst("corners"),
  },
  {
    id: "tf-second",
    title: "둘째 층 엣지",
    method: "twist-first",
    sheets: ["beginner-tf-second"],
    hold: "z2",
    goal: "second-layer",
    solve: twistFirst("second"),
  },
  {
    id: "tf-eo",
    title: "엣지 방향",
    method: "twist-first",
    sheets: ["beginner-tf-eo"],
    hold: "z2",
    goal: "yellow-cross",
    solve: twistFirst("eo"),
  },
  {
    id: "tf-ep",
    title: "엣지 위치",
    method: "twist-first",
    sheets: ["beginner-tf-ep"],
    hold: "z2",
    goal: "yellow-edges",
    solve: twistFirst("ep"),
    skip: ["align"],
  },
  {
    id: "tf-twist",
    title: "코너 방향",
    method: "twist-first",
    sheets: ["beginner-tf-twist"],
    hold: "z2",
    goal: "oll",
    solve: twistFirst("twist"),
  },
  {
    id: "tf-place",
    title: "코너 위치",
    method: "twist-first",
    sheets: ["beginner-tf-place"],
    hold: "z2",
    goal: "solved",
    solve: twistFirst("place"),
  },
  // 공식 하나로 맞추기(lessons-one-alg.ts): 흰 십자는 처음 맞추기 강의 눈으로 맞추기라 공식 연습이 없다. 첫 층 코너부터
  // 흰 면 아래, 위 코너 방향만 노란 면 아래(흰 면 위)
  {
    id: "oa-corners",
    title: "첫 층 코너",
    method: "one-alg",
    sheets: ["beginner-oa-corners"],
    hold: "z2",
    goal: "first-layer",
    solve: oneAlg("corners"),
  },
  {
    id: "oa-second",
    title: "둘째 층 엣지",
    method: "one-alg",
    sheets: ["beginner-oa-second"],
    hold: "z2",
    goal: "second-layer",
    solve: oneAlg("second"),
  },
  {
    id: "oa-eo",
    title: "노란 십자",
    method: "one-alg",
    sheets: ["beginner-oa-eo"],
    hold: "z2",
    goal: "yellow-cross",
    solve: oneAlg("eo"),
  },
  {
    id: "oa-ep",
    title: "위 엣지 위치",
    method: "one-alg",
    sheets: ["beginner-oa-ep"],
    hold: "z2",
    goal: "yellow-edges",
    solve: oneAlg("ep"),
    skip: ["align"],
  },
  {
    id: "oa-twist",
    title: "위 코너 방향",
    method: "one-alg",
    sheets: ["beginner-oa-twist"],
    hold: "",
    goal: "oll",
    solve: oneAlg("twist"),
  },
  {
    id: "oa-place",
    title: "위 코너 위치",
    method: "one-alg",
    sheets: ["beginner-oa-place"],
    hold: "z2",
    goal: "solved",
    solve: oneAlg("place"),
  },
  // ZZ(lessons-zz.ts): 엣지 방향. 블록 짝 넣기와 마지막 층은 사이트 공식 연습 단계(stages.ts)에 있다
  {
    id: "zz-eo",
    title: "엣지 방향",
    method: "zz",
    sheets: [ZZ_EO_TABLE],
    hold: "z2",
    goal: "eo",
    solve: zzEo,
  },
  // 페트루스(petrus-path.ts): 노란 면 위로 쥐고 흰 쪽에 블록을 쌓는다. 블록 단계는 짝 넣기 표 다음에 짝 조각이 위 층 밖인 표
  {
    id: "pt-222",
    title: "2×2×2",
    method: "petrus",
    sheets: ["beginner-pt-bl-pair", "beginner-pt-bl-out"],
    hold: "z2",
    goal: "petrus-222",
    solve: petrusBlock("222"),
  },
  {
    id: "pt-223",
    title: "2×2×3",
    method: "petrus",
    sheets: ["beginner-pt-fl-pair", "beginner-pt-fl-out"],
    hold: "z2",
    goal: "petrus-223",
    solve: petrusBlock("223"),
  },
  {
    id: "pt-eo",
    title: "엣지 방향",
    method: "petrus",
    sheets: [PETRUS_EO_TABLE],
    hold: "z2",
    goal: "eo",
    solve: petrusEo,
  },
  {
    id: "pt-f2l",
    title: "F2L 마무리",
    method: "petrus",
    sheets: ["beginner-pt-base", "beginner-pt-out", "beginner-pt-pair"],
    hold: "z2",
    goal: "petrus-f2l",
    solve: petrusF2l,
  },
];

/** 3×3 다른 해법 단계(해법 카드 차례) */
export const MORE_STAGES: AnyStage[] = SPECS.map(sheetStage);

/** 시작 모양(윗면 돌리기 없이)이 이미 통과 모양인가(시험용) */
export const startsAtGoal = (stage: AnyStage, c: DrillCase): boolean =>
  goalMet(
    3,
    applyMoves(
      3,
      solvedCube(3),
      parseMoves(3, join([stage.hold, c.setup ?? ""])),
    ),
    stage.goal(c),
  );
