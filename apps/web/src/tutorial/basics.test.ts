// 마이티 초급 2 「바닥 카드 묻기」·초급 3 「프렌드 고르기」(docs/60-curriculum-mighty.md 2-2절, 정석 채점 2026-12-13 HQ 정함).
// 장면은 bench(basics-select.strength.ts)가 고수 컴퓨터로 고른 기록(basics-bench.json)에서 온다. 이 시험은 기록이 지금 소스에
// 맞는지, 기록의 장면이 정석으로 닫히고 고수 답이 정석 술어를 지나는지, 이름 붙은 틀린 생각이 걸리는지, 보기 겉모습 지름길이
// 3분의 2를 넘지 않는지 본다.
import { type Card, presetRules } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { cardLabel } from "@/game/terms";
import { lessonQuizOrders } from "./answer-slots";
import {
  BURY_MISSIONS,
  BURY_PICKS,
  buryScene,
  cutWords,
  FRIEND_MISSION_PICK,
  FRIEND_PICKS,
  FRIEND_QUIZ_PICKS,
  FRIEND_QUIZZES,
  friendScene,
} from "./basics";
import RECORD from "./basics-bench.json";
import {
  BURY_WRONG,
  bookFriend,
  buryCell,
  buryClosed,
  FRIEND_WRONG,
  type FriendAnswer,
  friendCell,
  friendChoices,
  isBookBury,
  NO_FRIEND,
} from "./basics-book";
import { basicsSourceCount, basicsSourceHash } from "./basics-hash-suite";
import {
  type FriendShortcutProblem,
  friendShortcutHits,
} from "./basics-shortcuts";
import { LESSONS } from "./lessons";
import { guessMissesEnough } from "./option-shortcuts";

const RULES = presetRules("standard5");

describe("bench 기록", () => {
  it("기록은 지금 소스 지문으로 만든 것이다(다르면 bench를 UPDATE=1로 다시 돌린다)", () => {
    expect(basicsSourceCount()).toBe(34);
    expect(RECORD.source).toBe(basicsSourceHash());
  });

  it("묻기는 비울 수 있는 무늬 하나·둘·없음 세 칸, 프렌드는 마이티 넷·조커 셋(400씨앗에서 찾은 전부)·기루다 A 넷을 골랐다", () => {
    expect(BURY_PICKS.map((p) => p.cell)).toEqual(["one", "two", "none"]);
    expect(FRIEND_PICKS.map((p) => p.cell)).toEqual([
      ...Array(4).fill("mightyFirst"),
      ...Array(3).fill("jokerSecond"),
      ...Array(4).fill("aceThird"),
    ]);
  });
});

