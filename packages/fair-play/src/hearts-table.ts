import {
  type Action,
  awaitingOpening,
  directionFor,
  type GameEvent,
  HAND_SIZE,
  type HeartsRules,
  type MatchState,
  type PassDirection,
  type Phase,
  type PlayerView,
  passTarget,
  type StepResult,
  type Trick,
  TWO_OF_CLUBS,
} from "@game/hearts-engine";
import type { Card } from "@game/mighty-engine";

import { isToken, slotOfToken, tokenOf } from "./blind";
import {
  type Clock,
  KEY_WAIT_MS,
  keysLate,
  outOfTurn,
  realClock,
} from "./clock";
import {
  type BusyReason,
  type Incident,
  reportShuffleTamper,
  seatCards,
  whenRevealedOpened,
} from "./coordinator";
import {
  FairDevice,
  type FairWire,
  type GroupName,
  type OpenShuffle,
  type PassRoute,
} from "./device";
import { HeardSteps } from "./heard-steps";
import {
  checkHeartsReplay,
  HEARTS_DECK,
  type HeartsLogged,
  HeartsRenegeWatch,
  type HeartsRoundDeal,
  heartsBlindStep,
  heartsTokenDeal,
  hideUnopenedHearts,
  revealHeartsView,
} from "./hearts";
import {
  EVENTS_AHEAD,
  everyonePlayed,
  type ScreenAt,
  showsRound,
  showsTrick,
} from "./host-screen";
import { type KeyRelease, KeyReleases } from "./key-release";
import { KeyWait, lackingPlays } from "./key-wait";
import type { FairControl } from "./messages";
import { judgePass, type PassVerdict } from "./pass-check";
import type { PartySnapshot } from "./protocol";
import { type LateView, QuitViews } from "./quit-views";
import type { SeededTestRandom } from "./test-random";
import { type KeptHeard, UndoneWatch } from "./undone-watch";

/*
 * 하트 멘탈 포커 진행(마이티의 coordinator·host-table·guest-seat에 해당).
 * 하트는 판마다 섞고 13장씩 나눈 뒤 카드를 넘기고, 마지막 턴에 모두 열쇠를 공개한다.
 * 넘긴 카드는 넘기는 기기가 받는 기기에게만 열쇠를 건넨다. 방장 기기를 거치면 방장이 그 카드를 연다.
 */

/** 사건을 처리할 때 함께 보는 공개 정보 */
export interface HeartsPublic {
  direction: PassDirection;
  /** 이 기기가 맡은 자리들의 넘길 카드(자리 표). 넘기기가 끝나면 열쇠를 건넨다 */
  myPasses: (Card[] | null)[];
}

/** 참가자가 열쇠를 어디까지 낼지 정하는 방장 화면(`HostScreen`) */
export interface HeartsScreen extends ScreenAt<Phase> {
  direction: PassDirection;
}

/** 판 하나에서 카드 몇 장만 연 화면을 남기는 수. 새로고침하지 않은 방에서 재 보니 하나였고, 새로고침할 때마다 하나까지 는다 */
export const PASS_RELEASES = 20;

const WRONG_DIRECTION = "방장이 카드를 넘기는 방향을 규칙과 다르게 알렸어요.";
const PASSED_OTHERS = "방장이 내가 넘긴 카드를 다르게 알렸어요.";

/** 자리마다 카드를 넘기는 기기와 받는 기기. 처음 나눈 자리와 그 판의 넘기는 방향으로 정해져 모두가 같게 안다 */
export function heartsPassRoute(
  rules: HeartsRules,
  deviceOf: (seat: number) => number,
): PassRoute {
  const { owners } = heartsTokenDeal();
  return (deal, slot) => {
    const seat = owners[slot];
    const direction = directionFor(rules, deal);
    if (seat === undefined || direction === "none") return null;
    return {
      from: deviceOf(seat),
      to: deviceOf(passTarget(seat, direction)),
    };
  };
}

export class HeartsCoordinator {
  readonly rules: HeartsRules;
  readonly device: FairDevice;
  private readonly deviceOf: (seat: number) => number;
  private readonly devices: readonly number[];
  private readonly onIncident: (incident: Incident) => void;
  deal = 0;
  halted = false;
  /** 열어서 확인한 낸 자리 → 낸 사람 */
  private readonly playedSlots = new Map<number, number>();
  private readonly onRelease: (deal: number, all: boolean) => boolean;
  private readonly checkPass: (
    deal: number,
    told: readonly (number | null)[],
    to: number,
  ) => PassVerdict;
  /** 참가자: 사건을 여기까지만 따른다. 방장은 자기 엔진의 사건이라 두지 않는다 */
  private screen: HeartsScreen | null = null;
  /** 마지막 턴이 시작했다는 사건을 받았다(열쇠는 `revealLastTurn`이 낸다) */
  private lastTurn = false;
  readonly revealedDeals = new Set<number>();
  readonly openedDeals = new Map<number, Map<number, Card>>();
  private watch: HeartsRenegeWatch;
  private trick: Trick = { leader: -1, plays: [] };
  private trickIndex = 0;
  private broken = false;
  private pending: { seat: number; card: Card }[] = [];
  /** 이 기기에게 카드를 넘겼고 아직 열어 주지 않은 기기 */
  private awaitingHandover: number[] = [];

