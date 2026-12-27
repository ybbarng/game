import {
  type Action,
  type Card,
  countPoints,
  decisionFromView,
  deckFor,
  type GameEvent,
  type MatchState,
  type PlayerView,
  type RuleSet,
  type StepResult,
} from "@game/mighty-engine";

import { checkReplay, type FairLogged, type RoundDeal } from "./audit";
import {
  blindStep,
  cardText,
  isToken,
  revealInHand,
  slotOfToken,
  tokenDeal,
  tokenOf,
} from "./blind";
import {
  type Clock,
  KEY_WAIT_MS,
  keysLate,
  outOfTurn,
  realClock,
} from "./clock";
import {
  FairCoordinator,
  type Incident,
  type PublicView,
  roundDealOf,
  seatCards,
} from "./coordinator";
import { FairDevice, type FairWire, type GroupName } from "./device";
import type { StepPromise } from "./key-release";
import { KeyWait } from "./key-wait";
import type { FairControl, FairQuery } from "./messages";
import type { PartySnapshot } from "./protocol";
import type { SeededTestRandom } from "./test-random";

/*
 * 방장 기기 쪽 멘탈 포커 진행. 대국 진행(LocalMatch)에 끼워 쓴다.
 * - step: 자리 표를 든 엔진 상태로 한 걸음(blind.ts)
 * - prepare: 엔진에 넣기 전에 필요한 증명을 모은다(낸 카드 열쇠, 죽이기·프렌드 증명, 딜미스 공개)
 * - viewFor: 방장 기기 자리(방장·컴퓨터)의 화면을 내 기기가 연 카드로 바꾼다
 * - after: 판 흐름에 맞춰 섞기·나눠 주기를 이어 가고, 마지막 턴에 판 전체를 진짜 카드로 다시 계산한다
 */

/** 엔진에 넣기 전에 카드를 여는 행동과 그 행동을 하는 단계 */
const OPENS_IN: Partial<Record<Action["type"], MatchState["round"]["phase"]>> =
  { play: "play", dealMiss: "election", kill: "kill" };

export interface HostTableHooks {
  /** 엔진 상태를 고친다(자리 표 → 진짜 카드, 프렌드 확인, 다시 계산한 상태로 바꾸기) */
  patch(fn: (state: MatchState) => MatchState): void;
  state(): MatchState;
  /** 지금까지 행동 기록 */
  log(): readonly FairLogged[];
  /** 화면을 다시 보내고 컴퓨터를 깨운다(카드를 연 뒤) */
  refresh(): void;
  /** 모두에게 보낸다 */
  broadcast(message: FairWire | FairControl): void;
  onIncident(incident: Incident): void;
}

export interface HostTableOptions {
  rules: RuleSet;
  seed: number;
  /** 사람 참가자 자리(각자 기기). 나머지 자리는 방장 기기 */
  guestSeats: readonly number[];
  group: GroupName;
  hooks: HostTableHooks;
  /** 제한 시간을 재는 시계. 시험은 ManualClock을 넣는다 */
  clock?: Clock;
  /** 새로고침 전에 남겨 둔 방장 기기 열쇠(`snapshot`) */
  restore?: Record<number, PartySnapshot>;
  /** 시험 전용 난수원(`FairDeviceOptions.testRandom`). 제품은 넘기지 않는다 */
  testRandom?: SeededTestRandom;
}

/** 방장 새로고침에 대비해 남기는 것: 걸음별 사건과 방장 기기 열쇠 */
export interface HostTableSaved<Pub = PublicView> {
  history: { events: GameEvent[]; pub: Pub }[];
  device: Record<number, PartySnapshot>;
  /** 물음에 답을 받아 하겠다고 한 걸음(마이티). 예전 화면이 남긴 것에는 없다 */
  promise?: StepPromise;
}

/** 답을 들으면 할 걸음 */
type AskedStep = { seat: number; action: Action };

type Prepared =
  | { ok: true; action: Action }
  | { ok: false; error: string; why?: "keys" };

