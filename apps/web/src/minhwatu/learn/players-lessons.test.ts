/*
 * 민화투 배우기 고급 판단 「인원에 따라」 단원(learn/players-lessons.ts, docs/60-curriculum-minhwatu.md M12).
 * 퀴즈의 정답·보기가 엔진과 이름 붙은 틀린 셈에서만 나오는지, 문제가 그 개념 하나 때문에 풀리는지, 지름길·정답 자리 기준을
 * 지나는지(고르기 도구로 다시 골라 견줌), 글 속 숫자가 엔진·카드 자료·bench 기록과 맞는지, 판단 문제를 두지 않은 근거가 기록과
 * 맞는지, 둘이서·넷이서 미션 장면이 처음 나눈 판인지 본다.
 */
import { createRng } from "@game/core/rng";
import { cardOf, HWATU_DECK } from "@game/hwatu";
import { minhwatuIntermediateBot } from "@game/minhwatu-ai";
import {
  cardPoints,
  createMinhwatuScenario,
  DEAL_SIZES,
  type PlayerCount,
  pendingSeats,
  STANDARD_RULES,
  scoreRound,
  step,
  viewOf,
  YAK_CARDS,
  type YakId,
  yaksOf,
} from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import type { Quiz } from "@/hwatu/learn/card-lessons";
import { SE_TIMES } from "@/hwatu/learn/strategy-pick";
import { toneProblems } from "@/study/tone";
import type { LessonLike } from "@/tutorial/answer-slots";

import { minhwatuLessons, tutorialRulesOf } from "../tutorial";
import {
  explainFactsOf,
  type Fact,
  MISSION_SEEDS,
  missionDeal,
  PLAYERS_LESSON_ID,
  PLAYERS_QUIZZES,
  PLAYERS_RECORD,
  PLAYERS_STEP_FACTS,
  PLAYERS_STEP_QUIZ,
  playersFact,
  playersLessonOnce,
  playersLessonWith,
  toldFact,
  withCommas,
} from "./players-lessons";
import {
  ANY_COUNT,
  asksWho,
  conceptOf,
  fitting,
  NO_COUNT,
  PLAYER_WORDS,
  PLAYERS_QUIZ_CONCEPTS,
  PLAYERS_WRONG_CALCS,
  type PlayersQuiz,
  questionNumbers,
  quizText,
  textWithout,
  yakPoints,
} from "./players-quiz";
import {
  bankAllows,
  explainAllowed,
  explainPairs,
  explainRevealed,
  lessonFaults,
  mirroredPairs,
  PER_CONCEPT,
  PLAYERS_SLOT_EXCEPTION,
  placedShown,
  playedEnd,
  quizBank,
  quizFaults,
  sizedPairs,
  toldBy,
  withoutAsked,
} from "./players-quiz-suite";
import { signed } from "./settle-quiz";
import {
  playersSourceCount,
  playersSourceHash,
  strategySourceCount,
} from "./strategy-hash-suite";
import { PICK_MARGIN } from "./strategy-quiz";
import { MIN_GAP } from "./yak-quiz";

