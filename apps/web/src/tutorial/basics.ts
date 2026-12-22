/*
 * 마이티 초급 2 「바닥 카드 묻기」·초급 3 「프렌드 고르기」를 규칙 배우기의 `declarer`·`friend` 단원 안에 넣는 설명·퀴즈·미션.
 * 새 단원을 만들지 않고 그 개념을 다루는 단원 안에 넣는다(docs/60-curriculum-mighty.md 초급 2·3).
 *
 * 채점은 정석 술어(basics-book.ts)로 한다. 장면은 bench 기록(basics-bench.json)에서 가져오고, 고수 컴퓨터가 씨앗 열 개로
 * 열 번 모두 정석과 같은 답을 낸 장면만 쓴다. 고수의 다수 의견이 정석과 다른 칸(프렌드 ②)은 문제로 내지 않고 설명에 그 분포를
 * 적는다. 해설에는 정석이라고 밝히고 고수 컴퓨터의 답을 함께 보인다.
 */
import {
  type Card,
  type Goal,
  isJoker,
  mightyOf,
  presetRules,
  rankOf,
  rankPower,
  SUITS,
  type Suit,
  suitOf,
} from "@game/mighty-engine";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";
import { copula, obj, ro, topic } from "@/lib/josa";
import { placeAnswer } from "./answer-slots";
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
  heldStrong,
  isBookBury,
  kirudaAce,
  NO_FRIEND,
} from "./basics-book";
import type { BuryPick, CellSurvey, FriendPick } from "./basics-select-suite";
import type { Step } from "./lessons";

const RULES = presetRules("standard5");

const ALL_BURY = RECORD.bury as BuryPick[];
const ALL_FRIEND = RECORD.friend as FriendPick[];
export const SURVEY = RECORD.survey as Record<string, CellSurvey>;

/** 칸의 고수 답 가운데 가장 많은 종류와 그 횟수, 모두 센 횟수 */
export function majority(key: string): {
  kind: string;
  n: number;
  total: number;
} {
  const dist = SURVEY[key]?.dist ?? {};
  const total = Object.values(dist).reduce((a, b) => a + b, 0);
  const [kind, n] = Object.entries(dist).sort((a, b) => b[1] - a[1])[0] ?? [
    "",
    0,
  ];
  return { kind, n, total };
}

/** 공약 표시: 표제어만(「♥15」, 은어 「닷트」 같은 이름을 붙이지 않는다) */
export const plainGoal = (goal: Goal) =>
  goal.kiruda === "NT"
    ? `노기루다 ${goal.score}`
    : `${SUIT_SYMBOL[goal.kiruda]}${goal.score}`;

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

/** 프렌드 답의 보기 글: 카드 이름, 노프렌드는 「노프렌드」(역할 이름으로 두면 늘 틀린 보기가 같은 글이 된다) */
export const answerLabel = (a: FriendAnswer) =>
  a === NO_FRIEND ? "노프렌드" : cardLabel(a);

const bySeed = <P extends { seed: number }>(
  picks: readonly P[],
  seeds: readonly number[],
) =>
  seeds.map((seed) => {
    const p = picks.find((x) => x.seed === seed);
    if (!p) throw new Error(`기록에 없는 장면 씨앗 ${seed}`);
    return p;
  });

/* ───────────────────────── 바닥 카드 묻기 ───────────────────────── */

/** 미션으로 쓸 장면 씨앗: 비울 수 있는 무늬가 하나·둘·없는 칸에서 하나씩 */
export const BURY_SEEDS: readonly number[] = [220, 32, 333];
export const BURY_PICKS: BuryPick[] = bySeed(ALL_BURY, BURY_SEEDS);

export const buryScene = (p: BuryPick): BuryScene => ({
  kiruda: p.kiruda,
  hand: [...p.hand, ...p.kitty],
});

