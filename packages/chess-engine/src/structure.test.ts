// 판 읽기 판정(structure.ts)이 정의대로 가르는지 손으로 놓은 판으로 본다(docs/26 6절 「판 읽기」)
import { describe, expect, it } from "vitest";

import { parseFen, squareAt, squareName } from "./board";
import {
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
  pawnIslands,
  pawnsOf,
  rankFor,
  setupProblems,
} from "./structure";

const board = (fen: string) => parseFen(fen).board;

/** 그 편 폰 가운데 판정이 참인 폰의 칸 이름 */
const pawnsWhere = (
  fen: string,
  side: "w" | "b",
  test: (b: ReturnType<typeof board>, at: number) => boolean,
) => {
  const b = board(fen);
  return pawnsOf(b, side)
    .filter((at) => test(b, at))
    .map(squareName)
    .sort();
};

describe("판 읽기 판정", () => {
  it("가로줄은 그 편에서 센다: e2는 백에게 2번째, 흑에게 7번째 줄", () => {
    expect(rankFor(squareAt("e2"), "w")).toBe(2);
    expect(rankFor(squareAt("e2"), "b")).toBe(7);
  });

  it("외톨이 폰은 옆 세로줄에 같은 편 폰이 없는 폰이다", () => {
    expect(
      pawnsWhere("4k3/8/8/8/3P4/8/PP3PPP/4K3 w - - 0 1", "w", isIsolatedPawn),
    ).toEqual(["d4"]);
    // c2를 더하면 d4는 더 외톨이가 아니다(앞뒤 줄은 상관없다)
    expect(
      pawnsWhere("4k3/8/8/8/3P4/8/PPP2PPP/4K3 w - - 0 1", "w", isIsolatedPawn),
    ).toEqual([]);
  });

  it("겹친 폰은 같은 세로줄에 같은 편 폰이 둘 이상이다", () => {
    expect(
      pawnsWhere("4k3/8/8/8/8/2P5/2P2PPP/4K3 w - - 0 1", "w", isDoubledPawn),
    ).toEqual(["c2", "c3"]);
  });

  it("패스 폰은 같은 세로줄과 옆 세로줄 앞쪽에 상대 폰이 없다(옆 줄의 뒤쪽 상대 폰은 상관없다)", () => {
    expect(
      pawnsWhere("4k3/8/1p6/8/P2P4/8/8/4K3 w - - 0 1", "w", isPassedPawn),
    ).toEqual(["d4"]);
    expect(
      pawnsWhere("4k3/8/8/4P3/3p4/8/8/4K3 w - - 0 1", "w", isPassedPawn),
    ).toEqual(["e5"]);
    // 흑 폰도 흑 쪽에서 본다: d4 흑 폰 앞(아래)에 백 폰이 없다
    expect(
      pawnsWhere("4k3/8/8/4P3/3p4/8/8/4K3 w - - 0 1", "b", isPassedPawn),
    ).toEqual(["d4"]);
  });

  it("뒤처진 폰은 반열린 줄에서 옆 폰이 지킬 수 없고 앞 칸을 상대 폰이 노리는 폰이다", () => {
    // 흑 d6: 옆 e5는 앞에 있어 지킬 수 없고, d5를 백 e4가 노리며, d줄에 백 폰이 없다
    const fen = "4k3/8/3p4/4p3/4P3/8/8/4K3 w - - 0 1";
    expect(pawnsWhere(fen, "b", isBackwardPawn)).toEqual(["d6"]);
    // c7이 있으면 c6으로 올라와 지킬 수 있다
    expect(
      pawnsWhere("4k3/2p5/3p4/4p3/4P3/8/8/4K3 w - - 0 1", "b", isBackwardPawn),
    ).toEqual([]);
    // d5를 노리는 백 폰이 없으면 안전하게 나아갈 수 있다
    expect(
      pawnsWhere("4k3/8/3p4/4p3/8/8/4P3/4K3 w - - 0 1", "b", isBackwardPawn),
    ).toEqual([]);
    // d줄에 백 폰이 있으면 반열린 줄이 아니다
    expect(
      pawnsWhere("4k3/8/3p4/4p3/4P3/8/3P4/4K3 w - - 0 1", "b", isBackwardPawn),
    ).toEqual([]);
    // 옆 세로줄에 흑 폰이 없으면 외톨이 폰이라 뒤처진 폰이 아니다
    expect(
      pawnsWhere("4k3/8/3p4/8/4P3/8/8/4K3 w - - 0 1", "b", isBackwardPawn),
    ).toEqual([]);
  });

  it("폰 섬은 내 폰이 없는 세로줄로 갈린 무리다", () => {
    const b = board("4k3/8/8/8/3P4/8/PP3PPP/4K3 w - - 0 1");
    expect(pawnIslands(b, "w")).toEqual([[0, 1], [3], [5, 6, 7]]);
    expect(pawnIslands(b, "b")).toEqual([]);
  });

  it("구멍은 그 편 3~5번째 줄에서 그 편 폰이 앞으로도 노릴 수 없는 칸이다", () => {
    const b = board("4k3/8/8/8/2P1P3/8/8/4K3 w - - 0 1");
    expect(isHole(b, squareAt("d3"), "w")).toBe(true);
    expect(isHole(b, squareAt("d5"), "w")).toBe(false); // c4·e4가 노린다
    expect(isHole(b, squareAt("d4"), "w")).toBe(true); // c4·e4는 옆이라 못 노린다
    expect(isHole(b, squareAt("d2"), "w")).toBe(false); // 2번째 줄은 세지 않는다
  });

  it("열린 줄은 폰이 없는 줄, 반열린 줄은 내 폰은 없고 상대 폰만 있는 줄이다", () => {
    const b = board("4k3/pp3ppp/4p3/8/3P4/8/PP3PPP/4K3 w - - 0 1");
    const files = [0, 1, 2, 3, 4, 5, 6, 7];
    expect(files.filter((f) => isOpenFile(b, f))).toEqual([2]);
    expect(files.filter((f) => isHalfOpenFile(b, f, "w"))).toEqual([4]);
    expect(files.filter((f) => isHalfOpenFile(b, f, "b"))).toEqual([3]);
  });

  it("전초기지는 내 폰이 지키고 상대 폰이 앞으로도 노릴 수 없는 4~6번째 줄 칸이다", () => {
    const b = board("4k3/8/8/4p3/4P3/8/8/4K3 w - - 0 1");
    expect(isOutpost(b, squareAt("d5"), "w")).toBe(true);
    expect(isOutpost(b, squareAt("f5"), "w")).toBe(true);
    // 흑 c7이 있으면 c6으로 내려와 d5를 노릴 수 있다
    const c7 = board("4k3/2p5/8/4p3/4P3/8/8/4K3 w - - 0 1");
    expect(isOutpost(c7, squareAt("d5"), "w")).toBe(false);
    // 내 폰이 지키지 않는 칸은 아니다
    expect(isOutpost(b, squareAt("c5"), "w")).toBe(false);
    // 흑에게는 d4가 전초기지(흑 e5가 지킴, 백 c·e 폰이 노릴 수 없음)
    expect(isOutpost(b, squareAt("d4"), "b")).toBe(true);
  });

  it("전초기지 줄: 기본은 초고수 평가와 같은 4~6, 위키백과 정의(4~7)도 고를 수 있다", () => {
    const b = board("4k3/8/4P3/8/8/8/8/4K3 w - - 0 1");
    expect(isOutpost(b, squareAt("d7"), "w")).toBe(false);
    expect(isOutpost(b, squareAt("d7"), "w", 7)).toBe(true);
  });

  it("나쁜 비숍은 같은 편 가운데 폰(c~f)이 같은 색 칸에 둘 이상이다", () => {
    // 백 d4·e5는 어두운 칸: c1(어두운 칸) 비숍은 나쁘고 f1(밝은 칸)은 아니다
    const b = board("4k3/8/8/4P3/3P4/8/8/2B1KB2 w - - 0 1");
    expect(isBadBishop(b, squareAt("c1"))).toBe(true);
    expect(isBadBishop(b, squareAt("f1"))).toBe(false);
    // 가운데 폰 하나뿐이면 나쁜 비숍이 아니다
    const one = board("4k3/8/8/4P3/8/8/8/2B1K3 w - - 0 1");
    expect(isBadBishop(one, squareAt("c1"))).toBe(false);
  });

  it("좋은 비숍은 가운데 폰이 다른 색 칸에 둘 이상, 같은 색 칸에 하나 이하다", () => {
    const b = board("4k3/8/8/4P3/3P4/8/8/2B1KB2 w - - 0 1");
    expect(isGoodBishop(b, squareAt("f1"))).toBe(true);
    expect(isGoodBishop(b, squareAt("c1"))).toBe(false);
    // 다른 색 칸 폰이 하나뿐이면 좋은 비숍도 나쁜 비숍도 아니다
    const one = board("4k3/8/8/4P3/8/8/8/4KB2 w - - 0 1");
    expect(isGoodBishop(one, squareAt("f1"))).toBe(false);
    // 같은 색 칸에 둘이면(밝은 칸 c4·e4 더함) 좋은 비숍이 아니다
    const two = board("4k3/8/8/4P3/2PPP3/8/8/4KB2 w - - 0 1");
    expect(isGoodBishop(two, squareAt("f1"))).toBe(false);
  });

  it("판 점검: 규칙에 맞는 판은 빈 목록, 어긋나면 까닭을 낸다", () => {
    expect(setupProblems(parseFen("4k3/8/8/8/8/8/8/4K3 w - - 0 1"))).toEqual(
      [],
    );
    // 흑 킹이 체크를 받는데 백 차례
    expect(setupProblems(parseFen("R3k3/8/8/8/8/8/8/4K3 w - - 0 1"))).toEqual([
      "둘 차례가 아닌 편이 체크를 받고 있어요.",
    ]);
    expect(setupProblems(parseFen("4k2P/8/8/8/8/8/8/4K3 w - - 0 1"))).toEqual([
      "첫·끝 가로줄에 폰이 있어요(h8).",
    ]);
    expect(setupProblems(parseFen("8/8/8/8/8/8/8/4K3 w - - 0 1"))).toEqual([
      "흑 킹이 하나가 아니에요.",
    ]);
    // 스테일메이트 판(흑 차례, 흑 킹 a8이 갈 칸이 없음)
    expect(setupProblems(parseFen("k7/2Q5/8/8/8/8/8/4K3 b - - 0 1"))).toEqual([
      "둘 차례인 편이 둘 수가 없어요.",
    ]);
  });
});
