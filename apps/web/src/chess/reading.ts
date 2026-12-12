/*
 * 체스 수 배우기 중반 단원 「판 읽기」 묶음 넷(docs/26 6절 「판 읽기」, docs/60-curriculum-chess.md 3절 1번):
 * 폰 구조 낱말 · 열린 줄과 룩 · 전초기지와 나이트 · 좋은 비숍과 나쁜 비숍.
 * - 묶음마다 설명 쪽(글과 판 그림, 짚을 칸에 고리)과 퀴즈(판에서 칸을 누르거나 보기를 고름)
 * - 퀴즈의 답은 엔진의 판정 함수(`@game/chess-engine` structure.ts)로만 정한다(`readingAnswers`). 자료의 `answer`는 사람이 읽으라고 적어 둔 것이고,
 *   시험(`reading.test.ts`)이 판정 함수로 다시 구해 같은지 본다
 * - 해설도 판에서 판정 함수로 만든다(`explainReading`)
 * 진행 기록·날짜 간격 복습은 다른 문제와 같은 기록(퀴즈 id)을 쓴다.
 */

import {
  type Board,
  bishopColorPawns,
  centralPawns,
  fileOf,
  isBackwardPawn,
  isBadBishop,
  isDoubledPawn,
  isGoodBishop,
  isHalfOpenFile,
  isHole,
  isIsolatedPawn,
  isOpenFile,
  isOutpost,
  isPassedPawn,
  neighborFiles,
  other,
  parseFen,
  pawnIslands,
  pawnsOf,
  rankFor,
  SIDE_NAMES,
  type Side,
  squareAt,
  squareColor,
  squareName,
} from "@game/chess-engine";

import { copula, ro, topic } from "@/lib/josa";

import {
  DRAW_DEFENSE_SET,
  ddAnswer,
  ddCaseOf,
  explainDd,
} from "./draw-defense-quiz";
import {
  explainQp,
  QP_DRAW,
  QP_JUDGE_SET,
  QP_WIN,
  qpCaseOf,
  qpJudge,
} from "./kqkp-quiz";
import {
  explainRp,
  RP_JUDGE_SET,
  rpCaseOf,
  rpCutAnswer,
  rpRaceAnswer,
} from "./krkp-quiz";

/** 퀴즈가 묻는 것. 판정 함수 하나와 짝이다 */
export type ReadingAsk =
  | { kind: "isolated" | "doubled" | "backward" | "passed" }
  | { kind: "islands"; side: Side }
  | { kind: "hole"; side: Side }
  | { kind: "open-file" }
  | { kind: "half-open-file"; side: Side }
  | { kind: "outpost"; side: Side }
  | { kind: "bad-bishop" | "good-bishop" }
  /** 퀸 대 폰: 백이 이기나 비기나(판정 `kqkp-quiz.ts` `qpJudge`, 정답은 bench 기록과 맞춰 봄) */
  | { kind: "queen-pawn" }
  /** 룩 대 폰: 룩을 어디로 옮기면 흑 킹을 자르나(판정 `krkp-cases.ts` `rpCutPick`, 정답 수가 이기는지는 bench 기록과 맞춰 봄) */
  | { kind: "rook-pawn" }
  /** 룩 대 폰 경주: 내 킹이 폰보다 몇 수 늦거나 빠른가(셈 `krkp-cases.ts` `rpLateBy`) */
  | { kind: "rook-pawn-race" }
  /** 스테일메이트로 비기는 수비: 흑 킹을 어디로 옮기면 비기나(판정 `draw-defense-judge.ts` `ddAnswer`, 증명은 시험·bench 기록) */
  | { kind: "draw-defense" };

/** 설명 한 쪽 */
export interface ReadingPage {
  title: string;
  /** 문단. `**굵게**`만 쓴다 */
  body: string[];
  /** 판 그림 */
  fen: string;
  /** 고리로 짚을 칸 */
  marks: string[];
}

/** 퀴즈 하나 */
export interface ReadingQuiz {
  id: string;
  fen: string;
  question: string;
  ask: ReadingAsk;
  /**
   * 누를 수 있는 칸(판에서 고르기). 이 밖의 칸은 눌러도 판정하지 않는다.
   * 보기 고르기(폰 섬 수)는 칸 대신 `options`
   */
  choices?: string[];
  /** 보기 단추(폰 섬 수) */
  options?: string[];
  /**
   * 보기가 차례 있는 값이라 화면에서 차례를 깨지 않는다(공용 `tutorial/answer-slots.ts`의 `ChoiceQuiz.ordered`와 같은 뜻).
   * 수만 든 보기가 작은 수부터면 반드시 적는다(시험이 `orderFlagFaults`로 본다)
   */
  ordered?: boolean;
  /** 고를 칸에 고리를 둘까(빈 칸을 고를 때) */
  marked?: boolean;
  /** 이 기물을 옮길 칸을 고르는 퀴즈면 그 기물 자리(시험이 고를 칸마다 둘 수 있는 수인지 본다) */
  piece?: string;
  /** 판정 함수로 정해지는 답(시험이 다시 구해 맞춰 본다). 겹친 폰처럼 여럿이면 어느 것을 골라도 맞다 */
  answer: string[];
}

export interface ReadingSet {
  id: string;
  title: string;
  summary: string;
  pages: ReadingPage[];
  quizzes: ReadingQuiz[];
}

const FILE = "abcdefgh";
const fileWord = (f: number) => `${FILE[f]}줄`;
const side = (s: Side) => SIDE_NAMES[s];

/** 칸 하나가 판정 함수로 참인가 */
function holds(board: Board, at: number, ask: ReadingAsk): boolean {
  switch (ask.kind) {
    case "isolated":
      return isIsolatedPawn(board, at);
    case "doubled":
      return isDoubledPawn(board, at);
    case "backward":
      return isBackwardPawn(board, at);
    case "passed":
      return isPassedPawn(board, at);
    case "hole":
      return isHole(board, at, ask.side);
    case "open-file":
      return isOpenFile(board, fileOf(at));
    case "half-open-file":
      return isHalfOpenFile(board, fileOf(at), ask.side);
    case "outpost":
      return isOutpost(board, at, ask.side);
    case "bad-bishop":
      return isBadBishop(board, at);
    case "good-bishop":
      return isGoodBishop(board, at);
    case "islands":
    case "queen-pawn":
    case "rook-pawn":
    case "rook-pawn-race":
    case "draw-defense":
      return false;
  }
}

/** 폰 섬 수의 보기 글 */
export const islandOption = (n: number) => `${n}개`;