/** 묻은 뒤 새로 생긴 간 칠 자리를 말로: 「♣ 무늬를 비웠어요」·「♥ 무늬에 A 한 장만 남겼어요」 */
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
    "많이 해 본 사람들이 좋다고 정리한 수를 **정석**이라고 해요. 바닥 카드를 묻을 때의 정석은 **숫자가 낮은 카드부터 묻지 않는 것**이에요. 묻을 카드는 간 칠 자리를 만들도록 골라요.",
    "기루다가 아닌 무늬 하나를 모두 묻어 비우면, 누가 그 무늬를 선으로 낼 때 기루다를 내서 그 턴을 이길 수 있어요. 이것을 간을 친다고 해요.",
    "그 무늬에 A 한 장만 남겨도 돼요. 그 무늬가 처음 나올 때는 A로 이기고, 그다음부터는 간을 칠 수 있어요. 아주 낮은 카드 한 장만 남겨도 그 카드를 한 번 내고 나면 간을 칠 수 있어요.",
    "그래서 간 칠 자리를 만드는 길은 둘이에요. 무늬 하나를 비우거나, 무늬에 A 한 장만 남기는 거예요. 어느 쪽이든 정석이에요.",
    "기루다가 아니고 A가 없고 3장 이하인 무늬는 묻어서 비울 수 있어요. 그런 무늬가 둘이면 하나만 비워도 되고, 3장으로 둘 다 비울 수 있으면 둘 다 비워도 돼요. 그런 무늬가 없으면 A가 있는 무늬에서 A만 남기고 나머지를 묻어요.",
    "어느 경우든 마이티·조커·기루다는 남겨요. 묻은 점수 카드는 여당이 가져온 것으로 치니, 10·J·Q 같은 점수 카드를 묻어도 잃지 않아요.",
    "기루다를 바꾸는 것은 바닥에서 같은 무늬 높은 카드가 2~3장 들어왔을 때만 하는 것이 정석이에요. 선거 때 그 무늬로 출마한 사람이 있었는지도 함께 봐요.",
    "이 사이트 컴퓨터 가운데 가장 센 **고수 컴퓨터**는 남의 패를 매번 조금씩 다르게 짐작해 고를 수 있어요. 이어지는 미션은 고수 컴퓨터에게 열 번 묻게 해서 열 번 모두 정석대로 묻은 패예요.",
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
    objective: `${ro(plainGoal(goal))} 당선됐어요(마이티는 ${cardLabel(mighty)}). **바닥 카드를 받은 13장 가운데 정석대로 3장을 묻으세요.**`,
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

/**
 * 퀴즈와 미션은 ③ 칸(마이티·조커가 있고 기루다 A가 없음)만 둔다. ① 칸(마이티 없음 → 마이티)은 보기 가운데 가장 센 카드가
 * 늘 답이라 내 손을 보지 않아도 풀리고 `mighty` 단원의 세기 퀴즈와 같은 사실을 물어, 설명으로만 둔다
 */
export const FRIEND_QUIZ_SEEDS: readonly number[] = [13, 124, 352];
export const FRIEND_MISSION_SEEDS: readonly number[] = [204];
export const FRIEND_QUIZ_PICKS: FriendPick[] = bySeed(
  ALL_FRIEND,
  FRIEND_QUIZ_SEEDS,
);
export const FRIEND_MISSION_PICKS: FriendPick[] = bySeed(
  ALL_FRIEND,
  FRIEND_MISSION_SEEDS,
);

export const friendScene = (p: FriendPick): FriendScene => ({
  kiruda: p.kiruda,
  hand: [...p.hand],
  discarded: [...p.discarded],
});

/** 문제로 내지 않는 ② 칸(마이티 있고 조커 없음)에서 고수가 부른 것 */
export const JOKER_SECOND = (() => {
  const key = "friend:jokerSecond";
  const book = "조커";
  return {
    ...majority(key),
    joker: SURVEY[key]?.dist[book] ?? 0,
    scenes: SURVEY[key]?.scenes ?? 0,
  };
})();

export const FRIEND_EXPLAIN: Step = {
  kind: "explain",
  title: "프렌드의 정석: 센 카드 차례로",
  body: [
    "많이 해 본 사람들이 좋다고 정리한 수를 **정석**이라고 해요. 프렌드 카드를 고르는 정석은 센 카드 차례를 따라요. 마이티가 가장 세고, 그다음이 조커, 그다음이 기루다 A예요.",
    "마이티는 ♠A이고, 기루다가 ♠일 때만 ◆A예요. 기루다 A는 기루다 무늬의 A예요. 내 손에 있는 카드는 프렌드로 부를 수 없으니, 차례대로 보며 내 손에 없는 첫 카드를 불러요.",
    "내 손에 마이티가 없으면 마이티를, 마이티가 있고 조커가 없으면 조커를, 마이티와 조커가 모두 있으면 기루다 A를 불러요.",
    "마이티와 조커콜 카드를 함께 가졌다면 조커콜 카드 무늬의 A를 프렌드로 불러, 둘째 턴에 조커콜을 하는 방법도 있어요. 그래서 이때는 부를 카드가 하나로 정해지지 않아요.",
    "마이티·조커·기루다 A를 모두 가졌을 때도 정석이 부를 카드를 하나로 정해 주지 않아요. 다른 무늬의 A, 자리를 골라 그 사람을 프렌드로 정하기, 초구 프렌드, 노프렌드 가운데 골라요. 패가 아주 세면 노프렌드도 좋아요.",
    `정석은 증명된 답이 아니에요. 이 사이트 컴퓨터 가운데 가장 센 **고수 컴퓨터**는 남의 패를 매번 조금씩 다르게 짐작해, 같은 패에서도 고르는 카드가 달라질 수 있어요. 마이티가 있고 조커가 없는 패 ${JOKER_SECOND.scenes}개를 한 패에 열 번씩 고르게 해 보니, ${JOKER_SECOND.total}번 가운데 정석의 조커는 ${JOKER_SECOND.joker}번이고 ${obj(JOKER_SECOND.kind)} ${JOKER_SECOND.n}번, 다른 카드나 초구 프렌드를 ${JOKER_SECOND.total - JOKER_SECOND.n - JOKER_SECOND.joker}번 불렀어요. 그래서 이런 패는 문제로 내지 않아요.`,
    "이어지는 문제와 미션은 마이티와 조커가 다 있고 기루다 A가 없는 패예요. 고수 컴퓨터도 열 번 모두 정석과 같은 카드를 불렀어요.",
  ],
};

