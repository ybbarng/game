// 고스톱 「흔들기·폭탄 할까」·「고 할까 스톱할까」 두 단원(go-lessons.ts)의 기록·정답·숫자·장면을 확인한다.
// 정답은 컴퓨터 비교(bench 기록 go-bench.json)로 정했다. 무거운 굴려 보기는 bench(go.strength.ts)가 다시 재고, 여기서는 기록이
// 지금 소스로 만든 것인지(지문), 기록의 굴려 보기 결과가 기준을 넘는지, 고수 컴퓨터도 같은 답을 고르는지, 문제마다 가르치는
// 개념 하나만 모르는 판정은 다른 답을 고르는지(고정 규칙 1절) 본다.

import { createRng } from "@game/core/rng";
import { greedyDecide } from "@game/gostop-ai";
import {
  createGostopScenario,
  goThreshold,
  MATGO_RULES,
  MEONGBAK_ANIMALS,
  PIBAK_UNDER,
  scoreCaptured,
  settlementFor,
  step,
  viewOf,
} from "@game/gostop-engine";
import { cardOf, HWATU_DECK } from "@game/hwatu";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import { DEFAULT_GUKJIN } from "../settings";
import { GOSTOP_LESSONS } from "../tutorial";
import { flipWorld } from "./flip-select-suite";
import {
  type GoFact,
  gapOfGo,
  meanOf,
  shakeLoserSame,
  toldGo,
} from "./go-facts";
import { goSourceCount, goSourceHash } from "./go-hash-suite";
import {
  CAPTION,
  FLIP_RECORD,
  FLIP_STEP_QUIZ,
  GO_RECORD,
  GO_STEP_FACTS,
  GO_STEP_QUIZ,
  goLessons,
  ROW_NAMES,
  surveyCount,
} from "./go-lessons";
import {
  CAUTIOUS_HAND,
  deckOf,
  FULL,
  GO_CONCEPTS,
  GO_NEAR,
  GO_OPTIONS,
  type GoConcept,
  goSplitting,
  goWith,
  knowingWithout,
  ME,
  NONE,
  OPP,
  unseenOf,
} from "./go-quiz";
import {
  compareGo,
  expertGo,
  GO_SELECT,
  goGroupFaults,
  goPasses,
  goSceneProblems,
  goWorld,
} from "./go-select-suite";
import { revealAwareDecide, vsBest } from "./shake-survey-suite";
import { MIN_GAP, SE_TIMES } from "./strategy-quiz";

