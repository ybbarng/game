// 시험 도우미(시험·판 고르기에서만 불러 쓴다): 하트 「문 슛 막기와 순위 보며 두기」 단원에서 가르치는 개념마다 그 개념만 모르는 풀이.
// 풀이마다 이번 턴이 끝난 판을 보는 눈 하나만 틀리고, 그 뒤는 판 끝까지 바르게 읽는다(`@game/hearts-ai` `HeartsEndReader`).
// 남이 문 슛을 하면 나는 26점이고 그보다 많이 받을 수는 없으므로, 끝까지 읽은 점수가 26점보다 적은 카드가 곧 문 슛이 되지 않는 카드다.
import {
  type HeartsEnd,
  HeartsEndReader,
  heartsEndMoves,
  isHeartsEndOver,
  playHeartsEnd,
} from "@game/hearts-ai";
import {
  isHeart,
  isPenaltyCard,
  leadSuit,
  pointsOf,
  type Trick,
} from "@game/hearts-engine";
import { type Card, rankPower, suitOf } from "@game/mighty-engine";

import { ME } from "./hearts-record";
import type { StopConcept } from "./moon-stop-scenes";

/** 남이 문 슛을 했을 때 내가 받는 점수 */
export const MOON_POINTS = 26;

/** 점수 카드를 먹은 자리 */
const eatersOf = (taken: HeartsEnd["taken"]) =>
  taken.flatMap((cards, seat) => (cards.some(isPenaltyCard) ? [seat] : []));

/** 지금까지 점수 카드를 혼자 먹어 문 슛을 할 수 있는 남. 없으면 null */
export function shooterOf({ taken }: Pick<HeartsEnd, "taken">): number | null {
  const [first, ...rest] = eatersOf(taken);
  return first !== undefined && first !== ME && rest.length === 0
    ? first
    : null;
}

/** 이번 턴이 끝난 모습 */
export interface TurnEnd {
  after: HeartsEnd;
  trick: Trick;
  winner: number;
}

/** 요령과 틀린 생각이 같은 판을 되풀이해 묻는다. 판마다 한 번만 센다 */
const endsOf = new WeakMap<HeartsEnd, Map<Card, TurnEnd[]>>();

/** 그 카드를 냈을 때 이번 턴이 끝날 수 있는 모든 모습 */
export function turnEnds(state: HeartsEnd, card: Card): TurnEnd[] {
  const known = endsOf.get(state) ?? new Map<Card, TurnEnd[]>();
  endsOf.set(state, known);
  const ends = known.get(card) ?? listEnds(state, card);
  known.set(card, ends);
  return ends;
}

function listEnds(state: HeartsEnd, card: Card): TurnEnd[] {
  const next = playHeartsEnd(state, card);
  if (next.trickIndex > state.trickIndex)
    return [
      {
        after: next,
        trick: {
          leader: state.trick.leader,
          plays: [...state.trick.plays, { seat: state.turn, card }],
        },
        winner: next.turn,
      },
    ];
  return heartsEndMoves(next).flatMap((c) => listEnds(next, c));
}

const withPenalty = ({ trick }: TurnEnd) =>
  trick.plays.some((p) => isPenaltyCard(p.card));

/** 어떻게 끝나도 이번 턴에 문 슛이 막히는 카드 */
export const blocksNow = (state: HeartsEnd, card: Card) =>
  turnEnds(state, card).every((end) => shooterOf(end.after) === null);

/** 점수를 가장 많이 먹은 사람이 점수 카드를 혼자 먹은 줄로 잘못 본 판 */
function asIfAlone(state: HeartsEnd): HeartsEnd {
  const points = state.taken.map((cards) => pointsOf(cards, state.rules));
  const top = points.indexOf(Math.max(...points));
  if (top === ME) return state;
  const all = state.taken.flat().filter(isPenaltyCard);
  return {
    ...state,
    taken: state.taken.map((cards, seat) => [
      ...cards.filter((c) => !isPenaltyCard(c)),
      ...(seat === top ? all : []),
    ]),
  };
}

/** 문 슛이 없는 규칙으로 본 판 */
export const moonless = (state: HeartsEnd): HeartsEnd => ({
  ...state,
  rules: { ...state.rules, moon: "off" },
});

