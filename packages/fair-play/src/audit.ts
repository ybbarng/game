import {
  type Action,
  type Card,
  createMatch,
  type GameEvent,
  type MatchState,
  type PresetDeal,
  type RuleSet,
  step,
} from "@game/mighty-engine";
import { obj } from "@game/mighty-engine/josa";

import { cardText, slotOfToken } from "./blind";
import { type StepPromise, UNDONE_DIFFERS } from "./key-release";
import type { FairQuery } from "./messages";
import { nothingOpened } from "./nothing-opened";

/*
 * 진짜 카드로 다시 계산하기. 마지막 턴에 모두 열쇠를 공개하면 그 판의 실제 패를 안다.
 * 행동 기록을 실제 패로 처음부터 다시 돌려, 자리 표로 진행한 것과 맞는지 보고 어긋나면 누구 탓인지 짚는다.
 * - 다시 돌리다 규칙에 맞지 않는 행동이 나오면: 그 행동을 한 자리(무늬 안 따르기 등)
 * - 죽이기에서 진짜로는 죽었어야 할 사람이 있으면: 그 카드를 갖고도 없다고 한 자리
 * - 진짜로는 프렌드가 드러났어야 하면: 점수를 따고도 프렌드라고 밝히지 않은 자리
 * - 그 밖에 다르면: 진행을 맡은 방장
 * 받은 화면만 보는 참가자 기기는 「방장이 답을 받고도 숨긴 것」과 「그 자리가 거짓으로 답한 것」을 가리지 못한다.
 * 그 자리 본인 기기는 자기가 보낸 답으로, 다른 참가자 기기는 그 사람에게 직접 들은 답으로 가린다(`OwnAnswers`, `ownAnswer`).
 */

/** 참가자 기기가 방장 물음에 보낸 답 하나(그 기기만 안다) */
export interface SentAnswer {
  query: FairQuery;
  /** 「갖고 있다(프렌드다)」고 답했나 */
  have: boolean;
  /**
   * 방장이 이 답을 받았다고 볼 수 있나: 끊기지 않고 제때(방장이 기다리는 시간보다 한참 먼저) 다음 화면이 왔다.
   * 아니면 답이 닿기 전에 끊겼거나 방장이 기다리다 넘어갔을 수 있다
   */
  delivered: boolean;
}

/** 때에 맞아 사실대로 답해 준 물음 하나. 방장은 그 걸음을 해야 한다 */
export interface AnsweredQuery {
  query: FairQuery;
  /** 답할 때의 기록 길이. 다음 걸음이 기록의 이 자리(0부터)에 들어간다 */
  at: number;
  /** 방장이 하겠다고 한 걸음. 예전 화면의 방장은 싣지 않아 null */
  by: StepPromise | null;
  /** 답한 뒤 방장이 새로고침했나(이 기기가 본 방장 연결이 바뀌었다) */
  hostReloaded: boolean;
  /** 새 연결의 방장이 약속한 걸음을 하기 앞에서 이어 갔나. 다른 걸음을 했어도 누구 탓인지 모른다 */
  undone?: true;
}

/** 이 기기 자리와 그 자리가 보낸 답 */
export interface OwnAnswers {
  seat: number;
  answers: readonly SentAnswer[];
  /** 없으면 보지 않는다 */
  queries?: readonly AnsweredQuery[];
  /** 다른 참가자 자리와 그 사람들에게 직접 들은 답. 없으면 받은 화면만으로 짚는다 */
  others?: { seats: readonly number[]; heard: readonly HeardAnswer[] };
}

/** 다른 참가자가 방장 물음에 한 답. 그 사람에게 직접 듣는다 */
export interface HeardAnswer {
  seat: number;
  /** 그 사람이 답에 실은 물음. 내가 받은 물음과 다를 수 있다 */
  query: FairQuery;
  have: boolean;
}

/** 방장이 묻기만 하고 그 걸음을 하지 않았다 */
export const askedForNothing = (query: FairQuery): string =>
  query.kind === "kill"
    ? `방장이 죽이기 없이 ${cardText(query.card)}의 주인을 물었어요(남의 카드 떠보기).`
    : "방장이 프렌드인지 물을 때 말한 카드로 턴을 끝내지 않았어요(남의 카드 떠보기).";

