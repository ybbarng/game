import type {
  Clock,
  FairControl,
  FairDevice,
  FairWire,
  GroupName,
  HeardSteps,
  Incident,
  KeptHeard,
  KeyRelease,
  KeyReleases,
  LateView,
  OpenShuffle,
  PartySnapshot,
  SeededTestRandom,
  StepPromise,
  ToldQuery,
} from "@game/fair-play";

import type {
  GameKit,
  KitLoggedAction,
  StepOutcome,
  VerifyContext,
} from "@/game/kit";
import type { BusyCoordinator } from "./fair-bar";
import type { FairReplayGame } from "./fair-verify";

/**
 * 카드 게임의 멘탈 포커 판. 게임마다 fair-play의 판(마이티 `FairHostTable`·`FairGuestSeat`, 하트
 * `HeartsHostTable`·`HeartsGuestSeat`, 화투 셋 `HwatuHostTable`·`HwatuGuestSeat`, 원카드 `OnecardHostTable`·
 * `OnecardGuestSeat`)을 만들어 온라인 방에 넘긴다. 방(HostRoom·GuestRoom)은 이것만 알고 어떤 게임인지는 모른다.
 *
 * 판 코드는 멘탈 포커 전체를 끌어와 무겁다. 혼자 하기 묶음과 판 게임 방 묶음에 싣지 않도록 킷에는 불러오는
 * 함수(`loadFairTable`)만 두고, 온라인 방을 열 때 `withFairTable`로 불러 `fairTable`을 채운 킷을 방에 넘긴다
 */
export interface KitFairTable<Rules, State, View, Action, Event, Extra> {
  /** 방장: 판을 만든다. 대국(LocalMatch)은 방이 이 판으로 만든다 */
  host(
    context: FairHostContext<Rules, State, Action>,
  ): KitFairHost<State, View, Action, Event, Extra>;
  /** 참가자: 내 자리 진행을 만든다 */
  guest(context: FairGuestContext<Rules, View, Event>): KitFairSeat;
  /**
   * 판을 시드로 정하는가(화투 셋·원카드: 판마다의 선·손패 장수를 시드로 계산한다). 그러면 방장은 시드를 먼저
   * 공개해 모두 첫 판 섞기에 끼게 하고, 첫 판을 나눈 뒤에(`presetDeal`이 비동기) 대국을 만든다. 참가자는 시드를
   * 확인한 뒤에 자리를 만들고(`seed`, 그 전에 온 화면·걸음별 사건은 모아 두었다가 넘긴다), 게임 끝 기록이 첫
   * 화면보다 먼저 오면 첫 화면을 기다리며, 판 중간 검증은 이 기기가 처음부터 지켜본 판만 한다.
   * 아니면(마이티·하트) 시드는 덱을 정하지 않아 대국을 만든 뒤에 공개하고, 참가자는 대기실만 알면 자리를 만든다
   */
  readonly seeded?: boolean;
  /** 판 끝 다시 계산하기(진짜 카드로 돌리기, 화면 만들기, 기록 속 행동 바꾸기). 검증할 때마다 만든다 */
  replay(
    context: FairReplayContext<Rules, State, View, Action, Event, Extra>,
  ): FairReplayGame;
  /**
   * 방장이 보낸 원본 화면이 판 끝(정산)까지 간 판이면 그 판 번호, 아니면 null(`finishedRoundOf`).
   * 게임 끝 검증이 끝낸 판이 다 열렸는지 볼 때 쓴다
   */
  finishedRound(view: unknown): number | null;
  /**
   * 게임 끝 기록이 왔다: 끝낸 판의 카드가 다 열릴 때까지 기다린다(마지막 판 열쇠보다 판 끝 기록이 먼저 올 수 있다).
   * `view`는 지금 내 화면, `finished`는 방장 원본 화면에서 본 판 끝(`HostRounds.finished`)
   */
  whenEndOpened(
    seat: KitFairSeat,
    end: { view: unknown; finished: ReadonlySet<number> },
  ): Promise<unknown>;
}

