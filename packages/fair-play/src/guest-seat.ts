import {
  type Action,
  type Card,
  countPoints,
  type GameEvent,
  type PlayerView,
  type RuleSet,
  trickWinnerIndex,
} from "@game/mighty-engine";

import {
  askedForNothing,
  type FairLogged,
  type OwnAnswers,
  type RoundDeal,
  usesQuery,
} from "./audit";
import { slotOfToken, tokenOf } from "./blind";
import { type Clock, realClock } from "./clock";
import {
  FairCoordinator,
  type Incident,
  type PublicView,
  roundDealOf,
  seatCards,
  whenRevealedOpened,
} from "./coordinator";
import {
  FairDevice,
  type FairWire,
  type GroupName,
  type OpenShuffle,
} from "./device";
import { HeardSteps } from "./heard-steps";
import { hideUnopenedSeat, revealSeatView } from "./host-table";
import {
  hostChanged,
  isUndone,
  type KeyRelease,
  KeyReleases,
  readStepPromise,
  type StepPromise,
} from "./key-release";
import { KeyWait } from "./key-wait";
import type { FairControl, FairQuery } from "./messages";
import type { PartySnapshot } from "./protocol";
import { type LateView, QuitViews } from "./quit-views";
import type { SeededTestRandom } from "./test-random";
import { askKey, type KeptHeard, UndoneWatch } from "./undone-watch";

/*
 * 참가자 기기 쪽 멘탈 포커 진행.
 * - 방장이 보낸 화면(자리 표)을 내가 연 카드로 바꿔 보여 준다. 아직 못 열었으면 열 때까지 기다린다.
 * - 내 행동을 방장에게 보내기 전에 필요한 열쇠를 공개한다(낼 카드, 딜미스 패 전부).
 * - 방장의 물음(죽이기·프렌드)에 답한다. 물음이 진짜 판 흐름에 맞는지 확인한다(방장이 남의 카드를 떠보지 못하게).
 * - 마지막 턴에 모든 카드가 열리면 행동 기록을 받아 판 전체를 직접 다시 계산한다(검증은 부르는 쪽).
 */

const killed = (events: readonly GameEvent[], card: Card): boolean =>
  events.some((e) => e.type === "killAttempt" && e.card === card);

export interface GuestSeatOptions {
  rules: RuleSet;
  seat: number;
  /** 사람 참가자 자리(각자 기기) */
  guestSeats: readonly number[];
  group: GroupName;
  broadcast: (message: FairWire | FairControl) => void;
  onIncident: (incident: Incident) => void;
  /** 화면을 내 카드로 바꿔 넘긴다 */
  onSnapshot: (
    view: PlayerView,
    events: GameEvent[],
    late?: LateView<PlayerView>,
  ) => void;
  /** 판의 모든 카드가 열리고 기록이 왔다: 다시 계산해 검증할 때 */
  onVerify: (deal: number, log: FairLogged[]) => void;
  /** 새로고침 전에 남겨 둔 열쇠 */
  restore?: Record<number, PartySnapshot>;
  /** 새로고침 전에 탭에 다 남기지 못한 마지막 판(`FairDeviceOptions.lostUpTo`) */
  lostUpTo?: number;
  /** 새로고침 전에 방장에게 들은 것(`FairGuestSeat.keptHeard`) */
  heard?: KeptHeard;
  /** 새로고침 전에 방장 화면을 믿고 낸 열쇠(`KeyReleases`) */
  released?: readonly KeyRelease[];
  /** 새로고침 전에 답해 준 물음(`FairGuestSeat.toldQueries`) */
  told?: readonly ToldQuery[];
  /** 새로고침 전에 방장이 전과 다르게 이어 가 멈췄다(`UndoneWatch`) */
  sealed?: boolean;
  /** 방장 화면을 믿고 열쇠를 내거나 물음에 답하기 직전: 새로고침에 대비해 남긴다 */
  onRelease?: () => void;
  /** 다른 기기의 열쇠가 덜 와 멈췄다: 방장에게 놓친 것을 다시 청한다 */
  onKeysMissing?: () => void;
  /** 마지막으로 확인한 방장 연결. 바뀌면 방장이 새로고침한 것이다 */
  hostLink?: () => string | null;
  /** 시험 전용 난수원(`FairDeviceOptions.testRandom`). 제품은 넘기지 않는다 */
  testRandom?: SeededTestRandom;
  /** 제한 시간을 재는 시계. 시험은 ManualClock을 넣는다 */
  clock?: Clock;
}

