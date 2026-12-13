// 고스톱 「흔들기·폭탄 할까」 단원의 「폭탄 뒤 더미만 뒤집을까」 문제(go-lessons.ts)의 기록·정답·장면·지름길을 확인한다.
// 정답은 컴퓨터 비교(bench 기록 flip-bench.json)로 정했다. 무거운 고르기는 bench(flip.strength.ts)가 다시 하고, 여기서는 기록이
// 지금 소스로 만든 것인지(지문), 장면이 둬 본 판 그대로이고 엔진 상태와 맞는지, 굴려 보기 결과가 기준을 넘는지, 고수 컴퓨터도
// 같은 수를 고르는지, 문제는 개념 하나로만 갈리는지(고정 규칙 1절), 오답은 이름 붙은 틀린 생각에서만 나오는지, 지름길이 묶음의
// 3분의 1 넘게 틀리는지 본다.

import { createRng } from "@game/core/rng";
import { viewOf } from "@game/gostop-engine";
import { describe, expect, it } from "vitest";
import { shortcutHits as sharedShortcutHits } from "@/hwatu/learn/strategy-pick";
import {
  groupFaults,
  lessonSlots,
  passesWith,
} from "@/hwatu/learn/strategy-select-suite";
import { optionShortcutHits } from "@/tutorial/option-shortcuts";
import { flipSourceCount, flipSourceHash } from "./flip-hash-suite";
import {
  deckOf,
  FLIP,
  FLIP_LABEL,
  type FlipMove,
  FULL,
  flipMovesOf,
  flipSplitting,
  flipWith,
  isFlip,
  knowingWithout,
  ME,
  moveLabel,
  NONE,
  OPP,
  sameFlipMove,
  unseenOf,
  WRONG_IDEAS,
  wrongIdeaOf,
} from "./flip-quiz";
import {
  broughtCards,
  compareFlip,
  EXPERT_SEEDS,
  expertFlip,
  FLIP_DEFINITION_SHORTCUTS,
  FLIP_KIND_CUES,
  FLIP_LESSON,
  FLIP_SELECT,
  flipCardShortcuts,
  flipGroupRules,
  flipSceneProblems,
  flipShortcutHits,
  flipWorld,
  playedFlipScenes,
} from "./flip-select-suite";
import { FLIP_RECORD, FLIP_STEP_QUIZ, goLessons } from "./go-lessons";
import { clearGap, MIN_GAP } from "./strategy-quiz";

const PROBLEMS = FLIP_RECORD.problems;
const CASES = PROBLEMS.map(
  (p, i) =>
    [
      `${i}번 판 ${p.game} ${isFlip(p.options[0] as FlipMove) ? "뒤집기" : "카드"}`,
      p,
    ] as const,
);
const LESSON = goLessons().find((l) => l.id === FLIP_LESSON);
if (!LESSON) throw new Error("흔들기·폭탄 할까 단원이 없다");
const QUIZZES = LESSON.steps.flatMap((s) => {
  if (s.kind !== "quiz") return [];
  const data = FLIP_STEP_QUIZ.get(s);
  return data ? [{ step: s, data }] : [];
});
const RULES = flipGroupRules(PROBLEMS.length);
const answerOf = (p: (typeof PROBLEMS)[number]) => p.options[0] as FlipMove;

describe("bench 기록", () => {
  it("기록은 지금 소스로 만든 것이다(다르면 flip.strength.ts를 UPDATE=1로 다시 돌려 기록을 바꾼다)", () => {
    expect(flipSourceCount()).toBe(28);
    expect(FLIP_RECORD.source).toBe(flipSourceHash());
  });

  it("고르려던 수만큼 골랐고, 기록의 문제는 모두 단원에 기록 차례대로 쓰인다", () => {
    expect(FLIP_RECORD.target).toBe(FLIP_SELECT.target);
    expect(PROBLEMS).toHaveLength(FLIP_SELECT.target);
    expect(QUIZZES.map((q) => q.data.problem)).toEqual(PROBLEMS);
  });
});

