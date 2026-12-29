import type { Card } from "@game/mighty-engine";

import {
  type Clock,
  KEY_ASK_MS,
  KEY_WAIT_MS,
  keysLate,
  outOfTurn,
  realClock,
} from "./clock";
import type { BusyReason, Incident } from "./coordinator";
import {
  FairDevice,
  type FairWire,
  type GroupName,
  type OpenShuffle,
} from "./device";
import { HeardSteps } from "./heard-steps";
import {
  type EndPromise,
  EndRequests,
  isOver,
  isRetired,
  type KeyRelease,
  KeyReleases,
  promiseBroken,
  readStepPromise,
} from "./key-release";
import { KeyWait } from "./key-wait";
import type { FairControl } from "./messages";
import { nothingOpened } from "./nothing-opened";
import {
  checkOnecardReplay,
  isOnecardReshuffle,
  ONECARD_SHOWN_ASKS,
  OnecardDeck,
  type OnecardDeckSnapshot,
  type OnecardFairSpec,
  type OnecardLogged,
  type OnecardPreset,
  type OnecardReplayCheck,
  type OnecardRoundDeal,
  onecardDealId,
  onecardReshuffleMessage,
} from "./onecard-table";
import type { PartySnapshot } from "./protocol";
import { hideUnopenedHands, type LateView, QuitViews } from "./quit-views";
import { slotOfToken, swapTokens, unknownSlots } from "./slot-token";
import type { SeededTestRandom } from "./test-random";
import { deckKey, endKey, type KeptHeard, UndoneWatch } from "./undone-watch";

/*
 * 원카드 멘탈 포커 진행(docs/42 4-2, 16절). `OnecardDeck`(섞기·뽑기·다시 섞기 사슬) 위에 방장 엔진을 잇는다.
 * 화투(`HwatuHostTable`·`HwatuGuestSeat`)와 같은 모양으로 온라인 방(HostRoom·GuestRoom)에 붙는다.
 *
 * - 한 게임이 한 판이다(판 번호 1). 덱 조각 0은 처음 덱, k는 k번째 다시 섞기.
 * - 방장 엔진은 열리지 않은 카드를 판 자리 표(`?_N`)로 든다. 낸 카드는 낸 사람이 그 자리 열쇠를 공개한다.
 * - 처음 펼친 카드가 특수 카드면 엔진이 버린 더미 밑으로 보내고 더미 맨 위를 다시 편다. 방장은 판을 만들기 전에
 *   그 자리를 모두에게 연다(`deck`, to −1). 참가자는 앞서 열린 카드가 특수 카드일 때만 받아들인다.
 * - 더미에서 먹는 카드는 먹는 사람만 연다. 방장이 엔진을 한 걸음 미리 돌려 보고 몇 장을 누구에게 열지 알린다.
 * - 더미가 바닥나면 방장이 다시 섞을 카드(버린 더미와 파산한 사람이 연 패)를 알리고(`reshuffle`) 모두 새 섞기 사슬을
 *   시작한다. 엔진 행동 `reshuffle`의 새 더미는 그 조각의 자리 표다(`withRefill`).
 * - 게임이 끝나는 걸음 전에 모든 열쇠를 공개한다(남은 손패가 점수이고 끝 화면에 모두 보인다). 다 열리면
 *   진짜 카드로 기록을 다시 돌린다(`checkOnecardTable`).
 */

/** 원카드 화면에서 함께 쓰는 칸 */
export interface OnecardViewLike {
  hand: string[];
  decision: unknown;
}

/** 원카드 멘탈 포커에 필요한 엔진 모양(판 끝 검증 모양 + 진행에 쓰는 것) */
export interface OnecardTableSpec<
  Rules,
  State,
  View extends OnecardViewLike,
  Action,
  Event,
> extends OnecardFairSpec<Rules, State, Action, Event> {
  /** 화투 카드 표 약속(`HwatuFairSpec`)과 가른다 */
  readonly kind: "onecard";
  /** 자리별 처음 손패 장 수 */
  handSizes(rules: Rules): number[];
  viewOf(state: State, seat: number): View;
  pendingSeats(state: State): number[];
  /** 이 행동으로 모두에게 보일 내 카드(낼 카드) */
  revealsOf(action: Action): string[];
  /** 엔진이 다시 섞기를 기다린다 */
  reshuffling(state: State): boolean;
  /** 다시 섞기 행동인가(방장 기기가 넣는다) */
  isReshuffle(action: Action): boolean;
  /** 진짜 카드 화면을 다시 계산한다(손패 정렬, 낼 수 있는 수) */
  refreshView(view: View): View;
  /**
   * 이 화면에서 다음 한 걸음으로 게임이 끝날 수 있나(그 걸음 전에 방장이 열쇠를 모두 달라고 한다). 참가자는 남의 패를 몰라
   * 넉넉히 보고, 정말 끝나는 행동이었는지는 게임 끝에 약속(`EndPromise`)으로 본다
   */
  endsNext(view: View): boolean;
  /** 파산한 사람의 패를 다시 섞기에 넣는 게임. 그 패는 본인만 알아서 다시 섞기 전에 본인 기기가 연다 */
  readonly bankruptHand?: {
    /** 이 화면의 버린 더미 */
    pile(view: View): readonly string[];
    /** 이 화면이 내 패를 열 때면 파산하는 장 수, 아니면 null */
    opensAt(rules: Rules, view: View): number | null;
  };
  /** 덱(없으면 54장). 시험이 짧은 덱으로 다시 섞기를 일으킬 때 */
  readonly deckCards?: readonly Card[];
}

/** 모두에게 여는 자리의 주인 */
const PUBLIC = -1;

/** 이 게임의 판 번호(원카드는 한 게임이 한 판) */
const ROUND = 1;

type Prepared<Action> =
  | { ok: true; action: Action }
  | { ok: false; error: string; why?: "keys" };

/**
 * 판 끝 검증: 처음 펼칠 때 모두에게 연 더미 자리(특수 카드 다시 펴기)를 엔진이 다시 편 것과 맞춰 본 뒤,
 * 나머지를 `checkOnecardReplay`로 본다(그 함수는 걸음마다의 뽑기만 센다). 게임 끝에만 부른다: 기록 끝까지,
 * 모든 덱 조각을 이어 본다(`complete`)
 */