const LESSONS = goLessons();
const PROBLEMS = GO_RECORD.go.problems;
// 고·스톱 문제(「폭탄 뒤 더미만 뒤집을까」 문제는 flip-lessons.test.ts가 본다)
const QUIZZES = LESSONS.flatMap((lesson) =>
  lesson.steps.flatMap((s, i) => {
    if (s.kind !== "quiz" || FLIP_STEP_QUIZ.has(s)) return [];
    const data = GO_STEP_QUIZ.get(s);
    if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${lesson.id} ${i}`);
    return [{ lesson, step: s, data, name: `${lesson.id} ${i + 1}쪽` }];
  }),
);
const CASES = PROBLEMS.map((p, i) => [`${i}번 ${p.concept}`, p] as const);
const RULES = { ...MATGO_RULES, gukjin: DEFAULT_GUKJIN };
const score = (ids: readonly string[]) =>
  scoreCaptured(ids, DEFAULT_GUKJIN).total;

describe("bench 기록", () => {
  it("기록은 지금 소스로 만든 것이다(다르면 go.strength.ts를 UPDATE=1로 다시 돌려 기록을 바꾼다)", () => {
    expect(goSourceCount()).toBeGreaterThanOrEqual(21);
    expect(GO_RECORD.source).toBe(goSourceHash());
  });

  it("고·스톱 문제는 모두 단원에 쓰이고, 개념마다 정한 수만큼 있다", () => {
    expect(QUIZZES.map((q) => q.data.problem)).toEqual(PROBLEMS);
    for (const c of GO_CONCEPTS)
      expect(PROBLEMS.filter((p) => p.concept === c)).toHaveLength(
        GO_SELECT.perConcept[c],
      );
  });
});

describe("장면 고르기 기준", () => {
  it.each(CASES)("%s: 실제 판에서 나올 수 있는 장면이다", (_n, p) => {
    expect(goSceneProblems(p.scene)).toEqual([]);
  });

  it("판정 확인: 흔들기·폭탄 없이 손패와 바닥만 바꾸면 장수가 맞지 않는 장면을 잡는다", () => {
    const p = PROBLEMS[0];
    if (!p) throw new Error("문제가 없다");
    expect(
      goSceneProblems({ ...p.scene, oppHand: p.scene.oppHand + 2 }),
    ).not.toEqual([]);
  });

  it.each(CASES)(
    "%s: 기록의 굴려 보기가 기준(0.5점 넘게, 표준오차 세 배 넘게)을 넘고, 스톱 평균은 엔진 정산 그대로다",
    (_n, p) => {
      expect(goPasses(p.comparison, p.answer)).toBe(true);
      const stop = p.comparison.stats.find((s) => s.move === "stop");
      const world = goWorld(p.scene, createRng(9));
      expect(stop?.mean).toBe(settlementFor(world, ME).deltas[ME]);
      expect(stop?.se).toBe(0);
    },
  );

  it("굴려 보기는 다시 해도 같은 값이다(적은 세계로 기록 첫 문제의 앞 열 세계)", () => {
    const p = PROBLEMS[0];
    if (!p) throw new Error("문제가 없다");
    const a = compareGo(p.scene, 10, p.comparison.seed);
    const b = compareGo(p.scene, 10, p.comparison.seed);
    expect(a.stats.map((s) => s.mean)).toEqual(b.stats.map((s) => s.mean));
  });

  it.each(CASES)("%s: 고수 컴퓨터도 같은 답을 고른다(씨앗 1)", (_n, p) => {
    expect(expertGo(p.scene, 1)).toBe(p.answer);
  });

  it("굴려 보기의 채움은 보이는 정보만 쓴다: 채운 판에서 내 자리 화면은 장면과 같고, 못 본 카드는 상대 손패와 더미에 있다", () => {
    for (const p of PROBLEMS) {
      const world = goWorld(p.scene, createRng(4));
      const view = viewOf(world, ME);
      expect(view.hand).toEqual(p.scene.hand);
      expect(view.floor).toEqual(p.scene.floor);
      expect(view.captured).toEqual(p.scene.captured);
      expect(view.handCounts[OPP]).toBe(p.scene.oppHand);
      expect(view.deckCount).toBe(deckOf(p.scene));
      expect([...(world.hands[OPP] ?? []), ...world.deck].sort()).toEqual(
        unseenOf(p.scene).sort(),
      );
      expect(view.decision?.kind).toBe("goStop");
    }
  });

  it("다른 씨앗으로 채우면 상대 손패가 달라진다(채움이 고정된 한 판이 아니다)", () => {
    const p = PROBLEMS.find((x) => x.scene.oppHand >= 2);
    if (!p) throw new Error("상대 손패가 둘 이상인 문제가 없다");
    const hands = [1, 2, 3, 4, 5].map((k) =>
      (goWorld(p.scene, createRng(k)).hands[OPP] ?? []).join(),
    );
    expect(new Set(hands).size).toBeGreaterThan(1);
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(CASES)(
    "%s: 모든 개념을 아는 판정은 정답을, 그 개념만 모르는 판정은 다른 쪽을, 다른 개념만 모르는 판정은 정답을 고른다",
    (_n, p) => {
      expect(goWith(p.scene, FULL)).toBe(p.answer);
      expect(goWith(p.scene, knowingWithout(p.concept))).not.toBe(p.answer);
      for (const other of GO_CONCEPTS.filter((c) => c !== p.concept))
        expect(goWith(p.scene, knowingWithout(other)), other).toBe(p.answer);
      expect(goSplitting(p.scene)).toEqual([p.concept]);
    },
  );

  it("판정 확인: 개념을 모두 모르는 판정은 손패가 셋보다 적으면 스톱한다", () => {
    const p = PROBLEMS.find((x) => x.scene.hand.length < CAUTIOUS_HAND);
    if (!p) throw new Error("손패가 적은 문제가 없다");
    expect(goWith(p.scene, NONE)).toBe("stop");
  });

  it("개념을 모두 모르는 판정은 단원 문제의 반 넘게 틀린다", () => {
    const right = PROBLEMS.filter((p) => goWith(p.scene, NONE) === p.answer);
    expect(right.length).toBeLessThan(PROBLEMS.length / 2);
  });

  it("단원 묶음 검사에 걸리는 곳이 없다(보기 글 지름길은 3분의 1 넘게 틀리고, 한 정답 글이 반을 넘지 않는다)", () => {
    expect(
      goGroupFaults(
        PROBLEMS.map((p) => ({ scene: p.scene, answer: p.answer })),
        PROBLEMS.length,
      ),
    ).toEqual([]);
  });

  it("묶음 검사 확인: 정답이 모두 스톱인 묶음은 걸린다", () => {
    const stops = PROBLEMS.map((p) => ({
      scene: p.scene,
      answer: "stop" as const,
    }));
    expect(goGroupFaults(stops, stops.length)).not.toEqual([]);
  });

  it("남은 차례 문제의 정답은 고, 상대 점수 문제의 정답은 스톱이다(개념을 모르면 한쪽으로만 기운다)", () => {
    for (const p of PROBLEMS)
      expect(p.answer, p.concept).toBe(p.concept === "turns" ? "go" : "stop");
  });
});

/* ---------- 숫자 ---------- */

/** 근거 항목의 값을 엔진·장면·기록으로 따로 센다 */
function computed(fact: GoFact): string {
  switch (fact.kind) {
    case "threshold":
      return `${goThreshold(RULES)}점`;
    case "goBonus": {
      const s = createGostopScenario({
        rules: RULES,
        hands: [[], []],
        floor: [],
        deck: [],
        captured: [["01g", "03g", "08g", "11g"], []],
        goCount: [1, 0],
      });
      const one = settlementFor(s, ME).points;
      const none = settlementFor({ ...s, goCount: [0, 0] }, ME).points;
      return `${one - none}점`;
    }
    case "goDoubleAt":
    case "goDoubleTimes": {
      const s = (n: number) =>
        settlementFor(
          createGostopScenario({
            rules: RULES,
            hands: [[], []],
            floor: [],
            deck: [],
            captured: [["01g", "03g", "08g", "11g"], []],
            goCount: [n, 0],
          }),
          ME,
        );
      const at = [1, 2, 3, 4, 5].find((n) => s(n).goDouble > 1) ?? 0;
      return fact.kind === "goDoubleAt" ? `${at}번` : `${s(at).goDouble}배`;
    }
    case "bakDouble": {
      const s = createGostopScenario({
        rules: RULES,
        hands: [[], []],
        floor: [],
        deck: [],
        captured: [["01g", "03g", "08g"], ["02p"]],
      });
      const r = settlementFor(s, ME);
      expect(r.baks[OPP]).toEqual(["gwang"]);
      return `${(r.deltas[ME] ?? 0) / r.points}배`;
    }
    case "pibakUnder":
      return `${PIBAK_UNDER}장`;
    case "meongbak":
      return `${MEONGBAK_ANIMALS}장`;
    case "piScoreAt": {
      const pis = HWATU_DECK.filter(
        (c) => c.kind === "pi" && (c.piValue ?? 1) === 1,
      ).map((c) => c.id);
      const n = pis.findIndex((_, i) => score(pis.slice(0, i + 1)) > 0) + 1;
      return `${n}장`;
    }
    case "gwangScoreAt":
      return `${score(["01g", "03g"]) > 0 ? 2 : score(["01g", "03g", "08g"]) > 0 ? 3 : 4}장`;
    case "cautiousHand":
      return `${CAUTIOUS_HAND}장`;
    case "near":
      return `${GO_NEAR}점`;
    case "shakeNeed":
      return "3장";
    case "shakeShown":
    case "shakeTimes":
    case "bombTake":
    case "bombSteal":
    case "bombFlips":
      return engineShakeFact(fact.kind);
    case "worlds": {
      // 세 기록(흔들기 조사, 고·스톱, 더미만 뒤집을까) 가운데 하나의 세계 수
      const all = [
        GO_RECORD.shake.worlds,
        GO_RECORD.go.worlds,
        FLIP_RECORD.worlds,
      ];
      return `${all.find((n) => fact.shown === `${n}번`) ?? "기록에 없는 값"}번`;
    }
    case "minGap":
      return `${MIN_GAP}점`;
    case "seTimes":
      return `${SE_TIMES}배`;
    case "survey":
      return `${surveyCount(fact.what)}번`;
    case "month":
      return `${fact.month}월`;
    case "ssangpi":
      return `${HWATU_DECK.find((c) => (c.piValue ?? 1) === 2)?.piValue}장`;
    case "score":
      return `${score(fact.scene.captured[fact.who])}점`;
    case "left":
      return `${goThreshold(RULES) - score(fact.scene.captured[OPP])}점`;
    case "hand":
      return `${fact.scene.hand.length}장`;
    case "oppHand":
      return `${fact.scene.oppHand}장`;
    case "goCount":
      return `${fact.scene.goCount}번`;
    case "stop":
      return `${settlementFor(goWorld(fact.scene, createRng(2)), ME).deltas[ME]}점`;
    case "mean": {
      const p = PROBLEMS[fact.problem];
      const s = p?.comparison.stats.find((x) => x.move === fact.move);
      return `${(Math.round((s?.mean ?? 0) * 10) / 10).toFixed(1)}점`;
    }
    case "gap": {
      const p = PROBLEMS[fact.problem];
      if (!p) throw new Error("문제가 없다");
      const [a, b] = [p.answer, p.answer === "go" ? "stop" : "go"].map(
        (m) => p.comparison.stats.find((x) => x.move === m)?.mean ?? 0,
      );
      return `${(Math.round(((a ?? 0) - (b ?? 0)) * 10) / 10).toFixed(1)}점`;
    }
    case "flipCard": {
      const c = cardOf(fact.id);
      const kind =
        c.kind === "pi"
          ? (c.piValue ?? 1) === 2
            ? "쌍피"
            : "피"
          : { gwang: "광", animal: "열끗", ribbon: "띠" }[c.kind];
      return `${c.month}월 ${kind}`;
    }
    case "flipHand": {
      // 기록의 문제 장면 손패 장수(모두 같아야 한 값으로 말할 수 있다)
      const sizes = new Set(
        FLIP_RECORD.problems.map((p) => p.scene.hand.length),
      );
      return sizes.size === 1 ? `${[...sizes][0]}장` : "장면마다 다름";
    }
    case "flipsLeft":
    case "flipOppHand": {
      // 장면을 엔진 상태로 옮겨 내 자리 화면에서 읽는다
      const view = viewOf(flipWorld(fact.scene, createRng(3)), ME);
      return fact.kind === "flipsLeft"
        ? `${view.flipOwed[ME]}번`
        : `${view.handCounts[OPP]}장`;
    }
    case "flipGap": {
      const p = FLIP_RECORD.problems[fact.problem];
      if (!p) throw new Error("문제가 없다");
      const mean = (i: number) =>
        p.comparison.stats.find((x) => x.move.card === p.options[i]?.card)
          ?.mean ?? Number.NaN;
      return `${(Math.round((mean(0) - mean(fact.option)) * 10) / 10).toFixed(1)}점`;
    }
  }
}

/** 흔들기·폭탄 규칙 값을 엔진으로 흔들고 터뜨려 센다 */
function engineShakeFact(
  kind: "shakeShown" | "shakeTimes" | "bombTake" | "bombSteal" | "bombFlips",
): string {
  if (kind === "shakeTimes") {
    const s = createGostopScenario({
      rules: RULES,
      hands: [[], []],
      floor: [],
      deck: [],
      captured: [["01g", "03g", "08g", "11g"], []],
    });
    const base = settlementFor(s, ME).points;
    return `${settlementFor({ ...s, shakes: [1, 0] }, ME).points / base}배`;
  }
  if (kind === "shakeShown") {
    const s = createGostopScenario({
      rules: RULES,
      hands: [["12g", "12a", "12r", "05p"], ["06p"]],
      floor: ["07p"],
      deck: ["09p", "10p"],
    });
    const r = step(s, ME, { type: "play", card: "12a", shake: true });
    if (!r.ok) throw new Error(r.error);
    return `${r.state.revealed[ME]?.length}장`;
  }
  const s = createGostopScenario({
    rules: RULES,
    hands: [["12g", "12a", "12r", "05p"], ["06p"]],
    floor: ["12d", "07p"],
    deck: ["09q", "10q", "11q"],
    captured: [[], ["02p", "03p"]],
  });
  const r = step(s, ME, { type: "bomb", month: 12 });
  if (!r.ok) throw new Error(r.error);
  const mine = r.state.captured[ME] ?? [];
  if (kind === "bombTake")
    return `${mine.filter((id) => cardOf(id).month === 12).length}장`;
  if (kind === "bombSteal")
    return `${mine.filter((id) => ["02p", "03p"].includes(id)).length}장`;
  return `${r.state.flipOwed[ME]}번`;
}

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진·기록으로 다시 센다", () => {
  const facts = LESSONS.flatMap((l) =>
    l.steps.flatMap((s) => GO_STEP_FACTS.get(s) ?? []),
  );

  it.each(facts.map((f, i) => [`${i} ${f.kind} ${toldGo(f)}`, f] as const))(
    "%s",
    (_told, fact) => {
      expect(fact.shown).toBe(computed(fact));
    },
  );

  it("근거 항목이 채운 자리를 지우면 숫자도 수 낱말도 남지 않는다", () => {
    for (const lesson of LESSONS) {
      expect(`${lesson.title} ${lesson.summary}`).not.toMatch(/\d/);
      for (const st of lesson.steps) {
        let rest =
          st.kind === "explain"
            ? [st.title, ...st.body].join("\n")
            : [st.question, st.explain].join("\n");
        for (const fact of GO_STEP_FACTS.get(st) ?? [])
          rest = rest.replace(toldGo(fact), "");
        expect(rest, rest).not.toMatch(/\d/);
        expect(rest, rest).not.toMatch(
          /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|배|곳)(?![가-힣])/,
        );
      }
    }
  });

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 풀이에 보인 숫자로 다시 셈해도 맞다(남은 점수 = 기준 − 상대 점수, 보인 차이 = 보인 두 평균의 차, 기준 넘게)",
    (_name, { step: st, data }) => {
      const num = (s: string) => Number(s.replace(/[장점번배]/g, ""));
      const fs = GO_STEP_FACTS.get(st) ?? [];
      const of = (kind: GoFact["kind"]) => fs.filter((f) => f.kind === kind);
      const left = of("left")[0];
      if (left) {
        const opp = fs.find((f) => f.kind === "score" && f.who === OPP);
        expect(num(left.shown)).toBe(
          goThreshold(RULES) - num(opp?.shown ?? ""),
        );
      }
      const [go, stop] = of("mean").map((f) => num(f.shown));
      const gap = num(of("gap")[0]?.shown ?? "");
      expect(gap).toBeGreaterThan(MIN_GAP);
      const shownGap =
        data.problem.answer === "go"
          ? (go ?? 0) - (stop ?? 0)
          : (stop ?? 0) - (go ?? 0);
      expect(Math.abs(shownGap - gap)).toBeLessThanOrEqual(0.1 + 1e-9);
      expect(gapOfGo(data.problem)).toBeCloseTo(
        meanOf(data.problem, data.problem.answer) -
          meanOf(data.problem, data.problem.answer === "go" ? "stop" : "go"),
      );
    },
  );
});

/* ---------- 조사가 글의 결론과 맞는다 ---------- */

describe("흔들기는 진 사람에게 손해가 없다(설명 「흔들고 져도 내가 더 내는 점수는 없어요」)", () => {
  it("진 사람이 흔든 판의 정산은 흔들지 않은 판과 같다(엔진 정산)", () => {
    expect(shakeLoserSame()).toBe(true);
  });

  it("이긴 사람이 흔든 판은 받는 점수가 커진다(같은 셈이 이긴 쪽 흔들기는 가려낸다)", () => {
    const s = createGostopScenario({
      rules: RULES,
      hands: [[], []],
      floor: [],
      deck: [],
      captured: [["01g", "03g", "08g"], ["01p"]],
    });
    const plain = settlementFor(s, ME).deltas[ME] ?? 0;
    const shaken = settlementFor({ ...s, shakes: [1, 0] }, ME).deltas[ME] ?? 0;
    expect(shaken).toBe(plain * 2);
  });
});

describe("흔들기 조사의 두 상대: 중수는 내가 보인 달을 안전하다고 보고, 드러난 달을 노리는 상대는 그 달을 피한다", () => {
  // 5월 넉 장: 상대 손에 피 한 장, 내 손에 흔들어 보인 두 장, 남은 한 장은 내가 먹었다. 상대 손의 다른 카드는 10월 피
  const fives = HWATU_DECK.filter((c) => c.month === 5).map((c) => c.id);
  const fivePi = fives.find((id) => cardOf(id).kind === "pi") as string;
  const [shownA, shownB, eaten] = fives.filter((id) => id !== fivePi);
  const tenPi = HWATU_DECK.find((c) => c.month === 10 && c.kind === "pi")
    ?.id as string;
  const s = {
    ...createGostopScenario({
      rules: RULES,
      hands: [
        [shownA as string, shownB as string, "12g"],
        [fivePi, tenPi],
      ],
      floor: ["01g", "03g"],
      deck: ["02p", "04p", "06p", "07p"],
      captured: [[eaten as string], []],
      turn: OPP,
    }),
    revealed: [[shownA as string, shownB as string], []],
  };
  const view = viewOf(s, OPP);

  it("중수는 5월 남은 카드를 모두 「본 카드」로 세어 5월 피를 바닥에 둔다", () => {
    expect(greedyDecide(view, createRng(1))).toEqual({
      type: "play",
      card: fivePi,
    });
  });

  it("드러난 달을 노리는 상대는 5월 피를 두면 내가 먹는다고 보고 10월 피를 둔다", () => {
    expect(revealAwareDecide(view, createRng(1))).toEqual({
      type: "play",
      card: tenPi,
    });
  });
});

describe("흔들기·폭탄·뒤집기 조사 기록이 설명 글의 결론과 맞는다", () => {
  it("상대가 드러난 달을 노려도 흔들지 않거나 폭탄을 하지 않는 쪽이 뚜렷하게 나은 곳은 없고, 흔들기가 나은 곳은 줄어든다(글 「…그대로였고」)", () => {
    const { shake, bomb } = GO_RECORD.shakeAware;
    expect(shake.second).toBe(0);
    expect(bomb.second).toBe(0);
    expect(shake.first).toBeLessThan(GO_RECORD.shake.shake.first);
  });

  it("흔들지 않거나 폭탄을 하지 않는 쪽이 뚜렷하게 나은 곳은 없다(그래서 문제를 내면 정답이 늘 「한다」)", () => {
    expect(GO_RECORD.shake.shake.second).toBe(0);
    expect(GO_RECORD.shake.bomb.second).toBe(0);
    expect(GO_RECORD.shake.shake.first).toBeGreaterThan(0);
    expect(GO_RECORD.shake.bomb.first).toBeGreaterThan(0);
  });

  it("짝이 맞는 카드가 있으면 카드를 내는 쪽이, 없으면 더미만 뒤집는 쪽이 뚜렷하게 나은 곳이 더 많다", () => {
    const { canTake, noTake } = GO_RECORD.flip;
    expect(canTake.second).toBeGreaterThan(canTake.first);
    expect(noTake.first).toBeGreaterThan(noTake.second);
  });

  it("「가장 나은 카드」는 고르는 판과 재는 판을 나눈다: 고른 카드를 남은 절반으로 잰다", () => {
    // 앞 절반에서 1등인 수가 뒤 절반에서는 다른 수보다 못하면, 뒤 절반 값으로 잰 차이가 나온다(같은 판으로 재면 앞 절반 1등이 이긴다)
    const one = [0, 0, 0, 0];
    const lucky = [10, 10, -10, -10];
    const steady = [1, 1, 1, 1];
    const g = vsBest(one, [lucky, steady]);
    expect(g.diff).toBe(10);
  });
});

describe("고·스톱 판정 규칙과 굴려 보기가 맞는 정도(설명 글의 어림 규칙 근거)", () => {
  const { byRule, byOpp } = GO_RECORD.agreement;
  it("손패가 없으면 굴려 본 모든 장면에서 스톱이 낫거나 같다", () => {
    expect(byRule.noHand.stop).toBeGreaterThan(0);
    expect(byRule.noHand.go).toBe(0);
  });

  it("상대가 가까우면 스톱이 나은 장면이 고가 나은 장면보다 많지만 고가 나은 장면도 있다(글이 「나은 때가 많아요」로 쓴다)", () => {
    expect(byRule.near.stop).toBeGreaterThan(byRule.near.go * 2);
    expect(byRule.near.go).toBeGreaterThan(0);
  });

  it("지금 스톱하면 상대가 박을 쓰는 판은 고가 나은 장면이 더 많다(그래서 박 받기는 개념에서 빼고 단서로만 말한다)", () => {
    expect(byRule.bak.go).toBeGreaterThan(byRule.bak.stop);
  });

  // 「뚜렷이 많다」: 차이가 뚜렷한 장면(스톱이 나음 + 고가 나음) 가운데 한쪽이 이 몫 이상. 그보다 작으면 「거의 반반」
  const CLEAR_SHARE = 0.6;
  const stopShare = (t: { stop: number; go: number }) =>
    t.stop / (t.stop + t.go);
  const at = (n: number) => byOpp[String(n)] ?? { stop: 0, go: 0 };

  it("상대 3점(기준까지 4점)부터 「가깝다」: 상대 3점·4점은 스톱이 나은 장면이 뚜렷이(60% 이상) 많다", () => {
    expect(goThreshold(RULES) - GO_NEAR).toBe(3);
    expect(stopShare(at(3))).toBeGreaterThanOrEqual(CLEAR_SHARE);
    expect(stopShare(at(4))).toBeGreaterThanOrEqual(CLEAR_SHARE);
  });

  it("상대 2점은 거의 반반(스톱 몫이 40% 이상 60% 미만)이라 「가깝다」에 넣지 않는다", () => {
    expect(stopShare(at(2))).toBeGreaterThanOrEqual(1 - CLEAR_SHARE);
    expect(stopShare(at(2))).toBeLessThan(CLEAR_SHARE);
  });

  it("상대 0점은 고가 나은 장면이 더 많다", () => {
    expect(at(0).go).toBeGreaterThan(at(0).stop);
  });

  // 「남은 차례」도 같은 잣대: 상대가 멀고 박이 없는 장면을 내 손패 장수로 나눠, 거꾸로(스톱이 더 많은) 칸이 없는지 본다
  const goShare = (t: { stop: number; go: number }) => 1 - stopShare(t);
  const { byHand } = GO_RECORD.agreement;

  it("상대가 멀면 손패 둘·셋 이상은 고가 나은 장면이 뚜렷이(60% 이상) 많다", () => {
    expect(goShare(byHand["2"])).toBeGreaterThanOrEqual(CLEAR_SHARE);
    expect(goShare(byHand["3+"])).toBeGreaterThanOrEqual(CLEAR_SHARE);
  });

  it("손패 하나는 거꾸로는 아니지만 거의 반반이다(글이 「거의 반반이었어요」로 쓴다)", () => {
    expect(byHand["1"].go).toBeGreaterThanOrEqual(byHand["1"].stop);
    expect(goShare(byHand["1"])).toBeLessThan(CLEAR_SHARE);
    const text = LESSONS.flatMap((l) =>
      l.steps.flatMap((s) => (s.kind === "explain" ? s.body : [])),
    ).join("\n");
    expect(text).toContain(
      "손패가 하나만 남았을 때는 고와 스톱이 거의 반반이었어요.",
    );
  });
});

/* ---------- 그림과 물음 ---------- */

describe("질문이 말하는 장면은 그림과 맞는다", () => {
  it("그림: 내 손패·바닥·내 먹은 패·상대 먹은 패 네 줄, 그림 위에 「맞고」, 보기는 고·스톱", () => {
    for (const { step: st, data } of QUIZZES) {
      const { scene } = data.problem;
      const rows = st.scene?.rows ?? [];
      expect(st.scene?.caption).toBe(CAPTION);
      expect(rows.map((r) => r.label)).toEqual(Object.values(ROW_NAMES));
      expect(rows.map((r) => r.cards.map((c) => c.id))).toEqual([
        scene.hand,
        scene.floor,
        scene.captured[ME],
        scene.captured[OPP],
      ]);
      expect(st.options).toEqual(GO_OPTIONS);
      expect(st.options[st.answer]).toBe(
        data.problem.answer === "go" ? "고" : "스톱",
      );
      expect(st.ordered).toBeUndefined();
    }
  });

  it("물음은 판단거리(남은 차례·상대 점수·박)를 먼저 말하지 않고, 판 흐름(흔들기·폭탄·뻑 없음)과 고를 부른 수를 밝힌다", () => {
    for (const { name, step: st, data } of QUIZZES) {
      expect(st.question, name).not.toMatch(
        /박|피|광|점수가 [^기]|차례|멀|가까/,
      );
      expect(st.question).toContain("흔들기·폭탄·뻑은 없었어요");
      if (data.problem.scene.goCount > 0)
        expect(st.question).toMatch(/고를 \*\*\d+번\*\* 불렀고/);
      else expect(st.question).toContain("아직 아무도 고를 부르지 않았어요");
    }
  });

  it("그림 속 글(줄 이름·인원)에 숫자·정답 보기가 없다", () => {
    for (const { step: st } of QUIZZES) {
      const text = [
        st.scene?.caption ?? "",
        ...(st.scene?.rows ?? []).map((r) => r.label ?? ""),
      ].join(" ");
      expect(text).not.toMatch(/\d/);
      // 보기 「고」는 「맞고」 안에 글자로 들 뿐이라 낱말로 본다
      expect(text.split(" ")).not.toContain(st.options[st.answer]);
      expect(text).not.toContain("스톱");
    }
  });
});

/* ---------- 아무 차례로 시작 ---------- */

/** 개념마다 그 개념을 가르치는 설명 글 */
const TAUGHT_BY: Record<GoConcept, RegExp> = {
  turns: /손패가 한 장이라도 남았으면 손패 장수만큼 더 낼 기회가 있어요/,
  threat: /고를 부른 뒤 상대가 먼저 점수를 내기 쉬워요/,
};

describe("단원은 아무 차례로 시작할 수 있다", () => {
  const explainText = (lesson: (typeof LESSONS)[number]) =>
    lesson.steps
      .flatMap((s) => (s.kind === "explain" ? s.body : []))
      .join("\n");

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 문제가 기대는 개념과 규칙(나가리·고박·박)이 같은 단원 설명 쪽에 있다",
    (_name, { lesson, data }) => {
      const text = explainText(lesson);
      expect(text).toMatch(TAUGHT_BY[data.problem.concept]);
      expect(text).toMatch(/\*\*나가리\*\*/);
      expect(text).toMatch(/\*\*고박\*\*/);
      expect(text).toMatch(/\*\*피박\*\*.*\*\*광박\*\*.*\*\*멍박\*\*/);
    },
  );

  it("두 단원 모두 쳐 본 방법(못 본 카드는 고르게 섞는다, 「중수」처럼 친다)을 밝힌다", () => {
    for (const lesson of LESSONS) {
      const text = explainText(lesson);
      expect(text).toMatch(/고르게 섞어 채운 판/);
      expect(text).toMatch(/「중수」처럼 판 끝까지 쳐/);
    }
  });
});

describe("글", () => {
  it("설명·물음·해설 글은 해요체 마침표·물음표 문장이다", () => {
    const texts = LESSONS.flatMap((l) =>
      l.steps.flatMap((s) =>
        s.kind === "explain" ? s.body : [s.question, s.explain],
      ),
    );
    expect(toneProblems(texts)).toEqual([]);
  });

  it("단원 id와 배우기 목록 자리: 남은 패 세기·확률 뒤, 고급 판단 두 단원", () => {
    expect(LESSONS.map((l) => l.id)).toEqual(["judge-shake", "judge-go"]);
    expect(LESSONS.map((l) => l.title)).toEqual([
      "흔들기·폭탄 할까",
      "고 할까 스톱할까",
    ]);
    const ids = GOSTOP_LESSONS.map((l) => l.id);
    expect(
      ids.slice(ids.indexOf("count-odds") + 1, ids.indexOf("judge-go") + 1),
    ).toEqual(["judge-shake", "judge-go"]);
  });
});
