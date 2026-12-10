/*
 * 퀸 대 폰 문제: 「백 차례예요. 백이 이기나요, 비기나요?」(docs/26 6절 「퀸 대 폰」).
 * 판정(`qpJudge`)은 단원이 가르치는 두 가지만 본다.
 * - 폰 세로줄: 가운데(d·e) 폰·나이트(b·g) 폰은 퀸 혼자 이기고, 비숍(c·f) 폰·룩(a·h) 폰은 흑 킹이 구석으로 가 스테일메이트를 노린다
 * - 내 킹이 이기는 칸에 닿는가: 비숍 폰은 한 수에(c2 폰이면 b3·d2, f2 폰이면 g3·e2), 룩 폰은 두 수에(a2 폰이면 b3·c2,
 *   h2 폰이면 g3·f2). 영어 위키백과 「Queen versus pawn endgame」의 규칙이다(흑 킹이 폰 옆 구석 쪽에 있는 판)
 * 정답은 bench가 정확한 표로 센 값(`kqkp-checked.json`)이고, 단위 시험이 판정과 같은지 본다.
 * 개념 짝: 개념 하나만 모르는 풀이도 같은 판정 함수를 거친다(`qpJudge(c, 모르는 개념)`). 그 개념의 문제는 틀리고 다른 개념의
 * 문제는 맞히는지 시험이 본다(`kqkp-quiz.test.ts`).
 */

import { squareAt } from "@game/chess-engine";

import { copula, ro, topic } from "@/lib/josa";
import { arrangeGroups } from "@/tutorial/answer-slots";

import {
  QP_CASES,
  type QpCase,
  type QpConcept,
  type QpFile,
  qpCorner,
  qpFile,
  qpKingNear,
  qpKingSteps,
  qpTargets,
} from "./kqkp-cases";
import { QP_DRILL_TEXTS, QP_SOURCE } from "./kqkp-drills";
import type { ReadingPage, ReadingQuiz, ReadingSet } from "./reading";

/** 보기 글: 이김·비김 */
export const QP_WIN = "백이 이김";
export const QP_DRAW = "비김";

/** 폰 세로줄 갈래 이름 */
export const QP_FILE_NAME: Record<QpFile, string> = {
  center: "가운데 폰",
  knight: "나이트 폰",
  bishop: "비숍 폰",
  rook: "룩 폰",
};

export { qpCorner, qpFile, qpKingNear, qpTargets };

/**
 * 이 단원의 판정: 퀸 혼자 이기는 폰(가운데·나이트 폰)이면 이김, 아니면 내 킹이 이기는 칸에 닿으면 이김.
 * `unknown`을 주면 그 개념 하나를 모르는 풀이로 판정한다(같은 셈을 거친다). 두 틀린 풀이 모두 이김·비김 양쪽으로 틀린다.
 * - pawn-file을 모름: 세로줄 갈래를 가운데·바깥으로만 나눠, 가운데 네 줄(c~f) 폰은 비숍·룩 폰처럼 비길 수 있고
 *   바깥 네 줄(a·b·g·h) 폰은 퀸 혼자 이긴다고 본다(가운데 폰에 내 킹이 멀면 비김, 룩 폰에 내 킹이 멀면 이김으로 틀림)
 * - king-near를 모름: 이기는 칸 대신 폰까지 킹 걸음 2 이하면 가깝다고 본다(비숍 폰 곁의 킹이 이기는 칸에 못 닿으면
 *   이김으로, 룩 폰에서 먼 킹이 이기는 칸에 닿으면 비김으로 틀림)
 */
export function qpJudge(c: QpCase, unknown?: QpConcept): "win" | "draw" {
  const kind = qpFile(c.p);
  const queenWins =
    unknown === "pawn-file"
      ? !"cdef".includes(c.p[0] as string)
      : kind === "center" || kind === "knight";
  if (queenWins) return "win";
  const near =
    unknown === "king-near" ? qpKingSteps(c.wk, c.p) <= 2 : qpKingNear(c);
  return near ? "win" : "draw";
}