describe("장면", () => {
  it.each(CASES)(
    "%s: 고정 씨앗으로 둬 본 판의 그 차례 장면 그대로다",
    (_n, p) => {
      const played = [...playedFlipScenes(1, p.game)].find(
        (x) => x.turn === p.turn,
      );
      expect(played?.scene).toEqual(p.scene);
    },
  );

  it.each(CASES)(
    "%s: 실제 판에서 나올 수 있는 장면이다(화투 공용 판정과 폭탄 뒤 흐름)",
    (_n, p) => {
      expect(flipSceneProblems(p.scene)).toEqual([]);
    },
  );

  it("판정 확인: 뒤집기 차례 수·상대 손패·폭탄 달을 바꾸면 잡는다", () => {
    const p = PROBLEMS[0];
    if (!p) throw new Error("문제가 없다");
    expect(flipSceneProblems({ ...p.scene, flips: 3 })).not.toEqual([]);
    expect(
      flipSceneProblems({ ...p.scene, oppHand: p.scene.oppHand + 2 }),
    ).not.toEqual([]);
    const other = ((p.scene.bombMonth % 12) + 1) as typeof p.scene.bombMonth;
    expect(flipSceneProblems({ ...p.scene, bombMonth: other })).not.toEqual([]);
  });

  it.each(CASES)(
    "%s: 장면을 엔진 상태로 옮기면 내 자리 화면이 장면과 같다(손패·바닥·먹은 패·장수·남은 뒤집기 차례·폭탄 기록)",
    (_n, p) => {
      const world = flipWorld(p.scene, createRng(4));
      const view = viewOf(world, ME);
      expect(view.hand).toEqual(p.scene.hand);
      expect(view.floor).toEqual(p.scene.floor);
      expect(view.captured).toEqual(p.scene.captured);
      expect(view.handCounts[OPP]).toBe(p.scene.oppHand);
      expect(view.deckCount).toBe(deckOf(p.scene));
      expect(view.flipOwed[ME]).toBe(p.scene.flips);
      expect(view.shakes).toEqual([1, 0]);
      expect(view.decision).toMatchObject({ kind: "play", flip: true });
      expect([...(world.hands[OPP] ?? []), ...world.deck].sort()).toEqual(
        unseenOf(p.scene).sort(),
      );
    },
  );
});

describe("정답은 컴퓨터 비교와 고수 컴퓨터가 함께 가리킨다", () => {
  it.each(CASES)(
    "%s: 기록의 굴려 보기에서 정답이 1등이고 다른 두 보기보다 기준(0.5점 넘게, 표준오차 세 배 넘게) 넘게 낫다",
    (_n, p) => {
      expect(passesWith(p.comparison, p.options, sameFlipMove, clearGap)).toBe(
        true,
      );
    },
  );

  it("판정 확인: 정답과 둘째 보기를 바꾸면 기준을 넘지 못한다", () => {
    const p = PROBLEMS[0];
    if (!p) throw new Error("문제가 없다");
    const [a, b, c] = p.options as [FlipMove, FlipMove, FlipMove];
    expect(passesWith(p.comparison, [b, a, c], sameFlipMove, clearGap)).toBe(
      false,
    );
  });

  it("굴려 보기는 다시 해도 같은 값이다(적은 세계로 기록 첫 문제)", () => {
    const p = PROBLEMS[0];
    if (!p) throw new Error("문제가 없다");
    const moves = flipMovesOf(p.scene);
    const a = compareFlip(p.scene, moves, 8, p.comparison.seed);
    const b = compareFlip(p.scene, moves, 8, p.comparison.seed);
    expect(a.stats.map((s) => s.mean)).toEqual(b.stats.map((s) => s.mean));
  });

  it.each(CASES)(
    "%s: 고수 컴퓨터가 씨앗 1~21 모두에서 정답과 같은 수를 고른다",
    (_n, p) => {
      for (const seed of EXPERT_SEEDS)
        expect(expertFlip(p.scene, seed), `씨앗 ${seed}`).toEqual(answerOf(p));
    },
  );
});