/** 낼 수 있는 카드마다, 남이 내 점수를 가장 많이 늘리려고 낼 때의 점수. `see`는 이번 턴이 끝난 판을 보는 눈 */
export function cardValues(
  state: HeartsEnd,
  see: (end: TurnEnd, card: Card) => number,
): { card: Card; value: number }[] {
  return heartsEndMoves(state).map((card) => ({
    card,
    value: Math.max(...turnEnds(state, card).map((end) => see(end, card))),
  }));
}

export const leastOf = (values: { card: Card; value: number }[]): Card[] => {
  const least = Math.min(...values.map((v) => v.value));
  return values.filter((v) => v.value === least).map((v) => v.card);
};

/** 모든 것을 알고 끝까지 읽어 내 점수가 가장 적은 카드들 */
export const leastCards = (state: HeartsEnd): Card[] =>
  leastOf(new HeartsEndReader(ME).values(state));

/** 그 개념만 모르는 풀이가 고르는 카드들 */
export function blindCards(concept: StopConcept, state: HeartsEnd): Card[] {
  // 이미 막힌 줄 모른다: 가장 많이 먹은 사람이 아직 문 슛을 할 수 있다고 본다
  if (concept === "already") return leastCards(asIfAlone(state));
  const reader = new HeartsEndReader(ME);
  const plain = new HeartsEndReader(ME);
  const shooter = shooterOf(state);
  if (shooter === null) return leastCards(state);
  const canBlockNow = heartsEndMoves(state).some((c) => blocksNow(state, c));
  return leastOf(
    cardValues(state, (end, card) => {
      const real = reader.value(end.after);
      switch (concept) {
        // 내가 한 장만 먹어도 막히는 줄 모른다: 먹은 점수만 떠안고 문 슛은 그대로라고 본다
        case "eat":
          return end.winner === ME && withPenalty(end) ? MOON_POINTS : real;
        // 나중에 막아도 되는 줄 모른다: 지금 막을 수 있는데 넘어가면 문 슛이 된다고 본다
        case "later":
          return canBlockNow && shooterOf(end.after) !== null
            ? MOON_POINTS
            : real;
        // 하트를 남겨야 막는 줄 모른다: 문 슛을 노리는 사람이 먹는 턴에 하트를 버려도 문 슛 걱정이 없다고 본다
        case "keep":
          return isHeart(card) &&
            leadSuit(end.trick) !== "H" &&
            end.winner === shooter
            ? plain.value(moonless(end.after))
            : real;
        // 다른 사람이 먹어도 막히는 줄 모른다
        case "give":
          return end.winner !== ME && end.winner !== shooter && withPenalty(end)
            ? MOON_POINTS
            : real;
      }
    }),
  );
}

/**
 * 나머지 두 사람이 문 슛을 함께 막으려고 낼 때도 문 슛이 되는가. 노리는 사람만 문 슛을 하려 하고, 나와 두 사람은 막으려 한다.
 * 단원은 두 사람이 돕는 셈이 되는 경우까지 보므로, 이것까지 같으면 두 사람이 어떻게 두든 답이 같다
 */
export function moonDespiteHelp(state: HeartsEnd, shooter: number): boolean {
  if (!eatersOf(state.taken).every((seat) => seat === shooter)) return false;
  if (isHeartsEndOver(state)) return true;
  const ends = heartsEndMoves(state).map((c) =>
    moonDespiteHelp(playHeartsEnd(state, c), shooter),
  );
  return state.turn === shooter ? ends.some(Boolean) : ends.every(Boolean);
}

/* ---------- 틀린 생각과 요령 ---------- */

const pickMost = (cards: readonly Card[], score: (c: Card) => number) => {
  const top = Math.max(...cards.map(score));
  return cards.filter((c) => score(c) === top);
};

/** 이번 턴만 볼 때, 남이 나를 가장 많이 먹이려 하면 먹는 점수 */
const turnPoints = (state: HeartsEnd, card: Card) =>
  Math.max(
    ...turnEnds(state, card).map((end) =>
      end.winner === ME
        ? pointsOf(
            end.trick.plays.map((p) => p.card),
            state.rules,
          )
        : 0,
    ),
  );

