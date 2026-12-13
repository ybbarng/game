/*
 * 마이티 초급 2 「바닥 카드 묻기」·초급 3 「프렌드 고르기」를 규칙 배우기의 `declarer`·`friend` 단원 안에 넣는 설명·퀴즈·미션
 * (docs/60-curriculum-mighty.md 2-2절, 2026-12-13 HQ 정함: 새 단원을 만들지 않고 그 개념을 다루는 단원 안에 넣는다).
 *
 * 채점은 정석 술어(basics-book.ts)로 하고, 장면은 고수 컴퓨터가 정석과 같은 답을 낸 것만 bench 기록(basics-bench.json)에서
 * 가져온다. 해설에는 정석이라고 밝히고 고수 컴퓨터가 고른 카드를 함께 보인다.
 */
import {
  type Card,
  isJoker,
  mightyOf,
  presetRules,
  rankPower,
  SUITS,
  type Suit,
  suitOf,
} from "@game/mighty-engine";

import { cardLabel, goalLabel, SUIT_SYMBOL } from "@/game/terms";
import { copula, obj, ro } from "@/lib/josa";
// 화면 시험(Playwright, Node ESM)도 이 파일을 불러 써서 JSON 불러오기 표시를 단다
import RECORD from "./basics-bench.json" with { type: "json" };
import {
  BURY_WRONG,
  type BuryScene,
  bookFriend,
  cutSpots,
  FRIEND_WRONG,
  type FriendAnswer,
  type FriendCell,
  type FriendScene,
  friendChoices,
  isBookBury,
  kirudaAce,
  NO_FRIEND,
} from "./basics-book";
import type { BuryPick, FriendPick } from "./basics-select-suite";
import type { Step } from "./lessons";

const RULES = presetRules("standard5");

export const BURY_PICKS = RECORD.bury as BuryPick[];
export const FRIEND_PICKS = RECORD.friend as FriendPick[];

/** 보기 좋게: 조커 먼저, 그다음 기루다와 나머지 무늬 차례, 같은 무늬는 높은 카드부터 */
export function sortedHand(cards: readonly Card[], kiruda: Suit): Card[] {
  const order = [kiruda, ...SUITS.filter((s) => s !== kiruda)];
  const key = (c: Card) =>
    isJoker(c)
      ? -1
      : order.indexOf(suitOf(c) as Suit) * 20 + (12 - rankPower(c));
  return [...cards].sort((a, b) => key(a) - key(b));
}

const names = (cards: readonly Card[]) => cards.map(cardLabel).join("·");

/**
 * 프렌드 답의 보기 글: 카드 이름, 노프렌드는 「노프렌드」. 역할 이름(「마이티 프렌드」 등)으로 두면 늘 틀린 보기(「기루다가
 * 아닌 A」·「노프렌드」)가 같은 글이 되어 「그 글 빼기」 지름길이 생긴다
 */
export const answerLabel = (a: FriendAnswer) =>
  a === NO_FRIEND ? "노프렌드" : cardLabel(a);
/* ───────────────────────── 바닥 카드 묻기 ───────────────────────── */

export const buryScene = (p: BuryPick): BuryScene => ({
  kiruda: p.kiruda,
  hand: [...p.hand, ...p.kitty],
});

/** 묻은 뒤 새로 생긴 간 칠 자리를 말로: 「♣를 비웠어요」·「♥에 A 한 장만 남겼어요」 */
export function cutWords(scene: BuryScene, discard: readonly Card[]): string {
  const before = cutSpots(scene.kiruda, scene.hand);
  const left = scene.hand.filter((c) => !discard.includes(c));
  return cutSpots(scene.kiruda, left)
    .filter((s) => !before.includes(s))
    .map((s) =>
      left.some((c) => !isJoker(c) && suitOf(c) === s)
        ? `${SUIT_SYMBOL[s]} 무늬에 A 한 장만 남겼어요`
        : `${SUIT_SYMBOL[s]} 무늬를 비웠어요`,
    )
    .join(". ");
}

