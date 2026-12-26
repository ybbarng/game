// @vitest-environment jsdom

import { omokBotFor } from "@game/omok-ai";
import { STANDARD_RULES } from "@game/omok-engine";
import { beforeEach, describe, expect, it } from "vitest";

import { LocalMatch } from "@/game/local-match";
import { HOST_LEFT_UNREAD } from "@/net/audit-text";
import { noteRefusedAudit, settleOwnAudit } from "@/net/own-audit";
import { omokKit } from "@/omok/kit";

import { type CheckedStats, type HeldStats, heldStats } from "./pending";
import { StatsRecorder, type StatsTarget } from "./recorder";
import { loadStats } from "./records";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

const KEY = "online:room1#1";

/** 두 판 먼저 이기기 오목을 연다. 기록기가 이 대국을 따라간다(`sink`가 있으면 기록을 거기에 준다) */
function openMatch(
  target: StatsTarget,
  sink?: ConstructorParameters<typeof StatsRecorder>[2],
) {
  const match = new LocalMatch({
    kit: omokKit,
    rules: { ...STANDARD_RULES, winsToFinish: 2 },
    seed: 7,
    bot: omokBotFor(0),
  });
  const recorder = new StatsRecorder(omokKit.stats, target, sink);
  for (const s of match.drain()) recorder.observe(s);
  match.subscribe((s) => recorder.observe(s));
  return match;
}

/** 내 차례에 기권해 판을 지고, 다음 판으로 넘긴다 */
function loseRound(match: ReturnType<typeof openMatch>): void {
  match.submit({ type: "resign" });
  if (match.current().phase === "roundEnd") match.submit({ type: "continue" });
}

/** 두 판을 내리 져 게임을 끝낸다 */
function playToEnd(match: ReturnType<typeof openMatch>): void {
  loseRound(match);
  loseRound(match);
  expect(match.current().phase).toBe("gameOver");
}

const guest: StatsTarget = {
  game: "omok",
  mode: "online",
  key: KEY,
  hold: true,
};

/** 검증이 같은 대국을 처음부터 끝까지 다시 계산한 기록 */
function replayed(): CheckedStats {
  const checked: CheckedStats = { rounds: [], games: [] };
  playToEnd(
    openMatch(guest, {
      round: (r) => checked.rounds.push(r),
      game: (g) => checked.games.push(g),
    }),
  );
  return checked;
}

/** 다시 계산한 판의 수와 때가 화면으로 담은 것과 다르다(어느 값을 넣는지 가른다) */
function replayedDifferently(): CheckedStats {
  const { rounds, games } = replayed();
  const again = rounds.map((r) => ({
    ...r,
    at: 0,
    data: { ...(r.data as object), moves: 31 },
  }));
  return { rounds: again, games };
}

/** 이 기기의 검증이 통과했다 */
const passes = (checked = replayed()) =>
  settleOwnAudit(KEY, null, undefined, checked);

function counts() {
  const { rounds, games } = loadStats();
  return { rounds: rounds.length, games: games.length };
}

