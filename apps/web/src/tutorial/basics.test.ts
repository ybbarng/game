// 마이티 초급 2 「바닥 카드 묻기」·초급 3 「프렌드 고르기」(docs/60-curriculum-mighty.md 초급 2·3).
// 장면은 bench(basics-select.strength.ts)가 고수 컴퓨터로 조사한 기록(basics-bench.json)에서 온다. 이 시험은 기록이 지금 소스에
// 맞는지, 고수의 다수 의견이 정석과 같은 칸만 문제로 내는지, 기록의 장면이 정석으로 닫히는지, 이름 붙은 틀린 생각이 걸리는지,
// 보기 겉모습 지름길이 3분의 2를 넘지 않는지 본다.
import {
  type Card,
  isJoker,
  mightyOf,
  presetRules,
  rankOf,
  suitOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { cardLabel } from "@/game/terms";
import { lessonQuizOrders } from "./answer-slots";
import {
  answerLabel,
  BURY_MISSIONS,
  BURY_PICKS,
  buryScene,
  cutWords,
  FRIEND_EXPLAIN,
  FRIEND_MISSION_PICKS,
  FRIEND_MISSIONS,
  FRIEND_QUIZ_PICKS,
  FRIEND_QUIZZES,
  FRIEND_SLOTS,
  friendQuizChoices,
  friendScene,
  JOKER_SECOND,
  majority,
  plainGoal,
  SURVEY,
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
  heldStrong,
  isBookBury,
  NO_FRIEND,
} from "./basics-book";
import { basicsSourceCount, basicsSourceHash } from "./basics-hash-suite";
import {
  type FriendShortcutProblem,
  friendShortcutHits,
} from "./basics-shortcuts";
import { LESSONS } from "./lessons";
import { guessMissesEnough, optionShortcutHits } from "./option-shortcuts";

const RULES = presetRules("standard5");

describe("bench 기록", () => {
  it("기록은 지금 소스 지문으로 만든 것이다(다르면 bench를 UPDATE=1로 다시 돌린다. 수가 그대로면 restamp.strength.ts)", () => {
    expect(basicsSourceCount()).toBe(35);
    expect(RECORD.source).toBe(basicsSourceHash());
  });

  it("칸마다 장면을 조사하고 한 장면에 씨앗 열 개씩 고수 답을 셌다", () => {
    for (const [key, s] of Object.entries(SURVEY)) {
      const total = Object.values(s.dist).reduce((a, b) => a + b, 0);
      expect([key, total]).toEqual([key, s.scenes * 10]);
    }
  });
});

describe("고수의 다수 의견이 정석과 같은 칸만 문제로 낸다", () => {
  it("묻기 세 칸은 다수가 정석(비움·A 한 장)이다", () => {
    for (const cell of ["one", "two", "none"]) {
      const dist = SURVEY[`bury:${cell}`]?.dist ?? {};
      const book = (dist["무늬를 비움"] ?? 0) + (dist["A 한 장만 남김"] ?? 0);
      const total = Object.values(dist).reduce((a, b) => a + b, 0);
      expect([cell, book * 2 > total]).toEqual([cell, true]);
    }
  });

  it("프렌드 ①은 다수가 마이티, ③은 다수가 기루다 A다", () => {
    expect(majority("friend:mightyFirst").kind).toBe("마이티");
    expect(majority("friend:aceThird").kind).toBe("기루다 A");
  });

  it("프렌드 ②는 다수가 정석(조커)이 아니라 문제로 내지 않고, 설명에 실제 분포를 적는다", () => {
    expect(majority("friend:jokerSecond").kind).not.toBe("조커");
    const all = [...FRIEND_QUIZ_PICKS, ...FRIEND_MISSION_PICKS];
    expect(all.every((p) => p.cell !== "jokerSecond")).toBe(true);
    const line =
      FRIEND_EXPLAIN.kind === "explain"
        ? FRIEND_EXPLAIN.body.find((b) => b.includes("고수 컴퓨터"))
        : undefined;
    expect(line).toContain(
      `${JOKER_SECOND.total}번 가운데 정석의 조커는 ${JOKER_SECOND.joker}번이고 ${JOKER_SECOND.kind}를 ${JOKER_SECOND.n}번`,
    );
    expect([JOKER_SECOND.total, JOKER_SECOND.n, JOKER_SECOND.joker]).toEqual([
      300, 256, 27,
    ]);
  });

  it("② 칸을 가르치는 틀린 생각은 두지 않는다(고수의 다수 의견이 「마이티 다음은 기루다 A」와 같다)", () => {
    expect(
      Object.values(FRIEND_WRONG).some((w) => w.concept === "jokerSecond"),
    ).toBe(false);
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
    // ♥A를 묻어 ♥를 비우는 것은 정석이 아니다(기루다 밖 A는 남긴다)
    expect(isBookBury(RULES, scene, ["HA", "HK", "CQ"])).toBe(false);
    expect(BURY_WRONG["A도 묻어 비우기"]?.(RULES, scene)).toEqual([
      "HA",
      "HK",
      "CJ",
    ]);
  });

  it("해설 글: 비운 무늬와 A 한 장 무늬를 말한다", () => {
    expect(cutWords(scene, ["CQ", "CJ", "DQ"])).toBe("♣ 무늬를 비웠어요");
    // ◆A(마이티)와 ♥A가 한 장씩 남는다
    expect(cutWords(scene, ["HK", "DK", "DQ"])).toBe(
      "◆ 무늬에 A 한 장만 남겼어요. ♥ 무늬에 A 한 장만 남겼어요",
    );
  });

  it("미션 셋: 비울 무늬 하나·둘·없음 칸에서 하나씩, 정석 답은 고수가 묻은 카드, 실수는 「기루다 밖에서 숫자만 보기」", () => {
    expect(BURY_PICKS.map((p) => p.cell)).toEqual(["one", "two", "none"]);
    expect(BURY_MISSIONS).toHaveLength(3);
    BURY_MISSIONS.forEach((m, i) => {
      const p = BURY_PICKS[i];
      if (m.kind !== "mission" || !p) throw new Error("미션이 아니다");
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
  const used = [...FRIEND_QUIZ_PICKS, ...FRIEND_MISSION_PICKS];

  it.each(used.map((p) => [p.cell, p.seed, p] as const))(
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
    used.flatMap((p) =>
      concepts.map(([name, w]) => [p.cell, p.seed, name, w, p] as const),
    ),
  )("%s(씨앗 %i): 「%s」", (cell, _seed, _name, w, p) => {
    const scene = friendScene(p);
    const pick = w.solve(RULES, scene);
    if (w.concept === cell) expect(pick).not.toBe(bookFriend(RULES, scene));
    else expect(pick).toBe(bookFriend(RULES, scene));
  });

  it("「내 손을 안 본다」는 늘 내 손의 센 카드를 불러 틀린다", () => {
    for (const p of used) {
      const scene = friendScene(p);
      const pick = FRIEND_WRONG["내 손을 안 본다"]?.solve(RULES, scene);
      expect(pick).toBe(heldStrong(RULES, scene));
      expect(scene.hand).toContain(pick);
    }
  });

  it("보기는 정석 답과 이름 붙은 틀린 생각이 내는 답뿐이고, 내 손에 있는 센 카드가 하나 든다", () => {
    for (const p of FRIEND_QUIZ_PICKS) {
      const scene = friendScene(p);
      const choices = friendChoices(RULES, scene);
      const named = new Set(
        Object.values(FRIEND_WRONG).map((w) => w.solve(RULES, scene)),
      );
      expect(choices[0]).toBe(bookFriend(RULES, scene));
      expect(choices.slice(1).every((c) => named.has(c))).toBe(true);
      // 정석(기루다 A), 「다른 무늬 A가 더 낫다」, 「혼자 한다」(노프렌드), 「내 손을 안 본다」(내 손의 마이티)
      expect(choices).toHaveLength(4);
      const held = choices.filter(
        (c) => c !== NO_FRIEND && scene.hand.includes(c),
      );
      expect(held).toEqual([heldStrong(RULES, scene)]);
    }
  });

  it("퀴즈 셋과 미션 하나는 ③ 칸만(①은 설명으로만), 해설은 정석과 고수 답, 노프렌드가 아닌 까닭을 말한다", () => {
    expect(FRIEND_QUIZ_PICKS.map((p) => p.cell)).toEqual([
      "aceThird",
      "aceThird",
      "aceThird",
    ]);
    expect(FRIEND_MISSION_PICKS.map((p) => p.cell)).toEqual(["aceThird"]);
    FRIEND_QUIZZES.forEach((q, i) => {
      const p = FRIEND_QUIZ_PICKS[i];
      if (q.kind !== "quiz" || !p) throw new Error("퀴즈가 아니다");
      expect(q.options[q.answer]).toBe(cardLabel(p.friend as Card));
      expect(q.explain).toContain("정석");
      expect(q.explain).toContain("고수 컴퓨터도 이 패에서 열 번 모두");
      const hand = p.hand as Card[];
      const kirudaCount = hand.filter(
        (c) => !isJoker(c) && suitOf(c) === p.kiruda,
      ).length;
      const aces = hand.filter(
        (c) =>
          !isJoker(c) && rankOf(c) === "A" && c !== mightyOf(RULES, p.kiruda),
      ).length;
      expect(q.explain).toContain(
        `이 손은 기루다 A가 없고 기루다가 ${kirudaCount}장, 마이티 말고 A가 ${aces}장이라 혼자 하기엔 약해요.`,
      );
    });
    expect(FRIEND_MISSIONS).toHaveLength(1);
  });

  it("문제 글은 은어 없이 표제어로 공약을 쓴다", () => {
    expect(plainGoal({ kiruda: "D", score: 15 })).toBe("◆15");
    const texts = [...FRIEND_QUIZZES, ...FRIEND_MISSIONS, ...BURY_MISSIONS]
      .map((s) =>
        s.kind === "quiz"
          ? s.question
          : s.kind === "mission"
            ? s.objective
            : "",
      )
      .join("\n");
    expect(texts).not.toMatch(/\(.*(다리|트|삽|클|노|풀)\)/);
  });
});

describe("프렌드 퀴즈: 보기 겉모습 지름길", () => {
  /** 화면에 보이는 차례의 문제. 보기 자리는 단원 글이 정했다(`FRIEND_SLOTS`) */
  function screenProblems(slots = FRIEND_SLOTS): FriendShortcutProblem[] {
    return FRIEND_QUIZ_PICKS.map((p, i) => {
      const choices = friendQuizChoices(p, i, slots[i]);
      return {
        choices,
        answer: choices.indexOf(bookFriend(RULES, friendScene(p)) as Card),
        kiruda: p.kiruda,
        hand: p.hand,
      };
    });
  }
  const strongest = (problems: readonly FriendShortcutProblem[]) =>
    Math.max(
      ...optionShortcutHits(
        problems.map((p) => ({
          options: p.choices.map(answerLabel),
          answer: p.answer,
        })),
      ).values(),
    );

  it("화면은 정해 둔 자리 그대로 보이고, 가능한 자리 가운데 글 보기 지름길이 가장 덜 맞히는 자리다", () => {
    const orders = lessonQuizOrders(LESSONS).get("friend") ?? [];
    const steps = LESSONS.find((l) => l.id === "friend")?.steps ?? [];
    const problems = screenProblems();
    FRIEND_QUIZZES.forEach((q, i) => {
      if (q.kind !== "quiz") throw new Error("퀴즈가 아니다");
      // 화면에서 다시 섞지 않는다
      expect(orders[steps.indexOf(q)]).toBeNull();
      expect(q.answer).toBe(FRIEND_SLOTS[i]);
      expect(q.options).toEqual(problems[i]?.choices.map(answerLabel));
    });
    const four = [0, 1, 2, 3];
    const all = four.flatMap((a) =>
      four.flatMap((b) =>
        four.map((c) => strongest(screenProblems([a, b, c]))),
      ),
    );
    expect(strongest(problems)).toBe(Math.min(...all));
  });

  /**
   * 이름 붙은 예외: 퀴즈가 ③ 칸 셋뿐이라 답이 늘 기루다 A다. 그래서 「기루다 무늬 카드」·「둘째로 센 보기」(내 손의 마이티
   * 다음으로 센 보기)가 셋을 모두 맞히고, 공용 글 보기 표도 기루다가 ◆인 둘을 「◆A」 고르기로 맞힌다. 장면을 바꿔도 ③ 칸의
   * 답은 기루다 A라 없어지지 않는다. 기준을 지키게 되면 이 시험이 실패한다(docs/60-curriculum-mighty.md 초급 3, map.json 할 일)
   */
  const COMMON_EXCEPTION = 2;
  const NARROW_EXCEPTION = ["기루다 무늬 카드", "둘째로 센 보기"];

  it("이름 붙은 예외: 퀴즈 셋에서 공용 글 보기 표는 2/3, 좁은 묶음의 「기루다 무늬 카드」·「둘째로 센 보기」는 3/3을 맞힌다", () => {
    const problems = screenProblems();
    expect(problems).toHaveLength(3);
    const common = optionShortcutHits(
      problems.map((p) => ({
        options: p.choices.map(answerLabel),
        answer: p.answer,
      })),
    );
    expect(Math.max(...common.values())).toBe(COMMON_EXCEPTION);
    expect(common.get("「◆A」 고르기")).toBe(COMMON_EXCEPTION);
    const narrow = friendShortcutHits(problems);
    const over = [...narrow]
      .filter(([, h]) => !guessMissesEnough(h, problems.length))
      .map(([name]) => name);
    for (const name of NARROW_EXCEPTION)
      expect([name, narrow.get(name)]).toEqual([name, 3]);
    // 넘치는 것은 예외 둘(한 번 빼기를 붙인 것 포함)과, 같은 「둘째로 센 보기」를 다르게 부르는 둘뿐이다
    expect(
      over.filter((name) => !NARROW_EXCEPTION.some((e) => name.endsWith(e))),
    ).toEqual([
      "♠ 카드 빼기 → 가장 센 보기",
      "가장 센 보기 빼기 → 가장 센 보기",
    ]);
    // 「가장 센 보기」는 내 손의 마이티라 늘 틀린다
    expect(narrow.get("가장 센 보기")).toBe(0);
  });

  it("지름길 셈은 늘 같은 자리에 정답을 둔 묶음을 잡는다", () => {
    const problems = screenProblems().map((p) => ({
      ...p,
      choices: [
        p.choices[p.answer] as FriendAnswer,
        ...p.choices.filter((_, i) => i !== p.answer),
      ],
      answer: 0,
    }));
    expect(friendShortcutHits(problems).get("화면 첫 보기")).toBe(3);
  });
});
