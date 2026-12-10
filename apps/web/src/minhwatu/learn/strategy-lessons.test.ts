// 민화투 기본 전략 「무엇을 먹을까」 단원(strategy-lessons.ts)의 기록·정답·숫자·장면을 확인한다.
// 문제 정답은 컴퓨터 비교(bench 기록 strategy-bench.json)로 정했다. 무거운 굴려 보기와 고수 컴퓨터는 bench(strategy.strength.ts)가
// 다시 돌리고, 여기서는 기록이 지금 소스로 만든 것인지(지문), 기록의 굴려 보기 결과가 기준을 넘는지, 문제마다 가르치는 개념
// 하나만 모르는 판정은 다른 보기를 고르는지(고정 규칙 1절) 본다.

import { createRng } from "@game/core/rng";
import { cardOf, HWATU_DECK, monthOf } from "@game/hwatu";
import { unseenCards } from "@game/minhwatu-ai";
import {
  cardPoints,
  matchOnFloor,
  STANDARD_RULES,
  scoreRound,
  viewOf,
  YAK_CARDS,
  YAK_NAMES,
  type YakId,
  yakList,
  yaksOf,
} from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import { TAGS } from "@/hwatu/learn/card-quiz";
import { SE_TIMES } from "@/hwatu/learn/strategy-pick";
import { groupFaults, lessonSlots } from "@/hwatu/learn/strategy-select-suite";
import { toneProblems } from "@/study/tone";

import { minhwatuLessons } from "../tutorial";
import RECORD from "./strategy-bench.json";
import { type StrategyFact, toldStrategy } from "./strategy-facts";
import { strategySourceCount, strategySourceHash } from "./strategy-hash-suite";
import {
  addOf,
  eatLessonOnce,
  ownYakOf,
  STRATEGY_RECORD,
  STRATEGY_STEP_FACTS,
  STRATEGY_STEP_PROBLEM,
} from "./strategy-lessons";
import {
  EAT_LESSON_ID,
  FULL,
  knowingWithout,
  lessonOf,
  moreShortcuts,
  naiveAllRight,
  PICK_MARGIN,
  pickMargin,
  pickWith,
  STRATEGY_CONCEPTS,
  shortcutHits,
  slotSeed,
  splittingConcepts,
  TAUGHT_CONCEPTS,
  type TaughtConcept,
} from "./strategy-quiz";
import { MIN_OPTIONS, OPTION_COUNT, optionsOk } from "./strategy-select-suite";
import { CAPTION, pileLabel, ROW_NAMES } from "./yak-lessons";
import {
  capturesOf,
  ME,
  MIN_GAP,
  type Move,
  movesOf,
  problemKey,
  sameMove,
  screenOrder,
  shortcutOk,
} from "./yak-quiz";
import { unseenIds, worldOf } from "./yak-rollout-suite";
import { sceneProblems } from "./yak-select-suite";

const LESSON = minhwatuLessons().find((l) => l.id === EAT_LESSON_ID);
if (!LESSON) throw new Error("무엇을 먹을까 단원이 없다");
const STEPS = eatLessonOnce().steps;
type Step = (typeof STEPS)[number];
type QuizStep = Extract<Step, { kind: "quiz" }>;

const PROBLEMS = STRATEGY_RECORD.problems;
const PROBLEM_STEPS = STEPS.flatMap((s) => {
  if (s.kind !== "quiz") return [];
  const data = STRATEGY_STEP_PROBLEM.get(s);
  return data ? [{ step: s, data }] : [];
});
const CASES = PROBLEMS.map((p, i) => [`${i}번 ${p.concept}`, p] as const);
const stepOf = (p: (typeof PROBLEMS)[number]): QuizStep => {
  const q = PROBLEM_STEPS.find((x) => x.data.problem === p);
  if (!q) throw new Error("단원에 없는 문제");
  return q.step;
};