export class FairHostTable {
  readonly rules: RuleSet;
  readonly seed: number;
  readonly device: FairDevice;
  readonly coordinator: FairCoordinator;
  private readonly guests: Set<number>;
  private readonly hooks: HostTableHooks;
  /** 걸음마다 나온 사건(진짜 카드로 다시 계산할 때 맞춰 본다) */
  private readonly observed: GameEvent[][] = [];
  /** 마지막 턴 검증이 끝나기 전에는 다음 걸음을 미룬다 */
  private gate: Promise<void> = Promise.resolve();
  private openGate: (() => void) | null = null;
  private readonly answers = new Map<
    string,
    Map<number, { have: boolean; slot?: number }>
  >();
  private answerWaiters = new Set<() => void>();
  /** 참가자에게 물으며 하겠다고 한 걸음. 기록이 거기까지 왔으면 지난 약속이다 */
  private promise: StepPromise | null = null;
  /** 물음의 답이나 「있다」고 한 카드의 열쇠를 아직 보내지 않은 기기 */
  private owing: () => number[] = () => [];
  private readonly keyWait: KeyWait;
  private readonly clock: Clock;
  /** 판 번호 → 실제 패 */
  readonly deals = new Map<number, RoundDeal>();

  constructor(options: HostTableOptions) {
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
    this.coordinator = new FairCoordinator({
      rules: this.rules,
      device: this.device,
      deviceOf: (seat) => this.deviceOf(seat),
      devices: [0, ...[...this.guests].sort((a, b) => a - b)],
      onIncident: (i) => this.hooks.onIncident(i),
    });
    this.keyWait = new KeyWait({
      clock: this.clock,
      missing: () => this.owing(),
    });
    this.coordinator.keyWait = this.keyWait;
    this.device.on("cards", () => this.hooks.refresh());
    this.device.on("keys", () => this.wakeAnswers());
    this.coordinator.onOpened((deal) => this.onOpened(deal));
  }

  deviceOf(seat: number): number {
    return this.guests.has(seat) ? seat : 0;
  }

  /** 첫 판 패(자리 표) */
  presetDeal() {
    return tokenDeal(this.rules).deal;
  }

  /** 걸음마다의 사건과 공개 정보(첫 항목은 대국을 만들 때). 새로고침한 참가자에게 다시 보낸다 */
  readonly history: { events: GameEvent[]; pub: PublicView }[] = [];

  /** 대국을 만든 직후: 첫 판 사건으로 섞기를 시작한다 */
  begin(events: readonly GameEvent[]): void {
    const pub = this.publicOf(this.hooks.state());
    this.history.push({ events: [...events], pub });
    this.coordinator.handle(events, pub);
  }

  get halted(): boolean {
    return this.coordinator.halted;
  }

  /** 묻고 아직 기록에 넣지 않은 걸음. 새로고침한 방장은 이 걸음부터 한다 */
  get promised(): StepPromise | null {
    const { promise } = this;
    return promise?.at === this.hooks.log().length ? promise : null;
  }

  /** 새로고침에 대비해 남길 것 */
  snapshot(): HostTableSaved {
    return {
      history: [...this.history],
      device: this.device.snapshotAll(),
      ...(this.promise ? { promise: this.promise } : {}),
    };
  }

  /**
   * 새로고침한 방장: 남긴 걸음별 사건을 처음부터 다시 처리해 자리 주인·카드·검증 상태를 되살린다.
   * 다른 기기 메시지(`receive`)를 먼저 넣고 부른다. 열쇠는 되살린 것을 쓰므로 섞기를 다시 하지 않는다
   */
  resume(saved: HostTableSaved): void {
    this.promise = saved.promise ?? null;
    for (const [i, item] of saved.history.entries()) {
      this.history.push(item);
      if (i > 0) this.observed.push([...item.events]);
      this.coordinator.handle(item.events, item.pub);
    }
    this.resumed = this.device.settled().then(() => this.resumeGate());
  }

  /** 새로고침한 방장: 남긴 열쇠와 다시 나눈 자리의 주인까지 되살린 때 */
  private resumed: Promise<void> = Promise.resolve();

