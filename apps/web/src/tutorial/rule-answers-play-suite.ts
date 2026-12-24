/*
 * 시험 도우미(시험에서만 불러 쓴다): 패 세기, 간과 흘리기, 남은 카드 세기, 확률, 공약 높이기 문제의 답을 **주어진 규칙으로** 엔진에 물어
 * 구한다. rule-answers-suite.ts가 다른 단원 것과 함께 모아 쓴다.
 */
import {
  type Card,
  countPoints,
  fullDeck,
  type Goal,
  isJoker,
  isPointCard,
  JOKER,
  jokerCallOf,
  type Kiruda,
  type MatchState,
  mightyOf,
  playableCards,
  presetRules,
  type RuleSet,
  rankPower,
  SUITS,
  type Suit,
  scoreRound,
  step,
  suitOf,
} from "@game/mighty-engine";

import { cardLabel, cardTipText, setSlangTerms } from "@/game/terms";

import type { BidAsked } from "./bid-count-quiz";
import { choiceTexts } from "./bid-value-lessons";
import {
  type Plan,
  signed,
  type BidProblem as ValueProblem,
  type Who,
} from "./bid-value-quiz";
import type { CountAsked } from "./count-quiz";
import { ME, type RecordGame, replayGame, sceneOf } from "./mighty-record";
import { countWorlds, type Found } from "./odds-exact-suite";
import { isCompare, type OddsAsked } from "./odds-quiz";
import { bidsAfter, rulingWins, winnerOf } from "./plain-answers-suite";
import type { RuffAsked } from "./ruff-quiz";
import { Worlds } from "./void-worlds-suite";

const STANDARD = presetRules("standard5");

/* ---------- 내 패 세기 ---------- */

const ctx = (rules: RuleSet, kiruda: Kiruda, trickIndex = 1) => ({
  rules,
  kiruda,
  trickIndex,
});
const plain = (cards: Card[]) => ({
  cards,
  jokerSuit: null,
  jokerCalled: false,
});
const beats = (rules: RuleSet, kiruda: Kiruda, lead: Card, card: Card) =>
  winnerOf(kiruda, [lead, card], rules) === card;

/** 둘째 턴에 선으로 낸 카드를 이길 수 있는, 내 손에 없는 카드 */
export const beaters = (
  hand: readonly Card[],
  kiruda: Kiruda,
  card: Card,
  rules: RuleSet = STANDARD,
) =>
  fullDeck().filter((c) => !hand.includes(c) && beats(rules, kiruda, card, c));

/** 그 무늬가 나올 때마다 따라 내며 처음 기루다를 낼 수 있는 때(1부터) */
export function firstRuff(
  hand: readonly Card[],
  kiruda: Suit,
  suit: Suit,
  rules: RuleSet = STANDARD,
): number {
  let left = [...hand];
  for (let n = 1; ; n++) {
    const lead = fullDeck().find(
      (c) => suitOf(c) === suit && !hand.includes(c),
    );
    const can = playableCards(
      ctx(rules, kiruda, n),
      left,
      plain([lead as Card]),
    );
    if (can.some((c) => suitOf(c) === kiruda)) return n;
    const follow = can.find((c) => suitOf(c) === suit);
    left = left.filter((c) => c !== follow);
  }
}

export const strongIn = (
  hand: readonly Card[],
  kiruda: Kiruda,
  rules: RuleSet = STANDARD,
) =>
  hand.filter(
    // 기루다 A를 이기는 것이 마이티와 조커다
    (c) =>
      isJoker(c) ||
      (kiruda !== "NT" &&
        c !== `${kiruda}A` &&
        beats(rules, kiruda, `${kiruda}A` as Card, c)),
  );