/**
 * 물음을 받고 다음 화면이 이보다 늦게 오면 내 답이 방장에게 닿았다고 보지 않는다. 예전 화면의 방장은 답을 15초만
 * 기다린다. 한참 먼저 왔으면 기다리다 넘어간 것이 아니라 답을 받고 진행했다
 */
const SURE_ANSWER_MS = 5_000;

/** 다른 참가자에게 들은 답을 남기는 수. 한 게임의 물음 수를 넉넉히 넘는다 */
const HEARD_MAX = 2_000;

/** 다른 기기가 답에 실은 물음. 모양이 다르거나 없으면(예전 화면) null */
function readQuery(value: unknown): FairQuery | null {
  if (typeof value !== "object" || value === null) return null;
  const q = value as Record<string, unknown>;
  if (typeof q.deal !== "number") return null;
  if (q.kind === "kill" && typeof q.card === "string")
    return { kind: "kill", deal: q.deal, card: q.card as Card };
  if (
    q.kind === "friend" &&
    typeof q.seat === "number" &&
    typeof q.slot === "number"
  )
    return { kind: "friend", deal: q.deal, seat: q.seat, slot: q.slot };
  return null;
}

/** 때에 맞아 사실대로 답해 준 물음과 그때의 방장 연결 */
export interface ToldQuery {
  query: FairQuery;
  /** 답할 때의 기록 길이(`AnsweredQuery`) */
  at: number;
  by: StepPromise | null;
  host: string | null;
  /** 새 연결의 방장이 이 걸음 앞에서 이어 갔다(`AnsweredQuery.undone`) */
  undone?: true;
}

/** 기록 한 자리에서 답하는 물음 수. 정직한 방장은 한 번 묻고, 끊겼다 이어질 때만 다시 묻는다 */
const TOLD_AT_ONCE = 20;
/**
 * 물음과 거기 딸린 방장의 약속을 합친 크기(JSON 글자 수). 가장 긴 것은 조커를 내며 조커콜을 부른 걸음의 프렌드 물음으로, 번호를
 * 모두 다섯 자리로 잡아도 154자다
 */
export const MAX_QUERY_CHARS = 300;

/**
 * 판 하나에서 카드 몇 장만 연 화면을 남기는 수. 새로고침하지 않은 방에서 재 보니 2마는 21~25개였고, 많아야 27개다. 다른
 * 마이티는 하나였다. 새로고침할 때마다 하나까지 는다
 */
function someLimit(players: number): number {
  return players === 2 ? 40 : 20;
}

export class FairGuestSeat {
  readonly seat: number;
  readonly rules: RuleSet;
  readonly device: FairDevice;
  readonly coordinator: FairCoordinator;
  private readonly guests: Set<number>;
  private readonly options: GuestSeatOptions;
  private readonly queue: { view: PlayerView; events: GameEvent[] }[] = [];
  /** 마지막으로 받은 방장 화면(자리 표 그대로) */
  private last: PlayerView | null = null;
  /** 답한 죽이기 물음: 다음 화면에 그 카드로 죽이기를 했어야 한다 */
  private expectKill: Card | null = null;
  /** 받은 물음(답할 때 무엇에 답했는지 남긴다)과 받은 시각 */
  private readonly queries = new Map<
    string,
    { query: FairQuery; by: StepPromise | null; at: number }
  >();
  /** 때에 맞아 사실대로 답해 준 물음과 그때의 방장 연결(게임 끝에 그 걸음을 했는지 본다) */
  private readonly told: ToldQuery[];
  /**
   * 방장 물음에 보낸 답(판 끝 검증에서 본인 자리를 가린다, `ownAnswers`). `delivered`가 null이면 아직 다음 화면을
   * 받지 못했다
   */
  private readonly sent: {
    query: FairQuery;
    have: boolean;
    at: number;
    delivered: boolean | null;
  }[] = [];
  private readonly logs = new Map<number, FairLogged[]>();
  readonly deals = new Map<number, RoundDeal>();
  private readonly clock: Clock;
  /** 방장 화면을 믿고 낸 열쇠 */
  readonly releases: KeyReleases;
  private readonly keyWait: KeyWait;
  private readonly watch: UndoneWatch;
  /** 다시 연결해 받은 걸음별 사건. 뒤이어 오는 지금 화면과 맞춰 보고 처리한다 */
  private readonly past: { events: GameEvent[]; pub: PublicView }[] = [];
  /** 지금 화면을 기다리는 동안 온 방장 물음과 다시 받은 물음 */
  private readonly askedEarly: {
    id: string;
    query: FairQuery;
    relayed: boolean;
  }[] = [];
  /** 다시 받은 물음을 아직 살피지 않은 화면. 무엇을 기다리는지 그 뒤에 안다 */
  private reviving: PlayerView | null = null;
  /** 방장이 지금 답을 기다리는 물음과 그때의 화면·기록 길이 */
  private asking: {
    id: string;
    query: FairQuery;
    view: PlayerView;
    at: number;
  } | null = null;
  /** 그 물음에 내가 아직 답하지 않았다(카드를 다 열지 못했다) */
  private toAnswer: typeof this.asking = null;
  /** 다른 참가자에게 직접 들은 답. 물음보다 먼저 닿을 수 있어 번호로 둔다 */
  private readonly heard: {
    id: string;
    seat: number;
    have: boolean;
    /** 답에 실린 물음. 없으면 내가 받은 같은 번호의 물음 */
    query: FairQuery | null;
    /** 그 사람이 무엇에 답했는지 스스로 실었나 */
    sure: boolean;
  }[] = [];
  /** 물음 번호 → 물음. 답한 뒤에도 둔다 */
  private readonly asked = new Map<string, FairQuery>();
  private readonly quit = new QuitViews({
    revealed: (deal) => this.coordinator.revealedDeals.has(deal),
    whenOpened: () => this.whenRevealedOpened(),
    flush: () => this.flush(),
  });

