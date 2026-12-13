/*
 * 룩 대 폰 문제(docs/26 6절 「룩 대 폰」). 개념 둘에 물음이 다르다.
 * - 자르기: 「룩을 고리를 두른 칸 가운데 어디로 옮기면 흑 킹을 폰에서 자르나요?」 판에서 칸을 고른다. 정답은 자르기 정의
 *   (`rpCut`)에 맞는 칸이고, 오답 칸은 이름 붙은 틀린 생각(`RP_CUT_MISTAKES`)이 고른 칸뿐이다. 정답 수는 정확한 표로 백이
 *   이기는 판이 되는 것만 골랐고(bench 기록), 해설이 그렇게 밝힌다. 오답 수가 표로 지는지는 말하지 않는다
 * - 경주: 「내 킹은 폰보다 몇 수 늦거나 빠른가요?」 정답은 경주 셈(`rpLateBy`), 오답은 이름 붙은 틀린 셈(`RP_MISTAKES`)의 값뿐이다.
 *   보기는 늦는 수 차례로 둔다(차례 있는 보기). 해설은 정확한 표의 이김·비김(`result`)도 알린다
 * 개념 짝: 모르는 풀이도 같은 함수를 거친다(`rpCutPick(c, 틀린 생각)`, `rpLateBy(c, 틀린 셈)`).
 */

import { squareAt } from "@game/chess-engine";
import { ro, topic } from "@/lib/josa";
import { arrangeGroups } from "@/tutorial/answer-slots";
import {
  RP_CASES,
  RP_MISTAKES,
  type RpCase,
  type RpCutIdea,
  type RpMistake,
  rpBehind,
  rpCutAnswer,
  rpCutIdeas,
  rpJudge,
  rpKingMoves,
  rpKingSteps,
  rpLate,
  rpLateBy,
  rpPawnMoves,
  rpPromotionSquare,
} from "./krkp-cases";
import { RP_DRILL_TEXTS, RP_SOURCE } from "./krkp-drills";
import type { ReadingPage, ReadingQuiz, ReadingSet } from "./reading";

export { rpCutAnswer, rpJudge };

/** 경주 보기 글(단추라 「백이 이김」처럼 이름 꼴): 늦는 수(음수면 빠름) */
export const rpRaceText = (v: number) =>
  v < 0 ? `${-v}수 빠름` : v === 0 ? "같음" : `${v}수 늦음`;

/**
 * 경주 문제의 보기 값(작은 차례)과 값마다 그 값을 내는 틀린 셈 이름(정답 값은 빈 목록).
 * 틀린 셈이 정답과 같은 값을 내면 그 셈은 보기에 들지 않는다(시험이 문제마다 넷 모두 정답과 다른지 본다)
 */
export function rpRaceValues(
  c: RpCase,
): { value: number; mistakes: RpMistake[] }[] {
  const right = rpLateBy(c);
  const by = new Map<number, RpMistake[]>([[right, []]]);
  for (const m of Object.keys(RP_MISTAKES) as RpMistake[]) {
    const v = rpLateBy(c, m);
    if (v === right) continue;
    by.set(v, [...(by.get(v) ?? []), m]);
  }
  return [...by]
    .sort((a, b) => a[0] - b[0])
    .map(([value, mistakes]) => ({ value, mistakes }));
}

/** 경주 문제의 정답 보기 글 */
export const rpRaceAnswer = (c: RpCase) => rpRaceText(rpLateBy(c));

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

/** 틀린 생각이 고른 칸이 왜 자르기가 아닌지(이기고 지는 것은 말하지 않는다) */
const NOT_CUT: Record<Exclude<RpCutIdea, "cut">, string> = {
  beside: "흑 킹 바로 옆 세로줄이라 흑 킹과 룩 사이에 빈 세로줄이 없어요.",
  behind: "폰 뒤라 흑 킹과 폰 사이 세로줄이 아니에요.",
  far: "폰 반대쪽이라 흑 킹과 폰 사이 세로줄이 아니에요.",
  check: "체크이지만 흑 킹과 폰 사이 세로줄이 아니에요.",
};

/** 자르기 문제 해설: 정답 칸이 자르는 까닭, 다른 칸마다 자르기가 아닌 까닭, 정답 수를 고른 기준 */
function explainCut(c: RpCase): string[] {
  const answer = rpCutAnswer(c) as string;
  const gap = Math.abs(answer.charCodeAt(0) - c.bk.charCodeAt(0)) - 1;
  const others = (c.choices ?? [])
    .filter((sq) => sq !== answer)
    .map((sq) => {
      const idea = rpCutIdeas(c, sq)[0] as Exclude<RpCutIdea, "cut">;
      return `${topic(sq)} ${NOT_CUT[idea]}`;
    });
  return [
    `룩을 ${ro(answer)} 옮기면 흑 킹(${c.bk})과 폰(${c.p}) 사이 ${answer[0]} 세로줄에 서고, 흑 킹과 룩 사이에 빈 세로줄이 ${gap}줄 있어요. 흑 킹은 ${answer[0]} 세로줄을 넘어 폰 곁으로 오지 못해요.`,
    ...others,
    "정답 칸은 그 수를 두면 표로 세어 백이 이기는 판이 되는 것만 골랐어요.",
  ];
}

