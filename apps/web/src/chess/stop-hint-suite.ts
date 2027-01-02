/**
 * 시험 도우미(시험·bench에서만 불러 쓴다): 「퀸 대 폰」·「룩 대 폰」 연습의 수순 판과, 거기서 한 번 다른 수를 둔 뒤 다시 내
 * 차례가 된 판마다 이어지는 수(기물을 잃지도 비기지도 않는 수)를 모은다. 판정은 연습 표를 통째로 만들어 무거워서
 * bench(`stop-hint.strength.ts`)가 기록(`stop-hint-moves.json`)으로 남기고, 단위 시험 `stop-hint.test.ts`는 기록을 읽는다
 */
import {
  qpFind,
  qpMoves,
  qpPlay,
  qpStart,
  rpFind,
  rpMoves,
  rpPlay,
  rpStart,
  type StopState,
  tbInCheck,
} from "@game/chess-ai";
import { sourceHash } from "../lib/source-hash-suite";
import {
  blackReply,
  type DrillBoard,
  drillBoard,
  drillGuide,
  drillMoves,
  drillPlayed,
  ENDGAME_SETS,
  judgeDrill,
} from "./endgame";
import { kqkpSourceHash } from "./kqkp-hash-suite";
import { krkpSourceHash } from "./krkp-hash-suite";

export type StopPiece = "QP" | "RP";

/** 판(「내 킹·내 기물·흑 킹·흑 폰」 칸 이름을 이은 글, 모두 백 차례)마다 이어지는 수(「떠난 칸·간 칸」을 이은 글) */
export type HintMoves = Record<string, string>;

/** 연습마다 수순의 판과 한 번 벗어난 판 */
export interface HintBoards {
  line: HintMoves;
  later: HintMoves;
}

const SELF: Record<string, string> = import.meta.glob(
  ["./stop-hint-suite.ts", "./endgame.ts"],
  { query: "?raw", import: "default", eager: true },
);

/** 기록이 기댄 소스의 지문: 두 표·연습 수순, 연습의 판정·흑의 응수·방법(`endgame.ts`)과 이 파일 */
export const stopHintSourceHash = () =>
  [kqkpSourceHash(), krkpSourceHash(), sourceHash(SELF)].join("-");

const name = (i: number) => `${"abcdefgh"[i & 7]}${8 - (i >> 3)}`;

export const STOP_RULES = {
  QP: { moves: qpMoves, play: qpPlay, find: qpFind, start: qpStart },
  RP: { moves: rpMoves, play: rpPlay, find: rpFind, start: rpStart },
};

/** 두 글자씩 끊는다 */
export const pairs = (text: string) => text.match(/../g) ?? [];

/** 기록의 판 이름에서 판을 만든다 */
export function hintState(piece: StopPiece, key: string): StopState {
  const [wk, a, bk, p] = pairs(key) as [string, string, string, string];
  return STOP_RULES[piece].start(wk, a, bk, p);
}

/** 이어지지 않는 수의 까닭을 판에서 바로 센다: 기물을 잃음, 스테일메이트, 그 밖은 비김 */
export function whyNot(
  piece: StopPiece,
  st: StopState,
  move: ReturnType<typeof qpMoves>[number],
): "lost" | "stalemate" | "draw" {
  const after = STOP_RULES[piece].play(st, move);
  const replies = STOP_RULES[piece].moves(after);
  if (replies.length === 0 && !tbInCheck(after.m, after.s)) return "stalemate";
  // 폰을 잡은 기물이 되잡히면 킹 둘만 남아 판정도 비김으로 친다
  return after.m.black && replies.some((r) => r.capture && r.to === after.s.a)
    ? "lost"
    : "draw";
}

/** 표로 판정해 기록을 만든다(무겁다) */
export function buildStopHints(piece: StopPiece): HintBoards[] {
  const set = ENDGAME_SETS.find((s) => s.piece === piece);
  if (!set) throw new Error(`${piece} 연습이 없다`);
  const stateOf = (b: DrillBoard) => {
    const st = piece === "QP" ? b.qp : b.rp;
    return st?.m.black === "P" ? st : null;
  };
  return set.drills.map((drill) => {
    const line: HintMoves = {};
    const later: HintMoves = {};
    const add = (to: HintMoves, board: DrillBoard) => {
      const st = stateOf(board);
      if (!st) return;
      const { wk, a, bk, b } = st.s;
      const good = drillMoves(piece, board).filter((move) => {
        const judged = judgeDrill(piece, board, move, 0);
        if (judged.verdict !== "wrong") return true;
        const found = STOP_RULES[piece].find(st, move.from, move.to);
        if (!found) throw new Error("둘 수 없는 수다");
        const why = whyNot(piece, st, found);
        if (judged.miss !== why)
          throw new Error(`까닭이 다르다: ${judged.miss} ${why}`);
        return false;
      });
      to[[wk, a, bk, b].map(name).join("")] = good
        .map((m) => name(m.from) + name(m.to))
        .join("");
    };
    const boards: DrillBoard[] = [];
    let board = drillBoard(piece, drill.fen);
    for (let step = 0; ; step++) {
      boards.push(board);
      add(line, board);
      const move = drillGuide(piece, board);
      if (!move) throw new Error(`${drill.id} ${step + 1}수: 방법이 없다`);
      if (judgeDrill(piece, board, move, step, drill.limit).verdict !== "next")
        break;
      const reply = blackReply(piece, drillPlayed(piece, board, move));
      if (!reply) break;
      board = reply.board;
    }
    for (const from of boards)
      for (const move of drillMoves(piece, from)) {
        if (judgeDrill(piece, from, move, 0).verdict !== "next") continue;
        const reply = blackReply(piece, drillPlayed(piece, from, move));
        if (reply) add(later, reply.board);
      }
    for (const key of Object.keys(line)) delete later[key];
    return { line, later };
  });
}
