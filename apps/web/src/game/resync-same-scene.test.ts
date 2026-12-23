// @vitest-environment jsdom
// 방장이 돌아와 같은 화면을 한 번 더 보내도, 앞사람의 걸음을 보이는 동안 내 차례에 누른 것을 받는다(repeated-scene.ts)
import { ManualClock } from "@game/fair-play/clock";
import { heartsNormalBot } from "@game/hearts-ai";
import { WINDOWS_RULES } from "@game/hearts-engine";
import { heuristicBot } from "@game/mighty-ai";
import { presetRules } from "@game/mighty-engine";
import { minhwatuBotFor } from "@game/minhwatu-ai";
import { STANDARD_RULES as MINHWATU } from "@game/minhwatu-engine";
import { nyrongppongBotFor } from "@game/nyrongppong-ai";
import { STANDARD_RULES as NYRONGPPONG } from "@game/nyrongppong-engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { heartsKit } from "@/hearts/kit";
import { canActHearts, useHearts } from "@/hearts/store";
import { minhwatuKit } from "@/minhwatu/kit";
import { useMinhwatu } from "@/minhwatu/store";
import { nyrongppongKit } from "@/nyrongppong/kit";
import { useNyrongppong } from "@/nyrongppong/store";

import type { Snapshot } from "./host";
import type { GameKit, KitBot } from "./kit";
import { LocalMatch } from "./local-match";
import { mightyKit } from "./mighty-kit";
import { canAct, useGame } from "./store";

// biome-ignore lint/suspicious/noExplicitAny: 게임마다 형이 달라 틀은 모양만 본다
type AnyKit = GameKit<any, any, any, any, any, any>;
// biome-ignore lint/suspicious/noExplicitAny: 게임마다 형이 다르다
type AnyBot = KitBot<any, any>;
// biome-ignore lint/suspicious/noExplicitAny: 게임마다 형이 다르다
type Scene = Snapshot<any, any>;

const minhwatuBot = minhwatuBotFor(0) as AnyBot;

/** 남이 카드를 내 내 차례가 된 걸음(`turn`), 그 앞 화면(`before`), 내가 둔 바로 다음 걸음(`after`) */
function myTurnAfterOther(kit: AnyKit, rules: unknown, bot: AnyBot) {
  const match = new LocalMatch({ kit, rules, seed: 41, bot });
  const scenes: Scene[] = [];
  match.subscribe((s) => scenes.push(s));
  let before = match.current();
  // 한 판에 내가 하는 행동은 스무 번 남짓이다. 찾지 못하면 끝없이 도는 대신 실패한다
  for (let i = 0; i < 40; i++) {
    match.submit(bot.decide(match.current(), { seed: i }));
    for (const turn of scenes.splice(0)) {
      const types = turn.events.map((e) => e.type);
      const mine = turn.view.decision?.kind === "play";
      if (mine && types.includes("played") && !types.includes("trickWon")) {
        match.submit(bot.decide(turn.view, { seed: i }));
        return { before, turn, after: scenes[0] as Scene };
      }
      before = turn.view;
    }
  }
  throw new Error("남이 내 내 차례가 되는 걸음이 없다");
}

/** 화면만 보내 주는 온라인 대국 */
function remote(view: unknown) {
  let listener: (snapshot: Scene) => void = () => {};
  const submit = vi.fn(() => ({ ok: true }) as const);
  return {
    submit,
    host: {
      seat: 0,
      current: () => view,
      drain: () => [],
      submit,
      subscribe: (f: typeof listener) => {
        listener = f;
        return () => {};
      },
    } as never,
    send: (scene: Scene) => listener(structuredClone(scene)),
    /** 방장이 돌아와 지금 화면을 사건 없이 다시 보낸다 */
    resend: (scene: Scene) =>
      listener(structuredClone({ view: scene.view, events: [] })),
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  useMinhwatu.getState().leave();
  useNyrongppong.getState().leave();
  useGame.getState().leave();
  useHearts.getState().leave();
  vi.useRealTimers();
});

