// Cubie 공식 연습의 3×3 다른 해법 단계(docs/47 16-53). 사이트 공식 연습(stages.ts)에 없는 해법이고 Cubie에만 보인다.
// 상황은 그 해법 강이 단계 첫머리에서 모든 경우를 훑는 경우 표(learn/beginner-cases.ts)를 그대로 옮긴다: 상황 id·이름은
// 표의 경우 id·그림 글, 상황 만들기는 표 그림을 만드는 수(맞춘 큐브에서, 단계의 쥐기를 뺀 나머지), 가리기는 표의 가리기.
// 공식은 새로 짓지 않는다. 그 시작 모양에서 강의 경우별 정해진 길(learn/*-path.ts)이 내는 수 그대로다(쥐는 y·U까지).
// 그래서 강이 「이 모양이면 → 이렇게 쥐고 → 이 공식 n번」으로 가르친 것을 그대로 되풀이한다.
import {
  applyMoves,
  invertMoves,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

import { ALG_SETS, type AlgSetInfo } from "../learn/alg-sets";
import {
  BEGINNER_CASE_SHEETS,
  type BeginnerCaseSheet,
} from "../learn/beginner-cases";
import {
  type CornersFirstStageId,
  runCornersFirstStage,
  stepMovesCf,
} from "../learn/corners-first-path";
import { goalForCase, goalMet } from "../learn/judge";
import {
  CMLL_H,
  LSE_EO4,
  ROUX_PAIR_LEFT,
  ROUX_SOLVES,
} from "../learn/lessons-roux";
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
import type { AlgCase, GoalName, MaskName } from "../learn/types";
import { nextEo, runZz, stepMovesZz } from "../learn/zz-path";
import type { AnyStage, DrillCase, MoreMethod } from "./types";

/** 해법 묶음 이름(사이트 해법 카드 이름, learn/solve-map.ts) */
export const MORE_METHOD_TITLE: Record<MoreMethod, string> = {
  "twist-first": "처음 맞추기(코너 방향 먼저)",
  "one-alg": "공식 하나로 맞추기",
  roux: "루",
  "zz-coll": "ZZ(COLL·EPLL)",
  petrus: "페트루스",
  "corners-first": "코너 먼저",
};

type SheetId = keyof typeof BEGINNER_CASE_SHEETS;
/** 경우 표에서 연습 단계가 읽는 것 */
type CaseTable = Pick<BeginnerCaseSheet, "title" | "mask" | "cases">;

/**
 * 쥔 방향이 표마다 다른 단계의 표 하나(코너 먼저: 한 지도 걸음 안에서 큐브를 뒤집어 가며 표를 잇는다). 단계 쥐기는
 * 「」(흰 면 위)이고, 그 표의 쥐기 수(맞춘 큐브에서 친 큐브 돌리기)는 상황 만들기에 그대로 남긴다. 그래서 상황이 그
 * 표의 쥔 모습으로 나온다. 통과 모양과 공식도 표마다 다르다
 */
interface HeldSheet {
  sheet: SheetId;
  grip: "" | "z2" | "z'";
  goal: GoalName;
  solve: (s: PuzzleState) => string;
  skip?: readonly string[];
}

interface SheetSpec {
  id: string;
  title: string;
  /** 사이트 공식 연습에 있는 해법(ZZ)이면 그 해법 묶음에 든다 */
  method: MoreMethod | "zz";
  /**
   * 경우 표(여럿이면 차례대로 잇고, 표마다 모양 묶음으로 가른다). 경우 표가 없는 단계는 강 쪽이 보여 주는 상황으로
   * 같은 꼴의 표를 직접 둔다
   */
  sheets: readonly (SheetId | CaseTable | HeldSheet)[];
  hold: "" | "z2";
  /** 통과 모양(표마다 다르면 `HeldSheet`에) */
  goal?: GoalName;
  /** 그 시작 모양에서 강의 정해진 길이 내는 수(정해진 길이 없는 강은 상황마다 강의 모범 답) */
  solve?: (s: PuzzleState, caseId: string) => string;
  /** 표에 있어도 연습 상황이 아닌 경우: 윗면만 돌리면 끝나는 그림(시작이 이미 통과 모양). 「끝」 그림은 늘 뺀다 */
  skip?: readonly string[];
}

const join = (xs: string[]) => xs.filter(Boolean).join(" ");

const isHeld = (s: SheetId | CaseTable | HeldSheet): s is HeldSheet =>
  typeof s === "object" && "grip" in s;

/** 표 그림을 만드는 수에서 단계의 쥐기를 뗀다(표는 맞춘 큐브에서 쥐기까지 친 수다) */
function setupOf(spec: SheetSpec, alg: string, grip?: string): string {
  const words = alg.split(/\s+/).filter(Boolean);
  if (!spec.hold) {
    // 표마다 쥐는 단계: 그 표의 쥐기로 시작하면 그대로 둔다(상황이 그 쥔 모습으로 나온다)
    if (grip && words[0] === grip) return words.join(" ");
    if (/^[xyz]/.test(words[0] ?? ""))
      throw new Error(`${spec.id}: 쥐기 없는 단계인데 큐브 돌리기로 시작함`);
    return words.join(" ");
  }
  if (words[0] === spec.hold) return words.slice(1).join(" ");
  // 대회 섞기에서 이어 온 상황(루 시연·해 보기)은 흰 면 위로 쥔 섞기부터라 쥐기(z2)를 한 번 더 쳐서 되돌린다
  if (spec.hold === "z2") return ["z2", ...words].join(" ");
  throw new Error(`${spec.id}: 그림 수가 쥐기(${spec.hold})로 시작하지 않음`);
}

function sheetStage(spec: SheetSpec): AnyStage {
  const parts = spec.sheets.map((s) => {
    if (isHeld(s)) {
      if (spec.hold)
        throw new Error(`${spec.id}: 표마다 쥐는 단계는 단계 쥐기가 없다`);
      return {
        table: BEGINNER_CASE_SHEETS[s.sheet] as CaseTable,
        grip: s.grip,
        goal: s.goal,
        solve: s.solve,
        skip: s.skip ?? [],
      };
    }
    const { goal, solve } = spec;
    if (!goal || !solve) throw new Error(`${spec.id}: 통과 모양·공식이 없음`);
    return {
      table: typeof s === "string" ? BEGINNER_CASE_SHEETS[s] : s,
      grip: undefined,
      goal,
      solve,
      skip: spec.skip ?? [],
    };
  });
  const masks = [...new Set(parts.map((p) => p.table.mask ?? "all"))];
  if (masks.length !== 1) throw new Error(`${spec.id}: 표마다 가리기가 다름`);
  const seen = new Set<string>();
  const cases: DrillCase[] = [];
  const goals = new Map<string, GoalName>();
  for (const part of parts) {
    const skip = new Set(["done", ...part.skip]);
    for (const c of part.table.cases) {
      if (skip.has(c.id)) continue;
      // 같은 경우가 다른 모습으로 한 번 더 나오면(아랫면을 돌려 둔 그림) 뒤에 숫자를 붙여 가른다
      let id = `${spec.id}-${c.id}`;
      for (let k = 2; seen.has(id); k++) id = `${spec.id}-${c.id}-${k}`;
      seen.add(id);
      const setup = setupOf(spec, c.alg, part.grip);
      const start = applyMoves(
        3,
        solvedCube(3),
        parseMoves(3, join([spec.hold, setup])),
      );
      const alg = part.solve(start, c.id);
      if (!alg) throw new Error(`${id}: 정해진 길이 수를 내지 않음`);
      goals.set(id, part.goal);
      cases.push({
        id,
        name: c.caption,
        ...(parts.length > 1 ? { group: part.table.title } : {}),
        algs: [alg],
        setup,
      });
    }
  }
  return {
    id: spec.id,
    title: spec.title,
    method: spec.method,
    hold: spec.hold,
    mask: masks[0] as MaskName,
    // 흰 면 아래로 쥔 단계는 윗면을 돌려 둔 채 낸다(Cubie 상황 만들기와 같다)
    auf: spec.hold === "z2",
    goal: (c) => goals.get(c.id) as GoalName,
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

/** 코너 먼저: 그 단계(들)를 정해진 길대로. 단계 앞 쥐기는 상황 만들기에 들어 있어 치지 않는다 */
const cornersFirst =
  (...stages: CornersFirstStageId[]) =>
  (s: PuzzleState): string => {
    const moves: string[] = [];
    let state = s;
    for (const id of stages) {
      const run = runCornersFirstStage(id, state);
      moves.push(...run.steps.map(stepMovesCf));
      state = run.state;
    }
    return join(moves);
  };

/**
 * 루는 경우별 정해진 길이 없다(lessons-roux.ts). 단계마다 강이 보여 주는 상황(대표 경우 그림, 시연 섞기, 해 보기
 * 섞기)을 표로 두고, 모범 답은 강이 그 상황에 보인 수(시연·해 보기는 solveRoux가 섞기를 실제로 푼 단계별 수)다.
 * 섞기 상황 이름은 강 글이 부르는 말(「실제 섞기」·「다른 섞기」)에서 왔다. 섞기에서 이어 온 상황은 블록이 초록·파랑
 * 쪽이라 두 블록을 빨강·주황 쪽으로 보는 가리기(roux-blocks·cmll)와 맞지 않아, 블록·CMLL 단계는 가리지 않는다(강도
 * 섞기 시연·해 보기는 가리지 않는다)
 */
type RouxStep = "fb" | "sb" | "cmll" | "eo" | "ulur" | "ep";
const ROUX_STEPS: readonly RouxStep[] = [
  "fb",
  "sb",
  "cmll",
  "eo",
  "ulur",
  "ep",
];
/** 섞기 상황: 섞기와 앞 단계까지의 수, 모범 답은 그 단계의 수 */
const rouxSolve = (which: "demo" | "try", step: RouxStep) => {
  const parts = ROUX_SOLVES[which];
  const k = ROUX_STEPS.indexOf(step) + 1;
  return { setup: parts.slice(0, k).join(" "), answer: parts[k] as string };
};
const ROUX_ANSWERS: Record<string, string> = {};
function rouxTable(
  step: RouxStep,
  mask: MaskName,
  shown: { id: string; caption: string; solution: string }[],
): CaseTable {
  const cases = shown.map((c) => {
    ROUX_ANSWERS[`${step}/${c.id}`] = c.solution;
    return { id: c.id, alg: setupFor(c.solution, "z2"), caption: c.caption };
  });
  for (const [which, caption] of [
    ["demo", "실제 섞기"],
    ["try", "다른 섞기"],
  ] as const) {
    const r = rouxSolve(which, step);
    ROUX_ANSWERS[`${step}/${which}`] = r.answer;
    cases.push({ id: which, alg: r.setup, caption });
  }
  return {
    title: step,
    mask,
    cases: cases.map((c) => ({ ...c, action: "" })),
  };
}
const rouxAnswer =
  (step: RouxStep) =>
  (_: PuzzleState, caseId: string): string =>
    ROUX_ANSWERS[`${step}/${caseId}`] as string;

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
  // 루(lessons-roux.ts): 흰 면 아래로 쥐고 왼쪽 → 오른쪽 블록, 위 층 코너, 남은 엣지 여섯(세 걸음)
  {
    id: "roux-fb",
    title: "첫 블록",
    method: "roux",
    sheets: [
      rouxTable("fb", "all", [
        {
          id: "pair-left",
          caption: "대표 경우: 앞-왼쪽 짝이 위 층에 붙음, 엣지 블럭 위-왼쪽",
          solution: ROUX_PAIR_LEFT,
        },
      ]),
    ],
    hold: "z2",
    goal: "roux-fb",
    solve: rouxAnswer("fb"),
  },
  {
    id: "roux-sb",
    title: "둘째 블록",
    method: "roux",
    sheets: [rouxTable("sb", "all", [])],
    hold: "z2",
    goal: "roux-sb",
    solve: rouxAnswer("sb"),
  },
  {
    id: "roux-cmll",
    title: "위 층 코너(CMLL)",
    method: "roux",
    sheets: [
      rouxTable("cmll", "all", [
        {
          id: "none-up",
          caption: "위를 보는 노란 코너 0개",
          solution: CMLL_H,
        },
      ]),
    ],
    hold: "z2",
    goal: "cmll",
    solve: rouxAnswer("cmll"),
  },
  {
    id: "roux-lse-eo",
    title: "LSE 엣지 방향",
    method: "roux",
    sheets: [
      rouxTable("eo", "eo-edges", [
        {
          id: "bad-four",
          caption: "나쁜 엣지 넷: 위 왼쪽·오른쪽·앞, 아래 앞",
          solution: LSE_EO4,
        },
      ]),
    ],
    hold: "z2",
    goal: "lse-eo",
    solve: rouxAnswer("eo"),
  },
  {
    id: "roux-lse-ulur",
    title: "LSE 왼쪽·오른쪽",
    method: "roux",
    sheets: [rouxTable("ulur", "all", [])],
    hold: "z2",
    goal: "lse-ulur",
    solve: rouxAnswer("ulur"),
  },
  {
    id: "roux-lse-ep",
    title: "LSE 가운데 줄",
    method: "roux",
    sheets: [rouxTable("ep", "all", [])],
    hold: "z2",
    goal: "solved",
    solve: rouxAnswer("ep"),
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
  // 코너 먼저(lessons-corners-first.ts, corners-first-path.ts): 지도 걸음이자 강인 「코너 여덟」·「엣지 열둘」마다 그 강
  // 경우 표를 차례대로 잇는다. 한 강 안에서 큐브를 뒤집어 쥐니 표마다 쥔 모습·통과 모양이 다르다(흰 면 위 → z2 → …).
  // 윗면만 돌리면 끝나는 그림(위 코너 자리·방향의 「윗면을 돌리면」, 흰 엣지의 「아래 층만 비켜 있음」)은 뺀다
  {
    id: "cf-corners",
    title: "코너 여덟",
    method: "corners-first",
    sheets: [
      {
        sheet: "beginner-cf-corners",
        grip: "",
        goal: "cf-white-corners",
        solve: cornersFirst("corners"),
      },
      {
        sheet: "beginner-cf-place",
        grip: "z2",
        goal: "cf-corners-placed",
        solve: cornersFirst("place"),
        skip: ["align"],
      },
      {
        sheet: "beginner-cf-twist",
        grip: "z2",
        goal: "cf-corners",
        solve: cornersFirst("twist"),
        skip: ["align"],
      },
    ],
    hold: "",
  },
  {
    id: "cf-edges",
    title: "엣지 열둘",
    method: "corners-first",
    sheets: [
      {
        sheet: "beginner-cf-white",
        grip: "",
        goal: "cf-white-edges",
        solve: cornersFirst("white"),
        skip: ["align"],
      },
      {
        sheet: "beginner-cf-yellow",
        grip: "z2",
        goal: "cf-yellow-edges",
        solve: cornersFirst("yellow"),
      },
      // 가운데 층 자리 그림은 뒤집힌 엣지 블럭이 없어 자리를 맞추면 다 맞는다(뒤집기 단계는 할 일이 없다)
      {
        sheet: "beginner-cf-middle",
        grip: "z'",
        goal: "solved",
        solve: cornersFirst("middle", "flip"),
      },
      {
        sheet: "beginner-cf-flip",
        grip: "z'",
        goal: "solved",
        solve: cornersFirst("flip"),
      },
    ],
    hold: "",
  },
];

/**
 * ZZ(COLL·EPLL)의 COLL 42(docs/47 16-60). 경우 표 대신 강의 공식 묶음(`algs-coll.ts`, 대표 공식 = 강이 고른 공식, 다르면
 * CubeSkills 제안을 대안)을 CFOP OLL·PLL 단계처럼 그대로 쓴다: 흰 면 아래로 쥐고, 판정은 강·사이트 훈련과 같은
 * `goalForCase`(코너 블럭 넷이 방향·자리 모두, 윗면 돌리기로 맞출 수 있으면 됨). 엣지 블럭 자리는 다음 EPLL이 맞춘다
 */
function collStage(): AnyStage {
  const set = ALG_SETS.find((s) => s.set === "coll") as AlgSetInfo;
  return {
    id: "zzc-coll",
    title: "COLL",
    method: "zz-coll",
    hold: "z2",
    // 코너 블럭만 보고 알아보게 위 층 엣지 블럭은 노란 스티커만(진행기가 엣지 블럭 자리를 섞는다, drill.ts `fillAlgs`)
    mask: "coll",
    auf: true,
    goal: (c) => goalForCase(set, c.source as AlgCase),
    cases: set.cases.map(
      (c): DrillCase => ({
        id: c.id,
        name: c.name,
        ...(c.group ? { group: c.group } : {}),
        algs: c.algs,
        source: c,
      }),
    ),
  };
}

/** 3×3 다른 해법 단계(해법 카드 차례) */
export const MORE_STAGES: AnyStage[] = [...SPECS.map(sheetStage), collStage()];

/** 시작 모양(윗면 돌리기 없이)이 이미 통과 모양인가(시험용). 상황 만들기가 없으면 흔한 공식의 거꾸로(진행기와 같다) */
export const startsAtGoal = (stage: AnyStage, c: DrillCase): boolean =>
  goalMet(
    3,
    applyMoves(3, solvedCube(3), [
      ...parseMoves(3, join([stage.hold, c.setup ?? ""])),
      ...(c.setup ? [] : invertMoves(parseMoves(3, c.algs[0] as string))),
    ]),
    stage.goal(c),
  );