  constructor(options: {
    rules: HeartsRules;
    device: FairDevice;
    deviceOf: (seat: number) => number;
    devices: readonly number[];
    onIncident: (incident: Incident) => void;
    /** 방장의 말을 믿고 열쇠를 내기 직전(참가자만). `all`이면 그 판의 열쇠를 모두 낸다. false면 내지 않는다 */
    onRelease?: (deal: number, all: boolean) => boolean;
    /** 화면이 말하는 내가 넘긴 자리로 여는 값을 건네도 되나(참가자만). 방장은 자기 엔진의 화면이라 두지 않는다 */
    checkPass?: (
      deal: number,
      told: readonly (number | null)[],
      to: number,
    ) => PassVerdict;
  }) {
    this.rules = options.rules;
    this.device = options.device;
    this.deviceOf = options.deviceOf;
    this.devices = options.devices;
    this.onIncident = options.onIncident;
    this.onRelease = options.onRelease ?? (() => true);
    this.checkPass = options.checkPass ?? (() => "give");
    this.watch = new HeartsRenegeWatch(this.rules);
    this.device.on("cards", () => this.updateBusy());
    this.device.on("slots", () => this.updateBusy());
    this.device.on("keys", (deal) => {
      if (deal === this.deal) this.checkPlays();
      this.tryOpenAll(deal);
    });
    this.device.on("problem", (_deal, reason, device, pending) =>
      this.incident({
        seat: device,
        reason,
        ...(pending ? { pending: true as const } : {}),
      }),
    );
  }

  /** 판을 멈추고 알린다. 누군지 확인하는 중인 알림(`pending`)은 뒤따르는 알림으로 바꾼다 */
  incident(incident: Incident): void {
    if (this.halted && !this.pendingIncident) return;
    this.halted = true;
    this.pendingIncident = incident.pending === true;
    this.onIncident(incident);
  }

  private pendingIncident = false;

  /** 엔진 사건을 받는다. `screen`은 참가자가 마지막에 받은 방장 화면(마이티 `FairCoordinator.handle`) */
  handle(
    events: readonly GameEvent[],
    pub: HeartsPublic,
    screen?: HeartsScreen,
  ): void {
    if (screen) this.screen = screen;
    if (events.some((e) => e.type === "gameOver")) this.gameOver();
    if (this.halted) return;
    if (
      screen &&
      screen.direction !== directionFor(this.rules, screen.roundNumber)
    ) {
      this.incident({ seat: 0, reason: WRONG_DIRECTION });
      return;
    }
    for (const event of events) {
      if (!this.shown(event)) {
        this.incident({ seat: 0, reason: EVENTS_AHEAD });
        return;
      }
      switch (event.type) {
        case "roundStarted":
          this.startDeal(event.roundNumber);
          break;
        case "passed":
          this.handOver(pub);
          break;
        case "played":
          this.onPlayed(event.seat, event.card);
          break;
        case "heartsBroken":
          this.broken = true;
          break;
        case "trickWon":
          this.trickIndex = event.trickIndex + 1;
          this.trick = { leader: event.seat, plays: [] };
          if (this.trickIndex === HAND_SIZE - 1) {
            this.lastTurn = true;
            this.revealLastTurn();
          }
          break;
      }
    }
    // 첫 턴이 끝났으면 모두 카드를 냈다: 넘긴 카드도 받는 사람이 열었다
    const playing = screen?.roundNumber === this.deal && screen.trickIndex > 0;
    if (this.trickIndex > 0 || playing) this.keyWait?.stuckOnPass(false);
  }

  /** 열쇠를 내게 하는 사건이 방장 화면에도 나타났나. 화면이 다음 판이면 이 판은 끝났다 */
  private shown(event: GameEvent): boolean {
    const { screen } = this;
    if (!screen) return true;
    if (event.type === "roundStarted")
      return showsRound(screen, this.deal, event.roundNumber);
    if (screen.roundNumber > this.deal) return true;
    if (event.type === "passed") return screen.phase !== "passing";
    return (
      event.type !== "trickWon" ||
      showsTrick(screen, event.trickIndex, HAND_SIZE - 1)
    );
  }

  /**
   * 마지막 턴이 시작했다: 모두 열쇠를 공개한다. 참가자는 자리마다 그 앞 턴까지 낸 카드가 열쇠로 다 확인됐을 때만 낸다.
   * 아직이면 열쇠가 올 때마다 다시 본다
   */
  private revealLastTurn(): void {
    if (!this.lastTurn || this.halted || this.lastTurnBlocked()) return;
    this.revealDeal(this.deal);
  }

  /** 참가자: 마지막 턴이 시작했다는데 그 앞 턴까지 낸 카드의 열쇠가 덜 왔다 */
  lastTurnBlocked(): boolean {
    if (!this.lastTurn || !this.screen || this.revealedDeals.has(this.deal))
      return false;
    return !everyonePlayed(this.playedSlots.values(), 4, HAND_SIZE - 1);
  }

  /** 덜 온 열쇠를 기다리면 화면에 알린다(참가자 자리가 넣는다) */
  keyWait?: KeyWait;

  /** 참가자: 넘겨받은 카드나 마지막 턴에서 열쇠를 기다리는 기기 */
  waitingFor(): number[] {
    if (this.halted) return [];
    if (this.awaitingHandover.length > 0) return this.awaitingHandover;
    if (!this.lastTurnBlocked()) return [];
    return lackingPlays(
      this.device,
      this.deal,
      this.pending.map((p) => this.deviceOf(p.seat)),
    );
  }

