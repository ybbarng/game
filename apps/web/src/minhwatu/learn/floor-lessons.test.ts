/*
 * 민화투 배우기 기본 전략 「바닥에 둘 때」 단원(learn/strategy-lessons.ts `floorLessonOnce`, docs/60-curriculum-minhwatu.md M8).
 * 설명 둘 뒤에 「남의 약 카드 내주지 않기」 문제를 둔다. 「내 약 카드 지키기」는 묶음 넷을 만들 수 없어 설명 쪽에서만 가르치고,
 * 그 하한은 bench(floor.strength.ts)가 다시 세어 기록에 남긴다.
 * 여기서는 기록이 지금 소스로 만든 것인지, 장면과 굴려 보기가 기준을 넘는지, 문제가 그 개념 하나 때문에 풀리는지(지름길·두 개념을
 * 모두 모르는 판정·정답 화면 자리), 글 속 숫자와 카드 사실이 엔진·카드 자료·기록과 맞는지, 그림이 장면과 맞는지 본다.
 */
import { createRng } from "@game/core/rng";
import { cardOf, HWATU_DECK, monthOf } from "@game/hwatu";
import { unseenCards } from "@game/minhwatu-ai";
import {
  cardPoints,
  matchOnFloor,
  STANDARD_RULES,
  viewOf,
  YAK_CARDS,
  YAK_NAMES,
  yakList,
} from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import type { Explain, Quiz } from "@/hwatu/learn/card-lessons";
import { TAGS } from "@/hwatu/learn/card-quiz";
import { SE_TIMES, sameMonthShortcuts } from "@/hwatu/learn/strategy-pick";
import { groupFaults, lessonSlots } from "@/hwatu/learn/strategy-select-suite";
import { subj, topic } from "@/lib/josa";
import { toneProblems } from "@/study/tone";

import { minhwatuLessons } from "../tutorial";
import RECORD from "./floor-bench.json";
import {
  answerKeeps,
  FLOOR_MIN_OPTIONS,
  FLOOR_OPTION_COUNT,
  FLOOR_SELECT,
  FLOOR_TAUGHT,
  floorLessonHits,
  floorOptionsOk,
  floorSelector,
  KEEP_BLOCKERS,
  KEEP_GROUP,
  SAME_MONTH_EXEMPT,
  SAME_MONTH_PREFIX,
} from "./floor-select-suite";
import { type StrategyFact, toldStrategy } from "./strategy-facts";
import {
  floorSourceCount,
  floorSourceHash,
  strategySourceCount,
} from "./strategy-hash-suite";
import {
  FLOOR_RECORD,
  FLOOR_STEP_PROBLEM,
  type FloorProblem,
  fedAdd,
  fedYak,
  STRATEGY_STEP_FACTS,
} from "./strategy-lessons";
import {
  FLOOR_CONCEPTS,
  FLOOR_LESSON_ID,
  FULL,
  floorNaiveAllRight,
  floorShortcutHits,
  knowingWithout,
  PICK_MARGIN,
  pickMargin,
  pickWith,
  STRATEGY_CONCEPTS,
  splittingConcepts,
} from "./strategy-quiz";
import { PLAYERS_LABEL, seatName } from "./turn-quiz";
import { captionOf, pileLabelOf, ROW_NAMES } from "./yak-lessons";
import {
  canMake,
  ME,
  MIN_GAP,
  type Move,
  movesOf,
  playersOf,
  problemKey,
  sameMove,
  screenOrder,
  shortcutOk,
  yakHave,
} from "./yak-quiz";
import { unseenIds, worldOf } from "./yak-rollout-suite";
import { sceneProblems } from "./yak-select-suite";

const LESSONS = minhwatuLessons();
const LESSON = LESSONS.find((l) => l.id === FLOOR_LESSON_ID);
if (!LESSON) throw new Error("바닥에 둘 때 단원이 없다");
const STEPS = LESSON.steps as (Explain | Quiz)[];
const BODY = STEPS.flatMap((s) => (s.kind === "explain" ? s.body : []));
const TEXT = BODY.join("\n");