const FRIEND_REASON: Record<FriendCell, (s: FriendScene) => string> = {
  mightyFirst: (s) => {
    const held = heldStrong(RULES, s);
    return `내 손에 마이티(${cardLabel(mightyOf(RULES, s.kiruda))})가 없어요. 조커와 기루다 A는 마이티보다 약해요.${held ? ` 내 손에 있는 ${topic(cardLabel(held))} 부를 수 없어요.` : ""}`;
  },
  jokerSecond: () => "",
  aceThird: (s) => {
    const kirudaCount = s.hand.filter(
      (c) => !isJoker(c) && suitOf(c) === s.kiruda,
    ).length;
    const mighty = mightyOf(RULES, s.kiruda);
    const aces = s.hand.filter(
      (c) => c !== mighty && !isJoker(c) && rankOf(c) === "A",
    ).length;
    return `마이티와 조커는 내 손에 있어 부를 수 없고, 기루다 A(${cardLabel(kirudaAce(s.kiruda))})가 없어요. 기루다는 다른 무늬를 모두 이기니, 기루다 A가 다른 무늬의 A보다 세요. 정석은 마이티·조커·A가 강하면 노프렌드를 고르는데, 이 손은 기루다 A가 없고 기루다가 ${kirudaCount}장, 마이티 말고 A가 ${aces}장이라 혼자 하기엔 약해요.`;
  },
};

/**
 * 퀴즈 셋의 정답 화면 자리. 답이 늘 기루다 A인 묶음이라(basics.test.ts 이름 붙은 예외) 자리까지 겹치면 더 쉽게 맞힌다. 단원 전체
 * 섞기에 맡기면 다른 단원을 더할 때마다 자리가 바뀌어 그런 배치가 나오므로, 가장 센 글 보기 지름길이 가장 덜 맞히는 자리로
 * 정해 둔다(숫자야구 「첫 질문은 무엇이든 같다」와 같은 방법). 가능한 자리 가운데 가장 덜 맞히는지 시험이 본다
 */
export const FRIEND_SLOTS: readonly number[] = [0, 2, 3];

/** 정답을 그 화면 자리에 둔 보기 */
export function friendQuizChoices(
  p: FriendPick,
  index: number,
  slot = FRIEND_SLOTS[index] as number,
): FriendAnswer[] {
  const choices = friendChoices(RULES, friendScene(p));
  const { options } = placeAnswer(
    { options: choices.map(answerLabel), answer: 0 },
    slot,
    `mighty/friend#${index}`,
  );
  return options.map(
    (o) => choices.find((c) => answerLabel(c) === o) as FriendAnswer,
  );
}

function friendQuiz(p: FriendPick, index: number): Step {
  const scene = friendScene(p);
  const choices = friendQuizChoices(p, index);
  const book = bookFriend(RULES, scene) as Card;
  const goal = { kiruda: p.kiruda, score: p.score };
  return {
    kind: "quiz",
    question: `${plainGoal(goal)} 주공이에요. 내 손은 아래 10장이에요. 정석대로라면 프렌드를 어떻게 정할까요?`,
    cards: sortedHand(scene.hand, p.kiruda),
    options: choices.map(answerLabel),
    answer: choices.indexOf(book),
    placed: "book",
    explain: `정석은 마이티 → 조커 → 기루다 A 차례로 내 손에 없는 첫 카드를 불러요. ${FRIEND_REASON[p.cell](scene)} 그래서 ${copula(cardLabel(book))}. 고수 컴퓨터도 이 패에서 열 번 모두 ${obj(cardLabel(p.friend as Card))} 불렀어요.`,
  };
}

function friendMission(p: FriendPick, index: number): Step {
  const scene = friendScene(p);
  const goal = { kiruda: p.kiruda, score: p.score };
  const book = bookFriend(RULES, scene) as Card;
  const wrong = Object.values(FRIEND_WRONG)
    .filter((w) => w.concept === p.cell)
    .map((w) => w.solve(RULES, scene))
    .find((c): c is FriendAnswer => c !== null && c !== book);
  return {
    kind: "mission",
    title: `정석대로 프렌드 부르기 ${index + 1}`,
    objective: `${plainGoal(goal)} 주공이에요. **정석대로 프렌드 카드를 고르세요.**`,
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
    success: `정석대로 ${obj(cardLabel(book))} 불렀어요. ${FRIEND_REASON[p.cell](scene)} 고수 컴퓨터도 이 패에서 열 번 모두 ${obj(cardLabel(p.friend as Card))} 불렀어요.`,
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

export const FRIEND_QUIZZES: Step[] = FRIEND_QUIZ_PICKS.map(friendQuiz);
export const FRIEND_MISSIONS: Step[] = FRIEND_MISSION_PICKS.map(friendMission);