  constructor(options: GuestSeatOptions) {
    this.options = options;
    this.seat = options.seat;
    this.told = [...(options.told ?? [])];
    this.rules = options.rules;
    this.guests = new Set(options.guestSeats);
    this.clock = options.clock ?? realClock;
    this.releases = new KeyReleases(
      options.released,
      () => options.onRelease?.(),
      someLimit(options.rules.playerCount),
    );
    this.device = new FairDevice({
      id: options.seat,
      group: options.group,
      send: (m) => options.broadcast(m),
      clock: this.clock,
      sealed: options.sealed ?? false,
      hostLink: options.hostLink,
      lostUpTo: options.lostUpTo,
      ...(options.restore ? { restore: options.restore } : {}),
      ...(options.testRandom ? { testRandom: options.testRandom } : {}),
    });
    this.coordinator = new FairCoordinator({
      rules: options.rules,
      device: this.device,
      deviceOf: (seat) => this.deviceOf(seat),
      devices: [0, ...[...this.guests].sort((a, b) => a - b)],
      onIncident: options.onIncident,
      onRelease: (deal, all) => this.releases.add(deal, all),
    });
    this.watch = new UndoneWatch({
      steps: this.hostSteps,
      device: this.device,
      incident: (incident) => this.coordinator.incident(incident),
      hostLink: options.hostLink,
      heard: options.heard,
    });
    for (const { query, by, host } of this.told)
      if (by) this.watch.remember(askKey(query.deal, by.at), [query, by], host);
    this.keyWait = new KeyWait({
      clock: this.clock,
      missing: () => this.waitingFor(),
      // 다른 사람의 답을 기다릴 뿐이면 내가 놓친 것이 없어 다시 청하지 않는다.
      ask: () => {
        if (this.lackingKeys().length > 0) options.onKeysMissing?.();
      },
      unsure: () => this.reviving !== null,
    });
    this.coordinator.keyWait = this.keyWait;
    this.device.on("keys", () => {
      this.tryAnswer();
      this.keyWait.check();
    });
    this.device.on("cards", () => {
      this.flush();
      this.tryAnswer();
    });
    this.coordinator.onOpened((deal) => {
      const real = roundDealOf(this.coordinator, deal);
      if (real) this.deals.set(deal, real);
      this.tryVerify(deal);
    });
  }

  deviceOf(seat: number): number {
    return this.guests.has(seat) ? seat : 0;
  }

  /** 열쇠를 공개한 판이 모두 열릴 때까지 기다린다(`whenRevealedOpened`) */
  whenRevealedOpened(ms?: number): Promise<boolean> {
    return whenRevealedOpened(this.coordinator, this.clock, ms);
  }

  /** 아직 다 열리지 않은 이 판의 열쇠를 다 내지 않은 다른 기기(화투·하트·원카드의 자리도 같다) */
  owing(round: number): number[] {
    return this.deals.has(round) ? [] : this.device.othersOwing(round);
  }

