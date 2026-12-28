import {
  type Card,
  deckFor,
  type GameEvent,
  type Kiruda,
  lastTrickIndex,
  type Phase,
  type RuleSet,
  type Suit,
} from "@game/mighty-engine";
import { obj, subj } from "@game/mighty-engine/josa";

import type { RoundDeal } from "./audit";
import { cardText, redealOwners, slotOfToken, tokenDeal } from "./blind";
import type { Clock } from "./clock";
import type { FairDevice } from "./device";
import {
  EVENTS_AHEAD,
  everyonePlayed,
  type ScreenAt,
  showsRound,
  showsTrick,
} from "./host-screen";
import { type KeyWait, lackingPlays } from "./key-wait";
import { RenegeWatch } from "./renege";
import { reportShuffleTamper } from "./tamper";

/*
 * 판 흐름에 맞춰 멘탈 포커를 진행한다. 방장과 참가자가 똑같이 돌린다.
 * 누구에게 어느 자리를 줄지는 엔진 사건(공개 정보)만 보고 모든 기기가 같은 값을 계산한다.
 * 그래서 방장이 "이 자리는 내 것"이라고 따로 알릴 일이 없고, 속일 틈도 없다.
 *
 * - 판 시작(roundStarted): 새로 섞고 자리 표 순서대로 나눈다(tokenDeal)
 * - 당선(kittyTaken): 바닥 카드 자리를 주공에게
 * - 6·7마 다시 나누기(redealtForDead): 바닥 카드와 죽은 사람 자리를 다시 섞어 엔진 순서로 나눈다
 * - 카드 내기(played): 낸 사람의 열쇠로 연 카드가 그 카드인지, 무늬 안 따르기가 드러났는지 본다
 * - 마지막 턴 시작: 모두 열쇠를 공개한다(판 전체를 진짜 카드로 다시 계산, audit.ts)
 */

/** 카드를 기다리는 까닭: 판 시작 섞기, 6·7마 다시 섞기, 그 밖(바닥 카드·증명 등) */
export type BusyReason = "deal" | "redeal" | "wait";

export interface Incident {
  /** 탓할 자리. 누군지 가릴 수 없으면 null */
  seat: number | null;
  reason: string;
  /**
   * 부정은 확실하지만 누가 했는지 확인하는 중이다(섞기 증명을 기다린다). 판은 바로 멈추고,
   * 확인되면 이 알림을 바꾸는 알림이 뒤따른다
   */
  pending?: true;
}

// 섞기 조작을 알리기는 tamper.ts(여기서 다시 내보낸다)
export { reportShuffleTamper };

/** 엔진 사건을 처리할 때 함께 보는 공개 정보 */
export interface PublicView {
  players: readonly number[];
  /** 지금 차례(2마 고르기에서 앞면 카드를 보여 줄 사람) */
  turn: number | null;
  declarer: number | null;
  goal: { kiruda: Kiruda } | null;
}

/** 참가자가 열쇠를 어디까지 낼지 정하는 방장 화면(마지막에 받은 것, `host-screen.ts`) */
export interface HostScreen extends ScreenAt<Phase> {
  players: readonly number[];
  /** 고르고 공약하는 동안은 판의 첫 선, 당선한 뒤로는 당선자(엔진 `elect`) */
  beginner: number;
  election: { log: readonly { seat: number }[] };
  declarer: number | null;
  dead: readonly number[];
  kittyCount: number;
  handCounts: readonly number[];
}

export { EVENTS_AHEAD };

/** 카드를 내는 사람 수. 6·7마는 죽은 사람을 빼고 다섯이 남는다 */
const PLAYING_SEATS = 5;

export interface CoordinatorOptions {
  rules: RuleSet;
  device: FairDevice;
  /** 자리 → 그 자리 카드를 받는 기기(방장 기기는 방장 자리와 컴퓨터 자리) */
  deviceOf: (seat: number) => number;
  /** 섞는 순서(기기 번호) */
  devices: readonly number[];
  onIncident: (incident: Incident) => void;
  /** 방장의 말을 믿고 열쇠를 내기 직전(참가자만). `all`이면 그 판의 열쇠를 모두 낸다. false면 내지 않는다 */
  onRelease?: (deal: number, all: boolean) => boolean;
}

