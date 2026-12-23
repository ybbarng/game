/*
 * 참가자 기기가 방장의 화면을 믿고 낸 열쇠를 적어 둔다.
 *
 * 판이 끝났다거나 누가 바닥 카드를 가져갔다는 것은 방장이 보낸 화면으로만 안다. 그 화면이 거짓이면 내 열쇠가 먼저
 * 나간다. 그래서 열쇠를 내기 전에 그때 믿은 화면을 원본(자리 표 그대로)으로 남기고, 게임 끝에 진짜 카드로 다시 계산한
 * 진행에 정말 있던 화면인지 본다. 새로고침해도 남도록 부르는 쪽이 저장한다(`onAdd`).
 */

/** 열쇠를 낸 일 하나 */
export interface KeyRelease {
  /** 열쇠를 낸 판(한 게임이 한 판인 원카드는 그때의 덱 조각 수) */
  round: number;
  /** 그때 믿은 방장 화면(원본, JSON) */
  view: string;
  /** 그 판의 열쇠를 모두 냈다(아니면 바닥 카드·넘긴 카드처럼 그 화면이 말한 몇 장만) */
  all: boolean;
  /** 끊긴 사이에 온 요청을 다시 연결한 뒤에 따랐다. 방장은 이 화면보다 앞의 걸음에서 요청했을 수 있다 */
  past?: true;
}

/**
 * 판이 끝나는 걸음 전에 열쇠를 모두 여는 게임(나이롱뽕·원카드): 다음 한 걸음으로 판이 끝날 수 있나.
 * `view`는 화면에 보이는 것만으로 너그럽게(남의 손패는 모른다), `state`는 게임 끝에 진짜 카드로 다시 계산한 상태로 본다.
 * 둘 다 실제로 끝난 걸음 앞에서는 반드시 참이어야 한다. 아니면 정직한 방장을 짚는다
 */
export interface EndsNext<View, State> {
  view(view: View): boolean;
  state(state: State): boolean;
}

/** 방장이 끝날 수 없는 판의 열쇠를 모두 달라고 했다 */
export const ASKED_TOO_EARLY =
  "방장이 판이 끝나기 전에 모든 열쇠를 달라고 했어요.";

/**
 * 판이 끝나는 걸음 전에 열쇠를 모두 달라는 방장의 요청(`all`, 나이롱뽕·원카드). 마지막 화면에서 다음 한 걸음으로 판이
 * 끝날 수 있을 때만 따르고, 아니면 다음 화면까지 기다렸다가 그래도 끝날 수 없으면 알린다.
 *
 * 다시 연결하며 받은 지난 요청(`relayed`)은 끊기기 전 화면으로 보지 않고 지금 화면을 기다린다. 정직한 방장도 열쇠가 늦어
 * 그 걸음을 물리고 다른 수로 이어 갈 수 있다. 그런 요청은 알리지 않고 두었다가 판이 끝날 수 있을 때 따른다(방장은 한
 * 판에 한 번만 요청한다)
 */
export class EndRequests<View> {
  private asked: { round: number; past: boolean }[] = [];

  constructor(
    private readonly options: {
      /** open: 따른다, drop: 할 일이 없다(그 판은 이미 열었거나 그만뒀다), wait: 아직 끝날 수 없다 */
      judge: (view: View, round: number) => "open" | "drop" | "wait";
      /** `past`면 지난 요청이다(`KeyRelease.past`) */
      open: (round: number, past: boolean) => void;
      refuse: () => void;
    },
  ) {}

  /** 요청을 받았다. `last`는 마지막에 받은 화면 */
  ask(round: number, relayed: boolean, last: View | null): void {
    this.asked.push({ round, past: relayed });
    if (!relayed && last !== null) this.check(last, false);
  }

  /** 새 화면을 받았다. `resync`면 다시 연결하며 받은 지금 화면 */
  seen(view: View, resync: boolean): void {
    if (resync) for (const a of this.asked) a.past = true;
    this.check(view, true);
  }

  private check(view: View, last: boolean): void {
    for (const a of this.asked.splice(0)) {
      const verdict = this.options.judge(view, a.round);
      if (verdict === "open") this.options.open(a.round, a.past);
      else if (verdict === "wait") {
        if (last && !a.past) this.options.refuse();
        else this.asked.push(a);
      }
    }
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

/** 게임이 끝난 화면인가 */
const isOver = (view: unknown): boolean => {
  const phase = (view as Placed | null)?.phase;
  return phase === "gameOver" || phase === "over";
};

export class KeyReleases {
  private kept: KeyRelease[];
  /** 지금까지 받은 화면 가운데 마지막 것 */
  private latest: string | null = null;
  /** 열쇠를 낸 화면 가운데 가장 나아간 판과 게임이 끝났는지. 뒤에 온 화면이 이보다 앞이면 그때 화면이 거짓이다 */
  private readonly reached = { round: 0, over: false };

  constructor(
    saved: readonly KeyRelease[] | undefined,
    private readonly onAdd: () => void,
  ) {
    this.kept = [...(saved ?? [])];
    for (const item of this.kept) this.reach(item.view);
  }

  get items(): readonly KeyRelease[] {
    return this.kept;
  }

  /** 이 판의 열쇠를 이미 모두 냈나(새로고침 전에 낸 것도) */
  gaveAll(round: number): boolean {
    return this.kept.some((r) => r.all && r.round === round);
  }

  /** 방장 화면을 받았다. 열쇠를 내게 한 화면보다 앞으로 되돌아갔으면 그 까닭 */
  receive(view: unknown): string | null {
    this.latest = JSON.stringify(view);
    const back =
      roundOfHostView(view) < this.reached.round ||
      (this.reached.over && !isOver(view));
    return back ? "방장이 이미 끝났다고 한 판으로 되돌아갔어요." : null;
  }

  /** 마지막에 받은 화면을 믿고 이 판의 열쇠를 낸다. 열쇠를 보내기 전에 부른다 */
  add(round: number, all: boolean, past = false): void {
    const view = this.latest;
    if (view === null) return;
    // 모두 낸 판은 처음 낸 때만 남긴다. 그 뒤로는 더 낼 열쇠가 없다(새로고침하면 지난 걸음을 다시 처리한다).
    const known = this.kept.some(
      (r) => r.round === round && (r.all || (!all && r.view === view)),
    );
    if (known) return;
    this.kept.push({ round, view, all, ...(past ? { past } : {}) });
    this.reach(view);
    this.onAdd();
  }

  /** 이 판보다 앞의 화면은 확인을 마쳤다. 몇 장만 낸 것은 더 볼 일이 없어 지운다 */
  settle(round: number): void {
    this.kept = this.kept.filter(
      (r) => r.all || roundOfHostView(JSON.parse(r.view)) >= round,
    );
  }

  private reach(text: string): void {
    const view = JSON.parse(text) as unknown;
    this.reached.round = Math.max(this.reached.round, roundOfHostView(view));
    this.reached.over ||= isOver(view);
  }
}