  /** 이 판에서 섞은 덱이 없는 기기(화투·하트·원카드의 자리도 같다) */
  shuffling(round: number): OpenShuffle | null {
    const device = this.device.shufflingAt(round);
    return device === null ? null : { device, atQuit: false };
  }

  get halted(): boolean {
    return this.coordinator.halted;
  }

  readonly hostSteps = new HeardSteps();

  /**
   * 다시 연결했을 때 방장이 보낸 걸음별 사건. 아직 처리하지 않은 걸음부터 이어서 처리한다
   * (새로고침했으면 처음부터 다시 처리해 자리 주인과 카드를 되살린다). 사건은 게임 끝에 견주지 않으니 바로 따르지 않고,
   * 뒤이어 오는 지금 화면까지만 따른다(`HostScreen`)
   */
  history(items: readonly { events: GameEvent[]; pub: PublicView }[]): void {
    this.past.push(...this.hostSteps.past(items));
    this.watch.checkSteps();
    this.checkAsked(items);
    this.releases.returned(this.hostSteps);
    const { confirmed } = this.hostSteps;
    const undone = this.told.filter(
      (t) =>
        hostChanged(t.host, this.hostLink()) && isUndone(t.at, confirmed - 1),
    );
    if (undone.length === 0) return;
    for (const told of undone) told.undone = true;
    this.options.onRelease?.();
  }

  /** 새 연결의 방장이, 앞 연결에서 물은 죽이기를 하기로 한 걸음에 다른 것을 했으면 멈춘다 */
  private checkAsked(items: readonly { events: GameEvent[] }[]): void {
    const last = this.told.at(-1);
    const result = last?.by && items[last.by.at + 1];
    if (!result || !hostChanged(last.host, this.hostLink())) return;
    // 그만뒀으면 죽이기가 없다
    if (result.events.some((e) => e.type === "gameOver")) return;
    if (this.expectKill !== null && !killed(result.events, this.expectKill))
      this.watch.stop();
  }

  /** 방장 화면. `resync`면 다시 연결할 때 보낸 지금 화면(사건 없음) */
  snapshot(view: PlayerView, events: GameEvent[], resync = false): void {
    const step = this.hostSteps.shownAt(resync);
    const repeated = resync || this.hostSteps.repeats(events);
    this.watch.checkSteps();
    const back = this.releases.receive(view, step);
    if (back) this.coordinator.incident({ seat: 0, reason: back });
    for (const item of this.past.splice(0))
      this.coordinator.handle(item.events, item.pub, view);
    // 다음 화면이 왔으면 방장은 더 기다리지 않는다. 다시 이어졌으면 아직 기다리는 물음을 다시 받는다.
    this.asking = null;
    this.toAnswer = null;
    this.reviving = this.askedEarly.length > 0 ? view : null;
    this.show(view, events, resync, repeated);
    this.answerEarly(view);
    this.keyWait.check();
  }

  /** 미뤄 둔 물음에 답한다. 새로고침했으면 다시 나눈 자리의 주인까지 되살린 뒤에 본다 */
  private answerEarly(view: PlayerView): void {
    const early = this.askedEarly.splice(0);
    if (early.length === 0) return;
    void this.device.settled().then(() => {
      if (this.reviving !== view) return;
      this.reviving = null;
      for (const { id, query, relayed } of early)
        this.onQuery(id, query, relayed);
      this.keyWait.check();
    });
  }

  private show(
    view: PlayerView,
    events: GameEvent[],
    resync: boolean,
    repeated: boolean,
  ): void {
    // 답 뒤 첫 화면: 끊기지 않고 제때 왔으면 방장이 내 답을 받고 진행했다고 본다. 다시 연결한 화면이면 답이
    // 닿았는지 모른다.
    for (const s of this.sent)
      if (s.delivered === null)
        s.delivered = !resync && this.clock.now() - s.at < SURE_ANSWER_MS;
    if (resync) {
      // 아직 답을 기다리는 화면이면 약속한 방장은 다음에 그 죽이기를 해야 한다. 아니면 결과 화면을 놓친 것이고, 정말
      // 했는지는 게임 끝에 기록으로 본다(`unusedQuery`).
      const last = this.told.at(-1);
      if (last?.by?.at !== this.hostSteps.at) this.expectKill = null;
      this.last = view;
      this.queue.push({ view, events: [] });
      if (view.phase === "gameOver") this.quit.end(view.roundNumber);
      this.flush();
      return;
    }
    if (this.expectKill !== null) {
      const card = this.expectKill;
      this.expectKill = null;
      // 묻는 동안 게임을 그만뒀으면 죽이기가 없다. 이것도 게임 끝에 기록으로 본다.
      if (view.phase !== "gameOver" && !killed(events, card)) {
        // 묻고 나서 방장이 다시 이어졌으면 앞에서 다르게 이어 간 것이다.
        if (hostChanged(this.told.at(-1)?.host, this.hostLink()))
          this.watch.stop();
        else
          this.coordinator.incident({
            seat: 0,
            reason: askedForNothing({
              kind: "kill",
              deal: view.roundNumber,
              card,
            }),
          });
      }
    }
    this.last = view;
    if (!repeated) this.coordinator.handle(events, view, view);
    this.queue.push({ view, events });
    if (view.phase === "gameOver") this.quit.end(view.roundNumber);
    this.flush();
  }

