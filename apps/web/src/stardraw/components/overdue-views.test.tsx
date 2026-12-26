// @vitest-environment jsdom
// 관측이 늦어질 때 화면마다 그린 결과(docs/36 11-80). 글을 고르는 규칙은 overdue.test.ts가 본다
import {
  acceptFrom,
  DRAND_DELAY,
  roundTimes,
  type Schedule,
  type Ticket,
  ticketId,
  toHex,
} from "@game/stardraw-core";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ledgerOf = vi.hoisted(() => ({ current: null as unknown }));
// 서버가 있는 운영 빌드처럼 돈다
vi.mock("../services", async (original) => ({
  ...(await original<typeof import("../services")>()),
  serverApi: () => "http://room.test/stardraw-api",
  useLedger: () => ledgerOf.current,
}));

import type { LedgerStatus } from "../local-ledger";
import { observed } from "../observed-fixture";
import { clockOf } from "../round-card";
import { DEMO_NS, type Services } from "../services";
import { DrawFor, DrawWait, RoundCard } from "./StardrawApp";
import { TicketView } from "./TicketView";
import { TimetableView } from "./TimetableView";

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
const services = {
  ns: DEMO_NS,
  ledger: {
    schedule: SCHEDULE,
    id: () => "ledger-1",
    record: () => undefined,
    closed: () => [],
  },
} as unknown as Services;

const drawAt = (round: number) =>
  roundTimes(SCHEDULE, round).closesAt + DRAND_DELAY;
/** 2회 접수가 열렸어야 할 때(1회 관측 1분이 끝나는 때) */
const OPENS = acceptFrom(SCHEDULE, 2);

/** 1회 관측 뒤(지금 2회 칸)의 장부 상태. 서버가 아는 기록은 `records`개 */
function statusAt(now: number, records = 0, checkedAt = now): LedgerStatus {
  const times = roundTimes(SCHEDULE, 2);
  return {
    round: 2,
    times,
    phase:
      records < 1 || now < OPENS
        ? "waiting"
        : now >= times.entryDeadline
          ? "closing"
          : "open",
    now,
    nextDrawAt: drawAt(records + 1),
    nextDrawRound: records + 1,
    checkedAt,
    entries: 0,
  };
}

