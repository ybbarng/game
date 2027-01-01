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

import { cryptoIdle } from "@/net/crypto-idle-fixture";
import { beforeSend, skipNextPageview } from "@/stats/analytics";
import { browserRelayStore, LocalConfirmRelay } from "../confirm-relay";
import { LocalLedger } from "../local-ledger";
import { markReal, resetSdTrack } from "../sd-track";
import { DEMO_NS, type Services } from "../services";
import { createDemoWallet, sitePolicy } from "../wallet";
import { StardrawApp } from "./StardrawApp";

// 2026-10-29 14:55 KST. 1회차 마감까지 한 시간
const START = 1793253300;

/** 연출을 100ms씩 감는 횟수의 상한(지금은 많아야 13번) */
const MAX_STEPS = 500;

/** 통계로 나간 이벤트 */
const sent: { name: string; data: unknown }[] = [];
/** 접수증 화면의 페이지 보기가 통계로 나가는지(나갈 것이면 참). 건너뛰기 표시는 지워진다 */
const receiptCounted = () =>
  beforeSend("event", { url: "/stardraw/mine" }) !== false;

/** 움직임 줄이기면 연출 없이 바로 서명하고 접수한다 */
function motion(reduce: boolean) {
  window.matchMedia = ((q: string) => ({
    matches: reduce && q.includes("prefers-reduced-motion"),
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  play.mockClear();
  localStorage.clear();
  sessionStorage.clear();
  sent.length = 0;
  skipNextPageview(0);
  (globalThis as { umami?: unknown }).umami = {
    track: (name: string, data: unknown) => sent.push({ name, data }),
  };
  // 하늘 판(캔버스)과 크기 관찰은 jsdom에 없어 그리지 않는다
  HTMLCanvasElement.prototype.getContext = () => null;
  window.scrollTo = () => {};
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  motion(true);
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
  resetSdTrack();
  delete (globalThis as { umami?: unknown }).umami;
});

type Page = "enter" | "now";

/** 예측 화면을 열고 별 여섯을 고른다. `accept`를 부르기 전에는 장부가 접수를 답하지 않는다 */
async function picked(page: Page = "enter", secondsLeft?: number) {
  const clock = new ManualClock();
  clock.advance(START * 1000);
  const ledger = new LocalLedger({
    clock,
    store: { load: () => null, save: () => {} },
    policy: sitePolicy(),
    bots: 0,
  });
  await ledger.settle();
  if (secondsLeft !== undefined) {
    const { now, times } = ledger.status();
    clock.advance((times.entryDeadline - now - secondsLeft) * 1000);
  }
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
  markReal(DEMO_NS);
  window.history.replaceState(null, "", `/stardraw/${page}`);
  const view = render(<StardrawApp page={page} />);
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "자동" }));
  });
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: /예측서 내기/ }));
  });
  return { view, clock, wallet, submit, accept };
}

/** 예측서를 내고, 장부가 접수를 답하기 직전에 멈춘다 */
async function submitting(page: Page = "enter") {
  const got = await picked(page);
  await waitFor(() => expect(got.submit).toHaveBeenCalledTimes(1));
  play.mockClear();
  sent.length = 0;
  return got;
}

/** 브라우저의 뒤로·앞으로 가기로 그 주소에 온다 */
const comeTo = (path: string) =>
  act(async () => {
    window.history.replaceState(null, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });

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

  it("연출이 있을 때도 신분증을 내고 떠나면 예측서는 남고, 소리와 화면 넘김은 없다", async () => {
    motion(false);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    // 마감이 가까우면 별이 하나씩 날아가지 않고 바로 용지를 낸다
    const { view, clock, wallet, submit, accept } = await picked("enter", 25);
    /** 서명·확인이 끝난 뒤에만 화면 연출 시계를 감으며 기다린다. 끝내 되지 않으면 무엇을 기다렸는지로 실패한다 */
    const until = async (what: string, done: () => boolean) => {
      for (let step = 0; step < MAX_STEPS; step++) {
        await act(cryptoIdle);
        if (done()) return;
        await act(() => vi.advanceTimersByTimeAsync(100));
      }
      throw new Error(`${what}을 기다렸지만 되지 않았다`);
    };
    const press = async (name: string) => {
      const button = () => view.queryByRole("button", { name });
      await until(
        `「${name}」 단추가 눌리는 것`,
        () => button()?.getAttribute("aria-disabled") === "false",
      );
      await act(async () => {
        fireEvent.keyDown(button() as HTMLElement, { key: "Enter" });
      });
    };
    await press("예측서 제출");
    await press("신분증 제출");
    await until("장부에 내는 것", () => submit.mock.calls.length > 0);
    play.mockClear();
    await comeTo("/stardraw");
    await act(async () => accept());
    // 떠난 뒤에도 신분증 연출의 남은 차례가 지나야 저장한다. 접수증의 서명·확인이 끝난 뒤에 시계를 감는다
    for (let s = 0; s < 10; s++)
      await act(async () => {
        await cryptoIdle();
        clock.advance(1000);
      });
    await act(cryptoIdle);
    expect(wallet.loadTickets()).toHaveLength(1);
    expect(play).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/stardraw");
  });
});

describe("예측서를 낸 순간은 통계로 보내지 않는다(docs/33 11-1)", () => {
  it("접수되어 넘어간 접수증은 세지 않는다", async () => {
    const { accept } = await submitting();
    await act(async () => accept());
    await waitFor(() =>
      expect(window.location.pathname).toBe("/stardraw/mine"),
    );
    expect(sent).toEqual([]);
    expect(receiptCounted()).toBe(false);
  });

  it("떠났다가 접수 전에 예측 화면으로 돌아와도, 접수되어 넘어간 접수증은 세지 않는다", async () => {
    const { accept } = await submitting();
    await comeTo("/stardraw");
    await comeTo("/stardraw/enter");
    await act(async () => accept());
    await waitFor(() =>
      expect(window.location.pathname).toBe("/stardraw/mine"),
    );
    expect(sent).toEqual([]);
    expect(receiptCounted()).toBe(false);
  });

  it("지금 회차 화면으로 돌아왔으면 그 자리가 접수증이 될 때 아무것도 보내지 않는다", async () => {
    const { view, accept } = await submitting("now");
    await comeTo("/stardraw");
    await comeTo("/stardraw/now");
    sent.length = 0;
    await act(async () => accept());
    await waitFor(() =>
      expect(view.queryByRole("button", { name: /예측서 내기/ })).toBeNull(),
    );
    expect(sent).toEqual([]);
    expect(window.location.pathname).toBe("/stardraw/now");
  });

  it("떠난 채로 접수됐으면, 나중에 연 접수증은 평소처럼 센다", async () => {
    const { wallet, accept } = await submitting();
    await comeTo("/stardraw");
    await act(async () => accept());
    await waitFor(() => expect(wallet.loadTickets()).toHaveLength(1));
    await comeTo("/stardraw/enter");
    await waitFor(() =>
      expect(window.location.pathname).toBe("/stardraw/mine"),
    );
    expect(sent).toEqual([{ name: "sd-view", data: { view: "receipt" } }]);
    expect(receiptCounted()).toBe(true);
  });
});
