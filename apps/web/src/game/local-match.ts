// 시계만 쓰므로 멘탈 포커 전체(index) 대신 시계 파일만 부른다(모든 게임 저장소가 이 파일을 싣는다)

import { createRng, type RngState } from "@game/core/rng";
import { type Clock, realClock } from "@game/fair-play/clock";
// 마이티 형은 제네릭 기본값으로만 쓴다(값은 부르지 않는다)
import type {
  Action,
  GameEvent,
  MatchState,
  PlayerView,
  PresetDeal,
  RuleSet,
} from "@game/mighty-engine";

import type { BotRunner } from "./bot-runner";
import {
  type MatchHost,
  type RejectWhy,
  type Snapshot,
  type SubmitResult,
  UNREADABLE_ACTION,
} from "./host";
import type { GameKit, KitBot, KitLoggedAction, StepOutcome } from "./kit";
import { QUIT_STATUS } from "./quit-end";

/** 컴퓨터를 주지 않은 대국의 자리 채움. 컴퓨터 차례가 오면 까닭을 밝히고 멈춘다 */
const NO_BOT: KitBot<unknown, unknown> = {
  name: "없음",
  decide() {
    throw new Error("컴퓨터를 주지 않은 대국에 컴퓨터 차례가 왔다(bot 옵션)");
  },
};

/** `__FAIR_DEBUG`를 켰을 때만 준비 줄의 진행을 콘솔에 남긴다 */
function fairDebug(): (...a: unknown[]) => void {
  return (globalThis as { __FAIR_DEBUG?: boolean }).__FAIR_DEBUG
    ? (...a) => console.info("[fair]", ...a)
    : () => {};
}

export interface LocalMatchOptions<
  Rules = RuleSet,
  State = MatchState,
  View = PlayerView,
  ActionT = Action,
  Event = GameEvent,
  Extra = PresetDeal,
> {
  /**
   * 어떤 게임인가. 마이티는 `MightyLocalMatch`(mighty-local-match.ts)가 채운다. 예전에는 없으면 마이티였지만,
   * 그러면 모든 게임이 마이티 키트·컴퓨터를 실어 기본값을 걷었다(2026-11-25 첫 화면 가볍게)
   */
  kit: GameKit<Rules, State, View, ActionT, Event, Extra>;
  rules: Rules;
  seed: number;
  /** 이 화면의 자리 */
  humanSeat?: number;
  /** 사람이 앉은 자리 전부(온라인 대전에서 방장이 엔진을 돌릴 때). 나머지는 봇이 앉는다 */
  humanSeats?: number[];
  /** 컴퓨터 자리와 끊긴 사람 자리를 맡을 컴퓨터. 없으면 컴퓨터 자리가 없는 대국이다(컴퓨터 차례가 오면 멈춘다) */
  bot?: KitBot<View, ActionT>;
  /** 그 게임만의 시작 조건(마이티의 정해진 패) */
  presetDeal?: Extra;
  /** 튜토리얼 미션처럼 정해진 장면(`createScenario`)에서 시작한다. 이런 대국은 저장하지 않는다 */
  initialState?: State;
  /**
   * 봇이 한 수 둘 때마다 다음 수를 이 함수로 미룬다. 브라우저에서 `setTimeout`을 넘기면
   * 2단계 봇이 여럿 이어 생각해도 화면이 한 번에 오래 멈추지 않는다. 없으면 한 번에 다 둔다.
   */
  pace?: (next: () => void) => void;
  /**
   * 컴퓨터 수를 다른 곳(웹 워커, `workerBot`)에서 센다. 있으면 생각하는 동안 화면이 멈추지 않는다.
   * 받은 난수는 그대로 두고 돌려준 난수를 이어 쓰므로 `bot.decide`를 바로 부를 때와 같은 기록이 된다.
   * 계산하는 사이 판이 바뀌면(무르기·기권·판 끝·`dispose`) 그 답은 버린다. 없으면 같은 스레드에서 바로 센다
   */
  runBot?: BotRunner<View, ActionT>;
  /** 엔진 한 걸음을 바꾼다(멘탈 포커: 자리 표를 든 상태, packages/fair-play) */
  step?: (
    state: State,
    seat: number,
    action: ActionT,
  ) => StepOutcome<State, Event>;
  /**
   * 엔진에 넣기 전 비동기 준비(멘탈 포커: 열쇠·증명 모으기). 있으면 행동을 하나씩 차례로 처리하고,
   * 돌려준 행동을 엔진에 넣는다
   */
  prepare?: (
    state: State,
    seat: number,
    action: ActionT,
  ) => Promise<
    { ok: true; action: ActionT } | { ok: false; error: string; why?: "keys" }
  >;
  /**
   * 준비한 행동을 아직 넣지 않고 기다리나. 참이면 그대로 두었다가 `recheck`를 부를 때 다시 묻는다. 끝내거나 멈추면 더
   * 기다리지 않는다
   */
  waits?: (state: State, seat: number, action: ActionT) => boolean;
  /** 이 기기 사람의 행동을 넣지 않고 기다리기 시작했다: 새로고침에 대비해 남긴다 */
  onWait?: () => void;
  /** 그 자리에 보낼 화면을 바꾼다. null이면 아직 보여 줄 수 없어 미룬다(`flushViews`) */
  revealView?: (seat: number, view: View) => View | null;
  /** 아직 보여 줄 수 없는 화면 대신 쓸 것(결정을 숨긴 화면). 없으면 마지막으로 보낸 화면 */
  maskView?: (seat: number, view: View) => View;
  /** 행동할 자리(없으면 `kit.pendingSeats`). 하트 멘탈 포커의 첫 선처럼 엔진이 모르는 자리를 알려 준다 */
  pendingSeats?: (state: State) => number[];
  /** 엔진 걸음 뒤 */
  afterStep?: (state: State, events: Event[]) => void;
  /** 준비하다 거절된 행동(비동기라 `submitAs`가 돌려준 뒤에 알게 된다) */
  onLateError?: (seat: number, error: string, why?: RejectWhy) => void;
  /**
   * 새로고침한 방장: 남겨 둔 엔진 상태·기록·컴퓨터 난수에서 이어 간다. 컴퓨터는 `refresh`를 부를 때 깨운다
   * (멘탈 포커 진행을 되살린 뒤에)
   */
  resume?: ResumeState<State, ActionT>;
  /** 개인 시간을 재는 시계(`kit.timing`이 있는 게임). 시험은 ManualClock을 넣는다 */
  clock?: Clock;
  /** 이어하기: 저장해 둔 컴퓨터 차례 밖 반응 난수(`SavedMatch.reactRng`). 없으면 씨앗에서 새로 */
  reactRng?: number;
}