beforeEach(() => {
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

describe("홈 회차 카드", () => {
  const card = (status: LedgerStatus) =>
    render(
      <RoundCard
        services={services}
        status={status}
        mine={[]}
        envelope={undefined}
        onEnter={() => {}}
        onReceipt={() => {}}
        onDraw={() => {}}
      />,
    ).container;

  it("늦어지면 두 문장과 단추만 있고, 아래 시각 줄은 없다", () => {
    const text = card(statusAt(OPENS)).textContent;
    expect(text).toBe(
      "시험 1회 관측이 늦어지고 있어요.관측이 끝나야 시험 2회를 예측할 수 있어요.관측지로 가기",
    );
  });

  it("서버에 묻지 못했으면 기록을 기다린다는 말만 한다", () => {
    const screen = card(statusAt(OPENS + 600, 0, OPENS - 600));
    expect(screen.textContent).toBe(
      "시험 1회 관측 기록을 기다리고 있어요.관측지로 가기",
    );
    expect(screen.querySelector("[data-round-note]")).toBeNull();
  });
});

describe("관측지가 닫힐 무렵에 온 기록(docs/36 11-81)", () => {
  /** 관측지가 닫히는 때(관측 7분 뒤) */
  const closes = drawAt(1) + 7 * 60;
  const screen = () =>
    document.querySelector("[data-room-phase]") ? "관측지" : "관측 다시 보기";
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  /** 관측 때부터 관측지에 있던 사람에게 `arrives`초에 기록이 온 화면. 돌려주는 함수로 시각을 옮긴다 */
  function watch(arrives: number) {
    vi.spyOn(globalThis, "fetch").mockImplementation(
      async () => new Response("{}", { status: 404 }),
    );
    const record = observed();
    const at = (now: number) => {
      const got = now >= arrives;
      const status = statusAt(now, got ? 1 : 0);
      return (
        <DrawFor
          services={
            {
              ...services,
              wallet: {
                loadKey: () => null,
                loadProof: () => null,
                watchedDraw: () => false,
              },
              ledger: {
                ...services.ledger,
                status: () => status,
                record: () => (got ? record : undefined),
              },
            } as unknown as Services
          }
          status={status}
          round={1}
          mine={[]}
          seen={got}
          onEnter={() => {}}
          onSkip={null}
        />
      );
    };
    vi.setSystemTime(drawAt(1) * 1000);
    const view = render(at(drawAt(1)));
    return (now: number) => {
      // 화면 안의 시계가 먼저 그때까지 온 뒤 장부 소식이 온다
      act(() => {
        vi.setSystemTime(now * 1000);
        vi.advanceTimersByTime(250);
      });
      view.rerender(at(now));
      return screen();
    };
  }

  it("늦게 시작한 연출을 보는 동안은 닫힐 때가 지나도 관측지에 남고, 다 보면 걷는다", () => {
    const to = watch(closes - 10);
    expect(to(closes - 10)).toBe("관측지");
    expect(to(closes + 30)).toBe("관측지");
    expect(to(closes + 60)).toBe("관측 다시 보기");
  });

  it("연출을 다 본 뒤면 닫힐 때 걷는다", () => {
    const to = watch(closes - 190);
    expect(to(closes - 190)).toBe("관측지");
    expect(to(closes - 1)).toBe("관측지");
    expect(to(closes)).toBe("관측 다시 보기");
  });
});

describe("관측을 기다리는 화면", () => {
  /** 하늘 아래의 알리는 상자(하늘 판도 누른 별 설명 상자를 따로 둔다) */
  const wait = (round: number, status: LedgerStatus) => {
    const { container } = render(
      <DrawWait
        services={services}
        status={status}
        round={round}
        ticket={undefined}
        onSkip={null}
      />,
    );
    return [...container.querySelectorAll("[data-live-box]")].at(-1);
  };

  it("관측 1분까지는 곧 별이 빛난다고 한다", () => {
    expect(wait(1, statusAt(OPENS - 1))?.textContent).toBe("곧 별이 빛납니다.");
  });

  it("늦어지면 늦어지는 것과 언제 예측할 수 있는지를 말한다", () => {
    expect(wait(1, statusAt(OPENS))?.textContent).toBe(
      "시험 1회 관측이 늦어지고 있습니다.관측이 끝나야 시험 2회를 예측할 수 있습니다.",
    );
  });

  it("서버에 묻지 못했으면 기록을 기다린다는 말만 한다", () => {
    const now = OPENS + 600;
    expect(wait(1, statusAt(now, 0, OPENS - 600))?.textContent).toBe(
      "시험 1회 관측 기록을 기다리고 있습니다.",
    );
  });

  it("앞 회차가 밀려 있으면 뒤 회차의 남은 시간을 세지 않는다", () => {
    const now = OPENS + 60;
    wait(2, statusAt(now));
    expect(document.body.textContent).not.toContain("관측까지");
    cleanup();
    // 1회 기록이 들어오면 다시 센다
    wait(2, statusAt(now, 1));
    expect(document.body.textContent).toContain(`관측 ${clockOf(drawAt(2))}`);
  });
});

describe("관측 시간표 막대", () => {
  const bars = (status: LedgerStatus) => {
    const { container } = render(
      <TimetableView services={services} status={status} />,
    );
    return (round: number) => {
      const row = container.querySelector(`[data-timetable-round="${round}"]`);
      return {
        label: row?.textContent?.includes("늦어지는 중"),
        progress:
          row?.querySelector<HTMLElement>("[data-timeline-progress]")?.style
            .width ?? null,
        now: row?.querySelector("[data-timeline-now]") !== null,
      };
    };
  };

  it("늦어지는 회차의 막대는 다 차고, 아직 열리지 않은 회차의 막대에는 지금 선이 없다", () => {
    const bar = bars(statusAt(OPENS + 300));
    expect(bar(1)).toEqual({ label: true, progress: "100%", now: false });
    expect(bar(2)).toEqual({ label: false, progress: null, now: false });
  });
});

describe("예측서 공유 페이지", () => {
  const ticket: Ticket = {
    v: 1,
    round: 1,
    numbers: [3, 11, 19, 27, 34, 40],
    pub: Uint8Array.from({ length: 65 }, (_, i) =>
      i === 0 ? 0x04 : (i * 37 + 11) & 0xff,
    ),
    nonce: 4_821_337,
    sig: {
      authenticatorData: new Uint8Array(37),
      clientDataJSON: new TextEncoder().encode("{}"),
      signature: new Uint8Array(70),
    },
  } as unknown as Ticket;

  /** 내가 낸 1회 예측서의 공유 주소를 열었을 때 예측서 위의 한 줄 */
  async function line(status: LedgerStatus) {
    ledgerOf.current = {
      services: {
        ...services,
        wallet: {
          loadTickets: () => [{ ticket, receivedAt: SCHEDULE.epoch + 60 }],
          openedRounds: () => new Set<number>(),
        },
      },
      status,
    };
    window.location.hash = `#1-${toHex(ticketId(ticket))}`;
    const { container } = render(<TicketView />);
    await waitFor(() =>
      expect(container.querySelector("[data-receipt]")).not.toBeNull(),
    );
    return container.querySelector("[role=status]")?.textContent ?? null;
  }

  it("관측 전에는 남은 시간을, 관측 1분에는 관측 중이라고, 그 뒤로는 늦어진다고 한다", async () => {
    expect(await line(statusAt(drawAt(1) - 1))).toBe("관측까지 1분");
    cleanup();
    expect(await line(statusAt(drawAt(1)))).toBe(
      "지금 시험 1회 관측 중이에요.",
    );
    cleanup();
    expect(await line(statusAt(OPENS))).toBe(
      "시험 1회 관측이 늦어지고 있어요.",
    );
  });

  it("서버에 기록이 있는데 파일만 아직 받지 못했으면 아무 말도 하지 않는다", async () => {
    expect(await line(statusAt(OPENS, 1))).toBeNull();
  });
});
