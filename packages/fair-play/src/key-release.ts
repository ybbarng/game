/*
 * 참가자 기기가 방장의 화면을 믿고 낸 열쇠를 적어 둔다.
 *
 * 판이 끝났다거나 누가 바닥 카드를 가져갔다는 것은 방장이 보낸 화면으로만 안다. 그 화면이 거짓이면 내 열쇠가 먼저
 * 나간다. 그래서 열쇠를 내기 전에 그때 믿은 화면을 원본(자리 표 그대로)으로 남기고, 게임 끝에 진짜 카드로 다시 계산한
 * 진행에 정말 있던 화면인지 본다. 새로고침해도 남도록 부르는 쪽이 저장한다(`onAdd`).
 */

import type { Incident } from "./coordinator";

/** 열쇠를 낸 일 하나 */
export interface KeyRelease {
  /** 열쇠를 낸 판(한 게임이 한 판인 원카드는 그때의 덱 조각 수) */
  round: number;
  /** 그때 믿은 방장 화면(원본, JSON) */
  view: string;
  /** 그 판의 열쇠를 모두 냈다(아니면 바닥 카드·넘긴 카드처럼 그 화면이 말한 몇 장만) */
  all: boolean;
  /** 그때 방장이 한 약속. 화면이 판 끝이라 냈으면 없다 */
  end?: EndPromise;
  /** 약속한 방장의 연결 */
  host?: string;
  /** 믿은 화면이 몇 번째 걸음의 것인지(`HeardSteps.at`) */
  step?: number;
  /** 그 뒤에 방장이 그 앞으로 돌아갔다(`KeyReleases.returned`). 기록과 달라도 누구 탓인지 모른다 */
  undone?: true;
}

/** 되돌려진 화면이나 물음이 끝난 기록과 다르다. 누가 다르게 했는지는 모른다 */
export const UNDONE_DIFFERS =
  "방장과 다시 이어진 뒤의 진행이 그 앞에서 본 것과 달라요.";

/** 연결이 끊기지도 바뀌지도 않은 방장이, 자기가 알린 걸음을 다르게 다시 보냈다 */
export const HOST_CHANGED_STEPS =
  "방장 기기가 앞서 알린 진행과 다른 진행을 보냈어요.";

/** 이 까닭을 찾은 기기는 멈춰, 열쇠도 답도 더 내지 않는다(`UndoneWatch`) */
export const sealsDevice = (reason: string | undefined): boolean =>
  reason === UNDONE_DIFFERS || reason === HOST_CHANGED_STEPS;

/** 그때(`then`)와 지금의 방장 연결이 다르다. 방장이 새로고침하면 연결이 바뀐다 */
export const hostChanged = (
  then: string | null | undefined,
  now: string | null,
): boolean => (then ?? null) !== now;

/**
 * 판이 끝나는 걸음 전에 열쇠를 모두 여는 게임(나이롱뽕·원카드)에서 방장이 열쇠를 달라며 하는 약속: 기록 `at`번째(0부터)에
 * 이 자리가 이 행동을 하고, 그 걸음으로 판이 끝난다. 열쇠를 받은 뒤 다른 수를 두면 남의 패를 보고 둔 것이라, 게임 끝에
 * 약속대로 했는지 본다. 게임을 그만두는 것은 괜찮다(결과가 없다)
 */
export type EndPromise = StepPromise;

/** 기록 `at`번째(0부터)에 이 자리가 이 행동을 한다는 방장의 약속 */
export interface StepPromise {
  at: number;
  seat: number;
  action: unknown;
}

/** 방장이 더미 카드를 열라고 한 일 하나 */
export interface DeckOpening {
  round: number;
  /** 그 카드를 쓴다고 한 걸음 */
  by: StepPromise;
  /** 그 말을 받은 순간의 방장 화면(원본, JSON). 어느 화면에서 연 것인지 모르면 없다 */
  view?: string;
  host?: string;
  undone?: true;
}

/**
 * 약속한 행동의 크기(JSON 글자 수). 가장 긴 것은 원카드의 외침 묶음으로, 다섯 명이 네 번씩 외쳐도 3,000자가 안 된다. 받은
 * 약속은 게임 끝까지 탭에 남긴다
 */
const MAX_ACTION_CHARS = 15_000;

