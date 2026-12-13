// 고스톱 「점수 세기」 세 단원(score-lessons.ts)의 정답·숫자·장면을 엔진 `scoreCaptured`로 다시 확인하고,
// 문제마다 가르치는 개념 하나만 모르는 셈으로는 정답이 나오지 않는지 본다(고정 규칙 1절 「문제는 그 개념 때문에 풀린다」).
import {
  GUKJIN,
  MATGO_RULES,
  type ScoreBreakdown,
  scoreCaptured,
} from "@game/gostop-engine";
import {
  CHEONGDAN,
  CHODAN,
  cardOf,
  GODORI,
  HONGDAN,
  HWATU_DECK,
} from "@game/hwatu";
import { describe, expect, it } from "vitest";

import { boardProblems, gostopMovable } from "@/hwatu/learn/realism";
import { toneProblems } from "@/study/tone";

import { DEFAULT_GUKJIN, GUKJIN_INFO, useGostopSettings } from "../settings";
import { GOSTOP_LESSONS } from "../tutorial";
import {
  SCORE_STEP_FACTS,
  SCORE_STEP_QUIZ,
  scoreLessons,
} from "./score-lessons";
import {
  DEFAULT_GUKJIN_LABEL,
  FULL,
  fittingScores,
  KINDS,
  type Kind,
  knowingWithout,
  SCORE_CONCEPTS,
  type ScoreConcept,
  type ScoreFact,
  scoreAnswer,
  scoreAsPi,
  scoreWith,
  toldScore,
} from "./score-quiz";

