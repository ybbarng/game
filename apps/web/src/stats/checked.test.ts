import { STANDARD_RULES } from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import type { KitLoggedAction } from "@/game/kit";
import { omokKit } from "@/omok/kit";

import { achievementsOf } from "./achievements";
import { checkedStats } from "./checked";

/** 방장은 0번, 나는 1번 자리 */
const ME = 1;

/** 한 판: 누가 이기고, 내 수를 누가 뒀나(`first`는 첫 수만 내가 두고 끊긴 판) */
type Round = [winner: "me" | "host", by: "me" | "bot" | "first"];

/** 이긴 쪽이 한 줄로 다섯을 놓는 판들의 기록을 만들어 다시 계산한다. `quit`이면 다음 판에서 그만둔다 */
function checked(plan: Round[], { wins = plan.length, quit = false } = {}) {
  const rules = { ...STANDARD_RULES, winsToFinish: wins };
  const seed = 7;
  const log: KitLoggedAction<unknown>[] = [];
  let { state } = omokKit.createMatch(rules, seed);
  const step = (entry: (typeof log)[number]) => {
    const result = omokKit.step(state, entry.seat, entry.action as never);
    if (!result.ok) throw new Error(result.error);
    state = result.state;
    log.push(entry);
  };
  for (const [winner, by] of plan) {
    const winSeat = winner === "me" ? ME : 0;
    const mine = () => state.moves.length > 1;
    while (state.phase === "play") {
      const n = state.moves.length;
      const seat = n % 2 === 0 ? state.blackSeat : 1 - state.blackSeat;
      const nth = Math.floor(n / 2);
      const at = seat === winSeat ? 108 + nth : nth * 32;
      const bot = seat === ME && (by === "bot" || (by === "first" && mine()));
      step({
        seat,
        action: { type: "place", at },
        ...(bot ? { bot: true as const } : {}),
      });
    }
    if (state.phase === "roundEnd")
      for (const seat of [0, ME]) step({ seat, action: { type: "continue" } });
  }
  if (quit) step({ seat: 0, action: { type: "retire" } });
  const result = checkedStats(omokKit, { rules, seed, log }, ME, {
    game: "omok",
    mode: "online",
    key: "online:room",
  });
  return {
    ...result,
    /** 판 번호와 승패 */
    rounds: result.rounds.map((r) => [
      Number(r.id.split(":").at(-1)),
      (r.data as { outcome: string }).outcome,
    ]),
    won: result.games.map((g) => (g.data as { won: boolean }).won),
    stoodIn: result.rounds.map((r) => r.stoodIn === true),
    earned: achievementsOf(omokKit.stats, result)
      .filter((a) => a.earned)
      .map((a) => a.id),
  };
}

describe("끊긴 동안 컴퓨터가 대신 둔 판과 게임의 내 기록", () => {
  it("컴퓨터만 둔 판은 빼고, 한 수라도 내가 둔 판과 그 게임은 넣는다", () => {
    const { rounds, won } = checked([
      ["me", "bot"],
      ["me", "first"],
    ]);
    expect(rounds).toEqual([[2, "win"]]);
    expect(won).toEqual([true]);
  });

  it("다음 판을 누른 것은 둔 것으로 치지 않는다", () => {
    const { rounds, games } = checked([
      ["me", "bot"],
      ["me", "bot"],
    ]);
    expect(rounds).toEqual([]);
    expect(games).toEqual([]);
  });

  it("컴퓨터만 두고 진 게임은 게임 기록에 남긴다", () => {
    const { rounds, won } = checked([
      ["host", "bot"],
      ["host", "bot"],
    ]);
    expect(rounds).toEqual([]);
    expect(won).toEqual([false]);
  });

  it("컴퓨터만 둔 게임을 도중에 그만두면 이긴 것이 아니라 게임 기록에 남긴다", () => {
    const { rounds, won } = checked([["me", "bot"]], { wins: 2, quit: true });
    expect(rounds).toEqual([]);
    expect(won).toEqual([false]);
  });

  it("한 판짜리 게임을 컴퓨터만 두고 지면 진 판을 남기고, 업적은 새로 열지 않는다", () => {
    const { rounds, won, stoodIn, earned } = checked([["host", "bot"]]);
    expect(rounds).toEqual([[1, "loss"]]);
    expect(stoodIn).toEqual([true]);
    expect(won).toEqual([false]);
    expect(earned).toEqual([]);
  });

  it("한 판짜리 게임을 컴퓨터만 두고 이기면 판도 게임도 넣지 않는다", () => {
    const { rounds, games } = checked([["me", "bot"]]);
    expect(rounds).toEqual([]);
    expect(games).toEqual([]);
  });

  it("내가 둔 한 판짜리 게임은 승패와 업적에 그대로 든다", () => {
    const { rounds, stoodIn, earned } = checked([["me", "me"]]);
    expect(rounds).toEqual([[1, "win"]]);
    expect(stoodIn).toEqual([false]);
    expect(earned).toContain("first-win");
  });
});