export function bidCountAnswer(
  asked: BidAsked,
  rules: RuleSet = STANDARD,
): string {
  switch (asked.kind) {
    case "room": {
      const counts = Array.from({ length: 21 }, (_, n) => n);
      const lost = counts.filter((n) => rulingWins(asked.goal, 20 - n, rules));
      return asked.side === "max"
        ? `${Math.max(...lost)}장`
        : `${Math.min(...counts.filter((n) => !lost.includes(n)))}장`;
    }
    case "strong":
      return strongIn(asked.hand, asked.kiruda, rules).map(cardLabel).join("·");
    case "holds": {
      const at = asked.suits.filter((s) =>
        strongIn(asked.hand, s, rules).some((c) => !isJoker(c)),
      );
      return at.length === 1
        ? `${cardLabel(`${at[0] as Suit}A`)[0]}일 때만`
        : "둘 다";
    }
    case "beat":
      return `${beaters(asked.hand, asked.kiruda, asked.card, rules).length}장`;
    case "can": {
      const can = playableCards(
        ctx(rules, asked.kiruda, 10 - asked.hand.length),
        asked.hand,
        plain([asked.lead]),
      );
      return can.includes(asked.card) &&
        beats(rules, asked.kiruda, asked.lead, asked.card)
        ? "이길 수 있어요"
        : "이길 수 없어요";
    }
    case "seats":
      return `${
        SUITS.filter(
          (s) =>
            s !== asked.kiruda &&
            firstRuff(asked.hand, asked.kiruda, s, rules) <= 2,
        ).length
      }개`;
    case "when":
      return `${["첫", "두", "세", "네"][firstRuff(asked.hand, asked.kiruda, asked.suit, rules) - 1]} 번째부터`;
    case "opponents":
      return beaters(asked.hand, asked.kiruda, asked.card, rules)
        .filter((c) => c !== asked.friend)
        .map((c) =>
          c === mightyOf(rules, asked.kiruda) ? "마이티" : cardLabel(c),
        )
        .join("·");
    case "cell": {
      const n = asked.hand.filter(
        (c) =>
          suitOf(c) === asked.kiruda && c !== mightyOf(rules, asked.kiruda),
      ).length;
      const row = n >= 6 ? "6장 이상" : `${n}장`;
      return `기루다 ${row}, 마이티·조커 ${strongIn(asked.hand, asked.kiruda, rules).length}장`;
    }
    case "bids": {
      const [from, to] = asked.range;
      const scores = bidsAfter(asked.bid, rules).map((b) => b.score);
      return [...new Set(scores)]
        .sort((a, b) => a - b)
        .filter((n) => from <= n && n <= to)
        .join("·");
    }
  }
}

/* ---------- 공약 높이기의 돈 ---------- */

const RICH = 10_000;
/** 그 사람이 주고받는 돈(화면의 돈). 여당이 딴 점수 카드는 모두 주공이 딴 것으로 둔다 */
export function engineMoney(
  goal: Goal,
  points: number,
  who: Who,
  rules: RuleSet = STANDARD,
  alone = who === "alone",
): number {
  const { money } = scoreRound({
    rules,
    goal,
    players: [0, 1, 2, 3, 4],
    declarer: 2,
    friend: alone ? null : 3,
    noFriendDeclared: alone,
    scoredBySeat: [20 - points, 0, points, 0, 0],
    discardedPoints: 0,
    money: [RICH, RICH, RICH, RICH, RICH],
  });
  const change = (seat: number) => ((money[seat] as number) - RICH) * 10;
  return who === "foe" ? -change(0) : change(who === "friend" ? 3 : 2);
}
export const engineValue = (
  { goal, outcomes }: Plan,
  who: Who,
  rules: RuleSet = STANDARD,
) =>
  outcomes.reduce(
    (n, o) => n + o.chance * engineMoney(goal, o.points, who, rules),
    0,
  ) / 100;

export function bidValueAnswer(
  data: ValueProblem,
  rules: RuleSet = STANDARD,
): string {
  const { asked, who, plans } = data;
  const [now, up = now] = plans;
  const points = now.outcomes[0]?.points ?? 0;
  const paid = (p: Plan) => Math.abs(engineMoney(p.goal, points, who, rules));
  switch (asked) {
    case "amount":
      return `${paid(up)}`;
    case "growth":
      return `${paid(up) - paid(now)}`;
    case "value":
      return signed(engineValue(now, who, rules));
    case "better": {
      const [a, b] = [
        engineValue(now, who, rules),
        engineValue(up, who, rules),
      ];
      return choiceTexts(data)[a === b ? "same" : b > a ? "raise" : "keep"];
    }
  }
}