  /** 방장 원본 화면을 내가 아는 카드로 바꾼다. 아직 못 열었으면 null */
  openView(view: PlayerView): PlayerView | null {
    return revealSeatView(
      view,
      seatCards(this.coordinator, this.device, view.roundNumber),
    );
  }

  /** 열 수 있는 화면부터 차례대로 넘긴다. 그만둔 게임이면 못 여는 카드를 빼고 넘긴다 */
  private flush(): void {
    while (this.queue.length > 0) {
      const next = this.queue[0] as { view: PlayerView; events: GameEvent[] };
      const round = next.view.roundNumber;
      const cards = () => seatCards(this.coordinator, this.device, round);
      const open = () => revealSeatView(next.view, cards());
      const opened = open();
      const real =
        opened ??
        (this.quit.mayHide(round)
          ? hideUnopenedSeat(next.view, cards())
          : null);
      if (!real) return;
      this.queue.shift();
      this.options.onSnapshot(real, next.events, opened ? undefined : open);
    }
  }

  /** 내가 연 카드 중 지금 내 손에 있는 자리. 다시 섞어 떠난 자리와 이미 낸 자리는 뺀다 */
  private mySlotOf(card: Card): number | null {
    for (const [slot, c] of this.device.myCards(this.coordinator.deal))
      if (
        c === card &&
        this.coordinator.seatOwners.get(slot) === this.seat &&
        !this.coordinator.playedSlots.has(slot)
      )
        return slot;
    return null;
  }

  private mySlots(): number[] {
    return [...this.coordinator.seatOwners]
      .filter(([, seat]) => seat === this.seat)
      .map(([slot]) => slot);
  }

  /** 아직 카드를 열지 못해 보여 주지 못한 화면이 있다(섞고 나누는 중) */
  get waiting(): boolean {
    return this.queue.length > 0;
  }

  /** 방장에게 보낼 행동으로 바꾸고, 필요한 열쇠를 공개한다. 낼 수 없으면 null */
  outgoing(action: Action): Action | null {
    if (this.waiting) return null;
    const deal = this.coordinator.deal;
    switch (action.type) {
      case "play": {
        const slot = this.mySlotOf(action.card);
        if (slot === null) return null;
        this.device.reveal(deal, [slot], "play");
        return { ...action, deckSlot: slot } as Action;
      }
      case "dealMiss":
        this.device.reveal(deal, this.mySlots(), "dealMiss");
        return action;
      case "exchange": {
        const discard: Card[] = [];
        for (const card of action.discard) {
          const slot = this.mySlotOf(card);
          if (slot === null) return null;
          discard.push(tokenOf(slot));
        }
        return { ...action, discard };
      }
      default:
        return action;
    }
  }

  /** `outgoing`이 지금 열쇠를 공개할 섞기의 번호 */
  keyDeal(): number {
    return this.coordinator.deal;
  }

  /** 새로고침 전에 보낸 행동을 다시 보낸다: 그때 공개하던 열쇠를 다시 공개한다 */
  revealAgain(action: Action): void {
    const deal = this.coordinator.deal;
    const slot = (action as { deckSlot?: number }).deckSlot;
    if (action.type === "play" && slot !== undefined)
      this.device.reveal(deal, [slot], "play");
    if (action.type === "dealMiss")
      this.device.reveal(deal, this.mySlots(), "dealMiss");
  }