/** 맞힌 뒤 해설: 판정이 본 것(자르기, 경주의 두 수)을 판에서 읽어 쓴다 */
export function explainRp(c: RpCase): string[] {
  if (c.concept === "cut") return explainCut(c);
  const promo = rpPromotionSquare(c.p);
  const late = rpLate(c);
  const behind = rpBehind(c)
    ? [
        `룩(${c.r})은 폰 뒤에 있지만 흑 킹(${c.bk})이 폰 곁에 있어 자르지 못한 판이에요.`,
      ]
    : [`흑 킹(${c.bk})이 폰 곁에 있어 자르지 못한 판이에요.`];
  const race = `폰은 승급 칸 ${promo}까지 ${rpPawnMoves(c.p)}수, 내 킹은 ${c.wk}에서 ${promo}까지 ${rpKingMoves(c)}걸음이에요.`;
  const count =
    late < 0
      ? `내 킹이 ${-late}수 빨라요.`
      : late === 0
        ? "내 킹 걸음과 폰의 남은 수가 같아 늦지 않아요."
        : `내 킹이 ${late}수 늦어요.`;
  // 늦는 수만으로 가려지지 않는 판(한두 수 늦음, 4번째 가로줄 뒤인데 늦음)은 그렇다고 밝히고 표 결과를 알린다
  const split =
    rpJudge(c) === "unsure"
      ? ["이 판은 늦는 수만으로는 가려지지 않고 흑 킹 자리에 따라 갈려요."]
      : [];
  return [
    ...behind,
    race,
    count,
    ...split,
    c.result === "win"
      ? "표로 세면 이 판은 백이 이겨요."
      : "표로 세면 이 판은 비겨요.",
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
        "먼저 **자르기**를 봐요. 룩을 흑 킹과 폰 사이 세로줄에 두어 흑 킹이 폰 쪽으로 넘어오지 못하게 하는 것이에요. 흑 킹과 룩 사이에 빈 세로줄이 한 줄 이상 있으면, 내 킹이 멀어도 이겨요.",
        `그림은 룩(${cut.r})이 흑 킹(${cut.bk})과 폰(${cut.p}) 사이에 있고 흑 킹과 룩 사이에 빈 세로줄이 있어 이기는 판이에요.`,
        "흑 폰은 1번째 가로줄 쪽으로 가요. 폰과 같은 세로줄에서 폰보다 8번째 가로줄 쪽 칸을 폰 뒤라고 해요. 폰 뒤는 흑 킹과 폰 사이 세로줄이 아니라서, 룩이 폰 뒤에 있으면 흑 킹이 어디에 있든 자른 것이 아니에요.",
        "자르기 문제는 고리를 두른 칸 가운데 룩을 어디로 옮기면 흑 킹을 자르는지 물어요. 흑 킹 바로 옆 세로줄은 흑 킹과 룩 사이에 빈 세로줄이 없어요. 폰과 같은 세로줄이나 폰 너머 세로줄은 흑 킹과 폰 사이가 아니에요. 흑 킹을 체크하는 칸도 흑 킹과 폰 사이 세로줄이 아니면 자른 것이 아니에요.",
      ],
      fen: rpCaseFen(cut),
      marks: [cut.r],
    },
    {
      title: "내 킹 경주",
      body: [
        "흑 킹이 폰 바로 둘레 여덟 칸 가운데 한 칸에 있으면 흑 킹이 **폰 곁**에 있다고 해요. 자르지 못했고 흑 킹이 폰 곁에 있으면 **경주**로 가려요. 내 킹이 승급 칸까지 가는 걸음을 세어, 폰이 승급할 때까지 남은 수와 견주는 것이에요. 이때 룩이 어디에 있는지는 보지 않아요.",
        "걸음은 폰이 아니라 승급 칸까지 세요. 킹은 대각선으로도 한 걸음에 한 칸 가요. 걸음은 칸 수만 세고, 흑 킹 옆을 지나는지는 따지지 않아요. 폰이 승급할 때까지 남은 수는 폰이 선 가로줄 번호에서 1을 뺀 수예요.",
        "내 차례라 내 킹이 먼저 한 걸음 가고 폰이 따라와요. 그래서 걸음과 남은 수가 같으면 내 킹이 승급 칸에 먼저 닿아요. 두 수를 그대로 견주면 돼요.",
        "내 킹 걸음에서 폰의 남은 수를 뺀 만큼 내 킹이 늦어요. 0이나 그보다 작으면 늦지 않아 이겨요. 내 킹이 폰에서 멀어 보여도 승급 칸에 늦지 않으면 이겨요.",
        `그림은 폰(${race.p})이 ${racePromo}까지 ${rpPawnMoves(race.p)}수, 내 킹(${race.wk})이 ${racePromo}까지 ${rpKingSteps(race.wk, racePromo)}걸음이에요. 내 킹이 ${rpPawnMoves(race.p) - rpKingSteps(race.wk, racePromo)}수 빨라 이기는 판이에요.`,
        "경주 문제는 내 킹이 폰보다 몇 수 늦거나 빠른지 물어요.",
      ],
      fen: rpCaseFen(race),
      marks: [racePromo],
    },
    {
      title: "비기는 판",
      body: [
        "자르지 못한 판에서 폰이 3번째나 2번째 가로줄에 있고 내 킹이 경주에서 세 수 이상 늦으면 비겨요. 내 킹이 폰 가까이 있어도 승급 칸에 세 수 이상 늦으면 비겨요.",
        `그림은 폰(${draw.p})이 ${drawPromo}까지 ${rpPawnMoves(draw.p)}수, 내 킹(${draw.wk})이 ${drawPromo}까지 ${rpKingSteps(draw.wk, drawPromo)}걸음이라 세 수 늦어 비기는 판이에요.`,
        "한두 수 늦은 판과, 폰이 4번째나 5번째 가로줄에 있는데 늦은 판은 흑 킹 자리에 따라 이기기도 하고 비기기도 해요.",
        "이런 판 모두에서 이기는지 비기는지 컴퓨터로 미리 세어 둔 것을 **표**라고 불러요. 경주 문제의 해설은 표로 센 결과도 알려 줘요.",
      ],
      fen: rpCaseFen(draw),
      marks: [drawPromo],
    },
  ];
}