/** 받은 약속의 모양이 맞나 */
export function isStepPromise(value: unknown): value is StepPromise {
  if (typeof value !== "object" || value === null) return false;
  const { at, seat, action } = value as Partial<StepPromise>;
  return (
    Number.isInteger(at) &&
    Number.isInteger(seat) &&
    typeof action === "object" &&
    action !== null &&
    JSON.stringify(action).length <= MAX_ACTION_CHARS
  );
}

/** 받은 약속에서 쓰는 세 칸만 새로 옮긴다. 모양이 틀리면 null */
export function readStepPromise(value: unknown): StepPromise | null {
  if (!isStepPromise(value)) return null;
  const { at, seat, action } = value;
  return { at, seat, action };
}

/** 방장이 더미를 열며 한 약속과 기록이 다르다(화투·원카드) */
export const DECK_STEP_CHANGED =
  "방장이 더미 카드를 연 뒤에 다른 행동으로 바꿨어요.";

/** 방장이 약속 없이 더미를 열었다(예전 화면) */
export const DECK_STEP_UNKNOWN =
  "방장이 더미를 열 때 어떤 행동에 쓰는지 알리지 않아, 그대로 했는지 확인하지 못했어요.";

/** 방장이 끝날 수 없는 판의 열쇠를 모두 달라고 했다 */
export const ASKED_TOO_EARLY =
  "방장이 판이 끝나기 전에 모든 카드를 열어 달라고 했어요.";

/** 한 판에 약속은 하나다. 열쇠를 받은 뒤 약속을 바꾸면 남의 패를 보고 고른 것이다 */
export const PROMISE_CHANGED =
  "방장이 판을 끝내겠다고 한 행동을 다른 행동으로 바꿨어요.";

/** 열쇠를 다 받은 뒤 그 판을 약속대로 끝내지 않았다 */
export const NOT_ENDED =
  "방장이 모두의 카드를 열어 달라고 한 뒤 판을 끝내지 않았어요.";

/** 약속한 자리가 나인데 나는 그 행동을 보낸 적이 없다 */
export const PROMISE_NOT_MINE =
  "방장이 내가 하지 않은 행동으로 판이 끝난다고 했어요.";

/** 약속한 행동이 진짜 카드로는 규칙에 맞지 않는다. 그 행동을 보낸 기기 탓이다(방장이 본다) */
export const promiseBroken = (seat: number): Incident => ({
  seat,
  reason: "판을 끝낸다고 한 행동이 진짜 카드로는 규칙에 맞지 않아요.",
});

/**
 * 판이 끝나는 걸음 전에 열쇠를 모두 달라는 방장의 요청(`all`, 나이롱뽕·원카드). 마지막 화면에서 다음 한 걸음으로 판이
 * 끝날 수 있을 때만 따르고, 아니면 다음 화면까지 기다렸다가 그래도 끝날 수 없으면 알린다. 약속이 앞서 받은 것과 다르거나
 * 내가 하지 않은 행동을 내 것이라고 해도 따르지 않고 알린다.
 *
 * 다시 연결하며 받은 지난 요청(`relayed`)은 끊기기 전 화면으로 보지 않고 지금 화면을 기다린다. 약속한 방장은 그 걸음에서
 * 기다리고 있으니 그대로 본다. 판이 끝난 화면을 보면 요청 없이도 모두 낸다.
 *
 * 약속을 싣지 않은 요청은 따르지 않는다. 약속이 생기기 전에 연 탭의 정직한 방장이면 알리지 않고, 새로고침해야 한다고 보인다
 */
export class EndRequests<View> {
  private asked: { round: number; end: EndPromise }[] = [];
  /** 예전 화면의 방장이 약속 없이 열쇠를 달라고 한 판 */
  private bare: number | null = null;
  /** 그만둔 뒤에야(끊겼다 돌아와) 받아 따르지 못한 약속. 방장이 그 걸음에 연 더미 카드를 짚지 않는 데 쓴다 */
  missed: EndPromise | null = null;

  constructor(
    private readonly options: {
      /**
       * open: 따른다, again: 이미 모두 낸 판이라 다시 낸다, drop: 할 일이 없다(그 판은 끝났거나 그만뒀다),
       * wait: 아직 끝날 수 없다
       */
      judge: (view: View, round: number) => "open" | "again" | "drop" | "wait";
      open: (round: number, end: EndPromise) => void;
      refuse: (reason: string) => void;
      /** 방장이 약속을 싣는 화면이라고 했다(대기실 소식) */
      hostPromises: () => boolean;
      /** 예전 화면의 방장이 약속 없이 달라고 해 판이 멈췄나 */
      stuckOnOldHost: (stuck: boolean) => void;
      /** 이 판의 열쇠를 낼 때 받은 약속(`KeyReleases.promised`) */
      promised: (round: number) => EndPromise | null;
      /** 내가 이 행동을 보내고 결과를 기다리나(시간이 다 되어 방장 시계가 넣는 행동이면 참) */
      sentByMe: (action: unknown) => boolean;
      seat: () => number;
    },
  ) {}

