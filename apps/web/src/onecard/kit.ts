import { realOnecardAction } from "@game/fair-play";
import {
  type Action,
  createFairMatch,
  createMatch,
  decodeOnecardRules,
  encodeOnecardRules,
  type GameEvent,
  type OnecardCard,
  type OnecardFairPreset,
  type OnecardRules,
  type OnecardSetup,
  type OnecardState,
  type OnecardView,
  pendingSeat,
  raceGather,
  replay,
  seededReshuffle,
  shoutWindows,
  shuffledOnecardDeck,
  sortOnecards,
  step,
  viewOf,
  withRefill,
} from "@game/onecard-engine";

import type { Commentary, GameKit, KitStats } from "@/game/kit";
import { ro } from "@/lib/josa";
import { claimsVerifier } from "@/net/claim-verify";
import { anyRound } from "@/stats/achievements";
import type { GameRecord, RoundRecord } from "@/stats/records";
import { onecardBotFor, toKitBot } from "./bots";
import { cardName, SUIT_NAMES } from "./cards";
import { onecardClaims } from "./claims";

/**
 * 판 시작 재료: 섞인 덱(`OnecardSetup`, 없으면 씨앗으로 섞는다) 또는 멘탈 포커 판의 처음 패
 * (`OnecardFairPreset`, 자리 표가 섞인 손패·펼친 카드·더미. 암호화방 방장이 섞기 사슬로 만든다)
 */
export type OnecardExtra = OnecardSetup | OnecardFairPreset;

/** 남긴 기록 속 멘탈 포커 판의 패 */
interface FairDeal {
  preset: OnecardFairPreset;
  refills: readonly (readonly string[])[];
}

/** 원카드 키트 */
export type OnecardKit = GameKit<
  OnecardRules,
  OnecardState,
  OnecardView,
  Action,
  GameEvent,
  OnecardExtra
>;

function isFairPreset(
  extra: OnecardExtra | undefined,
): extra is OnecardFairPreset {
  return extra !== undefined && "hands" in extra;
}

/** 씨앗으로 섞은 덱(혼자 하기·일반방) */
export function setupOf(seed: number, extra?: OnecardSetup): OnecardSetup {
  return extra ?? { deck: shuffledOnecardDeck(seed) };
}

/**
 * 규칙을 규칙 문자열로 한 번 돌려 같은 모양으로 맞춘다. 온라인 참가자는 대기실의 규칙 문자열을 풀어 판 끝 검증을
 * 하는데, 방장이 고른 규칙 객체와 칸 순서가 다르면 다시 계산한 화면(JSON)이 받은 화면과 달라 보인다
 */
function canonicalRules(rules: OnecardRules): OnecardRules {
  const decoded = decodeOnecardRules(encodeOnecardRules(rules));
  return decoded.ok ? decoded.rules : rules;
}

/** 판 기록(내 자리에서 본 것). 원카드는 한 판이 한 게임이다 */
export interface OnecardRound {
  players: number;
  /** 내 등수(1부터) */
  rank: number;
  /** 남은 손패 장 수(다 냈으면 0, 파산은 파산할 때 장 수) */
  score: number;
  /** 다 냈다 */
  out: boolean;
  bankrupt: boolean;
  /** 내가 남을 잡은 횟수 */
  catches: number;
  /** 내가 잡힌 횟수 */
  caught: number;
  /** 내 헛외침 */
  falseShouts: number;
}

export interface OnecardGame {
  players: number;
  rank: number;
  won: boolean;
  retired: boolean;
}