/** 판정 함수로 구한 답: 고를 칸 가운데 참인 칸들, 폰 섬은 섬 수의 보기 글 */
export function readingAnswers(quiz: ReadingQuiz): string[] {
  const board = parseFen(quiz.fen).board;
  if (quiz.ask.kind === "islands")
    return [islandOption(pawnIslands(board, quiz.ask.side).length)];
  if (quiz.ask.kind === "queen-pawn") {
    const c = qpCaseOf(quiz.id);
    return c ? [qpJudge(c) === "win" ? QP_WIN : QP_DRAW] : [];
  }
  if (quiz.ask.kind === "rook-pawn") {
    const c = rpCaseOf(quiz.id);
    const answer = c ? rpCutAnswer(c) : null;
    return answer ? [answer] : [];
  }
  if (quiz.ask.kind === "rook-pawn-race") {
    const c = rpCaseOf(quiz.id);
    return c ? [rpRaceAnswer(c)] : [];
  }
  if (quiz.ask.kind === "draw-defense") {
    const c = ddCaseOf(quiz.id);
    const answer = c ? ddAnswer(c) : null;
    return answer ? [answer] : [];
  }
  const ask = quiz.ask;
  return (quiz.choices ?? []).filter((name) =>
    holds(board, squareAt(name), ask),
  );
}

/** 칸의 기물이 어느 편인가(없으면 백) */
const sideAt = (board: Board, at: number): Side =>
  (board[at]?.[0] as Side | undefined) ?? "w";

/** 세로줄 묶음 이름(「a·b줄」) */
const filesWord = (files: readonly number[]) =>
  `${files.map((f) => FILE[f]).join("·")}줄`;

/** 옆 세로줄 이름들(「c줄과 e줄」, 가장자리면 하나) */
const neighborsWord = (f: number) => neighborFiles(f).map(fileWord).join("과 ");

/** 칸 색 이름 */
const colorWord = (at: number) =>
  squareColor(at) === 0 ? "밝은 칸" : "어두운 칸";

/**
 * 옆 세로줄의 그 편 폰이 이 칸을 앞으로도 노릴 수 없는 까닭을 세로줄마다(구멍·전초기지 해설).
 * 판정 함수가 참이면 옆 폰은 없거나 이 칸과 같은 가로줄이거나 이미 지나 있다
 */
function besideWhy(board: Board, at: number, who: Side): string {
  const f = fileOf(at);
  const r = rankFor(at, who);
  const lines = neighborFiles(f).map((x) => {
    const ps = pawnsOf(board, who).filter((p) => fileOf(p) === x);
    if (ps.length === 0) return `${fileWord(x)}에는 ${side(who)} 폰이 없어요.`;
    return ps
      .map((p) =>
        rankFor(p, who) === r
          ? `${side(who)} ${squareName(p)} 폰은 이 칸과 같은 가로줄이에요.`
          : `${side(who)} ${squareName(p)} 폰은 이미 이 칸을 지나 앞으로 나가 있어요.`,
      )
      .join(" ");
  });
  return `${lines.join(" ")} 폰은 뒤로 갈 수 없으니, 앞으로도 이 칸을 노릴 ${side(who)} 폰이 없어요.`;
}

/** 맞힌 뒤 해설: 판정 함수가 본 것을 판에서 다시 읽어 쓴다 */
export function explainReading(quiz: ReadingQuiz): string[] {
  const board = parseFen(quiz.fen).board;
  const ask = quiz.ask;
  if (ask.kind === "queen-pawn") {
    const c = qpCaseOf(quiz.id);
    return c ? explainQp(c) : [];
  }
  if (ask.kind === "draw-defense") {
    const c = ddCaseOf(quiz.id);
    return c ? explainDd(c) : [];
  }
  if (ask.kind === "rook-pawn" || ask.kind === "rook-pawn-race") {
    const c = rpCaseOf(quiz.id);
    return c ? explainRp(c) : [];
  }
  if (ask.kind === "islands") {
    const islands = pawnIslands(board, ask.side);
    return [
      `${side(ask.side)} 폰은 ${ro(islands.map(filesWord).join(", "))} 갈려 폰 섬이 ${islands.length}개예요.`,
    ];
  }
  const answers = readingAnswers(quiz);
  const first = answers[0];
  if (!first) return [];
  const at = squareAt(first);
  const s = sideAt(board, at);
  const enemy = other(s);
  const f = fileOf(at);
  const r = rankFor(
    at,
    ask.kind === "outpost" || ask.kind === "hole" ? ask.side : s,
  );
  switch (ask.kind) {
    case "isolated":
      return [
        `${side(s)} ${first} 폰 옆 세로줄(${neighborsWord(f)})에 ${side(s)} 폰이 없어요. 그래서 외톨이 폰이에요.`,
      ];
    case "doubled": {
      const same = pawnsOf(board, s)
        .filter((p) => fileOf(p) === f)
        .map(squareName)
        .sort();
      return [
        `${fileWord(f)}에 ${side(s)} 폰 ${same.length}개(${same.join("·")})가 앞뒤로 서 있어요. 그래서 겹친 폰이에요.`,
      ];
    }
    case "backward": {
      const beside = pawnsOf(board, s)
        .filter((p) => Math.abs(fileOf(p) - f) === 1)
        .map(squareName)
        .sort();
      const stop = squareName(at + (s === "w" ? -8 : 8));
      const hitters = pawnsOf(board, enemy)
        .filter((p) => Math.abs(fileOf(p) - f) === 1 && rankFor(p, s) === r + 2)
        .map(squareName)
        .sort();
      return [
        `옆 세로줄의 ${side(s)} 폰(${beside.join("·")})은 ${first} 폰과 같은 가로줄이거나 더 앞에 있어 이 폰을 지켜 줄 수 없어요.`,
        `바로 앞 ${topic(stop)} ${side(enemy)} ${hitters.join("·")} 폰이 노려 안전하게 나아갈 수 없어요. ${fileWord(f)}에는 ${side(enemy)} 폰이 없어요. 그래서 뒤처진 폰이에요.`,
      ];
    }
    case "passed":
      return [
        `${first} 폰 앞쪽으로 ${filesWord([f, ...neighborFiles(f)].sort())}에 ${side(enemy)} 폰이 없어요. 끝줄까지 막거나 잡을 폰이 없는 패스 폰이에요.`,
      ];
    case "hole":
      return [
        `${topic(first)} ${side(ask.side)} 쪽에서 센 ${r}번째 가로줄이에요.`,
        besideWhy(board, at, ask.side),
        `그래서 ${side(ask.side)}의 구멍이에요.`,
      ];
    case "open-file":
      return [`${fileWord(f)}에는 폰이 하나도 없어요. 그래서 열린 줄이에요.`];
    case "half-open-file": {
      const theirs = pawnsOf(board, other(ask.side))
        .filter((p) => fileOf(p) === f)
        .map(squareName);
      return [
        `${fileWord(f)}에는 ${side(ask.side)} 폰은 없고 ${side(other(ask.side))} 폰(${theirs.join("·")})만 있어요. 그래서 ${side(ask.side)}에게 반열린 줄이에요.`,
      ];
    }
    case "outpost": {
      const me = ask.side;
      const guards = pawnsOf(board, me)
        .filter(
          (p) => Math.abs(fileOf(p) - f) === 1 && rankFor(p, me) === r - 1,
        )
        .map(squareName)
        .sort();
      return [
        `${topic(first)} ${side(me)} 쪽에서 센 ${r}번째 가로줄이고, ${side(me)} ${guards.join("·")} 폰이 지켜요.`,
        besideWhy(board, at, other(me)),
        "그래서 전초기지예요.",
      ];
    }
    case "bad-bishop": {
      const same = bishopColorPawns(board, at).map(squareName).sort();
      return [
        `${side(s)} ${first} 비숍은 ${colorWord(at)} 비숍이에요. 비숍과 같은 색 칸에 가운데 ${side(s)} 폰이 ${same.length}개(${same.join("·")}) 서 있어요. 둘 이상이라 나쁜 비숍으로 쳐요.`,
      ];
    }
    case "good-bishop": {
      const same = bishopColorPawns(board, at).length;
      const central = centralPawns(board, s).length;
      return [
        `${side(s)} ${first} 비숍은 ${colorWord(at)} 비숍이에요. 가운데 ${side(s)} 폰이 ${same === 0 ? "같은 색 칸에는 없고" : `같은 색 칸에 ${same}개,`} 다른 색 칸에 ${central - same}개 서 있어요. 다른 색 칸에 둘 이상, 같은 색 칸에 하나 이하라 좋은 비숍으로 쳐요.`,
      ];
    }
  }
}