/** 물음이나 표가 이미 말한 돈. 그 방에서 이 값이 다르면 물음의 판은 그 방에서 나올 수 없다 */
export function bidValueGiven(
  { asked, who, plans, concept, given }: ValueProblem,
  rules: RuleSet,
): unknown {
  const [now, up = now] = plans;
  const points = now.outcomes[0]?.points ?? 0;
  const foe = (p: Plan) =>
    Math.abs(engineMoney(p.goal, points, "foe", rules, who === "alone"));
  const all = (p: Plan) =>
    p.outcomes.map((o) => engineMoney(p.goal, o.points, "declarer", rules));
  switch (asked) {
    case "amount":
      return foe(now);
    case "growth":
      return foe(up) - foe(now);
    case "value":
      return concept === "ev" || concept === "each" ? all(now) : null;
    case "better":
      return given ? engineValue(now, "declarer", rules) : [all(now), all(up)];
  }
}

/* ---------- 남은 카드 세기 ---------- */

/** 엔진 상태에서 내가 못 본 카드: 남의 손과, 주공이 아니면 묻은 카드 */
function hiddenCards(game: RecordGame, rules: RuleSet = STANDARD): Card[] {
  const { round } = replayGame(game, rules);
  return [
    ...round.hands.flatMap((h, seat) => (seat === ME ? [] : h)),
    ...(round.declarer === ME ? [] : round.discarded),
  ];
}

/** 단원 코드의 셈을 쓰지 않고 엔진 상태로 구한 답. 공약 문제는 내가 주공일 때만 묻은 점수를 넣는다(아니면 턴만 묻는다) */
export function countAnswer(
  game: RecordGame,
  asked: CountAsked,
  rules: RuleSet = STANDARD,
): string {
  const { round } = replayGame(game, rules);
  const hidden = hiddenCards(game, rules);
  switch (asked.kind) {
    case "suit":
      return `${hidden.filter((c) => suitOf(c) === asked.suit).length}장`;
    case "points":
      return `${hidden.filter(isPointCard).length}장`;
    case "gap": {
      const won = [round.declarer, round.friend].reduce(
        (n: number, seat) =>
          n + (seat === null ? 0 : (round.history.scored[seat] ?? 0)),
        0,
      );
      const mine =
        round.declarer === ME && !rules.discardedPointsToOpposition
          ? countPoints(round.discarded)
          : 0;
      return `${(round.goal?.score ?? 0) - won - mine}장`;
    }
    case "roles": {
      const kiruda = round.goal?.kiruda ?? "NT";
      const cards: [string, Card | null][] = [
        ["마이티", mightyOf(rules, kiruda)],
        ["조커", JOKER],
        ["조커콜 카드", jokerCallOf(rules, kiruda)],
      ];
      return cards
        .filter(([, c]) => c !== null && hidden.includes(c))
        .map(([name]) => name)
        .join("·");
    }
    case "higher": {
      // 게임 카드 툴팁의 셈에, 나온 카드와 함께 내 손의 카드도 본 것으로 넣는다(게임에서는 나온 카드만 넣는다)
      const seen = new Set<Card>([
        ...round.tricks.flatMap((t) => t.plays.map((p) => p.card)),
        ...(round.trick?.plays.map((p) => p.card) ?? []),
        ...(round.hands[ME] ?? []),
      ]);
      // 설정(game/settings.ts)을 부르는 단원이 있으면 은어가 켜져 「♣A」가 「끌A」로 나온다. 카드 이름은 은어 없이 읽는다
      setSlangTerms(false);
      const tip = cardTipText(
        asked.card,
        rules,
        round.goal?.kiruda ?? null,
        seen,
      );
      const inside = /\((.+)\)/.exec(tip)?.[1] ?? "";
      return inside === "최고패"
        ? "없어요"
        : inside
            .split(" ")
            .map((r) => `${tip[0]}${r}`)
            .join("·");
    }
  }
}

/* ---------- 간과 흘리기 ---------- */

export const play = (state: MatchState, card: Card): MatchState => {
  const result = step(state, state.round.turn as number, {
    type: "play",
    card,
  });
  if (!result.ok) throw new Error(result.error);
  return result.state;
};

/** 지금 차례인 사람이 낼 수 있는 카드(엔진 규칙) */
function legal({ round }: MatchState, rules: RuleSet): Card[] {
  const seat = round.turn as number;
  return playableCards(
    ctx(rules, round.goal?.kiruda ?? "NT", round.trickIndex),
    round.hands[seat] ?? [],
    {
      cards: (round.trick?.plays ?? []).map((p) => p.card),
      jokerSuit: round.trick?.jokerSuit ?? null,
      jokerCalled: round.trick?.jokerCalled ?? false,
    },
  );
}

