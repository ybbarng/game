/*
 * 룩 대 폰 문제: 「백 차례예요. 백이 이기나요, 비기나요?」(docs/26 6절 「룩 대 폰」).
 * 판정(`rpJudge`, `krkp-cases.ts`에 두어 bench 지문에 든다)은 단원이 가르치는 두 가지만 본다.
 * - 자르기: 룩이 흑 킹과 폰 사이 세로줄에 있고 흑 킹과 룩 사이에 세로줄이 한 줄 이상 비어 있으면 이긴다
 * - 경주: 흑 킹이 폰 곁이면 내 킹이 승급 칸까지 가는 걸음을 폰이 승급할 때까지 남은 수와 견준다. 늦지 않으면 이기고,
 *   폰이 3·2번째 가로줄인데 세 수 이상 늦으면 비긴다. 그 사이(한두 수 늦음)나 흑 킹이 폰 곁이 아닌 판은 이 판정이 모른다("unsure")
 * 정답은 bench가 정확한 표로 센 값(`krkp-checked.json`)이고, 단위 시험이 판정과 같은지 본다.
 * 개념 짝: 개념 하나만 모르는 풀이도 같은 판정 함수를 거친다(`rpJudge(c, 모르는 개념)`).
 */

import { squareAt } from "@game/chess-engine";

import { arrangeGroups } from "@/tutorial/answer-slots";

import {
  RP_CASES,
  type RpCase,
  rpBehind,
  rpCut,
  rpJudge,
  rpKingMoves,
  rpKingSteps,
  rpLate,
  rpPawnMoves,
  rpPromotionSquare,
} from "./krkp-cases";
import { RP_DRILL_TEXTS, RP_SOURCE } from "./krkp-drills";
import type { ReadingPage, ReadingQuiz, ReadingSet } from "./reading";

/** 보기 글: 이김·비김 */
export const RP_WIN = "백이 이김";
export const RP_DRAW = "비김";

export { rpJudge };

/** 문제 판 FEN(백 차례) */
export function rpCaseFen(c: Pick<RpCase, "wk" | "r" | "bk" | "p">): string {
  const cells = Array<string>(64).fill("");
  cells[squareAt(c.wk)] = "K";
  cells[squareAt(c.r)] = "R";
  cells[squareAt(c.bk)] = "k";
  cells[squareAt(c.p)] = "p";
  const rows: string[] = [];
  for (let y = 0; y < 8; y++) {
    let row = "";
    let empty = 0;
    for (let x = 0; x < 8; x++) {
      const v = cells[y * 8 + x] as string;
      if (!v) empty++;
      else {
        if (empty) row += empty;
        empty = 0;
        row += v;
      }
    }
    if (empty) row += empty;
    rows.push(row);
  }
  return `${rows.join("/")} w - - 0 1`;
}

/** 문제 판 하나를 찾는다 */
export const rpCaseOf = (id: string) => RP_CASES.find((c) => c.id === id);

/** 맞힌 뒤 해설: 판정이 본 것(자르기, 경주의 두 수)을 판에서 읽어 쓴다 */
export function explainRp(c: RpCase): string[] {
  if (rpCut(c))
    return [
      `룩(${c.r})이 흑 킹(${c.bk})과 폰(${c.p}) 사이 ${c.r[0]}줄에 있고, 흑 킹과 룩 사이에 세로줄이 한 줄 이상 비어 있어요.`,
      "흑 킹이 폰을 지키러 오지 못해 내 킹이 멀어도 이겨요.",
    ];
  const promo = rpPromotionSquare(c.p);
  const late = rpLate(c);
  const behind = rpBehind(c)
    ? [
        `룩(${c.r})은 폰 뒤에 있지만 흑 킹(${c.bk})이 폰 곁에 있어 자르지 못한 판이에요.`,
      ]
    : [`흑 킹(${c.bk})이 폰 곁에 있어 자르지 못한 판이에요.`];
  const race = `폰은 승급 칸 ${promo}까지 ${rpPawnMoves(c.p)}수, 내 킹은 ${c.wk}에서 ${promo}까지 ${rpKingMoves(c)}걸음이에요.`;
  return [
    ...behind,
    race,
    late <= 0
      ? "내 킹이 늦지 않아 폰 앞을 먼저 막아요. 그래서 이겨요."
      : `내 킹이 ${late}수 늦고 폰이 ${c.p[1]}번째 가로줄까지 나와 있어요. 그래서 비겨요.`,
  ];
}

/** [백 킹, 룩, 흑 킹, 흑 폰] 칸을 판 자리로 */
const at = (s: readonly [string, string, string, string]) => ({
  wk: s[0],
  r: s[1],
  bk: s[2],
  p: s[3],
});

/**
 * 설명 쪽(묶음을 처음 열면 보인다). 이 묶음만 열어도 풀 수 있게 판정에 쓰는 사실을 모두 적는다.
 * 그림은 문제 판과 겹치지 않게 연습 시작 판(자르기·경주)과 비기는 그림 판을 쓴다. 결과는 bench 기록이 본다
 */