/** 틀렸을 때 다시 볼 정의 한 문장 */
export function readingHint(ask: ReadingAsk): string {
  switch (ask.kind) {
    case "draw-defense":
      return "스테일메이트는 둘 차례인 편이 체크를 받지 않았는데 둘 수가 없는 판이에요. 퀸이 비숍 폰을 노리면 흑 킹은 폰 옆 구석으로, 백 폰이 7번째 가로줄이면 승급 칸으로 가요.";
    case "queen-pawn":
      return "가운데 폰과 나이트 폰은 내 킹이 멀어도 이겨요. 비숍 폰과 룩 폰은 내 킹이 이기는 칸에 정해진 수 안에 갈 수 있을 때만 이겨요.";
    case "rook-pawn-race":
      return "내 킹 걸음은 폰이 아니라 승급 칸까지 세고, 대각선도 한 걸음이에요. 폰이 승급할 때까지 남은 수는 가로줄 번호에서 1을 뺀 수예요. 내 차례이니 두 수를 그대로 견줘요.";
    case "rook-pawn":
      return "자르기는 룩을 흑 킹과 폰 사이 세로줄에 두고, 흑 킹과 룩 사이에 빈 세로줄이 한 줄 이상 있게 하는 것이에요.";
    case "isolated":
      return "외톨이 폰은 바로 옆 세로줄에 같은 편 폰이 하나도 없는 폰이에요.";
    case "doubled":
      return "겹친 폰은 같은 세로줄에 같은 편 폰이 둘 이상 선 것이에요.";
    case "backward":
      return "뒤처진 폰은 세 가지가 모두 맞는 폰이에요. 옆 세로줄의 내 폰이 지켜 줄 수 없고, 바로 앞 칸을 상대 폰이 노리고, 그 세로줄에 상대 폰이 없어요.";
    case "passed":
      return "패스 폰은 앞쪽으로 같은 세로줄과 옆 세로줄에 상대 폰이 없는 폰이에요.";
    case "islands":
      return "내 폰이 없는 세로줄을 경계로 내 폰 무리를 세요.";
    case "hole":
      return "구멍은 그 편 쪽에서 센 3~5번째 가로줄에서 그 편 폰이 앞으로도 노릴 수 없는 칸이에요.";
    case "open-file":
      return "열린 줄은 폰이 하나도 없는 세로줄이에요.";
    case "half-open-file":
      return "반열린 줄은 내 폰은 없고 상대 폰만 있는 세로줄이에요.";
    case "outpost":
      return "전초기지는 내 쪽에서 센 4~6번째 가로줄에 있고, 내 폰이 지키고, 상대 폰이 앞으로도 노릴 수 없는 칸이에요.";
    case "bad-bishop":
      return "c·d·e·f줄의 내 폰이 비숍과 같은 색 칸에 둘 이상 서 있으면 나쁜 비숍이에요.";
    case "good-bishop":
      return "c·d·e·f줄의 내 폰이 비숍과 다른 색 칸에 둘 이상이고 같은 색 칸에 하나 이하면 좋은 비숍이에요.";
  }
}

/* ---------- 폰 구조 낱말 ---------- */