interface PendingPlay {
  seat: number;
  card: Card;
}

export class FairCoordinator {
  readonly rules: RuleSet;
  readonly device: FairDevice;
  private readonly deviceOf: (seat: number) => number;
  private readonly devices: readonly number[];
  private readonly onIncident: (incident: Incident) => void;
  private readonly onRelease: (deal: number, all: boolean) => boolean;
  /** 참가자: 사건을 여기까지만 따른다. 방장은 자기 엔진의 사건이라 두지 않는다 */
  private screen: HostScreen | null = null;
  /** 마지막 턴이 시작했다는 사건을 받았다(열쇠는 `revealLastTurn`이 낸다) */
  private lastTurn = false;
  /** 지금 판(=판 번호) */
  deal = 0;
  /** 자리 → 그 카드를 가진 자리 */
  readonly seatOwners = new Map<number, number>();
  private kitty: number[] = [];
  private dead: number[] = [];
  private pool: number[] | null = null;
  private redealPlan: { players: number[]; declarer: number } | null = null;
  /**
   * 판별 다시 나누기 계획. 새로고침 뒤 사건을 한꺼번에 다시 처리하면 앞 판의 다시 섞기 사슬이
   * 다음 판으로 넘어간 뒤에 끝나므로 판별로 기억한다
   */
  private readonly redealPlans = new Map<
    number,
    { players: number[]; declarer: number }
  >();
  /** 낸 카드 중 아직 열쇠로 확인하지 못한 것 */
  private pendingPlays: PendingPlay[] = [];
  /** 열어서 확인한(이미 낸) 자리 */
  readonly playedSlots = new Set<number>();
  private watch: RenegeWatch | null = null;
  private trickIndex = 0;
  private trickSize = 0;
  private leadInfo: { jokerSuit: Suit | null; jokerCalled: boolean } = {
    jokerSuit: null,
    jokerCalled: false,
  };
  /** 마지막 턴 열쇠 공개를 한 판 */
  readonly revealedDeals = new Set<number>();
  /** 판별로 열쇠를 다 모아 연 자리 → 카드 */
  readonly openedDeals = new Map<number, Map<number, Card>>();
  /** 판별 다시 나눈 순서(새 자리 번호, 엔진 덱 순서) */
  readonly redeals = new Map<number, number[]>();
  /** 판별 자리 표 나누기 */
  readonly tokenDeals = new Map<number, ReturnType<typeof tokenDeal>>();
  halted = false;

  constructor(options: CoordinatorOptions) {
    this.rules = options.rules;
    this.device = options.device;
    this.deviceOf = options.deviceOf;
    this.devices = options.devices;
    this.onIncident = options.onIncident;
    this.onRelease = options.onRelease ?? (() => true);
    this.device.on("slots", (deal, base, count) => {
      this.onSlots(deal, base, count);
      // 새로고침 뒤에는 카드를 미리 알아서 사슬이 끝나도 새로 여는 카드가 없을 수 있다.
      this.updateBusy();
    });
    this.device.on("keys", (deal) => {
      if (deal === this.deal) this.checkPlays();
      this.tryOpenAll(deal);
    });
    this.device.on("cards", () => this.updateBusy());
    this.device.on("problem", (_deal, reason, device, pending) =>
      this.incident({
        seat: device === null ? null : this.seatOfDevice(device),
        reason,
        ...(pending ? { pending: true as const } : {}),
      }),
    );
  }

  private seatOfDevice(device: number): number {
    // 기기 번호는 그 기기 사람의 자리 번호다.
    return device;
  }

