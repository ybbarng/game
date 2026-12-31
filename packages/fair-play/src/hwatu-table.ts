import { cardOf, HWATU_DECK, isHiddenId, type PresetDeal } from "@game/hwatu";
import type { Card } from "@game/mighty-engine";

import {
  type Clock,
  KEY_WAIT_MS,
  keysLate,
  outOfTurn,
  realClock,
} from "./clock";
import type { BusyReason, Incident } from "./coordinator";
import {
  EARLY_DEALS,
  FairDevice,
  type FairWire,
  type GroupName,
  type OpenShuffle,
} from "./device";
import { HeardSteps } from "./heard-steps";
import {
  ASKED_TOO_EARLY,
  DECK_STEP_CHANGED,
  DECK_STEP_UNKNOWN,
  type EndPromise,
  EndRequests,
  isRetired,
  type KeyRelease,
  KeyReleases,
  promiseBroken,
  readStepPromise,
  type StepPromise,
} from "./key-release";
import { KeyWait } from "./key-wait";
import type { FairControl } from "./messages";
import { nothingOpened } from "./nothing-opened";
import type { PartySnapshot } from "./protocol";
import { hideUnopenedHands, type LateView, QuitViews } from "./quit-views";
import { slotOfToken, swapTokens, tokenOf } from "./slot-token";
import { reportShuffleTamper } from "./tamper";
import type { SeededTestRandom } from "./test-random";
import { deckKey, endKey, type KeptHeard, UndoneWatch } from "./undone-watch";

/*
 * 화투 멘탈 포커(docs/27 3절). 마이티·하트와 같은 섞기·열쇠(device.ts)에 48장 덱을 얹는다.
 * 게임마다 다른 것은 `HwatuFairSpec`으로 받고, 진행은 세 게임(고스톱·민화투·나이롱뽕)이 함께 쓴다.
 *
 * 카드가 움직이는 방법은 넷이다.
 * - 나눠 주기: 손패 자리는 받는 사람만 연다(그 기기를 뺀 모두가 열쇠를 공개한다)
 * - 바닥에 깔기: 바닥 자리는 모두가 열쇠를 공개해 모두가 본다(`PUBLIC`)
 * - 더미에서 뒤집기: 그 순간 모두가 열쇠를 공개한다
 * - 더미에서 한 장 가져오기(나이롱뽕): 가져가는 기기를 뺀 모두가 열쇠를 공개해 그 사람만 본다
 *
 * 방장 엔진은 아직 열리지 않은 카드를 자리 표(`?_12`)로 든다. 화투 카드 조회는 자리 표를 "어느 달과도
 * 맞지 않는 카드"로 본다(@game/hwatu `cardOf`). 엔진이 숨은 카드를 알아야 하는 순간은 셋이다.
 * - 손패를 낼 때(흔들기·폭탄·뽕·스톱·약처럼 보여야 하는 카드 포함): 낸 사람이 그 자리 열쇠를 공개한다
 * - 더미를 쓸 때: 방장이 엔진을 한 걸음 미리 돌려 보고(자리 표로) 더미가 몇 장 나가는지 본 뒤,
 *   그 자리를 열라고 모두에게 알린다(`deck`). 판 끝에 진짜 카드로 다시 돌려 그 요청이 맞았는지 본다
 * - 판 점수가 남은 손패에 달린 게임(나이롱뽕): 판이 끝나는 걸음 전에 모두 열쇠를 공개한다(`all`)
 *
 * 다음 판 패는 앞 판이 끝나자마자 섞고 나눈다. 바닥이 열리면 같은 달 넉 장인지(다시 섞기), 손패가 열리면
 * 총통인지(고스톱) 보고 나서 "준비"를 알린다. 방장은 모두 준비되면 그 패로 판을 시작한다.
 */

/** 화투 48장(카드 번호표 순서) */
export const HWATU_CARDS: readonly Card[] = HWATU_DECK.map((c) => c.id as Card);

/** 모두에게 여는 자리(바닥·뒤집기)의 주인 */
const PUBLIC = -1;

export type HwatuStep<State, Event> =
  | { ok: true; state: State; events: Event[] }
  | { ok: false; error: string };

/** 화면에서 함께 쓰는 칸 */
export interface HwatuViewLike {
  hand: string[];
  decision: unknown;
  roundNumber: number;
}

/** 게임마다 다른 것 */
export interface HwatuFairSpec<
  Rules,
  State,
  View extends HwatuViewLike,
  Action,
  Event,
> {
  players(rules: Rules): number;
  /** 판마다 자리별 손패 장수와 바닥 장수(시드는 시작하자마자 공개돼 선을 계산할 수 있다) */
  layout(
    rules: Rules,
    seed: number,
    round: number,
  ): { hands: number[]; floor: number };
  /** 바닥에 같은 달 넉 장이 깔리면 다시 섞는다(고스톱·민화투) */
  redealOnFour: boolean;
  /** 처음 받은 손패에 같은 달 넉 장(총통)이면 그 넉 장을 모두에게 보인다(고스톱) */
  chongtong?: boolean;
  /**
   * 판이 끝나는 걸음 전에 모든 카드를 연다(나이롱뽕: 남은 손패 합이 점수다). 이 화면에서 다음 걸음에 끝날 수 있는지로
   * 둔다. 참가자는 남의 패를 몰라 넉넉히 보고, 정말 끝나는 행동이었는지는 게임 끝에 약속(`EndPromise`)으로 본다. 없는
   * 게임의 방장은 열쇠를 모두 달라고(`all`) 하지 않는다
   */
  revealBeforeEnd?: (view: View) => boolean;
  createMatch(
    rules: Rules,
    seed: number,
    preset: PresetDeal,
  ): { state: State; events: Event[] };
  step(state: State, seat: number, action: Action): HwatuStep<State, Event>;
  viewOf(state: State, seat: number): View;
  pendingSeats(state: State): number[];
  /** 다음 판 패를 넣는다(null이면 지운다) */
  withPreset(state: State, preset: PresetDeal | null): State;
  roundOf(state: State): number;
  deckOf(state: State): readonly string[];
  /** 판이 끝났다(다음 판을 기다리거나 게임이 끝났다) */
  roundOver(state: State): boolean;
  gameOver(state: State): boolean;
  /** 화면 기준: 판이 끝났나·게임이 끝났나(참가자가 다음 판 섞기를 시작한다) */
  viewRoundOver(view: View): boolean;
  viewGameOver(view: View): boolean;
  /** 이 걸음에 더미에서 나간 카드마다 누가 보나: null이면 모두(뒤집기), 자리 번호면 그 자리만(가져오기) */
  deckUses(events: readonly Event[], consumed: number): (number | null)[];
  /** 이 행동으로 모두에게 보일 내 손패(낼 카드, 흔들어 보일 카드, 뽕할 두 장, 스톱·약이면 손패 전부) */
  revealsOf(action: Action, view: View): string[];
  /** 행동이 낸다고 한 카드(열쇠로 연 카드와 맞춰 본다) */
  claimedOf(action: Action): string[];
  /**
   * 더미를 모두에게 열어도 되는 때인가(참가자 기기가 방장의 요청을 받을 때 본다). `fresh`는 차례인 사람의
   * 손패 자리 가운데 모두에게 열렸는데 화면 어디에도 아직 없는 카드(이번 차례에 막 낸 카드)다.
   * 방장이 자기 차례에 카드를 내기 전에 뒤집을 카드를 미리 열어 보지 못하게 한다. 없으면 보지 않는다
   */
  deckGuard?(view: View, fresh: readonly string[]): boolean;
  /** 진짜 카드 화면을 다시 계산한다(내 패에 따라 달라지는 결정, 손패 정렬). 이미 진짜 화면이면 그대로 */
  refreshView(view: View): View;
  /**
   * 누른 때에 따라 달라지는 칸만 같은 값으로 맞춘다(나이롱뽕 응답 창). 방장이 앞자리로 돌아와 이어 하면, 모두 전과 같이 두어도
   * 누른 때는 달라진다. 시간을 재지 않는 게임은 두지 않는다
   */
  untimed?: { view(view: View): View; action(action: Action): Action };
}

/** 자리 번호: 자리 번호 순서로 손패, 그다음 바닥, 남은 것은 더미(앞이 맨 위) */
export interface HwatuLayout {
  hands: number[][];
  floor: number[];
  deck: number[];
}

export function hwatuLayout(
  handSizes: readonly number[],
  floor: number,
): HwatuLayout {
  let next = 0;
  const take = (n: number) => Array.from({ length: n }, () => next++);
  const hands = handSizes.map(take);
  const floorSlots = take(floor);
  return { hands, floor: floorSlots, deck: take(HWATU_CARDS.length - next) };
}

/** 판 번호와 다시 섞은 횟수로 기기의 판 번호(섞기 한 번) */
export function hwatuDealId(round: number, attempt: number): number {
  return round * 64 + attempt;
}

/** `hwatuDealId`의 판 번호 */
const roundOfDeal = (deal: number): number => Math.floor(deal / 64);

/** 판 하나의 진짜 패: 엔진에 넣는 패와 자리 → 카드 */
export interface HwatuRoundDeal {
  preset: PresetDeal;
  cards: ReadonlyMap<number, Card>;
}

/** 방장이 연 더미 자리(`to`: −1이면 모두, 아니면 그 기기) */
export interface DeckRequest {
  slot: number;
  to: number;
  /** 이 카드를 쓰는 걸음의 약속. 예전 화면의 방장은 싣지 않는다 */
  by?: StepPromise;
}

export interface HwatuLogged<Action = unknown> {
  seat: number;
  action: Action;
  bot?: true;
}

/** 기록 속 행동에서 멘탈 포커 칸(연 자리)을 뺀다 */
export function realHwatuAction<Action>(action: Action): Action {
  if (typeof action !== "object" || action === null) return action;
  const { fairSlots: _, ...rest } = action as Action & { fairSlots?: unknown };
  return rest as Action;
}

// 값 안의 자리 표를 아는 카드로 바꾸기는 slot-token.ts(여기서 다시 내보낸다)
export { swapTokens };

/** 준비하며 보인 카드가 제 손패의 같은 달 넉 장이 아니다 */
export const NOT_CHONGTONG = "총통이 아닌 카드를 총통이라고 보였어요.";
/** 끝나지 않은 판에 다음 판으로 가는 「계속」이 있다. 그 단추는 방장이 판이 끝났다고 한 화면에만 있다 */
export const NOT_ROUND_END = "방장이 끝나지 않은 판을 끝났다고 했어요.";