const PAWN_SET: ReadingSet = {
  id: "read-pawns",
  title: "폰 구조 낱말",
  summary: "폰 배치에 붙은 이름 여섯을 배우고, 판에서 그 폰과 칸을 찾아요.",
  pages: [
    {
      title: "외톨이 폰",
      body: [
        "폰은 뒤로 물러날 수 없어서, 한 번 생긴 폰 배치는 쉽게 바뀌지 않고 오래 남아요. 그래서 폰 배치를 보면 어디가 약하고 어디가 튼튼한지 미리 알 수 있어요. 폰들이 놓인 모양을 **폰 구조**라고 해요.",
        "이제부터 세로줄은 글자를 붙여 c줄·e줄처럼 불러요. 바로 옆 세로줄에 같은 편 폰이 하나도 없는 폰을 **외톨이 폰**이라고 해요. 그림의 백 d4 폰은 c줄과 e줄에 백 폰이 없어요.",
        "외톨이 폰은 옆 폰이 지켜 줄 수 없어서, 상대가 노리면 나이트·룩 같은 폰 아닌 기물로 지켜야 해요.",
      ],
      fen: "r1bq1rk1/pp3ppp/2n1pn2/8/3P4/2NB1N2/PP3PPP/R1BQ1RK1 w - - 0 1",
      marks: ["d4"],
    },
    {
      title: "겹친 폰",
      body: [
        "같은 세로줄에 같은 편 폰이 둘 이상 서면 **겹친 폰**이라고 해요. 폰은 상대 기물을 잡을 때만 옆 세로줄로 옮겨 가요. 그래서 겹친 폰은 폰이 잡으며 옆 세로줄로 옮겨 갈 때 생겨요.",
        "그림에서는 b2에 있던 백 폰이 c3의 흑 기물을 잡고 c3으로 옮겨 가, c2·c3에 백 폰이 겹쳤어요. 겹친 폰은 서로 지켜 주지 못하고, 앞 폰이 뒤 폰의 길을 막아요.",
      ],
      fen: "r1bqk2r/pppp1ppp/2n2n2/4p3/4P3/2P2N2/P1PP1PPP/R1BQKB1R w KQkq - 0 1",
      marks: ["c2", "c3"],
    },
    {
      title: "뒤처진 폰",
      body: [
        "옆 폰들보다 뒤에 남아 혼자 처진 폰이 있어요. 아래 세 가지가 모두 맞으면 **뒤처진 폰**이라고 해요.",
        "① 옆 세로줄의 내 폰이 모두 이 폰과 같은 가로줄이거나 더 앞에 있어요. 폰은 대각선 앞만 지키니, 이 폰을 지켜 줄 폰이 없어요. ② 바로 앞 칸을 상대 폰이 노려서, 앞으로 나가면 잡혀요. ③ 이 폰의 세로줄에 상대 폰이 없어요. 그래서 상대 룩이 그 줄을 따라 이 폰을 노리기 쉬워요.",
        "그림의 흑 d6 폰은 c줄에 흑 폰이 없고 e5 폰은 앞에 있어 지켜 줄 폰이 없어요(①). 앞 칸 d5는 백 e4 폰이 노리고(②), d줄에는 백 폰이 없어요(③). 옆 세로줄에 내 폰이 하나도 없으면 뒤처진 폰이 아니라 외톨이 폰이라고 불러요.",
      ],
      fen: "4k3/5ppp/p2p4/1p2p3/4P3/8/PPP2PPP/4K3 w - - 0 1",
      marks: ["d6", "d5"],
    },
    {
      title: "패스 폰",
      body: [
        "폰 앞쪽으로 같은 세로줄과 바로 옆 세로줄에 상대 폰이 하나도 없으면, 끝줄(백은 8번째, 흑은 1번째 가로줄)까지 가는 길을 막거나 잡을 폰이 없어요. 상대 폰을 모두 지나쳤다는 뜻에서 이런 폰을 **패스 폰**이라고 해요.",
        "그림의 백 b5 폰은 a·b·c줄 앞쪽에 흑 폰이 없어요. 패스 폰은 퀸이 될 수 있어서 상대가 기물로 막아야 해요.",
      ],
      fen: "6k1/5ppp/8/1P6/8/8/5PPP/6K1 w - - 0 1",
      marks: ["b5"],
    },
    {
      title: "폰 섬",
      body: [
        "내 폰이 없는 세로줄을 경계로 갈린 내 폰 무리를 **폰 섬**이라고 해요. 폰이 하나뿐인 무리도 섬 하나예요.",
        "그림에서 백 폰은 a·b줄, d줄, f·g·h줄로 갈려 섬이 셋이고, 흑 폰은 a·b줄과 e·f·g·h줄로 섬이 둘이에요. 섬이 늘면 섬 끝마다 한쪽 옆을 지켜 줄 폰이 없는 폰이 생겨서, 폰 섬은 적을수록 좋아요.",
      ],
      fen: "4k3/pp3ppp/4p3/8/3P4/8/PP3PPP/4K3 w - - 0 1",
      marks: ["a2", "b2", "d4", "f2", "g2", "h2"],
    },
    {
      title: "구멍",
      body: [
        "폰은 앞으로만 가고 대각선 앞 칸만 노리고 지켜요. 그래서 칸 하나를 골랐을 때 그 칸 옆 세로줄의 내 폰이 모두 그 칸과 같은 가로줄이거나 더 앞에 있으면, 그 칸은 앞으로 영영 폰으로 지킬 수 없어요.",
        "판의 내 쪽 절반과 그 바로 앞(내 쪽에서 센 3~5번째 가로줄)에서 이렇게 폰으로 지킬 수 없는 칸을 **구멍**이라고 해요. 1·2번째 가로줄 칸은 그보다 뒤에 폰이 설 수 없어서 어느 판에서나 폰으로 지킬 수 없어요. 그래서 넣으면 그 줄 칸이 늘 모두 구멍이 되니 세지 않아요.",
        "그림에서 백은 c4·e4 폰을 나란히 세웠지만, 그 사이 d4는 백의 구멍이에요. 상대 기물이 구멍에 자리 잡으면 폰으로 쫓아낼 수 없어요.",
      ],
      fen: "4k3/pp3ppp/3p4/8/2P1P3/8/PP3PPP/4K3 w - - 0 1",
      marks: ["d4"],
    },
  ],
  quizzes: [
    {
      id: "read-pawns-1",
      fen: "r4rk1/pp2bppp/2pp1n2/8/2P1P3/2N5/PP4PP/R1B2RK1 w - - 0 1",
      question: "백 폰 가운데 외톨이 폰을 누르세요.",
      ask: { kind: "isolated" },
      choices: ["a2", "b2", "c4", "e4", "g2", "h2"],
      answer: ["e4"],
    },
    {
      id: "read-pawns-2",
      fen: "r4rk1/5ppp/p1p5/3p4/8/2P1P3/PP3PPP/R4RK1 w - - 0 1",
      question: "흑 폰 가운데 외톨이 폰을 누르세요.",
      ask: { kind: "isolated" },
      choices: ["a6", "c6", "d5", "f7", "g7", "h7"],
      answer: ["a6"],
    },
    {
      id: "read-pawns-3",
      fen: "r4rk1/ppp2ppp/3p4/4p3/4P3/3P1P2/PPP2P1P/R4RK1 w - - 0 1",
      question:
        "백의 겹친 폰을 누르세요. 겹친 폰 가운데 어느 것을 눌러도 돼요.",
      ask: { kind: "doubled" },
      choices: ["a2", "b2", "c2", "d3", "e4", "f3", "f2", "h2"],
      answer: ["f2", "f3"],
    },
    {
      id: "read-pawns-4",
      fen: "r4rk1/pp3p1p/2p2p2/4p3/4P3/3P1N2/PPP2PPP/R4RK1 w - - 0 1",
      question:
        "흑의 겹친 폰을 누르세요. 겹친 폰 가운데 어느 것을 눌러도 돼요.",
      ask: { kind: "doubled" },
      choices: ["a7", "b7", "c6", "e5", "f6", "f7", "h7"],
      answer: ["f6", "f7"],
    },
    {
      id: "read-pawns-5",
      fen: "r2q1rk1/p4ppp/2p1p3/1p1p4/3P4/4P3/PP3PPP/R2Q1RK1 w - - 0 1",
      question: "흑 폰 가운데 뒤처진 폰을 누르세요.",
      ask: { kind: "backward" },
      choices: ["a7", "b5", "c6", "d5", "e6", "f7", "g7", "h7"],
      answer: ["c6"],
    },
    {
      id: "read-pawns-6",
      fen: "r1bq1rk1/pp4pp/2p5/3p1p2/3P1P2/2P1P3/PP4PP/R1BQ1RK1 w - - 0 1",
      question: "백 폰 가운데 뒤처진 폰을 누르세요.",
      ask: { kind: "backward" },
      choices: ["a2", "b2", "c3", "d4", "e3", "f4", "g2", "h2"],
      answer: ["e3"],
    },
    {
      id: "read-pawns-7",
      fen: "3r2k1/1p3ppp/p7/3P4/8/1P6/P4PPP/3R2K1 w - - 0 1",
      question: "백 폰 가운데 패스 폰을 누르세요.",
      ask: { kind: "passed" },
      choices: ["a2", "b3", "d5", "f2", "g2", "h2"],
      answer: ["d5"],
    },
    {
      id: "read-pawns-8",
      fen: "2r3k1/5ppp/p7/4p3/2p5/P3P3/5PPP/2R3K1 w - - 0 1",
      question: "흑 폰 가운데 패스 폰을 누르세요.",
      ask: { kind: "passed" },
      choices: ["a6", "c4", "e5", "f7", "g7", "h7"],
      answer: ["c4"],
    },
    {
      id: "read-pawns-9",
      fen: "3r2k1/pp3ppp/8/8/4P3/2P4P/P5P1/3R2K1 w - - 0 1",
      question: "백의 폰 섬은 몇 개인가요?",
      ask: { kind: "islands", side: "w" },
      options: ["1개", "2개", "3개", "4개"],
      ordered: true,
      answer: ["4개"],
    },
    {
      id: "read-pawns-10",
      fen: "r2q1rk1/4bppp/p2p1n2/1p2p3/4P3/N1P5/PP3PPP/R2QKB1R w - - 0 1",
      question: "고리를 두른 칸 가운데 흑의 구멍을 누르세요.",
      ask: { kind: "hole", side: "b" },
      choices: ["c5", "d5", "f5"],
      marked: true,
      answer: ["d5"],
    },
  ],
};

