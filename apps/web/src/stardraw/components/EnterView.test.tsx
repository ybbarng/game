// @vitest-environment jsdom
import { ManualClock } from "@game/fair-play";
import { acceptFrom, roundTimes, type Schedule } from "@game/stardraw-core";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const play = vi.hoisted(() => vi.fn());
vi.mock("@/game/sound", async (original) => ({
  ...(await original<typeof import("@/game/sound")>()),
  play,
}));

import { saveDraft } from "../draft-paper";
import type { LedgerStatus } from "../local-ledger";
import { DEMO_NS, type Services } from "../services";
import type { KeyInfo } from "../wallet";
import { EnterView } from "./EnterView";

const SCHEDULE: Schedule = {
  epoch: 1_800_000_000,
  entries: [
    {
      fromRound: 1,
      length: 1200,
      closeMargin: 5,
      powTarget: 0xffffffff,
      registerPowTarget: 0xffffffff,
      phase: "trial",
    },
  ],
};
const LEDGER = "ledger-1";
const STARS = [3, 11, 27, 40];

const key: KeyInfo = {
  kind: "passkey",
  pub: Uint8Array.from({ length: 65 }, (_, i) =>
    i === 0 ? 0x04 : (i * 37 + 11) & 0xff,
  ),
  credentialId: new Uint8Array([1, 2, 3]),
} as KeyInfo;

beforeEach(() => {
  play.mockClear();
  localStorage.clear();
  // 하늘 판(캔버스)과 크기 관찰은 jsdom에 없어 그리지 않는다
  HTMLCanvasElement.prototype.getContext = () => null;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.matchMedia = ((q: string) => ({
    matches: false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

/** 담아 둔 별이 있는 예측 화면을 열고 「불러오기」를 누른다 */
async function restoring() {
  const clock = new ManualClock();
  const times = roundTimes(SCHEDULE, 1);
  const status: LedgerStatus = {
    round: 1,
    times,
    phase: "open",
    now: SCHEDULE.epoch + 60,
    nextDrawAt: times.closesAt,
    nextDrawRound: 1,
    checkedAt: 0,
    entries: 0,
  };
  const services = {
    ns: DEMO_NS,
    clock,
    ledger: {
      schedule: SCHEDULE,
      id: () => LEDGER,
      status: () => status,
      record: () => undefined,
      qualInfo: async () => null,
    },
    wallet: { loadKey: () => key },
  } as unknown as Services;
  saveDraft(DEMO_NS, { ledger: LEDGER, round: 1, numbers: STARS });
  const view = render(
    <EnterView
      services={services}
      status={status}
      onSubmitted={() => {}}
      onBack={() => {}}
    />,
  );
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "불러오기" }));
  });
  return { view, clock };
}

describe("앞 회차 관측을 기다리는 예측 화면", () => {
  /** 2회 접수 시각에서 `seconds`초 뒤, 1회 기록이 아직 없다. 서버에는 `asked`초에 마지막으로 물었다 */
  function waiting(seconds: number, asked = seconds) {
    const opens = acceptFrom(SCHEDULE, 2);
    const statusAt = (s: number): LedgerStatus => ({
      round: 2,
      times: roundTimes(SCHEDULE, 2),
      phase: "waiting",
      now: opens + s,
      nextDrawAt: roundTimes(SCHEDULE, 1).closesAt,
      nextDrawRound: 1,
      checkedAt: opens + (s === seconds ? asked : s),
      entries: 0,
    });
    let status = statusAt(seconds);
    const onWatchDraw = vi.fn();
    const services = {
      ns: DEMO_NS,
      clock: new ManualClock(),
      ledger: {
        schedule: SCHEDULE,
        id: () => LEDGER,
        status: () => status,
        record: () => undefined,
        qualInfo: async () => null,
      },
      wallet: { loadKey: () => key },
    } as unknown as Services;
    const enter = () => (
      <EnterView
        services={services}
        status={status}
        onSubmitted={() => {}}
        onBack={() => {}}
        onWatchDraw={onWatchDraw}
      />
    );
    const view = render(enter());
    /** 2회 접수 시각에서 `to`초 뒤까지 1초씩 흐른다 */
    const pass = (to: number) => {
      for (let s = seconds + 1; s <= to; s++) {
        status = statusAt(s);
        view.rerender(enter());
      }
    };
    return { screen: view.container, onWatchDraw, pass };
  }

  it("관측 1분 안이면 마감 안내를 보이고 5초 뒤 그 회차 관측지로 한 번 옮긴다", () => {
    const { screen, onWatchDraw, pass } = waiting(-30);
    expect(screen.textContent).toContain("예측이 마감되었습니다.");
    expect(screen.querySelector("[data-enter-overdue]")).toBeNull();
    pass(-26);
    expect(onWatchDraw).not.toHaveBeenCalled();
    pass(-20);
    expect(onWatchDraw.mock.calls).toEqual([[1]]);
  });

  it("1분이 지나면 옮기지 않고, 늦어지는 것과 언제 예측할 수 있는지만 말한다", () => {
    const { screen, onWatchDraw, pass } = waiting(0);
    expect(screen.querySelector("[data-enter-overdue]")?.textContent).toBe(
      "시험 1회 관측이 늦어지고 있습니다.관측이 끝나야 시험 2회를 예측할 수 있습니다.",
    );
    expect(screen.textContent).not.toContain("마감되었습니다");
    pass(10);
    expect(onWatchDraw).not.toHaveBeenCalled();
  });

  it("서버에 묻지 못했으면 기록을 기다린다는 말만 한다", () => {
    const { screen } = waiting(600, -600);
    expect(screen.querySelector("[data-enter-overdue]")?.textContent).toBe(
      "시험 1회 관측 기록을 기다리고 있습니다.",
    );
  });
});

describe("담아 둔 별 불러오기", () => {
  it("별을 하나씩 소리와 함께 다시 놓는다", async () => {
    const { clock } = await restoring();
    act(() => clock.advance(399));
    expect(play).not.toHaveBeenCalled();
    act(() => clock.advance(1));
    expect(play.mock.calls).toEqual([["beep"]]);
    act(() => clock.advance(380 * (STARS.length - 1)));
    expect(play).toHaveBeenCalledTimes(STARS.length);
  });

  it("다시 놓는 사이 화면을 떠나면 남은 별의 소리가 나지 않는다", async () => {
    const { view, clock } = await restoring();
    act(() => clock.advance(400));
    view.unmount();
    clock.advance(380 * STARS.length);
    expect(play).toHaveBeenCalledTimes(1);
  });
});
