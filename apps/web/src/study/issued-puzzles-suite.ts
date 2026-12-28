// 시험 도우미(시험·bench에서만 불러 쓴다): 수 배우기 화면(오목·장기·바둑·체스)에서 푼 기록이 남는 것들의 번호와 내용을 짝지은
// 고정 목록. 푼 기록은 번호로 기기에 남으므로, 한번 내보낸 번호는 늘 같은 문제를 가리켜야 한다. 번호가 묶음 안 차례인 곳이 많아,
// 앞에 문제를 끼우거나 빼면 뒤 문제의 기록이 다른 문제에 붙는다. 목록에 넣지 않는 것은 `LISTED_ELSEWHERE`에 까닭과 함께 둔다.
//
// 지문에는 무슨 문제인지 정하는 값(판, 문제의 갈래나 묻는 것, 정답)만 넣는다. 이름·물음 글·해설·오답 보기는 다듬어도 같은 문제라 넣지 않는다.
import { BADUK_FUSEKI_SET } from "@/baduk/fuseki";
import { BADUK_JOSEKI_SET } from "@/baduk/joseki";
import { BADUK_PUZZLE_SETS } from "@/baduk/puzzles";
import { BADUK_STUDY_UNITS, unitItemIds } from "@/baduk/study-units";
import { ddCaseOf } from "@/chess/draw-defense-quiz";
import { ENDGAME_SETS } from "@/chess/endgame";
import { qpCaseOf, qpJudge } from "@/chess/kqkp-quiz";
import { rpLateBy } from "@/chess/krkp-cases";
import { rpCaseOf } from "@/chess/krkp-quiz";
import { CHESS_OPENINGS } from "@/chess/openings";
import { CHESS_PUZZLE_SETS } from "@/chess/puzzles";
import {
  READING_SETS,
  type ReadingQuiz,
  readingAnswers,
} from "@/chess/reading";
import { CHESS_STUDY_SETS } from "@/chess/study-sets";
import { JANGGI_PUZZLE_SETS } from "@/janggi/puzzles";
import { JANGGI_STUDY_SETS } from "@/janggi/study-order";
import { sourceHash } from "@/lib/source-hash-suite";
import { OMOK_PUZZLE_SETS } from "@/omok/puzzles";
import {
  REVIVE_LINE,
  REVIVE_LINE_SCENE,
  REVIVE_PUZZLES,
  type RevivePuzzle,
} from "@/omok/revive-puzzles";
import { OMOK_STUDY_SETS } from "@/omok/study-sets";

import type { StudyLine } from "./line";

/** 문제 하나: 게임, 번호, 무슨 문제인지 정하는 값을 적은 글(돌·기물 차례는 상관없게 늘어놓는다) */
export interface IssuedPuzzle {
  game: string;
  id: string;
  board: string;
}

const stones = (xs: readonly string[]) => [...xs].sort().join(",");

/** 따라 두는 수순: 시작 판, 배우는 편, 본줄기의 수. 갈래를 더하는 것은 같은 수순이라 넣지 않는다 */
const lineBoard = (line: StudyLine, start = line.start ?? "") =>
  [start, line.learner, ...line.moves.map((m) => m.move)].join(" ");

/** 판 읽기 퀴즈의 정답. 화면 글(「4개」, 「비겨요」)로 답하는 퀴즈는 글 대신 판정한 값을 쓴다 */
function readingAnswer(quiz: ReadingQuiz): string {
  const qp = qpCaseOf(quiz.id);
  if (qp) return qpJudge(qp);
  const rp = rpCaseOf(quiz.id);
  if (rp?.concept === "race") return `${rpLateBy(rp)}`;
  const answers = readingAnswers(quiz);
  return quiz.ask.kind === "islands"
    ? `${Number.parseInt(answers[0] ?? "", 10)}`
    : stones(answers);
}

const readingBoard = (quiz: ReadingQuiz) =>
  [
    quiz.fen,
    quiz.ask.kind,
    "side" in quiz.ask ? quiz.ask.side : "",
    (qpCaseOf(quiz.id) ?? rpCaseOf(quiz.id) ?? ddCaseOf(quiz.id))?.concept ??
      "",
    readingAnswer(quiz),
  ].join(" ");

const reviveBoard = (p: RevivePuzzle) =>
  [
    stones(p.black),
    stones(p.white),
    p.ask,
    p.target,
    p.ask === "block" ? p.made : "",
    p.answer,
  ].join(" ");