/* ---------- 열린 줄과 룩 ---------- */

const FILE_SET: ReadingSet = {
  id: "read-files",
  title: "열린 줄과 룩",
  summary: "폰이 막지 않은 세로줄을 찾아, 룩을 어느 세로줄에 둘지 익혀요.",
  pages: [
    {
      title: "열린 줄",
      body: [
        "룩은 세로줄을 따라 멀리 가는데, 같은 세로줄에 폰이 서 있으면 거기서 막혀요. 폰이 하나도 없는 세로줄을 **열린 줄**이라고 해요.",
        "그림의 c줄에는 폰이 없어서 c1 룩이 c8까지 막힘없이 노려요. 룩은 열린 줄을 따라 판의 상대 쪽 절반으로 들어갈 수 있어요.",
      ],
      fen: "2r2rk1/pp3ppp/4p3/8/3P4/8/PP3PPP/2R2RK1 w - - 0 1",
      marks: ["c1"],
    },
    {
      title: "반열린 줄",
      body: [
        "내 폰은 없고 상대 폰만 있는 세로줄을 내게 **반열린 줄**이라고 해요. 상대에게는 자기 폰이 막고 있는 줄이라 반열린 줄이 아니에요.",
        "그림의 d줄에는 흑 d5 폰만 있어요. 백에게 반열린 줄이라 d1 룩이 d5 폰을 곧바로 노려요.",
      ],
      fen: "3r1rk1/pp3ppp/4p3/3p4/8/2P1P3/PP3PPP/3R1RK1 w - - 0 1",
      marks: ["d1", "d5"],
    },
    {
      title: "룩을 둘 세로줄",
      body: [
        "룩이나 퀸을 열린 줄이나 내게 반열린 줄에 두면 좋다고 해요. 내 폰이 있는 세로줄에서는 룩이 내 폰에 막혀 앞으로 나가지 못해요.",
        "룩을 옮길 세로줄을 고를 때는 세로줄마다 두 가지를 봐요. 폰이 하나도 없으면 열린 줄, 내 폰은 없고 상대 폰만 있으면 반열린 줄이에요.",
        "그림에서 d줄은 열린 줄이고, b줄과 e줄은 백에게 반열린 줄이에요. c줄에는 백 c4 폰이 있어 c1에 둔 룩은 c4 폰에 막혀요.",
      ],
      fen: "r4rk1/pp3ppp/4p3/8/2P5/8/P4PPP/R4RK1 w - - 0 1",
      marks: ["b1", "d1", "e1"],
    },
    {
      title: "7번째 가로줄",
      body: [
        "열린 줄을 따라 들어간 룩은 상대 폰이 처음 서는 가로줄을 노릴 수 있어요. 백에게는 7번째, 흑에게는 2번째 가로줄이에요.",
        "그 줄의 폰은 뒤 대각선에 다른 폰이 설 수 없어서 폰으로는 지킬 수 없고, 다른 기물로만 지킬 수 있어요. 그래서 7번째 가로줄의 룩은 그 폰들을 옆으로 노려 아주 셀 때가 많아요. 그림의 c7 룩은 b7 폰과 f7 폰을 함께 노려요.",
      ],
      fen: "6k1/ppR2ppp/4p3/8/8/8/PP3PPP/6K1 w - - 0 1",
      marks: ["c7"],
    },
  ],
  quizzes: [
    {
      id: "read-files-1",
      fen: "r4rk1/pp3ppp/2n1p3/8/3P4/8/PP3PPP/R4RK1 w - - 0 1",
      question:
        "a1 룩을 열린 줄로 옮기려면 고리를 두른 칸 가운데 어디에 둘까요?",
      ask: { kind: "open-file" },
      choices: ["c1", "d1", "e1"],
      marked: true,
      piece: "a1",
      answer: ["c1"],
    },
    {
      id: "read-files-2",
      fen: "r4rk1/pp3ppp/2p5/4p3/4P3/2P5/PP3PPP/R4RK1 w - - 0 1",
      question:
        "a1 룩을 열린 줄로 옮기려면 고리를 두른 칸 가운데 어디에 둘까요?",
      ask: { kind: "open-file" },
      choices: ["c1", "d1", "e1"],
      marked: true,
      piece: "a1",
      answer: ["d1"],
    },
    {
      id: "read-files-3",
      fen: "r4rk1/ppp2ppp/8/3p4/3P4/8/PPP2PPP/R4RK1 w - - 0 1",
      question:
        "f1 룩을 열린 줄로 옮기려면 고리를 두른 칸 가운데 어디에 둘까요?",
      ask: { kind: "open-file" },
      choices: ["c1", "d1", "e1"],
      marked: true,
      piece: "f1",
      answer: ["e1"],
    },
    {
      id: "read-files-4",
      fen: "r4rk1/1p3ppp/p1p5/8/4P3/1P6/P4PPP/R4RK1 w - - 0 1",
      question:
        "f1 룩을 열린 줄로 옮기려면 고리를 두른 칸 가운데 어디에 둘까요?",
      ask: { kind: "open-file" },
      choices: ["c1", "d1", "e1"],
      marked: true,
      piece: "f1",
      answer: ["d1"],
    },
    {
      id: "read-files-5",
      fen: "r4rk1/pp3ppp/4p3/3p4/8/2P1P3/PP3PPP/R4RK1 w - - 0 1",
      question:
        "a1 룩을 백에게 반열린 줄로 옮기려면 고리를 두른 칸 가운데 어디에 둘까요?",
      ask: { kind: "half-open-file", side: "w" },
      choices: ["c1", "d1", "e1"],
      marked: true,
      piece: "a1",
      answer: ["d1"],
    },
    {
      id: "read-files-6",
      fen: "r4rk1/pp3ppp/2p5/3p4/1P1P4/4P3/P4PPP/R4RK1 w - - 0 1",
      question:
        "a1 룩을 백에게 반열린 줄로 옮기려면 고리를 두른 칸 가운데 어디에 둘까요?",
      ask: { kind: "half-open-file", side: "w" },
      choices: ["c1", "d1", "e1"],
      marked: true,
      piece: "a1",
      answer: ["c1"],
    },
    {
      id: "read-files-7",
      fen: "r1b2rk1/pp3ppp/4pn2/8/3P4/5N2/PP3PPP/R4RK1 w - - 0 1",
      question:
        "f1 룩을 백에게 반열린 줄로 옮기려면 고리를 두른 칸 가운데 어디에 둘까요?",
      ask: { kind: "half-open-file", side: "w" },
      choices: ["c1", "d1", "e1"],
      marked: true,
      piece: "f1",
      answer: ["e1"],
    },
    {
      id: "read-files-8",
      fen: "r4rk1/pp3ppp/3pp3/8/2P1P3/8/PP3PPP/R4RK1 b - - 0 1",
      question:
        "흑 차례예요. a8 룩을 흑에게 반열린 줄로 옮기려면 고리를 두른 칸 가운데 어디에 둘까요?",
      ask: { kind: "half-open-file", side: "b" },
      choices: ["c8", "d8", "e8"],
      marked: true,
      piece: "a8",
      answer: ["c8"],
    },
  ],
};

