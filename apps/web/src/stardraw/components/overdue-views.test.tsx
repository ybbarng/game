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

const play = vi.hoisted(() => vi.fn());
vi.mock("@/game/sound", async (original) => ({
  ...(await original<typeof import("@/game/sound")>()),
  play,
}));
const ledgerOf = vi.hoisted(() => ({ current: null as unknown }));
// 서버가 있는 운영 빌드처럼 돈다
vi.mock("../services", async (original) => ({
  ...(await original<typeof import("../services")>()),
  serverApi: () => "http://room.test/stardraw-api",
  useLedger: () => ledgerOf.current,
}));

import { FINALE_LEAD_MS, FX, finaleMs } from "../fx-timing";
import type { LedgerStatus } from "../local-ledger";
import { observed } from "../observed-fixture";
import { drawOrder } from "../results";
import { LIVE_LEAD_MS, planRoulette } from "../roulette";
import { clockOf } from "../round-card";
import { DEMO_NS, type Services } from "../services";
import type { MyTicket } from "../wallet";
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

describe("관측지가 닫힐 때(docs/36 11-81)", () => {
  /** 관측지가 닫히는 때(관측 7분 뒤) */
  const closes = drawAt(1) + 7 * 60;
  const screen = () =>
    document.querySelector("[data-room-phase]")
      ? "관측지"
      : document.querySelector("[data-draw-wait]")
        ? "관측을 기다리는 화면"
        : "관측 다시 보기";
  const notice = () =>
    document.querySelector("[data-room-closed]")?.textContent ?? null;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  /**
   * `from`초(기본은 관측 때)에 연 화면에 `arrives`초에 기록이 온다. 서버는 닫을 때가 되면 닫혔다고 알린다
   * (`tells`가 거짓이면 연결이 끊겨 알림이 오지 않는다)
   */
  function watch(arrives: number, { from = drawAt(1), tells = true } = {}) {
    let tell: (e: object) => void = () => {};
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (!String(input).endsWith("/events"))
        return new Response("{}", { status: 404 });
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          tell = (e) =>
            c.enqueue(
              new TextEncoder().encode(`data: ${JSON.stringify(e)}\n\n`),
            );
        },
      });
      return new Response(body, { status: 200 });
    });
    const onEnter = vi.fn();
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
          onEnter={onEnter}
          onSkip={null}
        />
      );
    };
    vi.setSystemTime(from * 1000);
    const view = render(at(from));
    let told = !tells;
    const to = async (now: number) => {
      // 화면 안의 시계가 먼저 그때까지 온 뒤 장부 소식이 온다
      act(() => {
        vi.setSystemTime(now * 1000);
        vi.advanceTimersByTime(250);
      });
      view.rerender(at(now));
      if (now < closes || told) return screen();
      told = true;
      await act(async () => {
        tell({ type: "closed" });
        await new Promise((r) => setTimeout(r, 0));
      });
      return screen();
    };
    return { to, onEnter };
  }
  /** 알림이 뜬 때부터 접수처로 옮길 때까지 1초마다 보인 초읽기 */
  async function countdown(
    { to, onEnter }: ReturnType<typeof watch>,
    from: number,
  ) {
    const said: string[] = [];
    for (let now = from; now < from + 60 && !onEnter.mock.calls.length; now++) {
      expect(await to(now)).toBe("관측지");
      const left = notice()?.match(/(\d+)초 뒤 접수처로/)?.[1];
      if (left) said.push(left);
    }
    return said;
  }

  it("늦게 시작한 연출을 보는 동안 닫히면, 다 본 뒤에 알리고 초읽기가 끝나면 접수처로 옮긴다", async () => {
    const room = watch(closes - 10);
    await room.to(closes - 11);
    expect(await room.to(closes - 10)).toBe("관측지");
    expect(await room.to(closes + 30)).toBe("관측지");
    expect(notice()).toBeNull();
    expect(await countdown(room, closes + 31)).toEqual([
      "5",
      "4",
      "3",
      "2",
      "1",
      "0",
    ]);
    expect(room.onEnter).toHaveBeenCalledTimes(1);
  });

  it("연출을 다 본 뒤에 닫혀도 초읽기가 끝날 때까지 알림이 보인다", async () => {
    const room = watch(closes - 190);
    await room.to(closes - 191);
    expect(await room.to(closes - 190)).toBe("관측지");
    expect(await room.to(closes - 1)).toBe("관측지");
    expect(notice()).toBeNull();
    expect(await countdown(room, closes)).toEqual([
      "5",
      "4",
      "3",
      "2",
      "1",
      "0",
    ]);
    expect(room.onEnter).toHaveBeenCalledTimes(1);
  });

  it("연결이 끊겨 닫혔다는 소식을 못 들어도 관측지에 오래 남지 않는다", async () => {
    const room = watch(drawAt(1) + 5, { tells: false });
    expect(await room.to(closes - 1)).toBe("관측지");
    // 초읽기 5초에 여유 4초
    expect(await room.to(closes + 8)).toBe("관측지");
    expect(await room.to(closes + 9)).toBe("관측 다시 보기");
  });

  it("닫힌 뒤에 들어온 사람에게는 관측지를 보이지 않는다", () => {
    watch(drawAt(1) + 5, { from: closes + 1 });
    expect(screen()).toBe("관측 다시 보기");
  });

  it("닫힐 때까지 기록이 오지 않았으면 관측을 기다리는 화면으로 잇는다", async () => {
    const room = watch(closes + 600);
    expect(await room.to(closes - 1)).toBe("관측지");
    expect(await room.to(closes)).toBe("관측을 기다리는 화면");
    expect(room.onEnter).not.toHaveBeenCalled();
  });
});

