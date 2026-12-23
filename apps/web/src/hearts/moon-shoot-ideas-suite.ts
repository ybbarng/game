// 시험 도우미(시험·판 고르기에서만 불러 쓴다): 하트 「문 슛 노리기」 단원에서 가르치는 개념마다 그 개념만 모르는 풀이와, 이름 붙은 틀린
// 생각, 끝까지 읽지 않는 요령. 나 혼자 점수 카드를 먹어 온 판만 다루므로, 끝까지 읽은 점수(`@game/hearts-ai` `HeartsEndReader`)가 0점인
// 카드가 곧 다른 세 사람이 어떻게 내도 문 슛이 되는 카드다.
import {
  type HeartsEnd,
  HeartsEndReader,
  heartsEndMoves,
  isHeartsEndOver,
  playHeartsEnd,
} from "@game/hearts-ai";
import { isHeart, isPenaltyCard } from "@game/hearts-engine";
import { type Card, rankPower, suitOf } from "@game/mighty-engine";

import { ME } from "./hearts-record";
import type { ShootConcept } from "./moon-shoot-scenes";
import {
  canWin,
  cardValues,
  leastCards,
  leastOf,
  MOON_POINTS,
  moonless,
  RULES_OF_THUMB,
  type TurnEnd,
  turnEnds,
} from "./moon-stop-ideas-suite";

/** 문 슛이 깨진 것과 똑같이 나쁘다고 보는 점수. 판에서 받을 수 있는 가장 많은 점수보다 적지 않다 */
const LOST = MOON_POINTS;

/** 남에게 남은 카드 */
export const theirCards = (state: HeartsEnd): Card[] =>
  state.hands.filter((_, seat) => seat !== ME).flat();

/** 내가 시작했는데 아무도 그 무늬를 따라 내지 못한 턴인가 */
const nobodyFollowed = ({ trick }: TurnEnd, card: Card) =>
  trick.leader === ME &&
  trick.plays.every((p) => p.seat === ME || suitOf(p.card) !== suitOf(card));

/** 판마다 읽은 것을 함께 쓴다. 개념과 틀린 생각이 같은 판을 되풀이해 읽는다 */
const readers = new WeakMap<HeartsEnd, HeartsEndReader>();
export function readerOf(state: HeartsEnd): HeartsEndReader {
  const reader = readers.get(state) ?? new HeartsEndReader(ME);
  readers.set(state, reader);
  return reader;
}

/** 그 개념만 모르는 풀이가 고르는 카드들. 이번 턴이 끝난 판을 보는 눈 하나만 틀리고, 그 뒤는 바르게 읽는다 */
export function blindShoot(concept: ShootConcept, state: HeartsEnd): Card[] {
  const reader = readerOf(state);
  const values = cardValues(state, (end, card) => {
    const real = reader.value(end.after);
    const moon = real === 0;
    switch (concept) {
      // 하트를 내는 차례가 상관없는 줄 안다. 아래에서 모든 하트를 가장 높은 하트와 같게 본다
      case "top":
        return real;
      // 남에게 그 무늬가 없으면 낮은 카드도 이기는 줄 모른다: 아무도 따라 내지 못한 턴을 진 것으로 본다
      case "bare":
        return moon && nobodyFollowed(end, card) ? LOST : real;
      // 점수 카드가 나오지 않는 턴은 져도 되는 줄 모른다: 한 턴이라도 지면 문 슛이 깨진다고 본다
      case "lose":
        return moon && end.winner !== ME ? LOST : real;
      // 문 슛이 안 되면 몇 점을 받든 같다고 본다
      case "stop":
        return moon ? 0 : LOST;
    }
  });
  if (concept !== "top") return leastOf(values);
  const top = pickHighestHeart(heartsEndMoves(state))[0];
  const best = values.find((v) => v.card === top)?.value;
  return leastOf(
    values.map((v) =>
      isHeart(v.card) && best !== undefined ? { ...v, value: best } : v,
    ),
  );
}