describe("bench 기록", () => {
  it("기록은 지금 소스로 만든 것이다(다르면 strategy.strength.ts를 UPDATE=1로 다시 돌려 기록을 바꾼다)", () => {
    // 엔진 6 + 화투 3 + 컴퓨터 판단 1 + 난수 1 + 공용 판정·화투 공용 전략 셈 둘 3 + 정답 자리·지름길 공용 셈 2
    // + 약 막기 판정·굴려 보기·고르기 3 + 이 단원 판정·고르기 2 + 후보 모음 고르기 1(경로를 잘못 적거나 파일이 늘면 바뀐다)
    expect(strategySourceCount()).toBe(22);
    expect(RECORD.source).toBe(strategySourceHash());
  });

  it("기록의 문제는 모두 단원에 쓰인다: 약 끝내기 다섯, 약 채우기 다섯", () => {
    expect(PROBLEM_STEPS.map((q) => q.data.index)).toEqual(
      PROBLEMS.map((_, i) => i),
    );
    expect(
      TAUGHT_CONCEPTS.map(
        (c) => PROBLEMS.filter((p) => p.concept === c).length,
      ),
    ).toEqual([5, 5]);
  });

  it("단원 차례: 설명(카드 점수와 약) → 설명(무엇을 먹을까) → 문제 열, 단원은 「약 막기와 죽은 약」 바로 앞", () => {
    const kinds = (LESSON?.steps ?? []).map((s) =>
      s.kind === "explain" ? s.title : s.kind,
    );
    expect(kinds).toEqual([
      "카드 점수와 약",
      "무엇을 먹을까",
      ...Array(10).fill("quiz"),
    ]);
    const ids = minhwatuLessons().map((l) => l.id);
    expect(ids.indexOf(EAT_LESSON_ID) + 1).toBe(ids.indexOf("block"));
  });
});

