import type { RngState } from "@game/mighty-engine";

import type { ClaimMessage, ClaimRules, ClaimsResolved } from "@/net/claim";
import type { ClaimRaceSpec } from "@/net/claim-race";
import type { KitFairTable } from "@/net/fair-table";
import type { AchievementSpec, KitResult } from "@/stats/outcome";

/** 컴퓨터 플레이어. 자기 자리에서 보이는 정보만 받는다(마이티·하트 공통 모양) */
export interface KitBot<View, Action, Event = unknown> {
  readonly name: string;
  decide(view: View, rng: RngState): Action;
  /**
   * 차례와 상관없는 반응(원카드 "원카드!" 외침·잡기). 판이 바뀔 때마다 컴퓨터 자리마다 불리고,
   * 행동과 기다릴 시간을 돌려주면 대국을 돌리는 기기(LocalMatch)가 그 시간 뒤에 넣는다.
   * 걸음마다 늘 불리고(사건을 빠짐없이 듣게), 새 계획을 주면 그 자리에 걸어 둔 앞 계획은 버린다. `events`는 이번 걸음의 사건.
   * `recheck`가 있으면 시간이 됐을 때 `action` 대신 그 순간 화면으로 다시 정한다(null이면 넣지 않는다)
   */
  react?(
    view: View,
    events: readonly Event[],
    rng: RngState,
  ): {
    delayMs: number;
    action: Action;
    recheck?: (view: View) => Action | null;
  } | null;
  /**
   * 걸음마다 사건을 듣기만 한다(반응 계획·난수 없이). 온라인 판 끝 검증이 컴퓨터 수를 다시 셀 때, 대국 중에
   * `react`로 들었던 것과 같은 사건을 들려줘 기억을 쓰는 컴퓨터(원카드 고수: 없는 무늬)가 같은 수를 내게 한다
   */
  observe?(view: View, events: readonly Event[]): void;
}

/**
 * 엔진이 재지 않는 시간 창 하나(원카드 본인 시간·잡기 창, 은하 한 바퀴 결정 시간). `key`가 같으면 같은 창이다.
 * 시간이 다 되면 이 자리로 `action`을 넣는다. 넣을 행동을 그때 정해야 하면(컴퓨터가 대신 정하기처럼 계산이 들거나
 * 그때 남은 자리를 보고 고를 때) `action` 대신 `later`를 준다. null이면 넣지 않는다
 */
export type KitTimer<Action, State = unknown> = {
  key: string;
  seat: number;
  ms: number;
} & (
  | { action: Action }
  /** 시간이 다 된 순간의 엔진 상태를 받아 넣을 자리와 행동을 정한다 */
  | { later: (state: State) => { seat: number; action: Action } | null }
);

export type StepOutcome<State, Event> =
  | { ok: true; state: State; events: Event[] }
  | { ok: false; error: string };

export interface KitLoggedAction<Action> {
  seat: number;
  action: Action;
  /** 컴퓨터가 둔 수. 판 끝 검증에서 같은 컴퓨터로 다시 계산해 맞춰 본다 */
  bot?: true;
}

/**
 * 내 기록(통계)으로 무엇을 남기나. 내 자리 화면과 사건만 본다(`StatsRecorder`).
 * 판 기록·게임 기록의 모양은 게임마다 정하고, 지표는 그 게임의 통계 화면이 계산한다
 */
export interface KitStats<View, Event> {
  /** 이 사건들로 새 판이 시작했다 */
  roundStarted(events: readonly Event[]): boolean;
  /** 이 사건들로 판 점수가 매겨졌다 */
  roundEnded(events: readonly Event[]): boolean;
  gameEnded(events: readonly Event[]): boolean;
  roundNumber(view: View): number;
  /** 판 기록. `start`는 판이 시작할 때 화면(보지 못했으면 null), `events`는 그 판 사건 모두 */
  round(start: View | null, end: View, events: readonly Event[]): unknown;
  /** 게임 기록. `events`는 게임이 끝난 걸음의 사건 */
  game(view: View, events: readonly Event[]): unknown;
  /** 승패를 세는 단위와 기록 하나의 승패(같이 한 사람별 기록, 모든 게임에 같은 업적) */
  readonly result: KitResult;
  /** 그 게임만의 업적(첫 승·연승처럼 모든 게임에 같은 것은 `stats/achievements.ts`가 더한다) */
  readonly achievements: readonly AchievementSpec[];
}