  /** 판을 멈추고 알린다. 누군지 확인하는 중인 알림(`pending`)은 뒤따르는 알림으로 바꾼다 */
  incident(incident: Incident): void {
    if (this.halted && !this.pendingIncident) return;
    this.halted = true;
    this.pendingIncident = incident.pending === true;
    this.onIncident(incident);
  }

  private pendingIncident = false;

  /**
   * 엔진 사건을 받는다. `view`는 사건 뒤의 공개 정보, `screen`은 참가자가 마지막에 받은 방장 화면이다(다시 이어져
   * 지난 사건을 한꺼번에 받으면 그 사건들보다 뒤의 화면)
   */
  handle(
    events: readonly GameEvent[],
    view: PublicView,
    screen?: HostScreen,
  ): void {
    if (screen) this.screen = screen;
    if (events.some((e) => e.type === "gameOver")) this.gameOver();
    if (this.halted) return;
    const redealt = events.some((e) => e.type === "redealtForDead");
    for (const event of events) {
      if (!this.shownBy(event, view)) {
        this.incident({ seat: 0, reason: EVENTS_AHEAD });
        return;
      }
      switch (event.type) {
        case "roundStarted":
          this.startDeal(event.roundNumber);
          if (this.rules.playerCount === 2) this.offerPick(view.turn);
          break;
        case "picked":
          this.onPicked(event.seat, event.index, view.turn);
          break;
        case "kittyTaken":
          if (!redealt) this.giveSlots(this.kitty, event.seat);
          break;
        case "killAttempt":
          if (event.killed !== null) this.dead.push(event.killed);
          break;
        case "redealtForDead":
          this.startRedeal(view);
          break;
        case "played":
          this.onPlayed(event, view);
          break;
        case "trickWon":
          this.trickIndex = event.trickIndex + 1;
          this.trickSize = 0;
          if (this.trickIndex === lastTrickIndex(this.rules)) {
            this.lastTurn = true;
            this.revealLastTurn();
          }
          break;
      }
    }
  }

  /** 열쇠를 내게 하는 사건이 방장 화면에도 나타났나(`HostScreen`). 화면이 다음 판이면 이 판은 끝났다 */
  private shownBy(event: GameEvent, view: PublicView): boolean {
    const { screen } = this;
    if (!screen) return true;
    if (event.type === "roundStarted")
      return showsRound(screen, this.deal, event.roundNumber);
    if (screen.roundNumber > this.deal) return true;
    switch (event.type) {
      case "picked": {
        const taken = screen.handCounts.reduce((a, b) => a + b, 0);
        return (
          event.seat === this.pickTurn() &&
          (screen.phase !== "pick" || this.pick.count < taken)
        );
      }
      case "kittyTaken":
        return screen.declarer === event.seat && screen.kittyCount === 0;
      case "killAttempt":
        return event.killed === null || screen.dead.includes(event.killed);
      case "redealtForDead":
        return (
          screen.kittyCount === 0 &&
          view.declarer === screen.declarer &&
          view.players.join() === screen.players.join() &&
          view.players.every((seat) => !this.dead.includes(seat))
        );
      case "trickWon":
        return showsTrick(screen, event.trickIndex, lastTrickIndex(this.rules));
      default:
        return true;
    }
  }

  /**
   * 마지막 턴이 시작했다: 모두 열쇠를 공개한다. 참가자는 자리마다 그 앞 턴까지 낸 카드가 열쇠로 다 확인됐을 때만 낸다
   * (방장이 마지막 턴이라고 말만 해서는 내지 않는다). 아직이면 열쇠가 올 때마다 다시 본다
   */
  private revealLastTurn(): void {
    if (!this.lastTurn || this.halted || this.lastTurnBlocked()) return;
    this.revealDeal(this.deal);
  }

  /** 참가자: 마지막 턴이 시작했다는데 그 앞 턴까지 낸 카드의 열쇠가 덜 왔다 */
  lastTurnBlocked(): boolean {
    if (!this.lastTurn || !this.screen || this.revealedDeals.has(this.deal))
      return false;
    return !everyonePlayed(
      [...this.playedSlots].map((slot) => this.seatOwners.get(slot) ?? -1),
      Math.min(this.rules.playerCount, PLAYING_SEATS),
      lastTrickIndex(this.rules),
    );
  }