describe("문제는 개념 하나로 풀리고, 오답은 이름 붙은 틀린 생각에서만 나온다", () => {
  it.each(CASES)(
    "%s: 개념을 아는 판정은 정답을, 개념을 모르는 판정은 다른 보기를 고른다",
    (_n, p) => {
      expect(flipWith(p.scene, FULL)).toEqual(answerOf(p));
      expect(flipWith(p.scene, knowingWithout("match"))).not.toEqual(
        answerOf(p),
      );
      expect(flipSplitting(p.scene)).toEqual(["match"]);
    },
  );

  it.each(CASES)("%s: 보기는 그 차례에 할 수 있는 모든 수다", (_n, p) => {
    const key = (ms: readonly FlipMove[]) => ms.map((m) => m.card).sort();
    expect(key(p.options)).toEqual(key(flipMovesOf(p.scene)));
  });

  it.each(CASES)(
    "%s: 오답마다 그 수를 고르게 하는 틀린 생각이 있고, 정답이 카드면 어느 틀린 생각도 그 카드를 고르지 않는다",
    (_n, p) => {
      for (const m of p.options.slice(1))
        expect(wrongIdeaOf(p.scene, m), m.card).not.toBeNull();
      const answer = answerOf(p);
      if (!isFlip(answer)) expect(wrongIdeaOf(p.scene, answer)).toBeNull();
    },
  );

  it("틀린 생각은 정답과 상관없이 수의 겉모습으로 정한다: 뒤집기는 「먼저 쓴다」, 짝 없는 카드는 「짝 없는 카드부터」", () => {
    const p = PROBLEMS.find((x) => !isFlip(answerOf(x)));
    if (!p) throw new Error("카드가 정답인 문제가 없다");
    expect(wrongIdeaOf(p.scene, FLIP)).toBe("flipFirst");
    const junk = p.options.find((m) => !isFlip(m) && m !== answerOf(p));
    expect(junk && wrongIdeaOf(p.scene, junk)).toBe("dumpJunk");
    expect(Object.keys(WRONG_IDEAS).sort()).toEqual(["dumpJunk", "flipFirst"]);
  });

  it("정답은 두 쪽이 섞인다(카드도 뒤집기도 있다)", () => {
    const flips = PROBLEMS.filter((p) => isFlip(answerOf(p))).length;
    expect(flips).toBeGreaterThan(0);
    expect(flips).toBeLessThan(PROBLEMS.length);
  });

  it("개념을 모르는 판정은 모든 문제를 틀린다", () => {
    for (const p of PROBLEMS)
      expect(sameFlipMove(flipWith(p.scene, NONE), answerOf(p))).toBe(false);
  });
});