/** 문제 판 FEN(백 차례) */
export function qpCaseFen(c: Pick<QpCase, "wk" | "q" | "bk" | "p">): string {
  const cells = Array<string>(64).fill("");
  cells[squareAt(c.wk)] = "K";
  cells[squareAt(c.q)] = "Q";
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
export const qpCaseOf = (id: string) => QP_CASES.find((c) => c.id === id);

/** 맞힌 뒤 해설: 판정이 본 것(폰 세로줄, 내 킹이 이기는 칸에 닿는가)을 판에서 읽어 쓴다 */
export function explainQp(c: QpCase): string[] {
  const kind = qpFile(c.p);
  const head = `${c.p} 폰은 ${copula(QP_FILE_NAME[kind])}.`;
  if (kind === "center" || kind === "knight")
    return [
      head,
      "퀸이 체크하거나 승급 칸을 노려 흑 킹을 승급 칸에 세우고, 그때마다 내 킹을 한 걸음 데려와요. 내 킹이 멀어도 이겨요.",
    ];
  const t = qpTargets(c.p) as {
    squares: string[];
    moves: number;
    except: string[];
  };
  const why =
    kind === "bishop"
      ? `흑 킹이 폰 쪽 구석 ${ro(qpCorner(c.p))} 가면 퀸이 폰을 잡을 때 스테일메이트가 돼요.`
      : `흑 킹이 폰 쪽 구석 ${qpCorner(c.p)}에 들어가면 폰이 막혀, 퀸이 흑 킹 둘레 칸을 막는 순간 스테일메이트가 돼요.`;
  const reach = t.moves === 1 ? "한 수에" : "두 수 안에";
  const near = qpKingNear(c);
  if (t.except.includes(c.wk))
    return [
      head,
      why,
      `내 킹은 ${c.wk}에 있어 한 수에 ${t.squares.join("·")} 가운데 한 칸에 갈 수 있지만, ${topic(c.wk)} 규칙의 예외라 비기는 칸이에요. 그래서 비겨요.`,
    ];
  return [
    head,
    why,
    near
      ? `내 킹은 ${c.wk}에 있어 ${reach} ${t.squares.join("·")} 가운데 한 칸에 갈 수 있어요. 그래서 이겨요.`
      : `내 킹은 ${c.wk}에 있어 ${reach} ${t.squares.join("·")}에 갈 수 없어요. 그래서 비겨요.`,
  ];
}

/** [백 킹, 퀸, 흑 킹, 흑 폰] 칸을 판 자리로 */
const at = (s: readonly [string, string, string, string]) => ({
  wk: s[0],
  q: s[1],
  bk: s[2],
  p: s[3],
});

/** 이기는 칸 규칙 한 줄(「c2 폰이면 b3·d2」) */
const targetText = (p: string) =>
  `${p} 폰이면 ${(qpTargets(p) as { squares: string[] }).squares.join("·")}`;

/**
 * 「내 킹이 가까우면」 쪽 그림: 흑 킹 b2·폰 c2·퀸 d8에 내 킹 a4(한 수에 b3). 문제 판에 없는 내 킹 칸이고, 이 가족(c2 b2 Qd8)은
 * 모든 내 킹 칸에서 규칙과 표가 같다(bench `zone`, 시험이 그 가족인지 본다)
 */
export const QP_NEAR_FIGURE = { wk: "a4", q: "d8", bk: "b2", p: "c2" } as const;

/**
 * 설명 쪽(묶음을 처음 열면 보인다). 이 묶음만 열어도 풀 수 있게 판정에 쓰는 사실을 모두 적는다.
 * 그림은 문제 판과 겹치지 않게 연습 시작 판(e폰), 출처 판(비숍 폰 비김), `QP_NEAR_FIGURE`를 쓴다. 결과는 bench 기록이 본다
 */
function pages(): ReadingPage[] {
  const center = at(
    QP_DRILL_TEXTS[0]?.start as readonly [string, string, string, string],
  );
  const draw = at(QP_SOURCE.bishop.start);
  const near = QP_NEAR_FIGURE;
  const t = qpTargets(near.p) as { squares: string[]; moves: number };
  const reach = t.squares.find(
    (s) => qpKingSteps(near.wk, s) <= t.moves,
  ) as string;
  return [
    {
      title: "폰 세로줄로 가르기",
      body: [
        "흑 폰이 한 칸만 가면 퀸이 되는 판에서, 흑 킹이 폰 곁을 지키고 나에게는 킹과 퀸이 있어요. 폰이 퀸이 되는 칸, 곧 폰 바로 앞 칸을 **승급 칸**이라고 불러요.",
        "이기는지 비기는지는 폰이 어느 세로줄에 있는지로 먼저 갈라요. d·e줄 폰은 **가운데 폰**, b·g줄 폰은 **나이트 폰**, c·f줄 폰은 **비숍 폰**, a·h줄 폰은 **룩 폰**이라고 불러요. 처음 판에서 나이트·비숍·룩이 서는 세로줄이라 붙은 이름이에요.",
        `가운데 폰과 나이트 폰은 내 킹이 멀어도 이겨요. 퀸으로 체크하거나 승급 칸을 노려 흑 킹을 승급 칸에 세우면 폰이 나가지 못해요. 그때마다 내 킹을 한 걸음 데려와 폰을 잡아요. 그림은 ${center.p} 폰이고 내 킹이 ${center.wk}에 멀리 있어도 이기는 판이에요.`,
        "드물게 내 킹이 퀸이 체크할 길을 막아 비기는 판도 있지만, 이 묶음의 문제에는 나오지 않아요.",
      ],
      fen: qpCaseFen(center),
      marks: [center.p],
    },
    {
      title: "비숍 폰과 룩 폰",
      body: [
        "폰이 서 있는 쪽의 판 구석(c·a줄 폰이면 a1, f·h줄 폰이면 h1)을 **폰 쪽 구석**이라고 불러요. 비숍 폰과 룩 폰은 흑 킹이 폰 쪽 구석으로 가 스테일메이트(체크가 아닌데 둘 수가 없어 비김)를 노려요.",
        `비숍 폰은 흑 킹이 폰 쪽 구석에 들어가면 퀸이 폰을 잡는 순간 흑 킹이 둘 곳이 없어 스테일메이트예요. 폰을 그냥 두면 흑은 승급해요. 그림은 ${draw.p} 폰이고 흑 킹이 폰 쪽 구석 ${ro(qpCorner(draw.p))} 갈 수 있어요. 다음 쪽 규칙으로 보면 ${draw.wk}의 내 킹은 한 수에 ${(qpTargets(draw.p) as { squares: string[] }).squares.join("·")}에 갈 수 없어 비기는 판이에요.`,
        "룩 폰은 흑 킹이 폰 쪽 구석, 곧 승급 칸에 들어가요. 폰은 막혀 나가지 못하고 흑이 둘 수는 킹 수뿐이라, 퀸이 흑 킹 둘레 칸을 막는 순간 스테일메이트가 돼요. 그래서 내 킹이 멀면 둘 다 비겨요.",
      ],
      fen: qpCaseFen(draw),
      marks: [qpCorner(draw.p), draw.p],
    },
    {
      title: "내 킹이 가까우면",
      body: [
        "비숍 폰과 룩 폰도 내 킹이 가까우면 이겨요. 영어 위키백과 「Queen versus pawn endgame」가 흑 킹이 폰과 폰 쪽 구석 사이(c2 폰이면 b2·b1, a2 폰이면 b2·b1)에 있을 때의 규칙을 알려 줘요. 내 차례에 내 킹이 지금 자리에서 아래 칸까지 정해진 수 안에 갈 수 있으면 이겨요. 이 칸을 **이기는 칸**이라고 불러요.",
        `비숍 폰은 **한 수에** 갈 수 있으면 이겨요. ${targetText("c2")}, ${copula(targetText("f2"))}. 다만 내 킹이 d1(f2 폰이면 e1)에 있으면 비겨요.`,
        `룩 폰은 **두 수 안에** 갈 수 있으면 이겨요. ${targetText("a2")}, ${copula(targetText("h2"))}.`,
        `그림은 ${near.p} 폰이고 내 킹(${near.wk})이 한 수에 ${ro(reach)} 갈 수 있어 이겨요.`,
      ],
      fen: qpCaseFen(near),
      marks: t.squares,
    },
  ];
}

/** 문제 하나(정답 자리를 옮기기 전) */
function quizOf(c: QpCase): ReadingQuiz {
  const win = qpJudge(c) === "win";
  return {
    id: c.id,
    fen: qpCaseFen(c),
    question: "백 차례예요. 백이 이기나요, 비기나요?",
    ask: { kind: "queen-pawn" },
    options: [QP_WIN, QP_DRAW],
    ordered: false,
    answer: [win ? QP_WIN : QP_DRAW],
  };
}

/** 정답 화면 자리를 공용 셈(`arrangeGroups`)으로 정한 문제들 */
function arrangedQuizzes(): ReadingQuiz[] {
  const raw = QP_CASES.map(quizOf);
  const placed = arrangeGroups("chess-qp-judge", [
    {
      id: "qp-judge",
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

/** 퀸 대 폰 문제 묶음 */
export const QP_JUDGE_SET: ReadingSet = {
  id: "qp-judge",
  title: "퀸 대 폰: 이기나 비기나",
  summary:
    "흑 폰이 한 칸만 가면 퀸이 되는 판에서, 폰 세로줄과 내 킹 자리를 보고 백이 이기는지 비기는지 가려요.",
  pages: pages(),
  quizzes: arrangedQuizzes(),
};