describe("장면 고르기 기준", () => {
  it.each(CASES)(
    "%s: 장면은 화투 공용 판정과 판 흐름(장수·먹은 달 수·바닥 넉 장 없음)을 지난다",
    (_n, p) => {
      expect(sceneProblems(p.scene)).toEqual([]);
    },
  );

  it.each(CASES)(
    "%s: 굴린 수는 그 장면의 모든 수이고, 정답은 그 가운데 평균 1등이며 다른 보기보다 평균이 기준 넘게 높다",
    (_n, p) => {
      expect(p.comparison.stats.map((s) => s.move)).toEqual(
        JSON.parse(JSON.stringify(movesOf(p.scene))),
      );
      expect(p.comparison.worlds).toBe(RECORD.worlds);
      expect(p.comparison.seed).toBe(RECORD.seedStart + p.game);
      expect(p.comparison.stats[p.comparison.best]?.move).toEqual(p.options[0]);
      expect(p.options.length).toBeGreaterThanOrEqual(MIN_OPTIONS);
      expect(p.options.length).toBeLessThanOrEqual(OPTION_COUNT);
      for (const o of p.options.slice(1)) {
        const i = p.comparison.stats.findIndex((s) => sameMove(s.move, o));
        const g = p.comparison.gaps[i];
        expect(g?.diff).toBeGreaterThan(MIN_GAP);
        expect(g?.diff).toBeGreaterThan(SE_TIMES * (g?.se ?? Infinity));
      }
    },
  );

  it.each(CASES)(
    "%s: 보기는 모두 바닥 카드를 먹고(엔진 바닥 맞추기로 따로 봄), 먹을 바닥 카드를 고르는 보기가 없다",
    (_n, p) => {
      expect(optionsOk(p.scene, p.options)).toBe(true);
      for (const o of p.options) {
        expect(o.target).toBeUndefined();
        const r = matchOnFloor(p.scene.floor, o.card);
        expect(r.ok && r.took.length >= 2).toBe(true);
      }
    },
  );

  it("한 판에서 문제 하나만 쓴다", () => {
    expect(new Set(PROBLEMS.map((p) => p.game)).size).toBe(PROBLEMS.length);
  });

  it("굴려 보기의 채움은 보이는 정보만 쓴다: 못 본 카드는 컴퓨터의 못 본 카드 셈과 같고, 채운 판에서 내 자리 화면은 장면과 같다", () => {
    for (const p of PROBLEMS) {
      const view = viewOf(worldOf(p.scene, createRng(7)), ME);
      expect(new Set(unseenIds(p.scene))).toEqual(new Set(unseenCards(view)));
      expect(view.hand).toEqual(p.scene.hand);
      expect(view.floor).toEqual(p.scene.floor);
      expect(view.captured).toEqual(p.scene.captured);
    }
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(CASES)(
    "%s: 모든 개념을 아는 판정은 정답을, 그 개념만 모르는 판정은 다른 보기를 고르고, 두 판정 모두 가름 폭이 넉넉하다",
    (_n, p) => {
      const moves = movesOf(p.scene);
      expect(pickWith(p.scene, p.options, FULL)).toBe(0);
      expect(pickMargin(p.scene, moves, FULL)).toBeGreaterThanOrEqual(
        PICK_MARGIN,
      );
      const naive = knowingWithout(p.concept);
      expect(pickWith(p.scene, p.options, naive)).toBe(1);
      expect(pickMargin(p.scene, moves, naive)).toBeGreaterThanOrEqual(
        PICK_MARGIN,
      );
    },
  );

  it.each(CASES)(
    "%s: 문제는 이름 붙인 개념 하나로만 갈린다(같은 단원 다른 개념, 앞 단원 막기·죽은 약, 바닥에 둘 때 두 개념만 모르는 판정은 정답을 고른다)",
    (_n, p) => {
      expect(splittingConcepts(p.scene, p.options)).toEqual([p.concept]);
      for (const c of STRATEGY_CONCEPTS.filter((x) => x !== p.concept))
        expect(pickWith(p.scene, p.options, knowingWithout(c)), c).toBe(0);
    },
  );

  /** 풀이가 개념을 짚는 문장의 표시 낱말(개념마다 그 개념 풀이에만 나온다) */
  const REASON: Record<TaughtConcept, string> = {
    finish: "약을 이루는 쪽이 나아요",
    progress: "약을 채우는 쪽이 나아요",
  };
  it.each(CASES)("%s: 풀이는 그 문제를 가르는 개념만 짚는다", (_n, p) => {
    for (const c of TAUGHT_CONCEPTS)
      expect(stepOf(p).explain.includes(REASON[c]), c).toBe(c === p.concept);
  });

  const groupRules = {
    lessonOf,
    lessonTarget: () => PROBLEMS.length,
    perConcept: (c: TaughtConcept) =>
      PROBLEMS.filter((p) => p.concept === c).length,
    shortcutHits,
    naiveAllRight,
    conceptGroups: true,
    slotSeed,
  };
  const problemOf = (q: (typeof PROBLEM_STEPS)[number]) => ({
    options: q.data.problem.options,
    at: q.step.answer,
    scene: q.data.problem.scene,
    concept: q.data.problem.concept,
  });

  it("묶음 검사(화투 공용 groupFaults)는 단원과 개념마다의 묶음에서 걸리는 곳이 없다(지름길, 단원 개념을 모두 모르는 판정, 정답 화면 자리와 차례 지름길)", () => {
    expect(groupFaults(PROBLEM_STEPS.map(problemOf), groupRules)).toEqual([]);
  });

  it("문제의 정답 화면 자리는 기록에 남긴 자리이고, 장면 고르기와 같은 공용 셈(lessonSlots)으로 다시 정해도 같다", () => {
    expect(PROBLEM_STEPS.map((q) => q.step.answer)).toEqual(
      PROBLEMS.map((p) => p.at),
    );
    expect(lessonSlots(EAT_LESSON_ID, PROBLEMS, groupRules)).toEqual(
      PROBLEMS.map((p) => p.at),
    );
  });

  it.each([
    ["단원 전체", PROBLEM_STEPS] as const,
    ...TAUGHT_CONCEPTS.map(
      (c) =>
        [
          `${c} 묶음`,
          PROBLEM_STEPS.filter((q) => q.data.problem.concept === c),
        ] as const,
    ),
  ])(
    "%s: 어느 지름길 풀이도 문제의 3분의 1 넘게 틀리고(낼·먹는 카드 종류, 카드, 점수 순위, 약 카드를 먹는지, 화면 보기 차례), 두 개념을 모두 모르는 판정은 반 넘게 틀린다",
    (_n, group) => {
      for (const q of group)
        expect(q.data.order).toEqual(
          screenOrder(
            q.data.problem.options.length,
            q.step.answer,
            problemKey(q.data.problem),
          ),
        );
      const hits = shortcutHits(group.map(problemOf));
      for (const name of [
        "고른다 ribbon",
        "먹는 카드 고른다 ribbon",
        "먹는 카드 점수가 가장 큰 보기",
        "낼 카드 점수가 가장 작은 보기",
        "낼 카드 점수가 가장 큰 보기",
        "약 카드를 먹는 보기",
      ])
        expect(hits.get(name), name).toBeDefined();
      const tooEasy = [...hits].filter(([, h]) => !shortcutOk(h, group.length));
      expect(tooEasy).toEqual([]);
      const naiveRight = group.filter((q) =>
        naiveAllRight(
          q.data.problem.scene,
          q.data.problem.options,
          q.data.problem.concept,
        ),
      ).length;
      expect(naiveRight).toBeLessThan(group.length / 2);
    },
  );

  it("지름길 「낼 카드 점수가 가장 작은·큰 보기」는 그 점수의 보기 모두를 고른다", () => {
    const scene = { hand: [], floor: [], captured: [[], [], []] };
    const pick = (name: string, shown: Move[]) =>
      moreShortcuts()
        .find((s) => s.name === name)
        ?.pick(shown, scene);
    // 화면 [8월 광(20), 3월 띠(5), 4월 띠(5)]: 가장 작은 것은 화면 1·2번, 가장 큰 것은 0번
    const shown = [{ card: "08g" }, { card: "03r" }, { card: "04r" }];
    expect(pick("낼 카드 점수가 가장 작은 보기", shown)).toEqual([1, 2]);
    expect(pick("낼 카드 점수가 가장 큰 보기", shown)).toEqual([0]);
  });

  it("정답 자리가 한쪽으로 몰리지 않는다(어느 자리도 반을 넘지 않는다)", () => {
    for (let i = 0; i < OPTION_COUNT; i++)
      expect(
        PROBLEM_STEPS.filter((q) => q.step.answer === i).length,
        `${i}번 자리`,
      ).toBeLessThanOrEqual(PROBLEM_STEPS.length / 2);
  });
});

describe("풀이가 짚는 사실은 장면과 맞는다", () => {
  /** 엔진 약 판정으로 따로 센다: 그 사람 먹은 패에 남이 먹지 않은 약 카드를 모두 더하면 엔진이 그 약을 낸다 */
  const canStillMake = (
    captured: readonly (readonly string[])[],
    seat: number,
    yak: YakId,
  ) => {
    const others = captured.flatMap((pile, s) => (s === seat ? [] : pile));
    const free = YAK_CARDS[yak].filter((id) => !others.includes(id));
    return yaksOf([...(captured[seat] ?? []), ...free], STANDARD_RULES).some(
      (y) => y.id === yak,
    );
  };

  it.each(CASES)("%s", (_n, p) => {
    const [answer, naive] = p.options as [Move, Move, ...Move[]];
    const mine = p.scene.captured[ME] ?? [];
    const explain = stepOf(p).explain;
    const yak = ownYakOf(p.scene, answer, p.concept === "finish");
    expect(canStillMake(p.scene.captured, ME, yak)).toBe(true);
    expect(addOf(p.scene, answer, yak)).toBeGreaterThan(0);
    // 먹은 뒤: 끝내는 수는 엔진 약 판정이 그 약을 내고, 채우는 수는 내지 않는다
    const after = [...mine, ...capturesOf(p.scene, answer)];
    expect(yaksOf(after, STANDARD_RULES).some((y) => y.id === yak)).toBe(
      p.concept === "finish",
    );
    expect(explain).toContain(`${YAK_NAMES[yak]} 카드`);
    // 「더 크지만」은 모르는 판정의 수가 먹는 카드 점수가 더 클 때만
    const pts = (m: Move) =>
      capturesOf(p.scene, m).reduce((n, id) => n + cardPoints(id), 0);
    expect(explain.includes("더 크지만")).toBe(pts(naive) > pts(answer));
  });
});

/* ---------- 글 속 숫자 ---------- */

const KIND_LABEL = {
  gwang: "광",
  animal: "열끗",
  ribbon: "띠",
  pi: "피",
} as const;

/** 근거 항목의 값을 엔진·카드 자료·기록으로 따로 센다 */
function computed(fact: StrategyFact): string {
  switch (fact.kind) {
    case "kindPoints": {
      const ids = HWATU_DECK.filter((c) => c.kind === fact.card).map(
        (c) => c.id,
      );
      const pts = new Set(ids.map(cardPoints));
      expect(pts.size).toBe(1);
      return `${[...pts][0]}점`;
    }
    case "yakValue":
      return `${yakList(STANDARD_RULES).find((y) => y.id === fact.yak)?.value}점`;
    case "yakSize":
      return `${YAK_CARDS[fact.yak].length}장`;
    case "yakMonth":
      return `${monthOf(YAK_CARDS[fact.yak][fact.index] as string)}월`;
    case "worlds":
      return `${RECORD.worlds}번`;
    case "minGap":
      return `${MIN_GAP}점`;
    case "seTimes":
      return `${SE_TIMES}배`;
    case "card":
      return `${monthOf(fact.id)}월 ${KIND_LABEL[cardOf(fact.id).kind]}`;
    case "have":
      return `${YAK_CARDS[fact.yak].filter((id) => fact.piles[fact.seat]?.includes(id)).length}장`;
    case "gap": {
      const p = (RECORD as unknown as typeof STRATEGY_RECORD).problems[
        fact.problem
      ];
      const o = p?.options[fact.option];
      const i =
        p?.comparison.stats.findIndex((s) => o && sameMove(s.move, o)) ?? -1;
      return `${(Math.round((p?.comparison.gaps[i]?.diff ?? Number.NaN) * 10) / 10).toFixed(1)}점`;
    }
    case "yakWorth": {
      // 그 약 카드만 먹은 사람이 셋이서 정산에서 약으로 받는 점수(엔진 scoreRound의 약 주고받기)
      const r = scoreRound([[...YAK_CARDS[fact.yak]], [], []], STANDARD_RULES);
      return `${r[0]?.yakNet}점`;
    }
    case "haveAfter":
      return `${YAK_CARDS[fact.yak].filter((id) => fact.pile.includes(id)).length + fact.add}장`;
    case "points":
      return `${fact.cards.reduce((n, id) => n + cardPoints(id), 0)}점`;
  }
}

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진·기록으로 다시 센다", () => {
  const facts = STEPS.flatMap((s) => STRATEGY_STEP_FACTS.get(s) ?? []);

  it.each(
    facts.map((f, i) => [`${i} ${f.kind} ${toldStrategy(f)}`, f] as const),
  )("%s", (_t, fact) => {
    expect(fact.shown).toBe(computed(fact));
  });

  it("근거 항목이 채운 자리를 지우면 숫자도 수 낱말도 남지 않는다", () => {
    expect(`${LESSON?.title} ${LESSON?.summary}`).not.toMatch(/\d/);
    for (const st of STEPS) {
      let rest =
        st.kind === "explain"
          ? [st.title, ...st.body].join("\n")
          : [st.question, ...st.options, st.explain].join("\n");
      for (const fact of STRATEGY_STEP_FACTS.get(st) ?? [])
        rest = rest.replace(toldStrategy(fact), "");
      expect(rest, rest).not.toMatch(/\d/);
      expect(rest, rest).not.toMatch(
        /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|배)(?![가-힣])/,
      );
    }
  });

  it("일부러 두 숫자를 맞바꾸면 다시 센 값과 어긋난다", () => {
    const [a, b] = facts.filter((f) => f.kind === "gap");
    if (!a || !b || a.shown === b.shown) throw new Error("맞바꿀 차이가 없다");
    expect({ ...a, shown: b.shown }.shown).not.toBe(computed(a));
  });

  it.each(PROBLEM_STEPS.map((q, i) => [`${i}번 문제`, q] as const))(
    "%s: 풀이에 보인 차이는 보기마다 하나씩, 모두 기준 점수 넘게",
    (_n, { step, data }) => {
      const gaps = (STRATEGY_STEP_FACTS.get(step) ?? []).filter(
        (f) => f.kind === "gap",
      );
      expect(gaps).toHaveLength(data.problem.options.length - 1);
      for (const g of gaps)
        expect(Number(g.shown.replace("점", ""))).toBeGreaterThan(MIN_GAP);
    },
  );
});