  /** 마지막 턴 검증을 기다리던 중에 새로고침했으면 다시 기다린다 */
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
      log: [...this.hooks.log()],
    });
    if (this.coordinator.openedDeals.has(deal)) this.onOpened(deal);
  }

  private publicOf(state: MatchState): PublicView {
    return {
      players: [...state.round.players],
      turn: state.round.turn,
      declarer: state.round.declarer,
      goal: state.round.goal,
    };
  }

  /** 방장 기기 자리의 화면. 내가 연 카드로 바꾼다. 아직 못 열었으면 null */
  viewFor(seat: number, view: PlayerView): PlayerView | null {
    if (this.deviceOf(seat) !== 0) return view;
    const cards = seatCards(this.coordinator, this.device, view.roundNumber);
    const real = revealSeatView(view, cards);
    // 그만둔 게임의 끝 화면: 못 연 카드(참가자 주공이 버린 카드 등)만 뺀다(quit-views.ts)
    return (
      real ?? (view.phase === "gameOver" ? hideUnopenedSeat(view, cards) : null)
    );
  }

  /** 엔진 한 걸음(자리 표 상태) */
  step(input: MatchState, seat: number, action: Action): StepResult {
    const state: MatchState = JSON.parse(JSON.stringify(input));
    state.presetDeal ??= tokenDeal(this.rules).deal;
    if (state.round.phase === "kill" && action.type === "kill") {
      const target = state.round.players.find(
        (s) => s !== seat && state.round.hands[s]?.includes(action.card),
      );
      if (target !== undefined && state.round.kill.remaining === 1) {
        const count =
          state.round.deck.length + (state.round.hands[target]?.length ?? 0);
        const base = deckFor(this.rules).length;
        state.presetRedeal = Array.from({ length: count }, (_, i) =>
          tokenOf(base + i),
        );
      }
    }
    const slot = (action as Action & { deckSlot?: number }).deckSlot;
    const result = blindStep(state, seat, action, slot);
    if (result.ok) delete result.state.presetRedeal;
    return result;
  }

  /** 엔진 걸음 뒤 */
  after(state: MatchState, events: readonly GameEvent[]): void {
    this.observed.push([...events]);
    const pub = this.publicOf(state);
    this.history.push({ events: [...events], pub });
    this.coordinator.handle(events, pub);
    // 묻는 동안 게임을 그만뒀으면 더 기다리지 않는다.
    if (state.round.phase === "gameOver") this.wakeAnswers();
    // 마지막 턴 열쇠 공개를 시작했으면 검증이 끝날 때까지 다음 걸음을 미룬다.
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
        log: [...this.hooks.log()],
      });
    }
  }

  private onOpened(deal: number): void {
    const real = roundDealOf(this.coordinator, deal);
    if (real) this.deals.set(deal, real);
    if (!this.openGate || !this.deals.has(this.coordinator.deal)) return;
    // 판 전체를 진짜 카드로 다시 계산해 자리 표로 진행한 것과 맞춰 본다.
    const checked = checkReplay(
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
    // 앞 판(모두 포기 등) 패가 아직 다 열리지 않았으면 열릴 때 다시 한다.
    const truth = checked.state;
    if (checked.upTo < this.hooks.log().length || truth === null) return;
    this.hooks.patch(() => truth);
    const open = this.openGate;
    this.openGate = null;
    open();
    this.hooks.refresh();
  }

  /** 엔진에 넣기 전에 필요한 증명을 모은다 */
  async prepare(
    _input: MatchState,
    seat: number,
    action: Action,
  ): Promise<Prepared> {
    await this.resumed;
    await this.gate;
    if (this.halted) return { ok: false, error: "판을 멈췄어요." };
    const state = this.hooks.state();
    // 카드를 여는 행동은 그 사람 차례일 때만 준비한다.
    const phase = OPENS_IN[action.type];
    if (
      phase !== undefined &&
      (state.round.phase !== phase || state.round.turn !== seat)
    )
      return outOfTurn(() => this.step(state, seat, action));
    switch (action.type) {
      case "play":
        return this.preparePlay(state, seat, action);
      case "dealMiss":
        return this.prepareDealMiss(seat, action);
      case "kill":
        return this.prepareKill(state, seat, action);
      case "exchange": {
        // 방장 기기 자리는 진짜 카드로 고르므로, 엔진에 넣을 때 자리 표로 바꾼다.
        if (this.deviceOf(seat) !== 0) return { ok: true, action };
        const hand = state.round.hands[seat] ?? [];
        const discard: Card[] = [];
        for (const card of action.discard) {
          if (hand.includes(card)) {
            discard.push(card);
            continue;
          }
          const slot = this.mySlotOf(card, seat);
          if (slot === null) return { ok: false, error: "손에 없는 카드예요." };
          discard.push(tokenOf(slot));
        }
        return { ok: true, action: { ...action, discard } };
      }
      default:
        return { ok: true, action };
    }
  }

  /** 방장 기기가 연 카드 중 지금 `seat`가 든 자리. 다시 섞어 떠난 자리와 이미 낸 자리는 뺀다 */
  private mySlotOf(card: Card, seat: number): number | null {
    for (const [slot, c] of this.device.myCards(this.coordinator.deal))
      if (
        c === card &&
        this.coordinator.seatOwners.get(slot) === seat &&
        !this.coordinator.playedSlots.has(slot)
      )
        return slot;
    return null;
  }

  private async preparePlay(
    state: MatchState,
    seat: number,
    action: Extract<Action, { type: "play" }>,
  ): Promise<Prepared> {
    const deal = this.coordinator.deal;
    let slot: number | null;
    if (this.deviceOf(seat) === 0) {
      slot = this.mySlotOf(action.card, seat);
      if (slot === null) return { ok: false, error: "손에 없는 카드예요." };
      // 다시 계산한 뒤(마지막 턴)에는 손패가 진짜 카드라 자리 표가 없다.
      this.device.reveal(deal, [slot], "play");
    } else {
      slot = (action as { deckSlot?: number }).deckSlot ?? null;
      if (slot === null || this.coordinator.seatOwners.get(slot) !== seat)
        return this.cheat(seat, "자기 자리가 아닌 카드를 내려 했어요.");
      const opened = await this.waitFor(() =>
        this.lacking(deal, slot as number).length === 0
          ? this.device.open(deal, slot as number)
          : undefined,
      );
      if (opened === undefined) return keysLate();
      if (opened !== action.card)
        return this.cheat(
          seat,
          `낸다고 한 카드(${cardText(action.card)})와 실제로 연 카드(${opened ? cardText(opened) : "카드 아님"})가 달라요.`,
        );
    }
    const withSlot = { ...action, deckSlot: slot } as Action;
    await this.checkFriendOnScore(state, seat, withSlot, slot);
    return { ok: true, action: withSlot };
  }

  /** 이 자리의 열쇠를 아직 받지 못한 기기. 다 받아야 연 것이 카드가 아닌지 안다 */
  private lacking(deal: number, slot: number): number[] {
    const ledger = this.device.ledger(deal);
    return this.device
      .devicesOf(deal)
      .filter((device) => !ledger?.has(slot, device));
  }

  private cheat(seat: number, reason: string): Prepared {
    this.coordinator.incident({ seat, reason });
    return { ok: false, error: reason };
  }

  /** 이 카드로 턴이 끝나 점수를 딴 사람이 숨은 프렌드인지 확인한다(`revealFriendOnScore`) */
  private async checkFriendOnScore(
    state: MatchState,
    seat: number,
    action: Action,
    slot: number,
  ): Promise<void> {
    const { round } = state;
    const declaration = round.friendDeclaration;
    if (
      !this.rules.revealFriendOnScore ||
      declaration?.kind !== "card" ||
      round.friendRevealed ||
      round.friend !== null
    )
      return;
    const trial = this.step(state, seat, action);
    if (!trial.ok) return;
    const won = trial.events.find((e) => e.type === "trickWon");
    if (won?.type !== "trickWon" || won.points === 0) return;
    if (won.seat === round.declarer) return;
    if (trial.events.some((e) => e.type === "friendRevealed")) return;
    const winner = won.seat;
    const friendSlot = await this.holderSlot(
      winner,
      declaration.card,
      {
        kind: "friend",
        deal: this.coordinator.deal,
        seat: winner,
        slot,
      },
      { seat, action },
    );
    if (friendSlot === null) return;
    this.hooks.patch((s) => {
      const next: MatchState = JSON.parse(JSON.stringify(s));
      next.round.friend = winner;
      return next;
    });
  }

  private async prepareDealMiss(
    seat: number,
    action: Action,
  ): Promise<Prepared> {
    const deal = this.coordinator.deal;
    const slots = [...this.coordinator.seatOwners]
      .filter(([, owner]) => owner === seat)
      .map(([slot]) => slot);
    if (this.deviceOf(seat) === 0) this.device.reveal(deal, slots, "dealMiss");
    const cards = await this.waitFor(() => {
      const map = new Map<number, Card>();
      for (const slot of slots) {
        const card = this.device.open(deal, slot);
        if (card === null) return undefined;
        map.set(slot, card);
      }
      return map;
    });
    if (!cards) return keysLate("패를 공개하지 않았어요.");
    this.hooks.patch((s) => revealInHand(s, seat, cards));
    return { ok: true, action };
  }

  private async prepareKill(
    state: MatchState,
    seat: number,
    action: Extract<Action, { type: "kill" }>,
  ): Promise<Prepared> {
    const trial = this.step(state, seat, action);
    if (!trial.ok) return trial;
    const deal = this.coordinator.deal;
    const candidates = state.round.players.filter((s) => s !== seat);
    // 방장 기기 자리부터 본다.
    for (const s of candidates) {
      if (this.deviceOf(s) !== 0) continue;
      const slot = this.mySlotOf(action.card, s);
      if (slot !== null) {
        this.device.reveal(deal, [slot], "proof");
        this.hooks.patch((st) =>
          revealInHand(st, s, new Map([[slot, action.card]])),
        );
        return { ok: true, action };
      }
    }
    const query: FairQuery = { kind: "kill", deal, card: action.card };
    const guestSeats = candidates.filter((s) => this.deviceOf(s) !== 0);
    const found = await this.ask(query, guestSeats, action.card, {
      seat,
      action,
    });
    if (found) {
      const { seat: holder, slot } = found;
      this.hooks.patch((st) =>
        revealInHand(st, holder, new Map([[slot, action.card]])),
      );
    }
    return { ok: true, action };
  }

  /** 그 자리가 카드를 가졌으면 그 자리 번호(증명 확인). 방장 기기 자리는 바로 안다 */
  private async holderSlot(
    seat: number,
    card: Card,
    query: FairQuery,
    step: AskedStep,
  ): Promise<number | null> {
    if (this.deviceOf(seat) === 0) {
      const slot = this.mySlotOf(card, seat);
      if (slot === null) return null;
      this.device.reveal(this.coordinator.deal, [slot], "proof");
      return slot;
    }
    const found = await this.ask(query, [seat], card, step);
    return found?.slot ?? null;
  }

  /**
   * 참가자들에게 묻고, "있다"는 답은 공개한 열쇠로 연 카드로 확인한다. 답을 들으면 `step`을 그대로 해야 하므로 약속으로
   * 남긴 뒤에 묻는다. 물음은 한 걸음에 하나라 기록 자리로 부른다: 새로고침한 방장이 다시 물어도 앞선 걸음의 답과 섞이지 않는다.
   * 답은 올 때까지 기다린다
   */
  private async ask(
    query: FairQuery,
    seats: readonly number[],
    card: Card,
    step: AskedStep,
  ): Promise<{ seat: number; slot: number } | null> {
    const by: StepPromise = { at: this.hooks.log().length, ...step };
    const id = `at${by.at}`;
    const got = new Map<number, { have: boolean; slot?: number }>();
    this.promise = by;
    this.answers.set(id, got);
    const deal = this.coordinator.deal;
    /** 이 자리의 답을 알려면 아직 기다려야 하는 기기 */
    const owing = (s: number): number[] => {
      const answer = got.get(s);
      if (!answer) return [s];
      return answer.have && answer.slot !== undefined
        ? this.lacking(deal, answer.slot)
        : [];
    };
    this.owing = () => [...new Set(seats.flatMap(owing))];
    this.hooks.broadcast({ t: "fp", k: "query", id, query, by });
    const result = await this.waitFor(() => {
      for (const s of seats) {
        const answer = got.get(s);
        if (!answer?.have) continue;
        const slot = answer.slot;
        if (slot === undefined || this.coordinator.seatOwners.get(slot) !== s)
          return { problem: s };
        if (owing(s).length > 0) continue;
        if (this.device.open(deal, slot) !== card) return { problem: s };
        return { seat: s, slot };
      }
      return this.owing().length > 0 ? undefined : null;
    }, null);
    this.answers.delete(id);
    this.owing = () => [];
    this.keyWait.check();
    if (result && "problem" in result) {
      this.coordinator.incident({
        seat: result.problem,
        reason: "가졌다고 한 카드가 실제로 연 카드와 달라요.",
      });
      return null;
    }
    return result ?? null;
  }

  /** 참가자의 답 */
  answer(from: number, id: string, have: boolean, slot?: number): void {
    const got = this.answers.get(id);
    if (!got || got.has(from)) return;
    got.set(from, slot === undefined ? { have } : { have, slot });
    this.wakeAnswers();
  }

  /** 다른 기기 메시지. `stored`면 새로고침한 방장이 저장해 둔 것이다 */
  receive(message: FairWire, from: number, stored = false): void {
    this.device.receive(message, from, false, stored);
  }

  private wakeAnswers(): void {
    for (const w of [...this.answerWaiters]) w();
    this.keyWait.check();
  }

  /**
   * 조건이 값을 돌려줄 때까지 기다린다. 시간이 지나거나 게임이 끝나면 undefined. `ms`가 null이면 끝없이 기다린다
   */
  private waitFor<T>(
    probe: () => T | undefined,
    ms: number | null = KEY_WAIT_MS,
  ): Promise<T | undefined> {
    return new Promise((resolve) => {
      const tryNow = () => {
        if (this.halted || this.hooks.state().round.phase === "gameOver") {
          done(undefined);
          return;
        }
        const value = probe();
        if (value !== undefined) done(value);
      };
      const cancel =
        ms === null ? null : this.clock.after(ms, () => done(undefined));
      const done = (value: T | undefined) => {
        cancel?.();
        this.answerWaiters.delete(tryNow);
        resolve(value);
      };
      this.answerWaiters.add(tryNow);
      tryNow();
      this.keyWait.check();
    });
  }
}