/** 물음에 답했는데 그 걸음이 기록에 없고, 방장이 무엇에 쓰는지 알리지 않았다 */
export const QUERY_USE_UNKNOWN =
  "방장이 물은 것을 어떤 행동에 썼는지 기록에서 찾지 못했어요.";

/**
 * 내가 답해 준 물음의 걸음이 기록에 있는지 본다. 답만 듣고 그 걸음을 하지 않으면 남의 카드를 떠본 것이다.
 * - 걸음을 약속한 방장: 기록의 그 자리에 약속한 행동이 있어야 한다. 묻는 동안 게임을 그만뒀으면 괜찮다(그 자리에
 *   그만두기가 있다). 기록만 보면 되므로 카드를 다 열지 못해 다시 계산하지 못한 판도 본다. 되돌려진 약속이면 자리 없는
 *   실패로 둔다
 * - 약속하지 않는 예전 화면의 방장: 답한 뒤 첫 걸음에서 그 카드를 썼어야 한다. 새로고침하면 다른 걸음을 할 수 있어,
 *   새로고침했거나 그 판의 다른 걸음에서 썼거나 그 판에서 그만뒀거나 어느 판인지 모르는 걸음이 있으면 확인하지 못한
 *   것으로 둔다
 * `states`는 걸음마다의 상태(`checkReplay`)로, 카드를 모르는 판 앞에서 끝난다. 아직 하는 중인 판의 물음은 보지 않는다
 */
export function unusedQuery(
  queries: readonly AnsweredQuery[],
  log: readonly FairLogged[],
  states: readonly MatchState[],
):
  | { ok: true; unchecked?: string }
  | { ok: false; index: number; seat: 0 | null; reason: string } {
  const last = log.length - 1;
  const quit = log[last]?.action.type === "retire";
  const over = quit || states.at(-1)?.round.phase === "gameOver";
  const known = states.at(-1)?.roundNumber ?? 1;
  /** `index`번째 걸음을 이 판에서 했을 수 있나. 다시 계산하지 못한 걸음은 아는 마지막 판이거나 그 뒤의 판이다 */
  const mayBeIn = (deal: number, index: number) => {
    const state = states[index];
    return state ? state.roundNumber === deal : deal >= known;
  };
  const indexOf = (at: number) => Math.max(0, Math.min(at, last));
  let unchecked: string | undefined;
  let undoneAt: number | null = null;
  for (const { query, at, by, hostReloaded, undone } of queries) {
    const { deal } = query;
    if (by) {
      const done = log[by.at];
      if (
        done
          ? done.action.type === "retire" || isPromised(done, by, query)
          : !over
      )
        continue;
      if (undone) {
        undoneAt ??= indexOf(by.at);
        continue;
      }
    } else {
      if (!over && deal >= known) continue;
      const done = log[at];
      if (done && usesQuery(query, done.action)) continue;
      const elsewhere = log.some(
        ({ action }, i) => mayBeIn(deal, i) && usesQuery(query, action),
      );
      const cut = states.length <= last && deal >= known;
      if (elsewhere || hostReloaded || cut || (quit && mayBeIn(deal, last))) {
        unchecked = QUERY_USE_UNKNOWN;
        continue;
      }
    }
    return {
      ok: false,
      index: indexOf(by?.at ?? last),
      seat: 0,
      reason: askedForNothing(query),
    };
  }
  if (undoneAt !== null)
    return { ok: false, index: undoneAt, seat: null, reason: UNDONE_DIFFERS };
  return unchecked ? { ok: true, unchecked } : { ok: true };
}

/** 물은 카드를 쓰는 행동인가(그 카드의 죽이기, 프렌드 물음에서 말한 자리의 카드 내기) */
export const usesQuery = (query: FairQuery, action: unknown): boolean => {
  const { type, card, deckSlot } = action as {
    type?: unknown;
    card?: unknown;
    deckSlot?: unknown;
  };
  return query.kind === "kill"
    ? type === "kill" && card === query.card
    : type === "play" && deckSlot === query.slot;
};

const isPromised = (
  done: FairLogged,
  by: StepPromise,
  query: FairQuery,
): boolean =>
  done.seat === by.seat &&
  usesQuery(query, done.action) &&
  JSON.stringify(done.action) === JSON.stringify(by.action);