  private startDeal(deal: number): void {
    if (this.deal > 0 && !this.revealedDeals.has(this.deal))
      this.revealDeal(this.deal);
    this.deal = deal;
    this.playedSlots.clear();
    this.pending = [];
    this.watch = new HeartsRenegeWatch(this.rules);
    this.trick = { leader: -1, plays: [] };
    this.trickIndex = 0;
    this.broken = false;
    this.lastTurn = false;
    this.awaitingHandover = [];
    const owners = new Map<number, number>();
    heartsTokenDeal().owners.forEach((seat, slot) => {
      owners.set(slot, this.deviceOf(seat));
    });
    this.device.start(deal, this.devices, HEARTS_DECK);
    this.device.assign(deal, owners);
    this.updateBusy();
  }

  /** 넘기기가 끝났다: 내 기기 자리가 넘긴 카드 열쇠를 받는 기기에게만 건넨다 */
  private handOver(pub: HeartsPublic): void {
    const me = this.device.id;
    const { screen } = this;
    // 지난 판의 넘기기는 할 일이 없다(그 판 열쇠는 모두 공개한다). 화면의 넘긴 카드는 지금 판 것이다.
    if (screen && screen.roundNumber > this.deal) return;
    const direction = directionFor(this.rules, this.deal);
    for (const [seat, cards] of pub.myPasses.entries()) {
      if (!cards || this.deviceOf(seat) !== me) continue;
      const to = this.deviceOf(passTarget(seat, direction));
      const told = cards.map((c) => slotOfToken(c));
      if (to !== me) {
        const verdict = this.checkPass(this.deal, told, to);
        if (verdict === "blame") {
          this.incident({ seat: 0, reason: PASSED_OTHERS });
          return;
        }
        if (verdict === "keep") continue;
      }
      const slots = told.filter((s) => s !== null);
      if (to !== me && !this.onRelease(this.deal, false)) continue;
      this.device.handover(this.deal, slots, to);
    }
    // 다른 기기 자리가 내 기기 자리에게 넘긴 카드는 열쇠를 받을 때까지 기다린다.
    const from = [0, 1, 2, 3]
      .filter((seat) => this.deviceOf(passTarget(seat, direction)) === me)
      .map((seat) => this.deviceOf(seat));
    this.awaitingHandover = [...new Set(from)].filter((d) => d !== me);
    this.updateBusy();
  }

  /** 넘겨받은 카드를 다 열면 부른다(방장·참가자가 화면을 확인해 알린다) */
  handoverDone(): void {
    this.awaitingHandover = [];
    this.updateBusy();
  }

  private onPlayed(seat: number, card: Card): void {
    const before: Trick = {
      leader: this.trick.leader < 0 ? seat : this.trick.leader,
      plays: this.trick.plays.map((p) => ({ ...p })),
    };
    if (this.trick.leader < 0) this.trick.leader = seat;
    const violation = this.watch.reveal({
      trickIndex: this.trickIndex,
      seat,
      card,
      before,
      broken: this.broken,
    });
    this.trick.plays.push({ seat, card });
    if (violation?.duplicate) {
      reportShuffleTamper(this.device, this.deal, violation.reason, (i) =>
        this.incident(i),
      );
      return;
    }
    if (violation) {
      this.incident(violation);
      return;
    }
    this.pending.push({ seat, card });
    this.checkPlays();
  }

  /** 낸 카드마다 열쇠가 다 모여 그 카드로 열리는 자리를 찾아 "낸 자리"로 적는다 */
  checkPlays(): void {
    const ledger = this.device.ledger(this.deal);
    if (!ledger || this.pending.length === 0) return;
    const devices = this.device.devicesOf(this.deal);
    const waiting: { seat: number; card: Card }[] = [];
    for (const play of this.pending) {
      let found: number | null = null;
      for (let slot = 0; slot < ledger.deck.length && found === null; slot++) {
        if (this.playedSlots.has(slot)) continue;
        const keys = ledger.keys.get(slot);
        if (!keys || devices.some((d) => !keys.has(d))) continue;
        if (this.device.open(this.deal, slot) === play.card) found = slot;
      }
      if (found === null) waiting.push(play);
      else this.playedSlots.set(found, play.seat);
    }
    this.pending = waiting;
    this.revealLastTurn();
  }

  revealDeal(deal: number): void {
    if (this.revealedDeals.has(deal)) return;
    if (!this.onRelease(deal, true)) return;
    this.revealedDeals.add(deal);
    this.keyWait?.stuckOnPass(false);
    this.device.revealAll(deal);
  }

  private openListeners = new Set<(deal: number) => void>();
  onOpened(listener: (deal: number) => void): () => void {
    this.openListeners.add(listener);
    return () => this.openListeners.delete(listener);
  }

  private tryOpenAll(deal: number): void {
    if (!this.revealedDeals.has(deal) || this.openedDeals.has(deal)) return;
    const cards = this.device.openAll(deal);
    if (!cards) return;
    if (new Set(cards.values()).size !== cards.size) {
      reportShuffleTamper(
        this.device,
        deal,
        "열어 보니 같은 카드가 두 번 있어요.",
        (i) => this.incident(i),
      );
      return;
    }
    this.openedDeals.set(deal, cards);
    for (const l of this.openListeners) l(deal);
  }

  private busy: BusyReason | null = null;
  private busyListeners = new Set<(busy: BusyReason | null) => void>();
  onBusy(listener: (busy: BusyReason | null) => void): () => void {
    this.busyListeners.add(listener);
    listener(this.busy);
    return () => this.busyListeners.delete(listener);
  }

  private over = false;
  /** 게임이 끝났다(그만두기 포함): 더 열 카드를 기다리지 않는다. 섞는 중에 끝나면 섞는 중 표시가 결과를 가린다 */
  private gameOver(): void {
    this.over = true;
    this.keyWait?.stuckOnPass(false);
    this.updateBusy();
  }