/** 판 끝 다시 계산을 만들 때 방이 주는 것 */
export interface FairReplayContext<Rules, State, View, Action, Event, Extra> {
  /** 이 방의 킷(컴퓨터 행동 다듬기, 개인 시간, 방장이 넣은 행동 가리기) */
  kit: GameKit<Rules, State, View, Action, Event, Extra>;
  /** 내 자리 진행(더미 요청 기록) */
  seat: KitFairSeat;
  /** 사람이 보낸 것이 아닌 기록을 볼 때 주는 것(`kit.verifyUnsigned`) */
  verifyContext: VerifyContext;
}

/** 방장이 판을 만들 때 방이 주는 것 */
export interface FairHostContext<Rules, State, Action> {
  rules: Rules;
  seed: number;
  guestSeats: readonly number[];
  group: GroupName;
  clock: Clock;
  /** 새로고침 전에 남긴 열쇠 */
  restore?: Record<number, PartySnapshot>;
  /** 시험 전용 난수원(방의 `testRandom`에서 이 게임 몫). 제품은 넘기지 않는다 */
  testRandom?: SeededTestRandom;
  hooks: {
    /** 대국 상태를 고친다(자리 표에 연 카드 넣기 등) */
    patch(fn: (state: State) => State): void;
    state(): State;
    log(): readonly KitLoggedAction<Action>[];
    refresh(): void;
    broadcast(message: FairWire | FairControl): void;
    /** 한 기기에게만(하트: 넘긴 카드 열쇠는 받는 기기에게만, 다시 보내기 기록에도 남기지 않는다) */
    sendTo(message: FairWire, device: number): void;
    onIncident(incident: Incident): void;
  };
}

/** 킷이 만든 방장 판과, 그 판으로 대국을 만들 때 게임마다 다른 것 */
export interface KitFairHost<State, View, Action, Event, Extra> {
  readonly table: KitHostTable<State, View, Action, Event>;
  /**
   * 첫 판 패(자리 표). 대국을 만들 때 넣는다. 시드로 판을 정하는 판(`seeded`)은 첫 판을 함께 섞어 나눈 뒤에야
   * 나와 비동기다(나누다 멈추면 null). 새로고침한 방장이 이어 갈 때는 부르지 않는다
   */
  presetDeal(): Extra | Promise<Extra | null>;
  /** 대국을 만든 뒤 첫 사건으로 첫 판을 시작한다 */
  begin(events: readonly Event[]): void;
  /** 카드를 아직 못 열었을 때 보낼 화면(손패와 결정을 숨긴다, 자리 표로 결정하지 않게) */
  maskView(view: View): View;
  /** 행동할 자리(없으면 엔진대로). 하트 첫 선처럼 엔진이 모르는 자리를 알려 준다 */
  pendingSeats?(state: State): number[];
  /** 참가자끼리 직접 주고받아야 하는 걸음인가(하트의 마지막 넘기기). 모두 이어져 있을 때 넣는다. 없는 게임도 있다 */
  needsAll?(state: State, seat: number, action: Action): boolean;
  /** 참가자가 판을 나눠 받았다고 알렸다(화투 셋). 알리지 않는 게임은 없다 */
  ready?(message: FairControl | FairWire, from: number): void;
}

/** 다 연 판 하나의 실제 패. 방은 자리 표 → 카드(`cards`)만 본다(복기·판 끝 검증) */
export interface KitRoundDeal {
  readonly cards: ReadonlyMap<number, string>;
}