/** 이 판을 이번 턴이 끝날 때까지 둘 수 있는 모든 끝 */
export function endings(
  state: MatchState,
  turn: number,
  rules: RuleSet,
): MatchState[] {
  if (state.round.tricks.length > turn) return [state];
  return legal(state, rules).flatMap((c) =>
    endings(play(state, c), turn, rules),
  );
}

/** 이 판의 진짜 편. 프렌드는 프렌드 카드를 처음 받은 사람이다 */
export function rulingOf(world: RecordGame): Set<number> {
  const friend = world.hands.findIndex((h) =>
    h.split(" ").includes(world.friend),
  );
  return new Set([world.declarer, ...(friend < 0 ? [] : [friend])]);
}

/**
 * 내게 똑같이 보이는 판들. 숨은 카드마다 그 카드가 자리마다 놓인 판을 하나씩 찾고, 뒤에 낼 사람은 선 무늬가 하나도 없는 판까지
 * 찾는다. 이번 턴의 결과는 뒤에 낼 사람이 무엇을 낼 수 있는지와 프렌드 카드가 어디 있는지로만 정해진다
 */
export function worldsOf(
  game: RecordGame,
  rules: RuleSet = STANDARD,
): RecordGame[] {
  const worlds = new Worlds(game, rules);
  const key = JSON.stringify([game, [...worlds.places]]);
  const known = FOUND.get(key);
  if (known) return known;
  const { round } = worlds.state;
  const plays = round.trick?.plays ?? [];
  const behind = [1, 2, 3, 4].filter((s) => !plays.some((p) => p.seat === s));
  const lead = round.trick?.jokerSuit ?? suitOf(plays[0]?.card as Card);
  // 숨은 카드마다. null은 선 무늬가 하나도 없는 판을 찾는 자리다
  const cards = [...hiddenCards(game, rules), null];
  const friendAt = (s: number) => (c: Card, seat: number) =>
    c === game.friend && seat !== s;
  const none = () => false;
  const friends = [none, ...[1, 2, 3, 4].map(friendAt)];
  const found = friends.flatMap((friend) => [
    worlds.find(friend),
    ...behind.flatMap((seat) =>
      cards.flatMap((card) => {
        const holds = (c: Card, s: number) => c === card && s !== seat;
        const voidLead = (c: Card, s: number) =>
          s === seat && c !== card && suitOf(c) === lead;
        return [
          worlds.find((c, s) => friend(c, s) || holds(c, s)),
          worlds.find((c, s) => friend(c, s) || holds(c, s) || voidLead(c, s)),
        ];
      }),
    ),
  ]);
  const seen = new Map<string, RecordGame>();
  for (const w of found) if (w) seen.set(JSON.stringify(w), w);
  const all = [...seen.values()];
  FOUND.set(key, all);
  return all;
}
/** 못 본 카드가 갈 수 있는 자리가 같으면 찾는 판도 같다. 규칙만 바꿔 다시 물을 때 처음부터 찾지 않는다 */
const FOUND = new Map<string, RecordGame[]>();

interface Outcome {
  /** 우리 편이 가져가나 */
  ours: boolean;
  winner: number;
  /** 이 턴에 나온 점수 카드 장수(내 카드까지) */
  points: number;
}

function outcomes(
  worlds: readonly RecordGame[],
  card: Card,
  rules: RuleSet = STANDARD,
): Outcome[] {
  return worlds.flatMap((world) => {
    const before = replayGame(world, rules);
    const turn = before.round.tricks.length;
    const rule = rulingOf(world);
    return endings(play(before, card), turn, rules).map((end) => {
      const trick = end.round.tricks[turn];
      if (!trick) throw new Error("턴이 끝나지 않음");
      return {
        ours: rule.has(trick.winner) === rule.has(ME),
        winner: trick.winner,
        points: trick.plays.filter((p) => isPointCard(p.card)).length,
      };
    });
  });
}