/** 같은 달 넉 장이 있는 달 */
function fourMonth(cards: readonly string[]): number | null {
  const count = new Map<number, number>();
  for (const id of cards) {
    const m = cardOf(id).month;
    count.set(m, (count.get(m) ?? 0) + 1);
  }
  for (const [m, n] of count) if (n >= 4) return m;
  return null;
}

interface RoundCtx {
  round: number;
  attempt: number;
  dealId: number;
  layout: HwatuLayout;
  /** 바닥이 열렸고 다시 섞을 일이 없다 */
  floorOk: boolean;
  /** 내 패를 다 열어 준비를 알렸다 */
  readySent: boolean;
  /** 준비를 알린 기기와 그 기기가 먼저 보인 자리(총통). 방장이 센다 */
  ready: Map<number, number[]>;
  /** 다음에 열 더미 자리(layout.deck의 몇 번째) */
  deckNext: number;
  requests: DeckRequest[];
  allRevealed: boolean;
  /** 판이 끝나 모든 카드를 열었다 */
  opened: Map<number, Card> | null;
}

/** 방장·참가자가 똑같이 돌리는 진행: 판마다 섞고 나누기, 바닥 열기, 더미 요청, 판 끝 열기 */
export class HwatuCoordinator<
  Rules,
  State,
  View extends HwatuViewLike,
  Action,
  Event,