/** 그 카드를 내면 내가 이번 턴을 먹을 수 있는가 */
export const canWin = (state: HeartsEnd, card: Card) =>
  turnEnds(state, card).some((end) => end.winner === ME);

/** 이번 턴에 무늬가 없어 버리는 자리인가 */
export function isDiscard(state: HeartsEnd): boolean {
  const lead = leadSuit(state.trick);
  return (
    lead !== null && !heartsEndMoves(state).some((c) => suitOf(c) === lead)
  );
}

/** 틀린 보기마다 붙는 이름: 그 카드를 고르게 하는 틀린 생각 */
export const WRONG_IDEAS: Record<string, (state: HeartsEnd) => Card[]> = {
  "문 슛을 잊고 먹는 점수만 센다": (s) => leastCards(moonless(s)),
  "이번 턴에 먹는 점수만 본다": (s) =>
    pickMost(heartsEndMoves(s), (c) => -turnPoints(s, c)),
  "내가 먹어도 막히지 않는다": (s) => blindCards("eat", s),
  "많이 먹은 사람은 늘 문 슛을 할 수 있다": (s) => blindCards("already", s),
  "막을 수 있으면 지금 막아야 한다": (s) => blindCards("later", s),
  "먹을 수 있으면 먹는다": (s) => heartsEndMoves(s).filter((c) => canWin(s, c)),
  "하트는 버려도 된다": (s) => blindCards("keep", s),
  "내가 먹어야만 막힌다": (s) => blindCards("give", s),
  "높은 하트부터 버린다": (s) =>
    pickMost(heartsEndMoves(s), (c) => (isHeart(c) ? rankPower(c) : -1)),
  "점수 카드는 남에게 주지 않는다": (s) =>
    heartsEndMoves(s).filter((c) => !isPenaltyCard(c)),
  "가장 높은 카드부터 털어 낸다": (s) => pickMost(heartsEndMoves(s), rankPower),
  "가장 낮은 카드부터 낸다": (s) =>
    pickMost(heartsEndMoves(s), (c) => -rankPower(c)),
};

/** 끝까지 읽지 않고 고르는 한 줄짜리 요령 */
export const RULES_OF_THUMB: Record<string, (state: HeartsEnd) => Card[]> = {
  "먹는 카드": (s) => heartsEndMoves(s).filter((c) => canWin(s, c)),
  "먹지 않는 카드": (s) => heartsEndMoves(s).filter((c) => !canWin(s, c)),
  "이번 턴에 가장 많이 먹는 카드": (s) =>
    pickMost(heartsEndMoves(s), (c) => turnPoints(s, c)),
  "이번 턴에 가장 적게 먹는 카드": (s) =>
    pickMost(heartsEndMoves(s), (c) => -turnPoints(s, c)),
  "가장 높은 카드": (s) => pickMost(heartsEndMoves(s), rankPower),
  "가장 낮은 카드": (s) => pickMost(heartsEndMoves(s), (c) => -rankPower(c)),
  하트: (s) => heartsEndMoves(s).filter(isHeart),
  "하트가 아닌 카드": (s) => heartsEndMoves(s).filter((c) => !isHeart(c)),
  "점수 카드": (s) => heartsEndMoves(s).filter(isPenaltyCard),
  "점수 카드가 아닌 카드": (s) =>
    heartsEndMoves(s).filter((c) => !isPenaltyCard(c)),
  "가장 높은 하트": (s) => {
    const hearts = heartsEndMoves(s).filter(isHeart);
    return hearts.length > 0 ? pickMost(hearts, rankPower) : [];
  },
  "가장 낮은 하트": (s) => {
    const hearts = heartsEndMoves(s).filter(isHeart);
    return hearts.length > 0 ? pickMost(hearts, (c) => -rankPower(c)) : [];
  },
  "♥A": (s) => heartsEndMoves(s).filter((c) => c === "HA"),
  "♥A가 아닌 카드": (s) => heartsEndMoves(s).filter((c) => c !== "HA"),
  "하트가 아닌 가장 높은 카드": (s) => {
    const rest = heartsEndMoves(s).filter((c) => !isHeart(c));
    return rest.length > 0 ? pickMost(rest, rankPower) : [];
  },
  "하트가 아닌 가장 낮은 카드": (s) => {
    const rest = heartsEndMoves(s).filter((c) => !isHeart(c));
    return rest.length > 0 ? pickMost(rest, (c) => -rankPower(c)) : [];
  },
  "이번 턴에 막을 수 있으면 막는 카드": (s) =>
    heartsEndMoves(s).filter((c) => blocksNow(s, c)),
  "같은 무늬가 두 장 이상이면 그 가운데 높은 것": (s) =>
    twins(heartsEndMoves(s)).slice(-1),
  "같은 무늬가 두 장 이상이면 그 가운데 낮은 것": (s) =>
    twins(heartsEndMoves(s)).slice(0, 1),
  "같은 무늬가 두 장 이상이면 나머지 한 장": (s) => {
    const cards = heartsEndMoves(s);
    const same = twins(cards);
    return same.length > 0 ? cards.filter((c) => !same.includes(c)) : [];
  },
  // 여기부터 앞 단원이 가르친 차례와 요령
  "무엇부터 버릴까의 차례로 버린다": (s) =>
    isDiscard(s) ? byDumpOrder(s) : [],
  "먹지 않는 카드 가운데 가장 높은 것으로 피한다": duckHigh,
  "선이면 남이 먹을 수밖에 없는 카드로 선을 넘긴다": passLead,
  "앞 단원에서 배운 대로만 둔다": (s) =>
    isDiscard(s)
      ? byDumpOrder(s)
      : leadSuit(s.trick) === null
        ? passLead(s)
        : duckHigh(s),
  "나를 선으로 만들 가장 높은 카드부터 없앤다": (s) => {
    const others = s.hands.filter((_, seat) => seat !== ME).flat();
    const risky = heartsEndMoves(s).filter((c) =>
      others.some((o) => o[0] === c[0] && rankPower(o) < rankPower(c)),
    );
    return risky.length > 0 ? pickMost(risky, rankPower) : [];
  },
};