export const onecardStats: KitStats<OnecardView, GameEvent> = {
  result: {
    unit: "round",
    outcome: (data) => ((data as OnecardRound).rank === 1 ? "win" : "loss"),
  },
  achievements: [
    anyRound<OnecardRound>(
      "catch-2",
      "두 번 잡기",
      "한 판에 다른 사람을 두 번 잡아요.",
      (r) => r.catches >= 2,
    ),
    anyRound<OnecardRound>(
      "clean-out",
      "깔끔한 1등",
      "한 번도 잡히지 않고 헛외침 없이 1등으로 다 내요.",
      (r) => r.rank === 1 && r.out && r.caught === 0 && r.falseShouts === 0,
    ),
  ],
  roundStarted: (events) => events.some((e) => e.type === "dealt"),
  roundEnded: (events) => events.some((e) => e.type === "ended"),
  gameEnded: (events) => events.some((e) => e.type === "ended"),
  roundNumber: () => 1,
  round(_start, end, events): OnecardRound | null {
    const result = end.result;
    // 그만둔 게임은 끝까지 치지 않은 판이라 결과가 없다. 그만둘 때의 등수는 남은 손패 장수로 매긴 것이고, 온라인
    // 멘탈 포커에서는 덱을 열지 않아 아무도 다시 계산하지 못한다(방장 화면 그대로가 된다).
    if (!result || end.retired) return null;
    const me = end.mySeat;
    return {
      players: end.rules.players,
      rank: result.ranks[me] ?? end.rules.players,
      score: result.scores[me] ?? 0,
      out: end.finished.includes(me),
      bankrupt: end.bankrupt.includes(me),
      catches: events.filter((e) => e.type === "caught" && e.seat === me)
        .length,
      caught: events.filter((e) => e.type === "caught" && e.target === me)
        .length,
      falseShouts: events.filter(
        (e) => e.type === "falseShout" && e.seat === me,
      ).length,
    };
  },
  game(view): OnecardGame {
    const rank = view.result?.ranks[view.mySeat] ?? view.rules.players;
    return {
      players: view.rules.players,
      rank,
      won: !view.retired && rank === 1,
      retired: view.retired === true,
    };
  },
};

/** 행동 한 줄 설명(복기) */
export function describeAction(action: Action): string {
  switch (action.type) {
    case "play":
      return action.suit
        ? `${cardName(action.card)} 냄, ${ro(SUIT_NAMES[action.suit])} 바꿈`
        : `${cardName(action.card)} 냄`;
    case "draw":
      return "먹음";
    case "shout":
      return action.rt !== undefined
        ? `원카드! (${(action.rt / 1000).toFixed(2)}초)`
        : "원카드!";
    case "timeout":
      return action.kind === "selfWindow"
        ? "본인 시간 끝"
        : action.kind === "raceWindow"
          ? "겨루기 시간 끝"
          : "잡기 시간 끝";
    case "raceEnd":
      return "누름 모으기 끝";
    case "reshuffle":
      return "버린 더미를 다시 섞음";
    case "claims":
      return `원카드! 청구 ${action.shouts.length}개`;
    case "retire":
      return "그만하기";
    case "resign":
      return "기권";
  }
}

/**
 * 그 걸음에 일어난 원카드 고유의 일(외침·잡기·헛외침·벌칙 장·공격으로 먹기·다시 섞기·다 냄·파산) 한 줄씩.
 * 판 위 다시 보기 막대 아래에 그 걸음 동안 남는다. 낸 카드·한 장 먹기는 판 위에 보여 적지 않는다
 */
export function onecardStepNotes(
  events: readonly GameEvent[],
  name: (seat: number) => string,
): string[] {
  const notes: string[] = [];
  // 누른 결과가 잡기·헛외침이면 그 줄이 누름을 대신한다(말풍선과 같다)
  const judged = new Set(
    events.flatMap((e) =>
      e.type === "caught" || e.type === "falseShout" ? [e.seat] : [],
    ),
  );
  for (const e of events) {
    switch (e.type) {
      case "shouted":
        if (!judged.has(e.seat)) notes.push(`${name(e.seat)}: 원카드!`);
        break;
      case "caught":
        notes.push(`${name(e.seat)}: ${name(e.target)} 잡음`);
        break;
      case "falseShout":
        notes.push(`${name(e.seat)}: 헛외침`);
        break;
      case "drew":
        if (e.reason === "caught")
          notes.push(`${name(e.seat)}: 잡혀서 벌칙 ${e.count}장`);
        else if (e.reason === "falseShout")
          notes.push(`${name(e.seat)}: 헛외침 벌칙 ${e.count}장`);
        else if (e.reason === "attack")
          notes.push(`${name(e.seat)}: 공격 ${e.count}장 먹음`);
        else if (e.reason === "reward")
          notes.push(`${name(e.seat)}: 남의 원카드!로 ${e.count}장`);
        break;
      case "reshuffled":
        notes.push(`버린 더미 ${e.count}장을 다시 섞음`);
        break;
      case "finished":
        notes.push(`${name(e.seat)}: 다 냄, ${e.place}등`);
        break;
      case "bankrupt":
        notes.push(`${name(e.seat)}: 파산`);
        break;
      default:
        break;
    }
  }
  return notes;
}