/** 지금 푼 기록이 남는 문제·연습·수순(`LISTED_ELSEWHERE` 빼고) */
export function puzzlesNow(): IssuedPuzzle[] {
  const omok = [
    ...OMOK_PUZZLE_SETS.flatMap((s) => s.puzzles).map((p) => ({
      id: p.id,
      board: [
        p.kind,
        stones(p.black),
        stones(p.white),
        "answers" in p ? stones(p.answers) : p.solution,
      ].join(" "),
    })),
    ...REVIVE_PUZZLES.map((p) => ({ id: p.id, board: reviveBoard(p) })),
    {
      id: REVIVE_LINE.id,
      board: lineBoard(
        REVIVE_LINE,
        `${stones(REVIVE_LINE_SCENE.black)} ${stones(REVIVE_LINE_SCENE.white)}`,
      ),
    },
  ];
  const janggi = JANGGI_PUZZLE_SETS.flatMap((s) => s.puzzles).map((p) => ({
    id: p.id,
    board: [
      p.kind,
      stones(Object.entries(p.pieces).map(([at, piece]) => `${at}${piece}`)),
      p.solution,
    ].join(" "),
  }));
  const baduk = [
    ...BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).map((p) => ({
      id: p.id,
      board: [
        p.kind,
        stones(p.black),
        stones(p.white),
        // 패로 버티기는 이 수들을 차례로 둔 판에서 시작한다
        "setup" in p ? p.setup.join(",") : "",
        p.solution,
      ].join(" "),
    })),
    ...[BADUK_JOSEKI_SET, BADUK_FUSEKI_SET]
      .flatMap((s): readonly StudyLine[] => s.lines)
      .map((l) => ({ id: l.id, board: lineBoard(l) })),
  ];
  const chess = [
    ...CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles)
      .filter((p) => p.kind !== "tactic")
      .map((p) => ({ id: p.id, board: `${p.kind} ${p.fen} ${p.solution}` })),
    ...READING_SETS.flatMap((s) => s.quizzes).map((q) => ({
      id: q.id,
      board: readingBoard(q),
    })),
    // 같은 룩과 폰 판이라도 이기는 연습(LU)과 지키는 연습(PH)은 다른 문제다
    ...ENDGAME_SETS.flatMap((s) => s.drills).map((d) => ({
      id: d.id,
      board: `${d.fen} ${d.piece}`,
    })),
    ...CHESS_OPENINGS.map((l) => ({ id: l.id, board: lineBoard(l) })),
  ];
  return Object.entries({ omok, janggi, baduk, chess }).flatMap(
    ([game, list]) => list.map((p) => ({ game, ...p })),
  );
}

/** 배우기 화면이 목록에 보이는 번호 모두. 화면이 그리는 것과 같은 자료다 */
export const ON_SCREEN: Readonly<Record<string, readonly string[]>> = {
  omok: OMOK_STUDY_SETS.flatMap((s) => s.puzzleIds),
  janggi: JANGGI_STUDY_SETS.flatMap((s) => s.puzzleIds),
  baduk: BADUK_STUDY_UNITS.flatMap(unitItemIds),
  chess: CHESS_STUDY_SETS.flatMap((s) => s.puzzleIds),
};

/** 기록은 남지만 이 목록에 넣지 않는 것과 그 까닭 */
export const LISTED_ELSEWHERE: readonly {
  why: string;
  names: readonly string[];
}[] = [
  {
    why: "체스 전술 문제는 판까지 글로 적은 목록이 따로 있다(chess/tactic-ids.test.ts)",
    names: CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles)
      .filter((p) => p.kind === "tactic")
      .map((p) => `chess ${p.id}`),
  },
  {
    why: "바둑의 읽는 단원은 번호가 단원 이름이고, 기록은 문제가 아니라 단원을 끝냈는지다",
    names: BADUK_STUDY_UNITS.flatMap((u) => u.items)
      .filter((id) => id.startsWith("lesson-"))
      .map((id) => `baduk ${id}`),
  },
];

/** 목록의 한 줄: 「게임 번호 지문」 */
export const issuedRow = ({ game, id, board }: IssuedPuzzle) =>
  `${game} ${id} ${sourceHash({ board: JSON.stringify(board) })}`;

/** 「게임 번호」까지 */
export const nameOf = (row: string) => row.split(" ").slice(0, 2).join(" ");

const [text = ""] = Object.values(
  import.meta.glob<string>("./issued-puzzles.txt", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
);

/** 지금까지 내보낸 것의 줄 모두 */
export const ISSUED_ROWS: readonly string[] = text.split("\n").filter(Boolean);