const pickHighestHeart = (cards: readonly Card[]) =>
  cards
    .filter(isHeart)
    .sort((a, b) => rankPower(b) - rankPower(a))
    .slice(0, 1);

/** 남이 어떻게든 도와주면 문 슛이 되는가 */
export function couldShoot(state: HeartsEnd): boolean {
  if (state.taken.some((t, seat) => seat !== ME && t.some(isPenaltyCard)))
    return false;
  if (isHeartsEndOver(state)) return true;
  return heartsEndMoves(state).some((c) => couldShoot(playHeartsEnd(state, c)));
}

/** 내 턴이 되지 않을 수도 있는 카드 */
const canLose = (state: HeartsEnd, card: Card) =>
  turnEnds(state, card).some((end) => end.winner !== ME);

/** 틀린 보기마다 붙는 이름: 그 카드를 고르게 하는 틀린 생각 */
export const SHOOT_WRONGS: Record<string, (state: HeartsEnd) => Card[]> = {
  "하트는 어느 것부터 내도 같다": (s) => blindShoot("top", s),
  "낮은 카드로 시작하면 진다": (s) => blindShoot("bare", s),
  "한 턴이라도 지면 문 슛이 깨진다": (s) => blindShoot("lose", s),
  "문 슛이 안 되면 몇 점이든 같다": (s) => blindShoot("stop", s),
  "남이 도와주면 문 슛이 되는 카드를 낸다": (s) =>
    heartsEndMoves(s).filter((c) => couldShoot(playHeartsEnd(s, c))),
  "질 카드부터 털어 낸다": (s) =>
    heartsEndMoves(s).filter((c) => canLose(s, c)),
  "먹을 수 있으면 먹는다": (s) => heartsEndMoves(s).filter((c) => canWin(s, c)),
  "하트는 아껴 둔다": (s) => heartsEndMoves(s).filter((c) => !isHeart(c)),
  "문 슛을 잊고 먹는 점수만 센다": (s) => leastCards(moonless(s)),
};

/** 이 단원이 가르친 차례를 끝까지 읽지 않고 외워서만 쓴다: 내 하트가 가장 높으면 그 하트, 아니면 가장 높은 카드 */
const byHeart = (s: HeartsEnd): Card[] => {
  const top = pickHighestHeart(heartsEndMoves(s));
  const theirs = theirCards(s).filter(isHeart);
  return top.every((c) => theirs.every((o) => rankPower(o) < rankPower(c))) &&
    top.length > 0
    ? top
    : (RULES_OF_THUMB["가장 높은 카드"]?.(s) ?? []);
};

/** 끝까지 읽지 않고 고르는 한 줄짜리 요령. 「문 슛 막기」 단원의 요령을 함께 쓴다 */
export const SHOOT_THUMBS: Record<string, (state: HeartsEnd) => Card[]> = {
  ...RULES_OF_THUMB,
  "내 하트가 가장 높으면 그 하트, 아니면 가장 높은 카드": byHeart,
  "내 하트가 가장 높으면 그 하트, 아니면 가장 낮은 카드": (s) => {
    const top = byHeart(s);
    return top.every(isHeart) && top.length > 0
      ? top
      : (RULES_OF_THUMB["가장 낮은 카드"]?.(s) ?? []);
  },
  "이번 턴을 틀림없이 먹는 카드": (s) =>
    heartsEndMoves(s).filter((c) => !canLose(s, c)),
  "이번 턴을 질 수도 있는 카드": (s) =>
    heartsEndMoves(s).filter((c) => canLose(s, c)),
  "하트가 한 장뿐이면 하트, 아니면 하트가 아닌 카드": (s) => {
    const cards = heartsEndMoves(s);
    const hearts = cards.filter(isHeart);
    return hearts.length === 1 ? hearts : cards.filter((c) => !isHeart(c));
  },
};
