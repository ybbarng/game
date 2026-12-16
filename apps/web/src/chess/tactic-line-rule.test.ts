// 주된 수순 기준(`tacticLine`)이 끌어들이기·엑스레이의 정의대로 세는지 본다(docs/26 6절 「끌어들이기·엑스레이의 주된 수순 기준」).
import {
  applyMove,
  legalMoves,
  type Move,
  moveToSan,
  type Position,
  parseFen,
  squareName,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import {
  cleanProblems,
  lineProblems,
  lineTells,
  lureGainProblems,
  tacticLine,
} from "./tactic-gain";
import { mateNet, type Tactic, tacticsOf } from "./tactics";

const sanMove = (pos: Position, san: string) =>
  legalMoves(pos).find((m) => moveToSan(pos, m) === san) as Move;

function lineOf(fen: string, san: string, tactic: Tactic) {
  const pos = parseFen(`${fen} w - - 0 30`);
  const move = sanMove(pos, san);
  expect(tacticsOf(pos, move).map((s) => s.tactic)).toContain(tactic);
  return tacticLine(pos, move, tactic);
}

describe("끌어들이기·엑스레이의 주된 수순 기준", () => {
  it("끌어들이기: 킹을 f8로 끌어들인 뒤 그 킹과 퀸을 함께 노리는 Nd7+가 전술이 말하는 수다(위키백과 「Decoy (chess)」의 Rf8+ Kxf8 Nd7+ 꼴)", () => {
    const found = lineOf("6k1/6pp/1q6/4N3/8/8/8/5R1K", "Rf8+", "decoy");
    expect(found.missing).toEqual([]);
    expect(found.line).toEqual(["Kxf8", "Nd7+"]);
    expect(found.offTell).toBe(false);
  });

  it("엑스레이: 흑이 e5를 되잡지 않고 킹을 옮기면 백은 잡은 나이트를 그대로 가져(받기 직후 폰 둘 넘게 앞섬) 그 받기는 따로 센다", () => {
    const found = lineOf("4R3/4r2k/8/R3n3/8/8/8/7K", "Rxe5", "xray");
    expect(found.missing).toEqual([]);
    expect(found.line?.slice(0, 2)).toEqual(["Rxe5", "Rxe5"]);
  });

  it("엑스레이: 흑이 되잡으면 흑 룩 너머 e2의 백 룩이 다시 잡는 수만 전술이 말하는 수다(g4 퀸이 되잡는 수는 아니다)", () => {
    const pos = parseFen("8/8/8/1K2k3/R3b1Q1/4r3/n1r1Rq2/6b1 w - - 0 30");
    const move = sanMove(pos, "Rxe4+");
    const after = applyMove(pos, move);
    const reply = sanMove(after, "Rxe4");
    const next = applyMove(after, reply);
    const tells = lineTells(pos, move, "xray");
    expect(tells(reply, sanMove(next, "Rxe4+"))).toBe(true);
    expect(tells(reply, sanMove(next, "Qxe4+"))).toBe(false);
  });

  it("엑스레이: 잡은 기물이 폰이라 받기 직후 폰 둘에 못 미치면 되잡지 않는 받기도 따로 세지 않는다", () => {
    const fen = "4R3/4r2k/8/R3p3/8/8/8/7K";
    const found = lineOf(fen, "Rxe5", "xray");
    expect(found.missing).toContain("Kg6");
    // 어긋남 글은 되잡지 않는 받기에서 「줄 너머 백 기물의 되잡기」가 아니라 받기 직후 기물 셈을 가리킨다
    const pos = parseFen(`${fen} w - - 0 30`);
    const problems = lineProblems(
      pos,
      sanMove(pos, "Rxe5"),
      "xray",
      found.line ?? undefined,
      found,
    );
    expect(problems).toContain(
      "Kg6 뒤 받기 직후 기물 셈이 처음 판보다 폰 둘에 못 미침",
    );
  });

  it("엑스레이: 줄이 둘이면 줄 너머 백 기물(by)과 사이에 낀 흑 기물(guard)은 같은 줄의 짝이다", () => {
    const pos = parseFen("4R2B/4r1b1/7k/R3n3/8/8/8/7K w - - 0 30");
    const move = sanMove(pos, "Rxe5");
    const shape = tacticsOf(pos, move).find((s) => s.tactic === "xray");
    expect([shape?.by, shape?.guard].map((s) => squareName(s ?? -1))).toEqual([
      "e8",
      "e7",
    ]);
  });
});

describe("끌어들이기의 이득은 끌려온 기물을 노리는 수의 대상에서 난다", () => {
  it("Rf8+ Kxf8 Nd7+ 뒤 백은 노린 퀸(b6)을 잡아 폰 둘 넘게 얻는다", () => {
    const pos = parseFen("6k1/6pp/1q6/4N3/8/8/8/5R1K w - - 0 30");
    expect(lureGainProblems(pos, sanMove(pos, "Rf8+"))).toEqual([]);
  });

  it("대상 룩(b6)을 잡아서는 내준 룩만큼만 되찾고 이득이 대상 아닌 퀸(a2)을 잡는 데서만 나면 걸린다", () => {
    // Nd7+ 뒤 Nxb6은 내준 룩만큼 되찾을 뿐이고, 흑 퀸(a2)이 Bb1을 잡을 수도 있다. 이득은 Bxa2로 대상 아닌 퀸을 잡아서만 난다.
    // c6 백 폰은 d7을 지켜, 백이 Bxa2를 두는 사이 흑 킹이 Nd7을 잡아 그 값을 되찾지 못하게 한다
    const pos = parseFen("6k1/2p3pp/1rP5/4N3/8/8/q7/1B3R1K w - - 0 30");
    const move = sanMove(pos, "Rf8+");
    expect(tacticsOf(pos, move).map((s) => s.tactic)).toContain("decoy");
    expect(lureGainProblems(pos, move)).toEqual([
      "Kxf8 뒤 끌려온 기물을 노리는 수가 그 대상을 잡아 폰 둘에 닿지 못함",
    ]);
  });

  it("대상 퀸(b6)을 잡은 순간은 폰 둘 넘게 앞서도, c7 폰이 되잡아 잡기 끝까지 읽으면 폰 둘에 못 미치면 걸린다", () => {
    const pos = parseFen("6k1/2p3pp/1q6/4N3/8/8/8/5R1K w - - 0 30");
    const move = sanMove(pos, "Rf8+");
    expect(tacticsOf(pos, move).map((s) => s.tactic)).toContain("decoy");
    expect(lureGainProblems(pos, move)).toEqual([
      "Kxf8 뒤 끌려온 기물을 노리는 수가 그 대상을 잡아 폰 둘에 닿지 못함",
    ]);
  });
});

// 체크가 아닌 끌어들이기의 메이트 그물은 깔끔한 판 기준에서 상관있는 기물로 센다(2026-12-16 HQ 정함, docs/26 6절 「체크가 아닌 끌어들이기」)
describe("체크가 아닌 끌어들이기: 메이트 그물", () => {
  // Rd5는 Rd8# 위협(체크 아님). 흑 퀸이 d5를 잡으면 Ne7+가 g8 킹과 d5 퀸을 함께 노린다
  const fen = "6k1/5ppp/1K3ppP/1R3N2/8/3B4/5B2/7q";

  it("메이트 그물은 메이트하는 룩(옮기기 전 d5)과 흑 킹 이웃을 막는 폰 셋이다", () => {
    const pos = parseFen(`${fen} w - - 0 30`);
    const after = applyMove(pos, sanMove(pos, "Rd5"));
    expect(mateNet(after).map(squareName).sort()).toEqual([
      "d5",
      "f7",
      "g7",
      "h7",
    ]);
    const shape = tacticsOf(pos, sanMove(pos, "Rd5")).find(
      (s) => s.tactic === "decoy",
    );
    expect(shape?.net?.map(squareName).sort()).toEqual([
      "d5",
      "f7",
      "g7",
      "h7",
    ]);
  });

  // 그물을 빼고 세면 f7·g7·h7·f6·h6·f2 여섯이 상관없는 기물이다(h6 폰은 그물의 g7만 노린다)
  it("그물 기물(f7·g7·h7 폰)을 상관있는 기물로 세어 깔끔한 판 기준을 지킨다", () => {
    const pos = parseFen(`${fen} w - - 0 30`);
    const move = sanMove(pos, "Rd5");
    expect(cleanProblems(pos, move, "decoy", ["Qxd5", "Ne7+"])).toEqual([]);
  });

  it("체크로 내주는 끌어들이기에는 그물이 없다(그물은 체크가 아닌 끌어들이기만 짚는다)", () => {
    const pos = parseFen("6k1/6pp/1q6/4N3/8/8/8/5R1K w - - 0 30");
    const shape = tacticsOf(pos, sanMove(pos, "Rf8+")).find(
      (s) => s.tactic === "decoy",
    );
    expect(shape).toBeDefined();
    expect(shape?.net).toBeUndefined();
  });
});