function pages(): ReadingPage[] {
  const cut = at(
    RP_DRILL_TEXTS[2]?.start as readonly [string, string, string, string],
  );
  const race = at(
    RP_DRILL_TEXTS[0]?.start as readonly [string, string, string, string],
  );
  const draw = at(RP_SOURCE.draw.start);
  const racePromo = rpPromotionSquare(race.p);
  const drawPromo = rpPromotionSquare(draw.p);
  return [
    {
      title: "룩으로 자르기",
      body: [
        "나는 백이고, 내 킹·룩으로 흑 킹·폰을 막는 판이에요. 흑 폰은 1번째 가로줄에 닿으면 승급해요. 폰이 서 있는 세로줄의 1번째 가로줄 칸을 **승급 칸**이라고 불러요.",
        "먼저 **자르기**를 봐요. 룩을 흑 킹과 폰 사이 세로줄에 두어, 흑 킹이 그 세로줄을 넘어 폰을 지키러 오지 못하게 하는 것이에요. 흑 킹과 룩 사이에 세로줄이 한 줄 이상 비어 있으면, 내 킹이 멀어도 이겨요.",
        `그림은 룩(${cut.r})이 흑 킹(${cut.bk})과 폰(${cut.p}) 사이에 있고 흑 킹과 룩 사이 세로줄이 비어 있어 이기는 판이에요. 룩이 폰과 같은 세로줄의 폰이 지나온 쪽, 곧 폰 뒤에 있기만 하고 흑 킹이 폰 바로 옆 칸에 있으면 자른 것이 아니에요.`,
      ],
      fen: rpCaseFen(cut),
      marks: [cut.r],
    },
    {
      title: "내 킹 경주",
      body: [
        "폰 둘레 여덟 칸 가운데 한 칸을 **폰 곁**이라고 불러요. 흑 킹이 폰 곁에 있어 자를 수 없으면 **경주**로 가려요. 내 킹이 승급 칸까지 가는 걸음을 세어, 폰이 승급할 때까지 남은 수와 견주는 것이에요. 룩이 어디에 있든 자르지 못했으면 경주로 가려요.",
        "킹은 대각선으로도 한 걸음에 한 칸 가요. 폰이 승급할 때까지 남은 수는 폰이 선 가로줄 번호에서 1을 뺀 수예요.",
        "내 킹의 걸음이 폰의 남은 수보다 많지 않으면 이겨요. 내 킹이 폰에서 멀어 보여도 승급 칸에 늦지 않으면 이겨요.",
        `그림은 폰(${race.p})이 ${racePromo}까지 ${rpPawnMoves(race.p)}수, 내 킹(${race.wk})이 ${racePromo}까지 ${rpKingSteps(race.wk, racePromo)}걸음이라 이기는 판이에요.`,
      ],
      fen: rpCaseFen(race),
      marks: [racePromo],
    },
    {
      title: "비기는 판",
      body: [
        "자를 수도 없고 폰이 3번째나 2번째 가로줄까지 나왔는데, 내 킹이 경주에서 세 수 이상 늦으면 비겨요. 내 킹이 폰 가까이 있어도 승급 칸에 세 수 이상 늦으면 비겨요.",
        `그림은 폰(${draw.p})이 ${drawPromo}까지 ${rpPawnMoves(draw.p)}수, 내 킹(${draw.wk})이 ${drawPromo}까지 ${rpKingSteps(draw.wk, drawPromo)}걸음이라 세 수 늦어 비기는 판이에요.`,
        "한두 수 늦은 판은 흑 킹 자리에 따라 갈려 이 묶음의 문제에는 나오지 않아요.",
      ],
      fen: rpCaseFen(draw),
      marks: [drawPromo],
    },
  ];
}

/** 문제 하나(정답 자리를 옮기기 전) */
function quizOf(c: RpCase): ReadingQuiz {
  const win = rpJudge(c) === "win";
  return {
    id: c.id,
    fen: rpCaseFen(c),
    question: "백 차례예요. 백이 이기나요, 비기나요?",
    ask: { kind: "rook-pawn" },
    options: [RP_WIN, RP_DRAW],
    ordered: false,
    answer: [win ? RP_WIN : RP_DRAW],
  };
}

/** 정답 화면 자리를 공용 셈(`arrangeGroups`)으로 정한 문제들 */
function arrangedQuizzes(): ReadingQuiz[] {
  const raw = RP_CASES.map(quizOf);
  const placed = arrangeGroups("chess-rp-judge", [
    {
      id: "rp-judge",
      quizzes: raw.map((q) => ({
        options: q.options as string[],
        answer: (q.options as string[]).indexOf(q.answer[0] as string),
        ordered: false,
        quiz: q,
      })),
    },
  ])[0] as { options: readonly string[]; answer: number; quiz: ReadingQuiz }[];
  return placed.map((p) => ({ ...p.quiz, options: [...p.options] }));
}

/** 룩 대 폰 문제 묶음 */
export const RP_JUDGE_SET: ReadingSet = {
  id: "rp-judge",
  title: "룩 대 폰: 이기나 비기나",
  summary:
    "내 킹·룩으로 흑 킹·폰을 막는 판에서, 룩이 흑 킹을 잘랐는지와 내 킹이 승급 칸에 늦지 않는지를 보고 백이 이기는지 비기는지 가려요.",
  pages: pages(),
  quizzes: arrangedQuizzes(),
};