/** 방장 새로고침에 대비해 남기는 진행. 멘탈 포커는 증명으로 고친 상태라 기록만으로 되살릴 수 없어 상태째 남긴다 */
export interface ResumeState<State = MatchState, ActionT = Action> {
  state: State;
  log: KitLoggedAction<ActionT>[];
  /** 컴퓨터 난수 상태. 참가자가 같은 난수로 컴퓨터 수를 다시 계산한다 */
  rng: number;
  /** 컴퓨터 차례 밖 반응 난수(원카드 외침). 옛 저장에는 없다 */
  reactRng?: number;
  /** 중간에 끝낸 게임(`end`). 되살린 뒤 늦게 닿은 행동을 다시 준비하지 않는다. 아니면 없다 */
  ended?: true;
  /** 준비 줄에서 기록에 들어가기를 기다리던 `submitHost` 행동(발표한 청구 묶음). 없으면 두지 않는다 */
  waiting?: ActionT[];
  /** 준비하던 행동을 누가 넣었나(`LocalMatch.resumePrepared`). 준비하던 것이 없으면 두지 않는다 */
  preparing?: Preparing;
  /** 이 기기 사람이 했지만 아직 넣지 않고 기다리던 행동(`LocalMatchOptions.waits`). 없으면 두지 않는다 */
  parked?: Parked<ActionT>;
  /** 이 기기에 아직 보이지 못한 걸음이 있으면, 그때 보이던 화면과 거기서 한 행동(고른 그대로). 없으면 두지 않는다 */
  behind?: { view: unknown; picked?: ActionT };
}

interface Parked<ActionT> {
  /** 준비를 마친 행동 */
  action: ActionT;
  /** 화면에서 고른 그대로(카드 이름) */
  picked: ActionT;
}

/** 준비 줄에 행동을 세운 쪽: 사람(false), 컴퓨터(true), 창 시간 끝, 컴퓨터 차례 밖 반응, 다시 섞기, 방장 기기 */
type Who = boolean | "clock" | "react" | "auto" | "host";

interface Preparing {
  who: Who;
  /** 컴퓨터가 그 수를 고른 뒤의 난수 */
  rng: number;
}

/** 브라우저에 남기는 저장 내용. 상태 대신 시작 조건과 행동 기록만 남기고 `replay`로 되살린다 */
export interface SavedMatch<
  Rules = RuleSet,
  ActionT = Action,
  Extra = PresetDeal,
> {
  version: 1;
  rules: Rules;
  seed: number;
  humanSeat: number;
  presetDeal?: Extra;
  log: KitLoggedAction<ActionT>[];
  /** 컴퓨터 차례 밖 반응 난수(이어하기 뒤에도 이어 쓴다). 옛 저장에는 없다 */
  reactRng?: number;
}

/**
 * 브라우저 안에서 엔진과 봇을 돌린다. 서버가 없다.
 * 혼자 할 때는 이 화면의 자리만 사람이고, 온라인 대전에서는 방장 기기가 이것으로 모든 자리를 진행한다.
 * 엔진 진행은 즉시 끝내고, 각 화면이 스냅숏을 받아 제 속도로 재생한다.
 * 어떤 게임인지는 `kit`이 정한다(없으면 마이티).
 */
export class LocalMatch<
  Rules = RuleSet,
  State = MatchState,
  View = PlayerView,
  ActionT = Action,
  Event = GameEvent,
  Extra = PresetDeal,