export const BURY_EXPLAIN: Step = {
  kind: "explain",
  title: "묻기의 정석: 간 칠 자리 만들기",
  body: [
    "많이 해 본 사람들이 좋다고 정리한 수를 **정석**이라고 해요. 바닥 카드를 묻을 때의 정석은 **숫자만 보고 묻지 않는 것**이에요.",
    "기루다가 아닌 무늬 하나를 모두 묻어 비우면, 그 무늬가 선으로 나올 때 기루다를 내서 그 턴을 이길 수 있어요. 이것을 간을 친다고 해요.",
    "그 무늬에 A 한 장만 남겨도 돼요. 그 무늬가 처음 나올 때는 A로 이기고, 그다음부터는 간을 칠 수 있어요.",
    "기루다가 아니고, A와 마이티가 없고, 3장 이하인 무늬는 묻어서 비울 수 있어요. 이런 무늬가 하나면 그 무늬를 비우고, 둘이면 둘 가운데 하나를 비워요. 하나도 없으면 A가 있는 무늬에서 A만 남기고 나머지를 묻어요.",
    "어느 경우든 마이티·조커·기루다는 남겨요. 묻은 점수 카드는 여당이 가져온 것으로 치니, 10·J·Q 같은 점수 카드를 묻어도 잃지 않아요.",
    "기루다를 바꾸는 것은 바닥에서 같은 무늬 높은 카드가 2~3장 올라왔을 때만 하는 것이 정석이에요. 선거 때 그 무늬로 출마한 사람이 있었는지도 함께 봐요.",
    "이어지는 미션은 이 사이트 컴퓨터 가운데 가장 센 **고수 컴퓨터**도 정석대로 묻은 패예요.",
  ],
};

function buryMission(p: BuryPick, index: number): Step {
  const scene = buryScene(p);
  const goal = { kiruda: p.kiruda, score: p.score };
  const mighty = mightyOf(RULES, p.kiruda);
  const wrong = BURY_WRONG["기루다 밖에서 숫자만 보기"]?.(RULES, scene) ?? [];
  return {
    kind: "mission",
    title: `정석대로 묻기 ${index + 1}`,
    objective: `${ro(goalLabel(goal))} 당선됐어요(마이티는 ${cardLabel(mighty)}). **바닥 카드를 받은 13장 가운데 정석대로 3장을 묻으세요.**`,
    hint: "기루다가 아닌 무늬마다 몇 장인지, A가 있는지 세어 보세요.",
    scenario: {
      phase: "exchange",
      declarer: 0,
      goal,
      hands: [[...p.hand], [], [], [], []],
      kitty: [...p.kitty],
    },
    check: ({ events, view }) => {
      if (!events.some((e) => e.type === "exchanged")) return null;
      return isBookBury(RULES, scene, view.discarded ?? [])
        ? "success"
        : "fail";
    },
    success: `정석대로 간 칠 자리를 만들었어요. 고수 컴퓨터는 ${obj(names(p.discard))} 묻어 ${cutWords(scene, p.discard)}.`,
    fail: "간 칠 자리가 생기지 않았거나 마이티·조커·기루다를 묻었어요. 기루다가 아닌 무늬 하나를 비우거나 A 한 장만 남겨 보세요.",
    solution: [{ type: "exchange", goal, discard: [...p.discard] }],
    mistake: [{ type: "exchange", goal, discard: wrong }],
  };
}

export const BURY_MISSIONS: Step[] = BURY_PICKS.map(buryMission);

/* ───────────────────────── 프렌드 고르기 ───────────────────────── */

export const friendScene = (p: FriendPick): FriendScene => ({
  kiruda: p.kiruda,
  hand: [...p.hand],
  discarded: [...p.discarded],
});

export const FRIEND_EXPLAIN: Step = {
  kind: "explain",
  title: "프렌드의 정석: 센 카드 차례로",
  body: [
    "많이 해 본 사람들이 좋다고 정리한 수를 **정석**이라고 해요. 프렌드 카드를 고르는 정석은 센 카드 차례를 따라요. 마이티가 가장 세고, 그다음이 조커, 그다음이 기루다 A예요.",
    "마이티는 ♠A이고, 기루다가 ♠일 때만 ◆A예요. 기루다 A는 기루다 무늬의 A예요.",
    "내 손에 마이티가 없으면 마이티를 불러요. 마이티가 있고 조커가 없으면 조커를, 마이티와 조커가 모두 있으면 기루다 A를 불러요.",
    "마이티와 조커콜 카드를 함께 쥐었다면 조커콜 카드 무늬의 A를 프렌드로 불러, 둘째 턴에 조커콜을 하는 길도 있어요. 그래서 이때는 정석이 한 장으로 정해지지 않아요.",
    "마이티·조커·기루다 A를 모두 쥐었을 때도 정석이 한 장으로 정해 주지 않아요. 다른 무늬의 A, 자리를 골라 그 사람을 프렌드로 정하기, 초구 프렌드, 노프렌드 가운데 골라요. 패가 아주 세면 노프렌드도 좋아요.",
    "이어지는 문제는 이 사이트 컴퓨터 가운데 가장 센 **고수 컴퓨터**도 정석과 같은 카드를 고른 패예요.",
  ],
};