> {
  readonly device: FairDevice;
  readonly spec: HwatuFairSpec<Rules, State, View, Action, Event>;
  readonly rules: Rules;
  readonly seed: number;
  private readonly deviceOf: (seat: number) => number;
  readonly devices: readonly number[];
  private readonly onIncident: (incident: Incident) => void;
  private readonly onReady: (deal: number, shown: number[]) => void;
  private readonly onRelease: (round: number) => boolean;
  /** 판 끝에 덜 온 열쇠를 기다리면 화면에 알린다 */
  readonly keyWait: KeyWait;
  /** 방장이 모두 달라고 한 섞기. 내가 아직 내지 않았으면 내 열쇠도 기다리는 것으로 보인다 */
  readonly asked = new Set<number>();
  halted = false;
  private pendingIncident = false;
  readonly rounds = new Map<number, RoundCtx>();
  private readonly byDeal = new Map<number, RoundCtx>();
  /** 판을 시작하기 전에 온 더미 요청(다시 들어온 기기가 기록을 다시 받을 때) */
  private early: ({ deal: number } & DeckRequest)[] = [];
  private earlyAll = new Set<number>();
  latest = 0;

  constructor(options: {
    spec: HwatuFairSpec<Rules, State, View, Action, Event>;
    rules: Rules;
    seed: number;
    device: FairDevice;
    deviceOf: (seat: number) => number;
    devices: readonly number[];
    onIncident: (incident: Incident) => void;
    /** 내 패를 다 열었다(참가자는 방장에게 알린다). `shown`은 먼저 보인 자리(총통) */
    onReady: (deal: number, shown: number[]) => void;
    /** 이 판의 열쇠를 모두 내기 직전(참가자만). false면 내지 않는다 */
    onRelease?: (round: number) => boolean;
    clock: Clock;
    /** 놓친 열쇠를 방장에게 다시 청한다(참가자만) */
    onKeysMissing?: (() => void) | undefined;
  }) {
    this.spec = options.spec;
    this.rules = options.rules;
    this.seed = options.seed;
    this.device = options.device;
    this.deviceOf = options.deviceOf;
    this.devices = options.devices;
    this.onIncident = options.onIncident;
    this.onReady = options.onReady;
    this.onRelease = options.onRelease ?? (() => true);
    this.keyWait = new KeyWait({
      clock: options.clock,
      missing: () => this.waitingFor(),
      ask: options.onKeysMissing,
    });
    this.device.on("cards", () => this.check());
    this.device.on("slots", () => this.check());
    this.device.on("keys", () => this.check());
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

  /** 판을 섞고 나눈다(이미 시작했으면 그대로) */
  beginRound(round: number): void {
    if (this.rounds.has(round)) return;
    const shape = this.spec.layout(this.rules, this.seed, round);
    const ctx: RoundCtx = {
      round,
      attempt: 0,
      dealId: hwatuDealId(round, 0),
      layout: hwatuLayout(shape.hands, shape.floor),
      floorOk: false,
      readySent: false,
      ready: new Map(),
      deckNext: 0,
      requests: [],
      allRevealed: false,
      opened: null,
    };
    this.rounds.set(round, ctx);
    this.latest = Math.max(this.latest, round);
    this.startAttempt(ctx);
  }

  private startAttempt(ctx: RoundCtx): void {
    ctx.dealId = hwatuDealId(ctx.round, ctx.attempt);
    ctx.floorOk = false;
    ctx.readySent = false;
    ctx.ready = new Map();
    this.byDeal.set(ctx.dealId, ctx);
    const owners = new Map<number, number>();
    ctx.layout.hands.forEach((slots, seat) => {
      for (const slot of slots) owners.set(slot, this.deviceOf(seat));
    });
    for (const slot of ctx.layout.floor) owners.set(slot, PUBLIC);
    this.device.start(ctx.dealId, this.devices, HWATU_CARDS);
    this.device.assign(ctx.dealId, owners);
    // 끝난 판을 되살리다 다시 섞은 것을 알았다: 두었던 섞기의 열쇠를 연다.
    if (ctx.allRevealed) this.device.revealAll(ctx.dealId);
    this.replayEarly(ctx);
    this.updateBusy();
  }

  ctxOf(round: number): RoundCtx | undefined {
    return this.rounds.get(round);
  }

  dealOf(round: number): number | null {
    return this.rounds.get(round)?.dealId ?? null;
  }

  /** 이 판에서 이 기기가 아는 카드: 내 카드와 모두에게 열린 카드 */
  knownCards(round: number): Map<number, Card> {
    const ctx = this.rounds.get(round);
    const out = new Map<number, Card>();
    // 바닥을 보기 전에는 이 섞기로 두는지 모른다. 다시 섞은 판에 새로고침해 들어오면 기기는 처음 섞기의 내 손패도 기억하고
    // 있어, 그 카드를 넘기면 지금 손패의 자리 표가 엉뚱한 카드로 바뀐다.
    if (!ctx?.floorOk) return out;
    for (const [slot, card] of this.device.myCards(ctx.dealId))
      out.set(slot, card);
    const ledger = this.device.ledger(ctx.dealId);
    if (!ledger) return out;
    for (let slot = 0; slot < ledger.deck.length; slot++) {
      if (out.has(slot)) continue;
      const card = this.device.open(ctx.dealId, slot);
      if (card !== null) out.set(slot, card);
    }
    return out;
  }

  /** 모두에게 열린 카드(내 카드 빼고) */
  publicCards(round: number): Map<number, Card> {
    const ctx = this.rounds.get(round);
    const out = new Map<number, Card>();
    if (!ctx) return out;
    const ledger = this.device.ledger(ctx.dealId);
    if (!ledger) return out;
    for (let slot = 0; slot < ledger.deck.length; slot++) {
      const card = this.device.open(ctx.dealId, slot);
      if (card !== null) out.set(slot, card);
    }
    return out;
  }

  /**
   * 이 판을 엔진에 넣는 패: 아직 모르는 카드는 자리 표, 모두에게 열린 카드는 진짜 카드. 손패는 준비와 함께 보인 총통만
   * 진짜 카드로 넣는다. 그 밖의 손패는 이미 열렸어도 판을 시작할 때는 자리 표로 두고, 다음 걸음부터 진짜 카드로
   * 바뀐다(`opened`)
   */
  presetFor(round: number): PresetDeal | null {
    const ctx = this.rounds.get(round);
    if (!ctx?.floorOk) return null;
    const known = this.publicCards(round);
    const card = (slot: number) => (known.get(slot) ?? tokenOf(slot)) as string;
    const shown = new Set([...ctx.ready.values()].flat());
    const inHand = (slot: number) =>
      shown.has(slot) ? card(slot) : tokenOf(slot);
    return {
      hands: ctx.layout.hands.map((slots) => slots.map(inHand)),
      floor: ctx.layout.floor.map(card),
      deck: ctx.layout.deck.map(card),
      redeals: ctx.attempt,
    };
  }

  /** 바닥이 열리고(다시 섞을 일이 없고) 내 패를 다 열었다 */
  readyHere(round: number): boolean {
    const ctx = this.rounds.get(round);
    return ctx?.readySent === true;
  }

  /**
   * 모두 준비됐다(방장이 본다): 내 준비 + 참가자 기기 모두의 준비, 그리고 그 기기들이 먼저 보인
   * 자리(총통)가 다 열렸다(열쇠 메시지가 준비 알림보다 늦게 처리될 수 있다)
   */
  readyAll(round: number): boolean {
    const ctx = this.rounds.get(round);
    if (!ctx?.readySent) return false;
    return this.devices.every((d) => this.shownBy(ctx, d) === "ok");
  }

  /** 이 기기가 준비하며 보인 자리가 제 손패의 총통인가. 준비를 알리지 않았거나 아직 다 열리지 않았으면 wait */
  private shownBy(ctx: RoundCtx, device: number): "ok" | "wait" | "wrong" {
    const shown = ctx.ready.get(device);
    if (!shown) return "wait";
    if (shown.length === 0) return "ok";
    // 컴퓨터 자리를 맡은 방장 기기는 총통이 여럿일 수 있다. 자리마다 넉 장이다.
    const fours = ctx.layout.hands
      .filter((_, seat) => this.deviceOf(seat) === device)
      .map((slots) => slots.filter((s) => shown.includes(s)))
      .filter((slots) => slots.length > 0);
    if (
      !this.spec.chongtong ||
      fours.some((slots) => slots.length !== 4) ||
      fours.flat().length !== shown.length
    )
      return "wrong";
    const cards = fours.map((slots) =>
      slots.map((s) => this.device.open(ctx.dealId, s)),
    );
    if (cards.flat().includes(null)) return "wait";
    return cards.every((four) => fourMonth(four as Card[]) !== null)
      ? "ok"
      : "wrong";
  }

  /** 총통이 아닌 카드를 총통이라고 보인 기기를 짚는다 */
  private checkShown(ctx: RoundCtx): void {
    const liar = this.devices.find((d) => this.shownBy(ctx, d) === "wrong");
    if (liar !== undefined)
      this.incident({ seat: liar, reason: NOT_CHONGTONG });
  }

  /** 다른 기기가 준비를 알렸다(`shown`: 먼저 보인 자리) */
  receiveReady(deal: number, from: number, shown: readonly number[]): void {
    if (!Number.isInteger(deal)) return;
    // 한 장 더 남겨, 덱보다 많은 자리를 보인 것은 총통이 아님을 알아본다(`shownBy`).
    const slots = shown
      .filter((s) => Number.isInteger(s) && s >= 0 && s < HWATU_CARDS.length)
      .slice(0, HWATU_CARDS.length + 1);
    const ctx = this.byDeal.get(deal);
    if (!ctx || ctx.dealId !== deal || !ctx.readySent) {
      this.holdReady(deal, from, slots);
      return;
    }
    ctx.ready.set(from, slots);
    this.checkShown(ctx);
    this.notify();
  }

  /** 내가 준비하기 전에 온 준비 알림. 보낸 기기 → 섞기 → 보인 자리 */
  private readonly earlyReady = new Map<number, Map<number, number[]>>();

  /** 섞기마다 마지막 것 하나만, 보낸 기기마다 뒤의 `EARLY_DEALS`개를 맡는다. 앞 판의 준비는 판을 시작한 뒤라 쓰지 않는다 */
  private holdReady(deal: number, from: number, slots: number[]): void {
    const held = this.earlyReady.get(from) ?? new Map<number, number[]>();
    this.earlyReady.set(from, held.set(deal, slots));
    if (held.size > EARLY_DEALS) held.delete(Math.min(...held.keys()));
  }

  private takeReady(ctx: RoundCtx): void {
    for (const [from, held] of this.earlyReady) {
      const slots = held.get(ctx.dealId);
      if (slots) ctx.ready.set(from, slots);
      held.delete(ctx.dealId);
    }
  }

  private check(): void {
    for (const ctx of this.rounds.values()) {
      this.checkRound(ctx);
      this.checkShown(ctx);
    }
    this.notify();
  }

  private checkRound(ctx: RoundCtx): void {
    if (this.halted) return;
    const { dealId } = ctx;
    if (!ctx.floorOk) {
      const floor = ctx.layout.floor.map((s) => this.device.open(dealId, s));
      if (floor.some((c) => c === null)) return;
      const cards = floor as Card[];
      if (new Set(cards).size !== cards.length) {
        reportShuffleTamper(
          this.device,
          dealId,
          "바닥에 같은 카드가 두 번 있어요.",
          (i) => this.incident(i),
        );
        return;
      }
      if (this.spec.redealOnFour && fourMonth(cards) !== null) {
        // 바닥에 같은 달 넉 장: 모두가 같은 바닥을 보므로 똑같이 다시 섞는다.
        ctx.attempt += 1;
        this.startAttempt(ctx);
        return;
      }
      ctx.floorOk = true;
      this.updateBusy();
    }
    if (!ctx.readySent) {
      const me = this.device.id;
      const mine = this.device.myCards(dealId);
      const mySeats = ctx.layout.hands
        .map((slots, seat) => ({ slots, seat }))
        .filter((h) => this.deviceOf(h.seat) === me);
      if (mySeats.some((h) => h.slots.some((s) => !mine.has(s)))) return;
      const shown: number[] = [];
      if (this.spec.chongtong) {
        // 총통: 같은 달 넉 장을 받았으면 모두에게 보인다(엔진이 판을 바로 끝낸다).
        for (const { slots } of mySeats) {
          const cards = slots.map((s) => mine.get(s) as Card);
          const month = fourMonth(cards);
          if (month === null) continue;
          shown.push(
            ...slots.filter(
              (s) => cardOf(mine.get(s) as string).month === month,
            ),
          );
        }
        if (shown.length > 0) this.device.reveal(dealId, shown, "proof");
      }
      ctx.readySent = true;
      ctx.ready.set(this.device.id, shown);
      this.takeReady(ctx);
      this.onReady(dealId, shown);
      this.updateBusy();
    }
    if (ctx.allRevealed && !ctx.opened) {
      const cards = this.device.openAll(dealId);
      if (cards) {
        if (new Set(cards.values()).size !== cards.size) {
          reportShuffleTamper(
            this.device,
            dealId,
            "열어 보니 같은 카드가 두 번 있어요.",
            (i) => this.incident(i),
          );
          return;
        }
        ctx.opened = cards;
        for (const l of this.openListeners) l(ctx.round);
      }
    }
  }

  /**
   * 방장이 더미 자리를 열라고 했다. 더미는 순서대로만 연다(앞에서부터). 맞았는지는 판 끝에
   * 진짜 카드로 다시 돌려 본다(`checkHwatuReplay`)
   */
  request(deal: number, { slot, to, by }: DeckRequest): void {
    const ctx = this.byDeal.get(deal);
    if (!ctx || ctx.dealId !== deal) {
      this.early.push({ deal, slot, to, ...(by ? { by } : {}) });
      return;
    }
    if (ctx.requests.some((r) => r.slot === slot)) return;
    const expected = ctx.layout.deck[ctx.deckNext];
    if (slot !== expected || (to !== PUBLIC && !this.devices.includes(to))) {
      this.incident({
        seat: 0,
        reason: "방장이 더미를 순서와 다르게 열라고 했어요.",
      });
      return;
    }
    ctx.deckNext += 1;
    const step = by && (this.toldAgain.get(deckKey(deal, slot)) ?? by);
    ctx.requests.push({ slot, to, ...(step ? { by: step } : {}) });
    this.device.assign(deal, new Map([[slot, to]]));
    this.updateBusy();
    this.keyWait.check();
  }

  /** 새로 이어진 방장이 다시 말한 걸음. 앞서 들은 요청을 아직 처리하지 못했으면 처리할 때 쓴다 */
  private readonly toldAgain = new Map<string, StepPromise>();

  /** 새로 이어진 방장이 이미 말한 자리를 같은 걸음에 쓴다고 다시 말했다. 누른 때는 그 말의 것으로 둔다 */
  retold(deal: number, slot: number, by: StepPromise): void {
    this.toldAgain.set(deckKey(deal, slot), by);
    const ctx = this.byDeal.get(deal);
    const request = ctx?.requests.find((r) => r.slot === slot);
    if (request?.by) request.by = by;
  }

  /** 판 끝(또는 판이 끝나는 걸음 전): 내 열쇠를 모두 공개한다 */
  revealAll(deal: number): void {
    const ctx = this.byDeal.get(deal);
    if (!ctx || ctx.dealId !== deal) {
      this.earlyAll.add(deal);
      return;
    }
    if (ctx.allRevealed || !this.onRelease(ctx.round)) return;
    ctx.allRevealed = true;
    this.device.revealAll(deal);
    this.check();
  }

  private replayEarly(ctx: RoundCtx): void {
    const mine = this.early.filter((e) => e.deal === ctx.dealId);
    this.early = this.early.filter((e) => e.deal !== ctx.dealId);
    for (const { deal, ...request } of mine) this.request(deal, request);
    if (this.earlyAll.delete(ctx.dealId)) this.revealAll(ctx.dealId);
  }

  /** 이 판에서 방장이 연 더미 자리들 */
  requestsOf(round: number): readonly DeckRequest[] {
    return this.rounds.get(round)?.requests ?? [];
  }

  /** 판이 끝났다: 판 끝 확인을 위해 모두 열고, 게임이 이어지면 다음 판을 섞는다 */
  roundEnded(round: number, gameOver: boolean): void {
    const ctx = this.rounds.get(round);
    if (ctx) this.revealAll(ctx.dealId);
    if (!gameOver) this.beginRound(round + 1);
  }

  /** 판 하나의 진짜 패(모두 열린 판) */
  roundDeal(round: number): HwatuRoundDeal | null {
    const ctx = this.rounds.get(round);
    const cards = ctx?.opened;
    if (!ctx || !cards) return null;
    const card = (slot: number) => cards.get(slot) as string;
    return {
      preset: {
        hands: ctx.layout.hands.map((slots) => slots.map(card)),
        floor: ctx.layout.floor.map(card),
        deck: ctx.layout.deck.map(card),
        redeals: ctx.attempt,
      },
      cards,
    };
  }

  private openListeners = new Set<(round: number) => void>();
  onOpened(listener: (round: number) => void): () => void {
    this.openListeners.add(listener);
    return () => this.openListeners.delete(listener);
  }

  private waiters = new Set<() => void>();
  /** 상태가 바뀔 때마다 부를 함수(기다리는 쪽이 조건을 다시 본다) */
  watch(fn: () => void): () => void {
    this.waiters.add(fn);
    return () => this.waiters.delete(fn);
  }
  private notify(): void {
    for (const w of [...this.waiters]) w();
    this.keyWait.check();
  }

  /** 모두 열기로 한 판이나 뒤집는 카드의 열쇠를 내지 않은 기기. 그만둔 게임은 기다리지 않는다 */
  private waitingFor(): number[] {
    const ctx = this.rounds.get(this.latest);
    if (this.halted || this.quit || !ctx || ctx.opened) return [];
    if (ctx.allRevealed || this.asked.has(ctx.dealId))
      return this.device.missingFrom(ctx.dealId);
    const flip = ctx.requests.at(-1);
    return flip?.to === PUBLIC &&
      this.device.open(ctx.dealId, flip.slot) === null
      ? this.device.missingKeys(ctx.dealId, flip.slot)
      : [];
  }

  private busy: BusyReason | null = null;
  private busyListeners = new Set<(busy: BusyReason | null) => void>();
  onBusy(listener: (busy: BusyReason | null) => void): () => void {
    this.busyListeners.add(listener);
    listener(this.busy);
    return () => this.busyListeners.delete(listener);
  }

  private over = false;
  private quit = false;
  /** 게임이 끝났다(그만두기면 `quit`): 다음 판을 섞던 중이어도 섞는 중 표시를 끈다 */
  gameOver(quit: boolean): void {
    this.over = true;
    this.quit = quit;
    this.updateBusy();
    this.keyWait.check();
  }

  /** 섞고 나누는 중이면 "deal"(화면이 섞는 모습을 보인다) */
  private updateBusy(): void {
    const ctx = this.over ? undefined : this.rounds.get(this.latest);
    const reason: BusyReason | null =
      ctx && !ctx.readySent ? (ctx.attempt > 0 ? "redeal" : "deal") : null;
    if (reason === this.busy) return;
    this.busy = reason;
    for (const l of this.busyListeners) l(reason);
  }
}

export type HwatuReplayCheck<State> =
  /** 첫 판 패도 모르면 `state`는 null(`nothingOpened`) */
  | {
      ok: true;
      state: State | null;
      states: State[];
      upTo: number;
      /** 부정의 증거는 없지만 확인하지 못한 것 */
      unchecked?: string;
    }
  /** `seat`가 null이면 누구 탓인지 가릴 수 없다 */
  | { ok: false; index: number; seat: number | null; reason: string };

/** 총통을 받은 사람이 보이지 않았다. 방장은 모두의 준비를 직접 듣고 시작하므로 그 사람 탓임을 안다 */
export const CHONGTONG_UNTOLD = "총통을 받고도 알리지 않았어요.";
/** 총통이 나온 판을 방장이 끝내지 않았다. 방장 기기나 내가 받아, 방장이 알고 있었다 */
export const CHONGTONG_PLAYED_ON =
  "총통이 나왔는데 방장이 판을 끝내지 않았어요.";
/** 받은 사람이 알리지 않았는지, 방장이 알고도 이었는지 다른 참가자는 모른다 */
export const CHONGTONG_UNCLEAR =
  "총통이 나왔는데 판이 이어졌어요. 받은 사람이 알리지 않았는지, 방장이 알고도 이었는지는 알 수 없어요.";

/** 총통으로 시작하자마자 끝났어야 할 판이 이어졌다. 이 판에 총통이 없으면 null. `self`는 확인하는 기기 */
function chongtongPlayedOn(
  { hands }: PresetDeal,
  { deviceOf, self }: { deviceOf(seat: number): number; self: number },
): { seat: number | null; reason: string } | null {
  const holders = hands.flatMap((hand, seat) =>
    fourMonth(hand) === null ? [] : [deviceOf(seat)],
  );
  const [holder] = holders;
  if (holder === undefined) return null;
  // 여럿이 받았어도 방장은 제 총통만으로 판을 끝냈어야 한다.
  if (holders.includes(0) || holders.includes(self))
    return { seat: 0, reason: CHONGTONG_PLAYED_ON };
  return self === 0
    ? { seat: holder, reason: CHONGTONG_UNTOLD }
    : { seat: null, reason: CHONGTONG_UNCLEAR };
}

/** 더미를 연 행동이 진짜 카드로는 규칙에 맞지 않는다. 그 행동을 보낸 기기 탓이다(방장이 본다) */
const DECK_STEP_BROKEN =
  "더미 카드를 열게 한 행동이 진짜 카드로는 규칙에 맞지 않아요.";

/** 기록에 엔진이 읽지 못하는 행동이 있다 */
const UNREADABLE_ACTION = "방장 기록에 규칙에 없는 행동이 있어요.";

/** 카드 대신 자리 표만 넣은 판 패(진짜 패를 아직 모르는 판) */
function dummyPreset(shape: { hands: number[]; floor: number }): PresetDeal {
  const layout = hwatuLayout(shape.hands, shape.floor);
  return {
    hands: layout.hands.map((s) => s.map(tokenOf)),
    floor: layout.floor.map(tokenOf),
    deck: layout.deck.map(tokenOf),
  };
}

/** 다음 판 패만 있으면 이 행동으로 다음 판이 시작되나. 패 대신 자리 표를 넣어 본다 */
function opensNextRound<
  Rules,
  State,
  View extends HwatuViewLike,
  Action,
  Event,
>(
  spec: HwatuFairSpec<Rules, State, View, Action, Event>,
  rules: Rules,
  seed: number,
  state: State,
  { seat, action }: HwatuLogged<Action>,
): boolean {
  const round = spec.roundOf(state);
  const input = spec.withPreset(
    state,
    dummyPreset(spec.layout(rules, seed, round + 1)),
  );
  try {
    const result = spec.step(input, seat, realHwatuAction(action));
    return result.ok && spec.roundOf(result.state) !== round;
  } catch {
    return false;
  }
}

/**
 * 판마다의 진짜 패로 기록을 처음부터 다시 돌린다. 아직 패를 모르는 판에 들어서면 거기서 멈춘다.
 * `requests`(판 → 방장이 연 더미 자리)가 있으면 더미를 엔진이 쓴 대로만 열었는지도 본다
 * (방장이 더미를 미리 열어 보거나, 남이 가져갈 카드를 자기 기기로 열지 않았는지, 연 뒤에 다른 행동으로 바꾸지 않았는지).
 * 도중에 그만둔 판은 쓰지 않고 남은 더미 요청을 보지 않는다
 */
export function checkHwatuReplay<
  Rules,
  State,
  View extends HwatuViewLike,
  Action,
  Event,
>(
  spec: HwatuFairSpec<Rules, State, View, Action, Event>,
  rules: Rules,
  seed: number,
  log: readonly HwatuLogged<Action>[],
  deals: ReadonlyMap<number, { preset: PresetDeal }>,
  requests?: {
    of(round: number): readonly DeckRequest[];
    deviceOf(seat: number): number;
    /** 확인하는 기기 */
    self: number;
    /** 기록 속 행동과 약속한 행동을 견줄 모양으로(연 자리, 방장이 실은 쓴 시간을 뗀다) */
    bare(action: unknown): unknown;
  },
): HwatuReplayCheck<State> {
  const first = deals.get(1);
  if (!first) return nothingOpened();
  let state = spec.createMatch(rules, seed, first.preset).state;
  const states = [state];
  let used = 0;
  let unchecked: string | undefined;
  const passed = (upTo: number): HwatuReplayCheck<State> => ({
    ok: true,
    state,
    states,
    upTo,
    ...(unchecked ? { unchecked } : {}),
  });
  for (const [index, entry] of log.entries()) {
    const round = spec.roundOf(state);
    if (!deals.has(round)) return passed(index);
    const next = deals.get(round + 1);
    const input = spec.withPreset(state, next?.preset ?? null);
    let result: HwatuStep<State, Event>;
    try {
      result = spec.step(input, entry.seat, realHwatuAction(entry.action));
    } catch {
      // 다음 판 패를 아직 모르면, 그 판을 시작하는 걸음에서 멈춘다.
      if (!next && opensNextRound(spec, rules, seed, state, entry))
        return passed(index);
      // 방장은 엔진이 읽지 못한 행동을 거절하므로 기록에 남지 않는다.
      return { ok: false, index, seat: 0, reason: UNREADABLE_ACTION };
    }
    if (!result.ok) {
      const preset = deals.get(round)?.preset;
      // 총통으로 끝난 판에서 규칙에 맞는 행동은 「계속」과 그만두기뿐이다.
      const missed =
        spec.chongtong && requests && preset
          ? chongtongPlayedOn(preset, requests)
          : null;
      if (missed) return { ok: false, index, ...missed };
      // 방장은 제 엔진이 판을 끝냈을 때만 「계속」을 기록한다. 누른 사람은 그 화면을 믿었을 뿐이다.
      if (
        (entry.action as { type?: unknown }).type === "continue" &&
        !spec.roundOver(state)
      )
        return { ok: false, index, seat: 0, reason: NOT_ROUND_END };
      return {
        ok: false,
        index,
        seat: entry.seat,
        reason: `진짜 카드로 다시 계산하니 규칙에 맞지 않는 행동이었다(${result.error})`,
      };
    }
    const after = result.state;
    if (spec.roundOf(after) === round) {
      const consumed = spec.deckOf(state).length - spec.deckOf(after).length;
      if (requests && consumed > 0) {
        const asked = requests.of(round);
        for (const use of spec.deckUses(result.events, consumed)) {
          const want = use === null ? PUBLIC : requests.deviceOf(use);
          const got = asked[used];
          if (!got || got.to !== want)
            return {
              ok: false,
              index,
              seat: 0,
              reason: "방장이 더미 카드를 엔진과 다르게 열었어요.",
            };
          if (!got.by) unchecked = DECK_STEP_UNKNOWN;
          else if (
            got.by.at !== index ||
            got.by.seat !== entry.seat ||
            JSON.stringify(requests.bare(got.by.action)) !==
              JSON.stringify(requests.bare(entry.action))
          )
            return { ok: false, index, seat: 0, reason: DECK_STEP_CHANGED };
          used += 1;
        }
      }
    } else used = 0;
    // 도중에 그만두면 준비하던 행동이 쓸 카드를 열어 둔 채일 수 있어, 끝까지 친 판만 본다.
    if (requests && spec.roundOver(after) && !isRetired(after)) {
      if (requests.of(spec.roundOf(after)).length > used)
        return {
          ok: false,
          index,
          seat: 0,
          reason: "방장이 엔진이 쓰지 않은 더미 카드를 열었어요.",
        };
    }
    state = spec.withPreset(after, null);
    states.push(state);
  }
  return passed(log.length);
}

type Prepared<Action> =
  | { ok: true; action: Action }
  | { ok: false; error: string; why?: "keys" };

export interface HwatuHostHooks<State, Action> {
  patch(fn: (state: State) => State): void;
  state(): State;
  log(): readonly HwatuLogged<Action>[];
  refresh(): void;
  broadcast(message: FairWire | FairControl): void;
  onIncident(incident: Incident): void;
}

/** 방장 기기 쪽 화투 멘탈 포커 진행 */
export class HwatuHostTable<
  Rules,
  State,
  View extends HwatuViewLike,
  Action,
  Event,
> {
  readonly spec: HwatuFairSpec<Rules, State, View, Action, Event>;
  readonly rules: Rules;
  readonly seed: number;
  readonly device: FairDevice;
  readonly coordinator: HwatuCoordinator<Rules, State, View, Action, Event>;
  readonly deals = new Map<number, HwatuRoundDeal>();
  readonly history: { events: Event[] }[] = [];
  private readonly guests: Set<number>;
  private readonly hooks: HwatuHostHooks<State, Action>;
  private readonly clock: Clock;
  private readonly ended = new Set<number>();
  private readonly checked = new Set<number>();

  constructor(options: {
    spec: HwatuFairSpec<Rules, State, View, Action, Event>;
    rules: Rules;
    seed: number;
    guestSeats: readonly number[];
    group: GroupName;
    hooks: HwatuHostHooks<State, Action>;
    restore?: Record<number, PartySnapshot>;
    /** 시험 전용 난수원(`FairDeviceOptions.testRandom`). 제품은 넘기지 않는다 */
    testRandom?: SeededTestRandom;
    clock?: Clock;
  }) {
    this.spec = options.spec;
    this.rules = options.rules;
    this.seed = options.seed;
    this.guests = new Set(options.guestSeats);
    this.hooks = options.hooks;
    this.clock = options.clock ?? realClock;
    this.device = new FairDevice({
      id: 0,
      group: options.group,
      send: (m) => this.hooks.broadcast(m),
      clock: this.clock,
      ...(options.restore ? { restore: options.restore } : {}),
      ...(options.testRandom ? { testRandom: options.testRandom } : {}),
    });
    this.coordinator = new HwatuCoordinator({
      spec: this.spec,
      rules: this.rules,
      seed: this.seed,
      device: this.device,
      deviceOf: (seat) => this.deviceOf(seat),
      devices: [0, ...[...this.guests].sort((a, b) => a - b)],
      onIncident: (i) => this.hooks.onIncident(i),
      onReady: () => this.hooks.refresh(),
      clock: this.clock,
    });
    this.device.on("cards", () => this.hooks.refresh());
    this.coordinator.watch(() => this.hooks.refresh());
    this.coordinator.onOpened((round) => this.onOpened(round));
  }

  deviceOf(seat: number): number {
    return this.guests.has(seat) ? seat : 0;
  }

  get halted(): boolean {
    return this.coordinator.halted;
  }

  /** 첫 판을 섞고 나눈다. 모두 준비되면 그 판 패(엔진에 넣는 것)를 돌려준다 */
  async firstDeal(): Promise<PresetDeal | null> {
    this.coordinator.beginRound(1);
    const ok = await this.until(() => this.coordinator.readyAll(1), null);
    return ok ? this.coordinator.presetFor(1) : null;
  }

  /** 조건이 맞을 때까지 기다린다. 판을 멈추면 false. `ms`가 있으면 그만큼만 */
  private until(cond: () => boolean, ms: number | null): Promise<boolean> {
    return new Promise((resolve) => {
      let cancelTimer: (() => void) | null = null;
      let stop: (() => void) | null = null;
      const done = (ok: boolean) => {
        stop?.();
        cancelTimer?.();
        resolve(ok);
      };
      const probe = () => {
        if (this.halted) done(false);
        else if (cond()) done(true);
      };
      stop = this.coordinator.watch(probe);
      if (ms !== null) cancelTimer = this.clock.after(ms, () => done(false));
      probe();
    });
  }

  /** 상태 속 자리 표 가운데 모두에게 열린 것을 진짜 카드로 */
  private opened(state: State): State {
    const round = this.spec.roundOf(state);
    return swapTokens(state, this.coordinator.publicCards(round)).value;
  }

  /** 엔진 한 걸음: 열린 카드를 넣고, 다음 판을 시작하는 걸음이면 다음 판 패를 넣는다 */
  step(input: State, seat: number, action: Action): HwatuStep<State, Event> {
    let state = this.opened(input);
    const round = this.spec.roundOf(state);
    const next = this.coordinator.readyAll(round + 1)
      ? this.coordinator.presetFor(round + 1)
      : null;
    state = this.spec.withPreset(state, next);
    let result: HwatuStep<State, Event>;
    try {
      result = this.spec.step(state, seat, action);
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
    if (!result.ok) return result;
    return { ...result, state: this.spec.withPreset(result.state, null) };
  }

  after(state: State, events: readonly Event[]): void {
    this.history.push({ events: [...events] });
    this.handleRound(state);
  }

  private handleRound(state: State): void {
    const round = this.spec.roundOf(state);
    if (this.spec.roundOver(state) && !this.ended.has(round)) {
      this.ended.add(round);
      // 끝내기(retire)로 끝난 게임은 열지 않는다(끊긴 사람 열쇠가 없다).
      if (!isRetired(state))
        this.coordinator.roundEnded(round, this.spec.gameOver(state));
      if (this.awaitingEnd.delete(round)) this.verifyRound(round);
    }
    if (this.spec.gameOver(state)) this.coordinator.gameOver(isRetired(state));
  }

  /**
   * 더미를 열거나 판이 끝나는 걸음의 약속. 카드를 본 뒤 이 걸음을 바꾸지 않으려고, 열쇠가 다 올 때까지 기다렸다 그대로
   * 넣는다. 기록이 거기까지 왔으면 지난 약속이다
   */
  private promise: StepPromise | null = null;

  /** 약속하고 아직 기록에 넣지 않은 걸음. 새로고침한 방장은 이 걸음부터 한다 */
  get promised(): StepPromise | null {
    const { promise } = this;
    return promise?.at === this.hooks.log().length ? promise : null;
  }

  /** 새로고침에 대비해 남길 것 */
  snapshot(): {
    history: { events: Event[] }[];
    device: Record<number, PartySnapshot>;
    requests: ({ deal: number } & DeckRequest)[];
    all: number[];
    promise?: StepPromise;
  } {
    const requests: ({ deal: number } & DeckRequest)[] = [];
    const all: number[] = [];
    for (const ctx of this.coordinator.rounds.values()) {
      for (const r of ctx.requests) requests.push({ deal: ctx.dealId, ...r });
      if (ctx.allRevealed) all.push(ctx.dealId);
    }
    return {
      history: this.history.map((h) => ({ events: h.events })),
      device: this.device.snapshotAll(),
      requests,
      all,
      ...(this.promise ? { promise: this.promise } : {}),
    };
  }

  /** 새로고침한 방장: 판을 다시 시작하고(같은 열쇠) 연 더미 자리를 되살린다 */
  resume(
    saved: ReturnType<
      HwatuHostTable<Rules, State, View, Action, Event>["snapshot"]
    >,
  ): void {
    this.history.push(...saved.history);
    this.promise = saved.promise ?? null;
    this.coordinator.beginRound(1);
    const state = this.hooks.state();
    for (let r = 2; r <= this.spec.roundOf(state); r++)
      this.coordinator.beginRound(r);
    for (let r = 1; r < this.spec.roundOf(state); r++) this.ended.add(r);
    for (const { deal, ...request } of saved.requests)
      this.coordinator.request(deal, request);
    for (const deal of saved.all) this.coordinator.revealAll(deal);
    this.handleRound(state);
    this.resumed = this.device.settled();
  }

  /** 새로고침한 방장: 남긴 카드 열쇠를 모두 되살린 때 */
  private resumed: Promise<void> | null = null;

  /** 방장 기기 자리(방장·컴퓨터) 화면을 내 카드로 바꾼다. 아직 못 연 카드가 있으면 null */
  viewFor(seat: number, view: View): View | null {
    if (this.deviceOf(seat) !== 0) return view;
    const swapped = swapTokens(
      view,
      this.coordinator.knownCards(view.roundNumber),
    );
    if (swapped.missing === 0) return this.spec.refreshView(swapped.value);
    if (!this.spec.viewGameOver(view)) return null;
    // 그만둔 게임의 끝 화면: 못 연 카드만 뺀다(quit-views.ts)
    const hidden = hideUnopenedHands(swapped.value, seat);
    return hidden ? this.spec.refreshView(hidden) : null;
  }

  /**
   * 행동할 자리. 방장 기기 자리 가운데 할 일이 없는 자리(뽕할 패가 없는 컴퓨터)는 뺀다
   * (자리 표로 계산한 엔진은 누가 뽕할 수 있는지 모른다)
   */
  pendingSeats(state: State): number[] {
    return this.spec.pendingSeats(state).filter((seat) => {
      if (this.deviceOf(seat) !== 0) return true;
      const view = this.viewFor(seat, this.spec.viewOf(state, seat));
      return view === null || view.decision !== null;
    });
  }

  /** 이 자리들이 열릴 때까지 기다린다. 약속한 걸음은 물리지 않으므로 끝까지 기다린다 */
  private waitOpen(deal: number, slots: readonly number[]): Promise<boolean> {
    return this.until(
      () => slots.every((s) => this.device.open(deal, s) !== null),
      this.promised ? null : KEY_WAIT_MS,
    );
  }

  async prepare(
    _input: State,
    seat: number,
    action: Action,
  ): Promise<Prepared<Action>> {
    if (this.resumed) await this.resumed;
    if (this.halted) return { ok: false, error: "판을 멈췄어요." };
    const round = this.spec.roundOf(this.hooks.state());
    if (!(await this.until(() => this.coordinator.readyAll(round), null)))
      return { ok: false, error: "판을 멈췄어요." };
    const deal = this.coordinator.dealOf(round) as number;
    const state = this.hooks.state();
    const hand = this.spec.viewOf(state, seat).hand;
    // 나이롱뽕 응답 창에서는 아직 정하지 않은 자리 모두다.
    const due = this.spec.pendingSeats(state).includes(seat);
    const refused = () => outOfTurn(() => this.spec.step(state, seat, action));
    // 화면은 카드 이름으로 낸다. 자리 표를 그대로 넣으면 어떤 카드인지 모르는 채로 판이 나아간다.
    if (this.spec.claimedOf(action).some(isHiddenId))
      return { ok: false, error: "손에 없는 카드예요." };
    let out = action;
    let slots: number[] = [];
    if (this.deviceOf(seat) === 0) {
      const view = this.viewFor(seat, this.spec.viewOf(state, seat));
      if (!view) return { ok: false, error: "카드를 여는 중이에요." };
      const mine = this.device.myCards(deal);
      for (const card of this.spec.revealsOf(action, view)) {
        if (hand.includes(card)) continue;
        const slot = hand
          .map((t) => slotOfToken(t))
          .find((s) => s !== null && mine.get(s) === card);
        if (slot === undefined || slot === null)
          return { ok: false, error: "손에 없는 카드예요." };
        slots.push(slot);
      }
      if (slots.length > 0) {
        if (!due) return refused();
        this.device.reveal(deal, slots, "play");
        out = { ...action, fairSlots: slots } as Action;
      }
    } else {
      const claimed = (action as { fairSlots?: unknown }).fairSlots;
      slots = Array.isArray(claimed)
        ? claimed.filter((s): s is number => Number.isInteger(s))
        : [];
      if (slots.length > 0 && !due) return refused();
      // 판이 끝나 카드가 다 열렸으면 손패가 자리 표가 아니라 진짜 카드다(판이 끝난 뒤 늦게 닿은 「뽕」은 엔진이 거절한다).
      const holds = (s: number) =>
        hand.includes(tokenOf(s)) ||
        hand.includes(this.device.open(deal, s) ?? "");
      if (!slots.every(holds)) {
        this.coordinator.incident({
          seat,
          reason: "자기 손에 없는 자리의 카드를 내려 했어요.",
        });
        return { ok: false, error: "자기 손에 없는 자리의 카드예요." };
      }
    }
    if (slots.length > 0) {
      if (!(await this.waitOpen(deal, slots))) return keysLate();
      const opened = slots.map((s) => this.device.open(deal, s) as string);
      const known = new Set([...opened, ...hand]);
      if (this.spec.claimedOf(action).some((c) => !known.has(c))) {
        const reason = "낸다고 한 카드와 실제로 연 카드가 달라요.";
        this.coordinator.incident({ seat, reason });
        return { ok: false, error: reason };
      }
    }
    // 엔진을 한 걸음 미리 돌려 보고 더미를 몇 장 쓰는지, 판이 끝나는지 본다.
    for (let guard = 0; guard < 8; guard++) {
      if (this.halted) return { ok: false, error: "판을 멈췄어요." };
      const current = this.opened(this.hooks.state());
      const r = this.spec.roundOf(current);
      const ready = this.coordinator.readyAll(r + 1);
      const trial = this.spec.withPreset(
        current,
        ready ? this.coordinator.presetFor(r + 1) : this.dummyPreset(r + 1),
      );
      let dry: HwatuStep<State, Event>;
      try {
        dry = this.spec.step(trial, seat, out);
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
      if (!dry.ok) {
        // 자리 표로는 받아들인 걸음이 진짜 카드로는 규칙에 맞지 않는다. 화면이 주지 않는 행동을 보낸 것이다. 카드를 연
        // 뒤라 다른 행동으로 바꿀 수 없으니 판을 멈춘다. 다른 자리가 약속한 동안 닿은 행동은 연 카드와 상관없어 거절만 한다.
        const device = this.deviceOf(seat);
        if (this.promised?.seat === seat)
          this.coordinator.incident(
            this.coordinator.ctxOf(r)?.allRevealed
              ? promiseBroken(device)
              : { seat: device, reason: DECK_STEP_BROKEN },
          );
        return dry;
      }
      if (this.spec.roundOf(dry.state) !== r) {
        if (ready) break;
        // 다음 판을 시작하는 걸음: 다음 판 패가 준비될 때까지 기다린다.
        this.coordinator.beginRound(r + 1);
        if (!(await this.until(() => this.coordinator.readyAll(r + 1), null)))
          return { ok: false, error: "판을 멈췄어요." };
        continue;
      }
      const ctx = this.coordinator.ctxOf(r);
      if (!ctx) return { ok: false, error: "판을 찾지 못했어요." };
      const deck = this.spec.deckOf(current);
      const consumed = deck.length - this.spec.deckOf(dry.state).length;
      if (consumed > 0) {
        const usedBefore = ctx.layout.deck.length - deck.length;
        const uses = this.spec.deckUses(dry.events, consumed);
        const publicSlots: number[] = [];
        for (const [k, use] of uses.entries()) {
          const index = usedBefore + k;
          const slot = ctx.layout.deck[index] as number;
          if (index >= ctx.deckNext) {
            const to = use === null ? PUBLIC : this.deviceOf(use);
            const by = { at: this.hooks.log().length, seat, action: out };
            this.promise = by;
            this.hooks.broadcast({
              t: "fp",
              k: "deck",
              deal: ctx.dealId,
              slot,
              to,
              by,
            });
            this.coordinator.request(ctx.dealId, { slot, to, by });
          }
          if (use === null && this.device.open(ctx.dealId, slot) === null)
            publicSlots.push(slot);
        }
        if (publicSlots.length > 0) {
          if (!(await this.waitOpen(ctx.dealId, publicSlots)))
            // 약속이 없는 것은 예전 화면이 더미를 연 저장본을 이어받았을 때뿐이다. 그때는 끝까지 기다리지 않는다.
            return this.halted
              ? { ok: false, error: "판을 멈췄어요." }
              : keysLate("뒤집을 카드가 열리지 않았어요.");
          continue;
        }
      }
      if (
        this.spec.revealBeforeEnd &&
        this.spec.roundOver(dry.state) &&
        this.device.openAll(ctx.dealId) === null
      ) {
        const end = { at: this.hooks.log().length, seat, action: out };
        this.promise = end;
        this.hooks.broadcast({ t: "fp", k: "all", deal: ctx.dealId, end });
        this.coordinator.revealAll(ctx.dealId);
        if (
          !(await this.until(
            () => this.device.openAll(ctx.dealId) !== null,
            null,
          ))
        )
          return { ok: false, error: "판을 멈췄어요." };
        continue;
      }
      break;
    }
    return { ok: true, action: out };
  }

  /** 아직 섞지 않은 다음 판 자리(미리 돌려 보기에서 판이 바뀌는지만 본다) */
  private dummyPreset(round: number): PresetDeal {
    return dummyPreset(this.spec.layout(this.rules, this.seed, round));
  }

  receive(message: FairWire | FairControl, from: number, stored = false): void {
    switch (message.k) {
      case "ready":
        if (message.from === from)
          this.coordinator.receiveReady(
            message.deal,
            from,
            Array.isArray(message.shown) ? message.shown : [],
          );
        break;
      case "chain":
      case "keys":
      case "sproof":
      case "cproof":
      case "handover":
        this.device.receive(message, from, false, stored);
        break;
    }
  }

  private onOpened(round: number): void {
    const real = this.coordinator.roundDeal(round);
    if (!real) return;
    this.deals.set(round, real);
    // 판이 끝나는 걸음 전에 연 판(나이롱뽕)은 그 걸음이 기록에 들어간 뒤에 확인한다.
    if (!this.ended.has(round)) {
      this.awaitingEnd.add(round);
      return;
    }
    this.verifyRound(round);
  }

  private readonly awaitingEnd = new Set<number>();

  /** 판 끝 확인: 참가자에게 기록을 보내고, 방장 기기도 진짜 카드로 다시 계산해 본다 */
  private verifyRound(round: number): void {
    this.hooks.broadcast({
      t: "fp",
      k: "log",
      deal: round,
      log: [...this.hooks.log()] as never,
    });
    if (this.checked.has(round)) return;
    this.checked.add(round);
    const checked = checkHwatuReplay(
      this.spec,
      this.rules,
      this.seed,
      this.hooks.log(),
      this.deals,
      {
        // 약속을 지켰는지는 참가자가 본다. 방장 기기는 스스로 한 약속을 견주지 않는다.
        of: (r) => this.coordinator.requestsOf(r).map(({ by: _, ...q }) => q),
        deviceOf: (seat) => this.deviceOf(seat),
        self: 0,
        bare: realHwatuAction,
      },
    );
    if (!checked.ok)
      this.coordinator.incident({ seat: checked.seat, reason: checked.reason });
  }
}

/** 참가자 기기 쪽 화투 멘탈 포커 진행 */
export class HwatuGuestSeat<
  Rules,
  State,
  View extends HwatuViewLike,
  Action,
  Event,
> {
  readonly seat: number;
  readonly spec: HwatuFairSpec<Rules, State, View, Action, Event>;
  readonly device: FairDevice;
  readonly coordinator: HwatuCoordinator<Rules, State, View, Action, Event>;
  readonly deals = new Map<number, HwatuRoundDeal>();
  private readonly guests: Set<number>;
  private readonly queue: { view: View; events: Event[] }[] = [];
  private last: View | null = null;
  private lastReal: View | null = null;
  private readonly logs = new Map<number, HwatuLogged<Action>[]>();
  private readonly verified = new Set<number>();
  readonly hostSteps = new HeardSteps();
  private readonly watch: UndoneWatch;
  private readonly ended = new Set<number>();
  /** 방장이 끝났다고 사건으로 알린 판. 그만둔 끝 화면은 마지막 판을 끝냈는지 보이지 않아 이것으로 안다 */
  private readonly told = new Set<number>();
  /** 방장 화면을 믿고 낸 열쇠 */
  readonly releases: KeyReleases;
  /** 지금 따르는 약속(`KeyRelease.end`) */
  private following: EndPromise | null = null;
  private readonly requests = new EndRequests<View>({
    judge: (view, round) => this.judgeEnd(view, round),
    open: (round, end) => {
      const deal = this.coordinator.dealOf(round);
      if (deal === null) return;
      this.following = end;
      this.coordinator.revealAll(deal);
      this.following = null;
    },
    refuse: (reason) => this.refuseEnd(reason),
    hostPromises: () => this.options.hostPromises(),
    stuckOnOldHost: (stuck) => this.coordinator.keyWait.stuckOnOldHost(stuck),
    promised: (round) => this.releases.promised(round),
    sentByMe: (action) => this.options.sentByMe(action),
    seat: () => this.seat,
  });
  private readonly quit = new QuitViews({
    revealed: (round) =>
      this.coordinator.ctxOf(round)?.allRevealed === true &&
      !this.deals.has(round),
    whenOpened: (round) => this.whenOpened(round),
    flush: () => this.flush(),
  });

  constructor(
    private readonly options: {
      spec: HwatuFairSpec<Rules, State, View, Action, Event>;
      rules: Rules;
      seed: number;
      seat: number;
      guestSeats: readonly number[];
      group: GroupName;
      broadcast: (message: FairWire | FairControl) => void;
      onIncident: (incident: Incident) => void;
      onSnapshot: (view: View, events: Event[], late?: LateView<View>) => void;
      onVerify: (round: number, log: HwatuLogged<Action>[]) => void;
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
    },
  ) {
    this.seat = options.seat;
    this.spec = options.spec;
    this.guests = new Set(options.guestSeats);
    // 화투는 판마다 모두 연 화면만 남긴다
    this.releases = new KeyReleases(
      options.released,
      () => options.onRelease?.(),
      0,
      options.hostLink,
    );
    this.device = new FairDevice({
      id: options.seat,
      group: options.group,
      send: (m) => options.broadcast(m),
      clock: options.clock ?? realClock,
      sealed: options.sealed ?? false,
      hostLink: options.hostLink,
      lostUpTo: options.lostUpTo,
      ...(options.restore ? { restore: options.restore } : {}),
      ...(options.testRandom ? { testRandom: options.testRandom } : {}),
    });
    this.coordinator = new HwatuCoordinator({
      spec: options.spec,
      rules: options.rules,
      seed: options.seed,
      device: this.device,
      deviceOf: (seat) => this.deviceOf(seat),
      devices: [0, ...[...this.guests].sort((a, b) => a - b)],
      onIncident: options.onIncident,
      onReady: (deal, shown) =>
        options.broadcast({
          t: "fp",
          k: "ready",
          deal,
          from: this.seat,
          ...(shown.length > 0 ? { shown } : {}),
        }),
      onRelease: (round) => this.releases.add(round, true, this.following),
      clock: options.clock ?? realClock,
      onKeysMissing: options.onKeysMissing,
    });
    this.watch = new UndoneWatch({
      steps: this.hostSteps,
      device: this.device,
      incident: (incident) => this.coordinator.incident(incident),
      hostLink: options.hostLink,
      released: options.released,
      heard: options.heard,
    });
    this.coordinator.watch(() => {
      this.joinOpened();
      this.flush();
    });
    this.device.on("cards", () => this.flush());
    this.coordinator.onOpened((round) => {
      const real = this.coordinator.roundDeal(round);
      if (real) this.deals.set(round, real);
      this.tryVerify(round);
    });
  }

  deviceOf(seat: number): number {
    return this.guests.has(seat) ? seat : 0;
  }

  get halted(): boolean {
    return this.coordinator.halted;
  }

  get waiting(): boolean {
    return this.queue.length > 0;
  }

  /**
   * 이 판의 카드가 모두 열릴 때까지 기다린다(게임 끝 검증 기록이 마지막 판 열쇠보다 먼저 올 수 있다).
   * `ms`가 지나면 false
   */
  whenOpened(round: number, ms = 30_000): Promise<boolean> {
    if (this.deals.has(round)) return Promise.resolve(true);
    const clock = this.options.clock ?? realClock;
    return new Promise((resolve) => {
      const off = this.coordinator.onOpened(() => {
        if (!this.deals.has(round)) return;
        done(true);
      });
      const cancel = clock.after(ms, () => done(false));
      const done = (ok: boolean) => {
        off();
        cancel();
        resolve(ok);
      };
    });
  }

  /** 아직 다 열리지 않은 이 판의 열쇠를 다 내지 않은 다른 기기 */
  owing(round: number): number[] {
    const deal = this.coordinator.dealOf(round);
    if (deal === null || this.deals.has(round)) return [];
    return this.device.othersOwing(deal);
  }

  /** 이 판에서 섞은 덱이 없는 기기 */
  shuffling(round: number): OpenShuffle | null {
    const deal = this.coordinator.dealOf(round);
    const device = deal === null ? null : this.device.shufflingAt(deal);
    return device === null ? null : { device, atQuit: false };
  }

  /** 게임이 시작했다(시드가 공개됐다): 첫 판을 함께 섞는다 */
  start(): void {
    this.coordinator.beginRound(1);
  }

  /** 새로고침에 대비해 남길 것: 방장에게 들은 것 */
  get keptHeard(): KeptHeard {
    return this.watch.kept;
  }

  /** 다시 들어온 기기: 방장이 보낸 걸음별 사건. 판이 끝났는지는 뒤이어 오는 지금 화면으로 본다(`endRounds`) */
  history(items: readonly { events: Event[] }[]): void {
    this.start();
    for (const item of this.hostSteps.past(items)) this.noteEvents(item.events);
    this.watch.checkSteps();
    this.releases.returned(this.hostSteps);
  }

  private noteEvents(events: readonly Event[]): void {
    for (const e of events) {
      if ((e as { type?: string }).type !== "roundEnded") continue;
      const round =
        (e as { result?: { roundNumber?: number } }).result?.roundNumber ??
        (e as { roundNumber?: number }).roundNumber;
      // 사건에 판 번호가 없으면 지금까지 끝난 판 다음
      this.told.add(typeof round === "number" ? round : this.told.size + 1);
    }
  }

  /**
   * 끝난 판의 열쇠를 모두 내고 다음 판을 섞는다. 사건은 게임 끝에 견주지 않으므로 방장 화면으로만 정한다: 지금 화면보다 앞
   * 판, 그리고 지금 화면이 판 끝인 판
   */
  private endRounds(view: View): void {
    const { roundNumber: round } = view;
    for (let r = 1; r < round; r++) this.endRound(r, false);
    if (!this.spec.viewRoundOver(view)) return;
    // 그만둔 끝 화면이면 마지막 판을 끝낸 뒤 그만둔 때만 연다(끊긴 사람 열쇠가 없다).
    if (!isRetired(view) || this.told.has(round))
      this.endRound(round, this.spec.viewGameOver(view));
  }

  private endRound(round: number, over: boolean): void {
    if (this.ended.has(round)) return;
    this.ended.add(round);
    this.coordinator.roundEnded(round, over);
  }

  /** 방장이 이 판의 열쇠를 모두 달라고 했다: 이 화면에서 따라도 되나 */
  private judgeEnd(
    view: View,
    round: number,
  ): "open" | "again" | "drop" | "wait" {
    if (this.ended.has(round) || round < view.roundNumber || isRetired(view))
      return "drop";
    if (this.releases.gaveAll(round)) return "again";
    return round === view.roundNumber && this.spec.revealBeforeEnd?.(view)
      ? "open"
      : "wait";
  }

  private refuseEnd(reason: string): void {
    this.coordinator.incident({ seat: 0, reason });
  }

  /**
   * 그만둔 끝 화면을 받았고 다른 사람이 모두 이 판의 열쇠를 냈으면 나도 낸다. 판이 끝나는 걸음 앞에서 그만둔 판을 모두가
   * 확인할 수 있다. 다른 사람이 냈다는 것은 본인에게 직접 받아서만 안다
   */
  private joinOpened(): void {
    const { last } = this;
    const deal = last && this.coordinator.dealOf(last.roundNumber);
    if (last && deal !== null && isRetired(last))
      if (this.device.othersOpened(deal)) this.coordinator.revealAll(deal);
  }

  snapshot(view: View, events: Event[], resync = false): void {
    const step = this.hostSteps.shownAt(resync);
    const repeated = resync || this.hostSteps.repeats(events);
    this.watch.checkSteps();
    const back = this.releases.receive(view, step);
    if (back) this.coordinator.incident({ seat: 0, reason: back });
    this.last = view;
    this.screens++;
    // 방장은 내가 보인 총통이 열린 뒤에 판을 시작하므로, 그 판의 화면은 처음부터 끝난 판이다.
    if (
      this.coordinator.ctxOf(view.roundNumber)?.ready.get(this.seat)?.length &&
      !this.spec.viewRoundOver(view)
    )
      this.coordinator.incident({ seat: 0, reason: CHONGTONG_PLAYED_ON });
    if (!repeated) this.noteEvents(events);
    this.endRounds(view);
    this.requests.seen(view, resync);
    this.queue.push({ view, events: resync ? [] : events });
    this.joinOpened();
    if (this.spec.viewGameOver(view)) {
      this.coordinator.gameOver(isRetired(view));
      this.quit.end(view.roundNumber);
    }
    this.wakeDeck?.();
    this.flush();
  }

  /** 방장 원본 화면을 내가 아는 카드로 바꾼다. 아직 못 열었으면 null */
  openView(view: View): View | null {
    const swapped = swapTokens(
      view,
      this.coordinator.knownCards(view.roundNumber),
    );
    return swapped.missing === 0 ? this.spec.refreshView(swapped.value) : null;
  }

  private flush(): void {
    while (this.queue.length > 0) {
      const next = this.queue[0] as { view: View; events: Event[] };
      const round = next.view.roundNumber;
      const swap = () =>
        swapTokens(next.view, this.coordinator.knownCards(round));
      const swapped = swap();
      const hidden = swapped.missing > 0;
      const view = !hidden
        ? swapped.value
        : this.quit.mayHide(round)
          ? hideUnopenedHands(swapped.value, this.seat)
          : null;
      if (!view) return;
      this.queue.shift();
      const real = this.spec.refreshView(view);
      this.lastReal = real;
      const late = () => {
        const again = swap();
        return again.missing === 0 ? this.spec.refreshView(again.value) : null;
      };
      this.options.onSnapshot(real, next.events, hidden ? late : undefined);
    }
  }

  /** 보내기 전에: 보일 카드의 열쇠를 공개하고 그 자리를 행동에 싣는다 */
  outgoing(action: Action): Action | null {
    if (this.waiting || !this.last || !this.lastReal) return null;
    const round = this.last.roundNumber;
    const deal = this.coordinator.dealOf(round);
    if (deal === null) return null;
    const mine = this.device.myCards(deal);
    const tokens = this.last.hand;
    const slots: number[] = [];
    for (const card of this.spec.revealsOf(action, this.lastReal)) {
      if (tokens.includes(card)) continue;
      const slot = tokens
        .map((t) => slotOfToken(t))
        .find((s) => s !== null && mine.get(s) === card);
      if (slot === undefined || slot === null) return null;
      slots.push(slot);
    }
    if (slots.length === 0) return action;
    this.device.reveal(deal, slots, "play");
    return { ...action, fairSlots: slots } as Action;
  }

  /** 게임 끝 검증을 시작한다: 오지 않은 카드를 기다리던 더미 요청을 더 미루지 않는다 */
  closeDeck(): void {
    this.deckClosed = true;
    this.wakeDeck?.();
  }

  /** 지금까지 온 더미 요청을 모두 처리했다 */
  settled(): Promise<void> {
    return this.deckQueue;
  }

  /** `outgoing`이 지금 열쇠를 공개할 섞기의 번호. 아직 없으면 null */
  keyDeal(): number | null {
    return this.last && this.coordinator.dealOf(this.last.roundNumber);
  }

  /** 새로고침 전에 보낸 행동을 다시 보낸다: 그 카드의 열쇠를 다시 공개한다 */
  revealAgain(action: Action): void {
    const slots = (action as { fairSlots?: number[] }).fairSlots ?? [];
    const deal = this.keyDeal();
    if (slots.length > 0 && deal !== null)
      this.device.reveal(deal, slots, "play");
  }

  /** 방장에게 보내 거절되지 않은 내 행동이 내는 카드 */
  private sent: readonly string[] = [];

  /** 이 행동으로 내는 카드 */
  playedBy(action: Action): string[] {
    return this.lastReal ? this.spec.revealsOf(action, this.lastReal) : [];
  }

  /** 방장에게 보낸 내 행동. 거절되면 null */
  sending(action: Action | null): void {
    this.sent = action ? this.playedBy(action) : [];
  }

  /**
   * 새로고침 전에 마지막으로 보낸 행동이 낸 카드. 손패를 다시 열기 전에 방장이 그 카드로 더미를 열 수 있어, 방장의 말을 듣기
   * 전에 부른다. 이미 기록에 든 행동이면 그 카드는 화면에 나와 있어 더미를 여는 까닭이 되지 못한다
   */
  restoreSent(cards: readonly string[]): void {
    this.sent = cards;
  }

  /**
   * `relayed`면 다시 연결하며 방장이 다시 보낸 지난 메시지. `mayMissScreen`이면 방장이 이것을 보낼 때의 화면이 내가 마지막에
   * 받은 화면과 다를 수 있다. 이것은 방장의 말이 아니라 내가 끊긴 것을 알았는지로 정한다
   */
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
      case "deck": {
        if (from !== 0) break;
        const { deal, slot, to } = message;
        const by = readStepPromise(message.by);
        if (by) {
          const action =
            this.spec.untimed?.action(by.action as Action) ?? by.action;
          const untimed = [to, { ...by, action }];
          const key = deckKey(deal, slot);
          const relinked = this.watch.relinkedSince(key);
          if (this.watch.differs(key, [to, by], untimed)) break;
          if (relinked) this.coordinator.retold(deal, slot, by);
        }
        this.releases.deckHeard(
          roundOfDeal(deal),
          message,
          relayed,
          mayMissScreen,
        );
        this.guardDeck(message, relayed);
        break;
      }
      case "all":
        if (from !== 0) break;
        // 판이 끝나야 열쇠를 여는 게임(고스톱·민화투)의 방장은 이런 요청을 보내지 않는다.
        if (this.spec.revealBeforeEnd) {
          const round = roundOfDeal(message.deal);
          const end = readStepPromise(message.end);
          if (end && this.watch.differs(endKey(round), end)) break;
          if (message.end) this.coordinator.asked.add(message.deal);
          this.requests.ask(round, message.end, relayed, this.last);
          this.coordinator.keyWait.check();
        } else this.refuseEnd(ASKED_TOO_EARLY);
        break;
      case "log":
        if (from === 0) {
          this.logs.set(message.deal, message.log as never);
          // 더미 요청은 앞서 온 열쇠를 처리한 뒤에 받는다(`guardDeck`). 다시 들어온 기기가 다시 받은 요청보다
          // 기록이 먼저 닿으면 요청이 빠진 채 검증하게 되니, 앞선 더미 요청을 다 받은 뒤에 검증한다.
          const deal = message.deal;
          this.deckQueue = this.deckQueue.then(() => this.tryVerify(deal));
        }
        break;
    }
  }

  /** 더미 요청은 받은 차례대로, 앞서 온 열쇠를 다 처리한 뒤에 본다 */
  private deckQueue: Promise<void> = Promise.resolve();

  private guardDeck(
    { deal, slot, to, by }: { deal: number } & DeckRequest,
    relayed: boolean,
  ): void {
    const { screens } = this;
    let { last: view, sent } = this;
    this.deckQueue = this.deckQueue
      .then(() => this.device.settled())
      .then(async () => {
        if (to !== -1 || !view) return;
        if (relayed && !this.mayOpenDeck(view, sent, deal, slot)) {
          // 끊긴 사이 화면을 놓쳐 그렇게 보였을 수 있다. 바로 뒤에 오는 지금 화면으로 다시 본다.
          await this.nextScreen(screens);
          await this.device.settled();
          const { last } = this;
          view = last && !this.isFlipped(last, deal, slot) ? last : null;
          sent = this.sent;
        }
        if (view) await this.othersCard(view, deal, slot);
      })
      .then(() => {
        // 기다리는 사이 게임이 끝났으면 언제 연 것인지 따지지 않는다. 판 끝에 기록과 맞춰 본다.
        if (
          to === -1 &&
          view &&
          !this.isDeckOver() &&
          !this.mayOpenDeck(view, sent, deal, slot)
        ) {
          this.coordinator.incident({
            seat: 0,
            reason:
              "방장이 차례인 사람이 카드를 내기 전에 더미를 열라고 했어요(미리 보기).",
          });
          return;
        }
        const promise = readStepPromise(by);
        this.coordinator.request(deal, {
          slot,
          to,
          ...(promise ? { by: promise } : {}),
        });
      });
  }

  /** 지금까지 받은 화면 수 */
  private screens = 0;

  /**
   * 화면을 `seen`장 받은 뒤 다음 화면이 올 때까지 기다린다. 방장은 지난 메시지를 다시 보낸 바로 뒤에 지금 화면을 보낸다.
   * 기다리는 동안 내 열쇠를 내주지 않으니 방장이 화면을 보내지 않아도 카드는 열리지 않는다
   */
  private nextScreen(seen: number): Promise<void> {
    return new Promise((resolve) => {
      const probe = () => {
        if (this.screens === seen && !this.isDeckOver()) return;
        this.wakeDeck = null;
        resolve();
      };
      this.wakeDeck = probe;
      probe();
    });
  }

  /** 이 화면에서 벌써 뒤집혀 더미를 떠난 자리인가 */
  private isFlipped(view: View, deal: number, slot: number): boolean {
    const ctx = this.coordinator.ctxOf(view.roundNumber);
    const { deckCount } = view as { deckCount?: unknown };
    if (!ctx || ctx.dealId !== deal || typeof deckCount !== "number")
      return false;
    const { deck } = ctx.layout;
    return deck.slice(0, deck.length - deckCount).includes(slot);
  }

  /** 기다리는 더미 요청을 다시 보게 한다 */
  private wakeDeck: (() => void) | null = null;
  /** 게임 끝 검증이 더미 요청을 모두 처리하기를 기다린다(방장이 도중에 나가면 끝 화면이 오지 않는다) */
  private deckClosed = false;

  /** 더미를 언제 열었는지 더 볼 까닭이 없다: 게임이 끝났거나 판을 멈췄다 */
  private isDeckOver(): boolean {
    return (
      this.deckClosed ||
      this.halted ||
      (this.last !== null && this.spec.viewGameOver(this.last))
    );
  }

  /**
   * 다른 참가자의 차례면 그 사람이 낸 카드가 열릴 때까지 기다린다. 그 카드를 여는 값은 그 사람에게서 곧장 와서 방장의
   * 더미 요청보다 늦을 수 있고, 바로 보면 정직한 방장을 짚는다. 기다리는 동안 내 열쇠를 내주지 않으니 방장이 먼저 열어
   * 보려던 것이어도 열리지 않고, 카드를 내지 않은 그 사람의 기기가 곧바로 짚는다. 시간 제한은 두지 않는다
   */
  private othersCard(view: View, deal: number, slot: number): Promise<void> {
    const { turn } = view as { turn?: unknown };
    if (
      typeof turn !== "number" ||
      turn === this.seat ||
      this.deviceOf(turn) === 0
    )
      return Promise.resolve();
    return new Promise((resolve) => {
      const probe = () => {
        if (!this.isDeckOver() && !this.mayOpenDeck(view, [], deal, slot))
          return;
        stop();
        this.wakeDeck = null;
        resolve();
      };
      const stop = this.coordinator.watch(probe);
      this.wakeDeck = probe;
      probe();
    });
  }

  /**
   * 차례인 사람이 이번 차례에 카드를 냈거나 뒤집기만 하는 때인가(`HwatuFairSpec.deckGuard`). `view`와 `sent`는 요청을 받은
   * 순간의 화면과 내가 보낸 카드
   */
  private mayOpenDeck(
    view: View,
    sent: readonly string[],
    deal: number,
    slot: number,
  ): boolean {
    const guard = this.spec.deckGuard;
    if (!guard) return true;
    const ctx = this.coordinator.ctxOf(view.roundNumber);
    if (!ctx || ctx.dealId !== deal) return true;
    // 이미 받은 요청(다시 연결해 다시 받은 것)은 그대로 둔다.
    if (ctx.requests.some((r) => r.slot === slot)) return true;
    // 순서가 틀린 요청은 순서 확인(`request`)이 짚는다.
    if (slot !== ctx.layout.deck[ctx.deckNext]) return true;
    const turn = (view as { turn?: unknown }).turn;
    if (typeof turn !== "number") return true;
    // 내 손패는 화면에 나온 카드로 치지 않는다: 열쇠가 늦어 거절된 카드는 모두에게 열린 채 내 손에 남아, 방장이 보내는 내
    // 손패에 자리 표가 아니라 카드로 실린다. 나중에 그 카드를 내면 막 낸 카드다. 내 차례에는 내가 낸 카드를 내가 아니,
    // 방장에게 보내 거절되지 않은 것만 막 낸 카드로 친다. 남의 차례에는 거절된 채 남은 카드와 막 낸 카드를 가를 수 없다.
    // 고를 수 있는 행동(`decision`)에도 그 손패가 실려 함께 뺀다.
    const text = JSON.stringify({ ...view, hand: [], decision: null });
    const fresh: string[] = [];
    for (const s of ctx.layout.hands[turn] ?? []) {
      const card = this.device.open(deal, s);
      if (card === null || text.includes(`"${card}"`)) continue;
      if (turn !== this.seat || sent.includes(card)) fresh.push(card);
    }
    return guard(view, fresh);
  }

  private tryVerify(round: number): void {
    const log = this.logs.get(round);
    if (!log || !this.deals.has(round) || this.verified.has(round)) return;
    this.verified.add(round);
    this.options.onVerify(round, log);
  }
}
