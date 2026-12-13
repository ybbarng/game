// 고스톱 「복기」 단원(review-lessons.ts)의 기록·정답·숫자·장면을 확인한다. 민화투 복기 시험과 같은 틀이다.
// 정답은 컴퓨터 비교(bench 기록 review-bench.json)로 정했다. 무거운 굴려 보기는 bench(review.strength.ts)가 다시 재고, 여기서는
// 기록이 지금 소스로 만든 것인지(지문), 기록의 굴려 보기 결과가 기준을 넘는지, 고수 컴퓨터가 그 나쁜 수를 내지 않는지, 문제마다
// 가르치는 개념 하나만 모르는 판정은 다른 보기를 가장 나쁘다고 보는지(고정 규칙 1절) 본다.

import { createRng } from "@game/core/rng";
import { gostopExpertBot, greedyValue, tableOf } from "@game/gostop-ai";
import { viewOf } from "@game/gostop-engine";
import { cardOf } from "@game/hwatu";
import { describe, expect, it } from "vitest";

import { TAGS } from "@/hwatu/learn/card-quiz";
import { groupFaults, lessonSlots } from "@/hwatu/learn/strategy-select-suite";
import { toneProblems } from "@/study/tone";

import { explainGostop } from "../kit";
import { GOSTOP_LESSONS } from "../tutorial";
import { VERDICT_STEPS } from "../verdict";
import { ME } from "./count-quiz";
import { reviewSourceCount, reviewSourceHash } from "./review-hash-suite";
import {
  REVIEW_RECORD,
  REVIEW_STEP_FACTS,
  REVIEW_STEP_PROBLEM,
  type ReviewFact,
  reviewLesson,
} from "./review-lessons";
import {
  badWith,
  FULL,
  knowingWithout,
  NONE,
  REVIEW_CONCEPTS,
  REVIEW_MARGIN,
  reviewShortcutHits,
  reviewSplitting,
  takenBy,
} from "./review-quiz";
import {
  expertAvoids,
  REVIEW_SELECT,
  reviewOptionsOk,
  reviewPasses,
  reviewSelector,
} from "./review-select-suite";
import { strategyPicture } from "./strategy-lessons";
import { worldOf } from "./strategy-rollout-suite";
import { PICK_MARGIN, sceneProblems } from "./strategy-select-suite";

const LESSON = reviewLesson();
const PROBLEMS = REVIEW_RECORD.problems;
const QUIZZES = LESSON.steps.flatMap((s) => {
  if (s.kind !== "quiz") return [];
  const data = REVIEW_STEP_PROBLEM.get(s);
  if (!data) throw new Error("판정 자료가 없는 퀴즈");
  return [{ step: s, data }];
});
const CASES = PROBLEMS.map((p, i) => [`${i}번 ${p.concept}`, p] as const);

describe("bench 기록", () => {
  it("기록은 지금 소스로 만든 것이다(다르면 review.strength.ts를 UPDATE=1로 다시 돌려 기록을 바꾼다)", () => {
    expect(reviewSourceCount()).toBeGreaterThanOrEqual(25);
    expect(REVIEW_RECORD.source).toBe(reviewSourceHash());
  });

  it("문제는 모두 단원에 쓰이고, 개념마다 정한 수만큼 있다", () => {
    expect(QUIZZES.map((q) => q.data.problem)).toEqual(PROBLEMS);
    for (const c of REVIEW_CONCEPTS)
      expect(PROBLEMS.filter((p) => p.concept === c)).toHaveLength(
        REVIEW_SELECT.perConcept[c],
      );
  });

  it("「약 카드를 바닥에 두는 보기」 지름길(정답이 늘 약 카드를 내려놓는 수라 가장 쉬운 겉모습)도 단원 여섯의 3분의 2 넘게 맞히지 못한다", () => {
    const hits = reviewShortcutHits(
      PROBLEMS.map((p) => ({ options: p.options, at: p.at, scene: p.scene })),
    );
    expect(hits.get("약 카드를 바닥에 두는 보기")).toBeLessThan(
      (PROBLEMS.length * 2) / 3,
    );
    expect([...hits.values()].every((h) => h < (PROBLEMS.length * 2) / 3)).toBe(
      true,
    );
  });

  it("판정 가름 폭은 기본 전략 장면 고르기와 같다", () => {
    expect(REVIEW_MARGIN).toBe(PICK_MARGIN);
  });
});

