// 흑 폰을 막는 연습(퀸 대 폰·룩 대 폰)의 판정: 공통 판정(`stopKit`의 `verdict`, 단원 이름 `qpVerdict`·`rpVerdict`)이 판마다
// 무엇을 내는지와, 연습 판정(`judgeDrill`)이 그 값을 성공·다음·실패 까닭으로 옮기는지.
// 표는 만들지 않고 가짜 표를 넣는다(연습 표·기물 셋 표의 값이 0이냐 아니냐만 판정을 가른다).
import {
  KQKP_SIZE,
  KRKP_FILE_SIZE,
  kqkpIndex,
  krkpFileIndex,
  qpFind,
  qpPlay,
  qpStart,
  qpVerdict,
  rpFind,
  rpPlay,
  rpStart,
  rpVerdict,
  type StopState,
  setKqkpTable,
  setKrkpFileTable,
  type TbMaterial,
  type TbMove,
} from "@game/chess-ai";
import { setTbTable, tbMoves } from "@game/chess-ai/tablebase";
import { beforeEach, describe, expect, it } from "vitest";

import { type DrillBoard, judgeDrill } from "./endgame";

const square = (name: string) =>
  (8 - Number(name[1])) * 8 + (name.charCodeAt(0) - 97);

/** 기물 셋 표(백 킹·기물 대 흑 킹)를 모든 판 `v`로 채워 넣는다 */
function fakeThree(white: "Q" | "R", v: number) {
  setTbTable({
    material: { white, black: null },
    winner: "w",
    value: new Uint8Array(2 * 64 * 64 * 64).fill(v),
  });
}

const rpTable = new Uint8Array(KRKP_FILE_SIZE);
const qpTable = new Uint8Array(KQKP_SIZE);

beforeEach(() => {
  rpTable.fill(0);
  qpTable.fill(0);
  // 룩 대 폰 연습 표는 d줄(3)만 쓴다. 다른 세로줄은 만들지 않게 같은 가짜 표를 넣는다
  for (let f = 0; f < 8; f++) setKrkpFileTable(f, rpTable);
  setKqkpTable(qpTable);
  fakeThree("R", 0);
  fakeThree("Q", 0);
});

const UNITS = [
  {
    name: "룩 대 폰",
    piece: "RP" as const,
    letter: "R" as const,
    start: rpStart,
    find: rpFind,
    play: rpPlay,
    verdict: rpVerdict,
    pawn: "d5",
    /** 두고 난 판(흑 차례)의 연습 표 값을 `v`로 */
    setAfter: (st: StopState, v: number) => {
      rpTable[krkpFileIndex(3, st.s)] = v;
    },
    board: (st: StopState): DrillBoard => ({
      wk: st.s.wk,
      bk: st.s.bk,
      p: st.s.a,
      rp: st,
    }),
  },
  {
    name: "퀸 대 폰",
    piece: "QP" as const,
    letter: "Q" as const,
    start: qpStart,
    find: qpFind,
    play: qpPlay,
    verdict: qpVerdict,
    pawn: "d2",
    setAfter: (st: StopState, v: number) => {
      qpTable[
        kqkpIndex({ stm: "b", wk: st.s.wk, bk: st.s.bk, q: st.s.a, p: st.s.b })
      ] = v;
    },
    board: (st: StopState): DrillBoard => ({
      wk: st.s.wk,
      bk: st.s.bk,
      p: st.s.a,
      qp: st,
    }),
  },
];

