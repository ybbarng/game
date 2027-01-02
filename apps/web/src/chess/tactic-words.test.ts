/**
 * 핀·스큐어 해설의 갈래 글과 사이에 끼우기의 「흑이 킹을 피하면」이, 흑의 모든 받기에서 참인지
 */
import {
  applyMove,
  legalMoves,
  moveToSan,
  type Position,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import { explainTactic, type Tactic, tacticsOf } from "./tactics";

const puzzlesOf = (tactic: Tactic) =>
  CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).flatMap((p) => {
    if (p.kind !== "tactic" || p.tactic !== tactic) return [];
    const pos = puzzleState(p).position;
    const move = solutionMove(p);
    const shape = tacticsOf(pos, move).find((s) => s.tactic === tactic);
    if (!shape) throw new Error(`${p.id}: 모양이 없다`);
    return [
      {
        id: p.id,
        pos,
        after: applyMove(pos, move),
        front: shape.targets[0] as number,
        back: shape.back,
        text: explainTactic(pos, move, tactic, p.line, p.more).join(" "),
      },
    ];
  });

/** 흑이 `reply`로 받은 뒤 백이 `at`의 흑 기물을 잡을 수 있나 */
const takenAt = (
  after: Position,
  reply: ReturnType<typeof legalMoves>[number],
  at: number,
) => {
  const next = applyMove(after, reply);
  return (
    next.board[at]?.[0] === "b" && legalMoves(next).some((m) => m.to === at)
  );
};

const pins = puzzlesOf("pin");
const skewers = puzzlesOf("skewer");
const blocks = puzzlesOf("interference");

describe("핀 해설", () => {
  it("킹 앞에 묶인 기물이 줄 위로 갈 수 있으면 어디로 옮겨도 잡힌다고 하고, 갈 칸이 없으면 움직일 수 없다고 한다", () => {
    for (const { id, after, front, back, text } of pins) {
      expect(after.board[back as number], id).toBe("bK");
      const moves = legalMoves(after).filter((m) => m.from === front);
      expect(
        {
          id,
          caught: text.includes("줄을 따라 옮겨도 백이 그 칸에서 잡아요."),
          stuck: text.includes("갈 칸이 없어 아예 움직일 수 없어요."),
        },
        id,
      ).toEqual({ id, caught: moves.length > 0, stuck: moves.length === 0 });
      expect(
        moves
          .filter((m) => !takenAt(after, m, m.to))
          .map((m) => moveToSan(after, m)),
        id,
      ).toEqual([]);
    }
  });

  it("묶인 기물이 그 자리에서 잡힌다는 말은, 흑이 어떻게 받아도 잡을 수 있을 때만 한다", () => {
    for (const { id, after, front, text } of pins) {
      if (!text.includes("묶인 채로 잡혀요")) continue;
      expect(
        legalMoves(after)
          .filter((m) => !takenAt(after, m, front))
          .map((m) => moveToSan(after, m)),
        id,
      ).toEqual([]);
    }
  });
});

describe("스큐어 해설", () => {
  it("앞이 킹이면 흑의 받기는 킹을 옮기는 것뿐이고, 어디로 피해도 뒤 기물이 잡힌다", () => {
    for (const { id, after, front, back, text } of skewers) {
      expect(after.board[front], id).toBe("bK");
      expect(text, id).toContain(
        "앞 기물이 킹이라 체크예요. 킹은 피할 수밖에 없어요.",
      );
      const replies = legalMoves(after);
      expect(
        replies
          .filter((m) => m.from !== front || !takenAt(after, m, back as number))
          .map((m) => moveToSan(after, m)),
        id,
      ).toEqual([]);
    }
  });
});

describe("사이에 끼우기 해설", () => {
  it("지키는 기물을 잃은 흑 기물이 달아나는 수순만 보이는 문제에서, 흑이 킹을 피하면 그 기물을 잡는다고 한다", () => {
    const told = blocks.filter((p) => p.text.includes("흑이 킹을 피하면"));
    expect(told.map((p) => p.id)).toEqual(["interference-9"]);
    for (const { id, after, front, text } of told) {
      expect(text).toContain(
        "흑이 킹을 피하면 백 룩(f8)이 흑 나이트(a8)를 잡아요(Rxa8).",
      );
      const away = legalMoves(after).filter(
        (m) => after.board[m.from] === "bK",
      );
      expect(away.length, id).toBeGreaterThan(0);
      for (const reply of away) {
        const next = applyMove(after, reply);
        const take = legalMoves(next).find(
          (m) => moveToSan(next, m) === "Rxa8",
        );
        if (!take) throw new Error(`${moveToSan(after, reply)}: Rxa8이 없다`);
        expect(take.to).toBe(front);
        // 이어 흑 퀸이 끼어든 룩을 잡으면 백 폰이 퀸을 되잡는다
        const won = applyMove(next, take);
        const back = legalMoves(won).filter((m) => won.board[m.to] !== "");
        expect(back.map((m) => moveToSan(won, m))).toEqual(["Qxb7"]);
        expect(
          takenAt(won, back[0] as (typeof back)[number], back[0]?.to ?? -1),
        ).toBe(true);
      }
    }
  });
});