export function checkOnecardTable<Rules, State, Action, Event>(
  spec: OnecardFairSpec<Rules, State, Action, Event>,
  rules: Rules,
  seed: number,
  log: readonly OnecardLogged<Action>[],
  deals: ReadonlyMap<number, OnecardRoundDeal>,
  requests: {
    of(round: number): readonly { to: number }[];
    deviceOf(seat: number): number;
  },
  flipsOf: (events: readonly Event[]) => number,
  options: { promised?: EndPromise | null } = {},
): OnecardReplayCheck<State> {
  const first = deals.get(ROUND);
  // 덱이 열리지 않았으면 다시 계산할 것이 없다. 그만둔 게임은 그럴 수 있고(끊긴 사람 열쇠가 없다), 끝까지 친 게임이면 누구
  // 열쇠가 없는지 게임 끝 검증이 본다(웹 `net/end-verdict.ts`). 이미 낸 카드·뽑은 카드는 열 때마다 그 자리에서 확인했다(낸다고 한
  // 카드와 연 카드, 열쇠 증명, 더미 차례).
  if (!first) return nothingOpened();
  const flips = flipsOf(spec.createMatch(rules, seed, first.preset).events);
  const asked = requests.of(ROUND);
  const lead = asked.slice(0, flips);
  if (lead.length < flips || lead.some((r) => r.to !== PUBLIC))
    return {
      ok: false,
      index: -1,
      seat: 0,
      reason: "방장이 처음 카드를 엔진과 다르게 다시 폈어요.",
    };
  return checkOnecardReplay(
    spec,
    rules,
    seed,
    log,
    deals,
    {
      of: (round) =>
        (round === ROUND ? asked.slice(flips) : requests.of(round)) as never,
      deviceOf: requests.deviceOf,
    },
    // 원카드는 한 게임이 한 판이고, 이 검증은 게임이 끝나 모든 덱 조각을 연 뒤에만 돈다(방장 `verify`,
    // 참가자 `tryVerify`). 그래서 덱 사슬을 기록 끝까지 잇는다.
    { complete: true, promised: options.promised ?? null },
  );
}

export interface OnecardHostHooks<State, Action> {
  state(): State;
  log(): readonly OnecardLogged<Action>[];
  refresh(): void;
  broadcast(message: FairWire | FairControl): void;
  onIncident(incident: Incident): void;
}

/** 원카드 진행에서 방장·참가자가 함께 쓰는 것 */
abstract class OnecardSide<
  Rules,
  State,
  View extends OnecardViewLike,
  Action,
  Event,
> {
  readonly spec: OnecardTableSpec<Rules, State, View, Action, Event>;
  readonly rules: Rules;
  readonly seed: number;
  readonly device: FairDevice;
  readonly deck: OnecardDeck;
  readonly deals = new Map<number, OnecardRoundDeal>();
  protected readonly guests: Set<number>;
  protected readonly clock: Clock;
  /** 게임이 끝났다(그만두기 포함) */
  protected over = false;
  private quitEarly = false;
  /** 기다리는 조건들(`until`). 게임이 끝나면 다시 본다 */
  private readonly probes = new Set<() => void>();
  /** 방장이 열쇠를 모두 달라고 했다. 내가 아직 내지 않았으면 내 열쇠도 기다리는 것으로 보인다 */
  protected asked = false;
  /** 판 끝에 덜 온 열쇠를 기다리면 화면에 알린다 */
  readonly keyWait: KeyWait;
  private busy: BusyReason | null = null;
  private readonly busyListeners = new Set<(busy: BusyReason | null) => void>();

  constructor(options: {
    id: number;
    spec: OnecardTableSpec<Rules, State, View, Action, Event>;
    rules: Rules;
    seed: number;
    guestSeats: readonly number[];
    group: GroupName;
    send: (message: FairWire) => void;
    onIncident: (incident: Incident) => void;
    restore?: Record<number, PartySnapshot>;
    /** 새로고침 전에 탭에 다 남기지 못한 마지막 판(참가자만, `FairDeviceOptions.lostUpTo`) */
    lostUpTo?: number;
    /** 새로고침 전에 방장이 전과 다르게 이어 가 멈췄다(`UndoneWatch`, 참가자만) */
    sealed?: boolean;
    hostLink?: () => string | null;
    /** 시험 전용 난수원(`FairDeviceOptions.testRandom`). 제품은 넘기지 않는다 */
    testRandom?: SeededTestRandom;
    clock?: Clock;
    /** 시험용 작은 덱 */
    cards?: readonly Card[];
    /** 놓친 열쇠를 방장에게 다시 청한다(참가자만) */
    onKeysMissing?: () => void;
  }) {
    this.spec = options.spec;
    this.rules = options.rules;
    this.seed = options.seed;
    this.guests = new Set(options.guestSeats);
    this.clock = options.clock ?? realClock;
    this.device = new FairDevice({
      id: options.id,
      group: options.group,
      send: options.send,
      clock: this.clock,
      sealed: options.sealed ?? false,
      hostLink: options.hostLink,
      lostUpTo: options.lostUpTo,
      ...(options.restore ? { restore: options.restore } : {}),
      ...(options.testRandom ? { testRandom: options.testRandom } : {}),
    });
    this.deck = new OnecardDeck({
      device: this.device,
      devices: [0, ...[...this.guests].sort((a, b) => a - b)],
      deviceOf: (seat) => this.deviceOf(seat),
      onIncident: options.onIncident,
      clock: this.clock,
      onKeysMissing: options.onKeysMissing,
      ...((options.cards ?? options.spec.deckCards)
        ? { cards: options.cards ?? options.spec.deckCards }
        : {}),
    });
    this.deck.onOpened((round) => {
      const real = this.deck.roundDeal(round);
      if (real) this.deals.set(round, real);
      this.opened(round);
    });
    this.keyWait = new KeyWait({
      clock: this.clock,
      missing: () => this.waitingFor(),
      ask: options.onKeysMissing,
    });
    this.deck.watch(() => {
      this.updateBusy();
      this.keyWait.check();
    });
    this.device.on("keys", () => this.keyWait.check());
  }

  /** 모두 열기로 했는데 열쇠를 다 내지 않은 기기. 그만둔 게임은 기다리지 않는다 */
  private waitingFor(): number[] {
    if (this.halted || this.quitEarly) return [];
    const folding = this.unopenedFolded();
    if (folding.length > 0) return folding;
    if (!this.asked && !this.deck.rounds.get(ROUND)?.allRevealed) return [];
    return this.missing();
  }

  /** 다시 섞기에 넣을 파산한 사람의 패를 아직 열지 않은 기기(방장만 안다) */
  protected unopenedFolded(): number[] {
    return [];
  }

  /** 판이 다 열리지 않았으면 열쇠를 다 내지 않은 기기 */
  protected missing(): number[] {
    if (this.deals.has(ROUND)) return [];
    const late = this.deck
      .dealsOf(ROUND)
      .flatMap((deal) => this.device.missingFrom(deal));
    return [...new Set(late)].sort((a, b) => a - b);
  }

  /** 화면 띠(`bindFair`)가 섞는 중을 듣는 곳. 화투의 `coordinator`와 같은 자리 */
  get coordinator(): {
    onBusy(listener: (busy: BusyReason | null) => void): () => void;
    onOpened(listener: (round: number) => void): () => void;
    incident(incident: Incident): void;
    readonly keyWait: KeyWait;
  } {
    return this;
  }

  /** 판의 카드가 다 열릴 때마다 부른다(`OnecardDeck.onOpened`) */
  onOpened(listener: (round: number) => void): () => void {
    return this.deck.onOpened(listener);
  }

  /** 판을 멈추고 알린다(`OnecardDeck.incident`) */
  incident(incident: Incident): void {
    this.deck.incident(incident);
  }

  deviceOf(seat: number): number {
    return this.guests.has(seat) ? seat : 0;
  }

  get halted(): boolean {
    return this.deck.halted;
  }

  /** 섞고 나누는 중이거나 다시 섞는 사슬이 도는 중이면 "deal" */
  onBusy(listener: (busy: BusyReason | null) => void): () => void {
    this.busyListeners.add(listener);
    listener(this.busy);
    return () => this.busyListeners.delete(listener);
  }

  /** 게임이 끝났다(그만두기면 `quit`): 다시 섞던 중이어도 섞는 중 표시를 끈다 */
  protected gameOver(quit: boolean): void {
    this.over = true;
    this.quitEarly = quit;
    this.updateBusy();
    this.keyWait.check();
    for (const probe of [...this.probes]) probe();
  }

  private updateBusy(): void {
    const reason: BusyReason | null =
      !this.over &&
      (!this.deck.segmentReady(ROUND, 0) ||
        this.deck.reshuffling(ROUND) ||
        !this.deck.dealtHere(ROUND))
        ? "deal"
        : null;
    if (reason === this.busy) return;
    this.busy = reason;
    for (const l of this.busyListeners) l(reason);
  }

  /** 판이 다 열리고 조각별 확인을 지났다 */
  protected abstract opened(round: number): void;

  /** 다시 섞은 조각을 연다. 판을 이미 다 열었어도 새 조각까지 열어야 판의 진짜 패를 안다 */
  protected reshuffle(
    segment: number,
    cards: readonly Card[],
    trusted: boolean,
  ): void {
    this.deck.reshuffle(ROUND, segment, cards, { trusted });
    if (!this.deck.roundDeal(ROUND)) this.deals.delete(ROUND);
  }

  /** 조건이 맞을 때까지 기다린다. 판을 멈추면 false. `ms`가 있으면 그만큼만 */
  protected until(cond: () => boolean, ms: number | null): Promise<boolean> {
    return new Promise((resolve) => {
      let cancelTimer: (() => void) | null = null;
      let stop: (() => void) | null = null;
      let finished = false;
      const done = (ok: boolean) => {
        if (finished) return;
        finished = true;
        stop?.();
        cancelTimer?.();
        resolve(ok);
      };
      const probe = () => {
        if (this.halted) done(false);
        else if (cond()) done(true);
      };
      stop = this.deck.watch(probe);
      const offCards = this.device.on("cards", probe);
      const offKeys = this.device.on("keys", probe);
      const prevStop = stop;
      this.probes.add(probe);
      stop = () => {
        this.probes.delete(probe);
        prevStop();
        offCards?.();
        offKeys?.();
      };
      if (ms !== null) cancelTimer = this.clock.after(ms, () => done(false));
      probe();
    });
  }

  /**
   * `seat` 자리 화면 속 자리 표를 이 기기가 아는 카드로. 못 연 카드가 있으면 null이고, `hide`면 그 카드를 빼고
   * 돌려준다(그만둔 게임, quit-views.ts)
   */
  protected reveal(view: View, seat: number, hide: boolean): View | null {
    const swapped = swapTokens(view, this.deck.knownCards(ROUND));
    if (swapped.missing === 0) return this.spec.refreshView(swapped.value);
    if (!hide) return null;
    const hidden = hideUnopenedHands(swapped.value, seat);
    return hidden ? this.spec.refreshView(hidden) : null;
  }

  /** 내 손패(자리 표)에서 이 카드가 있는 판 자리 */
  protected slotOf(hand: readonly string[], card: string): number | null {
    const known = this.deck.knownCards(ROUND);
    for (const token of hand) {
      const slot = slotOfToken(token);
      if (slot !== null && known.get(slot) === card) return slot;
    }
    return null;
  }

  /** 판 자리들의 열쇠를 공개한다(낸 카드) */
  protected revealSlots(globals: readonly number[]): void {
    const byDeal = new Map<number, number[]>();
    for (const g of globals) {
      const at = this.deck.locate(ROUND, g);
      if (!at) continue;
      byDeal.set(at.deal, [...(byDeal.get(at.deal) ?? []), at.slot]);
    }
    for (const [deal, slots] of byDeal) this.device.reveal(deal, slots, "play");
  }

  /** 그 판 자리의 카드를 다 섞었나. 섞기 전에 먹은 자리는 아직 열 수 없다 */
  protected isShuffled(global: number): boolean {
    const at = this.deck.locate(ROUND, global);
    const deck = at && this.device.ledger(at.deal)?.deck;
    return at !== null && (deck?.length ?? 0) > at.slot;
  }

  /** 조건이 맞을 때까지 기다린다. 그 전에 게임이 끝나거나 판을 멈추면 false */
  protected async untilOver(cond: () => boolean): Promise<boolean> {
    return (await this.until(() => this.over || cond(), null)) && !this.over;
  }

  /** 파산한 손패를 연다. 방금 다시 섞은 더미에서 먹고 파산했으면 그 카드는 아직 섞는 중이라 기다렸다 연다 */
  protected async openHand(globals: readonly number[]): Promise<void> {
    if (await this.untilOver(() => globals.every((g) => this.isShuffled(g))))
      this.revealSlots(globals);
  }

  /** 판 자리 하나가 모두에게(또는 이 기기에) 열렸나 */
  protected isOpen(global: number): boolean {
    const at = this.deck.locate(ROUND, global);
    return at !== null && this.device.open(at.deal, at.slot) !== null;
  }
}