  private updateBusy(): void {
    const reason = this.over ? null : this.busyReason();
    if (reason === this.busy) return;
    this.busy = reason;
    for (const l of this.busyListeners) l(reason);
  }

  private busyReason(): BusyReason | null {
    const me = this.device.id;
    const ledger = this.device.ledger(this.deal);
    if ((ledger?.deck.length ?? 0) < HEARTS_DECK.length) return "deal";
    const mine = this.device.myCards(this.deal);
    const expected = heartsTokenDeal().owners.filter(
      (seat) => this.deviceOf(seat) === me,
    ).length;
    if (mine.size < expected && this.trickIndex === 0) return "deal";
    return this.awaitingHandover.length > 0 ? "wait" : null;
  }

  /** 판 하나의 실제 패 */
  roundDeal(deal: number): HeartsRoundDeal | null {
    const cards = this.openedDeals.get(deal);
    if (!cards) return null;
    const hands = heartsTokenDeal().hands.map((h) =>
      h.map((t) => cards.get(slotOfToken(t) as number) as Card),
    );
    return { hands, cards };
  }
}

/** 기기의 자리 표 손패 중 이 카드를 든 자리(넘겨받은 것 포함) */
function slotInHand(
  hand: readonly Card[],
  cards: ReadonlyMap<number, Card>,
  card: Card,
): number | null {
  for (const token of hand) {
    const slot = slotOfToken(token);
    if (slot !== null && cards.get(slot) === card) return slot;
  }
  return null;
}

type Prepared =
  | { ok: true; action: Action }
  | { ok: false; error: string; why?: "keys" };

export interface HeartsHostHooks {
  patch(fn: (state: MatchState) => MatchState): void;
  state(): MatchState;
  log(): readonly HeartsLogged[];
  refresh(): void;
  broadcast(message: FairWire | FairControl): void;
  /** 한 기기에게만(넘긴 카드 열쇠) */
  sendTo(message: FairWire, device: number): void;
  onIncident(incident: Incident): void;
}

/** 방장 기기 쪽 하트 멘탈 포커 진행 */
export class HeartsHostTable {
  readonly rules: HeartsRules;
  readonly seed: number;
  readonly device: FairDevice;
  readonly coordinator: HeartsCoordinator;
  private readonly guests: Set<number>;
  private readonly hooks: HeartsHostHooks;
  private readonly observed: GameEvent[][] = [];
  readonly history: { events: GameEvent[]; pub: HeartsPublic }[] = [];
  readonly deals = new Map<number, HeartsRoundDeal>();
  private gate: Promise<void> = Promise.resolve();
  private openGate: (() => void) | null = null;
  private waiters = new Set<() => void>();
  private readonly clock: Clock;

  constructor(options: {
    rules: HeartsRules;
    seed: number;
    guestSeats: readonly number[];
    group: GroupName;
    hooks: HeartsHostHooks;
    /** 새로고침 전에 남겨 둔 방장 기기 열쇠 */
    restore?: Record<number, PartySnapshot>;
    /** 시험 전용 난수원(`FairDeviceOptions.testRandom`). 제품은 넘기지 않는다 */
    testRandom?: SeededTestRandom;
    /** 제한 시간을 재는 시계. 시험은 ManualClock을 넣는다 */
    clock?: Clock;
  }) {
    this.rules = options.rules;
    this.seed = options.seed;
    this.guests = new Set(options.guestSeats);
    this.hooks = options.hooks;
    this.clock = options.clock ?? realClock;
    this.device = new FairDevice({
      id: 0,
      group: options.group,
      send: (m) => this.hooks.broadcast(m),
      sendTo: (m, device) => this.hooks.sendTo(m, device),
      passedTo: heartsPassRoute(this.rules, (seat) => this.deviceOf(seat)),
      clock: this.clock,
      ...(options.restore ? { restore: options.restore } : {}),
      ...(options.testRandom ? { testRandom: options.testRandom } : {}),
    });
    this.coordinator = new HeartsCoordinator({
      rules: this.rules,
      device: this.device,
      deviceOf: (seat) => this.deviceOf(seat),
      devices: [0, ...[...this.guests].sort((a, b) => a - b)],
      onIncident: (i) => this.hooks.onIncident(i),
    });
    this.device.on("cards", () => {
      this.checkHandover();
      this.hooks.refresh();
    });
    this.device.on("keys", () => this.wake());
    this.coordinator.onOpened((deal) => this.onOpened(deal));
  }

  deviceOf(seat: number): number {
    return this.guests.has(seat) ? seat : 0;
  }

  get halted(): boolean {
    return this.coordinator.halted;
  }

  presetHands(): Card[][] {
    return heartsTokenDeal().hands;
  }

  private publicOf(state: MatchState): HeartsPublic {
    return {
      direction: state.round.direction,
      myPasses: state.round.passes.map((p, seat) =>
        this.deviceOf(seat) === 0 && p ? [...p] : null,
      ),
    };
  }

  begin(events: readonly GameEvent[]): void {
    const pub = this.publicOf(this.hooks.state());
    this.record(events, pub);
    this.coordinator.handle(events, pub);
  }

  /** 걸음별 사건. 참가자에게 보내는 것에는 방장 기기 자리가 넘긴 카드를 뺀다 */
  private record(events: readonly GameEvent[], pub: HeartsPublic): void {
    this.history.push({ events: [...events], pub: { ...pub, myPasses: [] } });
    this.ownPubs.push(pub);
  }

  /** 방장 기기만 아는 공개 정보(넘긴 카드 포함). 새로고침 뒤 다시 처리할 때 쓴다 */
  private readonly ownPubs: HeartsPublic[] = [];

