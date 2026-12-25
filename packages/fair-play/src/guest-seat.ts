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
} from "./audit";
import { tokenOf } from "./blind";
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
import { hideUnopenedSeat, revealSeatView } from "./host-table";
import {
  isStepPromise,
  type KeyRelease,
  KeyReleases,
  type StepPromise,
} from "./key-release";
import { KeyWait } from "./key-wait";
import type { FairControl, FairQuery } from "./messages";
import type { PartySnapshot } from "./protocol";
import { type LateView, QuitViews } from "./quit-views";
import type { SeededTestRandom } from "./test-random";

/*
 * 참가자 기기 쪽 멘탈 포커 진행.
 * - 방장이 보낸 화면(자리 표)을 내가 연 카드로 바꿔 보여 준다. 아직 못 열었으면 열 때까지 기다린다.
 * - 내 행동을 방장에게 보내기 전에 필요한 열쇠를 공개한다(낼 카드, 딜미스 패 전부).
 * - 방장의 물음(죽이기·프렌드)에 답한다. 물음이 진짜 판 흐름에 맞는지 확인한다(방장이 남의 카드를 떠보지 못하게).
 * - 마지막 턴에 모든 카드가 열리면 행동 기록을 받아 판 전체를 직접 다시 계산한다(검증은 부르는 쪽).
 */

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
  /** 새로고침 전에 방장 화면을 믿고 낸 열쇠(`KeyReleases`) */
  released?: readonly KeyRelease[];
  /** 방장 화면을 믿고 열쇠를 내기 직전: 새로고침에 대비해 남긴다 */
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
 * 물음을 받고 다음 화면이 이보다 늦게 오면 내 답이 방장에게 닿았다고 보지 않는다. 방장은 답을 15초 기다린다
 * (`FairHostTableOptions.answerTimeoutMs`): 한참 먼저 왔으면 방장은 기다리다 넘어간 것이 아니라 답을 받고 진행했다
 */