/* ---------- 전초기지와 나이트 ---------- */

const OUTPOST_SET: ReadingSet = {
  id: "read-outposts",
  title: "전초기지와 나이트",
  summary:
    "상대 폰에게 쫓겨나지 않는 칸을 찾아, 나이트를 오래 세워 둘 자리를 익혀요.",
  pages: [
    {
      title: "나이트는 가운데로",
      body: [
        "나이트는 판 가운데에서는 갈 수 있는 칸이 여덟이지만, 가장자리에서는 넷 이하, 구석에서는 둘뿐이에요. 그림의 e5 나이트는 여덟 칸, a1 나이트는 두 칸을 노려요.",
        "그래서 나이트는 가장자리보다 가운데에 둘 때 힘이 세요. 나이트는 한 번에 멀리 못 가니, 상대 쪽 가까이에 있어야 상대 기물과 킹 둘레를 바로 노릴 수 있어요. 다만 상대 폰에게 쫓겨나는 칸이면 오래 서 있을 수 없어요.",
      ],
      fen: "4k3/8/8/4N3/8/8/8/N3K3 w - - 0 1",
      marks: ["e5", "a1"],
    },
    {
      title: "전초기지",
      body: [
        "내 쪽에서 센 4~6번째 가로줄에 있고, 내 폰이 지키고, 상대 폰이 앞으로도 노릴 수 없는 칸을 **전초기지**라고 해요. 상대 쪽에서 세면 3~5번째 가로줄이니, 상대에게는 폰으로 지킬 수 없는 칸, 곧 구멍이에요.",
        "그림의 d5는 백 e4 폰이 지켜요. 흑은 c줄에 폰이 없고, e줄 폰은 이미 e5까지 내려와 d5를 노릴 수 없어요. 이 칸에 선 나이트는 폰으로 쫓아낼 수 없어요.",
      ],
      fen: "r2q1rk1/1p2bppp/p2p4/3Np3/4P3/8/PPP2PPP/R2QKB1R w - - 0 1",
      marks: ["d5"],
    },
    {
      title: "상대 폰이 노릴 수 있으면",
      body: [
        "앞 그림에 흑 c7 폰 하나를 더한 판이에요. 흑이 c7 폰을 c6으로 밀면 d5를 노려요. 그러면 d5의 나이트는 쫓겨나니, 이 판의 d5는 전초기지가 아니에요.",
        "c7 폰은 아직 d5보다 흑 쪽 뒤에 있어서 내려오며 d5를 노릴 수 있어요. 앞 그림의 e5 폰처럼 이미 같은 가로줄까지 내려온 폰은 뒤로 갈 수 없으니 d5를 노릴 수 없어요.",
      ],
      fen: "r2q1rk1/1pp1bppp/p2p4/3Np3/4P3/8/PPP2PPP/R2QKB1R w - - 0 1",
      marks: ["d5", "c7"],
    },
    {
      title: "전초기지 찾는 차례",
      body: [
        "칸 하나를 두고 차례로 물어요. ① 내 쪽에서 센 4~6번째 가로줄인가요? ② 내 폰이 지금 그 칸을 지키나요? ③ 그 칸 옆 세로줄에 상대 폰이 없거나, 있다면 모두 그 칸과 같은 가로줄까지 내려왔거나 더 내려왔나요?",
        "셋 다 맞으면 전초기지예요. 그림의 e5는 d4·f4 폰이 지키고, 흑 d5·f5 폰은 이미 같은 가로줄이라 e5를 노릴 수 없어요.",
      ],
      fen: "r2q1rk1/pp4pp/2p1pn2/3pNp2/3P1P2/2P1P3/PP4PP/R2Q1RK1 w - - 0 1",
      marks: ["e5"],
    },
  ],
  quizzes: [
    {
      id: "read-outposts-1",
      fen: "r2q1rk1/pp2bppp/3p1n2/4p3/2P1P3/2N5/PP3PPP/R1BQKB1R w - - 0 1",
      question:
        "c3 나이트를 전초기지로 옮기려면 고리를 두른 칸 가운데 어디로 갈까요?",
      ask: { kind: "outpost", side: "w" },
      choices: ["a4", "b5", "d5"],
      marked: true,
      piece: "c3",
      answer: ["d5"],
    },
    {
      id: "read-outposts-2",
      fen: "r2q1rk1/p4ppp/1p1np3/3p4/3P4/4P3/P4PPP/R2Q1RK1 b - - 0 1",
      question:
        "흑 차례예요. d6 나이트를 전초기지로 옮기려면 고리를 두른 칸 가운데 어디로 갈까요?",
      ask: { kind: "outpost", side: "b" },
      choices: ["b5", "c4", "f5"],
      marked: true,
      piece: "d6",
      answer: ["c4"],
    },
    {
      id: "read-outposts-3",
      fen: "r2q1rk1/pp4pp/2p1pn2/3p1p2/3P1P2/2P1PN2/PP4PP/R2Q1RK1 w - - 0 1",
      question:
        "f3 나이트를 전초기지로 옮기려면 고리를 두른 칸 가운데 어디로 갈까요?",
      ask: { kind: "outpost", side: "w" },
      choices: ["e5", "g5", "h4"],
      marked: true,
      piece: "f3",
      answer: ["e5"],
    },
    {
      id: "read-outposts-4",
      fen: "r2q1rk1/5ppp/p3p3/1p1p4/1P1P4/3NP3/P4PPP/R2Q1RK1 w - - 0 1",
      question:
        "d3 나이트를 전초기지로 옮기려면 고리를 두른 칸 가운데 어디로 갈까요?",
      ask: { kind: "outpost", side: "w" },
      choices: ["c5", "e5", "f4"],
      marked: true,
      piece: "d3",
      answer: ["c5"],
    },
    {
      id: "read-outposts-5",
      fen: "r2q1rk1/pp4pp/2p1pn2/3p1p2/3P1P2/2P1PN2/PP4PP/R2Q1RK1 b - - 0 1",
      question:
        "흑 차례예요. f6 나이트를 전초기지로 옮기려면 고리를 두른 칸 가운데 어디로 갈까요?",
      ask: { kind: "outpost", side: "b" },
      choices: ["e4", "g4", "h5"],
      marked: true,
      piece: "f6",
      answer: ["e4"],
    },
    {
      id: "read-outposts-6",
      fen: "r2q1rk1/p4ppp/4p3/3p4/3P4/PN2P3/5PPP/R2Q1RK1 w - - 0 1",
      question:
        "b3 나이트를 전초기지로 옮기려면 고리를 두른 칸 가운데 어디로 갈까요?",
      ask: { kind: "outpost", side: "w" },
      choices: ["a5", "c5", "d2"],
      marked: true,
      piece: "b3",
      answer: ["c5"],
    },
    {
      id: "read-outposts-7",
      fen: "r1bq1rk1/pp3ppp/4p3/2ppP3/3P4/2P5/PP3PPP/R1BQ1RK1 w - - 0 1",
      question: "고리를 두른 칸 가운데 백의 전초기지를 누르세요.",
      ask: { kind: "outpost", side: "w" },
      choices: ["c4", "d6", "f6"],
      marked: true,
      answer: ["d6"],
    },
    {
      id: "read-outposts-8",
      fen: "r2q1rk1/pp3ppp/2n1pn2/8/3P4/2N2N2/PP3PPP/R2Q1RK1 w - - 0 1",
      question: "고리를 두른 칸 가운데 흑의 전초기지를 누르세요.",
      ask: { kind: "outpost", side: "b" },
      choices: ["c4", "d5", "e4"],
      marked: true,
      answer: ["d5"],
    },
  ],
};