/**
 * 복기(다시 보기)를 위해 기록에서 상태를 다시 만들 때 게임마다 다른 것.
 * 멘탈 포커 판은 시드가 패를 정하지 않으므로 판마다 실제 패(`deals`, 판 번호 → 그 판 패)를 넣어 가며 돌린다
 */
export interface KitReview<State, Extra> {
  /** 첫 판 실제 패로 대국을 만들 때의 시작 조건 */
  firstExtra(deals: ReadonlyMap<number, unknown>): Extra | undefined;
  /** 한 걸음 전에: 다음 판(또는 다시 나누기) 실제 패를 상태에 넣는다 */
  prepare(state: State, deals: ReadonlyMap<number, unknown>): State;
  /** 한 걸음 뒤에: 쓰지 않은 미리 정한 패를 지운다 */
  cleanup(state: State, before: State): State;
  /** 멘탈 포커 판의 기록 속 행동(자리 표)을 그 판 실제 카드로 바꾼다. `deal`은 그 판 패 */
  realAction(action: unknown, deal: unknown): unknown;
  /**
   * 상황판: 그 순간 자리별로 떨어진 무늬(선 무늬를 따르지 못한 적이 있다, 무늬 기호)와
   * 점수 요약(여당·야당 점수 카드, 자리별 받은 점수 등)
   */
  situation(state: State): {
    voids: string[][];
    /** `seat`가 있으면 그 자리 이름을 앞에 붙인다 */
    tally: { label: string; value: string; seat?: number }[];
  };
  /** 행동 한 줄 설명(다시 보기에서 실제 수와 고수 수를 견준다). `state`는 그 수를 두기 전 상태 */
  describe(action: unknown, state: State): string;
  /** 상황판·펼친 패에 보일 손패 순서(게임 화면과 같은 정렬) */
  sortHand(state: State, cards: readonly string[]): string[];
  /**
   * 걸음 해설: 이 순간 상황과, 다음 수를 고수의 계산으로 본 판단·근거·평가.
   * 계산이 무거워 화면을 그린 뒤에 부른다. `after`는 그 수를 둔 뒤 상태(턴 결과를 말할 때 쓴다)
   */
  explain(
    state: State,
    next: { seat: number; action: unknown },
    after: State | null,
    seed: number,
    name: (seat: number) => string,
  ): Commentary;
  /**
   * 그 걸음에 일어난 게임 고유의 일(원카드 외침·잡기·벌칙 장 등) 한 줄씩. 판 위 다시 보기 막대 아래에
   * 그 걸음 동안 남는다(화면의 말풍선은 잠깐이라 앞뒤로 넘길 때 다시 보이지 않는다). 없으면 그 줄을 두지 않는다
   */
  stepNotes?(
    events: readonly unknown[],
    name: (seat: number) => string,
  ): string[];
}

/** 평가: 좋은 수·괜찮은 수·아쉬운 수·나쁜 수 */
export type Verdict = "good" | "fine" | "slip" | "bad";

/** 다시 보기 걸음 해설 */
export interface Commentary {
  /** 지금 상황 */
  situation: string[];
  /** 고수의 계산으로 본 평가. 계산하지 않는 결정(버리기·프렌드 등)은 null */
  verdict: Verdict | null;
  /** 판단과 근거 */
  reasons: string[];
  /**
   * 해설이 권한(또는 유일한) 수(행동): 가장 좋은 수, 낼 수 있는 수가 하나뿐일 때 그 수, 마이티 공약에서 낫다고 말한
   * 출마나 포기. 상황판 「고수라면:」 줄이 이것을 그대로 보인다(까닭은 `review/expert-move.ts` `boardExpert`).
   * 권한 수가 없는 걸음은 두지 않는다. null이면 고수의 수도 믿을 것이 못 되어 그 줄을 빼는 걸음이다(둘이 하는 마이티의 공약)
   */
  expert?: unknown;
}

/**
 * 게임 하나를 돌리는 데 필요한 것. 대국 진행(LocalMatch)과 온라인 방(HostRoom·GuestRoom)은
 * 이것만 알고, 어떤 게임(마이티·하트)인지는 모른다.
 * `Extra`는 그 게임만의 시작 조건(마이티의 정해진 패 등)이다.
 */