/** 경주 물음 */
export const RP_RACE_QUESTION =
  "백 차례예요. 경주를 세면 내 킹은 폰보다 몇 수 늦거나 빠른가요?";

/** 문제 하나(정답 자리를 옮기기 전) */
function quizOf(c: RpCase): ReadingQuiz {
  if (c.concept === "race") {
    const options = rpRaceValues(c).map((x) => rpRaceText(x.value));
    return {
      id: c.id,
      fen: rpCaseFen(c),
      question: RP_RACE_QUESTION,
      ask: { kind: "rook-pawn-race" },
      options,
      ordered: true,
      answer: [rpRaceAnswer(c)],
    };
  }
  return {
    id: c.id,
    fen: rpCaseFen(c),
    question: RP_CUT_QUESTION,
    ask: { kind: "rook-pawn" },
    choices: [...(c.choices ?? [])],
    marked: true,
    piece: c.r,
    answer: [rpCutAnswer(c) as string],
  };
}

/** 자르기 물음 */
export const RP_CUT_QUESTION =
  "백 차례예요. 룩을 고리를 두른 칸 가운데 어디로 옮기면 흑 킹을 폰에서 자르나요?";

/**
 * 문제들. 경주 문제(보기 단추)는 정답 화면 자리를 공용 셈(`arrangeGroups`)으로 정한다. 자르기 문제는 판에서 칸을 고르므로
 * 화면 자리가 판 자리 그대로다(지름길은 `krkp-cut-suite.ts`가 판 칸의 겉모습으로 센다)
 */
function arrangedQuizzes(): ReadingQuiz[] {
  const raw = RP_CASES.map(quizOf);
  const races = raw.filter((q) => q.options);
  const placed = arrangeGroups("chess-rp-judge", [
    {
      id: "rp-judge",
      quizzes: races.map((q) => ({
        options: q.options as string[],
        answer: (q.options as string[]).indexOf(q.answer[0] as string),
        ordered: q.ordered === true,
        quiz: q,
      })),
    },
  ])[0] as { options: readonly string[]; answer: number; quiz: ReadingQuiz }[];
  const byId = new Map(
    placed.map((p) => [p.quiz.id, { ...p.quiz, options: [...p.options] }]),
  );
  return raw.map((q) => byId.get(q.id) ?? q);
}

/** 룩 대 폰 문제 묶음 */
export const RP_JUDGE_SET: ReadingSet = {
  id: "rp-judge",
  title: "룩 대 폰: 자르기와 경주 세기",
  summary:
    "내 킹·룩으로 흑 킹·폰을 막는 판에서, 룩을 어디로 옮겨야 흑 킹을 폰에서 떼어 놓는지 고르고, 내 킹이 승급 칸까지 폰보다 몇 수 늦거나 빠른지 세어요.",
  pages: pages(),
  quizzes: arrangedQuizzes(),
};
