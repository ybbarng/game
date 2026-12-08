// @vitest-environment node
import {
  applyMove,
  moveToSan,
  parseFen,
  START_FEN,
  sanToMove,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { allPaths } from "@/study/line";

import { learnerSide } from "./components/ChessLineScreen";
import {
  CHESS_OPENING_SETS,
  CHESS_OPENINGS,
  openingLabel,
  openingSetOf,
} from "./openings";

describe("체스 오프닝 등급", () => {
  it("입문·초급·중급·고급 네 등급이 이 차례로 있다", () => {
    expect(CHESS_OPENING_SETS.map((s) => s.title)).toEqual([
      "입문 오프닝",
      "초급 오프닝",
      "중급 오프닝",
      "고급 오프닝",
    ]);
  });

  it("예전 수순 아홉은 id를 그대로 두어 진행 기록이 이어진다", () => {
    expect(
      [
        "line-italian",
        "line-ruy-lopez",
        "line-scotch",
        "line-queens-gambit",
        "line-london",
        "line-sicilian-najdorf",
        "line-french",
        "line-caro-kann",
        "line-kings-indian",
      ].map((id) => openingSetOf(id)?.id ?? "없음"),
    ).toEqual([
      "openings-intro",
      "openings-basic",
      "openings-intro",
      "openings-intro",
      "openings-intro",
      "openings-mid",
      "openings-basic",
      "openings-basic",
      "openings-high",
    ]);
  });

  it("백으로 배우는 수순과 흑으로 배우는 수순이 모두 있다", () => {
    const sides = (learner: 0 | 1) =>
      CHESS_OPENINGS.filter((l) => l.learner === learner).length;
    expect([sides(0), sides(1)]).toEqual([19, 21]);
  });

  it("첫 수와 흑의 대표 답마다 백으로 배우는 수순과 흑으로 배우는 수순이 함께 있다", () => {
    // 본줄기 첫 두 수로 센다. 1.e4의 답 일곱, 1.d4의 답 셋, 1.c4의 답 하나.
    const cells: [string, readonly string[]][] = [
      ["e4", ["e5"]],
      ["e4", ["c5"]],
      ["e4", ["e6"]],
      ["e4", ["c6"]],
      ["e4", ["d5"]],
      ["e4", ["d6"]],
      ["e4", ["g6"]],
      ["d4", ["d5"]],
      ["d4", ["Nf6"]],
      ["d4", ["f5"]],
      ["c4", ["e5"]],
    ];
    const missing = cells.flatMap(([first, replies]) =>
      ([0, 1] as const)
        .filter(
          (learner) =>
            !CHESS_OPENINGS.some(
              (l) =>
                l.learner === learner &&
                l.moves[0]?.move === first &&
                replies.includes(l.moves[1]?.move ?? ""),
            ),
        )
        .map(
          (learner) =>
            `1.${first} ${replies.join("/")} ${learner === 0 ? "백" : "흑"}`,
        ),
    );
    expect(missing).toEqual([]);
  });

  it("목록 이름에 배우는 편이 붙고, 모든 수순이 처음 판에서 시작한다", () => {
    expect(CHESS_OPENINGS.filter((l) => l.start !== undefined)).toEqual([]);
    const london = CHESS_OPENINGS.find((l) => l.id === "line-london");
    const caro = CHESS_OPENINGS.find((l) => l.id === "line-caro-kann");
    expect([london, caro].map((l) => (l ? openingLabel(l) : ""))).toEqual([
      "런던 시스템 · 백",
      "카로칸 디펜스 · 흑",
    ]);
  });
});

describe("체스 오프닝 수순", () => {
  it("id가 겹치지 않고 모두 line-으로 시작하며 출처가 있다", () => {
    const ids = CHESS_OPENINGS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const line of CHESS_OPENINGS) {
      expect(line.id.startsWith("line-")).toBe(true);
      expect(line.source).toMatch(/^https:\/\/en\.wikipedia\.org\/wiki\//);
    }
  });

  it.each(CHESS_OPENINGS.map((l) => [l.name, l] as const))(
    "%s: 본줄기와 모든 갈래가 처음 판에서 규칙대로 두어지고, 기보 글자가 엔진과 같다",
    (_name, line) => {
      for (const path of allPaths(line)) {
        let pos = parseFen(line.start ?? START_FEN);
        for (const node of path) {
          const move = sanToMove(pos, node.move);
          if (!move)
            throw new Error(`${line.name}: 둘 수 없는 수 ${node.move}`);
          // 체크 표시(+)까지 엔진이 만든 기보와 같아야 화면에 보이는 글자가 맞다.
          expect(moveToSan(pos, move)).toBe(node.move);
          pos = applyMove(pos, move);
        }
      }
    },
  );

  it("배우는 편이 둔 수에는 모두 설명이 있다", () => {
    for (const line of CHESS_OPENINGS)
      for (const path of allPaths(line))
        path.forEach((node, ply) => {
          // 처음 두 수(e4·d4와 그 맞수)는 앞 단원에서 익혔으니 설명을 건너뛰어도 된다.
          if (ply % 2 !== line.learner || ply < 2) return;
          expect(
            node.note,
            `${line.name} ${ply + 1}번째 수 ${node.move}`,
          ).toBeTruthy();
        });
  });
});

describe("체스 수순의 배우는 편", () => {
  const base = CHESS_OPENINGS[0];
  if (!base) throw new Error("수순 없음");
  it("처음 판에서는 learner 0이 백, 1이 흑", () => {
    expect(learnerSide({ ...base, learner: 0 })).toBe("w");
    expect(learnerSide({ ...base, learner: 1 })).toBe("b");
  });
  it("흑 차례로 시작하는 판이면 learner 0이 흑이다", () => {
    const start = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
    expect(learnerSide({ ...base, start, learner: 0 })).toBe("b");
    expect(learnerSide({ ...base, start, learner: 1 })).toBe("w");
  });
});