/**
 * 화면의 자리 표를 내 카드로 바꾸고, 내 패에 따라 달라지는 것(숨은 프렌드인지, 낼 수 있는 카드)을 다시 계산한다.
 * 다 바꾸면 진짜 카드로 진행한 엔진의 화면과 같다. 아직 못 연 자리 표가 있으면 null
 */
export function revealSeatView(
  view: PlayerView,
  cards: ReadonlyMap<number, Card>,
): PlayerView | null {
  const swap = (c: Card): Card | null => {
    const slot = slotOfToken(c);
    if (slot === null) return c;
    return cards.get(slot) ?? null;
  };
  const hand = view.hand.map(swap);
  const discarded = view.discarded?.map(swap) ?? null;
  // 2마: 차례인 사람에게 보여 주는 앞면 카드
  const faceUp = view.pickFaceUp === null ? null : swap(view.pickFaceUp);
  if (
    hand.includes(null) ||
    discarded?.includes(null) ||
    (view.pickFaceUp !== null && faceUp === null)
  )
    return null;
  const real: PlayerView = {
    ...view,
    hand: hand as Card[],
    discarded: discarded as Card[] | null,
    pickFaceUp: faceUp,
  };
  if (real.decision?.kind === "pick" && faceUp !== null)
    real.decision = { ...real.decision, faceUp };
  const declaration = view.friendDeclaration;
  if (
    declaration?.kind === "card" &&
    !view.friendRevealed &&
    real.hand.includes(declaration.card)
  )
    real.friend = view.seat;
  real.decision = decisionFromView(real);
  return quitMidRoundView(real);
}