  /** 새로고침에 대비해 남길 것(이 기기 안에만 남으므로 넘긴 카드도 넣는다) */
  snapshot(): {
    history: { events: GameEvent[]; pub: HeartsPublic }[];
    device: Record<number, PartySnapshot>;
  } {
    return {
      history: this.history.map((h, i) => ({
        events: h.events,
        pub: this.ownPubs[i] ?? h.pub,
      })),
      device: this.device.snapshotAll(),
    };
  }

  /** 새로고침한 방장: 남긴 걸음별 사건을 다시 처리해 되살린다(`FairHostTable.resume`과 같다) */
  resume(saved: ReturnType<HeartsHostTable["snapshot"]>): void {
    for (const [i, item] of saved.history.entries()) {
      this.record(item.events, item.pub);
      if (i > 0) this.observed.push([...item.events]);
      this.coordinator.handle(item.events, item.pub);
    }
    this.resumed = this.device.settled().then(() => this.resumeGate());
  }

  /** 새로고침한 방장: 남긴 카드 열쇠를 모두 되살리고 `resumeGate`까지 마친 때 */
  private resumed: Promise<void> | null = null;

  /** 마지막 턴 앞의 확인을 기다리던 중에 새로고침했으면 다시 기다린다 */
  private resumeGate(): void {
    const state = this.hooks.state();
    const deal = this.coordinator.deal;
    if (
      this.openGate ||
      state.round.phase !== "play" ||
      !this.coordinator.revealedDeals.has(deal) ||
      !state.round.hands.some((h) => h.some(isToken))
    )
      return;
    this.gate = new Promise((resolve) => {
      this.openGate = resolve;
    });
    this.hooks.broadcast({
      t: "fp",
      k: "log",
      deal,
      log: [...this.hooks.log()] as never,
    });
    if (this.coordinator.openedDeals.has(deal)) this.onOpened(deal);
  }

  /** 방장 기기 자리 화면을 내 카드로 바꾼다 */
  viewFor(seat: number, view: PlayerView): PlayerView | null {
    if (this.deviceOf(seat) !== 0) return view;
    const cards = seatCards(this.coordinator, this.device, view.roundNumber);
    const real = revealHeartsView(view, cards);
    // 그만둔 게임의 끝 화면: 못 연 카드만 뺀다(quit-views.ts)
    return (
      real ??
      (view.phase === "gameOver" ? hideUnopenedHearts(view, cards) : null)
    );
  }

  /**
   * 행동할 자리. 첫 선(♣2)은 엔진이 누구인지 모르므로 방장 기기 자리 중 ♣2를 연 자리를 알려 준다
   * (참가자가 가졌으면 그 기기가 낸다)
   */
  pendingSeats(
    state: MatchState,
    engine: (s: MatchState) => number[],
  ): number[] {
    if (!awaitingOpening(state.round)) return engine(state);
    const cards = this.device.myCards(state.roundNumber);
    for (let seat = 0; seat < 4; seat++) {
      if (this.deviceOf(seat) !== 0) continue;
      if (
        slotInHand(state.round.hands[seat] ?? [], cards, TWO_OF_CLUBS) !== null
      )
        return [seat];
    }
    return [];
  }

  step(input: MatchState, seat: number, action: Action): StepResult {
    const state: MatchState = JSON.parse(JSON.stringify(input));
    state.presetHands = heartsTokenDeal().hands;
    const slot = (action as Action & { deckSlot?: number }).deckSlot;
    // 첫 선: ♣2를 낸 자리를 엔진이 알도록 그 자리 표를 ♣2로 바꿔 둔다.
    if (
      awaitingOpening(state.round) &&
      action.type === "play" &&
      slot !== undefined
    ) {
      const hand = state.round.hands[seat] ?? [];
      state.round.hands[seat] = hand.map((c) =>
        c === tokenOf(slot) ? action.card : c,
      );
    }
    const result = heartsBlindStep(state, seat, action, slot);
    if (result.ok) delete result.state.presetHands;
    return result;
  }

  after(state: MatchState, events: readonly GameEvent[]): void {
    this.observed.push([...events]);
    const pub = this.publicOf(state);
    this.record(events, pub);
    this.coordinator.handle(events, pub);
    const deal = this.coordinator.deal;
    if (
      this.coordinator.revealedDeals.has(deal) &&
      !this.coordinator.openedDeals.has(deal) &&
      state.round.phase === "play" &&
      !this.openGate
    ) {
      this.gate = new Promise((resolve) => {
        this.openGate = resolve;
      });
      this.hooks.broadcast({
        t: "fp",
        k: "log",
        deal,
        log: [...this.hooks.log()] as never,
      });
    }
    this.checkHandover();
  }

  /** 방장 기기 자리가 넘겨받은 카드를 다 열었으면 기다림을 푼다 */
  private checkHandover(): void {
    const state = this.hooks.state();
    if (state.round.phase !== "play") return;
    const cards = this.device.myCards(state.roundNumber);
    const all = [0, 1, 2, 3]
      .filter((s) => this.deviceOf(s) === 0)
      .every((s) =>
        (state.round.hands[s] ?? []).every((c) => {
          const slot = slotOfToken(c);
          return slot === null || cards.has(slot);
        }),
      );
    if (all) this.coordinator.handoverDone();
  }