describe("검증을 기다리는 참가자 기록", () => {
  it("게임이 끝나도 검증 결과가 나오기 전에는 내 기록에 넣지 않는다", () => {
    playToEnd(openMatch(guest));
    expect(counts()).toEqual({ rounds: 0, games: 0 });
    expect(heldStats(KEY)?.rounds.length).toBe(2);
    expect(heldStats(KEY)?.games.length).toBe(1);
  });

  it("검증을 통과하면 기다리던 판과 게임을 내 기록에 넣는다", async () => {
    playToEnd(openMatch(guest));
    await passes();
    expect(counts()).toEqual({ rounds: 2, games: 1 });
    expect(loadStats().games[0]).toMatchObject({ id: KEY, mode: "online" });
  });

  it("검증이 다시 계산한 값으로 넣고, 끝난 때와 같이 한 사람은 담아 둔 것을 쓴다", async () => {
    playToEnd(openMatch({ ...guest, people: () => ["민수"] }));
    const held = heldStats(KEY) as HeldStats;
    await passes(replayedDifferently());
    expect(loadStats().rounds).toEqual(
      held.rounds.map((r) => ({
        ...r,
        with: ["민수"],
        data: { ...(r.data as object), moves: 31 },
      })),
    );
  });

  it("검증이 다시 계산하지 못한 판과 게임은 넣지 않는다", async () => {
    playToEnd(openMatch(guest));
    const { rounds } = replayedDifferently();
    await passes({ rounds: rounds.slice(0, 1), games: [] });
    expect(loadStats().rounds).toMatchObject([
      { id: `${KEY}:1`, data: { moves: 31 } },
    ]);
    expect(loadStats().games).toEqual([]);
  });

  it("검증이 실패한 게임은 판도 게임도 내 기록에 넣지 않는다", async () => {
    playToEnd(openMatch(guest));
    await settleOwnAudit(KEY, "나: 방장이 내 비밀 값을 바꿨어요.");
    expect(counts()).toEqual({ rounds: 0, games: 0 });
    expect(heldStats(KEY)).toMatchObject({
      verdict: "invalid",
      rounds: [],
      games: [],
    });
  });

  it("나간 것으로 봤던 방장이 돌아와 검증을 통과하면 내 기록에 넣는다", async () => {
    const match = openMatch(guest);
    loseRound(match);
    await settleOwnAudit(KEY, `나: ${HOST_LEFT_UNREAD}`);
    loseRound(match);
    expect(counts()).toEqual({ rounds: 0, games: 0 });
    await passes();
    expect(counts()).toEqual({ rounds: 2, games: 1 });
  });

  it("방에 들어가지 못했다가 다시 앉아 검증을 통과하면 내 기록에 넣는다", async () => {
    const match = openMatch(guest);
    loseRound(match);
    await noteRefusedAudit(KEY, null, "게임의 끝을 확인하지 못했어요.");
    loseRound(match);
    await passes();
    expect(counts()).toEqual({ rounds: 2, games: 1 });
  });

  it("결과가 먼저 나오면 그 뒤에 끝나는 판도 같은 결과를 따른다", async () => {
    const passed = openMatch(guest);
    await passes();
    playToEnd(passed);
    expect(counts()).toEqual({ rounds: 2, games: 1 });

    localStorage.clear();
    const other = "online:room2#1";
    const failed = openMatch({ ...guest, key: other });
    await settleOwnAudit(other, "나: 기록이 달라요.");
    playToEnd(failed);
    expect(counts()).toEqual({ rounds: 0, games: 0 });
  });

  it("검증 전에 창을 닫으면 확인하지 못한 기록은 다음에 열어도 남지 않는다", () => {
    playToEnd(openMatch(guest));
    // 창을 닫으면 탭 저장소(sessionStorage)가 사라진다.
    sessionStorage.clear();
    expect(heldStats(KEY)).toBeUndefined();
    expect(counts()).toEqual({ rounds: 0, games: 0 });
  });

  it("끊긴 사이에 끝나 보지 못한 판도 넣고, 끝난 때는 그 뒤에 본 판의 때로 둔다", async () => {
    playToEnd(openMatch(guest));
    const { rounds, games } = heldStats(KEY) as HeldStats;
    const seen = rounds.slice(1).map((r) => ({ ...r, at: 1_000 }));
    sessionStorage.setItem(
      "mighty-stats-pending",
      JSON.stringify({ [KEY]: { rounds: seen, games: [] } }),
    );
    const at = 9_000;
    await passes({
      rounds: rounds.map((r) => ({ ...r, at })),
      games: games.map((g) => ({ ...g, at, with: ["민수"] })),
    });
    expect(loadStats().rounds).toMatchObject([
      { id: `${KEY}:1`, at: 1_000 },
      { id: `${KEY}:2`, at: 1_000 },
    ]);
    // 뒤에 본 것도 없으면 확인한 때와 그때 앉아 있던 사람이다
    expect(loadStats().games).toMatchObject([{ at, with: ["민수"] }]);
  });

  it("같은 탭에서 새로고침하면 기다리던 기록을 이어 받아 같은 판을 두 번 넣지 않는다", async () => {
    const match = openMatch(guest);
    loseRound(match);
    // 새로고침한 기기의 새 기록기가 같은 대국을 처음부터 다시 본다.
    const again = new StatsRecorder(omokKit.stats, guest);
    for (const s of match.drain()) again.observe(s);
    match.subscribe((s) => again.observe(s));
    loseRound(match);
    await passes();
    expect(counts()).toEqual({ rounds: 2, games: 1 });
  });

  it("방장·혼자 하기 기록은 기다리지 않고 바로 넣는다", () => {
    playToEnd(openMatch({ game: "omok", mode: "solo", key: "solo:7" }));
    expect(counts()).toEqual({ rounds: 2, games: 1 });
    expect(heldStats("solo:7")).toBeUndefined();
  });
});