/** 방장 기기 쪽 원카드 멘탈 포커 진행 */
export class OnecardHostTable<
  Rules,
  State,
  View extends OnecardViewLike,
  Action,
  Event,
> extends OnecardSide<Rules, State, View, Action, Event> {
  readonly history: { events: Event[] }[] = [];
  private readonly hooks: OnecardHostHooks<State, Action>;
  /**
   * 게임이 끝나는 걸음의 약속. 열쇠를 받은 뒤 이 걸음을 바꾸지 않으려고, 열쇠가 다 올 때까지 기다렸다 그대로 넣는다. 기록이
   * 거기까지 왔으면 지난 약속이다
   */
  private promise: EndPromise | null = null;
  private checked = false;

  constructor(options: {
    spec: OnecardTableSpec<Rules, State, View, Action, Event>;
    rules: Rules;
    seed: number;
    guestSeats: readonly number[];
    group: GroupName;
    hooks: OnecardHostHooks<State, Action>;
    restore?: Record<number, PartySnapshot>;
    /** 시험 전용 난수원(`FairDeviceOptions.testRandom`). 제품은 넘기지 않는다 */
    testRandom?: SeededTestRandom;
    clock?: Clock;
    cards?: readonly Card[];
  }) {
    super({
      ...options,
      id: 0,
      send: (m) => options.hooks.broadcast(m),
      onIncident: (i) => options.hooks.onIncident(i),
    });
    this.hooks = options.hooks;
    this.device.on("cards", () => this.hooks.refresh());
    this.deck.watch(() => this.hooks.refresh());
  }

  /**
   * 처음 덱을 섞고 나눈다. 처음 카드가 특수 카드면 다시 펼 자리를 모두에게 연다. 엔진에 넣을 처음 패를 돌려준다.
   * 모두가 열어 줄 때까지 시간을 재지 않고 기다린다. 끊긴 사람을 얼마나 기다릴지는 방이 정한다
   */
  async firstDeal(): Promise<OnecardPreset | null> {
    this.deck.beginRound(ROUND, this.spec.handSizes(this.rules));
    if (!(await this.until(() => this.deck.dealtHere(ROUND), null)))
      return null;
    for (let guard = 0; guard < 64; guard++) {
      const preset = this.deck.presetFor(ROUND);
      if (!preset) return null;
      try {
        this.spec.createMatch(this.rules, this.seed, preset);
        return preset;
      } catch {
        // 다시 펼 카드를 아직 모른다: 더미 맨 위를 모두에게 연다.
      }
      const drawn = this.deck.draw(ROUND, PUBLIC, 1)[0];
      if (!drawn) return null;
      this.hooks.broadcast({
        t: "fp",
        k: "deck",
        deal: drawn.deal,
        slot: drawn.slot,
        to: PUBLIC,
      });
      if (!(await this.until(() => this.isOpen(drawn.global), null)))
        return null;
    }
    return null;
  }

  /** 상태 속 자리 표 가운데 모두에게 열린 것을 진짜 카드로 */
  private public(state: State): State {
    return swapTokens(state, this.deck.publicCards(ROUND)).value;
  }

  /** 다시 섞기를 기다리면 그 조각의 새 더미(자리 표)를 넣는다 */
  private withRefill(state: State): State {
    if (!this.spec.reshuffling(state)) return this.spec.withRefill(state, null);
    const segment = this.spec.reshufflesOf(state) + 1;
    return this.spec.withRefill(state, this.deck.refillFor(ROUND, segment));
  }

  step(input: State, seat: number, action: Action) {
    const state = this.withRefill(this.public(input));
    try {
      const result = this.spec.step(state, seat, action);
      if (!result.ok) return result;
      return {
        ...result,
        state: this.spec.withRefill(result.state, null),
      };
    } catch (e) {
      return {
        ok: false as const,
        error: e instanceof Error ? e.message : String(e),
      };
    }
  }

  after(state: State, events: readonly Event[]): void {
    this.history.push({ events: [...events] });
    if (!this.spec.gameOver(state)) return;
    this.gameOver(isRetired(state));
    // 끝내기(retire)로 끝난 게임은 열지 않는다(끊긴 사람 열쇠가 없다).
    if (!isRetired(state)) this.deck.revealAll(ROUND);
    this.verify();
  }

  /** 약속하고 아직 기록에 넣지 않은 걸음. 새로고침한 방장은 이 걸음부터 한다 */
  get promised(): EndPromise | null {
    const { promise } = this;
    return promise?.at === this.hooks.log().length ? promise : null;
  }

  protected opened(_round: number): void {
    this.verify();
  }

  /** 다 열렸고 게임이 끝났으면 참가자에게 기록을 보내고 방장 기기도 다시 계산해 본다 */
  private verify(): void {
    if (!this.over || !this.deals.has(ROUND)) return;
    this.hooks.broadcast({
      t: "fp",
      k: "log",
      deal: ROUND,
      log: [...this.hooks.log()] as never,
    });
    if (this.checked) return;
    this.checked = true;
    const checked = checkOnecardTable(
      this.spec,
      this.rules,
      this.seed,
      this.hooks.log(),
      this.deals,
      {
        of: (r) => this.deck.requestsOf(r),
        deviceOf: (seat) => this.deviceOf(seat),
      },
      flipCount,
      { promised: this.promise },
    );
    if (!checked.ok)
      this.deck.incident({ seat: checked.seat, reason: checked.reason });
  }

  snapshot(): {
    history: { events: Event[] }[];
    device: Record<number, PartySnapshot>;
    deck: OnecardDeckSnapshot;
    promise?: EndPromise;
  } {
    return {
      history: this.history.map((h) => ({ events: h.events })),
      device: this.device.snapshotAll(),
      deck: this.deck.snapshot(),
      ...(this.promise ? { promise: this.promise } : {}),
    };
  }

  /** 새로고침한 방장: 덱 조각과 연 더미 자리를 되살린다(같은 열쇠) */
  resume(
    saved: ReturnType<
      OnecardHostTable<Rules, State, View, Action, Event>["snapshot"]
    >,
  ): void {
    this.history.push(...saved.history);
    this.deck.resume(saved.deck);
    this.promise = saved.promise ?? null;
    if (this.spec.gameOver(this.hooks.state())) {
      this.gameOver(isRetired(this.hooks.state()));
      this.verify();
    }
    this.resumed = this.device.settled();
  }

  /** 새로고침한 방장: 남긴 카드 열쇠를 모두 되살린 때 */
  private resumed: Promise<void> | null = null;

  /**
   * 방장 기기 자리(방장·컴퓨터) 화면을 내 카드로 바꾼다. 아직 못 연 카드가 있으면 null, 그만둔 게임의 끝 화면이면
   * 그 카드를 뺀다
   */
  viewFor(seat: number, view: View): View | null {
    if (this.deviceOf(seat) !== 0) return view;
    return this.reveal(view, seat, isRetired(view));
  }

  pendingSeats(state: State): number[] {
    return this.spec.pendingSeats(state);
  }

  async prepare(
    _input: State,
    seat: number,
    action: Action,
  ): Promise<Prepared<Action>> {
    if (this.resumed) await this.resumed;
    if (this.halted) return { ok: false, error: "판을 멈췄어요." };
    const state = this.hooks.state();
    let out = action;
    // 다시 섞기: 파산한 사람의 패가 열리면 버린 더미(맨 위 빼고)와 함께 알리고 새 섞기 사슬을 시작한다.
    if (this.spec.isReshuffle(action)) {
      if (!this.spec.reshuffling(state))
        return { ok: false, error: "다시 섞을 때가 아니에요." };
      const segment = this.spec.reshufflesOf(state) + 1;
      if (this.deck.reshuffles(ROUND) < segment) {
        if (!(await this.foldedOpened(state)))
          return { ok: false, error: "판을 멈췄어요." };
        const cards = this.spec.reshufflePool(this.public(state));
        const message = onecardReshuffleMessage(
          ROUND,
          segment,
          cards as Card[],
        );
        this.hooks.broadcast(message);
        this.reshuffle(segment, cards as Card[], true);
      }
      out = {
        ...(action as object),
        order: this.deck.refillFor(ROUND, segment) ?? [],
      } as Action;
    }
    const hand = this.spec.viewOf(state, seat).hand;
    const reveals = this.spec.revealsOf(action);
    if (reveals.length > 0) {
      if (!this.spec.pendingSeats(state).includes(seat))
        return outOfTurn(() => this.step(state, seat, action));
      let slots: number[];
      if (this.deviceOf(seat) === 0) {
        slots = [];
        for (const card of reveals) {
          if (hand.includes(card)) continue;
          const slot = this.slotOf(hand, card);
          if (slot === null) return { ok: false, error: "손에 없는 카드예요." };
          slots.push(slot);
        }
        if (slots.length > 0) {
          this.revealSlots(slots);
          out = { ...(out as object), fairSlots: slots } as Action;
        }
      } else {
        const claimed = (action as { fairSlots?: unknown }).fairSlots;
        slots = Array.isArray(claimed)
          ? claimed.filter((s): s is number => Number.isInteger(s))
          : [];
        // 게임이 끝나 카드가 다 열렸으면 손패가 진짜 카드다(늦게 닿은 행동은 엔진이 거절한다).
        const cards = this.deck.knownCards(ROUND);
        const holds = (s: number) =>
          hand.includes(`?_${s}`) || hand.includes(cards.get(s) ?? "");
        if (!slots.every(holds)) {
          this.deck.incident({
            seat,
            reason: "자기 손에 없는 자리의 카드를 내려 했어요.",
          });
          return { ok: false, error: "자기 손에 없는 자리의 카드예요." };
        }
      }
      if (slots.length > 0) {
        if (
          !(await this.until(
            () => slots.every((s) => this.isOpen(s)),
            KEY_WAIT_MS,
          ))
        )
          return keysLate();
        const known = this.deck.knownCards(ROUND);
        const opened = new Set([...slots.map((s) => known.get(s)), ...hand]);
        if (reveals.some((c) => !opened.has(c))) {
          const reason = "낸다고 한 카드와 실제로 연 카드가 달라요.";
          this.deck.incident({ seat, reason });
          return { ok: false, error: reason };
        }
      }
    }
    // 엔진을 한 걸음 미리 돌려 보고 더미를 누구에게 몇 장 여는지, 게임이 끝나는지 본다.
    // 새로고침한 방장은 약속한 걸음에 쓸 더미를 이미 열어 두었을 수 있다. 연 수가 아니라 지난 걸음들이 쓴 수부터 센다.
    const before = this.history.reduce(
      (n, h) => n + flipCount(h.events) + this.spec.drawsOf(h.events).length,
      0,
    );
    for (let guard = 0; guard < 8; guard++) {
      if (this.halted) return { ok: false, error: "판을 멈췄어요." };
      const dry = this.step(this.hooks.state(), seat, out);
      if (!dry.ok) {
        // 자리 표로는 끝나던 걸음이 진짜 카드로는 규칙에 맞지 않는다. 화면이 주지 않는 행동을 보낸 것이다.
        if (this.promised) this.incident(promiseBroken(this.deviceOf(seat)));
        return dry;
      }
      const uses = this.spec.drawsOf(dry.events);
      const asked = this.deck.requestsOf(ROUND).length - before;
      for (const use of uses.slice(asked)) {
        const to = use === null ? PUBLIC : this.deviceOf(use);
        const by = { at: this.hooks.log().length, seat, action: out };
        const drawn = this.deck.draw(ROUND, to, 1, by)[0];
        if (!drawn)
          return { ok: false, error: "더미 자리가 엔진과 맞지 않아요." };
        this.hooks.broadcast({
          t: "fp",
          k: "deck",
          deal: drawn.deal,
          slot: drawn.slot,
          to,
          by,
        });
      }
      const over = this.spec.gameOver(dry.state) && !isRetired(dry.state);
      if (over && !this.deals.has(ROUND)) {
        // 게임이 끝나는 걸음 전에 모든 열쇠를 공개한다(끝 화면에 모든 손패가 보인다).
        const end = { at: this.hooks.log().length, seat, action: out };
        this.promise = end;
        this.hooks.broadcast({ t: "fp", k: "all", deal: ROUND, end });
        this.deck.revealAll(ROUND);
        if (!(await this.until(() => this.deals.has(ROUND), null)))
          return { ok: false, error: "판을 멈췄어요." };
        continue;
      }
      break;
    }
    return { ok: true, action: out };
  }

  /** 다시 섞기에 넣으려고 열리기를 기다리는 파산한 사람의 패(판 자리) */
  private folding: number[] = [];

  protected override unopenedFolded(): number[] {
    // 한 장이라도 아직 섞는 중이면 패를 열 수 없다. 섞을 차례인 사람을 기다린다
    if (!this.folding.every((global) => this.isShuffled(global))) return [];
    const late = this.folding.flatMap((global) => {
      const at = this.deck.locate(ROUND, global);
      return at ? this.device.missingKeys(at.deal, at.slot) : [];
    });
    return [...new Set(late)].sort((a, b) => a - b);
  }

  /**
   * 다시 섞을 카드가 모두 열릴 때까지 기다린다. 버린 더미는 이미 열렸고, 파산한 사람의 패는 본인 기기가 다시 섞기를 기다리는
   * 화면을 보고 연다. 열지 않은 패를 빼고 섞지 않는다. 모두 같은 카드로 섞어야 한다. 그 전에 게임이 끝나거나 판을 멈추면
   * false
   */
  private async foldedOpened(state: State): Promise<boolean> {
    const hidden = this.spec
      .reshufflePool(this.public(state))
      .flatMap((card) => slotOfToken(card) ?? []);
    if (hidden.length === 0) return true;
    const mine = new Set(this.deck.heldSlots(ROUND));
    void this.openHand(hidden.filter((slot) => mine.has(slot)));
    this.folding = hidden;
    this.keyWait.check();
    const opened = await this.untilOver(() =>
      hidden.every((slot) => this.isOpen(slot)),
    );
    this.folding = [];
    this.keyWait.check();
    return opened;
  }

  receive(message: FairWire | FairControl, from: number, stored = false): void {
    switch (message.k) {
      case "chain":
      case "keys":
      case "sproof":
      case "cproof":
      case "handover":
        this.device.receive(message, from, false, stored);
        break;
    }
  }
}