describe.each(UNITS)("$name 판정", (u) => {
  const move = (st: StopState, from: string, to: string) =>
    u.find(st, square(from), square(to)) as TbMove;
  const judge = (st: StopState, from: string, to: string, step = 0) =>
    judgeDrill(
      u.piece,
      u.board(st),
      { from: square(from), to: square(to) },
      step,
      10,
    );

  it("끝줄로 체크해 흑 킹이 갈 칸이 없으면 mate이고 연습은 성공이다", () => {
    const st = u.start("b6", "h1", "b8", u.pawn);
    expect(u.verdict(st, move(st, "h1", "h8"))).toBe("mate");
    expect(judge(st, "h1", "h8")).toEqual({ verdict: "solved" });
  });

  it("폰을 잡아 기물 셋 판이 되면 그 표로 이기면 won(성공), 이기지 못하면 draw(실패 「draw」)다", () => {
    const st = u.start("a8", "d8", "h1", u.pawn);
    fakeThree(u.letter, 7);
    expect(u.verdict(st, move(st, "d8", u.pawn))).toBe("won");
    expect(judge(st, "d8", u.pawn)).toEqual({ verdict: "solved" });
    fakeThree(u.letter, 0);
    expect(u.verdict(st, move(st, "d8", u.pawn))).toBe("draw");
    expect(judge(st, "d8", u.pawn)).toEqual({ verdict: "wrong", miss: "draw" });
  });

  it("흑 킹 바로 옆 지키지 않은 칸에 기물을 두면 표 값과 상관없이 lost다", () => {
    const st = u.start("a8", "g4", "h1", u.pawn);
    const mv = move(st, "g4", "g2");
    u.setAfter(u.play(st, mv), 9);
    expect(u.verdict(st, mv)).toBe("lost");
    expect(judge(st, "g4", "g2")).toEqual({ verdict: "wrong", miss: "lost" });
  });

  it("조용한 수는 두고 난 판의 표 값이 있으면 next, 0이면 draw다", () => {
    const st = u.start("a8", "b5", "h1", u.pawn);
    const mv = move(st, "b5", "b4");
    u.setAfter(u.play(st, mv), 9);
    expect(u.verdict(st, mv)).toBe("next");
    expect(judge(st, "b5", "b4")).toEqual({ verdict: "next" });
    u.setAfter(u.play(st, mv), 0);
    expect(u.verdict(st, mv)).toBe("draw");
    expect(judge(st, "b5", "b4")).toEqual({ verdict: "wrong", miss: "draw" });
  });

  it("next여도 정해진 수(10)를 다 쓴 수면 실패 「limit」이다", () => {
    const st = u.start("a8", "b5", "h1", u.pawn);
    u.setAfter(u.play(st, move(st, "b5", "b4")), 9);
    expect(judge(st, "b5", "b4", 8)).toEqual({ verdict: "next" });
    expect(judge(st, "b5", "b4", 9)).toEqual({
      verdict: "wrong",
      miss: "limit",
    });
  });

  it("흑 킹이 제 폰에 막혀 체크 없이 갈 칸이 없으면 stalemate다", () => {
    const st = u.start("e5", "h8", "a1", "a2");
    expect(u.verdict(st, move(st, "h8", "b8"))).toBe("stalemate");
    expect(judge(st, "h8", "b8")).toEqual({
      verdict: "wrong",
      miss: "stalemate",
    });
  });

  it("흑 킹이 갈 칸이 없어도 흑 폰이 움직일 수 있으면 비기지 않는다", () => {
    // 흑 킹 a8은 b7 룩(또는 c7 퀸)과 c6 킹에 갈 칸이 없다
    const st = u.start("c6", "h7", "a8", u.pawn);
    const to = u.letter === "R" ? "b7" : "c7";
    u.setAfter(u.play(st, move(st, "h7", to)), 9);
    expect(judge(st, "h7", to)).toEqual({ verdict: "next" });
    // 폰까지 막히면 비긴다: 같은 자리에서 흑 폰만 없앤 판은 흑이 둘 수가 없다
    const bare: StopState = {
      m: { white: u.letter, black: null },
      s: { ...st.s, b: -1 },
      since: 0,
    };
    expect(tbMoves(bare.m, u.play(bare, move(bare, "h7", to)).s)).toEqual([]);
  });

  it("흑이 퀸으로 승급한 뒤 그 퀸을 잡지도 메이트하지도 못한 수는 실패 「promoted」다", () => {
    const m: TbMaterial = { white: u.letter, black: "Q" };
    const base = u.start("e3", "h7", "a8", u.pawn);
    const st: StopState = { m, s: { ...base.s, b: square("d1") }, since: 0 };
    expect(u.verdict(st, move(st, "h7", "h6"))).toBe("draw");
    expect(judge(st, "h7", "h6")).toEqual({
      verdict: "wrong",
      miss: "promoted",
    });
  });
});