/** 1단원 「무엇부터 버릴까」: ♠Q → ♠Q가 나오지 않았으면 ♠A·♠K → 가장 높은 하트 → 적게 든 무늬의 높은 카드 */
function byDumpOrder(state: HeartsEnd): Card[] {
  const cards = heartsEndMoves(state);
  if (cards.includes("SQ")) return ["SQ"];
  const out = [
    ...state.taken.flat(),
    ...state.trick.plays.map((p) => p.card),
  ].includes("SQ");
  const high = cards.filter((c) => c === "SA" || c === "SK");
  if (!out && high.length > 0) return pickMost(high, rankPower);
  const hearts = cards.filter(isHeart);
  if (hearts.length > 0) return pickMost(hearts, rankPower);
  const held = (card: Card) => cards.filter((c) => c[0] === card[0]).length;
  return pickMost(
    pickMost(cards, (c) => -held(c)),
    rankPower,
  );
}

/** 2단원 아래로 피하기: 피할 수 있으면 그 가운데 가장 높은 카드, 없으면 가장 높은 카드 */
function duckHigh(state: HeartsEnd): Card[] {
  if (state.trick.plays.length === 0 || isDiscard(state)) return [];
  const cards = heartsEndMoves(state);
  const under = cards.filter((c) => !canWin(state, c));
  return pickMost(under.length > 0 ? under : cards, rankPower);
}

/** 판 끝 읽기: 그 무늬를 가진 사람에게 더 높은 카드만 있는 카드로 시작한다 */
function passLead(state: HeartsEnd): Card[] {
  if (state.trick.plays.length > 0) return [];
  return heartsEndMoves(state).filter((c) =>
    state.hands.some((hand, seat) => {
      const same = hand.filter((o) => o[0] === c[0]);
      return (
        seat !== ME &&
        same.length > 0 &&
        same.every((o) => rankPower(o) > rankPower(c))
      );
    }),
  );
}

/** 낼 수 있는 카드가 두 장 이상인 무늬의 카드. 낮은 카드부터 */
const twins = (cards: Card[]) =>
  cards
    .filter((c) => cards.filter((o) => o[0] === c[0]).length >= 2)
    .sort((a, b) => rankPower(a) - rankPower(b));