describe("끝난 관측지를 여는 사람(docs/36 11-82)", () => {
  const record = observed();
  const drawn = drawOrder(record).slice(0, 6);
  const ascending = [...drawn].sort((a, b) => a - b);
  const balls = () =>
    [...document.querySelectorAll<HTMLElement>("[data-sort-ball]")].map((el) =>
      Number(el.dataset.sortBall),
    );
  const inRoom = () => document.querySelector("[data-room-phase]") !== null;
  beforeEach(() => {
    play.mockClear();
    vi.useFakeTimers();
    vi.spyOn(globalThis, "fetch").mockImplementation(
      async () => new Response("{}", { status: 404 }),
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  /** 1등으로 맞힌 1회 예측서 */
  const mine = [
    { ticket: { round: 1, numbers: [...record.numbers] } as Ticket },
  ] as MyTicket[];
  const wins = () => play.mock.calls.filter(([name]) => name === "starWin");
  /** 관측을 처음부터 다 볼 때까지 */
  const watchAll = () =>
    act(() => {
      vi.setSystemTime(Date.now() + planRoulette(drawOrder(record)).totalMs);
      vi.advanceTimersByTime(20);
    });
  /** `now`초에 연 `round`회 화면. 그 회차까지 기록이 나왔다 */
  function screenAt(now: number, round: number, seen: boolean) {
    vi.setSystemTime(now * 1000);
    const status = statusAt(now, round);
    return (
      <DrawFor
        services={
          {
            ...services,
            wallet: {
              loadKey: () => null,
              loadProof: () => null,
              watchedDraw: () => false,
              markWatchedDraw: () => {},
            },
            ledger: {
              ...services.ledger,
              status: () => status,
              record: (n: number) => ({ ...record, round: n }),
            },
          } as unknown as Services
        }
        status={status}
        round={round}
        mine={mine}
        seen={seen}
        onEnter={() => {}}
        onSkip={null}
      />
    );
  }
  /** 관측 3분 뒤 결과가 나온 1회를 연다. `seen`이면 이 기기에서 이미 본 회차다 */
  const open = (seen: boolean) => render(screenAt(drawAt(1) + 180, 1, seen));

  it("처음 여는 사람은 관측을 다 보고 관측지로 옮겨, 마무리를 이어 보고 입상 소리를 한 번 듣는다", () => {
    open(false);
    expect(inRoom()).toBe(false);
    watchAll();
    expect(inRoom()).toBe(true);
    expect(balls()).toEqual(drawn);
    act(() => {
      vi.advanceTimersByTime(FINALE_LEAD_MS + FX.sortShine / 2);
    });
    expect(balls()).toEqual(ascending);
    expect(document.querySelectorAll(".sd-ball-shine")).toHaveLength(1);
    expect(wins()).toEqual([]);
    act(() => {
      vi.advanceTimersByTime(finaleMs(7));
    });
    expect(wins()).toEqual([["starWin", { star: { rank: 1 } }]]);
  });

  it("한 회차를 다 본 뒤 다음 회차로 바꾸면 그 회차의 관측을 처음부터 본다", () => {
    const view = open(false);
    watchAll();
    expect(balls()).toEqual(drawn);
    // 2회 연출이 막 시작한 때
    view.rerender(screenAt(drawAt(2) + LIVE_LEAD_MS / 1000, 2, false));
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(inRoom()).toBe(true);
    expect(balls()).toEqual([]);
  });

  it("이미 본 사람은 관측지에서 다 놓인 모습부터 본다", () => {
    open(true);
    expect(inRoom()).toBe(true);
    expect(balls()).toEqual(ascending);
    act(() => {
      vi.advanceTimersByTime(FINALE_LEAD_MS + FX.sortShine / 2);
    });
    expect(document.querySelectorAll(".sd-ball-shine")).toHaveLength(0);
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