/** 방이 쓰는 방장 판(fair-play 판 그대로. 시험이 판 클래스로 들여다볼 수 있게 감싸지 않는다) */
export interface KitHostTable<State, View, Action, Event> {
  readonly device: FairDevice;
  readonly coordinator: BusyCoordinator;
  /** 다 연 판의 실제 패(복기용) */
  readonly deals: ReadonlyMap<number, KitRoundDeal>;
  /** 걸음별 사건(다시 연결한 참가자에게 다시 보낸다) */
  readonly history: readonly unknown[];
  step(state: State, seat: number, action: Action): StepOutcome<State, Event>;
  prepare(
    state: State,
    seat: number,
    action: Action,
  ): Promise<
    { ok: true; action: Action } | { ok: false; error: string; why?: "keys" }
  >;
  viewFor(seat: number, view: View): View | null;
  after(state: State, events: readonly Event[]): void;
  /**
   * 약속하고 열쇠를 받는 중인 걸음: 판이 끝나는 걸음(나이롱뽕·원카드), 더미를 연 걸음(화투 셋), 참가자에게 물은
   * 걸음(마이티). 새로고침한 방장은 이 걸음부터 한다
   */
  readonly promised?: StepPromise | null;
  snapshot(): unknown;
  resume(saved: unknown): void;
  /** 다른 기기의 메시지. `stored`면 새로고침한 방장이 저장해 둔 것이다 */
  receive(message: FairWire, from: number, stored?: boolean): void;
  /** 방장 물음에 참가자가 답했다(마이티 죽이기·프렌드). 묻지 않는 게임은 없다 */
  answer?(from: number, id: string, have: boolean, slot?: number): void;
}

/** 참가자가 자리 진행을 만들 때 방이 주는 것 */
export interface FairGuestContext<Rules, View, Event> {
  rules: Rules;
  /** 시작할 때 함께 정한 시드. 시드로 판을 정하는 판(`seeded`)에만 준다 */
  seed?: number;
  seat: number;
  guestSeats: readonly number[];
  group: GroupName;
  clock: Clock;
  /** 새로고침 전에 남긴 열쇠 */
  restore?: Record<number, PartySnapshot>;
  /** 새로고침 전에 탭에 다 남기지 못한 마지막 판. 없으면 0 */
  lostUpTo: number;
  /** 시험 전용 난수원(방의 `testRandom`에서 이 게임 몫). 제품은 넘기지 않는다 */
  testRandom?: SeededTestRandom;
  broadcast(message: FairWire | FairControl): void;
  /** 한 기기에게만(하트: 넘긴 카드 열쇠는 받는 기기에게만 직접, 방장을 거치지 않는다) */
  sendTo(message: FairWire, device: number): void;
  onIncident(incident: Incident): void;
  /** 화면을 내 카드로 바꿔 넘긴다. 못 연 카드를 빼고 넘겼으면 `late`도 준다(`LateView`) */
  onSnapshot(view: View, events: Event[], late?: LateView<View>): void;
  /** 판의 모든 카드가 열리고 기록이 왔다: 다시 계산해 검증할 때 */
  onVerify(deal: number, log: readonly unknown[]): void;
  /** 새로고침 전에 방장 화면을 믿고 낸 열쇠(`KitFairSeat.releases`) */
  released?: readonly KeyRelease[];
  /** 새로고침 전에 방장에게 답해 준 물음(`KitFairSeat.toldQueries`) */
  told?: readonly ToldQuery[];
  /** 새로고침 전에 방장에게 들은 것(`KitFairSeat.keptHeard`) */
  heard?: KeptHeard;
  /** 새로고침 전에 방장이 전과 다르게 이어 가 이 기기가 멈췄다. 열쇠도 답도 더 내지 않는다 */
  sealed: boolean;
  /** 방장 화면을 믿고 열쇠를 내거나 물음에 답하기 직전: 새로고침에 대비해 남긴다 */
  onRelease(): void;
  /**
   * 내가 이 행동을 보내고 결과를 기다리나. 방장 시계가 넣는 행동이면 참이다. 방장이 내 행동으로 판이 끝난다며 열쇠를 달라고
   * 할 때 본다
   */
  sentByMe(action: unknown): boolean;
  /** 방장이 판을 끝내는 걸음을 약속하는 화면이라고 했다(`LobbyState.roomPlan`). 안내에만 쓴다 */
  hostPromises(): boolean;
  /** 마지막으로 확인한 방장 연결. 바뀌면 방장이 새로고침한 것이다 */
  hostLink(): string | null;
  /** 다른 기기의 열쇠가 덜 와 판이 멈췄다: 방장에게 놓친 것을 다시 청한다 */
  onKeysMissing(): void;
}