  /** 덜 온 열쇠를 기다리면 화면에 알린다(참가자 자리가 넣는다) */
  keyWait?: KeyWait;

  /** 참가자: 마지막 턴에서 열쇠를 기다리는 기기 */
  waitingFor(): number[] {
    if (this.halted || !this.lastTurnBlocked()) return [];
    return lackingPlays(
      this.device,
      this.deal,
      this.pendingPlays.map((p) => this.deviceOf(p.seat)),
    );
  }

  private startDeal(deal: number): void {
    // 앞 판이 끝까지 가지 못했으면(모두 포기·딜미스) 그 판 열쇠도 공개해 검증에 쓴다.
    if (this.deal > 0 && !this.revealedDeals.has(this.deal))
      this.revealDeal(this.deal);
    this.deal = deal;
    this.seatOwners.clear();
    this.dead = [];
    this.pool = null;
    this.redealPlan = null;
    this.pendingPlays = [];
    this.playedSlots.clear();
    this.watch = null;
    this.trickIndex = 0;
    this.trickSize = 0;
    this.lastTurn = false;
    const plan = tokenDeal(this.rules);
    this.tokenDeals.set(deal, plan);
    this.kitty = [];
    this.pick = { count: 0, faceUp: -1, faceDown: -1, seat: -1 };
    const owners = new Map<number, number>();
    // 2마는 26번 고르고 남는 맨 아래 한 장이 바닥 카드다.
    if (this.rules.playerCount === 2) this.kitty = [0];
    plan.owners.forEach((seat, slot) => {
      if (seat < 0) {
        if (this.rules.playerCount !== 2) this.kitty.push(slot);
        return;
      }
      this.seatOwners.set(slot, seat);
      owners.set(slot, this.deviceOf(seat));
    });
    this.device.start(deal, this.devices, deckFor(this.rules));
    this.device.assign(deal, owners);
    this.updateBusy();
  }

  /** 2마: 지금 보여 준 두 장(덱 맨 뒤부터)과 몇 번째 고르기인지 */
  private pick = { count: 0, faceUp: -1, faceDown: -1, seat: -1 };

  /**
   * 2마: 지금 고를 자리. 판의 첫 선부터 번갈아 고른다. 참가자가 방장 화면으로 센다(지난 판이거나 방장이면 null). 화면의 선은
   * 당선하면 당선자로 바뀌므로, 공약을 시작했으면 맨 먼저 공약한 사람이 첫 선이다
   */
  private pickTurn(): number | null {
    const { screen } = this;
    if (screen?.roundNumber !== this.deal) return null;
    const first = screen.election.log[0]?.seat ?? screen.beginner;
    return (first + this.pick.count) % 2;
  }

  /** 2마: 다음 두 장을 내놓고, 앞면 카드는 차례인 사람만 열게 한다 */
  private offerPick(told: number | null): void {
    const size = this.tokenDeals.get(this.deal)?.size ?? 0;
    const top = size - 1 - this.pick.count * 2;
    const turn = this.pickTurn() ?? told;
    if (turn === null || top < 1) return;
    this.pick = { ...this.pick, faceUp: top, faceDown: top - 1, seat: turn };
    if (this.mayGive(turn))
      this.device.assign(this.deal, new Map([[top, this.deviceOf(turn)]]));
    this.updateBusy();
  }

  private onPicked(seat: number, index: 0 | 1, turn: number | null): void {
    const { faceUp, faceDown } = this.pick;
    const slot = index === 0 ? faceUp : faceDown;
    this.seatOwners.set(slot, seat);
    if (index === 1 && this.mayGive(seat))
      this.device.assign(this.deal, new Map([[slot, this.deviceOf(seat)]]));
    this.pick.count++;
    if (this.pick.count < 26) this.offerPick(turn);
    else this.pick.seat = -1;
  }