/* ---------- 그림과 물음 ---------- */

describe("질문이 말하는 장면은 그림과 맞는다", () => {
  it("문제 그림: 내 손패·바닥·자리마다 먹은 패 다섯 줄, 보기 카드에만 가·나·다, 그림 위에 「셋이서 · 기본 규칙」", () => {
    for (const { step, data } of PROBLEM_STEPS) {
      const { problem: p, order } = data;
      const rows = step.scene?.rows ?? [];
      expect(step.scene?.caption).toBe(CAPTION);
      expect(rows.map((r) => r.label)).toEqual([
        ROW_NAMES.hand,
        ROW_NAMES.floor,
        ...[0, 1, 2].map(pileLabel),
      ]);
      const view = viewOf(worldOf(p.scene, createRng(5)), ME);
      expect(rows[0]?.cards.map((c) => c.id)).toEqual(view.hand);
      expect(rows[1]?.cards.map((c) => c.id)).toEqual(view.floor);
      for (const seat of [0, 1, 2])
        expect(rows[2 + seat]?.cards.map((c) => c.id)).toEqual(
          view.captured[seat],
        );
      const tagged = (rows[0]?.cards ?? []).filter((c) => c.tag);
      expect(tagged).toHaveLength(order.length);
      expect(tagged.map((c) => [c.tag, c.id]).sort()).toEqual(
        order.map((i, k) => [TAGS[k], p.options[i]?.card]).sort(),
      );
      expect(step.options).toEqual(order.map((_, k) => TAGS[k]));
      expect(order[step.answer]).toBe(0);
    }
  });

  it("문제 물음은 판단거리(약·점수·먹기)를 먼저 말하지 않고, 인원·규칙·차례를 밝힌다", () => {
    for (const { step } of PROBLEM_STEPS) {
      expect(step.question).not.toMatch(/약|막|죽|점수|홍단|청단|초단|먹/);
      expect(step.question).toContain("셋이서 기본 규칙으로");
      expect(step.question).toContain("내 다음은 지우, 그다음은 하준 차례예요");
    }
  });

  it("그림 속 글(줄 이름·인원)에 숫자·정답 보기가 없다", () => {
    for (const { step } of PROBLEM_STEPS) {
      const text = [
        step.scene?.caption ?? "",
        ...(step.scene?.rows ?? []).map((r) => r.label ?? ""),
      ].join(" ");
      expect(text).not.toMatch(/\d/);
      expect(text).not.toContain(step.options[step.answer]);
    }
  });
});