/* ---------- 좋은 비숍과 나쁜 비숍 ---------- */

const BISHOP_SET: ReadingSet = {
  id: "read-bishops",
  title: "좋은 비숍과 나쁜 비숍",
  summary: "내 폰이 선 칸의 색을 보고, 비숍이 잘 움직일지 미리 알아봐요.",
  pages: [
    {
      title: "비숍은 한 색 칸만",
      body: [
        "비숍은 대각선으로만 움직여서 처음 선 칸과 같은 색 칸만 다녀요. 그림의 c1 비숍은 어두운 칸만, f1 비숍은 밝은 칸만 다녀요.",
        "그래서 비숍이 다니는 색 칸에 내 폰이 많이 서 있으면 비숍 길이 내 폰에 막혀요.",
      ],
      fen: "4k3/8/8/8/8/8/8/2B1KB2 w - - 0 1",
      marks: ["c1", "f1"],
    },
    {
      title: "나쁜 비숍",
      body: [
        "내 폰에 길이 막힌 비숍을 **나쁜 비숍**이라고 해요. 몇 개부터 나쁜지는 정해진 기준이 없어서, 여기서는 가운데 네 세로줄(c·d·e·f줄)의 내 폰이 비숍과 같은 색 칸에 둘 이상이면 나쁜 비숍으로 쳐요.",
        "그림에서 백 c3·d4·e5 폰은 모두 어두운 칸이에요. 어두운 칸을 다니는 c1 비숍은 나쁜 비숍이에요.",
      ],
      fen: "4k3/8/8/4P3/3P4/2P5/8/2B1KB2 w - - 0 1",
      marks: ["c1", "c3", "d4", "e5"],
    },
    {
      title: "좋은 비숍",
      body: [
        "반대로 가운데 네 세로줄의 내 폰이 비숍과 다른 색 칸에 둘 이상이고 같은 색 칸에는 하나 이하면 **좋은 비숍**이라고 해요. 가운데 폰이 하나뿐인 판처럼 두 조건 어디에도 맞지 않으면 좋은 비숍도 나쁜 비숍도 아니에요.",
        "같은 그림의 f1 비숍은 밝은 칸을 다니는데, 가운데 백 폰은 모두 어두운 칸이라 길이 트여 있어요. 좋은 비숍은 상대 폰이 비숍과 같은 색 칸에 서 있으면 그 폰을 노리기도 쉬워요.",
      ],
      fen: "4k3/8/8/4P3/3P4/2P5/8/2B1KB2 w - - 0 1",
      marks: ["f1"],
    },
    {
      title: "비숍 쌍과 열린 판",
      body: [
        "비숍 둘을 모두 가진 것을 **비숍 쌍**이라고 해요. 밝은 칸과 어두운 칸을 하나씩 맡아 서로 빈 곳을 채워요.",
        "가운데 폰이 적어 길이 트인 판을 **열린 판**, 가운데 폰이 서로 맞붙어 막힌 판을 **닫힌 판**이라고 해요. 비숍은 대각선이 트여야 힘을 쓰니, 비숍 쌍은 열린 판에서 특히 세요.",
        "영어 위키백과는 기물이 적게 남은 열린 판에서 비숍 쌍이 「비숍 하나와 나이트 하나」나 「나이트 둘」보다 확실히 낫다고 해요.",
      ],
      fen: "4k3/pp3ppp/8/8/8/8/PP3PPP/2B1KB2 w - - 0 1",
      marks: ["c1", "f1"],
    },
    {
      title: "나쁜 비숍 다루기",
      body: [
        "나쁜 비숍은 두 가지로 다뤄요. 폰 사슬 밖으로 비숍을 먼저 꺼내 두거나, 가운데 폰을 비숍과 다른 색 칸으로 옮겨요.",
        "그림은 슬라브 디펜스예요. 흑 c6·d5·e6 폰이 모두 밝은 칸이에요. 흑은 e6에 폰을 두기 전에 밝은 칸 비숍을 f5로 먼저 꺼내 두었어요. 폰 수로 세면 이 비숍은 여전히 나쁜 비숍이지만, 폰 사슬 밖에 있어서 내 폰에 갇히지 않고 움직여요.",
      ],
      fen: "rn1qkb1r/pp3ppp/2p1pn2/3p1b2/2PP4/2N1PN2/PP3PPP/R1BQKB1R w KQkq - 0 1",
      marks: ["f5", "c6", "d5", "e6"],
    },
  ],
  quizzes: [
    {
      id: "read-bishops-1",
      fen: "r1bqkbnr/pp3ppp/2n1p3/2ppP3/3P4/2P5/PP3PPP/RNBQKBNR w KQkq - 0 1",
      question: "백 비숍 둘 가운데 나쁜 비숍을 누르세요.",
      ask: { kind: "bad-bishop" },
      choices: ["c1", "f1"],
      answer: ["c1"],
    },
    {
      id: "read-bishops-2",
      fen: "r1bqkbnr/pp3ppp/2n1p3/2ppP3/3P4/2P5/PP3PPP/RNBQKBNR w KQkq - 0 1",
      question: "이번에는 흑 비숍 둘 가운데 나쁜 비숍을 누르세요.",
      ask: { kind: "bad-bishop" },
      choices: ["c8", "f8"],
      answer: ["c8"],
    },
    {
      id: "read-bishops-3",
      fen: "r1bq1rk1/ppp1npbp/3p1np1/3Pp3/2P1P3/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 1",
      question: "백 비숍 둘 가운데 좋은 비숍을 누르세요.",
      ask: { kind: "good-bishop" },
      choices: ["c1", "e2"],
      answer: ["c1"],
    },
    {
      id: "read-bishops-4",
      fen: "r1bq1rk1/ppp1npbp/3p1np1/3Pp3/2P1P3/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 1",
      question: "흑 비숍 둘 가운데 나쁜 비숍을 누르세요.",
      ask: { kind: "bad-bishop" },
      choices: ["c8", "g7"],
      answer: ["g7"],
    },
    {
      id: "read-bishops-5",
      fen: "rn1qkb1r/pp3ppp/2p1pn2/3p1b2/2PP4/1QN1PN2/PP3PPP/R1B1KB1R b KQkq - 1 6",
      question: "흑 비숍 둘 가운데 나쁜 비숍을 누르세요.",
      ask: { kind: "bad-bishop" },
      choices: ["f5", "f8"],
      answer: ["f5"],
    },
    {
      id: "read-bishops-6",
      fen: "rn1qkb1r/pp3ppp/2p1pn2/3p1b2/2PP4/1QN1PN2/PP3PPP/R1B1KB1R b KQkq - 1 6",
      question: "이번에는 백 비숍 둘 가운데 나쁜 비숍을 누르세요.",
      ask: { kind: "bad-bishop" },
      choices: ["c1", "f1"],
      answer: ["c1"],
    },
    {
      id: "read-bishops-7",
      fen: "rn1qkb1r/pp3ppp/2p1pn2/3p1b2/2PP4/1QN1PN2/PP3PPP/R1B1KB1R b KQkq - 1 6",
      question: "흑 비숍 둘 가운데 좋은 비숍을 누르세요.",
      ask: { kind: "good-bishop" },
      choices: ["f5", "f8"],
      answer: ["f8"],
    },
    {
      id: "read-bishops-8",
      fen: "4k3/5pbp/3p2p1/3P4/2P5/8/4BPPP/6K1 w - - 0 1",
      question: "판의 비숍 둘 가운데 나쁜 비숍을 누르세요.",
      ask: { kind: "bad-bishop" },
      choices: ["e2", "g7"],
      answer: ["e2"],
    },
  ],
};