/** 방이 쓰는 참가자 자리 진행(fair-play 자리 그대로) */
export interface KitFairSeat {
  readonly device: FairDevice;
  readonly coordinator: BusyCoordinator & {
    incident(incident: Incident): void;
    /** 판의 카드가 다 열려 `deals`에 들어간 뒤에 부른다 */
    onOpened(listener: (round: number) => void): () => void;
  };
  readonly deals: ReadonlyMap<number, KitRoundDeal>;
  /** 방장 화면을 믿고 낸 열쇠와 그때의 화면. 게임 끝에 정말 있던 화면인지 본다(`release-check.ts`) */
  readonly releases: KeyReleases;
  /** 방장에게 답해 준 물음. 게임 끝에 그 걸음을 했는지 본다. 방장이 묻지 않는 게임은 두지 않는다 */
  readonly toldQueries?: readonly ToldQuery[];
  /** 방장에게 들은 걸음과 말의 지문. 새로고침한 뒤 다르게 들으면 멈춘다 */
  readonly keptHeard: KeptHeard;
  /** 한 게임이 한 판이다(원카드). 그러면 `KeyRelease.round`는 그때까지의 덱 조각 수다 */
  readonly oneRound?: true;
  /** 아직 다 열리지 않은 이 판(`KeyRelease.round`)의 열쇠를 다 내지 않은 다른 기기. 섞은 덱이 빠진 판은 `shuffling`이 말한다 */
  owing(round: number): number[];
  /** 이 판의 섞기가 끝나지 않았으면 그 자리. 다 섞었거나 시작하지 않은 판이면 null */
  shuffling(round: number): OpenShuffle | null;
  /** 방장 원본 화면을 내가 아는 카드로 바꾼다. 못 여는 카드가 있으면 null */
  openView(view: unknown): unknown;
  /**
   * `relayed`면 다시 연결하며 방장이 다시 보낸 지난 메시지. `mayMissScreen`이면 방장이 이것을 보낼 때의 화면이 내가 마지막에
   * 받은 화면과 다를 수 있다
   */
  receive(
    message: FairWire | FairControl,
    from: number,
    relayed: boolean,
    mayMissScreen: boolean,
  ): void;
  history(items: readonly unknown[]): void;
  /** 방장이 알린 걸음마다의 사건 */
  readonly hostSteps: HeardSteps;
  snapshot(view: unknown, events: unknown[], resync?: boolean): void;
  /** 내가 보낼 행동을 자리 표로 바꾼다(못 바꾸면 null) */
  outgoing(action: unknown): unknown;
  /** `outgoing`이 지금 열쇠를 공개할 섞기의 번호. 아직 없으면 null */
  keyDeal(): number | null;
  /**
   * 새로고침 전에 `outgoing`으로 바꿔 보낸 행동을 다시 보낸다: 그때 공개하던 열쇠도 다시 공개한다(보내기 전에 새로고침하면
   * 방장이 그 열쇠를 영영 기다린다). 보낼 때와 `keyDeal`이 같을 때만 부른다: 행동에는 자리 번호만 있어, 다른 섞기에서
   * 부르면 아직 내지 않은 카드가 열린다
   */
  revealAgain(action: unknown): void;
  /**
   * 방장에게 보낸 내 행동이 이것이다(다시 보낼 때도). 거절되면 null. 내가 카드를 내지 않았는데 방장이 더미를 열라고 하는지
   * 보는 데 쓴다. 볼 것이 없는 판은 두지 않는다
   */
  sending?(action: unknown | null): void;
  /** 이 행동으로 내는 카드. 새로고침에 대비해 보낼 때 적어 둔다 */
  playedBy?(action: unknown): string[];
  /** 새로고침 전에 마지막으로 보낸 행동이 낸 카드. 방장의 메시지를 넘기기 전에 부른다 */
  restoreSent?(cards: readonly string[]): void;
  /** 시드가 공개됐다: 첫 판 섞기에 낀다(시드로 판을 정하는 판). 없으면 할 일이 없다 */
  start?(): void;
  /** 끝 기록 뒤에 방장의 화면이 왔다. 그 화면은 게임에 쓰지 않는다. 다시 섞는 게임(원카드)만 둔다 */
  heardHost?(): void;
  /**
   * 도중에 다시 섞은 카드가 모두에게 열린 카드였는지 다 볼 때까지 기다린다. 다 보지 못했으면 false. `gone`은 방장이
   * 나가면 끝난다. 다시 섞는 게임(원카드)만 둔다
   */
  whenRefillsShown?(gone: Promise<unknown>): Promise<boolean>;
  /**
   * 화면을 붙잡아 두고 방장 아닌 다른 기기의 열쇠를 마지막으로 기다린 시각(`Clock.now`). 외침 통로가 있는 게임만 둔다
   */
  othersWaitedUntil?(): number | null;
}