describe("묻기: 정석 술어", () => {
  it.each(BURY_PICKS.map((p) => [p.cell, p] as const))(
    "%s: 정석으로 닫히는 패이고, 칸이 맞고, 고수가 묻은 3장은 정석이다",
    (cell, p) => {
      const scene = buryScene(p);
      expect(scene.hand).toHaveLength(13);
      expect(new Set(scene.hand).size).toBe(13);
      expect(buryClosed(scene)).toBe(true);
      expect(buryCell(RULES, scene)).toBe(cell);
      expect(isBookBury(RULES, scene, p.discard)).toBe(true);
    },
  );

  it.each(
    BURY_PICKS.flatMap((p) =>
      Object.keys(BURY_WRONG).map((name) => [p.cell, name, p] as const),
    ),
  )("%s: 틀린 생각 「%s」로 묻으면 정석이 아니다", (_cell, name, p) => {
    const scene = buryScene(p);
    const discard = BURY_WRONG[name]?.(RULES, scene) ?? [];
    expect(discard).toHaveLength(3);
    expect(isBookBury(RULES, scene, discard)).toBe(false);
  });

  // 손으로 만든 패: ♠ 기루다, ♣Q·♣J(비울 수 있음), ◆A·◆K·◆Q, ♥A·♥K
  const hand: Card[] = [
    "S2",
    "S3",
    "S5",
    "S7",
    "S9",
    "SK",
    "CQ",
    "CJ",
    "DA",
    "DK",
    "DQ",
    "HA",
    "HK",
  ];
  const scene = { kiruda: "S" as const, hand };

  it("비우기·A 한 장 남기기는 정석이고, A 아닌 한 장을 남기거나 기루다를 묻으면 정석이 아니다", () => {
    expect(isBookBury(RULES, scene, ["CQ", "CJ", "DQ"])).toBe(true);
    expect(isBookBury(RULES, scene, ["HK", "DK", "DQ"])).toBe(true);
    expect(isBookBury(RULES, scene, ["CQ", "DK", "DQ"])).toBe(true);
    expect(isBookBury(RULES, scene, ["CQ", "HK", "DQ"])).toBe(true);
    // ♣J 한 장이 남는다(A가 아님), ◆·♥는 그대로
    expect(isBookBury(RULES, scene, ["CQ", "DQ", "S2"])).toBe(false);
    expect(isBookBury(RULES, scene, ["CQ", "CJ", "S2"])).toBe(false);
    // ◆A는 마이티(기루다 ♠)
    expect(isBookBury(RULES, scene, ["DA", "DK", "DQ"])).toBe(false);
    expect(isBookBury(RULES, scene, ["CQ", "CJ"])).toBe(false);
    expect(isBookBury(RULES, scene, ["CQ", "CJ", "CJ"])).toBe(false);
  });

  it("해설 글: 비운 무늬와 A 한 장 무늬를 말한다", () => {
    expect(cutWords(scene, ["CQ", "CJ", "DQ"])).toBe("♣ 무늬를 비웠어요");
    // ◆A(마이티)와 ♥A가 한 장씩 남는다
    expect(cutWords(scene, ["HK", "DK", "DQ"])).toBe(
      "◆ 무늬에 A 한 장만 남겼어요. ♥ 무늬에 A 한 장만 남겼어요",
    );
    expect(cutWords(scene, ["CQ", "DK", "DQ"])).toBe(
      "◆ 무늬에 A 한 장만 남겼어요",
    );
  });

  it("미션 셋: 정석 답은 고수가 묻은 카드, 실수는 「기루다 밖에서 숫자만 보기」", () => {
    expect(BURY_MISSIONS).toHaveLength(3);
    BURY_MISSIONS.forEach((m, i) => {
      if (m.kind !== "mission") throw new Error("미션이 아니다");
      const p = BURY_PICKS[i];
      if (!p) throw new Error("장면 없음");
      expect(m.solution).toEqual([
        {
          type: "exchange",
          goal: { kiruda: p.kiruda, score: p.score },
          discard: p.discard,
        },
      ]);
      const wrong = m.mistake?.[0];
      expect(wrong?.type === "exchange" && wrong.discard).toEqual(
        BURY_WRONG["기루다 밖에서 숫자만 보기"]?.(RULES, buryScene(p)),
      );
      expect(m.success).toContain(cutWords(buryScene(p), p.discard));
    });
  });
});

