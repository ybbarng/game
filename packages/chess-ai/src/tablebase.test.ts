// 기물 넷 이하 끝내기 표(tablebase.ts): 수 만들기가 엔진과 같은지, 기물 셋 표가 이미 있는 표(kxk.ts)와 판마다 같은지.
// 기물 넷 표는 한 벌에 십몇 초라 bench(apps/web `kqkp.strength.ts`)가 만든다. 이 파일은 기물 셋 표만 만든다.
import { inCheck, legalMoves, parseFen } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { kxkTable } from "./kxk";
import {
  type TbBoard,
  type TbMaterial,
  tbBoard,
  tbInCheck,
  tbMoves,
  tbSize,
  tbSolve,
  tbTable,
  tbValid,
} from "./tablebase";

const LETTER = { Q: "q", R: "r", B: "b", N: "n", P: "p" } as const;

/** 판을 FEN으로(백 기물 대문자, 흑 기물 소문자) */
function fenOf(m: TbMaterial, s: TbBoard): string {
  const cells = Array<string>(64).fill("");
  cells[s.wk] = "K";
  cells[s.bk] = "k";
  if (m.white) cells[s.a] = LETTER[m.white].toUpperCase();
  if (m.black) cells[s.b] = LETTER[m.black];
  const rows: string[] = [];
  for (let y = 0; y < 8; y++) {
    let row = "";
    let empty = 0;
    for (let x = 0; x < 8; x++) {
      const c = cells[y * 8 + x] as string;
      if (!c) empty++;
      else {
        if (empty) row += empty;
        empty = 0;
        row += c;
      }
    }
    if (empty) row += empty;
    rows.push(row);
  }
  return `${rows.join("/")} ${s.stm} - - 0 1`;
}

/** 놓일 수 있는 판 `count`개: 판 번호를 표 크기와 서로소인 간격으로 건너뛰며 고른다(늘 같은 판) */
function samples(m: TbMaterial, count: number): TbBoard[] {
  const out: TbBoard[] = [];
  const size = tbSize(m);
  for (let k = 0; out.length < count; k++) {
    const s = tbBoard(m, (k * 1_000_003) % size);
    if (tbValid(m, s)) out.push(s);
  }
  return out;
}

describe("비숍이나 나이트 하나로 메이트할 수 있나", () => {
  it.each([
    ["비숍", { white: "B", black: null }],
    ["나이트", { white: "N", black: null }],
  ] as const)("%s 하나로는 킹 하나를 메이트한 판이 없다", (_, m) => {
    // 메이트된 판이 하나도 없으면 거꾸로 넓힐 시작이 없다. 표 만들기가 이 짜임을 계산하지 않고 비우는 근거다
    const mates: string[] = [];
    for (let i = 0; i < tbSize(m); i++) {
      const s = tbBoard(m, i);
      if (s.stm === "b" && tbValid(m, s) && tbInCheck(m, s))
        if (tbMoves(m, s).length === 0) mates.push(fenOf(m, s));
    }
    expect(mates).toEqual([]);
  });

  it("상대에게 기물이 있으면 나이트 하나로도 메이트가 난다(이 짜임까지 비우지 않는다)", () => {
    // 백 킹 a1이 제 룩 b1에 막히고 흑 킹 a3·나이트 c2. 기물 넷 표는 무거워 이 판 하나만 든 범위로 본다
    const mated: TbBoard = { wk: 56, a: 57, bk: 40, b: 50, stm: "w" };
    const value = tbSolve({
      material: { white: "R", black: "N" },
      winner: "b",
      size: 1,
      board: () => mated,
      index: () => -1,
      conv: () => 0,
    });
    expect([...value]).toEqual([1]); // 0플라이(메이트) + 1
  });
});

const moveKey = (m: { from: number; to: number; promotion?: string }) =>
  `${m.from}-${m.to}${m.promotion ?? ""}`;

describe("수 만들기", () => {
  it.each([
    ["킹+퀸 대 킹+폰", { white: "Q", black: "P" }],
    ["킹+퀸 대 킹+퀸", { white: "Q", black: "Q" }],
    ["킹+퀸 대 킹+나이트", { white: "Q", black: "N" }],
  ] as const)("%s: 둘 수 있는 수와 체크가 엔진과 같다", (_, m) => {
    const bad: string[] = [];
    for (const s of samples(m, 600)) {
      const pos = parseFen(fenOf(m, s));
      const engine = legalMoves(pos).map(moveKey).sort();
      const mine = tbMoves(m, s).map(moveKey).sort();
      if (engine.join() !== mine.join()) bad.push(fenOf(m, s));
      if (tbInCheck(m, s) !== inCheck(pos.board, s.stm))
        bad.push(`체크 ${fenOf(m, s)}`);
    }
    expect(bad).toEqual([]);
  });

  it("흑 폰이 1번째 가로줄 바로 앞에서 나가면 넷 가운데 하나로 승급하고 짜임이 바뀐다", () => {
    const m: TbMaterial = { white: "Q", black: "P" };
    // 흑 차례: 백 킹 a3·퀸 a1, 흑 킹 h1·폰 e2
    const board: TbBoard = { stm: "b", wk: 40, bk: 63, a: 56, b: 52 };
    const promos = tbMoves(m, board).filter((x) => x.from === 52);
    expect(
      promos.map((x) => `${x.promotion}:${x.material.black}`).sort(),
    ).toEqual(["B:B", "N:N", "Q:Q", "R:R"]);
  });
});

describe("기물 셋 표", () => {
  it.each(["Q", "R"] as const)(
    "킹+%s 대 킹 표가 kxk 표와 판마다 같다(플라이 = 수 × 2 − 1, 흑 차례는 × 2)",
    (piece) => {
      const m: TbMaterial = { white: piece, black: null };
      const t = tbTable(m, "w");
      const k = kxkTable(piece);
      let bad = 0;
      for (let i = 0; i < tbSize(m); i++) {
        const s = tbBoard(m, i);
        if (!tbValid(m, s)) continue;
        const ki = (s.wk * 64 + s.bk) * 64 + s.a;
        const d =
          s.stm === "w" ? (k.white[ki] as number) : (k.black[ki] as number);
        const expected =
          d === 0 ? 0 : s.stm === "w" ? 2 * d - 1 + 1 : 2 * (d - 1) + 1;
        if (t.value[i] !== expected) bad++;
      }
      expect(bad).toBe(0);
    },
  );
});