const LESSON = playersLessonOnce();
const QUIZZES = LESSON.steps.flatMap((s, i) => {
  if (s.kind !== "quiz") return [];
  const data = PLAYERS_STEP_QUIZ.get(s);
  if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${i}`);
  return [
    {
      step: s as Quiz,
      data,
      name: `${i + 1}쪽 ${data.kind} ${data.players}명`,
    },
  ];
});
const COUNTS: readonly PlayerCount[] = [2, 3, 4];
/** 이 단원 설명 쪽이 드러내는 사실과 점수 */
const TOLD = explainRevealed(explainFactsOf(LESSON));
/** 설명 쪽 때문에 후보에서 빠지는 꼴(꼴·인원·내 약 점수) */
const DROPPED: readonly string[] = ["worth-net 2 30", "worth-who 2 30"];

/* ---------- 정답을 정답 함수와 다른 길로 센다 ---------- */

/** 48장 카드 점수 합(엔진 카드 점수로 따로 센다) */
const DECK_TOTAL = HWATU_DECK.reduce((n, c) => n + cardPoints(c.id), 0);
const rules = (players: PlayerCount) => ({ ...STANDARD_RULES, players });
/** 약 점수(엔진 `yaksOf`로 그 약 카드만 먹은 패를 본다) */
const yakValueOf = (yak: YakId) =>
  yaksOf([...YAK_CARDS[yak]], STANDARD_RULES).find((y) => y.id === yak)
    ?.value ?? Number.NaN;
/** 엔진 판 점수 내역의 본 */
const engineBon = (players: PlayerCount) =>
  scoreRound(
    Array.from({ length: players }, () => []),
    rules(players),
  )[0]?.base ?? Number.NaN;
/** 엔진 판 점수 내역으로 센 약 주고받기(판 점수 − 카드 + 본) */
function engineYak(players: PlayerCount, mine: YakId, theirs?: YakId): number {
  const piles: string[][] = Array.from({ length: players }, () => []);
  piles[0] = [...YAK_CARDS[mine]];
  if (theirs) piles[1] = [...YAK_CARDS[theirs]];
  const s = scoreRound(piles, rules(players))[0];
  return s ? s.total - s.cards + s.base : Number.NaN;
}
/** 엔진 값이 보인 점수와 같은 인원(하나뿐이어야 한다) */
function onlyCount(valueAt: (n: PlayerCount) => number, shown: number) {
  const hits = COUNTS.filter((n) => valueAt(n) === shown);
  expect(hits).toHaveLength(1);
  return PLAYER_WORDS[hits[0] as PlayerCount];
}

/** 보인 점수(인원을 묻는 꼴, 문제의 인원으로 엔진이 센 값) */
function shownNumber(q: PlayersQuiz): number {
  switch (q.kind) {
    case "bon-who":
      return engineBon(q.players);
    case "bon-total-who":
      return playedEnd(q.players, q.game).result?.scores[0]?.total ?? NaN;
    case "worth-who":
      return engineYak(q.players, q.mine);
    default:
      throw new Error("보인 점수가 없는 문제");
  }
}

function expected(q: PlayersQuiz): string {
  switch (q.kind) {
    case "bon-base":
      return quizText(q, DECK_TOTAL / q.players);
    case "bon-diff":
      return quizText(q, engineBon(q.players) - engineBon(3));
    case "bon-total":
      return quizText(
        q,
        playedEnd(q.players, q.game).result?.scores[0]?.total ?? NaN,
      );
    case "worth-get":
      return quizText(q, engineYak(q.players, q.mine));
    case "worth-net":
      return quizText(q, engineYak(q.players, q.mine, q.theirs));
    case "bon-who":
      return onlyCount(engineBon, shownNumber(q));
    case "bon-total-who":
      return onlyCount((n) => q.cards - engineBon(n), shownNumber(q));
    case "worth-who":
      return onlyCount((n) => engineYak(n, q.mine), shownNumber(q));
  }
}

describe("정답은 엔진으로 센 값이다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 정답 보기는 엔진으로 따로 센 답 하나뿐이다",
    (_name, { step: st, data }) => {
      expect(st.options[st.answer]).toBe(expected(data));
      expect(fitting(st.options, expected(data))).toEqual([st.answer]);
    },
  );

  it("판 점수 문제의 카드 점수는 그 씨앗으로 둔 판 끝 내 카드 점수이고, 그 판은 아무도 약을 이루지 못했다", () => {
    const totals = QUIZZES.filter(
      (q) => q.data.kind === "bon-total" || q.data.kind === "bon-total-who",
    );
    for (const { data } of totals) {
      if (data.kind !== "bon-total" && data.kind !== "bon-total-who") continue;
      const end = playedEnd(data.players, data.game);
      expect(end.rules.players).toBe(data.players);
      expect(end.result?.scores[0]?.cards).toBe(data.cards);
      expect(end.result?.scores.every((x) => x.yaks.length === 0)).toBe(true);
    }
  });

  it("약 문제의 두 약은 카드가 겹치지 않는다(두 사람이 저마다 이룰 수 있다)", () => {
    for (const { data } of QUIZZES)
      if (data.kind === "worth-net")
        expect(
          YAK_CARDS[data.mine].filter((id) =>
            YAK_CARDS[data.theirs].includes(id),
          ),
        ).toEqual([]);
  });
});

describe("오답은 정답과 상관없이 정의한 이름 붙은 틀린 셈에서만 나온다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 보기는 엔진 정답과 틀린 셈의 답을 모은 것 그대로이고, 정답이 아닌 보기는 모두 어떤 틀린 셈이 낸 답이다",
    (_name, { step: st, data }) => {
      // 틀린 셈은 문제의 바탕 값만 받는다(정답을 받지 않는다). 그 답들을 따로 모아 보기와 견준다
      const wrong = PLAYERS_WRONG_CALCS.flatMap((w) => {
        const t = w.text(data);
        return t === null ? [] : [t];
      });
      expect(new Set(st.options)).toEqual(new Set([expected(data), ...wrong]));
      expect(st.options).toHaveLength(new Set(st.options).size);
      for (const [i, o] of st.options.entries())
        if (i !== st.answer) expect(wrong).toContain(o);
      expect(st.options.length).toBeGreaterThanOrEqual(3);
    },
  );

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 정답은 그 개념을 모르는 셈에 걸리지 않는다(그 셈의 답은 정답과 다르다)",
    (_name, { data }) => {
      const calc = PLAYERS_WRONG_CALCS.find(
        (w) => w.concept === conceptOf(data),
      );
      const t = calc?.text(data);
      expect(t).not.toBeNull();
      expect(t).not.toBe(expected(data));
    },
  );

  it("틀린 셈의 답은 문제의 바탕 값만으로 정해진다(넷이서 홍단·풍약, 셋이서 본 80점을 보인 문제)", () => {
    const net: PlayersQuiz = {
      kind: "worth-net",
      players: 4,
      mine: "hongdan",
      theirs: "pungyak",
    };
    expect(
      Object.fromEntries(PLAYERS_WRONG_CALCS.map((w) => [w.id, w.text(net)])),
    ).toEqual({
      "bon-three": null,
      "bon-others": null,
      "bon-whole": null,
      "bon-none": null,
      "worth-three": signed(30 * 2 - 20),
      "worth-all": signed(30 * 4 - 20),
      "worth-one": signed(30 - 20),
      "pay-like-mine": signed(30 * 3 - 20 * 3),
      "pay-none": signed(30 * 3),
    });
    const who: PlayersQuiz = { kind: "bon-who", players: 3 };
    expect(
      Object.fromEntries(PLAYERS_WRONG_CALCS.map((w) => [w.id, w.text(who)])),
    ).toEqual({
      "bon-three": ANY_COUNT,
      "bon-others": PLAYER_WORDS[4],
      "bon-whole": NO_COUNT,
      "bon-none": null,
      "worth-three": null,
      "worth-all": null,
      "worth-one": null,
      "pay-like-mine": null,
      "pay-none": null,
    });
    expect(yakValueOf("hongdan")).toBe(30);
    expect(yakValueOf("pungyak")).toBe(20);
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 그 개념만 모르는 셈은 틀린 보기 하나를 고르고, 다른 개념만 모르는 셈은 정답을 고른다",
    (_name, { step: st, data }) => {
      const own = fitting(st.options, textWithout(data, conceptOf(data)));
      expect(own).toHaveLength(1);
      expect(own).not.toEqual([st.answer]);
      for (const other of PLAYERS_QUIZ_CONCEPTS)
        if (other !== conceptOf(data))
          expect(fitting(st.options, textWithout(data, other))).toEqual([
            st.answer,
          ]);
    },
  );

  it("개념마다 문제가 넷이고, 두 개념을 모두 모르는 셈(문제마다 셈하는 규칙이 하나라 그 문제 개념을 모르는 셈과 같다)은 모든 문제를 틀린다", () => {
    for (const c of PLAYERS_QUIZ_CONCEPTS)
      expect(QUIZZES.filter((q) => conceptOf(q.data) === c)).toHaveLength(
        PER_CONCEPT,
      );
    const wrong = QUIZZES.filter((q) => {
      const t = textWithout(q.data, conceptOf(q.data));
      return q.step.options.indexOf(t) !== q.step.answer;
    });
    expect(wrong).toHaveLength(QUIZZES.length);
  });

  it("인원을 묻는 문제는 다른 문제의 풀이·해설이 드러낸 사실이나 같은 인원과 함께 드러난 점수를 기억해 풀리지 않는다", () => {
    expect(mirroredPairs(QUIZZES.map((q) => q.data))).toEqual([]);
  });

  describe("앞 문제의 풀이·해설을 기억해 풀리는 짝 찾기", () => {
    it("사실(정답): 넷이서 혼자 초약이면 몇 점 ↔ 혼자 초약으로 받은 점수로 몇이서", () => {
      expect(
        mirroredPairs([
          { kind: "worth-get", players: 4, mine: "choyak" },
          { kind: "worth-who", players: 4, mine: "choyak" },
        ]),
      ).toEqual(["사실: worth-get→worth-who 약 하나의 값 4 20"]);
    });

    it("사실은 약 이름이 아니라 약 점수로 본다: 넷이서 혼자 풍약이면 몇 점 ↔ 혼자 초약으로 받은 점수로 몇이서(둘 다 20점)", () => {
      expect(yakPoints("pungyak")).toBe(yakPoints("choyak"));
      expect(
        mirroredPairs([
          { kind: "worth-get", players: 4, mine: "pungyak" },
          { kind: "worth-who", players: 4, mine: "choyak" },
        ]),
      ).toEqual(["사실: worth-get→worth-who 약 하나의 값 4 20"]);
    });

    it("사실(해설): 주고받는 약 점수의 해설이 보인 내 약 값 ↔ 그 약으로 받은 점수로 몇이서", () => {
      expect(
        mirroredPairs([
          {
            kind: "worth-net",
            players: 4,
            mine: "choyak",
            theirs: "hongdan",
          },
          { kind: "worth-who", players: 4, mine: "choyak" },
        ]),
      ).toEqual(["사실: worth-net→worth-who 약 하나의 값 4 20"]);
    });

    it("사실(해설): 본이 몇 점 늘거나 주는지의 해설이 보인 둘이서 본 ↔ 본으로 몇이서", () => {
      expect(
        mirroredPairs([
          { kind: "bon-diff", players: 2 },
          { kind: "bon-who", players: 2 },
        ]),
      ).toEqual(["사실: bon-diff→bon-who 본 2"]);
    });

    it("HQ 결정: 셋이서 값(셋이서 본 80점)은 기본 판 규칙이라 해설이 보여도 드러난 사실로 세지 않는다", () => {
      expect(
        mirroredPairs([
          { kind: "bon-diff", players: 2 },
          { kind: "bon-who", players: 3 },
        ]),
      ).toEqual([]);
    });

    it("사실(해설): 판 점수 해설이 보인 본 ↔ 같은 인원의 카드 점수·판 점수로 몇이서", () => {
      expect(
        mirroredPairs([
          { kind: "bon-total", players: 2, game: 1, cards: 100 },
          { kind: "bon-total-who", players: 2, game: 2, cards: 90 },
        ]),
      ).toEqual(["사실: bon-total→bon-total-who 본 2"]);
    });

    it("점수: 넷이서 본 60점 ↔ 혼자 초약으로 60점 받았으면 몇이서(약 개념 없이 「60점이면 넷이서」로 맞힌다)", () => {
      expect(
        mirroredPairs([
          { kind: "bon-base", players: 4 },
          { kind: "worth-who", players: 4, mine: "choyak" },
        ]),
      ).toEqual(["점수: bon-base→worth-who 4명 60점"]);
    });

    it("HQ 결정: 답이 셋이서인 인원 묻기는 기본 판 규칙만으로 풀려 후보에 두지 않고, 둘이서·넷이서 인원 묻기와 점수 꼴은 둔다", () => {
      expect(bankAllows({ kind: "bon-who", players: 3 })).toBe(false);
      expect(
        bankAllows({ kind: "bon-total-who", players: 3, game: 1, cards: 85 }),
      ).toBe(false);
      expect(
        bankAllows({ kind: "worth-who", players: 3, mine: "choyak" }),
      ).toBe(false);
      expect(bankAllows({ kind: "bon-who", players: 2 })).toBe(true);
      expect(
        bankAllows({ kind: "worth-who", players: 4, mine: "choyak" }),
      ).toBe(true);
      expect(bankAllows({ kind: "bon-diff", players: 2 })).toBe(true);
      expect(
        QUIZZES.filter((q) => asksWho(q.data) && q.data.players === 3),
      ).toEqual([]);
      expect(quizBank().every(bankAllows)).toBe(true);
    });

    it("짝이 아닌 것: 인원이 다른 약 값, 인원이 다른 본, 인원을 묻지 않는 문제끼리", () => {
      expect(
        mirroredPairs([
          { kind: "worth-get", players: 4, mine: "choyak" },
          { kind: "worth-who", players: 3, mine: "choyak" },
          { kind: "bon-base", players: 4 },
          { kind: "bon-diff", players: 4 },
        ]),
      ).toEqual([]);
    });
  });

  it("단원 문제는 같은 단원 설명 쪽이 드러낸 약 값 사실(주고받기의 받는 쪽 포함)이나, 인원 묻기면 같은 인원과 함께 보인 점수를 기억해 풀리지 않는다", () => {
    expect(
      explainPairs(
        QUIZZES.map((q) => q.data),
        TOLD,
      ),
    ).toEqual([]);
  });

  it("설명 쪽이 드러내는 것은 둘이서 홍단(30점 약)의 값 하나다(본은 외울 규칙, 셋이서 값은 기본 규칙이라 세지 않는다)", () => {
    expect(TOLD).toEqual({
      facts: ["약 하나의 값 2 30"],
      scores: ["2명 30점"],
    });
  });

  it("후보에서 빠지는 것은 둘이서 30점 약의 값을 바탕으로 셈하는 문제뿐이고, 단원 문제는 남는다", () => {
    expect(toldBy(playersLessonWith)).toEqual(TOLD);
    const bank = quizBank();
    const allowed = explainAllowed(bank, TOLD);
    const dropped = bank.filter((q) => !allowed.includes(q));
    expect([
      ...new Set(
        dropped.map(
          (q) =>
            `${q.kind} ${q.players}${"mine" in q ? ` ${yakPoints(q.mine)}` : ""}`,
        ),
      ),
    ]).toEqual(DROPPED);
    for (const { data } of QUIZZES)
      expect(
        allowed.some((q) => JSON.stringify(q) === JSON.stringify(data)),
      ).toBe(true);
  });

  it("고르기 도구가 받는 후보 짝(`sizedPairs`, 두 고르기 도구가 함께 씀)은 넘겨받은 단원의 설명 쪽을 본다: 설명이 단원 문제의 약 값을 드러내면 그 묶음이 나오지 않는다", () => {
    const bank = QUIZZES.map((q) => q.data);
    const size = { bon: PER_CONCEPT, worth: PER_CONCEPT };
    expect([...sizedPairs(bank, playersLessonWith, size)]).toEqual([
      expect.arrayContaining(bank),
    ]);
    // 설명 쪽 하나가 「넷이서 풍약 60점」을 보이는 단원(넷이서 초약을 주고받는 단원 문제와 짝)
    const page = { kind: "explain", title: "약 하나의 무게", body: [] };
    PLAYERS_STEP_FACTS.set(page, [playersFact.worth(4, "pungyak")]);
    const telling = () => ({
      id: PLAYERS_LESSON_ID,
      steps: [page] as unknown as LessonLike["steps"],
    });
    expect([...sizedPairs(bank, telling, size)]).toEqual([]);
  });

  describe("설명 쪽을 기억해 풀리는 짝 찾기", () => {
    it("사실(점수 묻기): 설명 「넷이서 풍약 60점」 ↔ 넷이서 나는 초약·지우는 풍약을 이뤘을 때 주고받는 점수(받는 쪽)", () => {
      expect(
        explainPairs(
          [
            {
              kind: "worth-net",
              players: 4,
              mine: "choyak",
              theirs: "pungyak",
            },
            { kind: "worth-get", players: 4, mine: "biyak" },
          ],
          explainRevealed([playersFact.worth(4, "pungyak")]),
        ),
      ).toEqual([
        "설명 사실: worth-net 약 하나의 값 4 20",
        "설명 사실: worth-get 약 하나의 값 4 20",
      ]);
    });

    it("주고받기는 받는 쪽만 본다: 설명 「넷이서 홍단 90점」 ↔ 넷이서 나는 초약·지우는 홍단이면 짝이 아니다", () => {
      expect(
        explainPairs(
          [
            {
              kind: "worth-net",
              players: 4,
              mine: "choyak",
              theirs: "hongdan",
            },
          ],
          explainRevealed([playersFact.worth(4, "hongdan")]),
        ),
      ).toEqual([]);
    });

    it("사실: 설명 「넷이서 홍단 90점」 ↔ 혼자 홍단으로 90점이면 몇이서", () => {
      expect(
        explainPairs(
          [{ kind: "worth-who", players: 4, mine: "hongdan" }],
          explainRevealed([playersFact.worth(4, "hongdan")]),
        ),
      ).toEqual(["설명 사실: worth-who 약 하나의 값 4 30"]);
    });

    it("사실은 약 점수로 본다: 설명 「둘이서 풍약 20점」 ↔ 혼자 초약으로 20점이면 몇이서", () => {
      expect(
        explainPairs(
          [{ kind: "worth-who", players: 2, mine: "choyak" }],
          explainRevealed([playersFact.worth(2, "pungyak")]),
        ),
      ).toEqual(["설명 사실: worth-who 약 하나의 값 2 20"]);
    });

    it("점수(인원 묻기): 설명 「둘이서 홍단 30점」 ↔ 판 점수가 +30점으로 보인 둘이서 판으로 몇이서(본 개념 없이 「30점이면 둘이서」)", () => {
      expect(
        explainPairs(
          [{ kind: "bon-total-who", players: 2, game: 1, cards: 150 }],
          explainRevealed([playersFact.worth(2, "hongdan")]),
        ),
      ).toEqual(["설명 점수: bon-total-who 2명 30점"]);
    });

    it("HQ 결정: 본(120·80·60)은 외울 규칙이라 설명이 알려도 세지 않는다. 셋이서 값, 인원 없이 보인 약 점수·카드 점수 합도 세지 않는다", () => {
      expect(
        explainRevealed([
          playersFact.bon(2),
          playersFact.bon(4),
          playersFact.worth(3, "hongdan"),
          playersFact.yak("hongdan"),
          playersFact.total(),
        ]),
      ).toEqual({ facts: [], scores: [] });
      expect(
        explainPairs(
          [
            { kind: "bon-who", players: 2 },
            { kind: "bon-base", players: 4 },
          ],
          explainRevealed([playersFact.bon(2), playersFact.bon(4)]),
        ),
      ).toEqual([]);
    });
  });

  it("둘이서·넷이서 문제가 모두 있고, 몇이서 친 판인지 묻는 문제가 있다", () => {
    const players = new Set(QUIZZES.map((q) => q.data.players));
    expect(players.has(2) && players.has(4)).toBe(true);
    expect(QUIZZES.some((q) => asksWho(q.data))).toBe(true);
  });
});

describe("지름길: 보기 겉모습만 보는 풀이는 많이 맞히지 못한다", () => {
  it("단원과 개념마다의 묶음에서 보기 글·수·글자 수로 빼고 고르기, 문제 글의 수를 그대로 쓴 보기를 먼저 빼고 고르기, 정답 글 쏠림이 모두 3분의 2에 못 미친다(화면 자리를 보지 않는 검사)", () => {
    const shown = QUIZZES.map((q) => ({
      options: q.step.options,
      answer: q.step.answer,
      asked: questionNumbers(q.data),
    }));
    expect(
      quizFaults(
        QUIZZES.map((q) => q.data),
        shown,
        false,
      ),
    ).toEqual([]);
    expect(lessonFaults(LESSON)).toEqual([]);
  });

  // 이름 붙은 예외(HQ 결정 2026-12-13): 앞 문제를 기억해 풀리는 짝을 막고 셋이서 인원 묻기를 뺀 뒤로는 문제 수를 넷·넷에서 둘까지
  // 줄여도 모든 검사를 지나는 조합이 없어, 넷·넷에서 화면 정답 자리 지름길이 가장 적게 걸린 배치를 쓴다(`leastFaultQuizzes`).
  // 걸린 것은 모두 약 묶음 넷 가운데 셋을 맞히는 화면 자리 지름길이다. 나아지면 이 시험이 실패한다(docs/map.json 민화투 할 일)
  it("예외: 화면 자리까지 보면 약 묶음에서 화면 첫·마지막 보기 지름길 아홉이 넷 가운데 셋을 맞힌다(고르기 도구가 찾은 가장 적게 걸린 배치)", () => {
    const shown = QUIZZES.map((q) => ({
      options: q.step.options,
      answer: q.step.answer,
      asked: questionNumbers(q.data),
    }));
    expect(
      quizFaults(
        QUIZZES.map((q) => q.data),
        shown,
      ),
    ).toEqual(PLAYERS_SLOT_EXCEPTION);
  });

  it("단원 문제는 고르기 도구가 고른 목록 그대로다(다시 고르기는 bench players.strength.ts)", () => {
    expect(QUIZZES.map((q) => q.data)).toEqual(
      PLAYERS_QUIZZES.map((p) => p.quiz),
    );
    for (const [i, p] of PLAYERS_QUIZZES.entries()) {
      expect(QUIZZES[i]?.step.options).toEqual(p.options);
      expect(QUIZZES[i]?.step.answer).toBe(placedShown(p).answer);
    }
  });

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 「문제 글의 수」는 물음 글에 나온 숫자 그대로다",
    (_name, { step: st, data }) => {
      const inText = (st.question.match(/\d+/g) ?? []).map(Number);
      expect([...questionNumbers(data)].sort((a, b) => a - b)).toEqual(
        inText.sort((a, b) => a - b),
      );
    },
  );

  it("「문제 글의 수를 그대로 쓴 보기 빼기」는 물음 글의 점수와 크기가 같은 보기를 뺀다(빼기표가 붙어도)", () => {
    expect(
      withoutAsked({
        options: ["+30점", "−10점", "+20점", "인원과 상관없어요"],
        answer: 1,
        asked: [30, 20],
      }),
    ).toEqual({
      options: ["−10점", "인원과 상관없어요"],
      answer: 0,
      asked: [30, 20],
    });
  });

  it("지름길 검사는 한쪽으로 쏠린 묶음을 잡는다(같은 문제 넷)", () => {
    const one = QUIZZES[0] as (typeof QUIZZES)[number];
    const shown = {
      options: one.step.options,
      answer: one.step.answer,
      asked: questionNumbers(one.data),
    };
    expect(
      quizFaults(
        [one.data, one.data, one.data, one.data],
        [shown, shown, shown, shown],
      ),
    ).not.toEqual([]);
  });
});

/* ---------- 글 속 숫자 ---------- */

function computed(f: Fact): string {
  switch (f.kind) {
    case "hand":
    case "floor":
      return `${DEAL_SIZES[f.players][f.kind]}장`;
    case "deck":
      return `${HWATU_DECK.length - DEAL_SIZES[f.players].hand * f.players - DEAL_SIZES[f.players].floor}장`;
    case "turns":
      return `${DEAL_SIZES[f.players].hand}번`;
    case "total":
      return `${DECK_TOTAL}점`;
    case "bon":
      return `${engineBon(f.players)}점`;
    case "people":
      return `${f.players}명`;
    case "payers":
      return `${f.players - 1}명`;
    case "yak":
    case "yakValue":
      return `${yakValueOf(f.yak)}점`;
    case "worth":
      return `${engineYak(f.players, f.yak)}점`;
    case "cards":
      return f.quiz.kind === "bon-total" || f.quiz.kind === "bon-total-who"
        ? `${playedEnd(f.quiz.players, f.quiz.game).result?.scores[0]?.cards}점`
        : "";
    case "score":
      return signed(shownNumber(f.quiz));
    case "answer":
      return expected(f.quiz);
    case "kindPoints":
      return `${cardPoints(HWATU_DECK.find((c) => c.kind === f.card)?.id ?? "")}점`;
    case "margin":
      return `${PICK_MARGIN}점`;
    case "minGap":
      return `${MIN_GAP}점`;
    case "seTimes":
      return `${SE_TIMES}배`;
    case "yakSize":
      return `${YAK_CARDS[f.yak].length}장`;
    case "yakMonth":
      return `${cardOf(YAK_CARDS[f.yak][f.index] as string).month}월`;
    case "survey": {
      const s = PLAYERS_RECORD.survey;
      const n = {
        games: s.tables.find((t) => t.players === 2)?.games,
        games4: s.tables.find((t) => t.players === 4)?.games,
        scenes: s.scenes["2"],
        scenes4: s.scenes["4"],
        differs: s.differs["2"],
        differs4: s.differs["4"],
        splits: s.splits["2"],
        splits4: s.splits["4"],
        knowing: s.rollout["2"].knowing,
        naive: s.rollout["2"].naive,
        unclear: s.rollout["2"].unclear,
      }[f.what];
      return `${withCommas(n ?? Number.NaN)}${f.what.startsWith("games") ? "판" : "개"}`;
    }
    default:
      throw new Error(`이 단원이 쓰지 않는 근거 항목: ${f.kind}`);
  }
}

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진·카드 자료·기록으로 다시 센다", () => {
  it("근거 항목의 값은 따로 센 값이다", () => {
    let seen = 0;
    for (const st of LESSON.steps)
      for (const f of PLAYERS_STEP_FACTS.get(st as Quiz) ?? []) {
        expect(f.shown, f.kind).toBe(computed(f));
        seen++;
      }
    expect(seen).toBeGreaterThan(QUIZZES.length * 3);
  });

  it("근거 항목이 채운 자리를 지우면 숫자도 수 낱말도 남지 않는다", () => {
    expect(`${LESSON.title} ${LESSON.summary}`).not.toMatch(/\d/);
    for (const st of LESSON.steps) {
      if (st.kind === "mission") continue;
      let rest =
        st.kind === "explain"
          ? [st.title, ...st.body].join("\n")
          : [st.question, st.explain].join("\n");
      for (const f of PLAYERS_STEP_FACTS.get(st) ?? [])
        rest = rest.replace(toldFact(f), "");
      expect(rest, rest).not.toMatch(/\d/);
      expect(rest, rest).not.toMatch(
        /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|배)(?![가-힣])/,
      );
    }
  });

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 풀이에 보인 숫자로 다시 셈해도 정답 보기가 나온다",
    (_name, { step: st, data }) => {
      const fs = PLAYERS_STEP_FACTS.get(st) ?? [];
      const num = (k: Fact["kind"], i = 0) => {
        const shown = fs.filter((f) => f.kind === k)[i]?.shown ?? "";
        const n = Number(shown.replace(/[^\d]/g, ""));
        return shown.startsWith("−") ? -n : n;
      };
      switch (data.kind) {
        case "bon-base":
          return expect(quizText(data, num("total") / num("people"))).toBe(
            st.options[st.answer],
          );
        case "bon-diff":
          return expect(quizText(data, num("bon", 1) - num("bon"))).toBe(
            st.options[st.answer],
          );
        case "bon-total":
          return expect(quizText(data, num("cards") - num("bon"))).toBe(
            st.options[st.answer],
          );
        case "worth-get":
          return expect(quizText(data, num("yak") * num("payers"))).toBe(
            st.options[st.answer],
          );
        case "worth-net":
          return expect(
            quizText(data, num("yak") * num("payers") - num("yak", 1)),
          ).toBe(st.options[st.answer]);
        case "bon-who":
          expect(num("total") / num("people")).toBe(num("bon"));
          return expect(PLAYER_WORDS[num("people") as PlayerCount]).toBe(
            st.options[st.answer],
          );
        case "bon-total-who":
          expect(num("cards") - num("score")).toBe(num("bon"));
          expect(num("total") / num("people")).toBe(num("bon"));
          return expect(PLAYER_WORDS[num("people") as PlayerCount]).toBe(
            st.options[st.answer],
          );
        case "worth-who":
          expect(num("yak") * num("payers")).toBe(num("worth"));
          return expect(PLAYER_WORDS[(num("payers") + 1) as PlayerCount]).toBe(
            st.options[st.answer],
          );
      }
    },
  );
});

describe("판단 문제를 두지 않은 근거(bench 기록)", () => {
  it("기록은 지금 소스로 만든 것이다", () => {
    expect(PLAYERS_RECORD.source).toBe(playersSourceHash());
    expect(playersSourceCount()).toBe(strategySourceCount() + 5);
  });

  it("고르는 판과 조사한 판의 씨앗이 겹치지 않는다", () => {
    const ranges = [
      ...PLAYERS_RECORD.select.tables,
      ...PLAYERS_RECORD.survey.tables,
    ].map((t) => [t.seedStart, t.seedStart + t.games] as const);
    for (const [i, a] of ranges.entries())
      for (const b of ranges.slice(i + 1))
        expect(a[1] <= b[0] || b[1] <= a[0]).toBe(true);
  });

  it("묶음 검사를 지나는 판단 문제 조합은 없다: 모든 조합을 봤고, 넷이서 후보는 없으며, 한 지름길이 후보 모두를 맞힌다", () => {
    const s = PLAYERS_RECORD.select;
    const n = s.candidates["2"] + s.candidates["4"];
    expect(s.found).toBe(false);
    expect(s.stopped).toBe(false);
    expect(s.leaves).toBe(0);
    expect(n).toBeGreaterThan(0);
    expect(s.candidates["4"]).toBe(0);
    // 후보 모두를 다 맞히는 지름길이 있으면 어느 넷을 골라도 넷 모두 맞힌다(기준 8/3 미만을 지킬 수 없다)
    expect(s.alwaysHit).toContain("가져오는 카드 점수가 가장 큰 보기");
    expect(s.strongest[0]).toEqual({
      name: "가져오는 카드 점수가 가장 큰 보기",
      hits: n,
    });
    // 설명 쪽 「광처럼 카드 점수가 큰 카드」의 근거: 정답이 모두 광을 가져온다
    expect(s.bringsGwang).toBe(n);
  });

  it("조사 숫자는 서로 맞는다(조건을 지난 장면 ≤ 조건 없이 갈린 장면 ≤ 둔 장면, 조건을 지난 장면 = 굴려 보기 세 갈래의 합 = 고수 네 갈래의 합)", () => {
    const s = PLAYERS_RECORD.survey;
    for (const k of ["2", "4"] as const) {
      expect(s.splits[k]).toBeLessThanOrEqual(s.differs[k]);
      expect(s.differs[k]).toBeLessThanOrEqual(s.scenes[k]);
      const t = s.rollout[k];
      expect(t.knowing + t.naive + t.unclear).toBe(s.splits[k]);
      const e = s.expert[k];
      expect(e.knowing + e.naive + e.other + e.split).toBe(s.splits[k]);
    }
    expect(s.rollout["2"].knowing).toBeGreaterThan(s.rollout["2"].naive);
    expect(s.splits["4"]).toBe(0);
  });
});

describe("미션: 둘이서·넷이서 한 판", () => {
  it.each([2, 4] as const)(
    "%i명 미션 장면은 그 인원이 처음 나눈 판이고, 판 규칙 인원은 장면 손패 줄 수다",
    (players) => {
      const deal = missionDeal(players);
      expect(deal.hands).toHaveLength(players);
      for (const h of deal.hands)
        expect(h).toHaveLength(DEAL_SIZES[players].hand);
      expect(deal.floor).toHaveLength(DEAL_SIZES[players].floor);
      const all = [...deal.hands.flat(), ...deal.floor, ...(deal.deck ?? [])];
      expect(new Set(all).size).toBe(HWATU_DECK.length);
      expect(tutorialRulesOf(deal).players).toBe(players);
      expect(MISSION_SEEDS[players]).toBeGreaterThan(0);
    },
  );

  it.each([2, 4] as const)(
    "%i명 미션 장면에서 시작한 판은 컴퓨터끼리 끝까지 두면 끝난다",
    (players) => {
      const deal = missionDeal(players);
      let s = createMinhwatuScenario({ rules: tutorialRulesOf(deal), ...deal });
      const rng = createRng(1);
      for (let guard = 0; guard < 200 && s.result === null; guard++) {
        const seat = pendingSeats(s)[0];
        if (seat === undefined) break;
        const r = step(
          s,
          seat,
          minhwatuIntermediateBot.decide(viewOf(s, seat), rng),
        );
        if (!r.ok) throw new Error(r.error);
        s = r.state;
      }
      expect(s.result?.scores).toHaveLength(players);
    },
  );

  it("셋이서 장면은 셋이서 규칙 그대로다", () => {
    expect(tutorialRulesOf({ hands: [[], [], []], floor: [] }).players).toBe(3);
  });
});

describe("글", () => {
  it("설명·물음·해설·미션 글은 해요체 마침표·물음표 문장이다", () => {
    const texts = LESSON.steps.flatMap((s) =>
      s.kind === "explain"
        ? s.body
        : s.kind === "quiz"
          ? [s.question, s.explain]
          : [s.objective.replaceAll("**", ""), s.hint, s.success],
    );
    expect(toneProblems(texts)).toEqual([]);
  });

  it("배우기 목록 자리: 「광 먼저냐 약 먼저냐」 바로 뒤, 「복기」 바로 앞, 이름은 커리큘럼 문서 그대로", () => {
    const ids = minhwatuLessons().map((l) => l.id);
    const at = ids.indexOf(PLAYERS_LESSON_ID);
    expect(ids[at - 1]).toBe("strategy-order");
    expect(ids[at + 1]).toBe("review");
    expect(LESSON.title).toBe("인원에 따라");
  });

  it("단원은 아무 차례로 시작할 수 있다: 본·약 하나의 값·남의 약에 내는 점수를 이 단원 설명 쪽이 알린다", () => {
    const text = LESSON.steps
      .flatMap((s) => (s.kind === "explain" ? s.body : []))
      .join("\n");
    expect(text).toMatch(/\*\*본\*\*은 화투 카드 점수를 모두 더한/);
    expect(text).toMatch(/나머지 사람 한 사람마다 약 점수를 받아요/);
    expect(text).toMatch(
      /남이 약을 이루면 나는 그 약마다 약 점수를 한 번만 내요/,
    );
    expect(text).toMatch(
      /판 점수를 셀 때 내 카드 점수에서 그 판 인원의 본을 빼요/,
    );
  });
});