describe("지름길(카드 겉모습·보기 글)은 묶음 문제의 3분의 1 넘게 틀린다", () => {
  it("단원 묶음(개념이 하나라 개념 묶음과 같다)에 걸리는 곳이 없고, 기록의 정답 화면 자리는 공용 셈이 다시 정한 자리와 같다", () => {
    expect(groupFaults(PROBLEMS, RULES)).toEqual([]);
    expect(lessonSlots(FLIP_LESSON, PROBLEMS, RULES)).toEqual(
      PROBLEMS.map((p) => p.at),
    );
  });

  it("개념의 정의와 같은 단서 말고는 가장 센 지름길도 문제 수의 3분의 2보다 적게 맞힌다", () => {
    const hits = [...(RULES.shortcutHits(PROBLEMS) as Map<string, number>)];
    expect(hits.map(([name]) => name)).not.toContain(
      FLIP_DEFINITION_SHORTCUTS[0],
    );
    const [name, top] = hits.reduce((a, b) => (b[1] > a[1] ? b : a));
    expect(top, name).toBeLessThan((PROBLEMS.length * 2) / 3);
    expect(top).toBe(5);
  });

  it("개념의 정의와 같은 단서 「바닥에 놓이는 카드를 피한다」는 이름 붙은 예외이고 값은 6.5/8이다(뒤집기 정답 5 + 카드 정답 3 × 1/2, 나아지면 예외를 거둔다)", () => {
    expect(FLIP_DEFINITION_SHORTCUTS).toEqual(["바닥에 놓이는 카드를 피한다"]);
    const hits = flipShortcutHits(PROBLEMS);
    expect(hits.get("바닥에 놓이는 카드를 피한다")).toBe(6.5);
    expect(PROBLEMS).toHaveLength(8);
  });

  it("뒤집기 보기가 섞이면 갈리는 수 갈래(뒤집기·먹는 카드·바닥에 놓이는 카드)의 모든 묶음을 고르는 단서가 지름길 목록에 있다", () => {
    const p = PROBLEMS.find((x) => !isFlip(answerOf(x)));
    if (!p) throw new Error("카드가 정답인 문제가 없다");
    const shown = p.options;
    const kindOf = (m: FlipMove) =>
      FLIP_KIND_CUES.findIndex((c) => c.has(m, p.scene));
    // 이 문제의 세 보기는 세 갈래가 하나씩이다
    expect(shown.map(kindOf).sort()).toEqual([0, 1, 2]);
    const picked = new Set(
      flipCardShortcuts([{ options: shown, scene: p.scene }]).map((s) =>
        s
          .pick(shown, p.scene)
          .map((i) => kindOf(shown[i] as FlipMove))
          .sort()
          .join(","),
      ),
    );
    for (const want of ["0", "1", "2", "0,1", "0,2", "1,2"])
      expect(picked, `갈래 ${want}`).toContain(want);
    for (const cue of FLIP_KIND_CUES)
      for (const verb of ["고른다", "피한다"])
        expect(
          flipCardShortcuts([{ options: shown, scene: p.scene }]).map(
            (s) => s.name,
          ),
        ).toContain(`${cue.name}를 ${verb}`);
  });

  it("보기 글 지름길을 실제 화면 차례로 세어도(화면 자리와 빼기를 섞은 것까지) 3분의 1 넘게 틀린다", () => {
    const asked = QUIZZES.map(({ step }) => ({
      options: step.options,
      answer: step.answer,
    }));
    const hits = [...optionShortcutHits(asked)];
    const [name, top] = hits.reduce((a, b) => (b[1] > a[1] ? b : a));
    expect(top, name).toBeLessThan((PROBLEMS.length * 2) / 3);
    expect(top).toBe(5);
    expect(
      hits.find(([n]) => n === "「나 카드 내기」 빼기 → 화면 첫 보기")?.[1],
    ).toBe(5);
  });

  it("묶음 검사 확인: 정답이 뒤집기인 문제만 모으면 「더미만 뒤집기」 고르기에 걸린다", () => {
    const flips = PROBLEMS.filter((p) => isFlip(answerOf(p)));
    const faults = groupFaults(flips, flipGroupRules(flips.length), false);
    expect(faults.some((f) => f.includes(`「${FLIP_LABEL}」 고르기`))).toBe(
      true,
    );
  });

  it("카드 겉모습 지름길은 뒤집기 보기가 없으면 화투 공용 지름길과 이름·값이 같다", () => {
    const cardsOnly = PROBLEMS.map((p) => ({
      options: p.options.filter((m) => !isFlip(m)),
      at: 0,
      scene: p.scene,
    }));
    const mine = new Map(
      flipCardShortcuts(cardsOnly).map((s) => {
        let n = 0;
        for (const p of cardsOnly) {
          const picks = s.pick(p.options, p.scene);
          if (picks.includes(0)) n += 1 / picks.length;
        }
        return [s.name, n] as const;
      }),
    );
    const shared = sharedShortcutHits(cardsOnly, () => [], broughtCards);
    // 뒤집기 보기가 들 때만 갈리는 갈래 단서(`FLIP_KIND_CUES`)는 이 단원이 더한 것이라 뺀다
    const added = new Set(
      FLIP_KIND_CUES.flatMap((c) => [
        `${c.name}를 고른다`,
        `${c.name}를 피한다`,
      ]),
    );
    expect([...mine.keys()].filter((n) => !added.has(n)).sort()).toEqual(
      [...shared.keys()].sort(),
    );
    for (const [name, n] of shared) expect(mine.get(name), name).toBeCloseTo(n);
  });

  it("뒤집기는 카드 겉모습을 「지닌」 보기를 고르는 단서에 들지 않고, 「지니지 않은」 보기를 고르는 단서에는 든다", () => {
    const p = PROBLEMS[0];
    if (!p) throw new Error("문제가 없다");
    const shown: FlipMove[] = [FLIP, ...p.scene.hand.map((card) => ({ card }))];
    const byName = new Map(
      flipCardShortcuts([{ options: shown, scene: p.scene }]).map((s) => [
        s.name,
        s,
      ]),
    );
    const card = p.scene.hand[0] as string;
    expect(byName.get(`피한다 ${card}`)?.pick(shown, p.scene)).toContain(0);
    const month = Number(card.slice(0, 2));
    expect(
      byName.get(`낼 카드 달 고른다 ${month}`)?.pick(shown, p.scene),
    ).not.toContain(0);
  });
});