  /** 이 자리에게 줄 카드의 열쇠를 내도 되나. 내 자리면 낼 열쇠가 없다 */
  private mayGive(seat: number): boolean {
    return (
      this.deviceOf(seat) === this.device.id || this.onRelease(this.deal, false)
    );
  }

  private busy: BusyReason | null = null;
  private busyListeners = new Set<(busy: BusyReason | null) => void>();
  /** 내 기기가 받을 카드를 아직 다 열지 못했다. 왜 기다리는지(처음 섞기, 다시 섞기, 그 밖) */
  onBusy(listener: (busy: BusyReason | null) => void): () => void {
    this.busyListeners.add(listener);
    listener(this.busy);
    return () => this.busyListeners.delete(listener);
  }

  private over = false;
  /** 게임이 끝났다(그만두기 포함): 더 열 카드를 기다리지 않는다. 섞는 중에 끝나면 섞는 중 표시가 결과를 가린다 */
  private gameOver(): void {
    this.over = true;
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
    const mine = this.device.myCards(this.deal);
    const initial = this.tokenDeals.get(this.deal)?.owners;
    let reason: BusyReason | null =
      this.redealPlan !== null && !this.redeals.has(this.deal)
        ? "redeal"
        : null;
    // 아직 섞기 사슬이 끝나지 않았다.
    const ledger = this.device.ledger(this.deal);
    if (
      (ledger?.deck.length ?? 0) < (this.tokenDeals.get(this.deal)?.size ?? 0)
    )
      reason ??= "deal";
    // 2마: 내가 볼 앞면 카드를 아직 못 열었다.
    if (
      this.pick.seat >= 0 &&
      this.deviceOf(this.pick.seat) === me &&
      !mine.has(this.pick.faceUp)
    )
      reason ??= "wait";
    for (const [slot, seat] of this.seatOwners) {
      if (this.deviceOf(seat) !== me || mine.has(slot)) continue;
      const dealt =
        (initial?.[slot] ?? -1) >= 0 && slot < (initial?.length ?? 0);
      reason ??= dealt
        ? "deal"
        : this.redeals.get(this.deal)?.includes(slot)
          ? "redeal"
          : "wait";
    }
    return reason;
  }

  private giveSlots(slots: readonly number[], seat: number): void {
    const owners = new Map<number, number>();
    for (const slot of slots) {
      this.seatOwners.set(slot, seat);
      owners.set(slot, this.deviceOf(seat));
    }
    if (this.mayGive(seat)) this.device.assign(this.deal, owners);
    this.updateBusy();
  }

  /** 이 판에서 이미 죽은 것을 본 사람이 `players`에 아직 있나 */
  hasDeadAmong(players: readonly number[]): boolean {
    return players.some((seat) => this.dead.includes(seat));
  }

  /** 다시 섞을 자리: 바닥 카드, 죽은 순서대로 그 사람 자리(엔진의 덱 순서와 같다) */
  poolSlots(): number[] {
    const slots = [...this.kitty];
    for (const seat of this.dead)
      for (const [slot, owner] of this.seatOwners)
        if (owner === seat) slots.push(slot);
    return slots;
  }

  private startRedeal(view: PublicView): void {
    if (view.declarer === null) return;
    this.pool = this.poolSlots();
    this.redealPlan = { players: [...view.players], declarer: view.declarer };
    this.redealPlans.set(this.deal, this.redealPlan);
    for (const slot of this.pool) this.seatOwners.delete(slot);
    if (this.onRelease(this.deal, false))
      this.device.reshuffle(this.deal, this.pool);
    this.updateBusy();
  }

  /** 다시 나누기에 쓸 새 자리 번호(엔진 덱 순서). 방장이 엔진에 넣을 자리 표를 만들 때도 쓴다 */
  newSlotsFor(base: number, count: number): number[] {
    return Array.from({ length: count }, (_, i) => base + i);
  }

