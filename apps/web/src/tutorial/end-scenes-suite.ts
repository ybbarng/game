/*
 * 시험 도우미(시험에서만 불러 쓴다): 세 턴이 남고 다섯 손이 보이는 판의 정답·풀이 수순·풀이 글을 끝까지 읽어(endgame-solver-suite.ts)
 * 견준다. 초급 6(power-lessons.test.ts)과 고급 2(joker-play-lessons.test.ts)가 함께 쓴다.
 */
import {
  type Action,
  type Card,
  countPoints,
  createMatch,
  fullDeck,
  type Kiruda,
  type MatchState,
  step,
  suitOf,
  trickWinnerIndex,
} from "@game/mighty-engine";
import { expect } from "vitest";

import { cardLabel, kirudaSymbol, SUIT_SYMBOL } from "@/game/terms";

import { type EndScene, playedOut, resultLine } from "./endgame-lessons";
import {
  EndReader,
  type EndState,
  endStateOf,
  type Move,
  playMove,
} from "./endgame-solver-suite";
import { ME, playAction, RECORD_RULES, replayGame } from "./mighty-record";
import { mightyIn } from "./power-ideas-suite";

export type AnsweredScene = EndScene & { answer: string };

export const moveKey = (m: Move) =>
  `${m.card}${m.jokerSuit ? `>${m.jokerSuit}` : ""}${m.jokerCall ? "!" : ""}`;

export const sceneState = ({ game }: EndScene) => endStateOf(replayGame(game));
/** 여당이 이루려는 장수: 공약, 런을 다투는 판이면 20장 */
export const goalOf = (scene: EndScene) =>
  scene.run ? 20 : (replayGame(scene.game).round.goal?.score as number);

/* ---------- 판 ---------- */

/** 지금 이기고 있는 사람 */
export const winningSeat = (s: EndState) =>
  s.trick.plays[
    trickWinnerIndex(
      { rules: s.rules, kiruda: s.kiruda, trickIndex: s.trickIndex },
      {
        cards: s.trick.plays.map((p) => p.card),
        jokerSuit: s.trick.jokerSuit,
        jokerCalled: s.trick.jokerCalled,
      },
    )
  ]?.seat as number;

/** 내 차례이고, 공약을 지키거나 막는 카드는 하나뿐이며 그것이 답이다. 풀이 수순은 낼 수 있는 카드마다 있다 */
export function expectOneAnswer(scene: AnsweredScene) {
  const state = sceneState(scene);
  expect(state.turn).toBe(ME);
  const values = new EndReader().values(state);
  const good = values.filter(
    (v) => v.value >= goalOf(scene) === state.ruling[ME],
  );
  expect(good.map((v) => moveKey(v.move))).toEqual([scene.answer]);
  expect(Object.keys(scene.lines).sort()).toEqual(
    values.map((v) => moveKey(v.move)).sort(),
  );
}

/** 풀이에 적은 수순은 첫 카드 뒤로 모두가 자기 편에 가장 좋은 카드만 낸다 */
export function expectBestLines(scene: EndScene) {
  const start = sceneState(scene);
  const reader = new EndReader();
  const best = new Map(
    reader.values(start).map((v) => [moveKey(v.move), v.value]),
  );
  for (const [first, line] of Object.entries(scene.lines)) {
    const moves = line.replaceAll(" / ", " ").split(" ").map(playAction);
    expect(moveKey(moves[0] as Move)).toBe(first);
    let now: EndState = start;
    for (const move of moves) {
      now = playMove(now, move);
      if (now.trickIndex < 10)
        expect(reader.value(now), `${first}: ${moveKey(move)}`).toBe(
          best.get(first),
        );
    }
    expect(playedOut(scene.game, line).round.result?.rulingPoints).toBe(
      best.get(first),
    );
  }
}

const act = (state: MatchState, action: Action): MatchState => {
  const result = step(state, state.round.turn as number, action);
  if (!result.ok) throw new Error(`${JSON.stringify(action)}: ${result.error}`);
  return result.state;
};

