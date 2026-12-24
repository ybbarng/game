// @vitest-environment jsdom
import { ManualClock } from "@game/fair-play";
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const play = vi.hoisted(() => vi.fn());
vi.mock("@/game/sound", async (original) => ({
  ...(await original<typeof import("@/game/sound")>()),
  play,
}));
const ledgerOf = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("../services", async (original) => ({
  ...(await original<typeof import("../services")>()),
  useLedger: () => ledgerOf.current,
}));

import { browserRelayStore, LocalConfirmRelay } from "../confirm-relay";
import { LocalLedger } from "../local-ledger";
import { DEMO_NS, type Services } from "../services";
import { createDemoWallet, sitePolicy } from "../wallet";
import { StardrawApp } from "./StardrawApp";

// 2026-10-29 14:55 KST. 1회차 마감까지 한 시간
const START = 1793253300;

beforeEach(() => {
  play.mockClear();
  localStorage.clear();
  sessionStorage.clear();
  // 하늘 판(캔버스)과 크기 관찰은 jsdom에 없어 그리지 않는다
  HTMLCanvasElement.prototype.getContext = () => null;
  window.scrollTo = () => {};
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  // 움직임 줄이기: 연출 없이 바로 서명하고 접수한다
  window.matchMedia = ((q: string) => ({
    matches: q.includes("prefers-reduced-motion"),
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

/** 예측서를 내고, 장부가 접수를 답하기 직전에 멈춘다. `accept`로 접수가 끝난다 */
async function submitting() {
  const clock = new ManualClock();
  clock.advance(START * 1000);
  const ledger = new LocalLedger({
    clock,
    store: { load: () => null, save: () => {} },
    policy: sitePolicy(),
    bots: 0,
  });
  await ledger.settle();
  const wallet = createDemoWallet(
    DEMO_NS,
    async () => true,
    () => ledger.id(),
    () => clock.now(),
  );
  await wallet.createPasskey();
  let accept!: () => void;
  const answered = new Promise<void>((r) => {
    accept = r;
  });
  const real = ledger.submit.bind(ledger);
  const submit = vi.spyOn(ledger, "submit").mockImplementation(async (t, r) => {
    const got = await real(t, r);
    await answered;
    return got;
  });
  const services = {
    ns: DEMO_NS,
    clock,
    ledger,
    practice: ledger,
    wallet,
    relay: new LocalConfirmRelay(clock, browserRelayStore()),
  } as unknown as Services;
  ledgerOf.current = {
    services,
    status: ledger.status(),
    version: 1,
    refresh: async () => {},
    reset: async () => {},
  };
  window.history.replaceState(null, "", "/stardraw/enter");
  const view = render(<StardrawApp page="enter" />);
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "자동" }));
  });
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: /예측서 내기/ }));
  });
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
  play.mockClear();
  return { view, wallet, accept };
}

describe("예측서 접수", () => {
  it("접수되면 예측서를 남기고, 소리와 함께 접수증으로 넘어간다", async () => {
    const { wallet, accept } = await submitting();
    await act(async () => accept());
    await waitFor(() => expect(wallet.loadTickets()).toHaveLength(1));
    expect(play.mock.calls).toEqual([["starBall"]]);
    expect(window.location.pathname).toBe("/stardraw/mine");
  });

  it("접수를 기다리다 첫 화면으로 떠나도 예측서는 남고, 소리와 화면 넘김은 없다", async () => {
    const { view, wallet, accept } = await submitting();
    await act(async () => {
      fireEvent.click(
        view.container.querySelector("[data-tab='home']") as HTMLElement,
      );
    });
    expect(window.location.pathname).toBe("/stardraw");
    await act(async () => accept());
    await waitFor(() => expect(wallet.loadTickets()).toHaveLength(1));
    expect(play).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/stardraw");
  });
});
