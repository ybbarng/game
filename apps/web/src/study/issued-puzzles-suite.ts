// 시험 도우미(시험·bench에서만 불러 쓴다): 수 배우기 문제(오목·장기·바둑·체스)의 번호와 판을 짝지은 고정 목록. 푼 기록이 번호로
// 기기에 남으므로, 한번 내보낸 번호는 늘 같은 문제를 가리켜야 한다. 번호는 묶음 안 차례라, 앞에 문제를 끼우거나 빼면 뒤 문제의
// 기록이 다른 문제에 붙는다. 체스 전술 문제는 판까지 글로 적은 목록이 따로 있다(chess/tactic-ids.test.ts).
import { BADUK_PUZZLE_SETS } from "@/baduk/puzzles";
import { DD_CASES } from "@/chess/draw-defense-cases";
import { QP_CASES } from "@/chess/kqkp-cases";
import { RP_CASES } from "@/chess/krkp-cases";
import { CHESS_PUZZLE_SETS } from "@/chess/puzzles";
import { JANGGI_PUZZLE_SETS } from "@/janggi/puzzles";
import { sourceHash } from "@/lib/source-hash-suite";
import { OMOK_PUZZLE_SETS } from "@/omok/puzzles";

/** 문제 하나: 게임, 번호, 판과 정답을 적은 글(돌·기물 차례는 상관없게 늘어놓는다) */
export interface IssuedPuzzle {
  game: string;
  id: string;
  board: string;
}

const stones = (xs: readonly string[]) => [...xs].sort().join(",");

/** 지금 내보내는 문제 모두 */
export function puzzlesNow(): IssuedPuzzle[] {
  const omok = OMOK_PUZZLE_SETS.flatMap((s) => s.puzzles).map((p) => ({
    game: "omok",
    id: p.id,
    board: [
      stones(p.black),
      stones(p.white),
      "answers" in p ? stones(p.answers) : p.solution,
    ].join(" "),
  }));
  const janggi = JANGGI_PUZZLE_SETS.flatMap((s) => s.puzzles).map((p) => ({
    game: "janggi",
    id: p.id,
    board: [
      stones(Object.entries(p.pieces).map(([at, piece]) => `${at}${piece}`)),
      p.solution,
    ].join(" "),
  }));
  const baduk = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).map((p) => ({
    game: "baduk",
    id: p.id,
    board: [
      stones(p.black),
      stones(p.white),
      // 패로 버티기는 이 수들을 차례로 둔 판에서 시작한다
      "setup" in p ? p.setup.join(",") : "",
      p.solution,
    ].join(" "),
  }));
  const chess = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles)
    .filter((p) => p.kind !== "tactic")
    .map((p) => ({ id: p.id, board: `${p.fen} ${p.solution}` }));
  const endings = [
    ...DD_CASES.map((c) => ({ id: c.id, board: `${c.fen} ${c.piece}` })),
    ...QP_CASES.map((c) => ({
      id: c.id,
      board: [c.wk, c.q, c.bk, c.p].join(" "),
    })),
    ...RP_CASES.map((c) => ({
      id: c.id,
      board: [c.wk, c.r, c.bk, c.p].join(" "),
    })),
  ];
  return [
    ...omok,
    ...janggi,
    ...baduk,
    ...[...chess, ...endings].map((p) => ({ game: "chess", ...p })),
  ];
}

/** 목록의 한 줄: 「게임 번호 판 지문」 */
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

/** 지금까지 내보낸 문제의 줄 모두 */
export const ISSUED_ROWS: readonly string[] = text.split("\n").filter(Boolean);