describe("공용 저장소(민화투)", () => {
  const scenes = () =>
    myTurnAfterOther(minhwatuKit as AnyKit, MINHWATU, minhwatuBot);
  const attach = (before: unknown) => {
    const room = remote(before);
    useMinhwatu.getState().attachOnline(room.host, [], {
      game: "minhwatu",
      mode: "online",
      key: "room",
    });
    return room;
  };

  it("앞사람의 걸음을 보이는 동안 같은 화면이 다시 와도 누른 것을 받는다", () => {
    const { before, turn } = scenes();
    const { submit, send, resend } = attach(before);
    send(turn);
    resend(turn);
    const action = minhwatuBot.decide(turn.view, { seed: 1 });
    expect(useMinhwatu.getState().submit(action)).toEqual({ ok: true });
    expect(submit).toHaveBeenCalledWith(action);
  });

  it("보낸 행동의 결과를 기다리는 장면이 바뀌지 않는다", () => {
    const { before, turn } = scenes();
    const { send, resend } = attach(before);
    send(turn);
    // 화투 화면은 보낸 뒤 장면(`view`)이 바뀌면 잠금을 푼다(`useSentLock`)
    const shown = useMinhwatu.getState().view;
    resend(turn);
    vi.runAllTimers();
    expect(useMinhwatu.getState().view).toBe(shown);
  });

  it("줄에서 기다리는 화면이 다시 와도 한 번만 보인다", () => {
    const { before, turn, after } = scenes();
    const { send, resend } = attach(before);
    const { seq } = useMinhwatu.getState();
    send(turn);
    send(after);
    resend(after);
    vi.runAllTimers();
    expect(useMinhwatu.getState().view).toEqual(after.view);
    expect(useMinhwatu.getState().seq).toBe(seq + 2);
  });

  it("다시 온 화면이 다르면 차례로 보인다", () => {
    const { before, turn } = scenes();
    const { resend } = attach(before);
    resend(turn);
    vi.runAllTimers();
    expect(useMinhwatu.getState().view).toEqual(turn.view);
  });
});

describe("저장소가 따로 있는 게임", () => {
  it("마이티: 앞사람의 카드를 보이는 동안 같은 화면이 다시 와도 손패가 잠기지 않는다", () => {
    const { before, turn } = myTurnAfterOther(
      mightyKit as AnyKit,
      presetRules("standard5"),
      heuristicBot as AnyBot,
    );
    const { host, send, resend } = remote(before);
    useGame.getState().attachOnline(host, []);
    send(turn);
    expect(canAct(useGame.getState())).toBe(true);
    resend(turn);
    expect(canAct(useGame.getState())).toBe(true);
  });

  it("하트: 앞사람의 카드를 보이는 동안 같은 화면이 다시 와도 손패가 잠기지 않는다", () => {
    const { before, turn } = myTurnAfterOther(
      heartsKit as AnyKit,
      WINDOWS_RULES,
      heartsNormalBot as AnyBot,
    );
    const { host, send, resend } = remote(before);
    useHearts.getState().attachOnline(host, []);
    send(turn);
    expect(canActHearts(useHearts.getState())).toBe(true);
    resend(turn);
    expect(canActHearts(useHearts.getState())).toBe(true);
  });
});

/** 나이롱뽕에서 내가 뽕할 수 있는 화면과 그때의 대국 */
function myCall() {
  const clock = new ManualClock();
  const bot = nyrongppongBotFor(0);
  for (let seed = 1; seed < 40; seed++) {
    const match = new LocalMatch({
      kit: nyrongppongKit,
      rules: NYRONGPPONG,
      seed,
      bot,
      clock,
    });
    for (let i = 0; i < 30 && !match.current().result; i++) {
      const view = match.current();
      if (view.decision?.kind === "call") return { clock, match, view };
      match.submit(bot.decide(view, { seed: i }));
    }
    match.dispose();
  }
  throw new Error("내가 뽕할 수 있는 화면이 없다");
}

it("나이롱뽕: 새로고침한 방장이 같은 화면을 보내면 외칠 시간을 그때부터 다시 센다", () => {
  const { clock, match, view } = myCall();
  const { host, resend } = remote(view);
  useNyrongppong.getState().attachOnline(host, [], {
    game: "nyrongppong",
    mode: "online",
    key: "room",
  });
  const left = () => {
    const s = useNyrongppong.getState();
    return (s.view?.call?.left ?? 0) - (Date.now() - s.viewAt);
  };
  const window = view.call?.left ?? 0;
  const pass = (ms: number) => {
    vi.advanceTimersByTime(ms);
    clock.advance(ms);
  };
  pass(window - 500);
  expect(left()).toBe(500);
  const { log } = match.save();
  const state = match.rawState();
  match.dispose();
  // 새로고침한 방장은 그 차례의 시간을 처음부터 다시 잰다
  const back = new LocalMatch({
    kit: nyrongppongKit,
    rules: NYRONGPPONG,
    seed: 1,
    bot: nyrongppongBotFor(0),
    clock,
    resume: { state, log, rng: 1 },
  });
  const shown = useNyrongppong.getState().view;
  resend({ view: back.current(), events: [] });
  expect(useNyrongppong.getState().view).toBe(shown);
  expect(left()).toBe(window);
  pass(window - 1);
  expect(back.current().call).toEqual(view.call);
  expect(left()).toBe(1);
  back.dispose();
});