  /** 다른 기기의 멘탈 포커 메시지. `from`은 연결 아이디로 확인한 자리 */
  receive(
    message: FairWire | FairControl,
    from: number,
    relayed = false,
  ): void {
    // 판을 멈추면 게임을 진행시키는 메시지(판 기록·물음)만 받지 않는다. 섞은 덱·열쇠·증명은 끝까지 받는다
    // (누가 조작했는지 확인하는 데 쓴다).
    if (this.halted && (message.k === "log" || message.k === "query")) return;
    switch (message.k) {
      case "chain":
      case "keys":
      case "sproof":
      case "cproof":
        this.device.receive(message, from, relayed);
        break;
      case "query":
        if (from === 0) {
          const { id, query } = message;
          // 약속 때문에 정해 둔 크기를 넘으면 약속 없이 물은 것으로 본다(예전 화면의 방장은 행동의 크기를 보지 않는다)
          const by = readStepPromise(message.by);
          const fits =
            by !== null &&
            JSON.stringify([query, by]).length <= MAX_QUERY_CHARS;
          const asked = readQuery(query);
          if (
            fits &&
            asked &&
            this.watch.differs(askKey(asked.deal, by.at), [asked, by])
          )
            break;
          this.queries.set(id, {
            query,
            by: fits ? by : null,
            at: this.clock.now(),
          });
          this.noteAsked(id, query);
          // 다시 받은 물음이나 지난 사건을 처리하기 전에 온 물음은 지금 화면이 와야 지금 것인지 안다.
          if (relayed || this.past.length > 0)
            this.askedEarly.push({ id, query, relayed });
          else this.onQuery(id, query, false);
          this.keyWait.check();
        }
        break;
      case "log":
        if (from === 0) {
          this.logs.set(message.deal, message.log);
          this.tryVerify(message.deal);
        }
        break;
      case "answer":
        // 방장이 전해 준 것은 그 사람이 정말 한 답인지 알 수 없다.
        if (!relayed && from === message.from && from !== this.seat)
          this.hear(message, from);
        break;
    }
  }

  private hear(
    { id, have, query }: Extract<FairControl, { k: "answer" }>,
    seat: number,
  ): void {
    if (this.heard.length >= HEARD_MAX) return;
    const told = readQuery(query);
    this.heard.push({
      id,
      seat,
      have: have === true,
      query: told ?? this.asked.get(id) ?? null,
      sure: told !== null,
    });
    this.keyWait.check();
  }

  /** 물음을 적어 둔다. 예전 화면의 방장은 새로고침하면 번호를 처음부터 다시 쓴다 */
  private noteAsked(id: string, query: FairQuery): void {
    this.asked.set(id, query);
    for (const answer of this.heard)
      if (answer.id === id) answer.query ??= query;
  }

  /** 방장 물음에 보낸 답. 다음 화면을 아직 받지 못했으면 닿았는지 모른다 */
  get ownAnswers(): OwnAnswers {
    return {
      seat: this.seat,
      answers: this.sent.map((s) => ({
        query: s.query,
        have: s.have,
        delivered: s.delivered === true,
      })),
      queries: this.told.map(({ query, at, by, host, undone }) => ({
        query,
        at,
        by,
        hostReloaded: hostChanged(host, this.hostLink()),
        ...(undone ? { undone } : {}),
      })),
      others: {
        seats: [...this.guests].filter((seat) => seat !== this.seat),
        // 무엇에 답했는지는 그 사람이 스스로 실은 물음으로 안다.
        heard: this.heard.flatMap(({ seat, have, query, sure }) =>
          query && sure ? [{ seat, have, query }] : [],
        ),
      },
    };
  }

  private hostLink(): string | null {
    return this.options.hostLink?.() ?? null;
  }

  /** 이 물음에 내 카드를 보고 답한다. 답한 것은 게임 끝까지 남기므로, 한 자리에서 너무 많이 물으면 답하지 않고 false */
  private tell(id: string, at: number): boolean {
    const asked = this.queries.get(id);
    if (!asked) return true;
    // 받은 물음은 쓰는 칸만 옮긴다. 약속은 받을 때 옮겼다
    const query = readQuery(asked.query);
    if (!query) return false;
    const { by } = asked;
    const host = this.hostLink();
    const told = { query, at, by, host };
    // 같은 자리에서 물음·약속·방장까지 같으면 앞서 남긴 것으로 다시 답한다
    const same = JSON.stringify([query, by, host]);
    if (
      this.told.some(
        (t) => t.at === at && JSON.stringify([t.query, t.by, t.host]) === same,
      )
    )
      return true;
    // 앞서 다른 물음에 답한 것을 잊었을 수 있다.
    if (this.device.mayHaveForgotten(query.deal)) {
      this.watch.stop();
      return false;
    }
    const here = this.told.filter((t) => t.at === at).length;
    if (
      here >= TOLD_AT_ONCE ||
      JSON.stringify([query, by]).length > MAX_QUERY_CHARS
    )
      return false;
    this.told.push(told);
    this.options.onRelease?.();
    return true;
  }