export interface GameKit<Rules, State, View, Action, Event, Extra = undefined> {
  readonly id: string;
  createMatch(
    rules: Rules,
    seed: number,
    extra?: Extra,
  ): { state: State; events: Event[] };
  step(state: State, seat: number, action: Action): StepOutcome<State, Event>;
  viewOf(state: State, seat: number): View;
  replay(
    rules: Rules,
    seed: number,
    log: readonly KitLoggedAction<Action>[],
    extra?: Extra,
  ): { ok: true; state: State } | { ok: false; index: number; error: string };
  /** 지금 결정해야 하는 자리들 */
  pendingSeats(state: State): number[];
  playerCount(rules: Rules): number;
  encodeRules(rules: Rules): string;
  decodeRules(
    code: string,
  ): { ok: true; rules: Rules } | { ok: false; reason: string };
  /**
   * 방이 게임마다 정하는 규칙 칸을 채운다. 옵션으로 고르는 규칙이 아니라 화면에 보이지 않는다. `bankruptBack`은 암호화방이고
   * 모두 파산하면 제 패를 여는 화면인가. 시작하기 전의 대기실 소식에는 모두 거짓으로 부른다(예전 화면도 읽는다)
   */
  startRules?(rules: Rules, room: { bankruptBack: boolean }): Rules;
  /** 방장이 시작할 때 참가자 첫 화면과 함께 보내는 이벤트(나눠 주기 연출 등) */
  startEvents(view: View): Event[];
  /** 게임이 끝났는가(온라인 판 끝 검증을 시작한다) */
  isOver(view: View): boolean;
  /**
   * 끝난 이 화면 앞에서, 내가 고르지 않은 차례가 시간이 지나 넘어갔을 수 있는가. 그만둬 끝났으면 아니다. 암호화방에서만
   * 쓰니, 암호화방이 있고 고르지 않으면 넘어가는 차례가 있는 게임만 둔다
   */
  endsAfterPassedTurn?(view: View): boolean;
  /**
   * 게임을 중간에 끝내는 행동. 멘탈 포커 판에서 끊긴 사람을 더 기다리지 않기로 하면(방장·투표) 방장 자리로 낸다.
   * 참가자는 보낼 수 없어야 한다(`guestMayAct`)
   */
  readonly retireAction: Action;
  /**
   * 혼자 하기 설정 메뉴 「그만하기」로 내는 행동. 없으면 `retireAction`.
   * 기다리던 사람이 하나면 그 사람을 지게 하는 그만두기(윷·숫자야구·은하)는 아무도 지지 않는 꼴을 둔다(승패로 세지 않게)
   */
  readonly quitAction?: Action;
  /** 기다리던 사람이 지는 게임에서 그 사람에게 결과를 알리는 문장. 없으면 내가 진 것으로 됐다고 한다(순위로 끝나는 은하만 둔다) */
  readonly quitOutcome?: string;
  /** 내 기록에 남길 것 */
  readonly stats: KitStats<View, Event>;
  /** 복기할 때 기록에서 상태를 다시 만든다 */
  readonly review: KitReview<State, Extra>;
  /** 봇이 둘 수 있는 화면인가. 튜토리얼 장면처럼 낼 카드가 떨어지면 멈춘다 */
  botCanAct?(view: View): boolean;
  /** 온라인 참가자가 보낼 수 있는 행동인가(마이티의 그만두기처럼 혼자 할 때만 쓰는 것을 막는다) */
  guestMayAct?(action: Action): boolean;
  /**
   * 내 할 일(`decision`)이 없을 때도 보낼 수 있는 행동인가(체스 무승부 제안처럼 상대 차례에 하는 것).
   * 없으면 참가자는 내 차례에만 보낸다. 받아들일지는 엔진이 다시 정한다
   */
  offTurn?(view: View, action: Action): boolean;
  /** 실력 단계의 컴퓨터. 온라인 판 끝 검증에서 컴퓨터 수를 다시 계산한다 */
  botFor?(level: number): KitBot<View, Action>;
  /**
   * 컴퓨터 계획 판 번호. 컴퓨터 판단(같은 화면·같은 난수에서 고르는 수)을 바꾸면 올린다. 없으면 1(번호를 싣기 전 판).
   * 방장이 방 상태에 싣고, 참가자는 자기 번호와 같을 때만 판 끝에 컴퓨터 수를 다시 계산해 맞춰 본다(`net/bot-plan.ts`).
   * 올리는 것을 잊지 않게 `game/bot-plan.test.ts`가 컴퓨터 지문을 번호와 함께 남겨 둔다
   */
  readonly botPlan?: number;
  /** 봇 행동 다듬기(손패 위치 같은 연출 정보) */
  annotateBotAction?(view: View, action: Action): Action;
  /**
   * 개인 시간(판 게임, docs/24). 대국을 돌리는 기기(LocalMatch)가 수마다 쓴 시간을 행동에 싣고,
   * 시간이 다 되면 `timeout` 행동을 기록에 남긴다. 시계 자체는 엔진 상태에 있다
   */
  timing?: KitTiming<State, Action>;
  /**
   * 이 화면에서 이 행동을 언제 했는지가 결과를 가르나(개인 시간, 응답 창). 그런 행동은 기기가 사람 대신 다시 보내지
   * 않는다. 시간을 재는 게임(`timing`·`timers`)이면 둔다
   */
  timedChoice?(view: View, action: Action): boolean;
  /**
   * 여러 개가 함께 열리는 시간 창(원카드 외침 창, docs/42 B안 7번). `timing`은 차례 시계 하나만 재고
   * 수마다 다시 걸어, 수가 오가도 그대로 흘러야 하는 창에는 맞지 않는다. LocalMatch가 걸음마다 이 목록을 보고
   * 새 `key`는 그때부터 재고, 사라진 `key`는 지운다
   */
  timers?(state: State): KitTimer<Action, State>[];
  /**
   * 기록 속 이 행동이 `timers`의 어느 창이 닫혀 넣은 것인가(그 창 `key`). 아니면 null.
   * 있으면 참가자 기기가 판 끝에 그 창이 열린 뒤 창 길이만큼 정말 지났는지 자기 시계로 본다(`net/time-witness.ts`).
   * 창 길이가 방장 기기 사정(그 기기만 아는 값)에 따라 달라지는 창은 돌려주지 않는다
   */
  clockKey?(action: Action): string | null;
  /**
   * 사람·컴퓨터가 아니라 대국을 돌리는 기기가 바로 넣는 행동(원카드 다시 섞기). 없으면 null.
   * `seed`는 대국 씨앗과 기록 길이로 만든 값이라 같은 기록이면 같은 행동이 나온다
   */
  autoAction?(
    state: State,
    seed: number,
  ): { seat: number; action: Action } | null;
  /**
   * 이 자리의 차례 행동보다 먼저 넣어야 하는 행동(원카드: 모으던 외침의 벌칙으로 더미가 바닥나면, 다시 섞은 뒤에야
   * 다음 사람이 둘 수 있다). 대국을 돌리는 기기가 넣는다. 없으면 null
   */
  settleFirst?(
    state: State,
    seat: number,
  ): { seat: number; action: Action } | null;
  /**
   * 사람이 보낸 수가 아니라 대국을 돌리는 기기(방장)가 넣은 행동인가(원카드 창 시간 끝·다시 섞기·청구 묶음·컴퓨터의
   * 차례 밖 외침). 판 끝 검증이 "내가 보낸 행동"과 "컴퓨터가 둘 수"를 맞춰 볼 때 뺀다. 엔진이 받아들일지는 그대로 본다.
   * 없으면 개인 시간의 시간패(`timing.strip`이 null)만 뺀다
   */
  hostAction?(action: Action): boolean;
  /**
   * 카드 게임(마이티·하트·화투 셋·원카드)의 멘탈 포커 판을 불러온다(`net/fair-table.ts`). 있으면 암호화방에서
   * 방장도 더미와 남의 손패를 모르게 진행한다(HostRoom·GuestRoom). 판 코드는 무거워 혼자 하기 묶음에 싣지 않고,
   * 온라인 방을 열 때 `withFairTable`이 불러 `fairTable`을 채운다
   */
  loadFairTable?(): Promise<
    KitFairTable<Rules, State, View, Action, Event, Extra>
  >;
  /** 불러온 멘탈 포커 판(`withFairTable`이 채운다). 암호화방의 HostRoom·GuestRoom이 이것으로 판을 만든다 */
  fairTable?: KitFairTable<Rules, State, View, Action, Event, Extra>;
  /**
   * 실시간 청구(공정한 동시 판정 1층, docs/43). 있으면 온라인 방이 청구를 모두에게 직접 보내고(`ClaimHub`),
   * 방장이 묶음으로 판정해 발표하며, 참가자가 같은 함수로 다시 계산해 맞춰 본다. 없으면 그 게임은 영향이 없다
   */
  // biome-ignore lint/suspicious/noExplicitAny: 청구 내용·판·판정 모양은 게임마다 다르다
  claims?: KitClaims<View, Action, any, any, any>;
  /**
   * 사람이 보낸 것이 아닌 기록(방장 시계·방장이 넣은 행동: `timing.strip`이 null인 것 등)이 규칙대로인지
   * 판 끝 다시 계산에서 본다. 그런 기록은 「내가 보낸 것」 대조와 컴퓨터 수 대조를 건너뛰므로, 꼬리표만 달면
   * 아무 행동이나 넣을 수 있는 구멍을 막는다. null이면 통과, 글이면 판 끝 검증 실패 까닭
   *
   * 부르는 곳: 일반방 판 끝 다시 계산(guest-room)과 암호화방 다시 계산(fair-verify `FairReplayGame.unsigned`),
   * `timing.strip`이 null이거나 `hostAction`인 기록마다. 같은 판 끝 확인 안에서는 같은 `context`로 차례대로 부르므로
   * 게임이 `context`를 열쇠로 진행 위치를 들 수 있다(원카드 `net/claim-verify.ts`). 다 부른 뒤 `verifyUnsignedDone`
   */
  verifyUnsigned?(input: {
    /** 이 기록을 넣기 직전 상태(다시 계산 중인 상태) */
    before: State;
    seat: number;
    action: Action;
    /** 기록 번호(0부터) */
    index: number;
    context: VerifyContext;
  }): string | null;
  /**
   * 기록을 다 본 뒤 한 번(받은 발표가 기록에서 빠졌는지 등 끝에서만 알 수 있는 것). 글이면 판 끝 검증 실패 까닭.
   * `last`는 다시 계산한 마지막 상태
   */
  verifyUnsignedDone?(context: VerifyContext, last: State): string | null;
}

