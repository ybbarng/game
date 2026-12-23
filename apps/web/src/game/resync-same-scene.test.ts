// @vitest-environment jsdom
// 방장이 새로고침하면 참가자에게 지금 화면을 한 번 더 보낸다. 앞사람이 낸 걸음을 보이는 동안 그 화면이 줄에 서면,
// 화면은 내 차례인데 누른 것을 말없이 버린다
import { minhwatuBotFor } from "@game/minhwatu-ai";
import {
  type GameEvent,
  type MinhwatuView,
  STANDARD_RULES,
} from "@game/minhwatu-engine";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { minhwatuKit } from "@/minhwatu/kit";
import { useMinhwatu } from "@/minhwatu/store";

import type { Snapshot } from "./host";
import { LocalMatch } from "./local-match";

type Scene = Snapshot<MinhwatuView, GameEvent>;

const bot = minhwatuBotFor(0);
const STATS = { game: "minhwatu", mode: "online", key: "room" } as const;

/** 남이 두어 내 차례가 된 걸음과 그 앞 화면 */
function myTurnAfterOther(): { before: MinhwatuView; scene: Scene } {
  const match = new LocalMatch({
    kit: minhwatuKit,
    rules: STANDARD_RULES,
    seed: 41,
    bot,
  });
  const scenes: Scene[] = [];
  match.subscribe((s) => scenes.push(s));
  let before = match.current();
  // 한 판에 내가 하는 행동은 스무 번 남짓이다. 찾지 못하면 끝없이 도는 대신 실패한다
  for (let i = 0; i < 40; i++) {
    match.submit(bot.decide(match.current(), { seed: i }));
    for (const scene of scenes.splice(0)) {
      const other = scene.events.some(
        (e) => e.type === "played" && e.seat !== match.seat,
      );
      if (other && scene.view.decision?.kind === "play")
        return { before, scene };
      before = scene.view;
    }
  }
  throw new Error("남이 두어 내 차례가 되는 걸음이 없다");
}

/** 화면만 보내 주는 온라인 대국 */
function remote(view: MinhwatuView) {
  let listener: (snapshot: Scene) => void = () => {};
  const submit = vi.fn(() => ({ ok: true }) as const);
  return {
    submit,
    host: {
      seat: view.seat,
      current: () => view,
      drain: () => [],
      submit,
      subscribe: (f: typeof listener) => {
        listener = f;
        return () => {};
      },
    },
    send: (scene: Scene) => listener(structuredClone(scene)),
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  useMinhwatu.getState().leave();
  vi.useRealTimers();
});

it("앞사람의 걸음을 보이는 동안 같은 화면이 다시 와도 내 차례에 누른 것을 받는다", () => {
  const { before, scene } = myTurnAfterOther();
  const { host, submit, send } = remote(before);
  useMinhwatu.getState().attachOnline(host, [], STATS);
  send(scene);
  send({ view: scene.view, events: [] });
  expect(useMinhwatu.getState().view?.decision?.kind).toBe("play");
  const action = bot.decide(scene.view, { seed: 1 });
  expect(useMinhwatu.getState().submit(action)).toEqual({ ok: true });
  expect(submit).toHaveBeenCalledWith(action);
});

it("같은 화면이 다시 와도 보낸 행동의 결과를 기다리는 장면이 바뀌지 않는다", () => {
  const { before, scene } = myTurnAfterOther();
  const { host, send } = remote(before);
  useMinhwatu.getState().attachOnline(host, [], STATS);
  send(scene);
  // 화투 화면은 보낸 뒤 장면(`view`)이 바뀌면 잠금을 푼다(`useSentLock`)
  const shown = useMinhwatu.getState().view;
  send({ view: scene.view, events: [] });
  vi.runAllTimers();
  expect(useMinhwatu.getState().view).toBe(shown);
});

it("다시 온 화면이 다르면 차례로 보인다", () => {
  const { before, scene } = myTurnAfterOther();
  const { host, send } = remote(before);
  useMinhwatu.getState().attachOnline(host, [], STATS);
  send({ view: scene.view, events: [] });
  vi.runAllTimers();
  expect(useMinhwatu.getState().view).toEqual(scene.view);
});