  /** 새로고침에 대비해 남길 것: 방장에게 들은 것 */
  get keptHeard(): KeptHeard {
    return this.watch.kept;
  }

  /** 새로고침에 대비해 남길 것: 사실대로 답해 준 물음 */
  get toldQueries(): readonly ToldQuery[] {
    return this.told;
  }

  /**
   * 때에 맞지 않는 물음: 내 카드를 보지 않고 「없다」고만 한다. 사실을 답한 것이 아니므로 답으로 남기지 않는다
   */
  private decline(id: string): void {
    this.queries.delete(id);
    this.answer(id, false);
  }

  private answer(id: string, have: boolean, slot?: number): void {
    if (this.device.sealed) return;
    const asked = this.queries.get(id);
    if (asked) {
      this.queries.delete(id);
      this.sent.push({
        query: asked.query,
        have,
        at: asked.at,
        delivered: null,
      });
    }
    this.options.broadcast({
      t: "fp",
      k: "answer",
      id,
      from: this.seat,
      have,
      ...(slot === undefined ? {} : { slot }),
      ...(asked ? { query: asked.query } : {}),
    });
  }

  /**
   * 다시 받은 물음을 방장이 아직 기다리나. 지난 물음에 지금 화면으로 답하면 틀린 답이 남는다. 아직 기다리면 앞서 답했어도
   * 다시 답한다(방은 답을 다시 보내지 않는다)
   */
  private stillAsking(
    view: PlayerView,
    query: FairQuery,
    by: StepPromise | null,
  ): boolean {
    if (by) return by.at === this.hostSteps.at;
    if (query.kind === "kill")
      return view.phase === "kill" && !view.killFailed.includes(query.card);
    return (
      view.phase === "play" &&
      view.trick !== null &&
      view.trick.plays.length + 1 === view.players.length &&
      this.coordinator.seatOwners.get(query.slot) === view.turn &&
      !this.coordinator.playedSlots.has(query.slot)
    );
  }

  private onQuery(id: string, query: FairQuery, relayed: boolean): void {
    const view = this.last;
    if (!view || query.deal !== this.coordinator.deal) return;
    const by = this.queries.get(id)?.by ?? null;
    if (relayed && !this.stillAsking(view, query, by)) return;
    // 약속한 걸음이 물음과 다르거나 지금 할 걸음이 아니면 답하지 않는다.
    if (
      by &&
      !(
        usesQuery(query, by.action) &&
        by.seat === view.turn &&
        by.at === this.hostSteps.at
      )
    ) {
      this.coordinator.incident({ seat: 0, reason: askedForNothing(query) });
      return;
    }
    // 이미 죽은 사람의 카드는 다시 섞어 답할 수 없다. 돌아온 방장이 그 앞에서 또 물으면 기다리지 않고 까닭을 보인다.
    if (
      query.kind === "kill" &&
      this.coordinator.hasDeadAmong(view.players) &&
      hostChanged(this.told.at(-1)?.host, this.hostLink())
    ) {
      this.watch.stop();
      return;
    }
    this.asking = { id, query, view, at: this.hostSteps.at };
    if (query.kind === "friend" && query.seat !== this.seat) return;
    // 죽이기 차례에만, 주공이 아닌 사람으로서 답한다.
    if (
      query.kind === "kill" &&
      (view.phase !== "kill" || view.declarer === this.seat)
    ) {
      this.decline(id);
      return;
    }
    this.toAnswer = this.asking;
    this.tryAnswer();
  }

  /** 내 카드와 물음에 든 카드를 다 열 수 있을 때 답한다 */
  private tryAnswer(): void {
    if (!this.toAnswer || this.lackingToAnswer().length > 0) return;
    const { id, query, view, at } = this.toAnswer;
    this.toAnswer = null;
    if (query.kind === "friend") this.answerFriend(id, query, view, at);
    else this.answerKill(id, query, at);
  }