/** 나눠 준 패부터 선거·바닥 카드·프렌드·낸 카드까지 엔진으로 두어 나오는 판이다 */
export function expectDealt({ game }: EndScene) {
  const hands = game.hands.map((h) => h.split(" ") as Card[]);
  const kitty = game.kitty.split(" ") as Card[];
  expect([...hands.flat(), ...kitty].sort()).toEqual(fullDeck().sort());
  let { state } = createMatch({
    rules: RECORD_RULES,
    seed: 1,
    firstBeginner: game.declarer,
    presetDeal: { hands, kitty },
  });
  const [, kiruda, score] = /^(\D+)(\d+)$/.exec(game.goal) ?? [];
  const goal = { kiruda: kiruda as Kiruda, score: Number(score) };
  while (state.round.phase === "election")
    state = act(
      state,
      state.round.turn === game.declarer && !state.round.election.goal
        ? { type: "bid", goal }
        : { type: "pass" },
    );
  state = act(state, {
    type: "exchange",
    goal,
    discard: game.buried.split(" ") as Card[],
  });
  state = act(state, {
    type: "friend",
    friend: { kind: "card", card: game.friend as Card },
  });
  for (const text of game.tricks.flatMap((t) => t.split(" ")))
    state = act(state, playAction(text));
  expect(endStateOf(state)).toEqual(endStateOf(replayGame(game)));
}

/* ---------- 글이 말하는 사람과 카드 ---------- */

const PEOPLE = ["민준", "서연", "지호", "하린"];
export const PEOPLE_RE = PEOPLE.join("|");
export const seatOf = (name: string) => PEOPLE.indexOf(name) + 1;
export const CARD = "[♠♥◆♣](?:10|[2-9JQKA])";
const deck = new Map(fullDeck().map((c) => [cardLabel(c), c]));
export const cardsIn = (text: string) =>
  [...text.matchAll(new RegExp(CARD, "g"))].map((m) => {
    const card = deck.get(m[0]);
    if (!card) throw new Error(`없는 카드: ${m[0]}`);
    return card;
  });
/** 「지호의 ♠J와 ♠5」, 「내 ♥10」처럼 그 사람이 쥔 카드. 조커와 마이티도 센다 */
const OWNED = new RegExp(
  `(${PEOPLE_RE}|내 손에)[의는] (?:마지막 )?(${CARD}(?:[와과,]? ${CARD})*|조커|마이티)`,
  "g",
);
/** 「하린이 ♥Q로」, 「서연이 조커로」처럼 그 사람이 낸 카드 */
const PLAYED = new RegExp(
  `(${PEOPLE_RE})[이가] (?:(?!${PEOPLE_RE}|조커|마이티)[^.♠♥◆♣])*(${CARD}|조커|마이티)(?: ${CARD})?(?:으로|로|[을를] (?:따라 )?[내버])`,
  "g",
);
/** 「민준이 조커를 쥐고」, 「하린이 마이티를 남겨요」, 「민준이 낸 조커」, 「♠Q를 낸 지호」 */
const HELD = new RegExp(
  `(?<a>${PEOPLE_RE})[이가] (?:낸 )?(?<x>${CARD}|조커|마이티)(?:[을를] (?:쥐|남)|[이가] )|(?<y>${CARD}|조커|마이티)[을를] (?:낸|쥔) (?<b>${PEOPLE_RE})`,
  "g",
);