describe("장면 고르기 기준", () => {
  it.each(CASES)("%s: 실제 판에서 나올 수 있는 장면이다", (_n, p) => {
    expect(sceneProblems(p.scene)).toEqual([]);
  });

  it.each(CASES)(
    "%s: 보기 꼴(셋, 정답은 바닥에 놓는 수)과 굴려 보기 기준(정답이 평균 꼴찌, 다른 보기가 기준 넘게 높다)",
    (_n, p) => {
      expect(reviewOptionsOk(p.scene, p.options)).toBe(true);
      expect(takenBy(p.scene, p.options[0] as never)).toEqual([]);
      expect(reviewPasses(p.comparison as never, p.options)).toBe(true);
    },
  );

  it.each(CASES)(
    "%s: 고수 컴퓨터는 씨앗 1~21 모두에서 그 나쁜 수를 내지 않는다",
    (_n, p) => {
      expect(expertAvoids(p.scene, p.options[0] as never)).toBe(true);
    },
  );
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(CASES)(
    "%s: 모든 개념을 아는 판정은 정답을, 그 개념만 모르는 판정은 다른 보기를, 다른 개념만 모르는 판정은 정답을 가장 나쁘다고 본다",
    (_n, p) => {
      expect(badWith(p.scene, p.options, FULL)).toBe(0);
      expect(badWith(p.scene, p.options, knowingWithout(p.concept))).not.toBe(
        0,
      );
      for (const c of REVIEW_CONCEPTS.filter((x) => x !== p.concept))
        expect(badWith(p.scene, p.options, knowingWithout(c)), c).toBe(0);
      expect(reviewSplitting(p.scene, p.options)).toEqual([p.concept]);
    },
  );

  it("개념을 모두 모르는 판정은 단원 문제의 반 넘게 틀린다", () => {
    const right = PROBLEMS.filter(
      (p) => badWith(p.scene, p.options, NONE) === 0,
    );
    expect(right.length).toBeLessThan(PROBLEMS.length / 2);
  });

  it("묶음 검사(화투 공용 groupFaults)와 정답 화면 자리에 걸리는 곳이 없다", () => {
    const sel = reviewSelector(REVIEW_SELECT);
    expect(groupFaults(PROBLEMS, sel)).toEqual([]);
    expect(
      lessonSlots(
        "review",
        PROBLEMS.map((p) => ({
          options: p.options,
          scene: p.scene,
          concept: p.concept,
        })),
        sel,
      ),
    ).toEqual(PROBLEMS.map((p) => p.at));
  });
});