  private onSlots(deal: number, base: number, count: number): void {
    const redealPlan = this.redealPlans.get(deal);
    if (base === 0 || !redealPlan) return;
    const slots = this.newSlotsFor(base, count);
    this.redeals.set(deal, slots);
    const plan = redealOwners(redealPlan.players, redealPlan.declarer, slots);
    const owners = new Map<number, number>();
    for (const [slot, seat] of plan) {
      if (deal === this.deal) this.seatOwners.set(slot, seat);
      owners.set(slot, this.deviceOf(seat));
    }
    this.device.assign(deal, owners);
    if (this.revealedDeals.has(deal)) this.device.revealAll(deal);
    this.updateBusy();
  }

  private onPlayed(
    event: Extract<GameEvent, { type: "played" }>,
    view: PublicView,
  ): void {
    if (this.trickSize === 0) {
      this.leadInfo = {
        jokerSuit: event.jokerSuit,
        jokerCalled: event.jokerCall,
      };
    }
    this.trickSize++;
    this.watch ??= new RenegeWatch(this.rules, view.goal?.kiruda ?? "NT");
    const violation = this.watch.reveal(
      this.trickIndex,
      event.seat,
      event.card,
      {
        jokerSuit: this.leadInfo.jokerSuit,
        jokerCalled: this.leadInfo.jokerCalled,
      },
    );
    if (violation && "duplicate" in violation) {
      reportShuffleTamper(this.device, this.deal, violation.reason, (i) =>
        this.incident(i),
      );
      return;
    }
    if (violation) {
      const detail =
        "heldCard" in violation
          ? `${violation.trickIndex + 1}번째 턴에 ${obj(cardText(violation.played))} 냈는데, 그때 ${subj(cardText(violation.heldCard))} 손에 있었어요. ${violation.reason}`
          : violation.reason;
      this.incident({ seat: violation.seat, reason: detail });
      return;
    }
    this.pendingPlays.push({ seat: event.seat, card: event.card });
    this.checkPlays();
  }

  /** 낸 카드마다 그 사람 자리 중 열쇠가 다 모여 그 카드로 열리는 자리가 있는지 본다 */
  checkPlays(): void {
    if (this.pendingPlays.length === 0) return;
    const waiting: PendingPlay[] = [];
    for (const play of this.pendingPlays) {
      const slot = this.findPlayed(play);
      if (slot === null) waiting.push(play);
      else this.playedSlots.add(slot);
    }
    this.pendingPlays = waiting;
    this.revealLastTurn();
  }

  private findPlayed(play: PendingPlay): number | null {
    for (const [slot, seat] of this.seatOwners) {
      if (seat !== play.seat || this.playedSlots.has(slot)) continue;
      const card = this.device.open(this.deal, slot);
      if (card === play.card) return slot;
    }
    return null;
  }

  /** 아직 열쇠로 확인하지 못한 낸 카드 */
  unconfirmedPlays(): readonly PendingPlay[] {
    return this.pendingPlays;
  }

  /** 이 판 열쇠를 모두 공개한다(마지막 턴 또는 끝나지 못한 판) */
  revealDeal(deal: number): void {
    if (this.revealedDeals.has(deal)) return;
    if (!this.onRelease(deal, true)) return;
    this.revealedDeals.add(deal);
    // 다시 섞기 사슬이 아직이면(새로고침 뒤 다시 처리할 때) 새 자리까지 생긴 뒤에 공개한다.
    if (this.redealPending(deal)) return;
    this.device.revealAll(deal);
  }

  /** 다시 나누기를 시작했는데 새 자리가 아직 생기지 않았다 */
  private redealPending(deal: number): boolean {
    return this.redealPlans.has(deal) && !this.redeals.has(deal);
  }

  private openListeners = new Set<(deal: number) => void>();
  /** 판의 모든 자리가 열리면 */
  onOpened(listener: (deal: number) => void): () => void {
    this.openListeners.add(listener);
    return () => this.openListeners.delete(listener);
  }