const FRIEND_REASON: Record<FriendCell, (s: FriendScene) => string> = {
  mightyFirst: (s) =>
    `내 손에 마이티(${cardLabel(mightyOf(RULES, s.kiruda))})가 없어요. 조커와 기루다 A는 마이티보다 약해요.`,
  jokerSecond: (s) =>
    `마이티(${cardLabel(mightyOf(RULES, s.kiruda))})는 내 손에 있고 조커가 없어요. 조커는 기루다 A보다 세요.`,
  aceThird: (s) =>
    `마이티와 조커는 내 손에 있고 기루다 A(${cardLabel(kirudaAce(s.kiruda))})가 없어요. 기루다는 다른 무늬를 모두 이기니, 기루다 A가 다른 무늬의 A보다 세요.`,
};

function friendQuiz(p: FriendPick): Step {
  const scene = friendScene(p);
  const choices = friendChoices(RULES, scene);
  const book = bookFriend(RULES, scene) as Card;
  const goal = { kiruda: p.kiruda, score: p.score };
  return {
    kind: "quiz",
    question: `${goalLabel(goal)} 주공이에요. 내 손은 아래 10장이에요. 정석대로라면 프렌드를 어떻게 정할까요?`,
    cards: sortedHand(scene.hand, p.kiruda),
    options: choices.map(answerLabel),
    answer: choices.indexOf(book),
    explain: `정석은 마이티 → 조커 → 기루다 A 차례로 내 손에 없는 첫 카드를 불러요. ${FRIEND_REASON[p.cell](scene)} 그래서 ${copula(cardLabel(book))}. 고수 컴퓨터도 이 패에서 ${obj(cardLabel(p.friend as Card))} 불렀어요.`,
  };
}

function friendMission(p: FriendPick): Step {
  const scene = friendScene(p);
  const goal = { kiruda: p.kiruda, score: p.score };
  const book = bookFriend(RULES, scene) as Card;
  const wrong = Object.values(FRIEND_WRONG)
    .filter((w) => w.concept === p.cell)
    .map((w) => w.solve(RULES, scene))
    .find((c): c is FriendAnswer => c !== null && c !== book);
  return {
    kind: "mission",
    title: "정석대로 프렌드 부르기",
    objective: `${goalLabel(goal)} 주공이에요. **정석대로 프렌드 카드를 고르세요.**`,
    hint: "마이티 → 조커 → 기루다 A 차례로 내 손에 있는지 보세요.",
    scenario: {
      phase: "friend",
      declarer: 0,
      goal,
      hands: [[...p.hand], [], [], [], []],
      discarded: [...p.discarded],
    },
    check: ({ events }) => {
      const declared = events.find((e) => e.type === "friendDeclared");
      if (declared?.type !== "friendDeclared") return null;
      const f = declared.friend;
      return f.kind === "card" && f.card === book ? "success" : "fail";
    },
    success: `정석대로 ${obj(cardLabel(book))} 불렀어요. ${FRIEND_REASON[p.cell](scene)} 고수 컴퓨터도 이 패에서 ${obj(cardLabel(p.friend as Card))} 불렀어요.`,
    fail: "정석은 마이티 → 조커 → 기루다 A 차례로 내 손에 없는 첫 카드예요. 다시 해 볼까요?",
    solution: [{ type: "friend", friend: { kind: "card", card: book } }],
    mistake: wrong
      ? [
          {
            type: "friend",
            friend:
              wrong === NO_FRIEND
                ? { kind: "none" }
                : { kind: "card", card: wrong },
          },
        ]
      : [],
  };
}

/**
 * 퀴즈로 쓸 장면 씨앗: bench가 칸마다 고른 후보의 앞 두 장면. 칸마다 하나씩 셋만 두면 화면 자리 지름길이 늘 3분의 2에 닿는다.
 * 보기 겉모습 지름길(basics-shortcuts.ts)은 basics.test.ts가 본다
 */
export const FRIEND_QUIZ_SEEDS: readonly number[] = [5, 6, 1, 31, 13, 26];

/** 미션으로 쓸 장면 씨앗: 퀴즈에 쓰지 않은 기루다 A 칸 셋째 장면 */
export const FRIEND_MISSION_SEED = 34;

export const FRIEND_QUIZ_PICKS: FriendPick[] = FRIEND_QUIZ_SEEDS.flatMap(
  (seed) => FRIEND_PICKS.filter((p) => p.seed === seed),
);
export const FRIEND_MISSION_PICK: FriendPick | undefined = FRIEND_PICKS.find(
  (p) => p.seed === FRIEND_MISSION_SEED,
);

export const FRIEND_QUIZZES: Step[] = FRIEND_QUIZ_PICKS.map(friendQuiz);
export const FRIEND_MISSIONS: Step[] = FRIEND_MISSION_PICK
  ? [friendMission(FRIEND_MISSION_PICK)]
  : [];