  private onOpened(deal: number): void {
    const real = this.coordinator.roundDeal(deal);
    if (real) this.deals.set(deal, real);
    if (!this.openGate || !this.deals.has(this.coordinator.deal)) return;
    const checked = checkHeartsReplay(
      this.rules,
      this.seed,
      this.hooks.log(),
      this.deals,
      this.observed,
    );
    if (!checked.ok) {
      this.coordinator.incident({ seat: checked.seat, reason: checked.reason });
      return;
    }
    const truth = checked.state;
    if (checked.upTo < this.hooks.log().length || truth === null) return;
    this.hooks.patch(() => truth);
    const open = this.openGate;
    this.openGate = null;
    open();
    this.hooks.refresh();
  }

  async prepare(
    _input: MatchState,
    seat: number,
    action: Action,
  ): Promise<Prepared> {
    if (this.resumed) await this.resumed;
    await this.gate;
    if (this.halted) return { ok: false, error: "판을 멈췄어요." };
    const state = this.hooks.state();
    const hand = state.round.hands[seat] ?? [];
    const deal = this.coordinator.deal;
    const cards = this.device.myCards(deal);
    if (action.type === "pass") {
      if (this.deviceOf(seat) !== 0) return { ok: true, action };
      const tokens: Card[] = [];
      for (const card of action.cards) {
        if (hand.includes(card)) {
          tokens.push(card);
          continue;
        }
        const slot = slotInHand(hand, cards, card);
        if (slot === null) return { ok: false, error: "손에 없는 카드예요." };
        tokens.push(tokenOf(slot));
      }
      return { ok: true, action: { ...action, cards: tokens } };
    }
    if (action.type !== "play") return { ok: true, action };
    // 첫 선은 엔진이 누구인지 몰라, ♣2를 낸다는 사람만 준비한다.
    const due = awaitingOpening(state.round)
      ? action.card === TWO_OF_CLUBS
      : state.round.phase === "play" && state.round.turn === seat;
    if (!due) return outOfTurn(() => this.step(state, seat, action));
    // 넘기기와 달리 낼 때는 화면이 카드 이름으로 낸다. 자리 표를 그대로 넣으면 어떤 카드인지 모르는 채로 판이 나아간다.
    if (isToken(action.card))
      return { ok: false, error: "손에 없는 카드예요." };
    if (this.deviceOf(seat) === 0) {
      if (hand.includes(action.card)) return { ok: true, action };
      const slot = slotInHand(hand, cards, action.card);
      if (slot === null) return { ok: false, error: "손에 없는 카드예요." };
      this.device.reveal(deal, [slot], "play");
      return { ok: true, action: { ...action, deckSlot: slot } as Action };
    }
    const slot = (action as { deckSlot?: number }).deckSlot ?? null;
    if (slot === null || !hand.includes(tokenOf(slot))) {
      if (hand.includes(action.card)) return { ok: true, action };
      this.coordinator.incident({
        seat,
        reason: "자기 손에 없는 자리의 카드를 내려 했어요.",
      });
      return { ok: false, error: "자기 손에 없는 자리의 카드예요." };
    }
    const opened = await this.waitFor(
      () => this.device.open(deal, slot) ?? undefined,
    );
    if (opened === undefined) return keysLate();
    if (opened !== action.card) {
      const reason = "낸다고 한 카드와 실제로 연 카드가 달라요.";
      this.coordinator.incident({ seat, reason });
      return { ok: false, error: reason };
    }
    return { ok: true, action };
  }

  receive(message: FairWire, from: number, stored = false): void {
    this.device.receive(message, from, false, stored);
  }

  private wake(): void {
    for (const w of [...this.waiters]) w();
  }

  private waitFor<T>(
    probe: () => T | undefined,
    ms = KEY_WAIT_MS,
  ): Promise<T | undefined> {
    return new Promise((resolve) => {
      const tryNow = () => {
        if (this.halted) return done(undefined);
        const value = probe();
        if (value !== undefined) done(value);
      };
      const cancel = this.clock.after(ms, () => done(undefined));
      const done = (value: T | undefined) => {
        cancel();
        this.waiters.delete(tryNow);
        resolve(value);
      };
      this.waiters.add(tryNow);
      tryNow();
    });
  }
}

/**
 * 걸음을 견줄 글자. 넘길 카드는 넷이 함께 고르고, 방장이 새로고침하면 컴퓨터가 고르는 차례가 달라질 수 있어 누가 골랐는지는
 * 뺀다. 넘긴 카드는 `checkPassed`가 본다
 */
const stepText = (events: unknown): string =>
  JSON.stringify(
    (events as GameEvent[]).map((e) =>
      e.type === "passChosen" ? { type: e.type } : e,
    ),
  );

/** 참가자 기기 쪽 하트 멘탈 포커 진행 */
export class HeartsGuestSeat {
  readonly seat: number;
  readonly rules: HeartsRules;
  readonly device: FairDevice;
  readonly coordinator: HeartsCoordinator;
  readonly deals = new Map<number, HeartsRoundDeal>();
  private readonly guests: Set<number>;
  private readonly queue: { view: PlayerView; events: GameEvent[] }[] = [];
  private last: PlayerView | null = null;
  private readonly logs = new Map<number, HeartsLogged[]>();
  readonly hostSteps = new HeardSteps(stepText);
  private readonly watch: UndoneWatch;
  private readonly verified = new Set<number>();
  /** 방장 화면을 믿고 낸 열쇠 */
  readonly releases: KeyReleases;
  private readonly keyWait: KeyWait;
  /** 다시 연결해 받은 걸음별 사건. 뒤이어 오는 지금 화면과 맞춰 보고 처리한다 */
  private readonly past: { events: GameEvent[]; pub: HeartsPublic }[] = [];
  private readonly quit = new QuitViews({
    revealed: (deal) => this.coordinator.revealedDeals.has(deal),
    whenOpened: () => this.whenRevealedOpened(),
    flush: () => this.flush(),
  });

