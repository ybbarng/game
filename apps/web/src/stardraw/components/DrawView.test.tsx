// @vitest-environment jsdom
import { ManualClock } from "@game/fair-play";
import type { Ticket } from "@game/stardraw-core";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const play = vi.hoisted(() => vi.fn());
vi.mock("@/game/sound", async (original) => ({
  ...(await original<typeof import("@/game/sound")>()),
  play,
}));

import { celebrationPlan, METEOR_MS } from "../celebrate";
import { FINALE_LEAD_MS, FX, finaleMs } from "../fx-timing";
import { observed } from "../observed-fixture";
import { drawOrder } from "../results";
import { planRoulette } from "../roulette";
import { DrawView } from "./DrawView";

let reduce = false;
beforeEach(() => {
  reduce = false;
  window.matchMedia = ((q: string) => ({
    matches: reduce && q.includes("reduce"),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

const record = observed();
const drawn = drawOrder(record).slice(0, 6);
const ascending = [...drawn].sort((a, b) => a - b);

/** 0에 시작한 관측에서 별 일곱이 다 뜬 때 */
const DRAWN_AT = planRoulette(drawOrder(record)).totalMs;

/** 별이 다 뜬 지 `ago`ms 뒤에 들어온 관측 화면(첫 장면부터 별이 다 떠 있다) */
function finishedShow(ago = 0, ticket?: Ticket) {
  const clock = new ManualClock();
  clock.advance(DRAWN_AT + ago);
  const view = render(
    <DrawView
      record={record}
      ticket={ticket}
      label="시험 1회"
      clock={clock}
      startedAt={0}
    />,
  );
  const balls = () =>
    [...view.container.querySelectorAll<HTMLElement>("[data-sort-ball]")].map(
      (el) => Number(el.dataset.sortBall),
    );
  const shining = () =>
    view.container.querySelectorAll(".sd-ball-shine").length;
  const wait = (ms: number) => act(() => clock.advance(ms));
  return { balls, shining, wait };
}

describe("관측 마무리: 작은 순으로 다시 놓고 하나씩 다시 빛낸다", () => {
  it("이 기록은 뽑힌 순서가 작은 순이 아니다(시험 전제)", () => {
    expect(drawn).not.toEqual(ascending);
  });

  it("별이 다 뜬 뒤 쉬었다가 작은 순으로 놓고, 그 순서로 한 번씩 빛난 뒤 멈춘다", () => {
    const { balls, shining, wait } = finishedShow();
    expect(balls()).toEqual(drawn);
    wait(FX.sortWait - 1);
    expect(balls()).toEqual(drawn);
    wait(1);
    expect(balls()).toEqual(ascending);
    expect(shining()).toBe(0);
    wait(FX.sortMove + FX.pause);
    // 첫 번째(가장 작은 번호) 공이 빛난다
    const first = document.querySelector(".sd-ball-shine");
    expect(
      first?.closest<HTMLElement>("[data-sort-ball]")?.dataset.sortBall,
    ).toBe(String(ascending[0]));
    // 여섯 공과 보너스까지 차례로, 끝나면 빛남이 걷힌다
    wait(FX.sortShine * 7 + FX.pause);
    expect(shining()).toBe(0);
    expect(balls()).toEqual(ascending);
  });

  it("움직임 줄이기면 처음부터 작은 순이고 다시 빛내기는 없다", () => {
    reduce = true;
    const { balls, shining, wait } = finishedShow();
    expect(balls()).toEqual(ascending);
    wait(FX.sortWait + FX.sortMove + FX.sortShine * 8);
    expect(shining()).toBe(0);
  });
});

describe("별이 다 뜬 뒤 실시간 관측에 들어오면 그때의 장면부터 보인다", () => {
  const ticket = { round: 1, numbers: [...record.numbers] } as Ticket;
  const END = finaleMs(7);
  const plan = celebrationPlan(1, record.numbers);
  const vibrate = vi.fn();
  beforeEach(() => {
    play.mockClear();
    vibrate.mockClear();
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value: vibrate,
    });
  });
  afterEach(() => {
    Reflect.deleteProperty(navigator, "vibrate");
  });
  /** 축하 연출의 별·선·별똥별·직인이 움직이기 시작하는 때(화면을 연 때부터 ms) */
  const delays = () =>
    [
      ...document.querySelectorAll<HTMLElement>(
        ".sd-cel-star, .sd-cel-line, .sd-cel-ring, .sd-cel-meteor, .sd-cel-stamp",
      ),
    ].map((el) => Number.parseFloat(el.style.animationDelay));

  it.each([
    ["움직임을 켠", false],
    ["움직임 줄이기를 켠", true],
  ])(
    "마무리와 축하까지 끝난 뒤면 %s 화면도 다 놓인 모습이고, 소리와 진동이 없다",
    (_, still) => {
      reduce = still;
      const { balls, shining, wait } = finishedShow(60_000, ticket);
      expect(balls()).toEqual(ascending);
      expect(document.querySelector("[data-win-seal]")).not.toBeNull();
      expect(Math.max(...delays())).toBeLessThan(-METEOR_MS);
      for (let i = 0; i < 10; i++) {
        wait(1_000);
        expect(shining()).toBe(0);
      }
      expect(play).not.toHaveBeenCalled();
      expect(vibrate).not.toHaveBeenCalled();
    },
  );

  it("마무리하는 중이면 남은 공부터 빛나고, 입상 소리는 마무리가 끝날 때 한 번 난다", () => {
    const { balls, shining, wait } = finishedShow(
      FINALE_LEAD_MS + 2 * FX.sortShine + 1,
      ticket,
    );
    expect(balls()).toEqual(ascending);
    expect(shining()).toBe(0);
    wait(FX.sortShine - 1);
    expect(
      document.querySelector<HTMLElement>(".sd-ball-shine")?.dataset.ball,
    ).toBe(String(ascending[3]));
    const wins = () => play.mock.calls.filter(([name]) => name === "starWin");
    wait(END - FINALE_LEAD_MS - 3 * FX.sortShine - 1);
    expect(wins()).toHaveLength(0);
    wait(1);
    expect(wins()).toHaveLength(1);
    // 이미 지난 공 셋은 소리도 나지 않고, 남은 넷만 한 번씩 난다
    expect(
      play.mock.calls.filter(([name]) => name === "starTick"),
    ).toHaveLength(4);
  });

  it("관측 도중에 화면을 꺼 두었다가 다 끝난 뒤 돌아오면 놓인 모습이고, 입상 소리만 한 번 난다", () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) =>
      frames.push(f),
    );
    vi.stubGlobal("cancelAnimationFrame", () => {});
    try {
      const { balls, shining, wait } = finishedShow(-1_000, ticket);
      play.mockClear();
      wait(60_000);
      act(() => frames.at(-1)?.(0));
      expect(balls()).toEqual(ascending);
      expect(Math.max(...delays())).toBeLessThan(-METEOR_MS);
      wait(10_000);
      expect(shining()).toBe(0);
      expect(play.mock.calls.filter(([name]) => name === "starWin")).toEqual([
        ["starWin", { star: { rank: 1 } }],
      ]);
      expect(play.mock.calls.map(([name]) => name)).not.toContain("starTick");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("축하 연출 중이면 그만큼 지난 장면부터고, 직인은 제때 찍히며 떨린다", () => {
    const { wait } = finishedShow(END + 500, ticket);
    expect(Math.min(...delays())).toBe((plan.starAt[0] as number) - 500);
    wait((plan.sealAt as number) + 350 - 500 - 1);
    expect(vibrate).not.toHaveBeenCalled();
    wait(1);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });
});

describe("입상 소리", () => {
  const ticket = { round: 1, numbers: [...record.numbers] } as Ticket;
  /** 바깥처럼 화면을 연 뒤 이 회차를 「본 회차」로 바꾸고 마무리까지 본다 */
  function watch(instant: boolean) {
    play.mockClear();
    const clock = new ManualClock();
    clock.advance(DRAWN_AT);
    const show = (seen: boolean) => (
      <DrawView
        record={record}
        ticket={ticket}
        label="시험 1회"
        clock={clock}
        startedAt={0}
        instant={seen}
      />
    );
    const view = render(show(instant));
    view.rerender(show(true));
    act(() => clock.advance(finaleMs(7)));
    return play.mock.calls.filter(([name]) => name === "starWin");
  }

  it("연출을 본 사람에게는 마무리 뒤에 한 번 난다", () => {
    expect(watch(false)).toEqual([["starWin", { star: { rank: 1 } }]]);
  });

  it("이미 본 회차를 결과부터 열면 나지 않는다", () => {
    expect(watch(true)).toEqual([]);
  });
});

describe("다시 빛내기: 공이 빛나는 그 순간 하늘의 같은 별도 빛난다(docs/36 11-72)", () => {
  const skyGlow = () =>
    document.querySelector<HTMLElement>("[data-sky]")?.dataset.skyGlow;
  /** 지금 빛나는 공 번호(보너스 공은 data-sort-ball 밖이라 data-ball로 읽는다) */
  const ballGlow = () =>
    document.querySelector<HTMLElement>(".sd-ball-shine")?.dataset.ball;

  it("정렬 전과 끝난 뒤에는 하늘에 빛나는 별이 없고, 빛나는 동안은 늘 공과 같은 별이다", () => {
    const { wait } = finishedShow();
    expect(skyGlow()).toBeUndefined();
    wait(FX.sortWait + FX.sortMove + FX.pause - 1);
    expect(skyGlow()).toBeUndefined();
    const seq = [...ascending, drawOrder(record)[6] as number];
    seq.forEach((n, i) => {
      wait(i === 0 ? 1 : FX.sortShine);
      expect(ballGlow()).toBe(String(n));
      expect(skyGlow()).toBe(String(n));
    });
    wait(FX.sortShine + FX.pause);
    expect(ballGlow()).toBeUndefined();
    expect(skyGlow()).toBeUndefined();
  });

  it("움직임 줄이기면 하늘 별도 빛나지 않는다", () => {
    reduce = true;
    const { wait } = finishedShow();
    for (let i = 0; i < 10; i++) {
      wait(FX.sortShine);
      expect(skyGlow()).toBeUndefined();
    }
  });
});