  /** 요청을 받았다. `end`는 메시지에 실린 약속, `last`는 마지막에 받은 화면 */
  ask(round: number, end: unknown, relayed: boolean, last: View | null): void {
    if (end === undefined && (relayed || !this.options.hostPromises())) {
      this.bare = round;
      if (!relayed && last !== null) this.checkBare(last);
      return;
    }
    const promise = readStepPromise(end);
    if (promise === null) {
      this.options.refuse(ASKED_TOO_EARLY);
      return;
    }
    this.bare = null;
    this.options.stuckOnOldHost(false);
    this.asked.push({ round, end: promise });
    if (!relayed && last !== null) this.check(last, false);
  }

  /** 새 화면을 받았다. `resync`면 다시 연결하며 받은 지금 화면 */
  seen(view: View, resync: boolean): void {
    // 다음 화면이 왔으면 방장이 그 걸음을 물리고 이어 갔다. 다시 연결해 받은 화면이면 아직 그 자리일 수 있다.
    if (!resync) this.bare = null;
    this.checkBare(view);
    this.check(view, true);
  }

  /** 방장이 이미 새로고침했으면 전에 남긴 요청일 뿐이다 */
  private checkBare(view: View): void {
    this.options.stuckOnOldHost(
      this.bare !== null &&
        !this.options.hostPromises() &&
        this.options.judge(view, this.bare) === "open",
    );
  }

  private check(view: View, last: boolean): void {
    for (const a of this.asked.splice(0)) {
      const verdict = this.options.judge(view, a.round);
      if (verdict === "drop") {
        this.missed = a.end;
        continue;
      }
      const lie = this.falsePromise(a.round, a.end);
      if (lie) this.options.refuse(lie);
      else if (verdict !== "wait") this.options.open(a.round, a.end);
      else if (last) this.options.refuse(ASKED_TOO_EARLY);
      else this.asked.push(a);
    }
  }

  private falsePromise(round: number, end: EndPromise): string | null {
    const first = this.options.promised(round);
    // 같은 약속을 다시 보내는 것은 괜찮다(끊겼다 이어졌거나 방장이 새로고침했다).
    if (first)
      return JSON.stringify(first) === JSON.stringify(end)
        ? null
        : PROMISE_CHANGED;
    return end.seat === this.options.seat() &&
      !this.options.sentByMe(end.action)
      ? PROMISE_NOT_MINE
      : null;
  }
}

interface Placed {
  roundNumber?: unknown;
  phase?: unknown;
}

/** 화면의 판 번호. 없으면(원카드: 한 게임이 한 판) 1 */
export function roundOfHostView(view: unknown): number {
  const round = (view as Placed | null)?.roundNumber;
  return typeof round === "number" ? round : 1;
}

/** 도중에 그만둔 게임의 화면이나 상태인가 */
export const isRetired = (at: unknown): boolean =>
  (at as { retired?: unknown } | null)?.retired === true;

/** 게임이 끝난 화면인가 */
export const isOver = (view: unknown): boolean => {
  const phase = (view as Placed | null)?.phase;
  return phase === "gameOver" || phase === "over";
};

/** `step`번 걸음이 방장의 어긋나지 않는 지난 걸음 `standing`개에 들지 않나. 걸음을 모르면 아니라고 본다 */
export const isUndone = (step: number | undefined, standing: number) =>
  step !== undefined && step >= standing;

/**
 * 몇 장만 낸 화면을 남기는 수. 파산해 손패를 여는 때라 한 게임에 한두 번이고, 끊겼다 이어지면 조금 는다. 한 판에서 되돌려진
 * 뒤 다시 모두 낸 화면도 이만큼까지 남긴다
 */
const MAX_SOME = 50;

/** 방장이 어디까지 그대로 돌아왔나(`HeardSteps`) */
export interface ReturnedTo {
  standing: number;
  confirmed: number;
}