describe("프렌드: 정석 술어와 틀린 생각", () => {
  it.each(FRIEND_PICKS.map((p) => [p.cell, p.seed, p] as const))(
    "%s(씨앗 %i): 칸이 맞고 고수가 부른 카드가 정석 답이다",
    (cell, _seed, p) => {
      const scene = friendScene(p);
      expect(scene.hand).toHaveLength(10);
      expect(scene.discarded).toHaveLength(3);
      expect(friendCell(RULES, scene)).toBe(cell);
      expect(bookFriend(RULES, scene)).toBe(p.friend);
    },
  );

  it("손으로 센 정석 답: 마이티 없음 → ♠A, 기루다 ♠이고 ◆A만 → 조커, ◆A·조커 → ♠A", () => {
    const base = {
      kiruda: "S" as const,
      discarded: ["H2", "H3", "H4"] as Card[],
    };
    const filler: Card[] = ["S2", "S3", "S4", "S5", "S6", "S7", "S8", "S9"];
    expect(
      bookFriend(RULES, {
        ...base,
        kiruda: "H",
        hand: [...filler, "HK", "HQ"],
      }),
    ).toBe("SA");
    expect(bookFriend(RULES, { ...base, hand: [...filler, "DA", "SK"] })).toBe(
      "JK",
    );
    expect(bookFriend(RULES, { ...base, hand: [...filler, "DA", "JK"] })).toBe(
      "SA",
    );
  });

  // 개념 짝: 각 틀린 생각은 자기가 모르는 칸 문제만 틀리고 다른 칸 문제는 맞힌다
  const concepts = Object.entries(FRIEND_WRONG).filter(
    ([, w]) => w.concept !== null,
  );
  it.each(
    FRIEND_PICKS.flatMap((p) =>
      concepts.map(([name, w]) => [p.cell, p.seed, name, w, p] as const),
    ),
  )("%s(씨앗 %i): 「%s」", (cell, _seed, _name, w, p) => {
    const scene = friendScene(p);
    const pick = w.solve(RULES, scene);
    if (w.concept === cell) expect(pick).not.toBe(bookFriend(RULES, scene));
    else expect(pick).toBe(bookFriend(RULES, scene));
  });

  it("보기는 정석 답과 이름 붙은 틀린 생각이 내는 카드뿐이고, 정답은 하나다", () => {
    for (const p of FRIEND_PICKS) {
      const scene = friendScene(p);
      const choices = friendChoices(RULES, scene);
      const named = new Set(
        Object.values(FRIEND_WRONG).map((w) => w.solve(RULES, scene)),
      );
      expect(choices[0]).toBe(bookFriend(RULES, scene));
      expect(choices.slice(1).every((c) => named.has(c))).toBe(true);
      // 보기가 둘인 퀴즈가 섞이면 화면 자리 지름길이 넘쳐 칸마다 보기 셋이 되는 장면만 고른다
      expect(choices).toHaveLength(3);
      expect(
        choices.every((c) => c === NO_FRIEND || !scene.hand.includes(c)),
      ).toBe(true);
    }
  });

  it("퀴즈 여섯(칸마다 둘)과 미션 하나(기루다 A 칸 셋째 장면)", () => {
    expect(FRIEND_QUIZ_PICKS.map((p) => p.cell)).toEqual(
      ["mightyFirst", "jokerSecond", "aceThird"].flatMap((c) => [c, c]),
    );
    expect(FRIEND_MISSION_PICK?.cell).toBe("aceThird");
    FRIEND_QUIZZES.forEach((q, i) => {
      const p = FRIEND_QUIZ_PICKS[i];
      if (q.kind !== "quiz" || !p) throw new Error("퀴즈가 아니다");
      expect(q.options[q.answer]).toBe(cardLabel(p.friend as Card));
      expect(q.explain).toContain("정석");
      expect(q.explain).toContain("고수 컴퓨터");
    });
  });
});

describe("프렌드 퀴즈: 보기 겉모습 지름길", () => {
  /** 화면(LessonPlayer)과 같은 공용 셈으로 정한 화면 차례의 문제 */
  function screenProblems(): FriendShortcutProblem[] {
    const orders = lessonQuizOrders(LESSONS).get("friend") ?? [];
    const lesson = LESSONS.find((l) => l.id === "friend");
    return (lesson?.steps ?? []).flatMap((s, i) => {
      const order = orders[i];
      const k = FRIEND_QUIZZES.indexOf(s);
      const p = FRIEND_QUIZ_PICKS[k];
      if (s.kind !== "quiz" || !order || !p) return [];
      const choices = friendChoices(RULES, friendScene(p));
      return [
        {
          choices: order.map((o) => choices[o] as FriendAnswer),
          answer: order.indexOf(s.answer),
          kiruda: p.kiruda,
          hand: p.hand,
        },
      ];
    });
  }

  it("어느 지름길도 퀴즈 여섯의 3분의 2 넘게 맞히지 못한다(화면 차례, 기대값). 가장 센 것은 3", () => {
    const problems = screenProblems();
    expect(problems).toHaveLength(6);
    const hits = friendShortcutHits(problems);
    const over = [...hits].filter(
      ([, h]) => !guessMissesEnough(h, problems.length),
    );
    expect(over).toEqual([]);
    expect(Math.max(...hits.values())).toBe(3);
  });

  it("지름길 셈은 늘 같은 자리·같은 카드에 정답을 둔 묶음을 잡는다", () => {
    const problems = screenProblems().map((p) => ({
      ...p,
      choices: [
        p.choices[p.answer] as FriendAnswer,
        ...p.choices.filter((_, i) => i !== p.answer),
      ],
      answer: 0,
    }));
    expect(friendShortcutHits(problems).get("화면 첫 보기")).toBe(6);
  });
});