  constructor(
    private readonly options: {
      rules: HeartsRules;
      seat: number;
      guestSeats: readonly number[];
      group: GroupName;
      broadcast: (message: FairWire | FairControl) => void;
      sendTo: (message: FairWire, device: number) => void;
      onIncident: (incident: Incident) => void;
      onSnapshot: (
        view: PlayerView,
        events: GameEvent[],
        late?: LateView<PlayerView>,
      ) => void;
      onVerify: (deal: number, log: HeartsLogged[]) => void;
      restore?: Record<number, PartySnapshot>;
      /** 새로고침 전에 탭에 다 남기지 못한 마지막 판(`FairDeviceOptions.lostUpTo`) */
      lostUpTo?: number;
      /** 새로고침 전에 방장에게 들은 것(`keptHeard`) */
      heard?: KeptHeard;
      /** 새로고침 전에 방장 화면을 믿고 낸 열쇠(`KeyReleases`) */
      released?: readonly KeyRelease[];
      /** 새로고침 전에 방장이 전과 다르게 이어 가 멈췄다(`UndoneWatch`) */
      sealed?: boolean;
      /** 방장 화면을 믿고 열쇠를 내기 직전: 새로고침에 대비해 남긴다 */
      onRelease?: () => void;
      /** 마지막으로 확인한 방장 연결. 바뀌면 방장이 새로고침한 것이다 */
      hostLink?: () => string | null;
      /** 다른 기기의 열쇠가 덜 와 멈췄다: 방장에게 놓친 것을 다시 청한다 */
      onKeysMissing?: () => void;
      /** 시험 전용 난수원(`FairDeviceOptions.testRandom`). 제품은 넘기지 않는다 */
      testRandom?: SeededTestRandom;
      /** 제한 시간을 재는 시계. 시험은 ManualClock을 넣는다 */
      clock?: Clock;
    },
  ) {
    this.seat = options.seat;
    this.rules = options.rules;
    this.guests = new Set(options.guestSeats);
    // 판마다 넘길 때 한 번 몇 장만 연다(정직한 방에서 한 판에 하나였다)
    this.releases = new KeyReleases(
      options.released,
      () => options.onRelease?.(),
      PASS_RELEASES,
    );
    this.device = new FairDevice({
      id: options.seat,
      group: options.group,
      send: (m) => options.broadcast(m),
      sendTo: (m, device) => options.sendTo(m, device),
      passedTo: heartsPassRoute(this.rules, (seat) => this.deviceOf(seat)),
      clock: options.clock ?? realClock,
      sealed: options.sealed ?? false,
      hostLink: options.hostLink,
      lostUpTo: options.lostUpTo,
      ...(options.restore ? { restore: options.restore } : {}),
      ...(options.testRandom ? { testRandom: options.testRandom } : {}),
    });
    this.coordinator = new HeartsCoordinator({
      rules: options.rules,
      device: this.device,
      deviceOf: (seat) => this.deviceOf(seat),
      devices: [0, ...[...this.guests].sort((a, b) => a - b)],
      onIncident: options.onIncident,
      onRelease: (deal, all) => this.releases.add(deal, all),
      checkPass: (deal, told, to) => this.checkPass(deal, told, to),
    });
    this.watch = new UndoneWatch({
      steps: this.hostSteps,
      device: this.device,
      incident: (incident) => this.coordinator.incident(incident),
      hostLink: options.hostLink,
      heard: options.heard,
    });
    this.keyWait = new KeyWait({
      clock: options.clock ?? realClock,
      missing: () => this.coordinator.waitingFor(),
      ask: options.onKeysMissing,
    });
    this.coordinator.keyWait = this.keyWait;
    this.device.on("keys", () => this.keyWait.check());
    this.device.on("cards", () => {
      this.flush();
      this.keyWait.check();
    });
    this.coordinator.onOpened((deal) => {
      const real = this.coordinator.roundDeal(deal);
      if (real) this.deals.set(deal, real);
      this.tryVerify(deal);
    });
  }

  deviceOf(seat: number): number {
    return this.guests.has(seat) ? seat : 0;
  }

  /** 열쇠를 공개한 판이 모두 열릴 때까지 기다린다(`whenRevealedOpened`) */
  whenRevealedOpened(ms?: number): Promise<boolean> {
    return whenRevealedOpened(
      this.coordinator,
      this.options.clock ?? realClock,
      ms,
    );
  }

  /** 아직 다 열리지 않은 이 판의 열쇠를 다 내지 않은 다른 기기 */
  owing(round: number): number[] {
    return this.deals.has(round) ? [] : this.device.othersOwing(round);
  }

  /** 이 판에서 섞은 덱이 없는 기기 */
  shuffling(round: number): OpenShuffle | null {
    const device = this.device.shufflingAt(round);
    return device === null ? null : { device, atQuit: false };
  }

  get halted(): boolean {
    return this.coordinator.halted;
  }

  get waiting(): boolean {
    return this.queue.length > 0;
  }

  private publicOf(view: PlayerView): HeartsPublic {
    return {
      direction: view.direction,
      myPasses: [0, 1, 2, 3].map((s) => (s === this.seat ? view.myPass : null)),
    };
  }