/** 글이 이 판(과 이 수순들)과 맞는지. 본 자리 수를 돌려준다 */
export const checkCards = (text: string, scene: EndScene, lines: string[]) => {
  const start = sceneState(scene);
  const mighty = mightyIn(start);
  const called = (label: string) =>
    label === "조커" ? "JK" : label === "마이티" ? mighty : cardsIn(label)[0];
  const seen = new Set([
    ...start.hands.flat(),
    ...start.trick.plays.map((p) => p.card),
    mighty,
  ]);
  for (const card of cardsIn(text)) expect(seen, text).toContain(card);
  let count = 0;
  for (const [, who, cards] of text.matchAll(OWNED)) {
    const seat = seatOf(who as string);
    const own = [
      ...(start.hands[seat] ?? []),
      ...start.trick.plays.filter((p) => p.seat === seat).map((p) => p.card),
    ];
    const said = /조커|마이티/.test(cards as string)
      ? [called(cards as string)]
      : cardsIn(cards as string);
    for (const card of said) expect(own, text).toContain(card);
    count++;
  }
  const played = lines.flatMap((line) =>
    playedOut(scene.game, line).round.tricks.slice(start.trickIndex),
  );
  for (const [, who, label] of text.matchAll(PLAYED)) {
    const seat = seatOf(who as string);
    expect(
      played
        .flatMap((t) => t.plays)
        .filter((p) => p.card === called(label as string)),
      text,
    ).toContainEqual(expect.objectContaining({ seat }));
    count++;
  }
  for (const { groups } of text.matchAll(HELD)) {
    const who = groups?.a ?? groups?.b;
    const card = called((groups?.x ?? groups?.y) as string);
    const seat = seatOf(who as string);
    expect(start.hands[seat], text).toContain(card);
    count++;
  }
  // 「주공인 지호」, 「같은 편인 서연」
  const { declarer } = replayGame(scene.game).round;
  for (const [, role, who] of text.matchAll(
    new RegExp(`(주공|프렌드|같은 편|같은 야당|상대편)인 (${PEOPLE_RE})`, "g"),
  )) {
    const seat = seatOf(who as string);
    const ours = start.ruling[seat] === start.ruling[ME];
    const right = {
      주공: seat === declarer,
      프렌드: start.ruling[seat] && seat !== declarer,
      "같은 편": ours,
      "같은 야당": ours && !start.ruling[ME],
      상대편: !ours,
    }[role as string];
    expect(right, `${text} (${role}인 ${who})`).toBe(true);
    count++;
  }
  // 「이 판의 기루다는 ♣이고」, 「기루다는 ♠라서 마이티는 ◆A예요」
  for (const [, suit, after] of text.matchAll(
    new RegExp(`기루다는 ([♠♥◆♣])(?:라서 마이티는 (${CARD}))?`, "g"),
  )) {
    expect(suit, text).toBe(kirudaSymbol(start.kiruda));
    if (after) expect(cardsIn(after), text).toEqual([mighty]);
    count++;
  }
  // 「뒤에 낼 민준과 서연에게는 ♥도 기루다도 없어요」, 「지호가 쥔 ♥는」
  const suitsOf = (seat: number) => (start.hands[seat] ?? []).map(suitOf);
  for (const [, a, b, suit] of text.matchAll(
    new RegExp(
      `뒤에 낼 (${PEOPLE_RE})[과와] (${PEOPLE_RE})에게는 ([♠♥◆♣])도 기루다도 없`,
      "g",
    ),
  )) {
    const later = [a, b].map((who) => seatOf(who as string));
    const done = start.trick.plays.map((p) => p.seat);
    expect(later, text).toEqual(
      [1, 2, 3, 4].filter((seat) => !done.includes(seat)),
    );
    for (const seat of later)
      for (const none of [suit, kirudaSymbol(start.kiruda)])
        expect(
          suitsOf(seat).map((s) => s && SUIT_SYMBOL[s]),
          text,
        ).not.toContain(none);
    count++;
  }
  for (const [, who, suit] of text.matchAll(
    new RegExp(`(${PEOPLE_RE})[이가] 쥔 ([♠♥◆♣])[은는이가]`, "g"),
  )) {
    expect(
      suitsOf(seatOf(who as string)).map((s) => s && SUIT_SYMBOL[s]),
      text,
    ).toContain(suit);
    count++;
  }
  // 「마이티 ◆A」, 「♠K를 냈을 때보다」
  for (const [, card] of text.matchAll(new RegExp(`마이티 (${CARD})`, "g")))
    expect(cardsIn(card as string), text).toEqual([mighty]);
  for (const [, card] of text.matchAll(
    new RegExp(`(${CARD})[을를] 냈을 때보다`, "g"),
  ))
    expect(start.hands[ME], text).toEqual(
      expect.arrayContaining(cardsIn(card as string)),
    );
  return count;
};

/* ---------- 글이 말하는 턴 ---------- */

/** 글에서 어느 턴 이야기인지 바꾸는 말. 다른 말이 나올 때까지 이어진다 */
const TURN_WORDS: [RegExp, (turns: number) => number[]][] = [
  [/이 턴|그 턴까지/, () => [0]],
  [/뒤의 두 턴|남은 두 턴|뒤에는/, (n) => [n - 2, n - 1]],
  [/마지막 턴|마지막에/, (n) => [n - 1]],
  [/다음 턴|다음에/, () => [1]],
];
const MARK = new RegExp(`(${TURN_WORDS.map(([r]) => r.source).join("|")})`);
/** 「민준과 지호가 기루다로 이겨서」, 「하린이 마이티로 다섯 장을 가져가요」처럼 그 턴을 이긴 사람 */
const WON = new RegExp(
  `(${PEOPLE_RE})(?:[과와] (${PEOPLE_RE}))?[이가] (?:(?!${PEOPLE_RE}|내가 )[^.])*?(?:이겨|이기(?!고 있|지)|가져가)`,
  "g",
);
export const pointCards = (cards: readonly Card[]) =>
  cards.filter((c) => countPoints([c]) > 0).sort();