  /** 답하려면 더 있어야 하는 열쇠를 아직 보내지 않은 기기 */
  private lackingToAnswer(): number[] {
    if (!this.toAnswer) return [];
    const { query, view } = this.toAnswer;
    const { deal, seatOwners } = this.coordinator;
    const mine = this.device.myCards(deal);
    const closed = view.hand
      .map(slotOfToken)
      .filter((slot) => slot !== null)
      .filter((slot) => !mine.has(slot) || seatOwners.get(slot) !== this.seat);
    const ledger = this.device.ledger(deal);
    const lacking = this.device
      .devicesOf(deal)
      .filter(
        (d) =>
          (query.kind === "friend" && !ledger?.has(query.slot, d)) ||
          (d !== this.seat && closed.some((slot) => !ledger?.has(slot, d))),
      );
    // 열쇠는 다 왔는데 내 기기가 아직 여는 중이면 곧 열린다.
    return closed.length > 0 && lacking.length === 0 ? [this.seat] : lacking;
  }

  /** 방장의 물음에 다른 사람이 아직 답하지 않았으면 그 기기 */
  private notHeardFrom(): number[] {
    if (!this.asking || this.halted) return [];
    const { id, query, view } = this.asking;
    const asked =
      query.kind === "friend"
        ? [query.seat]
        : view.players.filter((s) => s !== view.declarer);
    const same = JSON.stringify(query);
    const heard = this.heard.filter(
      (a) => a.id === id && JSON.stringify(a.query) === same,
    );
    if (heard.some((a) => a.have)) return [];
    return asked.filter(
      (s) =>
        s !== this.seat &&
        this.guests.has(s) &&
        !heard.some((a) => a.seat === s),
    );
  }

  /** 판이 기다리는 기기. 마지막 턴의 열쇠, 내가 답하는 데 필요한 열쇠, 다른 사람의 답 차례로 본다 */
  private waitingFor(): number[] {
    const keys = this.lackingKeys();
    return keys.length > 0 ? keys : this.notHeardFrom();
  }

  private lackingKeys(): number[] {
    const last = this.coordinator.waitingFor();
    return last.length > 0
      ? last
      : this.lackingToAnswer().filter((d) => d !== this.seat);
  }

  private answerKill(
    id: string,
    query: Extract<FairQuery, { kind: "kill" }>,
    at: number,
  ): void {
    if (!this.tell(id, at)) return;
    this.expectKill = query.card;
    const slot = this.mySlotOf(query.card);
    if (slot === null) {
      this.answer(id, false);
      return;
    }
    this.device.reveal(query.deal, [slot], "proof");
    this.answer(id, true, slot);
  }

  private answerFriend(
    id: string,
    query: Extract<FairQuery, { kind: "friend" }>,
    view: PlayerView,
    at: number,
  ): void {
    // 프렌드: 내가 정말 방금 점수를 딴 사람인지 판에서 직접 확인한다.
    if (!this.wonPointTrick(view, query.slot)) {
      this.decline(id);
      return;
    }
    if (!this.tell(id, at)) return;
    const declaration = view.friendDeclaration;
    const slot =
      declaration?.kind === "card" ? this.mySlotOf(declaration.card) : null;
    if (slot === null) {
      this.answer(id, false);
      return;
    }
    this.device.reveal(query.deal, [slot], "proof");
    this.answer(id, true, slot);
  }

  /** 지금 턴에 `slot`의 카드(방금 낸 것)를 더하면 내가 이기고 점수가 있나 */
  private wonPointTrick(view: PlayerView, slot: number): boolean {
    const trick = view.trick;
    if (!trick || view.turn === null) return false;
    const card = this.device.open(this.coordinator.deal, slot);
    if (card === null) return false;
    const plays = [...trick.plays, { seat: view.turn, card }];
    if (plays.length !== view.players.length) return false;
    const winner = trickWinnerIndex(
      {
        rules: view.rules,
        kiruda: view.goal?.kiruda ?? "NT",
        trickIndex: view.trickIndex,
      },
      {
        cards: plays.map((p) => p.card),
        jokerSuit: trick.jokerSuit,
        jokerCalled: trick.jokerCalled,
      },
    );
    return (
      plays[winner]?.seat === this.seat &&
      countPoints(plays.map((p) => p.card)) > 0
    );
  }

  private verified = new Set<number>();
  private tryVerify(deal: number): void {
    const log = this.logs.get(deal);
    if (!log || !this.deals.has(deal) || this.verified.has(deal)) return;
    this.verified.add(deal);
    this.options.onVerify(deal, log);
  }
}