/**
 * 진짜 카드로는 `seat`가 드러났어야(죽었어야) 하는데 숨겨졌을 때, 본인 기기가 보낸 답으로 가린다.
 * - "answered": 「있다」고 답했고 방장이 받았다고 볼 수 있다(방장 탓)
 * - "lied": 「없다」고 답했다(그 자리 탓, 다른 기기와 같다)
 * - "unsure": 답하지 않았거나(물음이 오지 않음, 새로고침해 기록을 잃음) 닿았는지 모른다(자기를 탓하지 않는다)
 * 다른 참가자의 자리면 그 사람에게 직접 들은 답으로 본다. 「없다」만 들었으면 "lied", 듣지 못했거나 「있다」도 들었으면
 * "unsure"(답이 방장에게 늦었을 수 있다). 컴퓨터 자리는 방장 기기라 null(받은 화면만으로 짚는다)
 */
export function ownAnswer(
  own: OwnAnswers | undefined,
  seat: number,
  matches: (query: FairQuery) => boolean,
): "answered" | "lied" | "unsure" | null {
  if (!own) return null;
  if (own.seat !== seat) {
    if (!own.others?.seats.includes(seat)) return null;
    const heard = own.others.heard.filter(
      (a) => a.seat === seat && matches(a.query),
    );
    return heard.length > 0 && heard.every((a) => !a.have) ? "lied" : "unsure";
  }
  const sent = own.answers.filter((a) => matches(a.query)).at(-1);
  if (!sent) return "unsure";
  if (!sent.have) return "lied";
  return sent.delivered ? "answered" : "unsure";
}

const killHidden = (card: Card) =>
  `죽이기에 불린 ${obj(cardText(card))} 갖고 있으면서 없다고 했어요.`;
const killAnswered = (card: Card) =>
  `죽이기에 불린 ${obj(cardText(card))} 가졌다고 답했는데 방장이 죽이기를 실패로 했어요.`;
const killUnsure = (card: Card) =>
  `죽이기에 불린 ${obj(cardText(card))} 가진 사람이 있었는데 죽이기가 실패로 됐고, 누구 탓인지 가릴 수 없어요.`;

/** 한 판(나눠 주기 한 번)의 실제 패 */
export interface RoundDeal {
  /** 처음 나눈 패(실제 카드) */
  deal: PresetDeal;
  /** 6·7마 죽이기 뒤 다시 나눈 순서(실제 카드) */
  redeal?: Card[];
  /** 자리 → 카드. 기록 속 자리 표(버린 카드)를 진짜 카드로 바꾼다 */
  cards: ReadonlyMap<number, Card>;
}

export interface FairLogged {
  seat: number;
  action: Action;
  bot?: true;
}

export type ReplayCheck =
  | {
      ok: true;
      /** 다시 계산한 마지막 상태. 첫 판 패도 모르면(첫 판 도중에 그만둠) null */
      state: MatchState | null;
      /** 걸음마다의 상태(첫 상태 포함). 화면 비교에 쓴다 */
      states: MatchState[];
      /** 다시 계산한 기록 수. 아직 패를 모르는 판에 들어서면 거기서 멈춘다 */
      upTo: number;
    }
  | { ok: false; index: number; seat: number | null; reason: string };

/** 기록 속 자리 표를 진짜 카드로 바꾸고, 엔진이 모르는 칸(카드 자리)을 뺀다 */
export function realAction(
  action: Action,
  cards: ReadonlyMap<number, Card>,
): Action {
  const swap = (c: Card) => {
    const slot = slotOfToken(c);
    return slot === null ? c : (cards.get(slot) ?? c);
  };
  switch (action.type) {
    case "exchange":
      return { ...action, discard: action.discard.map(swap) };
    case "play": {
      const { deckSlot: _, ...rest } = action as Action & { deckSlot?: number };
      return rest as Action;
    }
    default:
      return action;
  }
}

/** 사건 비교용: 같은 판단인지만 본다 */
function decisive(events: readonly GameEvent[]): string {
  return JSON.stringify(
    events
      .filter(
        (e) =>
          e.type === "killAttempt" ||
          e.type === "friendRevealed" ||
          e.type === "trickWon" ||
          e.type === "played" ||
          e.type === "elected",
      )
      .map((e) => (e.type === "played" ? { ...e, slot: null } : e)),
  );
}