const turnsSaid = (part: string, turns: number) =>
  TURN_WORDS.find(([r]) => new RegExp(`^(?:${r.source})$`).test(part))?.[1](
    turns,
  );

/** 말한 카드가 말한 턴에 나왔고, 이겼다는 사람이 그 턴을 이겼는지. 이긴 사람을 본 자리 수를 돌려준다 */
export const followTurns = (text: string, scene: EndScene, line: string) => {
  const start = sceneState(scene);
  const tricks = playedOut(scene.game, line).round.tricks.slice(
    start.trickIndex,
  );
  let turns = [0];
  let count = 0;
  // 「남긴 ♣8로 다음 턴에」, 「다음 턴에 남긴 조커로」는 내가 다음 턴을 이긴 카드다
  for (const [, a, b] of text.matchAll(
    new RegExp(
      `남긴 (${CARD}|조커)(?:으로|로) 다음 턴|다음 턴에 남긴 (${CARD}|조커)(?:으로|로)`,
      "g",
    ),
  )) {
    const said = (a ?? b) as string;
    const card = said === "조커" ? "JK" : cardsIn(said)[0];
    expect(tricks[1]?.winner, text).toBe(ME);
    expect(tricks[1]?.plays, text).toContainEqual(
      expect.objectContaining({ seat: ME, card }),
    );
  }
  // 「나온 점수 카드는 ◆Q와 ◆K」는 내 차례 전에 나온 점수 카드 모두다
  const [, out] =
    new RegExp(`나온 (?:점수 카드는 )?(${CARD}(?:[와과] ${CARD})*)`).exec(
      text,
    ) ?? [];
  if (out)
    expect(cardsIn(out).sort(), text).toEqual(
      pointCards(start.trick.plays.map((p) => p.card)),
    );
  // 「뒤의 두 턴도 하린이 이겨서」는 두 턴 모두다
  for (const [, who] of text.matchAll(
    new RegExp(`뒤의 두 턴[도은] (${PEOPLE_RE})[이가] [^.]*?이겨`, "g"),
  ))
    expect(
      tricks.slice(-2).map((t) => t.winner),
      text,
    ).toEqual([seatOf(who as string), seatOf(who as string)]);
  // 「이제 ♥는 지호에게만 남아요」는 이 턴 뒤에 그 무늬를 낼 사람이 그 사람뿐이라는 말이다
  for (const [, suit, who] of text.matchAll(
    new RegExp(`이제 ([♠♥◆♣])는 (${PEOPLE_RE})에게만 남아`, "g"),
  )) {
    const left = tricks
      .slice(1)
      .flatMap((t) => t.plays)
      .filter((p) => cardLabel(p.card).startsWith(suit as string));
    expect([...new Set(left.map((p) => p.seat))], text).toEqual([
      seatOf(who as string),
    ]);
  }
  let before = "";
  for (const part of text.split(MARK)) {
    const said = turnsSaid(part, tricks.length);
    if (said) {
      turns = said;
      before += part;
      continue;
    }
    const at = turns.map((t) => tricks[t]);
    // 「남긴 ◆J는」, 「◆J를 냈을 때보다」, 「♠3을 쥔」은 지금 말하는 턴의 카드가 아니다
    const cards = cardsIn(
      part.replace(
        new RegExp(
          `남긴 ${CARD}|${CARD}[을를] (?:냈을 때보다|쥐고|쥔|이미 써)|${CARD}[은는] 보통 카드|${CARD}[이가] 아직 손에`,
          "g",
        ),
        "",
      ),
    );
    for (const [, a, b] of part.matchAll(
      new RegExp(`(${CARD})[와과] (${CARD})`, "g"),
    ))
      expect(a, text).not.toBe(b);
    for (const card of cards)
      expect(
        at.flatMap((t) => t?.plays.map((p) => p.card)),
        `${text} (${part})`,
      ).toContain(card);
    // 「내 ◆K가 아직 손에 있어서」의 카드는 지금 말하는 턴보다 뒤에 내가 낸다
    for (const [, card] of part.matchAll(
      new RegExp(`(${CARD})[이가] 아직 손에`, "g"),
    ))
      expect(
        tricks
          .slice((turns[0] as number) + 1)
          .flatMap((t) => t.plays.filter((p) => p.seat === ME))
          .map((p) => p.card),
        `${text} (${part})`,
      ).toContain(cardsIn(card as string)[0]);
    // 「다음 턴의 선도 지호예요」의 선은 이 턴을 이긴 사람이다
    const [, leader] =
      new RegExp(`^의 선[도은이] (${PEOPLE_RE})`).exec(part) ?? [];
    if (leader)
      expect(tricks[(turns[0] as number) - 1]?.winner, text).toBe(
        seatOf(leader),
      );
    // 「♥K를 이미 써서」의 카드는 지금 말하는 턴보다 앞에서 내가 냈다
    for (const [, card] of part.matchAll(
      new RegExp(`(${CARD})[을를] 이미 써`, "g"),
    ))
      expect(
        tricks
          .slice(0, turns[0])
          .flatMap((t) => t.plays.filter((p) => p.seat === ME))
          .map((p) => p.card),
        `${text} (${part})`,
      ).toContain(cardsIn(card as string)[0]);
    // 「♣A와 ◆A로 이겨요」의 카드는 그 턴을 이긴 카드다
    for (const [, cards] of part.matchAll(
      new RegExp(
        `(${CARD}(?:[와과] ${CARD})*)(?:으로|로) 이(?:겨|기(?!고 있))`,
        "g",
      ),
    ))
      for (const card of cardsIn(cards as string))
        expect(
          at.map((t) => t?.plays.find((p) => p.seat === t.winner)?.card),
          `${text} (${part})`,
        ).toContain(card);
    // 「마지막 턴에 ♥K를 내면」, 「◆가 없으니 ♣Q로 간을」처럼 누구라고 하지 않으면 내가 그 턴에 낸 카드다
    for (const m of part.matchAll(
      new RegExp(
        `(${CARD})(?:[을를] (?:내면|버리면|버려도|실으면|실어)|(?:으로|로) 간을)`,
        "g",
      ),
    )) {
      const sentence = `${before}${part.slice(0, m.index)}`.split(". ").at(-1);
      if (new RegExp(`(?:${PEOPLE_RE})[이가] `).test(sentence as string))
        continue;
      expect(
        at.flatMap((t) => t?.plays.filter((p) => p.seat === ME) ?? []),
        `${text} (${m[0]})`,
      ).toContainEqual(
        expect.objectContaining({ card: cardsIn(m[1] as string)[0] }),
      );
    }
    before += part;
    for (const [, a, b] of part.matchAll(WON))
      for (const who of [a, b])
        if (who) {
          expect(
            at.map((t) => t?.winner),
            `${text} (${part})`,
          ).toContain(seatOf(who));
          count++;
        }
  }
  return count;
};