/** 다시 보기 해설: 지금은 상황만(고수 컴퓨터가 생기면 견준다) */
function explainOnecard(
  state: OnecardState,
  next: { seat: number; action: unknown },
  _after: OnecardState | null,
  _seed: number,
  name: (seat: number) => string,
): Commentary {
  const counts = state.hands.map((h, s) => `${name(s)} ${h.length}장`);
  return {
    situation: [
      `${name(next.seat)}: ${describeAction(next.action as Action)}`,
      counts.join(", "),
    ],
    verdict: null,
    reasons: [],
  };
}

const onecardVerifier = claimsVerifier<Action>(onecardClaims);

export const onecardKit: OnecardKit = {
  id: "onecard",
  createMatch: (rules, seed, extra) =>
    isFairPreset(extra)
      ? createFairMatch(canonicalRules(rules), extra)
      : createMatch(canonicalRules(rules), setupOf(seed, extra)),
  step,
  viewOf,
  replay: (rules, seed, log, extra) => {
    if (!isFairPreset(extra))
      return replay(canonicalRules(rules), setupOf(seed, extra), log);
    let { state } = createFairMatch(canonicalRules(rules), extra);
    for (const [index, entry] of log.entries()) {
      const result = step(state, entry.seat, entry.action);
      if (!result.ok) return { ok: false, index, error: result.error };
      state = result.state;
    }
    return { ok: true, state };
  },
  pendingSeats: (state) => {
    const seat = pendingSeat(state);
    return seat === null ? [] : [seat];
  },
  playerCount: (rules) => rules.players,
  encodeRules: encodeOnecardRules,
  // 온라인 방은 o2(반응 속도 겨루기)만 받는다. 옛 화면이 연 o1 방에 들어가면 판정이 어긋나므로 막는다
  // (옛 화면은 o2 문자열을 읽지 못해 새 방에 들어오지 못한다). 옛 기록 복기는 규칙 객체를 그대로 쓴다
  decodeRules: (text) => {
    const decoded = decodeOnecardRules(text);
    if (decoded.ok && !decoded.rules.race)
      return {
        ok: false,
        reason:
          "옛 원카드 방(o1)이에요. 방장이 새로고침해 새 방을 열어 주세요.",
      };
    return decoded;
  },
  startRules: ({ bankruptBack: _, ...rules }, room) =>
    room.bankruptBack && rules.bankruptAt > 0
      ? { ...rules, bankruptBack: true }
      : rules,
  startEvents: (view) => [
    {
      type: "dealt",
      first: view.turn,
      top: view.pile[0] as OnecardCard,
    },
  ],
  isOver: (view) => view.phase === "over",
  // 참가자가 방장에게 보내는 것은 차례 행동(내기·먹기)뿐이다. 시간 끝·다시 섞기·청구 묶음은 대국을 돌리는 기기(방장)가
  // 넣고, "원카드!"는 방장을 거치지 않는 청구(`claims`)로 모두에게 직접 보낸다(방장이 빼거나 순서를 바꾸지 못하게).
  guestMayAct: (action) => action.type === "play" || action.type === "draw",
  // "원카드!"는 누구나 언제든 친다(docs/42 B안 1번). 혼자 하기에서 쓴다
  offTurn: (_view, action) => action.type === "shout",
  hostAction: (action) =>
    action.type === "timeout" ||
    action.type === "raceEnd" ||
    action.type === "reshuffle" ||
    action.type === "claims" ||
    // 온라인 방의 사람 외침은 `claims`로만 들어오므로, 기록 속 `shout`은 방장 기기의 컴퓨터가 정한 시각에 친 것이다
    // (반응 시각은 다시 계산할 수 없어 컴퓨터 수 맞춰 보기에서 뺀다)
    action.type === "shout",
  claims: onecardClaims,
  // 판 끝 다시 계산: 사람 자리의 외침(`shout`)은 지어낸 것, 청구 묶음은 받은 발표와 차례·내용이 같아야 한다
  verifyUnsigned: (input) => onecardVerifier.verifyUnsigned(input),
  verifyUnsignedDone: (context, last) =>
    onecardVerifier.verifyUnsignedDone(context, last.turnNo),
  // 암호화방(멘탈 포커): 방장도 남의 패를 모른다. 다시 섞기는 새 섞기 사슬로(`autoAction`이 낸 다시 섞기를
  // 방장 진행이 받아 버린 더미를 알리고 그 조각의 자리 표로 바꾼다)
  loadFairTable: () => import("./fair-table").then((m) => m.onecardFairTable),
  retireAction: { type: "retire" },
  stats: onecardStats,
  botCanAct: (view) => view.phase === "play",
  review: {
    // 멘탈 포커 판의 판 패: 처음 덱(`preset`)과 다시 섞은 더미들(`refills`, fair-play OnecardRoundDeal과 같다)
    firstExtra: (deals) => (deals.get(1) as FairDeal | undefined)?.preset,
    prepare: (state, deals) =>
      withRefill(
        state,
        (deals.get(1) as FairDeal | undefined)?.refills[
          state.reshuffles ?? 0
        ] ?? null,
      ),
    cleanup: (state) => withRefill(state, null),
    realAction: (action) => realOnecardAction(action),
    situation: (state) => ({
      voids: state.hands.map(() => []),
      tally: state.hands.map((hand, seat) => ({
        seat,
        label: "남은 카드",
        value: `${hand.length}장`,
      })),
    }),
    describe: (action) => describeAction(action as Action),
    sortHand: (_state, cards) => sortOnecards(cards as OnecardCard[]),
    explain: explainOnecard,
    stepNotes: (events, name) => onecardStepNotes(events as GameEvent[], name),
  },
  botFor: (level) => toKitBot(onecardBotFor(level)),
  /** 한 장을 남기는 카드는 외침 창을 연다 */
  timedChoice: (view, action) =>
    action.type === "play" && view.handCounts[view.mySeat] === 2,
  /**
   * 외침 창(본인 시간 P·잡기 창 T, docs/42 B안 4·5·7번). 엔진은 시간을 재지 않고 열린 창만 알려 준다.
   * 대국을 돌리는 기기가 창 번호마다 시계를 걸고 다 되면 `timeout`을 넣는다. 창 번호는 P가 T로 바뀌면 새로 바뀐다
   */
  timers: (state) => {
    const windows = shoutWindows(state).map((w) => ({
      key: `w${w.id}`,
      seat: w.seat,
      ms: w.ms,
      action: { type: "timeout", kind: w.kind, target: w.seat } as Action,
    }));
    // o2: 모으는 누름(혼자 하기의 사람·방장 기기의 컴퓨터)은 모으는 시간이 끝나면 반응 시간 순으로 처리한다
    const gather = raceGather(state);
    return gather
      ? [
          ...windows,
          {
            key: `g${gather.since}`,
            seat: gather.seat,
            ms: gather.ms,
            action: { type: "raceEnd" } as Action,
          },
        ]
      : windows;
  },
  /** 더미가 바닥나면 버린 더미를 씨앗으로 다시 섞는다(혼자 하기·일반방). 멘탈 포커 판은 섞기 사슬로 바꾼다 */
  autoAction: (state, seed) => {
    const action = seededReshuffle(state, seed);
    return action ? { seat: state.turn, action } : null;
  },
  // 엔진은 다음 행동 앞에서 모으던 외침을 먼저 처리한다. 그 벌칙으로 더미가 바닥나면 그 행동을 거절하므로 따로 넣는다
  settleFirst: (state, seat) => {
    const gather = raceGather(state);
    if (!gather || state.phase !== "play" || state.turn !== seat) return null;
    const action: Action = { type: "raceEnd" };
    const settled = step(state, gather.seat, action);
    return settled.ok && settled.state.phase === "reshuffle"
      ? { seat: gather.seat, action }
      : null;
  },
};

/* ---------- 지표(내 기록) ---------- */

export interface OnecardSummary {
  games: number;
  wins: number;
  averageRank: number;
  outs: number;
  bankrupts: number;
  catches: number;
  caught: number;
  falseShouts: number;
  /** 최근 판(오래된 것부터, 1등 1·아니면 −1) */
  recent: number[];
}

export function summarizeOnecard(
  rounds: readonly RoundRecord[],
  _games: readonly GameRecord[],
): OnecardSummary {
  const all = rounds
    .filter((r) => r.game === "onecard")
    .map((r) => r.data as OnecardRound);
  const sum = (f: (r: OnecardRound) => number) =>
    all.reduce((n, r) => n + f(r), 0);
  return {
    games: all.length,
    wins: all.filter((r) => r.rank === 1).length,
    averageRank: all.length === 0 ? 0 : sum((r) => r.rank) / all.length,
    outs: all.filter((r) => r.out).length,
    bankrupts: all.filter((r) => r.bankrupt).length,
    catches: sum((r) => r.catches),
    caught: sum((r) => r.caught),
    falseShouts: sum((r) => r.falseShouts),
    recent: all.slice(-30).map((r) => (r.rank === 1 ? 1 : -1)),
  };
}