/**
 * 실시간 청구를 쓰는 게임이 채우는 것(docs/43 4-1 `KitRealtime`의 1층 부분).
 * 판정은 늘 청구가 가리킨 판(`seen`) 기준이다. 벌칙·점수는 `action`이 돌려준 행동으로 엔진이 매긴다
 */
export interface KitClaims<
  View,
  Action,
  Body = unknown,
  Board = unknown,
  Verdict = unknown,
> {
  /** 이 화면의 판 번호. 판이 바뀔 때(원카드: 카드가 열릴 때) 1씩 는다. 모든 자리에서 같아야 한다 */
  stimulusOf(view: View): number;
  /**
   * 지난 판을 판정하려고 남길 최소한의 공개 정보(원카드: 맨 위 카드와 자리별 장 수). 모든 자리의 화면에서 같아야 한다.
   * 각 기기가 판 번호마다 남겨 두고, 받은 청구를 그 판으로 다시 판정한다. JSON으로 견줄 수 있는 값
   */
  board(view: View): Board;
  /** 청구 내용 모양 검사(받은 값은 믿지 않는다) */
  isBody(body: unknown): body is Body;
  /** `seen` 판에서 이 청구가 어떤가(순수 함수, 결과는 JSON으로 견줄 수 있는 값). 원카드: 외침·잡기·헛외침 */
  judge(board: Board, claim: ClaimMessage<Body>): Verdict;
  /**
   * 방장 발표를 엔진 행동으로(방장 자리로 낸다). 기록에 남아 판 끝 검증(`replay`)이 같은 결과를 낸다.
   * 넣을 것이 없으면 null
   */
  action(resolved: ClaimsResolved<Body, Verdict>): Action | null;
  /**
   * 기록 속 이 행동이 청구 묶음 행동(`action`이 만든 것)인가. 참가자가 판 끝 검증에서 기록 속 청구 묶음을
   * 자기가 받아들인 발표로 만든 기대 행동과 차례·내용까지 맞춰 본다(방장이 발표는 바르게, 기록만 다르게 하지 못하게)
   */
  recorded(action: Action): boolean;
  /**
   * 온라인에서는 청구로만 들어와야 하는 직접 행동인가(원카드 `shout`). 기록에서 사람 자리의 이 행동은
   * 방장이 지어낸 것이다(방장 기기의 컴퓨터 자리만 직접 친다)
   */
  direct?(action: Action): boolean;
  /** 판정 규칙 값(없으면 `CLAIM_RULES`) */
  rules?: Partial<ClaimRules>;
  /**
   * 2층: 같은 판을 두고 겨루는 순서를 반응 시간으로 정한다(원카드 o2, docs/43 7-2). 있으면 방장은 첫 청구 뒤
   * 모으는 시간을 기다렸다가 인정 반응 시간으로 줄 세워 발표하고, 참가자는 같은 식으로 맞춰 본다
   */
  race?: ClaimRaceSpec<Board>;
}