/* ---------- 숫자 ---------- */

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진·기록으로 다시 센다", () => {
  const facts = LESSON.steps.flatMap((s) => REVIEW_STEP_FACTS.get(s) ?? []);

  it("해설 평가 경계는 다시 보기 해설이 쓰는 값이다(해설 함수로 경계 바로 위아래를 재어 본다)", () => {
    for (const f of facts) {
      if (f.kind === "verdictStep")
        expect(f.shown).toBe(`${VERDICT_STEPS[f.step]}점`);
      if (f.kind === "threshold") expect(f.shown).toBe("7점");
    }
    // 해설 함수가 이 경계로 평가하는지: 기록 장면의 보기마다, 해설과 같은 씨앗(걸음 번호 0 + 1)으로 고수를 돌려 어림 값
    // 차이를 내고 경계로 나눈 평가가 해설의 평가와 같다
    let seen = 0;
    for (const p of PROBLEMS) {
      const state = worldOf(p.scene, createRng(1));
      const view = viewOf(state, ME);
      const t = tableOf(view, true);
      const expert = gostopExpertBot.decide(view, createRng(1));
      for (const o of p.options) {
        const action = { type: "play" as const, card: o.card };
        const said = explainGostop(
          state,
          { seat: ME, action },
          null,
          0,
          (s) => `${s}`,
        );
        if (JSON.stringify(expert) === JSON.stringify(action)) {
          expect(said.verdict).toBe("good");
          continue;
        }
        const loss =
          greedyValue(view, t, expert) - greedyValue(view, t, action);
        const want =
          loss <= VERDICT_STEPS.fine
            ? "fine"
            : loss <= VERDICT_STEPS.slip
              ? "slip"
              : "bad";
        expect(said.verdict).toBe(want);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it.each(
    facts
      .filter((f) => f.kind === "above")
      .map((f, i) => [`${i} ${f.shown}`, f] as const),
  )("평균 차이 %s는 기록에서 센 값이다", (_n, f) => {
    if (f.kind !== "above") throw new Error("평균 차이가 아니다");
    const p = PROBLEMS[f.problem];
    if (!p) throw new Error("문제가 없다");
    const o = p.options[f.option];
    const i = p.comparison.stats.findIndex(
      (s) => s.move.card === o?.card && s.move.take === o?.take,
    );
    const worst = p.comparison.stats[p.comparison.worst]?.mean ?? 0;
    const diff = (p.comparison.stats[i]?.mean ?? 0) - worst;
    expect(f.shown).toBe(`${(Math.round(diff * 10) / 10).toFixed(1)}점`);
    expect(Number(f.shown.replace("점", ""))).toBeGreaterThan(0.5);
  });

  it("근거 항목이 채운 자리를 지우면 숫자도 수 낱말도 남지 않는다", () => {
    for (const st of LESSON.steps) {
      let rest =
        st.kind === "explain"
          ? [st.title, ...st.body].join("\n")
          : [st.question, st.explain].join("\n");
      for (const f of REVIEW_STEP_FACTS.get(st) ?? [])
        rest = rest.replace(`**${(f as ReviewFact).shown}**`, "");
      expect(rest, rest).not.toMatch(/\d/);
      expect(rest, rest).not.toMatch(
        /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|배)(?![가-힣])/,
      );
    }
  });
});

/* ---------- 그림과 물음 ---------- */

describe("질문이 말하는 장면은 그림과 맞는다", () => {
  it("그림은 기본 전략과 같은 네 줄이고 보기 카드에만 가·나·다가 붙는다. 정답은 기록 자리에 있다", () => {
    for (const { step: st, data } of QUIZZES) {
      const shown = data.order.map((i) => data.problem.options[i] as never);
      expect(st.scene).toEqual(strategyPicture(data.problem.scene, shown));
      expect(st.options).toEqual(data.order.map((_, k) => TAGS[k]));
      expect(data.order[st.answer]).toBe(0);
      expect(st.answer).toBe(data.problem.at);
    }
  });

  it("물음은 판단거리(약·내주기·광·피)를 말하지 않고 판 흐름을 밝힌다", () => {
    for (const { step: st } of QUIZZES) {
      expect(st.question).not.toMatch(/약|내주|광|피|막/);
      expect(st.question).toContain("흔들기·폭탄·뻑도 없었어요");
    }
  });

  it("풀이가 짚는 정답 카드는 상대가 모으는 약 카드이거나 광이다", () => {
    for (const { step: st, data } of QUIZZES) {
      const card = cardOf(data.problem.options[0]?.card ?? "");
      expect(st.explain).toMatch(
        card.kind === "gwang"
          ? /광이라, 바닥에 두면/
          : /상대가 모으는 .+ 카드라/,
      );
    }
  });
});

describe("글", () => {
  it("설명·물음·해설 글은 해요체 마침표·물음표 문장이다", () => {
    const texts = LESSON.steps.flatMap((s) =>
      s.kind === "explain" ? s.body : [s.question, s.explain],
    );
    expect(toneProblems(texts)).toEqual([]);
  });

  it("단원은 정해 둔 판을 쳐 보는 방법과 내주지 않기, 해설 평가 셋을 같은 단원 설명 쪽에 둔다", () => {
    const text = LESSON.steps
      .flatMap((s) => (s.kind === "explain" ? s.body : []))
      .join("\n");
    expect(text).toMatch(/\*\*내주지 않기\*\*/);
    expect(text).toMatch(/고르게 섞여 있다고 보고/);
    expect(text).toMatch(
      /\*\*괜찮은 수\*\*.*\*\*아쉬운 수\*\*.*\*\*나쁜 수\*\*/s,
    );
  });

  it("단원 자리: 배우기 목록 맨 끝", () => {
    expect(GOSTOP_LESSONS.at(-1)?.id).toBe("review");
  });
});