const SURE_ANSWER_MS = 5_000;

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
  private readonly told: {
    query: FairQuery;
    by: StepPromise | null;
    host: string | null;
  }[] = [];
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
  /** 다시 연결해 받은 걸음별 사건. 뒤이어 오는 지금 화면과 맞춰 보고 처리한다 */
  private readonly past: { events: GameEvent[]; pub: PublicView }[] = [];
  /** 지금 화면을 기다리는 동안 온 방장 물음과 다시 받은 물음 */
  private readonly askedEarly: {
    id: string;
    query: FairQuery;
    relayed: boolean;
  }[] = [];
  private readonly quit = new QuitViews({
    revealed: (deal) => this.coordinator.revealedDeals.has(deal),
    whenOpened: () => this.whenRevealedOpened(),
    flush: () => this.flush(),
  });

  constructor(options: GuestSeatOptions) {
    this.options = options;
    this.seat = options.seat;
    this.rules = options.rules;
    this.guests = new Set(options.guestSeats);
    this.clock = options.clock ?? realClock;
    this.releases = new KeyReleases(options.released, () =>
      options.onRelease?.(),
    );
    this.device = new FairDevice({
      id: options.seat,
      group: options.group,
      send: (m) => options.broadcast(m),
      clock: this.clock,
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
    this.keyWait = new KeyWait({
      clock: this.clock,
      missing: () => this.coordinator.waitingFor(),
      ask: options.onKeysMissing,
    });
    this.coordinator.keyWait = this.keyWait;
    this.device.on("keys", () => this.keyWait.check());
    this.device.on("cards", () => this.flush());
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

  /** 방장 진행 중 사건을 처리한 걸음 수(첫 화면 포함) */
  private steps = 0;

  /**
   * 다시 연결했을 때 방장이 보낸 걸음별 사건. 아직 처리하지 않은 걸음부터 이어서 처리한다
   * (새로고침했으면 처음부터 다시 처리해 자리 주인과 카드를 되살린다). 사건은 게임 끝에 견주지 않으니 바로 따르지 않고,
   * 뒤이어 오는 지금 화면까지만 따른다(`HostScreen`)
   */
  history(items: readonly { events: GameEvent[]; pub: PublicView }[]): void {
    this.past.push(...items.slice(this.steps));
    this.steps = Math.max(this.steps, items.length);
  }

  /** 방장 화면. `resync`면 다시 연결할 때 보낸 지금 화면(사건 없음) */
  snapshot(view: PlayerView, events: GameEvent[], resync = false): void {
    const back = this.releases.receive(view);
    if (back) this.coordinator.incident({ seat: 0, reason: back });
    for (const item of this.past.splice(0))
      this.coordinator.handle(item.events, item.pub, view);
    this.show(view, events, resync);
    this.keyWait.check();
    for (const { id, query, relayed } of this.askedEarly.splice(0))
      this.onQuery(id, query, relayed);
  }

  private show(view: PlayerView, events: GameEvent[], resync: boolean): void {
    // 답 뒤 첫 화면: 끊기지 않고 제때 왔으면 방장이 내 답을 받고 진행했다고 본다. 다시 연결한 화면이면 답이
    // 닿았는지 모른다.
    for (const s of this.sent)
      if (s.delivered === null)
        s.delivered = !resync && this.clock.now() - s.at < SURE_ANSWER_MS;
    if (resync) {
      // 죽이기 결과 화면을 놓쳤을 수 있다. 정말 했는지는 게임 끝에 기록으로 본다(`unusedQuery`).
      this.expectKill = null;
      this.last = view;
      this.queue.push({ view, events: [] });
      if (view.phase === "gameOver") this.quit.end(view.roundNumber);
      this.flush();
      return;
    }
    this.steps++;
    if (this.expectKill !== null) {
      const card = this.expectKill;
      this.expectKill = null;
      // 묻는 동안 게임을 그만뒀으면 죽이기가 없다. 이것도 게임 끝에 기록으로 본다.
      if (
        view.phase !== "gameOver" &&
        !events.some((e) => e.type === "killAttempt" && e.card === card)
      )
        this.coordinator.incident({
          seat: 0,
          reason: askedForNothing({
            kind: "kill",
            deal: view.roundNumber,
            card,
          }),
        });
    }
    this.last = view;
    this.coordinator.handle(events, view, view);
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
          const { id, query, by } = message;
          this.queries.set(id, {
            query,
            by: isStepPromise(by) ? by : null,
            at: this.clock.now(),
          });
          // 다시 받은 물음이나 지난 사건을 처리하기 전에 온 물음은 지금 화면이 와야 지금 것인지 안다.
          if (relayed || this.past.length > 0)
            this.askedEarly.push({ id, query, relayed });
          else this.onQuery(id, query, false);
        }
        break;
      case "log":
        if (from === 0) {
          this.logs.set(message.deal, message.log);
          this.tryVerify(message.deal);
        }
        break;
      case "answer":
        break;
    }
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
      queries: this.told.map(({ query, by, host }) => ({
        query,
        by,
        hostReloaded: host !== this.hostLink(),
      })),
    };
  }

  private hostLink(): string | null {
    return this.options.hostLink?.() ?? null;
  }

  /** 이 물음에 내 카드를 보고 답한다 */
  private tell(id: string): void {
    const asked = this.queries.get(id);
    if (!asked) return;
    const { query, by } = asked;
    this.told.push({ query, by, host: this.hostLink() });
  }

  private answer(id: string, have: boolean, slot?: number): void {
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
    });
  }

  /**
   * 다시 받은 물음을 방장이 아직 기다리나. 지난 물음에 지금 화면으로 답하면 틀린 답이 남는다. 앞서 한 답은 방이 이미
   * 다시 보냈다
   */
  private stillAsking(view: PlayerView, query: FairQuery): boolean {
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
    if (relayed && !this.stillAsking(view, query)) return;
    if (query.kind === "kill") {
      // 죽이기 차례에만, 주공이 아닌 사람으로서 답한다.
      if (view.phase !== "kill" || view.declarer === this.seat) {
        this.answer(id, false);
        return;
      }
      this.expectKill = query.card;
      this.tell(id);
      const slot = this.mySlotOf(query.card);
      if (slot === null) {
        this.answer(id, false);
        return;
      }
      this.device.reveal(query.deal, [slot], "proof");
      this.answer(id, true, slot);
      return;
    }
    if (query.seat !== this.seat) return;
    // 방금 낸 카드의 열쇠가 아직 안 왔으면 올 때까지 기다린다.
    void this.whenOpen(query.slot).then(() =>
      this.answerFriend(id, query, view),
    );
  }

  private whenOpen(slot: number): Promise<void> {
    return new Promise((resolve) => {
      const deal = this.coordinator.deal;
      if (this.device.open(deal, slot) !== null) {
        resolve();
        return;
      }
      const cancel = this.clock.after(10_000, () => {
        off();
        resolve();
      });
      const off = this.device.on("keys", () => {
        if (this.device.open(deal, slot) === null) return;
        cancel();
        off();
        resolve();
      });
    });
  }

  private answerFriend(
    id: string,
    query: Extract<FairQuery, { kind: "friend" }>,
    view: PlayerView,
  ): void {
    // 프렌드: 내가 정말 방금 점수를 딴 사람인지 판에서 직접 확인한다.
    if (!this.wonPointTrick(view, query.slot)) {
      this.answer(id, false);
      return;
    }
    this.tell(id);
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