/**
 * `deals`는 판 번호(1부터) → 실제 패. 아직 모르는 판(앞으로 나눌 판, 끝까지 치지 않은 판)은 비워 둔다.
 * 첫 판도 다른 판과 같다: 패를 모르면 처음에서 멈춘다(`nothingOpened`).
 * `observed`가 있으면 자리 표로 진행할 때 나온 사건과 걸음마다 맞춰 본다.
 * `own`은 참가자 본인 기기가 보낸 답(죽이기에 정직하게 답했는데 숨겨졌으면 방장을 짚는다, `ownAnswer`).
 */
export function checkReplay(
  rules: RuleSet,
  seed: number,
  log: readonly FairLogged[],
  deals: ReadonlyMap<number, RoundDeal>,
  observed?: readonly (readonly GameEvent[])[],
  own?: OwnAnswers,
): ReplayCheck {
  const first = deals.get(1);
  if (!first) return nothingOpened();
  let state = createMatch({ rules, seed, presetDeal: first.deal }).state;
  const states = [state];
  /** 바로 앞 걸음이 진짜 카드로는 성공한 죽이기였다(죽었어야 할 자리와 불린 카드, 판 번호) */
  let lastKill: { killed: number; card: Card; round: number } | null = null;
  for (const [index, entry] of log.entries()) {
    const round = state.roundNumber;
    const current = deals.get(round);
    if (!current) return { ok: true, state, states, upTo: index };
    state.presetDeal = deals.get(round + 1)?.deal ?? null;
    if (state.round.phase === "kill" && current.redeal)
      state.presetRedeal = current.redeal;
    else delete state.presetRedeal;
    // 이 걸음이 새 판을 여는데 그 판 패를 아직 모르면 여기서 멈춘다(엔진이 시드로 섞어 버리지 않게).
    const action = realAction(entry.action, current.cards);
    const opensRound = (s: MatchState) => s.roundNumber !== round;
    const result = step(state, entry.seat, action);
    if (!result.ok) {
      // 걸음별 사건이 없는 기기(참가자): 진짜로는 죽이기가 성공했는데 기록에 죽이기가 또 있으면
      // 자리 표 진행에서는 실패했다는 뜻이다. 불린 카드를 갖고도 없다고 한 자리 탓이다.
      // 다만 그 자리 본인 기기는 자기 답을 안다: 「있다」고 답했으면 방장이 숨긴 것이다.
      if (lastKill && action.type === "kill") {
        const { killed, card, round: killRound } = lastKill;
        const mine = ownAnswer(
          own,
          killed,
          (q) => q.kind === "kill" && q.deal === killRound && q.card === card,
        );
        const blame =
          mine === "answered"
            ? { seat: 0, reason: killAnswered(card) }
            : mine === "unsure"
              ? { seat: null, reason: killUnsure(card) }
              : { seat: killed, reason: killHidden(card) };
        return { ok: false, index: index - 1, ...blame };
      }
      return {
        ok: false,
        index,
        seat: entry.seat,
        reason: `진짜 카드로 다시 계산하니 규칙에 맞지 않는 행동이었다(${result.error})`,
      };
    }
    const kill = result.events.find((e) => e.type === "killAttempt");
    lastKill =
      kill?.type === "killAttempt" && kill.killed !== null
        ? { killed: kill.killed, card: kill.card, round }
        : null;
    if (opensRound(result.state) && !deals.has(result.state.roundNumber))
      return { ok: true, state, states, upTo: index };
    const seen = observed?.[index];
    if (seen && decisive(seen) !== decisive(result.events)) {
      const blame = blameOf(result.events, seen, entry.seat);
      return { ok: false, index, ...blame };
    }
    // 판을 새로 시작하지 않았으면 다음 판 패는 넣지 않은 상태로 둔다(자리 표 진행과 같게).
    if (result.state.roundNumber === round) result.state.presetDeal = null;
    delete result.state.presetRedeal;
    state = result.state;
    states.push(state);
  }
  return { ok: true, state, states, upTo: log.length };
}