export class KeyReleases {
  private kept: KeyRelease[];
  /** 지금까지 받은 화면 가운데 마지막 것 */
  private latest: string | null = null;
  /**
   * 더미를 열라고 한 때들. 저장하지 않는다: 새로고침한 기기는 지난 요청을 어느 화면에서 받았는지 모르고, 모르는 것은 짚지 않는다
   */
  private decks: DeckOpening[] = [];
  /** 열쇠를 낸 화면 가운데 가장 나아간 판과 게임이 끝났는지. 뒤에 온 화면이 이보다 앞이면 그때 화면이 거짓이다 */
  private reached = { round: 0, over: false };
  /** `latest`가 몇 번째 걸음의 화면인지 */
  private latestStep: number | undefined;

  constructor(
    saved: readonly KeyRelease[] | undefined,
    private readonly onAdd: () => void,
    /** 판 하나에서 몇 장만 낸 화면을 남기는 수(`add`). 게임마다 정직한 방에서 잰 수에 여유를 둔다 */
    private readonly somePerRound: number,
    /** 마지막으로 확인한 방장 연결. 약속을 받는 게임만 넘긴다 */
    private readonly hostLink: () => string | null = () => null,
  ) {
    this.kept = [...(saved ?? [])];
    for (const item of this.kept) if (!item.undone) this.reach(item.view);
  }

  get items(): readonly KeyRelease[] {
    return this.kept;
  }

  get deckOpenings(): readonly DeckOpening[] {
    return this.decks;
  }

  /** 받은 더미 요청. 다시 온 것은 처음 들었을 때만 때를 적는다 */
  private readonly heardDecks = new Set<string>();

  /**
   * 방장이 어느 걸음에 쓴다며 더미를 열라고 했다. 그 말을 들은 때의 화면도 적는데, 놓친 화면이 있으면(`mayMissScreen`) 어느
   * 화면에서 연 것인지 모른다. `relayed`는 다시 연결하며 방장이 다시 보낸 지난 메시지
   */
  deckHeard(
    round: number,
    request: { deal: number; slot: number; to: number; by?: unknown },
    relayed: boolean,
    mayMissScreen: boolean,
  ): void {
    const { deal, slot, to } = request;
    const by = readStepPromise(request.by);
    const key = JSON.stringify([deal, slot, to, by]);
    const again = relayed && this.heardDecks.has(key);
    this.heardDecks.add(key);
    if (again || by === null) return;
    const host = this.hostLink();
    this.decks.push({
      round,
      by,
      ...(mayMissScreen || this.latest === null ? {} : { view: this.latest }),
      ...(host === null ? {} : { host }),
    });
  }

  /** 이 판의 열쇠를 이미 모두 냈나(새로고침 전에 낸 것도) */
  gaveAll(round: number): boolean {
    return this.kept.some((r) => r.all && r.round === round);
  }

  /** 이 판의 열쇠를 낼 때 받은 약속 */
  promised(round: number): EndPromise | null {
    return (
      this.kept.find((r) => r.all && r.round === round && r.end)?.end ?? null
    );
  }

  /** 마지막으로 모두 낼 때 받은 약속. 그 뒤에 몇 장을 더 냈어도 남는다 */
  get lastPromise(): EndPromise | null {
    return this.kept.findLast((r) => r.all)?.end ?? null;
  }

  /**
   * 방장이 `step`번 걸음(`HeardSteps.at`)의 화면을 보냈다. 열쇠를 내게 한 화면보다 앞으로 되돌아갔으면 그 까닭. 방장이 다시
   * 이어지며 되돌린 화면은 세지 않는다(`returned`)
   */
  receive(view: unknown, step?: number): string | null {
    this.latest = JSON.stringify(view);
    this.latestStep = step;
    const back =
      roundOfHostView(view) < this.reached.round ||
      (this.reached.over && !isOver(view));
    return back ? "방장이 끝났다고 했던 판을 다시 보냈어요." : null;
  }

  /**
   * 마지막에 받은 화면을 믿고 이 판의 열쇠를 낸다. 열쇠를 보내기 전에 부른다. `end`는 그때 방장이 한 약속. 믿을 화면이 아직
   * 없으면 false이고, 부른 쪽은 열쇠를 내지 않는다
   */
  add(round: number, all: boolean, end: EndPromise | null = null): boolean {
    const view = this.latest;
    if (view === null) return false;
    if (!all && !this.knows(view, round, false)) {
      const here = this.kept.filter((r) => !r.all && r.round === round);
      if (here.length >= this.somePerRound) return false;
    }
    return this.keep(view, round, all, end, this.latestStep);
  }