const LESSONS = scoreLessons();
const QUIZZES = LESSONS.flatMap((lesson) =>
  lesson.steps.flatMap((step, i) => {
    if (step.kind !== "quiz") return [];
    const data = SCORE_STEP_QUIZ.get(step);
    if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${lesson.id} ${i}`);
    return [{ lesson, step, data, name: `${lesson.id} ${i + 1}쪽` }];
  }),
);

/** 엔진, 이 사이트 기본 설정(국진 「유리하게」) */
const engine = (cards: readonly string[]): ScoreBreakdown =>
  scoreCaptured(cards, "best");
const answerOf = (q: (typeof QUIZZES)[number]) =>
  engine(q.data.ask.cards)[q.data.ask.part];

/* ---------- 카드 자료 글자로 따로 고르기(단원 코드의 묶음 함수를 쓰지 않는다) ---------- */

const LETTER: Record<Kind, RegExp> = {
  gwang: /g$/,
  animal: /a$/,
  ribbon: /r$/,
  pi: /[pq]$/,
};
/** 비광·국진·쌍피를 뺀 그 갈래 카드(덱 차례) */
const plain = (kind: Kind) =>
  HWATU_DECK.map((c) => c.id).filter(
    (id) => LETTER[kind].test(id) && id !== "12g" && id !== "09a",
  );
/** 장수: 쌍피(d)는 두 장 */
const countOf = (cards: readonly string[], kind: Kind) =>
  cards.reduce(
    (n, id) =>
      n +
      (LETTER[kind].test(id) && id !== "09a"
        ? 1
        : kind === "pi" && id.endsWith("d")
          ? 2
          : 0),
    0,
  );
const startOf = (kind: Kind) => {
  const all = plain(kind);
  for (let n = 1; n <= all.length; n++)
    if (engine(all.slice(0, n))[kind] > 0) return n;
  throw new Error(`${kind} 점수가 나지 않는다`);
};
const monthText = (ids: readonly string[]) =>
  `${[...new Set(ids.map((id) => cardOf(id).month))].sort((a, b) => a - b).join("·")}월`;
const MONTH_SETS = {
  godori: GODORI,
  hongdan: HONGDAN,
  cheongdan: CHEONGDAN,
  chodan: CHODAN,
  bitti: ["12r"],
  gukjin: ["09a"],
  bigwang: ["12g"],
  // 고도리가 아닌, 새가 그려진 카드: 학(1월 광)·봉황(11월 광)·제비(12월 열끗)
  otherBirds: ["01g", "11g", "12a"],
} as const;

/** 국진을 쌍피로 셀 때: 국진 대신 쌍피 한 장을 넣고 「열끗만」으로 센다(단원 코드와 다른 길) */
function asPi(cards: readonly string[]): number {
  const free = ["11d", "12d"].find((id) => !cards.includes(id));
  if (!free) throw new Error("쌍피 둘이 모두 든 장면");
  return scoreCaptured([...cards.filter((id) => id !== GUKJIN), free], "animal")
    .total;
}

/** 근거 항목의 대상을 따로 세어 보일 값과 같은 꼴로 적는다 */
function computed(fact: ScoreFact): string {
  switch (fact.kind) {
    case "start":
      return `${startOf(fact.part)}장`;
    case "rule":
      return `${countOf(fact.sample, fact.part)}장 ${engine(fact.sample)[fact.part]}점`;
    case "step": {
      const all = plain(fact.part);
      const n = startOf(fact.part);
      return `${engine(all.slice(0, n + 1))[fact.part] - engine(all.slice(0, n))[fact.part]}점`;
    }
    case "ssang":
      return `${engine(["12d"]).counts.pi}장`;
    case "yak":
      return `${engine(MONTH_SETS[fact.yak])[fact.yak]}점`;
    case "months":
      return monthText(MONTH_SETS[fact.set]);
    case "tally": {
      const b = engine(fact.cards);
      return `${b.counts[fact.part]}장 ${b[fact.part]}점`;
    }
    case "yakDone":
      return `${engine(fact.cards)[fact.yak]}점`;
    case "total":
      return `${engine(fact.cards).total}점`;
    case "gukjinAs":
      return `${fact.as === "pi" ? asPi(fact.cards) : scoreCaptured(fact.cards, "animal").total}점`;
    case "gukjinPick":
      return engine(fact.cards).gukjinAsPi ? "쌍피" : "열끗";
    case "piParts": {
      // 카드 글자로 따로 센다: p·q는 한 장, d는 두 장, 쌍피로 센 국진은 두 장
      const plainN = fact.cards.filter((id) => /[pq]$/.test(id)).length;
      const ssangN = fact.cards.filter((id) => id.endsWith("d")).length;
      const cup = engine(fact.cards).gukjinAsPi ? 2 : 0;
      return [
        `${plainN}장`,
        ssangN > 0 ? `${ssangN}장/${ssangN * 2}장` : "",
        cup > 0 ? `${cup}장` : "",
        `${plainN + ssangN * 2 + cup}장`,
      ].join(" ");
    }
    case "missing":
      return monthText(
        MONTH_SETS[fact.yak].filter((id) => !fact.cards.includes(id)),
      );
  }
}
const shownOf = (fact: ScoreFact) =>
  fact.kind === "rule" || fact.kind === "tally"
    ? `${fact.count} ${fact.shown}`
    : fact.kind === "piParts"
      ? [
          fact.plain,
          fact.ssang ? `${fact.ssang.count}/${fact.ssang.as}` : "",
          fact.cup ?? "",
          fact.shown,
        ].join(" ")
      : fact.shown;
const num = (s: string) => Number(s.replace(/\D/g, ""));

const stepTexts = (step: (typeof LESSONS)[number]["steps"][number]) =>
  step.kind === "explain"
    ? [step.title, ...step.body]
    : [step.question, step.explain];

/* ---------- 시험 ---------- */

describe("판정은 엔진과 같다", () => {
  it("모든 개념을 아는 셈은 엔진(국진 「유리하게」)과 같다: 문제 장면 모두와 고정 씨앗으로 뽑은 먹은 패 3천 묶음", () => {
    const sets = QUIZZES.map((q) => q.data.ask.cards);
    let seed = 20261209;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const ids = HWATU_DECK.map((c) => c.id);
    for (let i = 0; i < 3000; i++) {
      const size = 1 + Math.floor(next() * 24);
      sets.push(ids.filter(() => next() < size / ids.length));
    }
    for (const cards of sets) {
      const want = engine(cards);
      const got = scoreWith(cards, FULL);
      expect(got, cards.join(" ")).toEqual({
        gwang: want.gwang,
        animal: want.animal,
        ribbon: want.ribbon,
        pi: want.pi,
        godori: want.godori,
        hongdan: want.hongdan,
        cheongdan: want.cheongdan,
        chodan: want.chodan,
        total: want.total,
      });
    }
  });

  it("단원이 세는 국진 설정은 옵션 화면 기본값 「국진은 유리하게」(best)이고, 엔진 맞고 기본 규칙과도 같다", () => {
    expect(DEFAULT_GUKJIN).toBe("best");
    expect(useGostopSettings.getInitialState().gukjin).toBe(DEFAULT_GUKJIN);
    expect(MATGO_RULES.gukjin).toBe(DEFAULT_GUKJIN);
    expect(DEFAULT_GUKJIN_LABEL).toBe(
      GUKJIN_INFO.find((g) => g.value === DEFAULT_GUKJIN)?.label,
    );
    expect(DEFAULT_GUKJIN_LABEL).toBe("국진은 유리하게");
  });

  it("국진을 쌍피로 센 점수는 넣을 보통 피가 있을 때만 내고, 모자라면 멈춘다", () => {
    const plainPis = HWATU_DECK.map((c) => c.id).filter((id) =>
      /[pq]$/.test(id),
    );
    expect(plainPis).toHaveLength(22);
    // 보통 피 20장 + 국진: 남은 두 장으로 센다(피 22장 → 13점, 「열끗만」이면 피 20장 → 11점)
    expect(scoreAsPi([GUKJIN, ...plainPis.slice(0, 20)]).pi).toBe(13);
    expect(scoreCaptured([GUKJIN, ...plainPis.slice(0, 20)], "animal").pi).toBe(
      11,
    );
    expect(() => scoreAsPi([GUKJIN, ...plainPis.slice(0, 21)])).toThrow(
      "보통 피가 모자란다",
    );
  });

  it("규칙 배우기 「점수」 단원의 국진 설명도 두 설정을 옵션 화면 이름 그대로 밝힌다", () => {
    const body = GOSTOP_LESSONS.flatMap((l) =>
      l.id === "points"
        ? l.steps.flatMap((s) => (s.kind === "explain" ? s.body : []))
        : [],
    ).join("\n");
    for (const g of GUKJIN_INFO) expect(body).toContain(`「${g.label}」`);
  });
});

describe("정답은 엔진으로 센 하나다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 엔진 점수와 같은 보기는 단원 정답 하나뿐이다",
    (_name, q) => {
      expect(fittingScores(q.data, FULL)).toEqual([q.step.answer]);
      expect(scoreAnswer(q.data)).toBe(q.step.answer);
      expect(q.step.options[q.step.answer]).toBe(`${answerOf(q)}점`);
      expect(new Set(q.step.options).size).toBe(q.step.options.length);
    },
  );

  it("정답 자리가 한쪽으로 몰리지 않는다(어느 자리든 반을 넘지 않는다)", () => {
    for (let i = 0; i < 4; i++)
      expect(
        QUIZZES.filter((q) => q.step.answer === i).length,
      ).toBeLessThanOrEqual(QUIZZES.length / 2);
    // 같은 점수가 정답인 문제도 반을 넘지 않는다
    const values = QUIZZES.map((q) => answerOf(q));
    for (const v of new Set(values))
      expect(values.filter((x) => x === v).length).toBeLessThan(
        QUIZZES.length / 2,
      );
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(QUIZZES.map((q) => [q.name, q.data.concept, q] as const))(
    "%s(%s): 그 개념만 모르는 셈은 틀린 보기 하나를 고른다",
    (_name, concept, q) => {
      const picked = fittingScores(q.data, knowingWithout(concept));
      expect(picked).toHaveLength(1);
      expect(picked).not.toEqual([q.step.answer]);
    },
  );

  it("개념마다 문제가 있다", () => {
    const taught = new Set(QUIZZES.map((q) => q.data.concept));
    expect(SCORE_CONCEPTS.filter((c) => !taught.has(c))).toEqual([]);
  });

  /** 단원마다 중심 개념: 그 단원이 가르치는 셈 전부 */
  const CENTER: Record<string, ScoreConcept[]> = {
    "score-gwang": ["gwang-min", "bigwang", "gwang-four", "gwang-five"],
    "score-sets": ["five-start", "ten-start", "plus-one", "ssangpi"],
    "score-yak": [
      "godori",
      "godori-birds",
      "dan",
      "bitti",
      "overlap",
      "gukjin",
      "gukjin-once",
    ],
  };
  it.each(LESSONS.map((l) => [l.id, l] as const))(
    "%s: 단원의 중심 개념을 모르는 셈은 그 단원 문제의 반 넘게 틀린다",
    (id, lesson) => {
      const naive = knowingWithout(...(CENTER[id] ?? []));
      const mine = QUIZZES.filter((q) => q.lesson === lesson);
      const wrong = mine.filter(
        (q) => !fittingScores(q.data, naive).includes(q.step.answer),
      );
      expect(wrong.length).toBeGreaterThan(mine.length / 2);
    },
  );
});

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진으로 다시 센다", () => {
  const allFacts = LESSONS.flatMap((l) =>
    l.steps.flatMap((s) => SCORE_STEP_FACTS.get(s) ?? []),
  );

  it.each(allFacts.map((f) => [toldScore(f), f] as const))(
    "%s",
    (_told, fact) => {
      expect(computed(fact)).toBe(shownOf(fact));
    },
  );

  it("근거 항목이 채운 자리를 지우면 숫자도 장수 낱말도 남지 않는다", () => {
    for (const lesson of LESSONS) {
      expect(`${lesson.title} ${lesson.summary}`).not.toMatch(/\d/);
      for (const step of lesson.steps) {
        let rest = stepTexts(step).join("\n");
        for (const fact of SCORE_STEP_FACTS.get(step) ?? [])
          rest = rest.replace(toldScore(fact), "");
        expect(rest, rest).not.toMatch(/\d/);
        expect(rest, rest).not.toMatch(
          /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점)(?! 늘 때마다)/,
        );
      }
    }
  });

  it("풀이에 보인 숫자로 다시 셈해도 맞는다: 갈래·약 점수를 더하면 모두, 장수는 단원 규칙대로 점수가 된다", () => {
    for (const { lesson, step } of QUIZZES) {
      const facts = SCORE_STEP_FACTS.get(step) ?? [];
      const lessonFacts = lesson.steps.flatMap(
        (s) => SCORE_STEP_FACTS.get(s) ?? [],
      );
      const tallies = facts.filter((f) => f.kind === "tally");
      const yaks = facts.filter((f) => f.kind === "yakDone");
      const sum = [...tallies, ...yaks].reduce((n, f) => n + num(f.shown), 0);
      const totalFact = facts.find((f) => f.kind === "total");
      if (totalFact) expect(sum, step.explain).toBe(num(totalFact.shown));
      for (const t of tallies) {
        if (t.kind !== "tally") continue;
        const count = num(t.count);
        if (t.part === "gwang") {
          // 단원 글이 보인 광 규칙(장수와 비광)에서 찾는다
          const bi = t.cards.includes("12g");
          const rule = lessonFacts.find(
            (f) =>
              f.kind === "rule" &&
              f.part === "gwang" &&
              num(f.count) === count &&
              (count === 3 || count === 4
                ? f.sample.includes("12g") === bi
                : true),
          );
          const start = lessonFacts.find(
            (f) => f.kind === "start" && f.part === "gwang",
          );
          const want =
            rule?.kind === "rule"
              ? num(rule.shown)
              : start && count < num(start.shown)
                ? 0
                : Number.NaN;
          expect(num(t.shown), `${step.question} ${t.count}`).toBe(want);
          continue;
        }
        const start = lessonFacts.find(
          (f) => f.kind === "start" && f.part === t.part,
        );
        const at = lessonFacts.find(
          (f) => f.kind === "rule" && f.part === t.part,
        );
        const each = lessonFacts.find(
          (f) => f.kind === "step" && f.part === t.part,
        );
        if (!start || !at || !each)
          throw new Error(`${lesson.id}: ${t.part} 규칙 글이 없다`);
        const from = num(start.shown);
        const want =
          count < from ? 0 : num(at.shown) + (count - from) * num(each.shown);
        expect(num(t.shown), `${step.question} ${t.part}`).toBe(want);
      }
    }
  });

  it("피 나누기 풀이: 보통 피 + 쌍피(피 두 장씩) + 쌍피로 센 국진을 더하면 보인 피 장수이고, 쌍피나 쌍피로 센 국진이 있으면 늘 보인다", () => {
    let shown = 0;
    for (const { step, data } of QUIZZES) {
      const facts = SCORE_STEP_FACTS.get(step) ?? [];
      const parts = facts.find((f) => f.kind === "piParts");
      const pi = facts.find((f) => f.kind === "tally" && f.part === "pi");
      const needed =
        pi !== undefined &&
        (data.ask.cards.some((id) => id.endsWith("d")) ||
          engine(data.ask.cards).gukjinAsPi);
      expect(parts !== undefined, step.question).toBe(needed);
      if (parts?.kind !== "piParts" || pi?.kind !== "tally") continue;
      shown++;
      // 쌍피 몇 장이 피 몇 장인지는 「쌍피 한 장은 피 ○장」 규칙대로
      const ssang = parts.ssang ? num(parts.ssang.as) : 0;
      if (parts.ssang)
        expect(ssang).toBe(num(parts.ssang.count) * engine(["11d"]).counts.pi);
      expect(num(parts.plain) + ssang + (parts.cup ? num(parts.cup) : 0)).toBe(
        num(parts.shown),
      );
      expect(num(parts.shown)).toBe(num(pi.count));
    }
    expect(shown).toBeGreaterThan(0);
  });

  it("국진 풀이: 쌍피로 셀 때와 열끗으로 셀 때 가운데 더 큰 쪽(같으면 열끗)이 모두 더한 점수다", () => {
    for (const { step } of QUIZZES) {
      const facts = SCORE_STEP_FACTS.get(step) ?? [];
      const pi = facts.find((f) => f.kind === "gukjinAs" && f.as === "pi");
      const animal = facts.find(
        (f) => f.kind === "gukjinAs" && f.as === "animal",
      );
      const pick = facts.find((f) => f.kind === "gukjinPick");
      const all = facts.find((f) => f.kind === "total");
      if (!pi || !animal || !pick || !all) continue;
      const usePi = num(pi.shown) > num(animal.shown);
      expect(pick.shown).toBe(usePi ? "쌍피" : "열끗");
      expect(num(all.shown)).toBe(Math.max(num(pi.shown), num(animal.shown)));
    }
  });
});

describe("질문이 말하는 장면은 그림과 맞는다", () => {
  it("먹은 패는 화투 공용 판정을 지난다: 한 사람 먹은 패만 보이므로 다른 자리가 남은 카드를 먹어 달마다 짝을 맞출 수 있다", () => {
    // 고스톱은 피 받기로 피가 옮겨 가, 한 사람 먹은 패에서는 피가 아닌 카드가 어긋날 때만 걸린다
    const problems = Object.fromEntries(
      QUIZZES.map(
        (q) =>
          [
            q.name,
            boardProblems({
              captured: [q.data.ask.cards],
              movable: gostopMovable,
              partial: true,
            }),
          ] as const,
      ).filter(([, p]) => p.length > 0),
    );
    expect(problems).toEqual({});
  });

  it("그림의 카드는 문제의 먹은 패와 같고, 줄 이름은 그 카드의 갈래다(국진은 열끗 줄)", () => {
    const NAME: Record<Kind, string> = {
      gwang: "광",
      animal: "열끗",
      ribbon: "띠",
      pi: "피",
    };
    for (const { step, data } of QUIZZES) {
      const rows = step.scene?.rows ?? [];
      const shown = rows.flatMap((r) => r.cards.map((c) => c.id));
      expect([...shown].sort()).toEqual([...data.ask.cards].sort());
      for (const r of rows)
        for (const c of r.cards) expect(r.label).toBe(NAME[cardOf(c.id).kind]);
      // 장수는 그림에 적지 않는다(쌍피를 몇 장으로 세는지가 문제)
      expect(rows.map((r) => r.label)).toEqual(
        KINDS.filter((k) =>
          data.ask.cards.some((id) => cardOf(id).kind === k),
        ).map((k) => NAME[k]),
      );
    }
  });

  it("국진이 든 문제는 물음과 그림에 국진 설정을 밝히고, 국진이 없으면 밝히지 않는다", () => {
    for (const { step, data } of QUIZZES) {
      const has = data.ask.cards.includes(GUKJIN);
      expect(step.scene?.caption).toBe(has ? DEFAULT_GUKJIN_LABEL : undefined);
      expect(step.question.includes(`「${DEFAULT_GUKJIN_LABEL}」`)).toBe(has);
    }
  });

  it("국진 개념 문제는 설정에 따라 점수가 갈린다(「열끗만」으로 세면 정답이 아니다)", () => {
    for (const { data } of QUIZZES) {
      if (data.concept !== "gukjin") continue;
      expect(scoreCaptured(data.ask.cards, "animal").total).not.toBe(
        engine(data.ask.cards).total,
      );
    }
  });
});

/**
 * 개념마다 그 개념을 가르치는 설명 글. 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절)
 * 문제가 기대는 사실(그 개념을 모르면 답이 바뀌는 개념 모두)은 그 단원의 설명 쪽에 있어야 한다
 */
const TAUGHT_BY: Record<ScoreConcept, RegExp> = {
  "gwang-min": /광은 \*\*3장\*\*부터 점수가 생겨요/,
  bigwang: /비광이 섞인 광 \*\*3장\*\*이면 \*\*2점\*\*/,
  "gwang-four": /비광이 섞인 광 \*\*4장\*\*이면 \*\*4점\*\*/,
  "gwang-five": /광 \*\*5장\*\*이면 \*\*15점\*\*/,
  "five-start":
    /열끗은 \*\*5장\*\*부터 점수가 생겨요[\s\S]*띠는 \*\*5장\*\*부터 점수가 생겨요/,
  "ten-start": /피는 \*\*10장\*\*부터 점수가 생겨요/,
  "plus-one": /한 장 늘 때마다 \*\*1점\*\*씩 올라요/,
  ssangpi: /쌍피 한 장은 피 \*\*2장\*\*으로 세요/,
  godori:
    /고도리 카드는 \*\*2·4·8월\*\* 새예요\. 모두 모으면 고도리 \*\*5점\*\*/,
  "godori-birds":
    /새가 그려진 다른 카드는 \*\*1·11·12월\*\*이에요\. 이 카드들은 고도리가 아니에요/,
  dan: /한 단의 띠를 모두 모으면 홍단 \*\*3점\*\*, 청단 \*\*3점\*\*, 초단 \*\*3점\*\*/,
  bitti:
    /\*\*비띠\*\*도 글씨 없는 붉은 끈이라 초단과 닮았지만 어느 단에도 들지 않아요\. 비띠 카드는 \*\*12월\*\*/,
  overlap: /약을 이룬 카드도 카드 수에 그대로 들어요/,
  gukjin:
    /기본 설정 「국진은 유리하게」에서는 열끗으로 셀 때와 쌍피로 셀 때 가운데 모두 더한 점수가 더 많은 쪽으로 국진을 세요/,
  "gukjin-once": /한쪽으로만 세요/,
};

describe("단원은 아무 차례로 시작할 수 있다", () => {
  const explainText = (lesson: (typeof LESSONS)[number]) =>
    lesson.steps
      .flatMap((s) => (s.kind === "explain" ? s.body : []))
      .join("\n");

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 모르면 답이 바뀌는 개념은 모두 같은 단원 설명 쪽에 있다",
    (_name, { lesson, data, step }) => {
      const needed = SCORE_CONCEPTS.filter(
        (c) => !fittingScores(data, knowingWithout(c)).includes(step.answer),
      );
      expect(needed).toContain(data.concept);
      for (const c of needed)
        expect(explainText(lesson), c).toMatch(TAUGHT_BY[c]);
    },
  );
});

describe("글", () => {
  it("설명·물음·해설은 해요체 마침표·물음표 문장이다", () => {
    const texts = LESSONS.flatMap((l) =>
      l.steps.flatMap((s) =>
        s.kind === "explain" ? s.body : [s.question, s.explain],
      ),
    );
    expect(toneProblems(texts)).toEqual([]);
  });

  it("단원 id와 문제 수: 광 · 열끗·띠·피 · 약·국진", () => {
    expect(LESSONS.map((l) => l.id)).toEqual([
      "score-gwang",
      "score-sets",
      "score-yak",
    ]);
    expect(QUIZZES.length).toBeGreaterThanOrEqual(30);
  });
});