describe("화면", () => {
  it("물음은 판 흐름(폭탄을 한 달, 남은 뒤집기 차례, 상대 손패)을 밝히고, 판단거리(짝·먹기)를 먼저 말하지 않는다", () => {
    for (const { step, data } of QUIZZES) {
      expect(step.question).toContain(`**${data.problem.scene.bombMonth}월**`);
      expect(step.question).toContain(
        `더미만 뒤집는 차례가 **${data.problem.scene.flips}번** 남았어요`,
      );
      expect(step.question).toContain(`**${data.problem.scene.oppHand}장**`);
      // 「먹은 패」(줄 이름)는 판단거리가 아니다
      expect(step.question).not.toMatch(/짝|먹(?!은 패)/);
    }
  });

  it("보기는 화면 차례의 보기 글이고, 정답 자리의 글은 기록의 정답이다. 손패에 가·나가 붙는다", () => {
    for (const { step, data } of QUIZZES) {
      const { problem: p, order } = data;
      expect(step.options).toEqual(
        order.map((i) => moveLabel(p.scene, p.options[i] as FlipMove)),
      );
      expect(step.options[step.answer]).toBe(moveLabel(p.scene, answerOf(p)));
      expect(step.answer).toBe(p.at);
      expect(step.placed).toBe("문제");
      expect(step.scene?.rows[0]?.cards).toEqual([
        { id: p.scene.hand[0], tag: "가" },
        { id: p.scene.hand[1], tag: "나" },
      ]);
    }
  });

  it("풀이의 보인 차이는 기준(0.5점)을 넘는다", () => {
    for (const { step } of QUIZZES) {
      const gaps = [...step.explain.matchAll(/\*\*(\d+\.\d)점\*\*/g)].map((m) =>
        Number(m[1]),
      );
      expect(gaps).toHaveLength(2);
      for (const g of gaps) expect(g).toBeGreaterThan(MIN_GAP);
    }
  });

  it("단원 설명 쪽이 문제의 개념(짝이 맞는 카드가 있으면 카드, 없으면 뒤집기)과 정답을 정한 방법을 알린다", () => {
    const text = LESSON.steps
      .flatMap((s) => (s.kind === "explain" ? s.body : []))
      .join("\n");
    expect(text).toContain(
      "짝이 맞는 카드가 있으면 카드를 내는 쪽이, 없으면 더미만 뒤집는 쪽이 나은 때가 많았어요",
    );
    expect(text).toMatch(/컴퓨터 「고수」도 같은 것을 고르는 장면만/);
    expect(text).toMatch(/상대가 더 잘 치면 답이 달라질 수 있어요/);
  });
});
