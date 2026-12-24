// @vitest-environment jsdom
import { ManualClock } from "@game/fair-play";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const play = vi.hoisted(() => vi.fn());
vi.mock("@/game/sound", async (original) => ({
  ...(await original<typeof import("@/game/sound")>()),
  play,
}));

import { Checker, type CheckSession } from "../checks";
import type { ConfirmRelay } from "../confirm-relay";
import { LocalLedger } from "../local-ledger";
import { DEMO_NS, type Services } from "../services";
import { starOf } from "../sky";
import { sitePolicy } from "../wallet";
import { CheckLink } from "./CheckLink";

/** 하늘 판의 폭(jsdom은 크기를 재지 않는다) */
const SKY_WIDTH = 400;

beforeEach(() => {
  play.mockClear();
  localStorage.clear();
  HTMLCanvasElement.prototype.getContext = () => null;
  HTMLCanvasElement.prototype.getBoundingClientRect = () =>
    new DOMRect(0, 0, SKY_WIDTH, SKY_WIDTH);
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.matchMedia = ((q: string) => ({
    matches: q.includes("prefers-reduced-motion"),
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(HTMLCanvasElement.prototype, "getBoundingClientRect");
});

const STARS = [3, 17, 42];

/** 입상자가 보낸 별 셋을 모두 누르고, 판정을 저장하기 직전에 멈춘다. `answer`로 판정이 끝난다 */
async function pickedAll() {
  const clock = new ManualClock();
  let answer!: () => void;
  const stored = new Promise<void>((r) => {
    answer = r;
  });
  const checker = new Checker(
    { report: async () => {} } as unknown as ConfirmRelay,
    { list: async () => [], put: () => stored },
    clock,
    sitePolicy(),
  );
  const services = {
    ns: DEMO_NS,
    clock,
    checker,
    ledger: new LocalLedger({
      clock,
      store: { load: () => null, save: () => {} },
      policy: sitePolicy(),
      bots: 0,
    }),
  } as unknown as Services;
  const session = {
    key: "k",
    round: 1,
    rank: 1,
    ticketId: "00",
    status: "signed",
    stars: STARS,
    wrongTries: 0,
  } as unknown as CheckSession;
  const view = render(
    <CheckLink services={services} token="t" preset={session} />,
  );
  const sky = view.getByRole("img", { name: /^별 세 개 누르기/ });
  for (const n of STARS)
    await act(async () => {
      const { x, y } = starOf(n);
      fireEvent.click(sky, {
        clientX: x * SKY_WIDTH,
        clientY: y * SKY_WIDTH,
      });
    });
  expect(play.mock.calls).toEqual([["beep"], ["beep"], ["beep"]]);
  play.mockClear();
  return { view, session, answer };
}

describe("입상 확인: 별 세 개 판정", () => {
  it("맞으면 소리와 함께 확인됐다고 알린다", async () => {
    const { view, answer } = await pickedAll();
    await act(async () => answer());
    expect(play.mock.calls).toEqual([["starWin"]]);
    expect(view.container.querySelector("[data-verdict='ok']")).not.toBeNull();
  });

  it("셋째 별을 누르고 화면을 떠나면 판정은 남고 소리는 나지 않는다", async () => {
    const { view, session, answer } = await pickedAll();
    view.unmount();
    await act(async () => answer());
    expect(session.status).toBe("confirmed");
    expect(play).not.toHaveBeenCalled();
  });
});