/* ---------- 글이 말하는 장수 ---------- */

const COUNTS = [
  "한",
  "두",
  "세",
  "네",
  "다섯",
  "여섯",
  "일곱",
  "여덟",
  "아홉",
  "열",
];
/** 「세 장」과 「3장」을 모두 읽는다(「1.4장」 같은 평균은 아니다) */
const COUNT = `(${COUNTS.join("|")}|(?<![\\d.])\\d+) ?장`;
const countOf = (said: string) => Number(said) || COUNTS.indexOf(said) + 1;
const countsIn = (text: string) => [...text.matchAll(new RegExp(COUNT, "g"))];
/** 「나온 점수 카드는 ◆Q와 ◆K 」, 「나온 」 바로 뒤의 장수 */
const OUT = new RegExp(
  `나온 (?:점수 카드[는가]? )?(?:${CARD}(?:[와과] ${CARD})* )?$`,
);

/** 「네 장을 가져가요」, 「한 장이 모자라요」의 장수를 그 턴의 점수 카드와 판의 득점으로 다시 센다. 본 자리 수를 돌려준다 */
export const countTaken = (
  text: string,
  scene: AnsweredScene,
  line: string,
) => {
  const { game } = scene;
  const start = sceneState(scene);
  const tricks = playedOut(game, line).round.tricks.slice(start.trickIndex);
  const pointsOf = (plays: readonly { card: Card }[]) =>
    countPoints(plays.map((p) => p.card));
  const total = (l: string) =>
    playedOut(game, l).round.result?.rulingPoints as number;
  const goal = goalOf(scene);
  let turns = [0];
  let count = 0;
  for (const part of text.split(MARK)) {
    const word = turnsSaid(part, tricks.length);
    if (word) {
      turns = word;
      continue;
    }
    for (const m of countsIn(part)) {
      const said = countOf(m[1] as string);
      const before = part.slice(0, m.index);
      const after = part.slice(m.index);
      const [, than] =
        new RegExp(`(${CARD})[을를] 냈을 때보다`).exec(before) ?? [];
      // 여당 이야기면 1, 야당 이야기면 -1. 누구라고 하지 않으면 내 편 이야기다
      const side =
        /여당[은이의] [^.]*$/.test(before) || start.ruling[ME] ? 1 : -1;
      const now = total(line);
      const versus = total(
        scene.lines[than ? (cardsIn(than)[0] as Card) : scene.answer] as string,
      );
      const real = () => {
        // 여당은 공약까지, 야당은 공약보다 한 장 적은 데까지 모자란 수
        if (/^\S+? ?장이 모자라/.test(after))
          return side * (goal - now) + (side < 0 ? 1 : 0);
        if (/^\S+? ?장이 적어요/.test(after)) return side * (versus - now);
        if (/^\S+? ?장(?:이 많아요| 늘어요)/.test(after))
          return side * (now - versus);
        // 내 차례 전에 나온 점수 카드
        if (OUT.test(before) || /^\S+? ?장이나 나왔/.test(after))
          return pointsOf(start.trick.plays);
        // 말한 턴이 끝난 뒤에 남은 점수 카드
        if (/남은 점수 카드는 $/.test(before))
          return pointsOf(
            tricks.slice(Math.max(...turns) + 1).flatMap((t) => t.plays),
          );
        return turns.reduce(
          (sum, t) => sum + pointsOf(tricks[t]?.plays ?? []),
          0,
        );
      };
      expect(said, `${text} (${part}: ${m[0]})`).toBe(real());
      count++;
    }
  }
  return count;
};