/**
 * 판마다 열쇠를 판 끝에 공개하는 게임(화투 셋·원카드)의 `whenEndOpened`: 내 화면의 마지막 판 카드가 다 열릴 때까지
 * 기다린다. 그만둔 게임에서 마지막 판이 판 끝까지 가지 않았으면 열리지 않으니 바로 앞 판(끝낸 판)이 열린 뒤에 본다.
 * 판 끝까지 간 판(정산 직후 그만둠)은 판 끝 열쇠가 다 닿아 열린 뒤에 본다. 열리지 않은 끝낸 판은 게임 끝 검증이
 * 잡는다(`unopenedRoundProblem`). 화면에 판 번호가 없으면 `noRound`판으로 본다(원카드는 한 게임이 한 판이라 1).
 * 새로고침한 기기는 지난 더미 요청을 다시 받아 차례대로 처리한다. 다 처리하기 전에 보면 방장이 열지 않은 것으로 보여
 * 정직한 방장을 짚으니, 앞서 온 요청을 마친 뒤에 본다
 */
export async function whenEndRoundOpened(
  seat: {
    whenOpened(round: number): Promise<boolean>;
    settled(): Promise<void>;
    /** 오지 않은 카드를 기다리던 더미 요청을 더 미루지 않는다. 방장이 도중에 나가면 그 카드가 끝내 오지 않는다 */
    closeDeck?(): void;
  },
  end: { view: unknown; finished: ReadonlySet<number> },
  noRound: number | null,
): Promise<void> {
  const view = end.view as
    | { roundNumber?: number; retired?: boolean }
    | undefined;
  const round =
    typeof view?.roundNumber === "number" ? view.roundNumber : noRound;
  if (round !== null) {
    if (!view?.retired || end.finished.has(round)) await seat.whenOpened(round);
    else if (round > 1) await seat.whenOpened(round - 1);
  }
  seat.closeDeck?.();
  await seat.settled();
}

/** 암호화방을 열려는데 킷의 멘탈 포커 판을 불러오지 않았다(`withFairTable`을 거치지 않은 킷) */
export const FAIR_TABLE_MISSING = "멘탈 포커 판을 불러오지 않았어요.";

/**
 * 온라인 방에 넘길 킷: 멘탈 포커 판을 따로 불러오는 게임(`loadFairTable`)이면 불러와 `fairTable`을 채운다.
 * 방을 만들기 전에 부른다(방은 판을 바로 꺼내 쓴다)
 */
export async function withFairTable<Rules, State, View, Action, Event, Extra>(
  kit: GameKit<Rules, State, View, Action, Event, Extra>,
): Promise<GameKit<Rules, State, View, Action, Event, Extra>> {
  if (kit.fairTable || !kit.loadFairTable) return kit;
  return { ...kit, fairTable: await kit.loadFairTable() };
}