> implements MatchHost<View, ActionT, Event>
{
  readonly seat: number;
  readonly kit: GameKit<Rules, State, View, ActionT, Event, Extra>;
  private state: State;
  private readonly rules: Rules;
  private readonly seed: number;
  private readonly presetDeal: Extra | undefined;
  private readonly bot: KitBot<View, ActionT>;
  private readonly rng: RngState;
  private readonly log: KitLoggedAction<ActionT>[] = [];
  private readonly humans: Set<number>;
  /** 사람 자리지만 연결이 끊겨 잠시 봇이 대신 두는 자리 */
  private readonly standIns = new Set<number>();
  private readonly listeners = new Map<
    number,
    Set<(snapshot: Snapshot<View, Event>) => void>
  >();
  private readonly pending: Snapshot<View, Event>[] = [];
  private readonly pace: ((next: () => void) => void) | null;
  private botScheduled = false;
  private readonly stepper: (
    state: State,
    seat: number,
    action: ActionT,
  ) => StepOutcome<State, Event>;
  private readonly options: LocalMatchOptions<
    Rules,
    State,
    View,
    ActionT,
    Event,
    Extra
  >;
  /** 준비 중인 행동들(차례로 처리한다) */
  private work: Promise<void> = Promise.resolve();
  /** 컴퓨터 행동을 준비하는 중 */
  private botBusy = false;
  /** 준비 줄에 선 컴퓨터 행동을 고르기 전의 난수. 기록에 넣을 때 지운다 */
  private chosenFrom: number | null = null;
  /** 사람 자리마다 준비 중인 행동(JSON) */
  private readonly preparing = new Map<number, string>();
  /** 지금 준비하는 행동을 넣은 쪽. 기록에 넣기 바로 전에 지운다 */
  private readying: Preparing | null = null;
  /** 준비를 마쳤지만 넣지 않고 기다리는 행동(`LocalMatchOptions.waits`)과, 다시 볼 때 부를 것 */
  private parked: { seat: number; action: ActionT; again: () => void } | null =
    null;
  /** 아직 보여 줄 수 없어 미룬 화면(자리별) */
  private readonly held = new Map<number, Snapshot<View, Event>[]>();
  /** 자리별로 마지막에 보낸 화면 */
  private readonly shown = new Map<number, View>();
  /** 기록에 들었지만 새 화면을 아직 보이지 못한 이 기기 사람의 행동(고른 그대로) */
  private unseen: ActionT | null = null;
  /** 부정이 드러나 멈췄다 */
  private haltedReason: string | null = null;
  /** `end()`로 끝냈다. 준비 중이던 행동은 버리고, 못 연 카드는 가린 채 끝난 화면을 보낸다 */
  private ended = false;
  /** 개인 시간: 시계, 지금 차례가 시작된 시각, 시간패를 거는 타이머 */
  private readonly clock: Clock;
  private turnSince = 0;
  private cancelFlag: (() => void) | null = null;
  /**
   * 마지막으로 기록에 들어간 수 뒤의 컴퓨터 난수. 새로고침에 대비해 남길 때 쓴다(컴퓨터가 생각만 하고
   * 아직 두지 못한 수(멘탈 포커 준비 중)의 난수까지 남기면 되살린 뒤 같은 수를 다시 생각하지 못한다)
   */
  private appliedRng = 0;
  /** 워커에서 컴퓨터 수를 세는 중이면 그 일(번호가 바뀌면 늦게 온 답을 버린다) */
  private thinking: { ticket: number; abort: AbortController } | null = null;
  private thinkTicket = 0;
  /** 더 쓰지 않는 대국(무르기·새 판·떠나기로 바꿨다). 컴퓨터를 더 돌리지 않는다 */
  private disposed = false;
  /** `kit.timers` 창마다 건 시계(열쇠 → 끄기) */
  private readonly windowTimers = new Map<string, () => void>();
  /** 컴퓨터 자리마다 걸어 둔 차례 밖 반응(`bot.react`)의 끄기 */
  private readonly reactions = new Map<number, () => void>();
  /** 차례 밖 반응 난수. 차례 수(`decide`)의 난수와 따로 두어 반응이 차례 수 기록을 바꾸지 않는다 */
  private readonly reactRng: RngState;

  constructor(
    options: LocalMatchOptions<Rules, State, View, ActionT, Event, Extra>,
    savedLog?: readonly KitLoggedAction<ActionT>[],
  ) {
    this.kit = options.kit;
    this.seat = options.humanSeat ?? 0;
    this.humans = new Set(options.humanSeats ?? [this.seat]);
    this.humans.add(this.seat);
    this.rules = options.rules;
    this.seed = options.seed;
    this.presetDeal = options.presetDeal;
    this.bot = options.bot ?? (NO_BOT as KitBot<View, ActionT>);
    this.pace = options.pace ?? null;
    this.rng = createRng(options.seed ^ 0x2545f491);
    this.reactRng = createRng(options.seed ^ 0x5bd1e995);
    if (options.reactRng !== undefined) this.reactRng.seed = options.reactRng;
    this.options = options;
    this.clock = options.clock ?? realClock;
    this.stepper =
      options.step ?? ((st, seat, a) => this.kit.step(st, seat, a));
    this.appliedRng = this.rng.seed;

    if (options.resume) {
      this.state = options.resume.state;
      this.log.push(...options.resume.log);
      this.rng.seed = options.resume.rng;
      this.appliedRng = options.resume.rng;
      if (options.resume.reactRng !== undefined)
        this.reactRng.seed = options.resume.reactRng;
      if (options.resume.ended) {
        this.ended = true;
        this.haltedReason = QUIT_STATUS;
      }
      const { behind } = options.resume;
      if (behind) {
        this.shown.set(this.seat, behind.view as View);
        this.unseen = behind.picked ?? null;
      }
      this.hold(this.seat, {
        view: this.kit.viewOf(this.state, this.seat),
        events: [],
      });
      this.armClock();
      // 새로고침 전에 열려 있던 창(원카드 P·T)은 지금부터 다시 재고, 다시 섞기를 기다리던 판이면 다시 넣는다.
      // 컴퓨터는 그대로 `refresh`를 부를 때 깨운다(멘탈 포커 진행을 되살린 뒤에).
      this.syncTimers();
      this.runAuto();
      return;
    }
    if (savedLog && savedLog.length > 0) {
      const replayed = this.kit.replay(
        this.rules,
        this.seed,
        savedLog,
        this.presetDeal,
      );
      if (!replayed.ok)
        throw new Error(`저장한 대국을 되살릴 수 없다: ${replayed.error}`);
      this.state = replayed.state;
      this.log.push(...savedLog);
    } else if (options.initialState) {
      this.state = options.initialState;
      this.pending.push({
        view: this.kit.viewOf(this.state, this.seat),
        events: [],
      });
    } else {
      const created = this.kit.createMatch(
        this.rules,
        this.seed,
        this.presetDeal,
      );
      this.state = created.state;
      this.created = created.events;
      this.hold(this.seat, {
        view: this.kit.viewOf(this.state, this.seat),
        events: created.events,
      });
    }
    // 저장한 대국을 이어 둘 때도 시계는 지금부터 다시 잰다(닫아 둔 동안은 세지 않는다).
    this.armClock();
    this.syncTimers();
    this.runAuto();
    this.runBots();
  }

  /**
   * 개인 시간: 지금 차례의 시계를 건다. 그 사람이 쓸 수 있는 시간이 다 지나면 그 자리로 시간패를 기록에 남긴다.
   * 수가 오갈 때마다(`apply`) 다시 건다
   */
  private armClock(keep = false): void {
    this.cancelFlag?.();
    this.cancelFlag = null;
    // 차례를 끝내지 않는 행동(무승부 제안 등) 뒤에는 이 차례에 이미 쓴 시간을 이어 잰다.
    const used = keep ? this.clock.now() - this.turnSince : 0;
    if (!keep) this.turnSince = this.clock.now();
    const timing = this.kit.timing;
    const turn = timing?.turn(this.state);
    if (!timing || !turn || this.ended || this.haltedReason) return;
    this.cancelFlag = this.clock.after(
      Math.max(0, turn.left - used) + 1,
      () => {
        this.cancelFlag = null;
        // 컴퓨터 자리가 워커에서 세는 중이면 시간패 대신 답을 기다린다. 생각하는 시간은 기기 속도라
        // 컴퓨터를 지게 하지 않고, 답이 오면 쓴 시간을 남은 시간 안으로 적는다(`apply`).
        // 아무도 정할 것이 없는 창(나이롱뽕 등)이나 같은 스레드 계산에서는 예전처럼 시간 끝을 기록한다.
        if (this.thinking && this.isComputer(turn.seat)) return;
        const timeout = timing.timeout(turn.left + 1);
        // 멘탈 포커(화투): 시간패로 판이 끝나거나 더미를 쓸 수 있어 카드를 여는 준비를 거친다.
        if (this.options.prepare) {
          this.enqueue(turn.seat, timeout, "clock");
          return;
        }
        const result = this.apply(turn.seat, timeout);
        if (result.ok) this.runBots();
      },
    );
  }

  /** 대국을 만들 때 나온 사건(멘탈 포커 첫 섞기를 시작한다) */
  created: Event[] = [];

  current(): View {
    return this.viewFor(this.seat);
  }

  showing(): View {
    return this.behind()?.view ?? this.current();
  }

  private behind(): { view: View; picked?: ActionT } | null {
    const view = this.shown.get(this.seat);
    if (!view || !this.held.has(this.seat)) return null;
    return { view, ...(this.unseen ? { picked: this.unseen } : {}) };
  }

  /** 그 자리 화면. 아직 보여 줄 수 없으면 마지막으로 보낸 화면 */
  viewFor(seat: number): View {
    const raw = this.kit.viewOf(this.state, seat);
    if (!this.options.revealView) return raw;
    const real = this.options.revealView(seat, raw);
    if (real) return real;
    return this.options.maskView
      ? this.options.maskView(seat, raw)
      : (this.shown.get(seat) ?? raw);
  }

  /** 엔진 상태(멘탈 포커 진행용) */
  rawState(): State {
    return this.state;
  }

  /** 엔진 상태를 고친다(행동 기록에는 남지 않는다. 멘탈 포커 증명 반영용) */
  patchState(fn: (state: State) => State): void {
    this.state = fn(this.state);
  }

  /** 미룬 화면을 다시 보내 보고 컴퓨터를 깨운다 */
  refresh(): void {
    for (const seat of [...this.held.keys()]) this.deliver(seat);
    this.runBots();
  }

  /** 부정이 드러나 더 진행하지 않는다 */
  halt(reason: string): void {
    this.haltedReason = reason;
    this.recheck();
    this.stopThinking();
    this.clearTimers();
    this.landIfOver();
  }

  /** 더 쓰지 않는다(무르기·새 판·떠나기). 세는 중인 컴퓨터 수는 버린다 */
  dispose(): void {
    this.disposed = true;
    this.stopThinking();
    this.clearTimers();
  }

  /** 차례 시계, 창 시계와 걸어 둔 반응을 모두 끈다 */
  private clearTimers(): void {
    this.cancelFlag?.();
    this.cancelFlag = null;
    for (const cancel of this.windowTimers.values()) cancel();
    this.windowTimers.clear();
    for (const cancel of this.reactions.values()) cancel();
    this.reactions.clear();
  }

  /** 시계를 더 돌리지 않는 대국인가 */
  private get frozen(): boolean {
    return this.disposed || this.ended || this.haltedReason !== null;
  }

  /**
   * `kit.timers`의 창을 시계와 맞춘다. 새 창은 지금부터 재고, 사라진 창은 지운다(같은 열쇠는 그대로 흐른다).
   * 시간이 다 되면 그 자리로 행동을 넣는다. 그사이 창이 닫혔으면 엔진이 거절하고, 그 거절은 버린다
   */
  private syncTimers(): void {
    const timers = this.kit.timers;
    if (!timers) return;
    const open = this.frozen ? [] : timers(this.state);
    const keys = new Set(open.map((t) => t.key));
    for (const [key, cancel] of this.windowTimers)
      if (!keys.has(key)) {
        cancel();
        this.windowTimers.delete(key);
      }
    for (const timer of open) {
      if (this.windowTimers.has(timer.key)) continue;
      this.windowTimers.set(
        timer.key,
        this.clock.after(timer.ms, () => {
          this.windowTimers.delete(timer.key);
          if (this.frozen) return;
          const fired =
            "later" in timer
              ? timer.later(this.state)
              : { seat: timer.seat, action: timer.action };
          if (fired) this.insert(fired.seat, fired.action, "clock");
        }),
      );
    }
  }

  /**
   * 대국을 돌리는 기기가 넣는 행동(창 시간 끝 `clock`, 컴퓨터 차례 밖 반응 `react`, 다시 섞기 `auto`).
   * 멘탈 포커(`prepare`)면 사람·컴퓨터 행동과 같은 줄을 타서 카드를 여는 준비와 차례가 섞이지 않는다.
   * 시간 끝을 엔진이 거절하면(그사이 창이 바뀌었다) 창 시계를 다시 맞춘다(안전장치: 남은 창이 다음 걸음까지 안 재지는 일)
   */
  private insert(
    seat: number,
    action: ActionT,
    who: "clock" | "react" | "auto" | "host",
  ): Promise<void> | null {
    if (this.options.prepare) return this.enqueue(seat, action, who);
    const result = this.apply(seat, action, who === "react");
    if (result.ok) this.runBots();
    else if (who === "clock") this.syncTimers();
    return null;
  }

  /**
   * 방장 기기가 정해 넣는 행동(실시간 청구 발표를 엔진에 넣기). 사람 행동(`submitAs`)과 달리 그 자리의 앞 행동을
   * 준비 중이거나 화면을 미뤄 두었어도 거절하지 않고 준비 줄 끝에 세운다(발표한 외침이 사라지지 않게).
   * 줄에 세웠으면 그 행동을 처리한 뒤 풀리는 약속을 돌려준다(판 끝 기록을 공개하기 전에 기다린다). 바로 넣었거나, 대국이
   * 멈춰 끝낼 때까지 두었으면 null
   */
  submitHost(seat: number, action: ActionT): Promise<void> | null {
    if (this.disposed) return null;
    if (this.haltedReason && !this.ended) {
      this.hostWaiting.add({ seat, action, landed: () => {} });
      this.landIfOver();
      return null;
    }
    if (this.ended || !this.options.prepare) {
      // 게임을 끝낸 뒤(`end`)에 닿은 발표도 기록에 남긴다(엔진은 끝난 판의 청구 묶음을 아무 일 없이 받는다)
      if (this.apply(seat, action).ok) this.runBots();
      return null;
    }
    return new Promise((resolve) => {
      const waiting = { seat, action, landed: resolve };
      this.hostWaiting.add(waiting);
      const settle = () => {
        // 멈춘 대국은 넣지 않고 둔다
        if (this.haltedReason === null) this.hostWaiting.delete(waiting);
        resolve();
      };
      void this.enqueue(seat, action, "host", () =>
        this.hostWaiting.delete(waiting),
      ).then(settle, settle);
    });
  }

  /**
   * 준비 줄에서 기다리거나 대국이 멈춰 넣지 않은 `submitHost` 행동(차례대로). 기록에 넣기 바로 전에 뺀다: 저장본이 같은
   * 행동을 여기와 기록 둘 다에 담으면 되살릴 때 두 번 들어간다
   */
  private readonly hostWaiting = new Set<{
    seat: number;
    action: ActionT;
    landed: () => void;
  }>();

  /**
   * 기다리던 `submitHost` 행동을 모두 기록에 넣는다. 끝난 대국에만 부른다. `apply`가 다시 이것을 부를 수 있어 사본을 돌지
   * 않는다(안쪽에서 넣은 것을 또 넣지 않게)
   */
  private landWaiting(): void {
    for (const waiting of this.hostWaiting) {
      this.hostWaiting.delete(waiting);
      this.apply(waiting.seat, waiting.action);
      waiting.landed();
    }
  }

  /** 멈춘 대국의 게임이 이미 끝났으면 `end`가 오지 않으므로 바로 넣는다 */
  private landIfOver(): void {
    if (this.kit.isOver(this.kit.viewOf(this.state, this.seat)))
      this.landWaiting();
  }

  /** 대국을 돌리는 기기가 바로 넣는 행동(`kit.autoAction`, 원카드 다시 섞기) */
  private runAuto(): void {
    if (this.frozen) return;
    for (let guard = 0; guard < 100; guard++) {
      const next = this.dueAuto();
      if (!next) return;
      if (this.options.prepare) {
        // 줄을 타면 넣은 뒤 `apply`가 다시 부른다. 같은 행동을 두 번 줄 세우지 않는다
        if (this.autoQueued) return;
        this.autoQueued = true;
        this.enqueue(next.seat, next.action, "auto");
        return;
      }
      if (!this.apply(next.seat, next.action).ok) return;
    }
  }

  /** 다시 섞기를 준비 줄에 세웠다(넣거나 거절되면 푼다) */
  private autoQueued = false;

  /** 컴퓨터 자리마다 차례 밖 반응(`bot.react`)을 물어 걸어 둔다 */
  private scheduleReactions(events: Event[]): void {
    const react = this.bot.react;
    if (!react || this.frozen) return;
    const n = this.kit.playerCount(this.rules);
    for (let seat = 0; seat < n; seat++) {
      // 처음부터 컴퓨터인 자리만 반응한다. 끊긴 사람 대신 두는 컴퓨터는 차례 수만 둔다: 사람 자리의 외침은
      // 그 사람의 청구로만 들어와야 참가자가 판 끝에 방장이 지어낸 외침을 가려낼 수 있다(원카드, docs/42 16절)
      if (!this.isComputer(seat)) continue;
      const plan = react.call(
        this.bot,
        this.kit.viewOf(this.state, seat),
        events,
        this.reactRng,
      );
      if (!plan) continue;
      // 새 계획을 주면 걸어 둔 앞 계획은 버린다(컴퓨터는 걸음마다 사건을 듣고 새로 볼 것만 계획한다).
      this.reactions.get(seat)?.();
      this.reactions.set(
        seat,
        this.clock.after(Math.max(0, plan.delayMs), () => {
          this.reactions.delete(seat);
          if (this.frozen || !this.isBot(seat)) return;
          // 멘탈 포커 판은 자리 표를 바꾼 화면으로 다시 본다(못 바꾸면 엔진 화면 그대로)
          const raw = this.kit.viewOf(this.state, seat);
          const action = plan.recheck
            ? plan.recheck(this.options.revealView?.(seat, raw) ?? raw)
            : plan.action;
          if (action) this.insert(seat, action, "react");
        }),
      );
    }
  }

  /** 컴퓨터가 워커에서 수를 세는 중인가 */
  get botThinking(): boolean {
    return this.thinking !== null;
  }

  /** 세는 중인 컴퓨터 수를 버린다(늦게 와도 쓰지 않는다) */
  private stopThinking(): void {
    if (!this.thinking) return;
    this.thinking.abort.abort();
    this.thinking = null;
    this.thinkTicket++;
  }

  /**
   * 게임을 중간에 끝낸다(`kit.retireAction`). 준비 중인 행동(멘탈 포커로 카드를 기다리는 것)을 기다리지 않는다.
   * 끊긴 사람을 더 기다리지 않기로 했을 때 쓴다
   */
  end(): SubmitResult {
    if (this.ended) return { ok: false, error: "이미 끝냈어요." };
    this.ending = true;
    let result: SubmitResult;
    try {
      result = this.apply(this.seat, this.kit.retireAction);
      if (!result.ok) return result;
      this.ended = true;
      this.haltedReason = QUIT_STATUS;
      this.stopThinking();
      this.clearTimers();
      for (const seat of [...this.held.keys()]) this.deliver(seat);
      // 이미 발표한 것은 기록에 남긴다. 줄과 함께 버리면 참가자가 「발표한 청구 묶음이 기록에서 빠졌다」로 방장을 짚는다
      this.landWaiting();
    } finally {
      this.ending = false;
    }
    for (const l of this.appliedListeners) l();
    // 준비하던 다른 사람의 행동은 버렸다고 바로 답한다. 답이 없으면 그 사람 기기는 방장이 행동을 삼켰다고 본다
    const dropped = [...this.preparing.keys()].filter((s) => s !== this.seat);
    this.preparing.clear();
    for (const seat of dropped) this.options.onLateError?.(seat, QUIT_STATUS);
    return result;
  }

  get halted(): string | null {
    return this.haltedReason;
  }

  /** 화면 하나를 그 자리에 보낸다. 미룬 것이 있으면 뒤에 줄 세운다 */
  private hold(seat: number, snapshot: Snapshot<View, Event>): void {
    const queue = this.held.get(seat) ?? [];
    queue.push(snapshot);
    this.held.set(seat, queue);
    this.deliver(seat);
  }

  private deliver(seat: number): void {
    const queue = this.held.get(seat);
    if (!queue) return;
    while (queue.length > 0) {
      const next = queue[0] as Snapshot<View, Event>;
      let view = this.options.revealView
        ? this.options.revealView(seat, next.view)
        : next.view;
      if (view === null) {
        // 끝낸 게임은 더 열 카드가 없으므로 가린 채 보낸다.
        if (!this.ended) return;
        view = this.options.maskView?.(seat, next.view) ?? next.view;
      }
      queue.shift();
      this.shown.set(seat, view);
      const snapshot = { view, events: next.events };
      const set = this.listeners.get(seat);
      if (set && set.size > 0) for (const l of set) l(snapshot);
      else if (seat === this.seat) this.pending.push(snapshot);
    }
    this.held.delete(seat);
    if (seat === this.seat) this.unseen = null;
  }

  /** 지금까지 쌓인 진행을 넘겨 준다. 구독을 시작할 때 처음 한 번 부른다 */
  drain(): Snapshot<View, Event>[] {
    return this.pending.splice(0);
  }

  submit(action: ActionT): SubmitResult {
    return this.submitAs(this.seat, action);
  }

  /** 다른 사람 자리의 행동(온라인 대전에서 참가자가 보낸 것) */
  submitAs(seat: number, action: ActionT): SubmitResult {
    if (!this.humans.has(seat))
      return { ok: false, error: "사람 자리가 아니에요." };
    if (this.haltedReason) return { ok: false, error: this.haltedReason };
    if (this.options.prepare) {
      // 앞 행동을 준비하는 동안 같은 자리의 행동은 받지 않는다(두 번 누르면 헛다리 뒤 두 번째 지목이 들어간다).
      if (this.preparing.has(seat))
        return {
          ok: false,
          error: "앞 행동을 처리하는 중이에요.",
          why: "busy",
        };
      // 아직 보여 주지 못한 화면이 있으면(멘탈 포커로 섞고 나누는 중) 지난 화면을 보고 한 행동이다. 이 기기의 자리만
      // 그렇다: 참가자 자리의 화면은 카드를 열지 않은 채 바로 보낸다(`revealView`).
      if (this.held.has(seat))
        return { ok: false, error: "섞고 나누는 중이에요." };
      this.enqueue(seat, action, false);
      return { ok: true };
    }
    const first = this.firstFor(seat, action);
    if (first) this.apply(first.seat, first.action);
    const result = this.apply(seat, action, false, seat !== this.seat);
    if (!result.ok) {
      if (first) this.runBots();
      return result;
    }
    this.runBots();
    return { ok: true };
  }

  /** 이 차례 행동보다 먼저 넣을 행동(`kit.settleFirst`). 차례 밖 행동에는 없다 */
  private firstFor(
    seat: number,
    action: ActionT,
  ): { seat: number; action: ActionT } | null {
    const first = this.kit.settleFirst?.(this.state, seat);
    if (!first) return null;
    const view = this.kit.viewOf(this.state, seat);
    return this.kit.offTurn?.(view, action) ? null : first;
  }

  /** 지금 다시 섞어야 하면 그 행동(`kit.autoAction`) */
  private dueAuto(): { seat: number; action: ActionT } | null {
    const seed = (this.seed ^ Math.imul(this.log.length + 1, 0x9e3779b1)) >>> 0;
    return this.kit.autoAction?.(this.state, seed) ?? null;
  }

  /**
   * 준비 줄에서 이 행동의 차례가 왔을 때 먼저 끝나야 하는 것을 넣는다: 모으던 외침과 다시 섞기. 다시 섞기가 줄 뒤에 서
   * 있으면 이 행동은 「다시 섞기를 기다리는 중」으로 거절된다
   */
  private async settle(seat: number, action: ActionT): Promise<void> {
    for (;;) {
      if (this.frozen) return;
      const first = this.firstFor(seat, action);
      const next = first ?? this.dueAuto();
      if (!next) return;
      const length = this.log.length;
      await this.process(next.seat, next.action, first ? "clock" : "auto");
      if (this.log.length === length) return;
    }
  }

  /** 이 자리의 바로 이 행동을 이미 준비하는 중인가(끊겼다 이어진 참가자가 한 번 더 보냈다) */
  isPreparing(seat: number, action: ActionT): boolean {
    return this.preparing.get(seat) === JSON.stringify(action);
  }

  sending(): ActionT | null {
    const action = this.preparing.get(this.seat);
    return action === undefined ? this.unseen : (JSON.parse(action) as ActionT);
  }

  /** 기다리던 까닭이 바뀌었다: 넣지 않고 둔 행동을 넣어도 되는지 다시 본다 */
  recheck(): void {
    this.parked?.again();
  }

  /** 새로고침 전에 넣지 않고 기다리던 이 기기 사람의 행동을 다시 넣는다. `refresh`보다 먼저 부른다 */
  resumeParked(): void {
    const { parked } = this.options.resume ?? {};
    if (!parked || this.haltedReason) return;
    void this.enqueue(this.seat, parked.action, false);
    this.preparing.set(this.seat, JSON.stringify(parked.picked));
  }

  /** 넣어도 될 때까지, 또는 대국을 끝내거나 멈출 때까지 기다린다 */
  private async untilReady(seat: number, action: ActionT): Promise<void> {
    const waits = () =>
      this.haltedReason === null &&
      this.options.waits?.(this.state, seat, action) === true;
    while (waits())
      await new Promise<void>((again) => {
        this.parked = { seat, action, again };
        if (seat === this.seat) this.options.onWait?.();
      });
  }

  /**
   * 새로고침 전에 준비하던 행동을 맨 먼저 다시 준비한다. 멘탈 포커 판에서 이 걸음으로 더미를 열거나 판을 끝낸다고 약속하고
   * 남의 열쇠를 받았으면 다른 걸음을 먼저 넣을 수 없다(`KitHostTable.promised`). `refresh`보다 먼저 부른다. 다시 섞기는
   * 대국을 되살리며 이미 맨 앞에 섰다. 방장 기기가 넣던 것(`host`)은 `waiting`에 있으니 부른 쪽이 먼저 넣는다(false)
   */
  resumePrepared(seat: number, action: ActionT): boolean {
    const { preparing } = this.options.resume ?? {};
    if (!preparing) return true;
    const { who, rng } = preparing;
    if (who === "host") return false;
    if (who === "auto") return true;
    if (who === true) {
      this.chosenFrom = this.rng.seed;
      this.rng.seed = rng;
      this.botBusy = true;
    }
    this.enqueue(seat, action, who);
    return true;
  }

  /** 준비가 필요한 행동을 차례로 처리한다. 돌려준 약속은 이 행동을 처리하면(넣거나 버리면) 풀린다 */
  private enqueue(
    seat: number,
    action: ActionT,
    who: Who,
    beforeApply?: () => void,
  ): Promise<void> {
    const debug = fairDebug();
    debug("줄 섬", seat, JSON.stringify(action));
    const rng = this.rng.seed;
    const turnAction = who === true || who === false;
    if (who === false) this.preparing.set(seat, JSON.stringify(action));
    const chosenAt = this.log.length;
    this.work = this.work.then(async () => {
      if (turnAction) await this.settle(seat, action);
      if (who === true && this.log.length !== chosenAt && !this.haltedReason) {
        // 줄을 기다리는 사이 판이 바뀌었으면 다시 고른다. 참가자는 기록에 들어간 때의 판으로 컴퓨터 수를 다시 계산한다.
        if (this.chosenFrom !== null) this.rng.seed = this.chosenFrom;
        this.chosenFrom = null;
        this.botBusy = false;
        this.runBots();
        return;
      }
      await this.process(seat, action, who, rng, beforeApply);
    });
    return this.work;
  }

  /** 준비 줄의 행동 하나를 준비해 넣는다 */
  private async process(
    seat: number,
    queued: ActionT,
    who: Who,
    rng = this.rng.seed,
    beforeApply?: () => void,
  ): Promise<void> {
    // 시간패·창 시간 끝(`clock`)과 다시 섞기(`auto`)는 사람 자리 행동도 컴퓨터 수도 아니다(기록에 bot 표시 없이 남긴다).
    // 컴퓨터 차례 밖 반응(`react`)은 bot 표시로 남기지만 차례 수 진행(`botBusy`)과는 상관없다.
    const bot = who === true;
    const react = who === "react";
    const auto = who === "auto";
    const byClock = who === "clock" || who === "host" || react || auto;
    // 다른 기기가 보낸 행동은 모양이 틀릴 수 있다. 준비하다 던진 예외도 거절로 답해 뒤 행동을 이어 처리한다.
    const sent = who === false && seat !== this.seat;
    const prepare = this.options.prepare as NonNullable<
      LocalMatchOptions<Rules, State, View, ActionT, Event, Extra>["prepare"]
    >;
    const debug = fairDebug();
    if (this.haltedReason) {
      if (!byClock) this.preparing.delete(seat);
      if (auto) this.autoQueued = false;
      return;
    }
    // 차례 밖 반응·창 시간 끝은 줄을 기다리는 사이 대국이 멈추거나 끝났으면 넣지 않는다.
    if (byClock && who !== "host" && this.frozen) {
      if (auto) this.autoQueued = false;
      return;
    }
    // 줄에 선 다시 섞기는 앞 행동이 먼저 했을 수 있다(`settle`).
    const due = auto ? this.dueAuto() : null;
    if (auto && !due) {
      this.autoQueued = false;
      return;
    }
    const action = due?.action ?? queued;
    debug("준비 시작", seat);
    this.readying = { who, rng };
    let prepared = await prepare(this.state, seat, action).catch(
      (e): Awaited<ReturnType<typeof prepare>> => {
        if (!sent) throw e;
        return { ok: false, error: UNREADABLE_ACTION };
      },
    );
    this.readying = null;
    if (prepared.ok) await this.untilReady(seat, prepared.action);
    // 넣기 바로 전에 지운다. 기록에 든 뒤 남기는 것에는 없다.
    if (this.parked) {
      this.parked = null;
      if (this.haltedReason) prepared = { ok: false, error: this.haltedReason };
    }
    debug("준비 끝", seat, JSON.stringify(prepared).slice(0, 200));
    if (auto) this.autoQueued = false;
    // 준비하는 사이 멈췄으면 `hostWaiting`에 남겨 둔다
    if (this.ended || (who === "host" && this.haltedReason !== null)) {
      if (!byClock) this.preparing.delete(seat);
      return;
    }
    beforeApply?.();
    const { chosenFrom } = this;
    if (bot) this.chosenFrom = null;
    const mine = who === false && seat === this.seat;
    // 새 화면을 보이면 `deliver`가 지운다.
    if (mine) this.unseen = this.sending();
    const result = prepared.ok
      ? this.apply(seat, prepared.action, bot || react, sent)
      : prepared;
    // 거절된 수는 기록에 없으니, 다시 고를 때도 그 수를 고르기 전의 난수에서 시작한다.
    if (bot && !result.ok && chosenFrom !== null) this.rng.seed = chosenFrom;
    if (mine && !result.ok) this.unseen = null;
    debug("적용", seat, JSON.stringify(result).slice(0, 200));
    if (!bot && !byClock) this.preparing.delete(seat);
    if (bot) this.botBusy = false;
    if (!result.ok) {
      // 시간패가 늦게 처리돼 창이 이미 닫혔으면 그냥 버린다(그 자리 사람에게 거절을 보내지 않는다).
      // 창 시간 끝이 거절됐으면 창 시계를 다시 맞춘다(남은 창이 다음 걸음까지 안 재지지 않게).
      if (who === "clock") this.syncTimers();
      if (byClock) return;
      this.options.onLateError?.(
        seat,
        result.error,
        "why" in result ? result.why : undefined,
      );
      // 컴퓨터 행동이 거절되면 같은 생각을 되풀이하지 않게 멈춘다(다음 `refresh`에 다시 생각한다).
      if (bot) return;
    }
    this.runBots();
  }

  subscribe(listener: (snapshot: Snapshot<View, Event>) => void): () => void {
    return this.subscribeSeat(this.seat, listener);
  }

  /** 그 자리에서 보이는 정보로 스냅숏을 받는다 */
  subscribeSeat(
    seat: number,
    listener: (snapshot: Snapshot<View, Event>) => void,
  ): () => void {
    const set = this.listeners.get(seat) ?? new Set();
    set.add(listener);
    this.listeners.set(seat, set);
    return () => set.delete(listener);
  }

  /** 연결이 끊긴 사람 자리를 봇이 대신 두게 하거나(`true`) 다시 사람에게 돌려준다 */
  setStandIn(seat: number, standIn: boolean): void {
    if (standIn) this.standIns.add(seat);
    else this.standIns.delete(seat);
    this.runBots();
  }

  save(): SavedMatch<Rules, ActionT, Extra> {
    return {
      version: 1,
      rules: this.rules,
      seed: this.seed,
      humanSeat: this.seat,
      ...(this.presetDeal ? { presetDeal: this.presetDeal } : {}),
      log: [...this.log],
      reactRng: this.reactRng.seed,
    };
  }

  /** 방장 새로고침에 대비해 남길 진행 */
  resumeState(): ResumeState<State, ActionT> {
    const picked = this.sending();
    const behind = this.behind();
    return {
      state: this.state,
      log: [...this.log],
      rng: this.appliedRng,
      reactRng: this.reactRng.seed,
      ...(this.ended ? { ended: true as const } : {}),
      ...(this.hostWaiting.size > 0
        ? { waiting: [...this.hostWaiting].map((w) => w.action) }
        : {}),
      ...(this.readying && !this.ended ? { preparing: this.readying } : {}),
      ...(this.parked?.seat === this.seat && !this.ended && picked
        ? { parked: { action: this.parked.action, picked } }
        : {}),
      ...(behind ? { behind } : {}),
    };
  }

  /** 판 끝 검증용 행동 기록 */
  actionLog(): KitLoggedAction<ActionT>[] {
    return [...this.log];
  }

  /** 상태 전체(JSON). 테스트와 디버깅용 */
  serialize(): string {
    return JSON.stringify(this.state);
  }

  /** 엔진 한 걸음. 다른 기기가 보낸 행동(`sent`)을 엔진이 읽지 못하면 거절한다(그 밖의 예외는 우리 잘못이라 던진다) */
  private stepWith(
    seat: number,
    action: ActionT,
    sent: boolean,
  ): StepOutcome<State, Event> {
    try {
      return this.stepper(this.state, seat, action);
    } catch (e) {
      if (!sent) throw e;
      return { ok: false, error: UNREADABLE_ACTION };
    }
  }

  private apply(
    seat: number,
    raw: ActionT,
    bot = false,
    sent = false,
  ): SubmitResult {
    // 개인 시간: 이 수에 쓴 시간을 싣는다(대국을 돌리는 이 기기가 잰다. 참가자가 보낸 값은 덮어쓴다).
    // 시간 규칙이 없는 판은 싣지 않아 예전 기록과 같다.
    const timing = this.kit.timing;
    const before = timing?.turn(this.state);
    let spent = this.clock.now() - this.turnSince;
    // 컴퓨터 자리(사람 대신이 아니라 처음부터 컴퓨터)는 쓴 시간을 남은 시간 안으로 적는다. 워커에서 세는 동안
    // 시계는 가지만, 느린 폰에서 계산이 길어져도 컴퓨터가 시간패로 지지 않는다(2026-11-03 헤드쿼터 검토 ③).
    // 끊긴 사람을 대신 두는 자리는 그 사람의 시계라 그대로 잰다.
    if (bot && before && this.isComputer(seat))
      spent = Math.min(spent, Math.max(0, before.left - 1));
    const action = timing && before ? timing.stamp(raw, spent) : raw;
    const result = this.stepWith(seat, action, sent);
    if (!result.ok) return result;
    this.state = result.state;
    // 컴퓨터가 지난 판을 보고 세던 수는 버린다(사람이 기권·무승부 제안을 했거나 시간패). 부른 쪽이 다시 깨운다.
    this.stopThinking();
    this.log.push(bot ? { seat, action, bot: true } : { seat, action });
    this.appliedRng = this.chosenFrom ?? this.rng.seed;
    if (timing) {
      // 같은 사람의 시계가 계속 가고 그 차례를 끝내지 않는 행동이면 이어 잰다.
      const after = timing.turn(this.state);
      const keep =
        !!before &&
        !!after &&
        before.seat === after.seat &&
        (timing.keepsTurn?.(raw) ?? false);
      this.armClock(keep);
    }
    // 멘탈 포커는 이 걸음의 사건으로 섞기·나눠 주기를 이어 간다(화면을 보내기 전에).
    this.options.afterStep?.(this.state, result.events);
    const seats = new Set([...this.listeners.keys(), this.seat]);
    for (const listenerSeat of seats) {
      if (
        listenerSeat !== this.seat &&
        (this.listeners.get(listenerSeat)?.size ?? 0) === 0
      )
        continue;
      this.hold(listenerSeat, {
        view: this.kit.viewOf(this.state, listenerSeat),
        events: result.events,
      });
    }
    // 이 걸음의 판을 먼저 남기고(ClaimHub), 차례 밖 반응을 묻고(이 걸음 사건 그대로), 창 시계를 맞춘 뒤,
    // 바로 넣을 행동(다시 섞기)을 넣는다. 다시 섞기는 걸음을 하나 더 두므로 판 남기기가 걸음 순서와 맞는다.
    if (!this.ending) {
      // 멈추기 전에 준비를 마친 수가 게임을 끝냈을 수 있다
      if (this.haltedReason !== null) this.landIfOver();
      for (const l of this.appliedListeners) l();
    }
    this.scheduleReactions(result.events);
    this.syncTimers();
    this.runAuto();
    return { ok: true };
  }

  private readonly appliedListeners = new Set<() => void>();
  /** 끝내는 중이다. 기다리던 행동까지 넣은 뒤 한 번 알린다: 알림을 들은 방장이 바로 판 끝 기록을 공개한다 */
  private ending = false;

  /**
   * 엔진 걸음이 기록에 들어가고 모든 자리에 화면을 보낸 뒤에 부른다. 실시간 청구가 판 번호마다 판을 남기고(`ClaimHub`),
   * 방장이 마지막 화면 뒤에 판 끝 기록을 공개하는 것(`HostRoom.watchEnd`)이 이 차례에 기댄다. 끄는 함수를 돌려준다
   */
  onApplied(listener: () => void): () => void {
    this.appliedListeners.add(listener);
    return () => this.appliedListeners.delete(listener);
  }

  /** 처음부터 컴퓨터가 앉은 자리(끊긴 사람을 대신 두는 자리는 아니다) */
  private isComputer(seat: number): boolean {
    return !this.humans.has(seat);
  }

  private isBot(seat: number): boolean {
    return !this.humans.has(seat) || this.standIns.has(seat);
  }

  /** 사람 차례가 올 때까지 봇을 돌린다. */
  private runBots(): void {
    if (this.pace) {
      this.scheduleBot();
      return;
    }
    for (let guard = 0; guard < 10_000; guard++) {
      if (!this.stepBot()) return;
    }
  }

  private scheduleBot(): void {
    if (this.botScheduled || !this.pace) return;
    this.botScheduled = true;
    this.pace(() => {
      this.botScheduled = false;
      if (this.stepBot()) this.scheduleBot();
    });
  }

  /** 봇 한 수. 둘 봇이 없으면 `false`(워커에서 세기 시작했을 때도. 답이 오면 다시 깨운다) */
  private stepBot(): boolean {
    if (this.haltedReason || this.botBusy || this.thinking || this.disposed)
      return false;
    const pending = this.options.pendingSeats
      ? this.options.pendingSeats(this.state)
      : this.kit.pendingSeats(this.state);
    const seat = pending.find((s) => this.isBot(s));
    if (seat === undefined) return false;
    const raw = this.kit.viewOf(this.state, seat);
    const view = this.options.revealView
      ? this.options.revealView(seat, raw)
      : raw;
    // 멘탈 포커: 아직 카드를 열지 못했으면 열 때까지 기다린다(`refresh`).
    if (view === null) return false;
    if (this.kit.botCanAct && !this.kit.botCanAct(view)) return false;
    if (this.options.runBot) {
      this.thinkOffThread(this.options.runBot, seat, view);
      return false;
    }
    const before = this.rng.seed;
    return this.playBot(seat, view, this.bot.decide(view, this.rng), before);
  }

  /**
   * 워커에서 컴퓨터 수를 센다. 난수는 답이 온 뒤에야 이어 쓴다(버린 답의 난수는 쓰지 않아,
   * 실제로 둔 컴퓨터 수마다 한 번씩 난수가 나아간다. 같은 스레드에서 셀 때와 같다)
   */
  private thinkOffThread(
    runBot: BotRunner<View, ActionT>,
    seat: number,
    view: View,
  ): void {
    const ticket = ++this.thinkTicket;
    const abort = new AbortController();
    this.thinking = { ticket, abort };
    const state = this.state;
    runBot(view, { seed: this.rng.seed }, abort.signal).then(
      ({ action, rng }) => {
        if (this.thinking?.ticket !== ticket) return;
        this.thinking = null;
        // 세는 사이 판이 바뀌었거나(멘탈 포커 증명 반영 등) 사람이 돌아왔으면 지금 판으로 다시 센다.
        if (this.state !== state || !this.isBot(seat)) {
          this.runBots();
          return;
        }
        const before = this.rng.seed;
        this.rng.seed = rng.seed;
        if (this.playBot(seat, view, action, before)) this.runBots();
      },
      (err: unknown) => {
        if (this.thinking?.ticket !== ticket) return;
        this.thinking = null;
        // 워커 계산이 실패하면(새로 배포된 뒤 열어 둔 탭이 옛 봇 묶음을 못 불러오는 경우 등) 이 스레드의 봇으로
        // 같은 판을 이어 센다. 멈추면 혼자 하기는 다시 깨워 줄 곳이 없어 판이 영영 서 있었다(2026-11-03 PR #27 검토).
        // 같은 view·같은 난수라 워커가 냈을 수와 같다
        console.error("컴퓨터 계산 실패, 이 화면에서 이어 센다", err);
        if (this.state !== state || !this.isBot(seat)) {
          this.runBots();
          return;
        }
        const before = this.rng.seed;
        const action = this.bot.decide(view, this.rng);
        if (this.playBot(seat, view, action, before)) this.runBots();
      },
    );
  }

  /** 고른 컴퓨터 수를 둔다. 이어서 다음 봇을 돌릴 수 있으면 `true`. `before`는 고르기 전의 난수 */
  private playBot(
    seat: number,
    view: View,
    decided: ActionT,
    before: number,
  ): boolean {
    const action = this.kit.annotateBotAction
      ? this.kit.annotateBotAction(view, decided)
      : decided;
    if (this.options.prepare) {
      this.botBusy = true;
      this.chosenFrom = before;
      this.enqueue(seat, action, true);
      return false;
    }
    const first = this.firstFor(seat, action);
    if (first) {
      // 먼저 넣은 뒤의 판을 보고 다시 고른다.
      this.rng.seed = before;
      return this.apply(first.seat, first.action).ok;
    }
    const result = this.apply(seat, action, true);
    if (!result.ok)
      throw new Error(`봇(${seat})이 잘못된 행동을 했다: ${result.error}`);
    return true;
  }
}