  private tryOpenAll(deal: number): void {
    if (
      !this.revealedDeals.has(deal) ||
      this.openedDeals.has(deal) ||
      this.redealPending(deal)
    )
      return;
    const cards = this.device.openAll(deal);
    if (!cards) return;
    const values = this.device
      .liveSlots(deal)
      .map((slot) => cards.get(slot) as Card);
    if (new Set(values).size !== values.length) {
      reportShuffleTamper(
        this.device,
        deal,
        "열어 보니 같은 카드가 두 번 있어요.",
        (i) => this.incident(i),
      );
      return;
    }
    this.openedDeals.set(deal, cards);
    if (deal === this.deal) this.checkPlays();
    for (const l of this.openListeners) l(deal);
  }
}

/**
 * 참가자 기기: 열쇠를 공개한 판이 모두 열릴 때까지 기다린다(마이티·하트의 게임 끝 검증 앞).
 * 방장은 열쇠를 다 받자마자 판을 끝내고 판 끝 기록을 보내므로, 다른 참가자가 낸 마지막 열쇠가 이 기기에
 * 늦게 닿거나 아직 처리 중이면 기록이 먼저 온다. 화면이 아니라 coordinator로 본다: 화면은 내 카드가
 * 열려야 넘어가 한 걸음 늦을 수 있지만 사건은 화면을 받는 즉시 처리한다. 그만두기로 끝난 판처럼
 * 공개하지 않은 판은 기다리지 않는다. `ms`가 지나면 false(`HwatuGuestSeat.whenOpened`와 같은 상한)
 */
export function whenRevealedOpened(
  coordinator: {
    readonly revealedDeals: ReadonlySet<number>;
    readonly openedDeals: ReadonlyMap<number, unknown>;
    onOpened(listener: (deal: number) => void): () => void;
  },
  clock: Clock,
  ms = 30_000,
): Promise<boolean> {
  const ready = () =>
    [...coordinator.revealedDeals].every((d) => coordinator.openedDeals.has(d));
  if (ready()) return Promise.resolve(true);
  return new Promise((resolve) => {
    const off = coordinator.onOpened(() => {
      if (ready()) done(true);
    });
    const cancel = clock.after(ms, () => done(false));
    const done = (ok: boolean) => {
      off();
      cancel();
      resolve(ok);
    };
  });
}

/**
 * 화면의 자리 표를 바꿀 카드: 내가 연 카드, 판이 다 열렸으면 모든 자리의 카드. 마이티 끝 화면에는 주공이 버린 카드도
 * 실려(엔진 `viewOf`), 다른 자리는 판이 열려야 그 카드를 안다
 */
export function seatCards(
  coordinator: {
    readonly openedDeals: ReadonlyMap<number, ReadonlyMap<number, Card>>;
  },
  device: FairDevice,
  deal: number,
): ReadonlyMap<number, Card> {
  const mine = device.myCards(deal);
  const opened = coordinator.openedDeals.get(deal);
  return opened ? new Map([...mine, ...opened]) : mine;
}

/** 판 하나의 실제 패(진짜 카드로 다시 계산할 때). 아직 다 열지 못했으면 null */
export function roundDealOf(
  coordinator: FairCoordinator,
  deal: number,
): RoundDeal | null {
  const cards = coordinator.openedDeals.get(deal);
  const plan = coordinator.tokenDeals.get(deal);
  if (!cards || !plan) return null;
  const real = (c: Card) => {
    const slot = slotOfToken(c);
    return slot === null ? c : (cards.get(slot) as Card);
  };
  const redeal = coordinator.redeals.get(deal);
  return {
    deal: {
      hands: plan.deal.hands.map((h) => h.map(real)),
      kitty: plan.deal.kitty.map(real),
      ...(plan.deal.deck ? { deck: plan.deal.deck.map(real) } : {}),
    },
    ...(redeal ? { redeal: redeal.map((s) => cards.get(s) as Card) } : {}),
    cards,
  };
}