const PROBLEMS = FLOOR_RECORD.problems;
const PROBLEM_STEPS = STEPS.flatMap((s) => {
  if (s.kind !== "quiz") return [];
  const data = FLOOR_STEP_PROBLEM.get(s);
  return data ? [{ step: s, data }] : [];
});
const CASES = PROBLEMS.map(
  (p, i) => [`${i}번 ${playersOf(p.scene)}인 ${p.game}/${p.turn}`, p] as const,
);
/** 그 카드가 드는 약 가운데 내가 혼자 모으는 약(내가 약 카드를 먹었고 엔진 약 판정으로 아직 이룰 수 있다) */
const mineAloneYaks = (
  captured: readonly (readonly string[])[],
  card: string,
) =>
  yakList(STANDARD_RULES)
    .map((y) => y.id)
    .filter(
      (y) =>
        YAK_CARDS[y].includes(card) &&
        yakHave(captured[ME] ?? [], y) > 0 &&
        canMake(captured, ME, y, true),
    );

const stepOf = (p: FloorProblem) => {
  const q = PROBLEM_STEPS.find((x) => x.data.problem === p);
  if (!q) throw new Error("단원에 없는 문제");
  return q.step;
};

describe("bench 기록과 단원 자리", () => {
  it("기록은 지금 소스로 만든 것이다(다르면 floor.strength.ts를 UPDATE=1로 다시 돌려 기록을 바꾼다)", () => {
    // 「무엇을 먹을까」 기록의 소스 + 이 단원 장면 고르기·조합 찾기 공용 틀 2(경로를 잘못 적거나 파일이 늘면 바뀐다)
    expect(floorSourceCount()).toBe(strategySourceCount() + 2);
    expect(RECORD.source).toBe(floorSourceHash());
  });

  it("기록의 문제는 모두 이 단원에 쓰이고, 모두 「남의 약 카드 내주지 않기」다", () => {
    expect(PROBLEMS).toHaveLength(FLOOR_SELECT.problems);
    expect(PROBLEM_STEPS.map((q) => q.data.index)).toEqual(
      PROBLEMS.map((_, i) => i),
    );
    for (const p of PROBLEMS) expect(p.concept).toBe(FLOOR_TAUGHT);
  });

  it("「약 막기와 죽은 약」 바로 뒤에 설명 둘(「카드 점수와 약」·「바닥에 둘 때」) → 문제", () => {
    const ids = LESSONS.map((l) => l.id);
    expect(ids[ids.indexOf("block") + 1]).toBe(FLOOR_LESSON_ID);
    expect(STEPS.map((s) => (s.kind === "explain" ? s.title : s.kind))).toEqual(
      ["카드 점수와 약", "바닥에 둘 때", ...PROBLEMS.map(() => "quiz")],
    );
  });

  it("「내 약 카드 지키기」 후보로는 묶음 넷을 만들 수 없다: 두 지름길 기대값 합의 하한이 넘으면 안 되는 합 이상", () => {
    const { keep } = FLOOR_RECORD;
    expect(keep.limit).toBeCloseTo(
      ((KEEP_GROUP * 2) / 3) * KEEP_BLOCKERS.length,
    );
    expect(keep.bound).toBeCloseTo(
      keep.wrongMin * (KEEP_GROUP - 1) + keep.anyMin,
    );
    expect(keep.bound).toBeGreaterThanOrEqual(keep.limit - 1e-9);
    expect(FLOOR_RECORD.candidates.some((c) => c.keep > 0)).toBe(true);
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
      expect(p.comparison.worlds).toBe(FLOOR_RECORD.worlds);
      expect(p.comparison.seed).toBe(p.game);
      expect(p.comparison.stats[p.comparison.best]?.move).toEqual(p.options[0]);
      for (const o of p.options.slice(1)) {
        const i = p.comparison.stats.findIndex((s) => sameMove(s.move, o));
        const g = p.comparison.gaps[i];
        expect(g?.diff).toBeGreaterThan(MIN_GAP);
        expect(Math.round((g?.diff ?? 0) * 10) / 10).toBeGreaterThan(MIN_GAP);
        expect(g?.diff).toBeGreaterThan(SE_TIMES * (g?.se ?? Infinity));
      }
    },
  );

  it.each(CASES)(
    "%s: 보기는 둘이나 셋이고, 모두 바닥에 같은 달 카드가 없어 내려놓는 카드다(엔진 바닥 맞추기로 따로 봄)",
    (_n, p) => {
      expect(p.options.length).toBeGreaterThanOrEqual(FLOOR_MIN_OPTIONS);
      expect(p.options.length).toBeLessThanOrEqual(FLOOR_OPTION_COUNT);
      expect(floorOptionsOk(p.scene, p.options)).toBe(true);
      for (const o of p.options) {
        const r = matchOnFloor(p.scene.floor, o.card);
        expect(r.ok && r.took.length === 0, o.card).toBe(true);
        expect(
          p.scene.floor.some((f) => monthOf(f) === monthOf(o.card)),
          o.card,
        ).toBe(false);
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
    "%s: 모든 개념을 아는 판정은 정답을, 「남의 약 카드 내주지 않기」만 모르는 판정은 다른 보기를 고르고, 두 판정 모두 가름 폭이 넉넉하다",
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
    "%s: 문제는 그 개념 하나로만 갈린다(같은 단원 「내 약 카드 지키기」, 다른 전략 단원 개념만 모르는 판정은 정답을 고른다)",
    (_n, p) => {
      expect(splittingConcepts(p.scene, p.options)).toEqual([p.concept]);
      for (const c of STRATEGY_CONCEPTS.filter((x) => x !== p.concept))
        expect(pickWith(p.scene, p.options, knowingWithout(c)), c).toBe(0);
      expect(FLOOR_CONCEPTS).toContain("keep");
    },
  );

  it.each(CASES)(
    "%s: 모르는 판정이 두는 카드는 다른 사람 한 명이 혼자 모으는 약 카드다(엔진 약 판정으로 따로 봄)",
    (_n, p) => {
      const naive = p.options[1] as Move;
      const fed = fedYak(p.scene, naive.card);
      expect(fed).not.toBeNull();
      if (!fed) return;
      expect(YAK_CARDS[fed.yak]).toContain(naive.card);
      expect(fed.seat).not.toBe(ME);
      expect(
        yakHave(p.scene.captured[fed.seat] ?? [], fed.yak),
      ).toBeGreaterThan(0);
      expect(canMake(p.scene.captured, fed.seat, fed.yak, true)).toBe(true);
      // 혼자: 그 약을 이룰 수 있는 사람은 그 사람 하나
      const makers = p.scene.captured.flatMap((_, s) =>
        canMake(p.scene.captured, s, fed.yak, true) ? [s] : [],
      );
      expect(makers).toEqual([fed.seat]);
    },
  );

  const sel = floorSelector({ ...FLOOR_SELECT, problems: PROBLEMS.length }, [
    FLOOR_TAUGHT,
  ]);
  const problemOf = (q: (typeof PROBLEM_STEPS)[number]) => ({
    options: q.data.problem.options,
    at: q.step.answer,
    scene: q.data.problem.scene,
    concept: q.data.problem.concept,
  });

  it("묶음 검사(화투 공용 groupFaults)는 단원과 개념 묶음에서 걸리는 곳이 없다(지름길, 두 개념을 모두 모르는 판정, 정답 화면 자리와 차례 지름길)", () => {
    expect(groupFaults(PROBLEM_STEPS.map(problemOf), sel)).toEqual([]);
  });

  it("문제의 정답 화면 자리는 기록에 남긴 자리이고, 장면 고르기와 같은 공용 셈(lessonSlots)으로 다시 정해도 같다", () => {
    expect(PROBLEM_STEPS.map((q) => q.step.answer)).toEqual(
      PROBLEMS.map((p) => p.at),
    );
    expect(lessonSlots(FLOOR_LESSON_ID, PROBLEMS, sel)).toEqual(
      PROBLEMS.map((p) => p.at),
    );
  });

  it("어느 지름길 풀이도 문제의 3분의 1 넘게 틀리고(낼 카드 종류·달·카드, 점수 순위, 약 카드를 두는지, 화면 보기 차례), 두 개념을 모두 모르는 판정은 반 넘게 틀린다", () => {
    for (const q of PROBLEM_STEPS)
      expect(q.data.order).toEqual(
        screenOrder(
          q.data.problem.options.length,
          q.step.answer,
          problemKey(q.data.problem),
        ),
      );
    const hits = floorLessonHits(PROBLEM_STEPS.map(problemOf));
    for (const name of [
      "피한다 ribbon",
      "고른다 animal",
      "낼 카드 점수가 가장 작은 보기",
      "낼 카드 점수가 가장 큰 보기",
      "약 카드를 바닥에 두는 보기",
      "약 카드를 바닥에 두지 않는 보기",
    ])
      expect(hits.get(name), name).toBeDefined();
    const tooEasy = [...hits].filter(
      ([, h]) => !shortcutOk(h, PROBLEMS.length),
    );
    expect(tooEasy).toEqual([]);
    const naiveRight = PROBLEMS.filter((p) =>
      floorNaiveAllRight(p.scene, p.options),
    ).length;
    expect(naiveRight).toBeLessThan(PROBLEMS.length / 2);
  });

  it("같은 달 빼고 고르기는 이 단원만 예외로 건너뛰고, 예외가 실제로 필요하다(걸리지 않게 되면 SAME_MONTH_EXEMPT에서 뺀다)", () => {
    expect([...SAME_MONTH_EXEMPT]).toEqual([FLOOR_LESSON_ID]);
    // 공용 지름길 이름이 머리를 바꾸면 예외가 조용히 아무것도 건너뛰지 않게 된다
    const names = sameMonthShortcuts<Move, unknown>(() => []).map(
      (s) => s.name,
    );
    expect(names.every((n) => n.startsWith(SAME_MONTH_PREFIX))).toBe(true);
    const all = floorShortcutHits(PROBLEM_STEPS.map(problemOf));
    const caught = [...all]
      .filter(([, h]) => !shortcutOk(h, PROBLEMS.length))
      .map(([name, h]) => [name, h]);
    expect(caught).toEqual([
      [
        "같은 달 빼고 고르기: 뺀다 낼 카드 달이 다른 보기와 같은 아닌 보기 · 고른다 낼 카드 animal 보기",
        3.5,
      ],
      [
        "같은 달 빼고 고르기: 뺀다 낼 카드 달이 다른 보기와 같은 아닌 보기 · 고른다 낼 카드 ribbon 아닌 보기",
        4,
      ],
    ]);
    const lesson = floorLessonHits(PROBLEM_STEPS.map(problemOf));
    expect(
      [...lesson.keys()].some((n) => n.startsWith(SAME_MONTH_PREFIX)),
    ).toBe(false);
  });
});

/** 근거 항목의 값을 엔진·카드 자료·기록으로 따로 센다 */
const KIND_LABEL = { gwang: "광", animal: "열끗", ribbon: "띠", pi: "피" };
function computed(fact: StrategyFact): string {
  switch (fact.kind) {
    case "kindPoints": {
      const pts = new Set(
        HWATU_DECK.filter((c) => c.kind === fact.card).map((c) =>
          cardPoints(c.id),
        ),
      );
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
    case "haveAfter":
      return `${YAK_CARDS[fact.yak].filter((id) => fact.pile.includes(id)).length + fact.add}장`;
    case "gap": {
      const p = PROBLEMS[fact.problem];
      const o = p?.options[fact.option];
      const i =
        p?.comparison.stats.findIndex((s) => o && sameMove(s.move, o)) ?? -1;
      return `${(Math.round((p?.comparison.gaps[i]?.diff ?? Number.NaN) * 10) / 10).toFixed(1)}점`;
    }
    default:
      throw new Error(`이 단원에 없을 근거 항목: ${fact.kind}`);
  }
}

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진·카드 자료·기록으로 다시 센다", () => {
  const facts = STEPS.flatMap((s) => STRATEGY_STEP_FACTS.get(s) ?? []);

  it.each(
    facts.map((f, i) => [`${i} ${f.kind} ${toldStrategy(f)}`, f] as const),
  )("%s", (_t, fact) => {
    expect(fact.shown).toBe(computed(fact));
  });

  it("근거 항목이 채운 자리를 지우면 숫자도 수 낱말도 남지 않는다", () => {
    expect(`${LESSON.title} ${LESSON.summary}`).not.toMatch(/\d/);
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
    const gaps = facts.filter((f) => f.kind === "gap");
    const a = gaps[0];
    const b = gaps.find((f) => f.shown !== a?.shown);
    if (!a || !b) throw new Error("맞바꿀 차이가 없다");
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

describe("질문이 말하는 장면은 그림과 맞고, 풀이는 장면 사실만 말한다", () => {
  it.each(CASES)(
    "%s: 그림은 내 손패·바닥·자리마다 먹은 패, 보기 카드에만 가·나·다, 그림 위와 물음에 인원과 기본 규칙",
    (_n, p) => {
      const step = stepOf(p);
      const players = playersOf(p.scene);
      const order = FLOOR_STEP_PROBLEM.get(step)?.order ?? [];
      expect(step.scene?.caption).toBe(captionOf(players));
      expect(step.question).toContain(
        `${PLAYERS_LABEL[players]} 기본 규칙으로`,
      );
      for (let s = 1; s < players; s++)
        expect(step.question).toContain(seatName(players, s));
      const rows = step.scene?.rows ?? [];
      expect(rows.map((r) => r.label)).toEqual([
        ROW_NAMES.hand,
        ROW_NAMES.floor,
        ...p.scene.captured.map((_, s) => pileLabelOf(s, players)),
      ]);
      expect(rows[0]?.cards.map((c) => c.id)).toEqual(p.scene.hand);
      expect(rows[1]?.cards.map((c) => c.id)).toEqual(p.scene.floor);
      p.scene.captured.forEach((pile, s) => {
        expect(rows[s + 2]?.cards.map((c) => c.id)).toEqual(pile);
      });
      const tagged = (rows[0]?.cards ?? []).filter((c) => "tag" in c && c.tag);
      expect(tagged.map((c) => c.id)).toEqual(
        order
          .map((i, k) => [p.options[i]?.card, k] as const)
          .sort(
            (x, y) =>
              p.scene.hand.indexOf(x[0] ?? "") -
              p.scene.hand.indexOf(y[0] ?? ""),
          )
          .map(([id]) => id),
      );
      for (const c of tagged)
        expect(
          TAGS[order.indexOf(p.options.findIndex((o) => o.card === c.id))],
        ).toBe((c as { tag?: string }).tag);
    },
  );

  it.each(CASES)(
    "%s: 정답 카드는 내가 혼자 모으는 약의 카드가 아니다(같은 단원 「내 약 카드 지키기」가 다른 보기를 가리키지 않는다, 엔진 약 판정으로 따로 셈)",
    (_n, p) => {
      expect(answerKeeps(p)).toBe(false);
      expect(
        mineAloneYaks(p.scene.captured, (p.options[0] as Move).card),
      ).toEqual([]);
    },
  );

  it("「내가 혼자 모으는 약의 카드」 판정은 내가 먹은 약 카드가 있고 남이 그 약 카드를 먹지 않았을 때만 참이다", () => {
    // 셋이서: 내가 1월 띠를 먹었고 아무도 다른 홍단 카드를 먹지 않았으면 3월 띠는 내가 혼자 모으는 홍단 카드다
    const scene = (captured: string[][]) => ({
      hand: ["03r", "08p"],
      floor: [],
      captured,
    });
    const with3r = (captured: string[][]) => ({
      scene: scene(captured),
      options: [{ card: "03r" }, { card: "08p" }],
    });
    expect(answerKeeps(with3r([["01r", "01p"], [], []]))).toBe(true);
    expect(mineAloneYaks([["01r", "01p"], [], []], "03r")).toEqual(["hongdan"]);
    // 지우가 2월 띠를 먹었으면 홍단은 죽은 약이라 아니다
    expect(answerKeeps(with3r([["01r", "01p"], ["02r", "02p"], []]))).toBe(
      false,
    );
    // 아무도 홍단 카드를 먹지 않았으면 내가 모으는 약이 아니다
    expect(answerKeeps(with3r([["08g", "08a"], [], []]))).toBe(false);
  });

  it.each(CASES)(
    "%s: 풀이는 보기마다 남이 혼자 모으는 약·내가 혼자 모으는 약의 카드인지 말한다(엔진 약 판정으로 따로 셈)",
    (_n, p) => {
      const step = stepOf(p);
      const order = FLOOR_STEP_PROBLEM.get(step)?.order ?? [];
      const players = playersOf(p.scene);
      const { captured } = p.scene;
      p.options.forEach((o, i) => {
        const name = `${TAGS[order.indexOf(i)]} 카드`;
        const yaks = yakList(STANDARD_RULES)
          .map((y) => y.id)
          .filter((y) => YAK_CARDS[y].includes(o.card));
        // 그 약을 이룰 수 있는 사람이 하나뿐이고 그 사람이 약 카드를 먹었으면 혼자 모은다
        const alone = yaks.flatMap((y) => {
          const makers = captured.flatMap((_, s) =>
            canMake(captured, s, y, true) ? [s] : [],
          );
          const s = makers[0];
          return makers.length === 1 &&
            s !== undefined &&
            yakHave(captured[s] ?? [], y) > 0
            ? [{ yak: y, seat: s }]
            : [];
        });
        const fed = fedYak(p.scene, o.card);
        if (fed) {
          expect(alone).toContainEqual(fed);
          expect(step.explain).toContain(
            `${topic(name)} ${subj(seatName(players, fed.seat))} 혼자 모으는 ${YAK_NAMES[fed.yak]} 카드예요.`,
          );
        }
        for (const a of alone.filter((x) => x.seat === ME))
          expect(step.explain).toContain(
            `${topic(name)} 내가 혼자 모으는 ${YAK_NAMES[a.yak]} 카드예요.`,
          );
        expect(
          step.explain.includes(
            `${topic(name)} 누가 혼자 모으는 약의 카드가 아니에요.`,
          ),
          name,
        ).toBe(
          alone.length === 0 &&
            !yaks.some((y) => captured.every((pile) => yakHave(pile, y) === 0)),
        );
      });
    },
  );

  it.each(CASES)(
    "%s: 풀이는 남이 내 카드를 먹으면 약을 바로 이루는지, 몇 장이 되는지를 장수로 갈라 말한다",
    (_n, p) => {
      const step = stepOf(p);
      const fed = fedYak(p.scene, (p.options[1] as Move).card);
      if (!fed) throw new Error("남의 약 카드가 아니다");
      const have = yakHave(p.scene.captured[fed.seat] ?? [], fed.yak);
      // 띠 약은 내 띠 하나, 한 달 넉 장 약은 내 카드와 그 사람의 같은 달 카드 둘이 늘어난다
      const add = YAK_CARDS[fed.yak].every(
        (id) => monthOf(id) === monthOf(YAK_CARDS[fed.yak][0] as string),
      )
        ? 2
        : 1;
      expect(fedAdd(fed.yak)).toBe(add);
      const done = have + add >= YAK_CARDS[fed.yak].length;
      expect(step.explain.includes("바로 이룰 수 있어요"), "이룸").toBe(done);
      expect(step.explain.includes("될 수 있어요"), "장수").toBe(!done);
      expect(step.explain.includes("카드 점수가 작지만")).toBe(
        cardPoints((p.options[1] as Move).card) <
          cardPoints((p.options[0] as Move).card),
      );
    },
  );
});

const TAUGHT_BY: Record<(typeof FLOOR_CONCEPTS)[number], RegExp> = {
  feed: /\*\*남의 약 카드 내주지 않기\*\*: 다른 사람 한 명이 혼자 모으는 약이 있으면/,
  keep: /\*\*내 약 카드 지키기\*\*: 내가 이미 약 카드를 먹어 혼자 모으는 약이 있으면, 그 약 카드를 바닥에 두지 않는 쪽이 나을 때가 있어요\. 남이 그 카드를 먹는 순간 그 약은 죽은 약이 되니/,
};

describe("단원은 아무 차례로 시작할 수 있다", () => {
  it.each(FLOOR_CONCEPTS.map((c) => [c] as const))(
    "%s 개념은 이 단원 설명 쪽에 있다",
    (c) => {
      expect(TEXT).toMatch(TAUGHT_BY[c]);
    },
  );

  it("문제가 기대는 규칙(바닥에 내려놓기, 카드 종류와 점수, 기본 규칙의 약 여섯, 죽은 약)과 정답을 정한 방법을 이 단원이 알린다", () => {
    expect(TEXT).toMatch(/없으면 바닥에 내려놓아요/);
    expect(TEXT).toMatch(
      /\*\*광\*\*·\*\*열끗\*\*·\*\*띠\*\*·\*\*피\*\* 네 종류예요/,
    );
    for (const { id } of yakList(STANDARD_RULES))
      expect(TEXT).toContain(`**${YAK_NAMES[id]}**(`);
    expect(TEXT).toMatch(/\*\*죽은 약\*\*이라고/);
    expect(TEXT).toMatch(/고르게 섞여 있다고 보고/);
    expect(TEXT).toMatch(/다른 사람이 보통 실력으로 친다고 볼 때의 답이에요/);
    // 문제에 나오는 인원은 모두 그림 읽는 법에 적는다
    for (const n of new Set(PROBLEMS.map((p) => playersOf(p.scene))))
      expect(TEXT).toContain(PLAYERS_LABEL[n]);
  });
});

describe("설명이 말하는 카드 사실은 엔진과 맞는다", () => {
  it("「피는 남이 먹어도 가져갈 점수가 없다」: 피·쌍피 모두 카드 점수 0", () => {
    expect(TEXT).toMatch(/피는 남이 먹어도 가져갈 점수가 없어요/);
    const pis = HWATU_DECK.filter((c) => c.kind === "pi").map((c) => c.id);
    expect(pis.length).toBeGreaterThan(0);
    for (const id of pis) expect(cardPoints(id), id).toBe(0);
  });

  it("「띠가 열끗보다 카드 점수가 작다」", () => {
    expect(TEXT).toMatch(/띠가 열끗보다 카드 점수가 작아도/);
    const pts = (kind: string) =>
      cardPoints(HWATU_DECK.find((c) => c.kind === kind)?.id ?? "");
    expect(pts("ribbon")).toBeLessThan(pts("animal"));
  });

  it("「초약·풍약·비약은 한 달 카드를 모두 모으는 약이라, 그 약의 달 카드는 피도 약 카드」: 그 달 카드 전부가 약 카드이고 피가 든다", () => {
    const named = ["choyak", "pungyak", "biyak"] as const;
    expect(TEXT).toContain(
      `${named.map((y) => YAK_NAMES[y]).join("·")}은 한 달 카드를 모두 모으는 약이라, 그 약의 달 카드는 피도 약 카드예요.`,
    );
    for (const y of named) {
      const months = new Set(YAK_CARDS[y].map(monthOf));
      expect(months.size, y).toBe(1);
      const month = [...months][0];
      const all = HWATU_DECK.filter((c) => c.month === month).map((c) => c.id);
      expect([...YAK_CARDS[y]].sort(), y).toEqual(all.sort());
      expect(
        YAK_CARDS[y].some((id) => cardOf(id).kind === "pi"),
        y,
      ).toBe(true);
    }
    const monthYaks = yakList(STANDARD_RULES).filter(
      ({ id }) => new Set(YAK_CARDS[id].map(monthOf)).size === 1,
    );
    expect(monthYaks.map((y) => y.id).sort()).toEqual([...named].sort());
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