/** 프렌드가 점수를 따고도 밝히지 않았을 때(방장 길 `blameOf`와 참가자 길 `hiddenFriend`가 함께 쓴다) */
export const FRIEND_HIDDEN = "프렌드인데 점수를 따고도 밝히지 않았어요.";
/** 프렌드 본인 기기: 물음에 프렌드라고 답했는데 받은 화면이 숨겼다(`ownAnswer` "answered") */
export const FRIEND_ANSWERED = "프렌드라고 답했는데 방장이 밝히지 않았어요.";
/** 프렌드 본인 기기: 답이 방장에게 닿았는지 모른다(`ownAnswer` "unsure") */
export const FRIEND_UNSURE =
  "프렌드가 점수를 땄는데 드러나지 않았고, 누구 탓인지 가릴 수 없어요.";

/** 받은 화면에서 프렌드 공개를 보는 데 쓰는 칸 */
export interface SeenFriendView {
  roundNumber: number;
  trickIndex: number;
  friendRevealed: boolean;
}

/**
 * 걸음별 사건이 없는 기기(참가자)의 프렌드 숨기기 찾기. 진짜 카드로는 턴이 끝나며 프렌드가 드러났는데(점수를 따
 * 드러남, `revealFriendOnScore`), 그 뒤 턴의 받은 화면이 여전히 프렌드를 숨겼으면 자리 표 진행에서는 드러나지 않았다는
 * 뜻이다. 방장 물음에 프렌드 카드를 갖고도 아니라고 한 그 자리 탓이다(죽이기의 `lastKill`과 같은 판단).
 * 이것 없이는 그 뒤 컴퓨터 수·화면이 다시 계산한 것과 달라 정직한 방장을 짚는다.
 * 받은 화면만으로는 방장이 답을 받고도 숨긴 것과 프렌드가 거짓으로 답한 것이 같아 보인다. 프렌드 본인 기기는
 * 그 턴 물음(턴을 끝낸 카드 자리 `deckSlot`)에 보낸 답(`own`)으로 가린다(`ownAnswer`).
 * `states`는 `checkReplay`가 돌려준 걸음마다의 상태(`states[i + 1]`이 기록 i 뒤), `log`는 그 기록
 */
export function hiddenFriend(
  states: readonly MatchState[],
  seen: readonly SeenFriendView[],
  log: readonly FairLogged[] = [],
  own?: OwnAnswers,
): { index: number; seat: number | null; reason: string } | null {
  for (let i = 0; i + 1 < states.length; i++) {
    const before = states[i] as MatchState;
    const after = states[i + 1] as MatchState;
    if (before.round.friendRevealed || !after.round.friendRevealed) continue;
    const friend = after.round.friend;
    if (friend === null || after.roundNumber !== before.roundNumber) continue;
    const hidden = seen.some(
      (v) =>
        v.roundNumber === before.roundNumber &&
        v.trickIndex > before.round.trickIndex &&
        !v.friendRevealed,
    );
    if (!hidden) continue;
    const slot = (log[i]?.action as { deckSlot?: number } | undefined)
      ?.deckSlot;
    const mine = ownAnswer(
      own,
      friend,
      (q) =>
        q.kind === "friend" &&
        q.deal === before.roundNumber &&
        q.seat === friend &&
        slot !== undefined &&
        q.slot === slot,
    );
    if (mine === "answered")
      return { index: i, seat: 0, reason: FRIEND_ANSWERED };
    if (mine === "unsure")
      return { index: i, seat: null, reason: FRIEND_UNSURE };
    return { index: i, seat: friend, reason: FRIEND_HIDDEN };
  }
  return null;
}

function blameOf(
  real: readonly GameEvent[],
  seen: readonly GameEvent[],
  actor: number,
): { seat: number; reason: string } {
  const realKill = real.find((e) => e.type === "killAttempt");
  const seenKill = seen.find((e) => e.type === "killAttempt");
  if (
    realKill?.type === "killAttempt" &&
    seenKill?.type === "killAttempt" &&
    realKill.killed !== seenKill.killed &&
    realKill.killed !== null
  )
    return { seat: realKill.killed, reason: killHidden(realKill.card) };
  const realFriend = real.find((e) => e.type === "friendRevealed");
  const seenFriend = seen.find((e) => e.type === "friendRevealed");
  if (
    realFriend?.type === "friendRevealed" &&
    realFriend.seat !== null &&
    seenFriend === undefined
  )
    return {
      seat: realFriend.seat,
      reason: FRIEND_HIDDEN,
    };
  return {
    seat: 0,
    reason: `방장이 진행한 결과가 진짜 카드로 다시 계산한 것과 달라요(${actor}번 차례).`,
  };
}