/* ---------- 설명 쪽 ---------- */

/** 규칙을 풀어 주는 「마이티는 ♠A」의 카드는 그 판에 없어도 된다. 「기루다는 ♠라서 마이티는 ◆A예요」는 그 판의 마이티다 */
const withoutRule = (text: string) =>
  text.replace(/(?<!라서 )마이티는 [♠◆]A/, "");

/** 설명 쪽의 글이 그 판과 맞는지 본다. 결과 문장이 붙은 문단은 수순 하나를 따라간다. 따라간 문단 수를 돌려준다 */
export function followExample(body: readonly string[], scene: AnsweredScene) {
  const seen = body.map((p) =>
    checkCards(withoutRule(p), scene, Object.values(scene.lines)),
  );
  expect(seen.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  let followed = 0;
  for (const text of body) {
    // 결과 문장이 없는 문단이 말하는 장수는 이미 나온 점수 카드 수뿐이다
    const { trick } = sceneState(scene);
    let counted = 0;
    for (const [, out, said] of text.matchAll(
      new RegExp(`나온 점수 카드는 (${CARD}(?:[와과] ${CARD})*) ${COUNT}`, "g"),
    )) {
      const points = pointCards(trick.plays.map((p) => p.card));
      expect(cardsIn(out as string).sort(), text).toEqual(points);
      expect(countOf(said as string), text).toBe(points.length);
      counted++;
    }
    const same = Object.entries(scene.lines).filter(([, line]) =>
      text.includes(resultLine(scene.game, line, scene.run)),
    );
    if (same.length === 0) {
      // 견주지 못한 장수가 남지 않는다. 표를 읽는 법의 장수는 단원 시험이 따로 본다
      if (!text.startsWith("표 위의"))
        expect(countsIn(text), text).toHaveLength(counted);
      continue;
    }
    // 결과가 같은 수순이 여럿이면 첫 카드를 말하는 것. 마이티는 이름으로 말하기도 한다
    const mighty = mightyIn(sceneState(scene));
    const lines =
      same.length === 1
        ? same
        : same.filter(
            ([m]) =>
              text.includes(cardLabel(m as Card)) ||
              (m === mighty && text.startsWith("마이티로 이 턴을")),
          );
    expect(lines, text).toHaveLength(1);
    const line = lines[0]?.[1] as string;
    const said = withoutRule(
      text.replace(resultLine(scene.game, line, scene.run), ""),
    );
    followTurns(said, scene, line);
    expect(countTaken(said, scene, line), text).toBe(countsIn(said).length);
    followed++;
  }
  return followed;
}