/**
 * 판을 끝내지 않고 그만둔 게임의 끝 화면이면 패를 다 알아야 정해지는 것을 뺀다: 아직 드러나지 않은 프렌드(본인만
 * 안다)와 그 프렌드로 편을 갈라 센 판 분석(`history`). 엔진은 게임이 끝나면 둘을 모두에게 싣는데, 자리 표로 진행한
 * 방장 엔진은 숨은 프렌드를 몰라 진짜 카드로 다시 계산한 값과 다르다. 화면은 점수를 매긴 판에서만 둘을 그린다.
 * 받은 화면과 다시 계산한 화면(`mightyReplay`)에 똑같이 쓴다
 */
export function quitMidRoundView(view: PlayerView): PlayerView {
  if (view.phase !== "gameOver" || view.result !== null) return view;
  const knowsFriend = view.friendRevealed || view.friend === view.seat;
  return {
    ...view,
    friend: knowsFriend ? view.friend : null,
    history: null,
  };
}

/**
 * 그만둔 게임의 화면(quit-views.ts): 못 연 카드를 빼고 나머지를 내 카드로 바꾼다. 끝 화면에는 주공이 버린 카드도
 * 실리는데, 그 카드는 주공만 열 수 있어 다른 사람에게는 통째로 뺀다(진행 중 화면과 같다)
 */
export function hideUnopenedSeat(
  view: PlayerView,
  cards: ReadonlyMap<number, Card>,
): PlayerView | null {
  const known = (c: Card) => {
    const slot = slotOfToken(c);
    return slot === null || cards.has(slot);
  };
  const { discarded, pickFaceUp } = view;
  return revealSeatView(
    {
      ...view,
      hand: view.hand.filter(known),
      discarded: discarded?.every(known) ? discarded : null,
      pickFaceUp: pickFaceUp !== null && known(pickFaceUp) ? pickFaceUp : null,
      decision: null,
    },
    cards,
  );
}

export { countPoints };
