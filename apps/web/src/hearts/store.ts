import { realClock } from "@game/fair-play";
import {
  type Action,
  type CompletedTrick,
  type GameEvent,
  type HeartsRules,
  type PlayerView,
  QUEEN_OF_SPADES,
} from "@game/hearts-engine";
import type { Card } from "@game/mighty-engine";
import { create } from "zustand";
import { workerBotOption } from "@/game/bot-runner";
import type { DealTiming } from "@/game/cues";
import type { MatchHost, Snapshot, SubmitResult } from "@/game/host";
import { LocalMatch, type SavedMatch } from "@/game/local-match";
import { browserPace } from "@/game/pace";
import { isRepeatedScene } from "@/game/repeated-scene";
import { savedMatchSlot } from "@/game/saved-slot";
import { useSettings } from "@/game/settings";
import { play as playCue } from "@/game/sound";
import { dealPlan, prefersReducedMotion, SHUFFLE_MS } from "@/game/timing";
import type { HostLeft } from "@/net/audit-text";
import { useFairBar } from "@/net/fair-bar";
import {
  ArchiveRecorder,
  type ArchiveTarget,
  soloArchive,
} from "@/review/recorder";
import { StatsRecorder, type StatsTarget } from "@/stats/recorder";
import { track } from "@/stats/track";

import { heartsBotFor } from "./bots";
import { heartsCuesFor } from "./cues";
import { heartsKit } from "./kit";
import { useHeartsSettings } from "./settings";

export type HeartsSnapshot = Snapshot<PlayerView, GameEvent>;
export type HeartsHost = MatchHost<PlayerView, Action, GameEvent> & {
  drain(): HeartsSnapshot[];
};
export type HeartsLocalMatch = LocalMatch<
  HeartsRules,
  import("@game/hearts-engine").MatchState,
  PlayerView,
  Action,
  GameEvent,
  Card[][]
>;
export type HeartsSaved = SavedMatch<HeartsRules, Action, Card[][]>;

import { HEARTS_DEAL_PATTERN } from "./timing";

export { HEARTS_DEAL_PATTERN };

/** 이벤트마다 화면이 머무는 시간(ms) */
const EVENT_DELAY: Partial<Record<GameEvent["type"], number>> = {
  roundStarted: 300,
  dealt: 700,
  passChosen: 250,
  // 받은 카드를 볼 시간
  passed: 1600,
  played: 600,
  heartsBroken: 900,
  roundScored: 300,
};
const TRICK_HOLD = 1000;
const TRICK_COLLECT = 380;

const slot = savedMatchSlot<HeartsSaved>("hearts-save");
const saveHearts = slot.save;
export const loadHearts = slot.load;
export const clearHearts = slot.clear;

interface HeartsStore {
  host: HeartsHost | null;
  seatNames: string[] | null;
  view: PlayerView | null;
  events: GameEvent[];
  seq: number;
  queue: HeartsSnapshot[];
  shownTrick: CompletedTrick | null;
  collecting: boolean;
  /** 트릭이 끝난 장면 직전의 화면. 이긴 카드를 모으는 동안 자리 판 점수는 이 값을 보인다 */
  beforeTrick: PlayerView | null;
  /** 판(또는 게임)이 끝난 결과. 마지막 트릭을 다 모은 뒤에 정해 승패 문구를 그때 띄운다 */
  roundResult: { key: number; view: PlayerView; events: GameEvent[] } | null;
  dealing: {
    key: number;
    handSize: number;
    startDelay: number;
    /** 섞는 연출 시간(멘탈 포커로 이미 섞는 연출을 보였으면 남은 만큼) */
    shuffleMs: number;
  } | null;
  busy: boolean;
  notice: string | null;
  audit: { ok: true } | { ok: false; reason: string } | null;
  hostLeft: HostLeft | false;
  reconnecting: boolean;
  offlineSeats: number[];
  invalid: string | null;
  network: boolean;
  newGame(options: { rules: HeartsRules; seed?: number }): void;
  resume(saved: HeartsSaved): void;
  attachOnline(
    host: HeartsHost,
    seatNames: string[],
    options?: {
      network?: boolean;
      stats?: StatsTarget;
      archive?: Omit<ArchiveTarget, "source"> & {
        source?: ArchiveTarget["source"];
      };
    },
  ): void;
  setSeatNames(seatNames: string[]): void;
  /** 다시 보기: 남긴 기록을 화면에 붙인다(저장·기록하지 않는다) */
  attachReplay(host: HeartsHost, seatNames: string[] | null): void;
  submit(action: Action): SubmitResult;
  clearNotice(): void;
  /**
   * 화면에 붙인 대국을 닫는다(배우기 미션을 마치거나 나갈 때). 연출 타이머·구독을 끊고
   * 혼자 하는 대국이면 컴퓨터도 멈춘다. 이어하기 저장은 지우지도 덮어쓰지도 않는다
   */
  leave(): void;
}