/** `verifyUnsigned`에 주는 게임별 추가 재료 */
export interface VerifyContext {
  /** 원카드: 방장이 발표한 청구 판정(원카드가 채운다) */
  claimsResolved?: readonly unknown[];
  /** 대기실이 컴퓨터로 적은 자리 */
  botSeats?: ReadonlySet<number>;
  /**
   * 끊긴 적이 있거나 새로고침으로 다시 들어와 받지 못한 발표가 있을 수 있다. `gaps`가 없으면 받은 것이 빠짐없이
   * 차례대로인지만 본다
   */
  partial?: boolean;
  /**
   * 받지 못한 발표가 끼어 있을 수 있는 자리: 끊길 때(새로고침이면 0)까지 받아들인 발표 수(`claimsResolved` 안의 위치).
   * 끊긴 뒤 다시 받은 첫 발표가 그 구간의 끝이다(발표는 차례대로 오므로 그 뒤의 것은 모두 받았다).
   * `partial`이어도 이 자리 밖의 기록 속 청구 묶음은 받은 발표와 같아야 한다
   */
  gaps?: readonly number[];
  /** 돌아온 방장에게 없을 수 있는 발표들(`claimsResolved` 안의 위치, `to` 앞까지) */
  forgotten?: readonly { from: number; to: number; reached(): boolean }[];
  /** `forgotten` 안의 발표가 기록에 없었다 */
  onForgotten?: () => void;
  /** 기록이 끝까지다(게임 끝 검증). 아니면(판마다 검증) 뒤따를 기록이 있어 앞부분만 본다 */
  complete?: boolean;
}

