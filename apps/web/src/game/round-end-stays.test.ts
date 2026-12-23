// @vitest-environment jsdom
// 판 끝 결과 상자는 진행 중(`busy`)이면 그리지 않는다. 다른 자리가 「다음 판」을 누를 때마다 진행 중이 되면 상자를
// 떼었다 다시 붙여, 펴 둔 「이번 판 분석」이 닫히고 단추에 둔 초점이 사라진다
import { heartsNormalBot } from "@game/hearts-ai";
import { WINDOWS_RULES } from "@game/hearts-engine";
import { heuristicBot } from "@game/mighty-ai";
import { presetRules } from "@game/mighty-engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { heartsKit } from "@/hearts/kit";
import { useHearts } from "@/hearts/store";

import type { GameKit, KitBot } from "./kit";
import { LocalMatch } from "./local-match";
import { mightyKit } from "./mighty-kit";
import { useGame } from "./store";

// biome-ignore lint/suspicious/noExplicitAny: 게임마다 형이 달라 틀은 모양만 본다
type AnyKit = GameKit<any, any, any, any, any, any>;
// biome-ignore lint/suspicious/noExplicitAny: 게임마다 형이 다르다
type AnyBot = KitBot<any, any>;

/** 첫 판이 끝난 화면 */
function roundEndView(kit: AnyKit, rules: unknown, bot: AnyBot) {
  const match = new LocalMatch({ kit, rules, seed: 41, bot });
  // 내가 하는 행동은 한 판에 많아야 스무 번 남짓이다. 판이 끝나지 않으면 끝없이 도는 대신 실패한다
  for (let i = 0; i < 60; i++) {
    if (match.current().phase === "roundEnd") return match.current();
    match.submit(bot.decide(match.current(), { seed: i }));
  }
  throw new Error("첫 판이 끝나지 않았다");
}

/** 화면만 보내 주는 온라인 대국. `send`로 다음 장면을 보낸다 */
function remote(view: object) {
  let listener: (snapshot: unknown) => void = () => {};
  return {
    host: {
      current: () => view,
      drain: () => [],
      submit: () => ({ ok: true }),
      subscribe: (f: typeof listener) => {
        listener = f;
        return () => {};
      },
    } as never,
    /** 사건 없는 장면. 내가 「다음 판」을 눌렀으면 내가 고를 것이 없다 */
    send: () => listener({ view: { ...view, decision: null }, events: [] }),
  };
}

const CASES = [
  {
    game: "마이티",
    store: useGame,
    view: () =>
      roundEndView(
        mightyKit as AnyKit,
        presetRules("standard5"),
        heuristicBot as AnyBot,
      ),
  },
  {
    game: "하트",
    store: useHearts,
    view: () =>
      roundEndView(
        heartsKit as AnyKit,
        WINDOWS_RULES,
        heartsNormalBot as AnyBot,
      ),
  },
];

describe("판 끝 화면", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    useGame.getState().leave();
    useHearts.getState().leave();
    vi.useRealTimers();
  });

  for (const { game, store, view } of CASES)
    it(`${game}: 나와 다른 자리가 「다음 판」을 눌러도 진행 중이 되지 않는다`, () => {
      const { host, send } = remote(view());
      store.getState().attachOnline(host, []);
      const seen: boolean[] = [];
      const stop = store.subscribe((s) => seen.push(s.busy));
      send();
      send();
      vi.runAllTimers();
      stop();
      expect(store.getState().queue).toEqual([]);
      expect(seen.length).toBeGreaterThan(0);
      expect(seen).not.toContain(true);
    });
});