/** 모든 판에서 같은 값. 갈리면 던진다 */
function sure<T>(values: readonly T[]): T {
  const set = new Set(values);
  if (set.size !== 1) throw new Error(`갈리는 값 ${[...set].join()}`);
  return values[0] as T;
}

export function ruffAnswer(
  game: RecordGame,
  asked: RuffAsked,
  rules: RuleSet = STANDARD,
): string {
  const worlds = worldsOf(game, rules);
  const { record } = sceneOf(game);
  const can = legal(replayGame(game, rules), rules);
  // 표에 보이는 손 차례
  const cards = record.hand.filter((c) => can.includes(c));
  const text = (cs: readonly Card[]) =>
    cs.length === 0 ? "없어요" : cs.map(cardLabel).join("·");
  const after = (c: Card) => outcomes(worlds, c, rules);
  switch (asked.kind) {
    case "side": {
      const sides = new Set(after(asked.card).map((o) => o.ours));
      if (sides.size > 1) return "아직 알 수 없어요";
      return sides.has(true) ? "우리 편" : "상대편";
    }
    case "points":
      return `${sure(after(asked.card).map((o) => (o.ours ? o.points : 0)))}장`;
    case "cheapest": {
      const wins = cards.filter(
        (c) => sure(after(c).map((o) => o.winner)) === ME,
      );
      const order = "2 3 4 5 6 7 8 9 10 J Q K A".split(" ");
      const rank = (c: Card) => order.indexOf(c.slice(1));
      sure(wins.map(suitOf));
      return text(wins.toSorted((a, b) => rank(a) - rank(b)).slice(0, 1));
    }
    case "carry":
      return text(cards.filter((c) => sure(after(c).map((o) => o.ours))));
    case "best": {
      const gain = (c: Card) =>
        sure(after(c).map((o) => (o.ours ? o.points : -o.points)));
      const top = Math.max(...cards.map(gain));
      return text(cards.filter((c) => gain(c) === top));
    }
  }
}

/* ---------- 확률 ---------- */

const shareOf = ({ hits, all }: { hits: bigint; all: bigint }) =>
  Number(hits) / Number(all);

/** 판을 모두 세어 구한 확률. 견주기는 카드마다 */
export function oddsCounted(
  game: RecordGame,
  asked: Exclude<OddsAsked, { kind: "kitty" }>,
  rules: RuleSet = STANDARD,
): number[] {
  if (isCompare(asked)) {
    const { round } = replayGame(game, rules);
    return asked.cards.map((card) => {
      const suit = suitOf(card) as Suit;
      if (asked.kind === "ruff")
        return ruffShare(game, suit, round.goal?.kiruda, rules);
      const top = hiddenCards(game, rules)
        .filter((c) => suitOf(c) === suit)
        .toSorted((a, b) => rankPower(b) - rankPower(a))[0];
      return shareOf(
        countWorlds(
          game,
          (c) => c === top,
          (f) => f[asked.seat]?.length === 1,
          rules,
        ),
      );
    });
  }
  const sizes = (found: Found) =>
    found.map((f) => f.length).filter((n) => n > 0);
  const wanted: readonly Card[] =
    asked.kind === "seat" ? [asked.card] : asked.cards;
  const counted = countWorlds(
    game,
    (c) => wanted.includes(c),
    (found) => {
      switch (asked.kind) {
        case "seat":
          return found[asked.seat]?.length === 1;
        case "apart":
          return sizes(found).every((n) => n === 1);
        case "together":
          return sizes(found).length === 1;
        case "pair":
          return sizes(found).length === 2;
      }
    },
    rules,
  );
  return [shareOf(counted)];
}

/** 그 무늬로 시작했을 때 누군가 간을 칠 수 있을 확률을 판을 모두 세어: 기루다가 있고 그 무늬가 없는 사람이 있는 판 */
export const ruffShare = (
  game: RecordGame,
  suit: Suit,
  kiruda: Kiruda | undefined = sceneOf(game).view.goal?.kiruda,
  rules: RuleSet = STANDARD,
): number =>
  shareOf(
    countWorlds(
      game,
      (c) => suitOf(c) === suit || suitOf(c) === kiruda,
      (f) =>
        f.some(
          (held) =>
            held.some((c) => suitOf(c) === kiruda) &&
            !held.some((c) => suitOf(c) === suit),
        ),
      rules,
    ),
  );