export interface KitTiming<State, Action> {
  /** 지금 시계가 가는 자리와 그 사람이 쓸 수 있는 남은 시간(ms). 시간 규칙이 없거나 둘 때가 아니면 null */
  turn(state: State): { seat: number; left: number } | null;
  /**
   * 이 행동에 쓴 시간(ms)을 `spent`에 싣는다. 시간과 상관없는 행동(다음 판·기권 등)은 그대로.
   * 참가자 기기가 판 끝에 `spent`를 자기 시계로 잰 사이와 견준다(`net/time-witness.ts`)
   */
  stamp(action: Action, spent: number): Action;
  /** 시간을 다 썼을 때 그 자리로 기록에 남기는 행동 */
  timeout(spent: number): Action;
  /**
   * 참가자가 보낸 그대로의 행동으로 되돌린다(판 끝 검증에서 내가 보낸 행동과 맞춰 볼 때).
   * 쓴 시간을 빼고, 방장 시계가 남긴 시간패는 null
   */
  strip(action: Action): Action | null;
  /**
   * 시계가 가는 사람의 차례를 끝내지 않는 행동인가(체스 무승부 제안·거절 등).
   * 그런 행동 뒤에는 생각 시간을 처음부터 다시 재지 않고 이어 잰다. 없으면 모든 행동이 새로 잰다
   */
  keepsTurn?(action: Action): boolean;
}

/** 사람이 보낸 수가 아닌 기록인가: 방장 시계가 넣은 시간패(`timing.strip`이 null)와 방장 기기가 넣은 행동(`hostAction`) */
export function isUnsigned<Action>(
  kit: {
    readonly timing?: { strip(action: Action): Action | null };
    hostAction?(action: Action): boolean;
  },
  action: Action,
): boolean {
  return (
    kit.timing?.strip(action) === null || kit.hostAction?.(action) === true
  );
}

/** 이 게임 컴퓨터의 계획 판 번호(`GameKit.botPlan`, 없으면 1) */
export function botPlanOf(kit: { readonly botPlan?: number }): number {
  return kit.botPlan ?? 1;
}