/**
 * 설명 + 보기 퀴즈 묶음: 중반 단원의 판 읽기 넷(배우는 차례)과 종반 단원의 「퀸 대 폰: 이기나 비기나」(`kqkp-quiz.ts`)·
 * 「룩 대 폰: 자르기와 경주 세기」(`krkp-quiz.ts`). 어느 단원에 서는지는 `study-order.ts`가 정한다
 */
export const READING_SETS: readonly ReadingSet[] = [
  PAWN_SET,
  FILE_SET,
  OUTPOST_SET,
  BISHOP_SET,
  QP_JUDGE_SET,
  RP_JUDGE_SET,
  DRAW_DEFENSE_SET,
];

/** 퀴즈 id로 묶음과 차례를 찾는다 */
export function findReading(
  id: string,
): { set: ReadingSet; index: number; quiz: ReadingQuiz } | null {
  for (const set of READING_SETS) {
    const index = set.quizzes.findIndex((q) => q.id === id);
    const quiz = set.quizzes[index];
    if (quiz) return { set, index, quiz };
  }
  return null;
}

/** 판 그림·퀴즈 판의 칸 번호 묶음 */
export const squaresOf = (names: readonly string[]) => names.map(squareAt);

/** 맞힌 답 한 줄(「정답은 d5예요.」) */
export const answerLine = (answers: readonly string[]) =>
  `정답은 ${copula(answers.join("·"))}.`;