/** 개념마다 그 개념을 가르치는 설명 글(단원은 아무 차례로 시작할 수 있으니 이 단원 설명 쪽에 있어야 한다) */
const TAUGHT_BY: Record<TaughtConcept, RegExp> = {
  finish:
    /\*\*약 끝내기\*\*: 내 약에 카드가 한 장만 남았을 때 그 카드를 먹으면 약을 이뤄요/,
  progress:
    /\*\*약 채우기\*\*: 아직 이룰 수 있는 내 약의 카드는 다 모으지 못하더라도 한 장씩 더 먹을 때마다 약에 가까워져요/,
};

describe("단원은 아무 차례로 시작할 수 있다", () => {
  const explainText = STEPS.flatMap((s) =>
    s.kind === "explain" ? s.body : [],
  ).join("\n");
  it.each(TAUGHT_CONCEPTS.map((c) => [c] as const))(
    "%s 개념은 이 단원 설명 쪽에 있다",
    (c) => {
      expect(explainText).toMatch(TAUGHT_BY[c]);
    },
  );
  it("문제가 기대는 규칙(기본 규칙의 약 여섯과 점수, 카드 점수, 죽은 약)과 정답을 정한 방법을 이 단원이 알린다", () => {
    for (const { id } of yakList(STANDARD_RULES))
      expect(explainText).toContain(`**${YAK_NAMES[id]}**(`);
    expect(explainText).toMatch(/고르게 섞여 있다고 보고/);
    expect(explainText).toMatch(
      /다른 사람이 보통 실력으로 친다고 볼 때의 답이에요/,
    );
    expect(explainText).toMatch(
      /\*\*광\*\*·\*\*열끗\*\*·\*\*띠\*\*·\*\*피\*\* 네 종류예요/,
    );
    expect(explainText).toMatch(/\*\*죽은 약\*\*이라고/);
  });
});

describe("글", () => {
  it("설명·물음·풀이 글은 해요체 마침표·물음표 문장이다", () => {
    const texts = STEPS.flatMap((s) =>
      s.kind === "explain" ? s.body : [s.question, s.explain],
    );
    expect(toneProblems(texts)).toEqual([]);
  });
});