/** 엔진이 처음 카드를 다시 편 횟수(`flipAgain` 사건) */
export function flipCount(events: readonly unknown[]): number {
  return events.filter((e) => (e as { type?: string }).type === "flipAgain")
    .length;
}

/** 참가자 기기 쪽 원카드 멘탈 포커 진행 */
export class OnecardGuestSeat<
  Rules,
  State,
  View extends OnecardViewLike,
  Action,
  Event,
> extends OnecardSide<Rules, State, View, Action, Event> {
  readonly seat: number;
  private readonly queue: { view: View; events: Event[] }[] = [];
  readonly hostSteps = new HeardSteps();
  private readonly watch: UndoneWatch;
  private last: View | null = null;
  private lastReal: View | null = null;
  private readonly logs = new Map<number, OnecardLogged<Action>[]>();
  private readonly verified = new Set<number>();
  private started = false;
  /** 끝까지 친 게임의 끝 화면을 받았다(그만둔 화면은 아니다) */
  private finished = false;
  /** 받은 차례대로, 앞서 온 열쇠를 다 처리한 뒤에 보는 방장 알림(더미 열기·다시 섞기) */
  private control: Promise<void> = Promise.resolve();
  /** 열쇠를 모두 공개하기로 했다. 앞서 온 열쇠를 처리하느라 공개가 조금 늦어도 여기서 안다 */
  private opening = false;
  /** 지금까지 받은 덱 조각 수(처음 덱이 1). 다시 섞으면 새 조각의 열쇠는 그 조각에서 다시 판단해 낸다 */
  private piece = 1;
  /** 방장 화면을 믿고 낸 열쇠. 한 게임이 한 판이라 판 번호 자리에 덱 조각 수(`piece`)를 적는다 */
  readonly releases: KeyReleases;
  /** 판이 끝나는 걸음 전에 열쇠를 모두 달라는 방장의 요청 */
  private readonly requests = new EndRequests<View>({
    judge: (view, piece) => {
      if (piece < this.piece || isRetired(view)) return "drop";
      if (this.releases.gaveAll(piece)) return "again";
      return this.spec.endsNext(view) ? "open" : "wait";
    },
    open: (_piece, end) => this.openAll(end),
    refuse: (reason) => this.deck.incident({ seat: 0, reason }),
    hostPromises: () => this.options.hostPromises(),
    stuckOnOldHost: (stuck) => this.keyWait.stuckOnOldHost(stuck),
    promised: (piece) => this.releases.promised(piece),
    sentByMe: (action) => this.options.sentByMe(action),
    seat: () => this.seat,
  });
  readonly oneRound = true;
  private readonly quit = new QuitViews({
    revealed: (round) =>
      (this.opening || this.deck.rounds.get(round)?.allRevealed === true) &&
      !this.deals.has(round),
    whenOpened: (round) => this.whenOpened(round),
    flush: () => this.flush(),
  });

  constructor(
    private readonly options: {
      spec: OnecardTableSpec<Rules, State, View, Action, Event>;
      rules: Rules;
      seed: number;
      seat: number;
      guestSeats: readonly number[];
      group: GroupName;
      broadcast: (message: FairWire | FairControl) => void;
      onIncident: (incident: Incident) => void;
      onSnapshot: (view: View, events: Event[], late?: LateView<View>) => void;
      onVerify: (round: number, log: OnecardLogged<Action>[]) => void;
      restore?: Record<number, PartySnapshot>;
      /** 새로고침 전에 탭에 다 남기지 못한 마지막 판(`FairDeviceOptions.lostUpTo`) */
      lostUpTo?: number;
      /** 새로고침 전에 방장에게 들은 것(`keptHeard`) */
      heard?: KeptHeard;
      /** 새로고침 전에 방장 화면을 믿고 낸 열쇠(`KeyReleases`) */
      released?: readonly KeyRelease[];
      sealed?: boolean;
      /** 방장 화면을 믿고 열쇠를 내기 직전: 새로고침에 대비해 남긴다 */
      onRelease?: () => void;
      /** 내가 이 행동을 보내고 결과를 기다리나(방장 시계가 넣는 행동이면 참) */
      sentByMe: (action: unknown) => boolean;
      /** 방장이 판을 끝내는 걸음을 약속하는 화면이라고 했다. 안내에만 쓴다 */
      hostPromises: () => boolean;
      /** 마지막으로 확인한 방장 연결. 바뀌면 방장이 새로고침한 것이다 */
      hostLink?: () => string | null;
      /** 다른 기기의 열쇠가 덜 와 판이 멈췄다: 방장에게 놓친 것을 다시 청한다 */
      onKeysMissing?: () => void;
      /** 시험 전용 난수원(`FairDeviceOptions.testRandom`). 제품은 넘기지 않는다 */
      testRandom?: SeededTestRandom;
      clock?: Clock;
      cards?: readonly Card[];
    },
  ) {
    super({
      ...options,
      id: options.seat,
      send: (m) => options.broadcast(m),
    });
    this.seat = options.seat;
    // 원카드는 몇 장만 여는 화면을 남기지 않는다(파산 손패는 `addSome`)
    this.releases = new KeyReleases(
      options.released,
      () => options.onRelease?.(),
      0,
      options.hostLink,
    );
    this.watch = new UndoneWatch({
      steps: this.hostSteps,
      device: this.device,
      incident: (incident) => this.deck.incident(incident),
      hostLink: options.hostLink,
      released: options.released,
      heard: options.heard,
    });
    for (const slot of options.heard?.discarded ?? [])
      this.deck.discarded.add(slot);
    this.deck.watch(() => this.flush());
    this.device.on("cards", () => this.flush());
    this.device.on("keys", () => this.joinOpened());
  }

  get waiting(): boolean {
    return this.queue.length > 0;
  }

  /** 이 판의 카드가 모두 열릴 때까지 기다린다. `ms`가 지나면 false */
  whenOpened(round: number, ms = 30_000): Promise<boolean> {
    if (this.deals.has(round)) return Promise.resolve(true);
    return this.until(() => this.deals.has(round), ms);
  }

  /** 끝 기록 뒤에 온 방장의 화면. 게임에는 쓰지 않고, 다시 섞은 카드를 청한 것의 답으로만 센다 */
  heardHost(): void {
    this.deck.heardHost();
  }

  /**
   * 다시 섞은 카드가 모두에게 열린 것을 다 볼 때까지 기다린다. `ms`가 지나거나 `gone`이 끝나거나 판이 멈추면 false.
   * 기본값은 `ONECARD_SHOWN_ASKS`만큼 청해 답을 받고도 한 번 더 기다릴 수 있는 시간이다
   */
  async whenRefillsShown(
    gone: Promise<unknown>,
    ms = KEY_ASK_MS * (ONECARD_SHOWN_ASKS + 2),
  ): Promise<boolean> {
    await this.settled();
    // 마지막 일이 다시 섞기였으면 앞서 닿은 열쇠를 아직 푸는 중일 수 있다. 방장이 이미 나갔어도 받은 것까지는 본다.
    await this.device.settled();
    if (!this.deck.unshown) return true;
    await Promise.race([gone, this.until(() => !this.deck.unshown, ms)]);
    return !this.deck.unshown;
  }

  /** 판이 다 열리지 않았으면 열쇠를 다 내지 않은 다른 기기(한 게임이 한 판이라 판 번호는 보지 않는다) */
  owing(_round: number): number[] {
    if (this.deals.has(ROUND)) return [];
    const quit = this.pieceAtQuit();
    const late = this.deck.dealsOf(ROUND).flatMap((piece) => {
      const devices = this.device.othersOwing(piece);
      const unsure =
        piece === quit && devices.includes(0) && !this.hostOpenedAny(piece);
      return unsure ? [] : devices;
    });
    return [...new Set(late)];
  }

  /** 방장이 이 조각의 열쇠를 한 장이라도 냈다 */
  private hostOpenedAny(piece: number): boolean {
    const ledger = this.device.ledger(piece);
    return ledger?.deck.some((_, slot) => ledger.has(slot, 0)) ?? false;
  }

  /** 섞은 덱이 없는 기기. 앞 조각부터 본다 */
  shuffling(_round: number): OpenShuffle | null {
    const quit = this.pieceAtQuit();
    for (const piece of this.deck.dealsOf(ROUND)) {
      const device = this.device.shufflingAt(piece);
      if (device !== null) return { device, atQuit: piece === quit };
    }
    return null;
  }

  /**
   * 그만둔 게임에서 마지막으로 다시 섞은 조각. 그 조각의 방장 열쇠는 없는 것이 정상일 수 있다. 내 기기에서는 다 섞었어도
   * 마지막 단계가 방장에게 닿기 전에 그만뒀을 수 있다. 방장은 다 섞기 전에 더미를 열라고 하니 그 요청으로는 가리지 못한다.
   * 방장이 제 열쇠를 한 장이라도 냈으면 섞기가 끝난 것을 알았으니, 덜 낸 기기가 방장이어도 그대로 말한다
   */
  private pieceAtQuit(): number | null {
    if (!isRetired(this.last)) return null;
    return this.deck.dealsOf(ROUND).slice(1).at(-1) ?? null;
  }

  /** 게임이 시작했다(시드가 공개됐다): 처음 덱을 함께 섞는다 */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.deck.beginRound(ROUND, this.spec.handSizes(this.options.rules));
  }

  /** 다시 들어온 기기: 원카드는 한 판이라 판 진행을 되살릴 것이 없다(덱 조각은 다시 받은 알림으로 되살린다) */
  history(items: readonly { events: Event[] }[]): void {
    this.start();
    this.hostSteps.past(items);
    this.watch.checkSteps();
    this.releases.returned(this.hostSteps);
  }

  /** 이 판의 열쇠를 모두 낸다 */
  private openAll(end: EndPromise | null = null): void {
    // 이미 열었어도 되돌려진 뒤에 다시 받은 약속은 남긴다.
    if (!this.releases.add(this.piece, true, end) || this.opening) return;
    this.opening = true;
    this.later(() => this.deck.revealAll(ROUND));
  }

  /** 방장이 끝내기 앞에서 한 약속. 따르지 못하고 뒤늦게 안 것도 */
  get promisedEnd(): EndPromise | null {
    return this.releases.lastPromise ?? this.requests.missed;
  }

  /**
   * 파산했고 다시 섞기를 기다리면 내 패를 연다. 다시 섞을 카드에 들어가고, 그 카드를 아는 기기는 나뿐이다. 파산했다는 것은
   * 방장의 말이라, 이 기기가 센 손패도 파산하는 장 수가 되어야 연다. 다시 받은 화면이면 놓쳤을 수 있어 또 연다
   */
  private openIfBankrupt(view: View, step: number): void {
    const { bankruptHand } = this.spec;
    if (!bankruptHand) return;
    this.sawPile(bankruptHand.pile(view));
    const atLeast = bankruptHand.opensAt(this.rules, view);
    if (atLeast === null) return;
    this.later(() => {
      this.sawPile(bankruptHand.pile(view));
      const held = this.deck.heldSlots(ROUND);
      if (held.length < atLeast) return;
      // 낸 카드를 다 남기지 못했으면 손패를 실제보다 많이 셌을 수 있다. 낸 카드는 다시 섞은 뒤에도 이어서 세므로 어느 섞기에서
      // 잃었는지는 가리지 않는다.
      if (this.options.lostUpTo && this.options.restore) {
        this.watch.stop();
        return;
      }
      if (!this.releases.addSome(this.piece, view, step)) return;
      void this.openHand(held);
    });
  }

  /** 버린 더미에서 내가 낸 카드를 새로 봤으면 탭에 남긴다 */
  private sawPile(pile: readonly string[]): void {
    const before = this.deck.discarded.size;
    this.deck.sawPile(ROUND, pile);
    if (this.deck.discarded.size > before) this.options.onRelease?.();
  }

  /** 새로고침에 대비해 남길 것: 방장에게 들은 것과 내가 낸 카드 */
  get keptHeard(): KeptHeard {
    return { ...this.watch.kept, discarded: [...this.deck.discarded] };
  }

  /** 그만둔 끝 화면을 받았고 다른 사람이 모두 열쇠를 냈으면 나도 낸다(`HwatuGuestSeat.joinOpened`) */
  private joinOpened(): void {
    if (!isRetired(this.last)) return;
    const deals = this.deck.dealsOf(ROUND);
    if (deals.length > 0 && deals.every((d) => this.device.othersOpened(d)))
      this.openAll();
  }

  /** 방장 원본 화면을 내가 아는 카드로 바꾼다. 아직 못 열었으면 null */
  openView(view: View): View | null {
    return this.reveal(view, this.seat, false);
  }

  snapshot(view: View, events: Event[], resync = false): void {
    const step = this.hostSteps.shownAt(resync);
    if (!resync) this.hostSteps.repeats(events);
    this.watch.checkSteps();
    this.deck.heardHost();
    const back = this.releases.receive(view, step);
    if (back) this.deck.incident({ seat: 0, reason: back });
    this.last = view;
    // 끝까지 친 게임은 방장이 달라고 하지 않아도(그 요청을 놓쳤어도) 모두 연다.
    if (isOver(view) && !isRetired(view)) {
      this.finished = true;
      this.openAll();
    }
    this.requests.seen(view, resync);
    this.openIfBankrupt(view, step);
    this.queue.push({ view, events: resync ? [] : events });
    // 끝까지 친 게임은 덱을 모두 여니 기다린다. 그만둔 게임이면 앞에 붙잡아 둔 화면(방금 먹은 카드를 기다리던 것)도
    // `quit`이 정하는 때에 못 연 카드를 빼고 넘긴다.
    if (isRetired(view)) {
      this.joinOpened();
      this.gameOver(true);
      this.quit.end(ROUND);
    }
    this.flush();
  }

  /** 붙잡아 둔 화면이 지금 방장 아닌 다른 기기의 열쇠를 기다리나, 그렇게 기다린 마지막 시각 */
  private readonly others = { waiting: false, until: null as number | null };

  /**
   * 방장 아닌 다른 기기의 열쇠를 마지막으로 기다린 시각(`Clock.now`). 그때까지 화면이 늦은 것은 방장 탓이 아니다.
   * 방장의 열쇠만 남은 동안은 넣지 않는다
   */
  othersWaitedUntil(): number | null {
    return this.others.until;
  }

  /** 맨 앞 화면이 기다리는 열쇠를 다시 본다 */
  private noteOthers(view: View | null): void {
    if (this.others.waiting) this.others.until = this.clock.now();
    this.others.waiting =
      view !== null &&
      unknownSlots(view, this.deck.knownCards(ROUND)).some((global) => {
        const at = this.deck.locate(ROUND, global);
        const ledger = at && this.device.ledger(at.deal);
        return this.deck.devices.some(
          (d) => d !== 0 && d !== this.seat && !ledger?.has(at?.slot ?? -1, d),
        );
      });
  }

  private flush(): void {
    this.noteOthers(this.queue[0]?.view ?? null);
    while (this.queue.length > 0) {
      const next = this.queue[0] as { view: View; events: Event[] };
      const open = () => this.reveal(next.view, this.seat, false);
      const opened = open();
      const real =
        opened ??
        (this.quit.mayHide(ROUND)
          ? this.reveal(next.view, this.seat, true)
          : null);
      if (!real) return;
      this.queue.shift();
      this.lastReal = real;
      this.options.onSnapshot(real, next.events, opened ? undefined : open);
    }
  }

  /** 보내기 전에: 낼 카드의 열쇠를 공개하고 그 판 자리를 행동에 싣는다 */
  outgoing(action: Action): Action | null {
    if (this.waiting || !this.last || !this.lastReal) return null;
    const reveals = this.spec.revealsOf(action);
    if (reveals.length === 0) return action;
    const slots: number[] = [];
    for (const card of reveals) {
      // 열쇠를 모두 낸 뒤에도 게임이 이어질 수 있다(다른 사람 열쇠가 늦어 끝내는 걸음을 물렸다). 손패가 이미 진짜 카드다.
      if (this.last.hand.includes(card)) continue;
      const slot = this.slotOf(this.last.hand, card);
      if (slot === null) return null;
      slots.push(slot);
    }
    if (slots.length === 0) return action;
    this.revealSlots(slots);
    return { ...(action as object), fairSlots: slots } as Action;
  }

  /** 게임 끝 검증을 시작한다: 오지 않은 카드를 기다리던 더미 요청을 더 미루지 않는다 */
  closeDeck(): void {
    this.deckClosed = true;
    this.wakeFlip?.();
  }

  /** 지금까지 온 더미 요청과 다시 섞기를 모두 처리했다 */
  settled(): Promise<void> {
    return this.control;
  }

  /** `outgoing`이 열쇠를 공개할 판. 원카드는 한 판뿐이고, 다시 섞은 더미의 자리도 번호가 겹치지 않는다 */
  keyDeal(): number {
    return ROUND;
  }

  /** 새로고침 전에 보낸 행동을 다시 보낸다: 그 카드의 열쇠를 다시 공개한다 */
  revealAgain(action: Action): void {
    const slots = (action as { fairSlots?: number[] }).fairSlots ?? [];
    if (slots.length > 0) this.revealSlots(slots);
  }

  /** `relayed`와 `mayMissScreen`은 화투와 같다(`HwatuGuestSeat.receive`) */
  receive(
    message: FairWire | FairControl,
    from: number,
    relayed = false,
    mayMissScreen = relayed,
  ): void {
    if (this.halted && message.k === "log") return;
    switch (message.k) {
      case "chain":
      case "keys":
      case "sproof":
      case "cproof":
      case "handover":
        this.device.receive(message, from, relayed);
        break;
      case "deck":
        if (from === 0) {
          const { deal, slot, to } = message;
          const by = readStepPromise(message.by);
          if (by && this.watch.differs(deckKey(deal, slot), [to, by])) break;
          this.releases.deckHeard(ROUND, message, relayed, mayMissScreen);
          if (to === PUBLIC) this.later(() => this.lastFlipped());
          this.later(() => {
            if (
              to === PUBLIC &&
              !this.deckClosed &&
              !this.mayFlip(deal, slot)
            ) {
              this.deck.incident({
                seat: 0,
                reason:
                  "방장이 처음 카드가 특수 카드가 아닌데 더미를 모두에게 열라고 했어요(미리 보기).",
              });
              return;
            }
            this.deck.request(deal, slot, to, by ?? undefined);
          });
        }
        break;
      case "reshuffle":
        if (from === 0) {
          if (!isOnecardReshuffle(message)) {
            this.deck.incident({
              seat: 0,
              reason: "방장의 다시 섞기 알림 모양이 맞지 않아요.",
            });
            break;
          }
          const { segment, cards } = message;
          if (this.watch.differs(`refill:${segment}`, [...cards].sort())) break;
          if (segment >= this.piece) {
            // 끊긴 사이 놓친 다시 섞기는 늘 화면보다 먼저 온다. 끝 화면 뒤에 오는 새 섞기는 다시 계산을 막으려는 것이다.
            if (this.finished) {
              this.deck.incident({
                seat: 0,
                reason: "방장이 끝난 게임의 카드를 다시 섞으려 했어요.",
              });
              break;
            }
            this.piece = segment + 1;
            this.opening = false;
            this.asked = false;
          }
          this.later(() => this.reshuffle(segment, cards, false));
        }
        break;
      case "all": {
        if (from !== 0) break;
        const end = readStepPromise(message.end);
        if (end && this.watch.differs(endKey(this.piece), end)) break;
        if (message.end) this.asked = true;
        this.requests.ask(this.piece, message.end, relayed, this.last);
        this.keyWait.check();
        break;
      }
      case "log":
        if (from === 0) {
          this.logs.set(ROUND, message.log as never);
          this.later(() => this.tryVerify(ROUND));
        }
        break;
    }
  }

  /** 앞서 온 열쇠를 다 처리한 뒤 받은 차례대로 */
  private later(fn: () => void | Promise<void>): void {
    this.control = this.control
      .then(() => this.device.settled())
      .then(() => (this.halted ? undefined : fn()));
  }

  /** 기다리는 처음 카드 다시 펴기를 다시 보게 한다 */
  private wakeFlip: (() => void) | null = null;
  /** 게임 끝 검증을 시작했다(`closeDeck`). 더미를 언제 열었는지는 게임 끝에 기록과 맞춰 본다 */
  private deckClosed = false;

  /** 판 시작 때 마지막으로 모두에게 열기로 한 카드(처음 펼친 카드 또는 다시 편 카드)의 자리 */
  private lastOpenSlot(): number | undefined {
    const ctx = this.deck.rounds.get(ROUND);
    return ctx?.requests.at(-1)?.slot ?? ctx?.layout.open[0];
  }

  /**
   * 앞서 모두에게 열기로 한 카드가 열릴 때까지 기다린다. 그 카드를 여는 값은 다른 참가자에게서 곧장 와서 방장의 다음 요청보다
   * 늦을 수 있고, 바로 보면 정직한 방장을 짚는다. 기다리는 동안 다음 카드의 내 열쇠는 내주지 않는다. 시간 제한은 두지
   * 않는다. 그동안 `dealtHere`가 거짓이라 섞고 나누는 중(`onBusy`)이고, 온라인 방의 참가자 쪽(`AskWhileDealing`)이 이를 듣고
   * 방장에게 놓친 값을 다시 청한다. 카드를 먹기 시작했으면 더 펼 수 없어 기다리지 않는다
   */
  private lastFlipped(): Promise<void> {
    const waits = () => {
      const slot = this.lastOpenSlot();
      const drawn = this.deck
        .requestsOf(ROUND)
        .some((request) => request.to !== PUBLIC);
      return (
        !drawn &&
        slot !== undefined &&
        this.device.open(onecardDealId(ROUND, 0), slot) === null
      );
    };
    return new Promise((resolve) => {
      const probe = () => {
        if (!this.deckClosed && waits()) return;
        for (const off of offs) off();
        this.wakeFlip = null;
        resolve();
      };
      const offs = [
        this.device.on("cards", probe),
        this.device.on("keys", probe),
      ];
      this.wakeFlip = probe;
      probe();
    });
  }

  /**
   * 모두에게 여는 더미 자리(처음 카드 다시 펴기)를 받아도 되나: 판이 시작되기 전이고, 그 앞에 마지막으로
   * 모두에게 열린 카드(처음 펼친 카드 또는 앞서 다시 편 카드)가 특수 카드여야 한다
   */
  private mayFlip(deal: number, slot: number): boolean {
    if (deal !== onecardDealId(ROUND, 0)) return false;
    const ctx = this.deck.rounds.get(ROUND);
    if (!ctx) return false;
    // 이미 받은 요청(다시 연결해 다시 받은 것)은 그대로 둔다.
    if (ctx.requests.some((r) => r.deal === deal && r.slot === slot))
      return true;
    if (ctx.requests.some((r) => r.to !== PUBLIC)) return false;
    const prevSlot = this.lastOpenSlot();
    if (prevSlot === undefined) return false;
    const card = this.device.open(deal, prevSlot);
    return card !== null && isSpecial(card);
  }

  protected opened(round: number): void {
    this.tryVerify(round);
  }

  private tryVerify(round: number): void {
    const log = this.logs.get(round);
    if (!log || !this.deals.has(round) || this.verified.has(round)) return;
    this.verified.add(round);
    this.options.onVerify(round, log);
  }
}

/** 원카드 특수 카드(공격·7·J·Q·K·조커): 처음 펼친 카드가 이것이면 다시 편다 */
function isSpecial(card: string): boolean {
  if (card === "JK" || card === "JC") return true;
  const rank = card.slice(1);
  return ["2", "A", "7", "J", "Q", "K"].includes(rank);
}
