// @vitest-environment node
import { heuristicBot } from "@game/mighty-ai";
import { type Action, presetRules } from "@game/mighty-engine";
import { describe, expect, it, vi } from "vitest";

import type { Snapshot } from "./host";
import { MightyLocalMatch } from "./mighty-local-match";

const rules = presetRules("standard5");

describe("LocalMatch", () => {
  it("사람 차례가 올 때까지 봇을 돌리고, 사람 차례에 멈춘다", () => {
    const match = new MightyLocalMatch({ rules, seed: 11 });
    const view = match.current();
    expect(view.decision).not.toBeNull();
    expect(match.drain().length).toBeGreaterThan(0);
  });

  it("사람이 봇과 같은 수를 두면 판 끝까지 간다", () => {
    const match = new MightyLocalMatch({ rules, seed: 12 });
    const snapshots: Snapshot[] = [...match.drain()];
    match.subscribe((s) => snapshots.push(s));
    for (let i = 0; i < 500; i++) {
      const view = match.current();
      if (view.phase === "roundEnd" && view.decision === null) break;
      if (view.decision === null) break;
      const result = match.submit(heuristicBot.decide(view, { seed: i }));
      expect(result).toEqual({ ok: true });
      if (snapshots.some((s) => s.events.some((e) => e.type === "roundScored")))
        break;
    }
    expect(
      snapshots.some((s) => s.events.some((e) => e.type === "roundScored")),
    ).toBe(true);
  });

  it("pace를 주면 봇이 한 수씩 나눠 두고, 다 두면 미루지 않을 때와 같은 곳에 이른다", () => {
    const later: (() => void)[] = [];
    const paced = new MightyLocalMatch({
      rules,
      seed: 21,
      humanSeat: 2,
      pace: (next) => later.push(next),
    });
    // 판을 만든 장면 하나뿐이고 아직 아무 봇도 두지 않았다.
    expect(paced.drain()).toHaveLength(1);
    let steps = 0;
    while (later.length > 0) {
      (later.shift() as () => void)();
      steps++;
      // 한 번 미룰 때마다 봇 한 수만 둔다.
      expect(paced.drain().length).toBeLessThanOrEqual(1);
    }
    expect(steps).toBeGreaterThan(1);
    const direct = new MightyLocalMatch({ rules, seed: 21, humanSeat: 2 });
    expect(paced.serialize()).toBe(direct.serialize());
  });

  it("저장한 기록으로 같은 대국을 되살린다", () => {
    const match = new MightyLocalMatch({ rules, seed: 14 });
    for (let i = 0; i < 30; i++) {
      const view = match.current();
      if (view.decision === null) break;
      match.submit(heuristicBot.decide(view, { seed: i }));
    }
    const saved = JSON.parse(JSON.stringify(match.save()));
    const restored = MightyLocalMatch.restore(saved);
    expect(restored.serialize()).toBe(match.serialize());
    expect(restored.current()).toEqual(match.current());
  });

  it("컴퓨터 수를 준비하다 새로고침해 그 수부터 이어 가도, 컴퓨터 난수는 끊기지 않았을 때와 같다", async () => {
    /** 고를 때마다 난수를 한 번 쓰는 컴퓨터 */
    const bot: typeof heuristicBot = {
      ...heuristicBot,
      decide: (view, rng) => {
        const action = heuristicBot.decide(view, { seed: rng.seed });
        rng.seed++;
        return action;
      },
    };
    const ready = async (_state: unknown, _seat: number, action: Action) => ({
      ok: true as const,
      action,
    });
    const options = { rules, seed: 21, humanSeat: 2, bot };
    const whole = new MightyLocalMatch({ ...options, prepare: ready });
    let picked: { seat: number; action: Action } | null = null;
    const closed = new MightyLocalMatch({
      ...options,
      prepare: (_state, seat, action) => {
        picked = { seat, action };
        return new Promise(() => {});
      },
    });
    await vi.waitFor(() => expect(picked).not.toBeNull());

    const back = new MightyLocalMatch({
      ...options,
      prepare: ready,
      resume: structuredClone(closed.resumeState()),
    });
    const { seat, action } = picked as unknown as {
      seat: number;
      action: Action;
    };
    expect(back.resumePrepared(seat, action)).toBe(true);
    back.refresh();
    for (const match of [whole, back])
      await vi.waitFor(() => expect(match.current().decision).not.toBeNull());
    expect(back.actionLog()).toEqual(whole.actionLog());
    expect(back.resumeState().rng).toBe(whole.resumeState().rng);
  });

  it("넣지 않고 기다리던 행동은 대국이 멈추면 기록에 들지 않고, 멈춘 까닭을 답한다", async () => {
    const onWait = vi.fn();
    const onLateError = vi.fn();
    const match = new MightyLocalMatch({
      rules,
      seed: 11,
      humanSeats: [0, 1, 2, 3, 4],
      prepare: async (_state, _seat, action) => ({ ok: true, action }),
      waits: () => true,
      onWait,
      onLateError,
    });
    match.submit(heuristicBot.decide(match.current(), { seed: 1 }));
    await vi.waitFor(() => expect(onWait).toHaveBeenCalled());
    const reason = "공정성 확인에 실패했어요.";
    match.halt(reason);
    await vi.waitFor(() =>
      expect(onLateError.mock.calls).toEqual([[0, reason, undefined]]),
    );
    expect(match.actionLog()).toEqual([]);
    expect(match.sending()).toBeNull();
  });

  it("잘못된 행동은 거절하고 상태를 바꾸지 않는다", () => {
    const match = new MightyLocalMatch({ rules, seed: 13 });
    const before = match.serialize();
    const result = match.submit({ type: "play", card: "SA" });
    expect(result.ok).toBe(false);
    expect(match.serialize()).toBe(before);
  });
});