  /** 방장 화면이 말하는 내가 넘긴 자리가 내가 고른 것인가. 건넬 것이면 보내기 전에 적어 둔다 */
  private checkPass(
    deal: number,
    told: readonly (number | null)[],
    to: number,
  ): PassVerdict {
    const { owners } = heartsTokenDeal();
    const notes = this.device.passNotes(deal);
    const verdict = judgePass({
      told,
      count: this.rules.passCount,
      dealtToMe: (slot) => owners[slot] === this.seat,
      to,
      notes,
      saveLost: this.device.mayHaveForgotten(deal),
    });
    // 판이 끝나 모두 열린 화면이면 건넬 것이 없을 뿐이다
    const unopened = told.some((slot) => slot !== null);
    this.keyWait.stuckOnPass(verdict === "keep" && unopened && !notes.given);
    if (verdict === "give")
      this.device.noteGiven(
        deal,
        told.filter((slot) => slot !== null),
        to,
      );
    return verdict;
  }

  /** 새로고침에 대비해 남길 것: 방장에게 들은 것 */
  get keptHeard(): KeptHeard {
    return this.watch.kept;
  }

  /** 지난 사건은 게임 끝에 견주지 않으니 바로 따르지 않고, 뒤이어 오는 지금 화면까지만 따른다(`HostScreen`) */
  history(items: readonly { events: GameEvent[]; pub: HeartsPublic }[]): void {
    this.past.push(...this.hostSteps.past(items));
    this.watch.checkSteps();
    this.releases.returned(this.hostSteps);
  }

  /** 방장 원본 화면을 내가 아는 카드로 바꾼다. 아직 못 열었으면 null */
  openView(view: PlayerView): PlayerView | null {
    return revealHeartsView(
      view,
      seatCards(this.coordinator, this.device, view.roundNumber),
    );
  }

  /**
   * 넘기기 사건에는 카드가 없어, 새 연결의 방장이 넘기기 앞에서 다르게 이어 갔는지는 받은 카드로만 안다. 카드가 열려 자리가
   * 적히지 않은 화면은 보지 않는다
   */
  private checkPassed({ roundNumber, received }: PlayerView): void {
    if (received.length === 0 || received.some((c) => slotOfToken(c) === null))
      return;
    this.watch.differs(`passed:${roundNumber}`, received);
  }

  snapshot(view: PlayerView, events: GameEvent[], resync = false): void {
    const step = this.hostSteps.shownAt(resync);
    const repeated = resync || this.hostSteps.repeats(events);
    this.watch.checkSteps();
    this.checkPassed(view);
    const back = this.releases.receive(view, step);
    if (back) this.coordinator.incident({ seat: 0, reason: back });
    this.last = view;
    // 방장 기록에는 내 넘길 카드가 없으므로 지금 화면에서 찾는다.
    for (const item of this.past.splice(0))
      this.coordinator.handle(item.events, this.publicOf(view), view);
    if (!repeated) this.coordinator.handle(events, this.publicOf(view), view);
    this.queue.push({ view, events: resync ? [] : events });
    if (view.phase === "gameOver") this.quit.end(view.roundNumber);
    this.flush();
    this.keyWait.check();
  }

  private flush(): void {
    while (this.queue.length > 0) {
      const next = this.queue[0] as { view: PlayerView; events: GameEvent[] };
      const round = next.view.roundNumber;
      const cards = () => seatCards(this.coordinator, this.device, round);
      const open = () => revealHeartsView(next.view, cards());
      const opened = open();
      const real =
        opened ??
        (this.quit.mayHide(round)
          ? hideUnopenedHearts(next.view, cards())
          : null);
      if (!real) return;
      this.queue.shift();
      if (real.phase !== "passing") this.coordinator.handoverDone();
      this.options.onSnapshot(real, next.events, opened ? undefined : open);
    }
  }

  outgoing(action: Action): Action | null {
    if (this.waiting) return null;
    const hand = this.last?.hand ?? [];
    const cards = this.device.myCards(this.coordinator.deal);
    if (action.type === "pass") {
      const slots: number[] = [];
      for (const card of action.cards) {
        const slot = slotInHand(hand, cards, card);
        if (slot === null) return null;
        slots.push(slot);
      }
      // 이 판에서 이미 건넨 카드는 바꿀 수 없다. 처음 건넨 그대로 다시 보낸다.
      const { given } = this.device.passNotes(this.coordinator.deal);
      if (given) return { ...action, cards: given.map(tokenOf) };
      this.device.notePicked(this.coordinator.deal, slots);
      return { ...action, cards: slots.map(tokenOf) };
    }
    if (action.type === "play") {
      if (hand.includes(action.card)) return action;
      const slot = slotInHand(hand, cards, action.card);
      if (slot === null) return null;
      this.device.reveal(this.coordinator.deal, [slot], "play");
      return { ...action, deckSlot: slot } as Action;
    }
    return action;
  }

  /** `outgoing`이 지금 열쇠를 공개할 섞기의 번호 */
  keyDeal(): number {
    return this.coordinator.deal;
  }

  /** 새로고침 전에 보낸 행동을 다시 보낸다: 그 카드의 열쇠를 다시 공개한다 */
  revealAgain(action: Action): void {
    const slot = (action as { deckSlot?: number }).deckSlot;
    if (action.type === "play" && slot !== undefined)
      this.device.reveal(this.coordinator.deal, [slot], "play");
  }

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
      case "handover":
      case "sproof":
      case "cproof":
        this.device.receive(message, from, relayed);
        break;
      case "log":
        if (from === 0) {
          this.logs.set(message.deal, message.log as unknown as HeartsLogged[]);
          this.tryVerify(message.deal);
        }
        break;
    }
  }

  private tryVerify(deal: number): void {
    const log = this.logs.get(deal);
    if (!log || !this.deals.has(deal) || this.verified.has(deal)) return;
    this.verified.add(deal);
    this.options.onVerify(deal, log);
  }
}