  /**
   * `screen`을 믿고 이 판의 열쇠 몇 장을 낸다. 화면을 받은 뒤 기다렸다 낼 때 쓴다. 열쇠를 보내기 전에 부른다. 화면을 더 남길
   * 수 없으면 false이고, 부른 쪽은 열쇠를 내지 않는다
   */
  addSome(round: number, screen: unknown, step?: number): boolean {
    const view = JSON.stringify(screen);
    if (this.knows(view, round, false)) return true;
    const some = this.kept.filter((r) => !r.all).length;
    return some < MAX_SOME && this.keep(view, round, false, null, step);
  }

  /** 이미 남긴 화면이다. 모두 낸 판은 처음 낸 때만 남기고, 되돌려졌으면 다시 낸 때도 남긴다 */
  private knows(view: string, round: number, all: boolean): boolean {
    const here = this.kept.filter((r) => r.round === round);
    if (!all) return here.some((r) => r.all || r.view === view);
    const given = here.filter((r) => r.all);
    return given.some((r) => !r.undone) || given.length >= MAX_SOME;
  }

  private keep(
    view: string,
    round: number,
    all: boolean,
    end: EndPromise | null,
    step: number | undefined,
  ): true {
    const host = this.hostLink();
    const given: KeyRelease = {
      round,
      view,
      all,
      ...(end ? { end } : {}),
      ...(end && host !== null ? { host } : {}),
      ...(step === undefined ? {} : { step }),
    };
    const same = this.kept.findIndex(
      (r) =>
        r.undone &&
        r.round === round &&
        r.all === all &&
        r.view === view &&
        JSON.stringify(r.end) === JSON.stringify(given.end),
    );
    // 되돌려졌던 것과 같은 화면을 다시 믿었으면 이제 되돌려진 것이 아니다.
    if (same >= 0) this.kept[same] = given;
    // 모두 낸 판은 처음 낸 때만 남긴다. 그 뒤로는 더 낼 열쇠가 없다(새로고침하면 지난 걸음을 다시 처리한다).
    else if (this.knows(view, round, all)) return true;
    else this.kept.push(given);
    this.reach(view);
    this.onAdd();
    return true;
  }

  /**
   * 방장과 다시 이어졌다. 전에 들은 것과 어긋나지 않는 지난 걸음(`HeardSteps.standing`) 뒤의 화면에서 낸 열쇠와 더미 요청은
   * 되돌려진 것이다. 약속(판 끝, 더미를 쓰는 걸음)은 방장의 연결이 바뀌었고 그 걸음을 전에 듣지 못했으면
   * (`HeardSteps.confirmed`) 되돌려졌다
   */
  returned({ standing, confirmed }: ReturnedTo): void {
    const link = this.hostLink();
    const lost = (by: StepPromise, host: string | undefined) =>
      hostChanged(host, link) && isUndone(by.at, confirmed - 1);
    this.decks = this.decks.map((d) =>
      isUndone(d.by.at, standing) || lost(d.by, d.host)
        ? { ...d, undone: true }
        : d,
    );
    const undone = this.kept.filter(
      (r) => isUndone(r.step, standing) || (r.end && lost(r.end, r.host)),
    );
    if (undone.length === 0) return;
    this.kept = this.kept.map((r) =>
      undone.includes(r) ? { ...r, undone: true } : r,
    );
    this.reached = { round: 0, over: false };
    for (const r of this.kept) if (!r.undone) this.reach(r.view);
    this.onAdd();
  }

  /**
   * 이 판까지 끝까지 다시 계산해 봤다. 거기까지에서 몇 장만 낸 것은 더 볼 일이 없어 지운다. 모두 낸 판은 게임 끝에 다시 보므로
   * 남긴다
   */
  settle(upTo: number): void {
    this.decks = this.decks.filter((d) => d.round > upTo);
    this.kept = this.kept.filter(
      (r) => r.all || roundOfHostView(JSON.parse(r.view)) > upTo,
    );
    this.onAdd();
  }

  private reach(text: string): void {
    const view = JSON.parse(text) as unknown;
    this.reached.round = Math.max(this.reached.round, roundOfHostView(view));
    this.reached.over ||= isOver(view);
  }
}