let timer: ReturnType<typeof setTimeout> | null = null;
let unsubscribe: (() => void) | null = null;
/** 혼자 하는 대국(바꿀 때 `dispose`) */
let solo: { dispose(): void } | null = null;

function clearTimer(): void {
  if (timer !== null) clearTimeout(timer);
  timer = null;
}

export const useHearts = create<HeartsStore>((set, get) => {
  const wait = (ms: number, then: () => void, scaled = true) => {
    const backlog = scaled && get().queue.length > 10 ? 1.4 : 1;
    const speed = scaled ? useSettings.getState().speed : 1;
    timer = setTimeout(
      () => {
        timer = null;
        then();
      },
      ms / (speed * backlog),
    );
  };

  const advance = (): void => {
    if (timer !== null) return;
    const [next, ...rest] = get().queue;
    if (next === undefined) {
      set({ busy: false });
      return;
    }
    const before = get().view;
    // 온라인에서 끊긴 사이 시작된 판은 사건 없이 화면만 온다. 그래서 사건이 아니라 판 번호로 본다
    const newRound = before?.roundNumber !== next.view.roundNumber;
    set({
      queue: rest,
      view: next.view,
      events: next.events,
      seq: get().seq + 1,
      // 보일 사건이 없는 장면(다른 자리가 「다음 판」을 누름)은 판 끝 결과 상자를 떼었다 다시 붙이지 않는다
      busy: get().busy || next.events.length > 0,
      ...(newRound ? { roundResult: null } : {}),
    });
    const scored = next.events.some((e) => e.type === "roundScored");
    const finishRound = () =>
      set({
        roundResult: { key: get().seq, view: next.view, events: next.events },
      });
    const dealt = next.events.find((e) => e.type === "dealt");
    // 섞고 나눠 주는 연출. 움직임 줄이기에서는 하지 않는다.
    let dealTiming: DealTiming | null = null;
    if (dealt && !prefersReducedMotion()) {
      // 멘탈 포커로 실제로 섞는 동안 섞는 연출을 보였으면 최소 시간에서 남은 만큼만 더 섞는다.
      const since = useFairBar.getState().shuffleStartedAt;
      const shuffleMs =
        since === null
          ? SHUFFLE_MS
          : Math.max(0, SHUFFLE_MS - (Date.now() - since));
      dealTiming = { startDelay: 0, shuffleMs };
    }

    const { sound, speed } = useSettings.getState();
    if (sound) {
      // 나눠 주기 연출은 실제 시간으로 돌고, 나머지는 속도 설정을 따른다.
      const scale = dealt ? 1 : speed;
      for (const { cue, delay = 0, times = 1 } of heartsCuesFor(
        next.view,
        next.events,
        dealTiming,
      ))
        playCue(cue, { delay: delay / scale, times });
    }

    if (dealt && dealTiming) {
      const { shuffleMs } = dealTiming;
      set({
        dealing: {
          key: (get().dealing?.key ?? 0) + 1,
          handSize: dealt.handSize,
          startDelay: 0,
          shuffleMs,
        },
      });
      useFairBar.setState({ shuffleStartedAt: null });
      wait(
        dealPlan(dealt.handSize, 4, HEARTS_DEAL_PATTERN).duration -
          SHUFFLE_MS +
          shuffleMs,
        () => {
          set({ dealing: null });
          advance();
        },
        false,
      );
      return;
    }

    if (scored && !next.events.some((e) => e.type === "trickWon"))
      finishRound();

    if (next.events.some((e) => e.type === "trickWon")) {
      const shownTrick = next.view.tricks.at(-1) ?? null;
      set({ shownTrick, collecting: false, beforeTrick: before });
      wait(TRICK_HOLD, () => {
        set({ collecting: true });
        wait(TRICK_COLLECT, () => {
          set({ shownTrick: null, collecting: false, beforeTrick: null });
          if (scored) finishRound();
          advance();
        });
      });
      return;
    }
    const queen = next.events.some(
      (e) => e.type === "played" && e.card === QUEEN_OF_SPADES,
    );
    const delay = Math.max(
      queen ? 1000 : 0,
      ...next.events.map((e) => EVENT_DELAY[e.type] ?? 150),
    );
    wait(delay, advance);
  };

  const enqueue = (snapshots: HeartsSnapshot[]) => {
    set({ queue: [...get().queue, ...snapshots] });
    advance();
  };

  const attach = (
    host: HeartsHost,
    options: {
      save: boolean;
      seatNames: string[] | null;
      network?: boolean;
      /** 내 기록에 남길 대국(배우기는 남기지 않는다) */
      stats?: StatsTarget;
      /** 복기용으로 남길 대국(시작 조건과 행동 기록은 이 기기의 대국에서 꺼낸다) */
      archive?: Omit<ArchiveTarget, "source"> & {
        source?: ArchiveTarget["source"];
      };
    },
  ) => {
    clearTimer();
    unsubscribe?.();
    // 혼자 하던 대국을 바꾸면(새 판·이어하기·온라인) 그 대국이 세던 컴퓨터 수는 버린다.
    if (solo && solo !== (host as unknown)) solo.dispose();
    solo =
      options.save && host instanceof LocalMatch
        ? (host as unknown as typeof solo)
        : null;
    const current = host.showing?.() ?? host.current();
    const pending = host.drain();
    set({
      host,
      view: pending.length > 0 ? null : current,
      events: [],
      queue: [],
      shownTrick: null,
      collecting: false,
      beforeTrick: null,
      roundResult: null,
      dealing: null,
      busy: false,
      seatNames: options.seatNames,
      network: options.network ?? false,
      invalid: null,
    });
    useFairBar.getState().clearRound();
    const persist = () => {
      if (options.save && host instanceof LocalMatch)
        saveHearts((host as HeartsLocalMatch).save());
    };
    persist();
    const recorder = options.stats
      ? new StatsRecorder(heartsKit.stats, options.stats)
      : null;
    // 복기용 기록: 온라인 방장은 방이 기록을 내주고, 혼자 하기는 이 기기의 대국에서 꺼낸다.
    const archiveSource =
      options.archive?.source ??
      (host instanceof LocalMatch
        ? () => {
            const saved = (host as HeartsLocalMatch).save();
            return {
              rules: saved.rules,
              seed: saved.seed,
              ...(saved.presetDeal ? { presetDeal: saved.presetDeal } : {}),
              log: saved.log,
            };
          }
        : null);
    const archiver =
      options.archive && archiveSource
        ? new ArchiveRecorder(heartsKit.stats, {
            ...options.archive,
            source: archiveSource,
          })
        : null;
    for (const snapshot of pending) {
      recorder?.observe(snapshot);
      archiver?.observe(snapshot);
    }
    unsubscribe = host.subscribe((snapshot) => {
      persist();
      recorder?.observe(snapshot);
      archiver?.observe(snapshot);
      if (!isRepeatedScene(snapshot, get())) enqueue([snapshot]);
    });
    enqueue(pending);
  };

  const newLocal = (
    rules: HeartsRules,
    seed: number,
    log?: HeartsSaved["log"],
  ) =>
    new LocalMatch(
      {
        kit: heartsKit,
        rules,
        seed,
        // 혼자 하기만 고수의 시간 상한을 켠다(다시 계산해 맞춰 보는 일이 없다, hearts/bots.ts).
        bot: heartsBotFor(useHeartsSettings.getState().level, realClock),
        ...workerBotOption({
          game: "hearts",
          level: useHeartsSettings.getState().level,
          timed: true,
        }),
        pace: browserPace,
      },
      log,
    );

  return {
    host: null,
    seatNames: null,
    view: null,
    events: [],
    seq: 0,
    queue: [],
    shownTrick: null,
    collecting: false,
    beforeTrick: null,
    roundResult: null,
    dealing: null,
    busy: false,
    notice: null,
    audit: null,
    hostLeft: false,
    reconnecting: false,
    offlineSeats: [],
    invalid: null,
    network: false,

    newGame(options) {
      track("game-start", { game: "hearts", mode: "solo" });
      const seed = options.seed ?? Math.floor(Math.random() * 2 ** 31);
      attach(newLocal(options.rules, seed), {
        save: true,
        seatNames: null,
        stats: { game: "hearts", mode: "solo", key: `solo:${seed}` },
        archive: soloArchive("hearts", `solo:${seed}`),
      });
      useFairBar.getState().reset();
    },

    resume(saved) {
      attach(newLocal(saved.rules, saved.seed, saved.log), {
        save: true,
        seatNames: null,
        stats: { game: "hearts", mode: "solo", key: `solo:${saved.seed}` },
        archive: soloArchive("hearts", `solo:${saved.seed}`),
      });
      useFairBar.getState().reset();
    },

    attachOnline(host, seatNames, options) {
      attach(host, {
        save: false,
        seatNames,
        network: options?.network ?? false,
        ...(options?.stats ? { stats: options.stats } : {}),
        ...(options?.archive ? { archive: options.archive } : {}),
      });
    },

    attachReplay(host, seatNames) {
      attach(host, { save: false, seatNames });
      useFairBar.getState().reset();
    },

    setSeatNames(seatNames) {
      set({ seatNames });
    },

    submit(action) {
      const { host } = get();
      if (host === null) return { ok: false, error: "게임이 없어요." };
      const result = host.submit(action);
      if (!result.ok) set({ notice: result.error });
      return result;
    },

    clearNotice() {
      set({ notice: null });
    },

    leave() {
      clearTimer();
      unsubscribe?.();
      unsubscribe = null;
      const { host, network } = get();
      // 온라인 방장의 대국은 방이 끝내기를 기록하고 버린다(`HostRoom.close`).
      if (host instanceof LocalMatch && !network) {
        host.dispose();
        if (solo === (host as unknown)) solo = null;
      }
      set({
        host: null,
        seatNames: null,
        view: null,
        events: [],
        queue: [],
        shownTrick: null,
        collecting: false,
        beforeTrick: null,
        roundResult: null,
        dealing: null,
        busy: false,
        network: false,
        invalid: null,
      });
      useFairBar.getState().reset();
    },
  };
});

/**
 * 누가 넘길 카드를 골랐다는 알림뿐인 스냅숏. 넘기기는 모두 동시에 고르므로 이 알림이 줄을 서 있어도
 * 내 할 일(넘길 카드 고르기)은 그대로다.
 */
function onlyPassChosen(snapshot: HeartsSnapshot): boolean {
  return (
    snapshot.events.length > 0 &&
    snapshot.events.every((e) => e.type === "passChosen")
  );
}

/** 사람이 지금 고를 수 있는가 */
export function canActHearts(
  state: Pick<HeartsStore, "queue" | "view" | "shownTrick" | "dealing">,
): boolean {
  return (
    // 컴퓨터 수는 워커에서 따로따로 돌아와, 앞 알림의 ✓ 표를 보이는 동안 다음 알림이 줄을 선다.
    // 그것까지 막으면 넘기기 판이 잠깐 사라지고 그 사이 누른 카드가 먹히지 않는다.
    state.queue.every(onlyPassChosen) &&
    state.shownTrick === null &&
    state.dealing === null &&
    state.view?.decision != null
  );
}
