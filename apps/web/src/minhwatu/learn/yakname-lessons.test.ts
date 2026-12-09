// 민화투 「약 알아보기」 단원(yakname-lessons.ts)의 정답·숫자·장면을 엔진으로 다시 확인하고,
// 문제마다 가르치는 개념 하나만 모르는 셈으로는 정답이 나오지 않는지, 같은 단원 다른 개념만 모르는 셈으로는 정답이 나오는지,
// 보기 겉모습만 보는 지름길로는 많이 맞히지 못하는지 본다(고정 규칙 1절 「문제는 그 개념 때문에 풀린다」).
import { cardOf, HWATU_DECK, monthOf } from "@game/hwatu";
import {
  DEAL_SIZES,
  STANDARD_RULES,
  scoreRound,
  YAK_CARDS,
  YAK_NAMES,
  type YakId,
  yaksOf,
} from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import { boardProblems } from "@/hwatu/learn/realism";
import { toneProblems } from "@/study/tone";
import { optionShortcutFaults } from "@/tutorial/option-shortcuts";

import { minhwatuLessons } from "../tutorial";
import { PLAYERS_LABEL } from "./turn-quiz";
import {
  BASIC_RULES,
  YAKNAME_LESSON_ID,
  YAKNAME_STEP_FACTS,
  YAKNAME_STEP_QUIZ,
  yakNameLessonOnce,
} from "./yakname-lessons";
import {
  engineAnswer,
  FULL,
  fittingOptions,
  knowingWithout,
  ME,
  NO_YAK,
  rulesFor,
  toldYakName,
  YAKNAME_CONCEPTS,
  type YakNameConcept,
  type YakNameFact,
  yakNameAnswer,
  yaksWith,
  yakText,
} from "./yakname-quiz";

const LESSON = yakNameLessonOnce();
const QUIZZES = LESSON.steps.flatMap((s, i) => {
  if (s.kind !== "quiz") return [];
  const data = YAKNAME_STEP_QUIZ.get(s);
  if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${i}`);
  return [{ step: s, data, name: `${i + 1}쪽 ${data.concept}` }];
});

/** 근거 항목의 값을 엔진 규칙·카드 자료로 따로 센다 */
function computed(fact: YakNameFact): string {
  switch (fact.kind) {
    case "value": {
      const rules = { ...STANDARD_RULES, saodong: true };
      const pile = [...YAK_CARDS[fact.yak]];
      const y = yaksOf(pile, rules).find((x) => x.id === fact.yak);
      return `${y?.value}점`;
    }
    case "months":
      return `${[...new Set(YAK_CARDS[fact.yak].map((id) => cardOf(id).month))].join("·")}월`;
    case "count":
      return `${YAK_CARDS[fact.yak].length}장`;
    case "receive": {
      const { scene } = fact.quiz;
      const scores = scoreRound(scene.captured, rulesFor(scene.players));
      return `${scores[ME]?.yakNet}점`;
    }
  }
}

/** 고정 씨앗으로 먹은 패를 뽑는다(달마다 짝으로, 약 모양이 자주 나오게 약 카드 달을 먼저) */
function randomPiles(count: number): string[][] {
  let seed = 20261210;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const out: string[][] = [];
  for (let n = 0; n < count; n++) {
    const pile: string[] = [];
    for (let m = 1; m <= 12; m++) {
      const cards = HWATU_DECK.filter((c) => c.month === m).map((c) => c.id);
      const r = next();
      if (r < 0.35) continue;
      // 띠가 든 짝을 자주, 가끔 넉 장 모두
      const ribbon = cards.find((id) => cardOf(id).kind === "ribbon");
      const other = cards.filter((id) => id !== ribbon);
      if (r > 0.85) pile.push(...cards);
      else if (ribbon && r > 0.45)
        pile.push(ribbon, other[Math.floor(next() * 3)] as string);
      else pile.push(cards[0] as string, cards[1] as string);
    }
    out.push(pile);
  }
  return out;
}

describe("판정은 엔진과 같다", () => {
  it("모든 개념을 아는 셈은 엔진 약 판정과 같다(문제 먹은 패와 고정 씨앗으로 뽑은 먹은 패 2천 개, 기본 약 여섯을 모두 지난다)", () => {
    const piles = [
      ...QUIZZES.flatMap((q) => (q.data.kind === "name" ? [q.data.pile] : [])),
      ...randomPiles(2000),
    ];
    const seen = new Set<string>();
    for (const pile of piles) {
      const engine = yaksOf(pile, rulesFor(3)).map((y) => y.id);
      expect(yaksWith(pile, 3, FULL)).toEqual(engine);
      for (const id of engine) seen.add(id);
    }
    expect([...seen].sort()).toEqual(
      ["biyak", "cheongdan", "chodan", "choyak", "hongdan", "pungyak"].sort(),
    );
  });
});

describe("정답은 엔진으로 센 하나다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 엔진 결과와 같은 보기는 단원 정답 하나뿐이다",
    (_name, q) => {
      expect(fittingOptions(q.data, FULL)).toEqual([q.step.answer]);
      expect(yakNameAnswer(q.data)).toBe(q.step.answer);
      expect(q.step.options[q.step.answer]).toBe(engineAnswer(q.data));
      expect(new Set(q.step.options).size).toBe(q.step.options.length);
    },
  );

  it("알아보기 정답은 엔진 약 판정을 그대로 보기 글로 옮긴 것이다", () => {
    for (const { step: st, data } of QUIZZES) {
      if (data.kind !== "name") continue;
      const ids = yaksOf(data.pile, { ...STANDARD_RULES, players: 3 }).map(
        (y) => y.id,
      );
      expect(st.options[st.answer]).toBe(
        ids.length === 0 ? NO_YAK : ids.map((id) => YAK_NAMES[id]).join("·"),
      );
    }
  });

  it("정답 자리와 정답 보기가 한쪽으로 몰리지 않는다(어느 것도 반을 넘지 않는다)", () => {
    for (let i = 0; i < 4; i++)
      expect(
        QUIZZES.filter((q) => q.step.answer === i).length,
        `${i}번 자리`,
      ).toBeLessThanOrEqual(QUIZZES.length / 2);
    const values = QUIZZES.map((q) => q.step.options[q.step.answer]);
    for (const v of new Set(values))
      expect(values.filter((x) => x === v).length, v).toBeLessThan(
        QUIZZES.length / 2,
      );
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 그 개념만 모르는 셈은 틀린 보기 하나를 고른다",
    (_name, q) => {
      const picked = fittingOptions(q.data, knowingWithout(q.data.concept));
      expect(picked).toHaveLength(1);
      expect(picked).not.toEqual([q.step.answer]);
    },
  );

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 같은 단원의 다른 개념 하나만 모르는 셈은 정답을 고른다",
    (_name, q) => {
      for (const c of YAKNAME_CONCEPTS)
        if (c !== q.data.concept)
          expect(
            fittingOptions(q.data, knowingWithout(c)),
            `${c}만 모름`,
          ).toEqual([q.step.answer]);
    },
  );

  it("개념마다 문제가 있다", () => {
    const taught = new Set(QUIZZES.map((q) => q.data.concept));
    expect(YAKNAME_CONCEPTS.filter((c) => !taught.has(c))).toEqual([]);
  });

  it("단원 개념을 모두 모르는 셈은 문제의 반 넘게 틀린다", () => {
    const naive = knowingWithout(...YAKNAME_CONCEPTS);
    const wrong = QUIZZES.filter(
      (q) => !fittingOptions(q.data, naive).includes(q.step.answer),
    );
    expect(wrong.length).toBeGreaterThan(QUIZZES.length / 2);
  });
});

describe("지름길: 보기 겉모습만 보는 풀이는 많이 맞히지 못한다", () => {
  /** 개념 묶음: 단원 전체와, 먹은 패에서 약을 알아보는 문제들 */
  const GROUPS: Record<string, readonly YakNameConcept[]> = {
    단원: YAKNAME_CONCEPTS,
    "약 알아보기": ["month-four", "ribbon-three", "chodan", "saodong"],
  };
  it.each(Object.entries(GROUPS))(
    "%s 묶음: 어느 지름길(보기 글·수·자리·글자 수로 빼고 고르기, 여럿이면 기대값)도 3분의 2에 못 미친다",
    (_name, concepts) => {
      const problems = QUIZZES.filter((q) =>
        concepts.includes(q.data.concept),
      ).map((q) => ({ options: q.step.options, answer: q.step.answer }));
      expect(problems.length).toBeGreaterThanOrEqual(6);
      expect(optionShortcutFaults(problems)).toEqual([]);
    },
  );

  it("약 이름 하나를 늘 고르거나 「약 없음」을 늘 빼는 풀이도 걸러진다(정답 약 이름이 고르다)", () => {
    const names = QUIZZES.flatMap((q) =>
      q.data.kind === "name" ? [q.step.options[q.step.answer]] : [],
    );
    for (const v of new Set(names))
      expect(names.filter((x) => x === v).length, v).toBeLessThanOrEqual(2);
    expect(names.filter((x) => x === NO_YAK)).toHaveLength(1);
  });
});

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진으로 다시 센다", () => {
  it("근거 항목의 값은 엔진·카드 자료로 따로 센 값이다", () => {
    let seen = 0;
    for (const st of LESSON.steps)
      for (const f of YAKNAME_STEP_FACTS.get(st) ?? []) {
        expect(f.shown, f.kind).toBe(computed(f));
        seen++;
      }
    expect(seen).toBeGreaterThanOrEqual(QUIZZES.length);
  });

  it("근거 항목이 채운 자리를 지우면 숫자도 수 낱말도 남지 않는다", () => {
    expect(`${LESSON.title} ${LESSON.summary}`).not.toMatch(/\d/);
    for (const st of LESSON.steps) {
      let rest =
        st.kind === "explain"
          ? [st.title, ...st.body].join("\n")
          : [st.question, st.explain].join("\n");
      for (const fact of YAKNAME_STEP_FACTS.get(st) ?? [])
        rest = rest.replace(toldYakName(fact), "");
      expect(rest, rest).not.toMatch(/\d/);
      expect(rest, rest).not.toMatch(
        /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|배)(?![가-힣])/,
      );
    }
  });

  it("받는 점수 풀이 마지막 값은 정답 보기다", () => {
    for (const { step: st, data } of QUIZZES) {
      if (data.kind !== "receive") continue;
      const last = (YAKNAME_STEP_FACTS.get(st) ?? []).at(-1);
      expect(last?.kind).toBe("receive");
      expect(last?.shown).toBe(st.options[st.answer]);
    }
  });
});

describe("실제 판에서 나올 수 있는 장면", () => {
  it("알아보기 먹은 패: 달마다 짝으로 먹었고(다른 사람이 나머지를 채울 수 있다), 달 수가 셋이서 둔 차례 × 2 이하다", () => {
    for (const { name, data } of QUIZZES) {
      if (data.kind !== "name") continue;
      expect(
        boardProblems({ captured: [data.pile], partial: true }),
        name,
      ).toEqual([]);
      for (let m = 1; m <= 12; m++)
        expect([0, 2, 4], `${name} ${m}월`).toContain(
          data.pile.filter((id) => monthOf(id) === m).length,
        );
      expect(new Set(data.pile.map(monthOf)).size, name).toBeLessThanOrEqual(
        2 * DEAL_SIZES[data.players].hand,
      );
    }
  });

  it("판정은 한 달 석 장인 먹은 패를 잡는다", () => {
    expect(
      boardProblems({ captured: [["05a", "05r", "05p"]], others: [] }),
    ).toContain("5월 먹은 패 3장");
  });

  it("받는 점수 판 끝 장면: 48장, 달마다 0·2·4장, 사람마다 달 수 ≤ 손패 × 2, 나만 그 약 하나를 이뤘다", () => {
    for (const { name, data } of QUIZZES) {
      if (data.kind !== "receive") continue;
      const { scene, yak } = data;
      expect(
        boardProblems({ captured: scene.captured, others: [] }),
        name,
      ).toEqual([]);
      for (const pile of scene.captured)
        expect(new Set(pile.map(monthOf)).size, name).toBeLessThanOrEqual(
          2 * DEAL_SIZES[scene.players].hand,
        );
      const rules = rulesFor(scene.players);
      expect(
        scene.captured.map((pile) => yaksOf(pile, rules).map((y) => y.id)),
        name,
      ).toEqual(
        scene.captured.map((_, seat) =>
          seat === ME ? [yak] : ([] as YakId[]),
        ),
      );
    }
  });
});

describe("질문이 말하는 장면은 그림과 맞는다", () => {
  it("알아보기: 그림은 내 먹은 패를 종류마다 한 줄씩 모두 보이고, 그림 위에 인원과 「기본 규칙」", () => {
    for (const { step: st, data } of QUIZZES) {
      if (data.kind !== "name") continue;
      const shown = (st.scene?.rows ?? []).flatMap((r) =>
        r.cards.map((c) => c.id),
      );
      expect([...shown].sort()).toEqual([...data.pile].sort());
      for (const r of st.scene?.rows ?? [])
        expect(
          r.cards.every(
            (c) =>
              ["광", "열끗", "띠", "피"].indexOf(r.label ?? "") ===
              ["gwang", "animal", "ribbon", "pi"].indexOf(cardOf(c.id).kind),
          ),
        ).toBe(true);
      expect(st.scene?.caption).toBe(
        `${PLAYERS_LABEL[data.players]} · ${BASIC_RULES}`,
      );
      expect(st.question).toContain("셋이서 하는");
      expect(st.question).toContain(BASIC_RULES);
    }
  });

  it("받는 점수: 물음이 인원·내가 이룬 약·다른 사람은 약이 없음을 말한다", () => {
    for (const { step: st, data } of QUIZZES) {
      if (data.kind !== "receive") continue;
      expect(st.question).toContain(
        `${PLAYERS_LABEL[data.scene.players]} 하는`,
      );
      expect(st.question).toContain(YAK_NAMES[data.yak]);
      expect(st.question).toContain("다른 사람은 약을 이루지 못했어요");
    }
  });

  it("그림 속 글(줄 이름·인원)에 숫자와 정답 보기가 없다", () => {
    for (const { step: st } of QUIZZES) {
      const text = [
        st.scene?.caption ?? "",
        ...(st.scene?.rows ?? []).map((r) => r.label ?? ""),
      ].join(" ");
      expect(text).not.toMatch(/\d/);
      expect(text).not.toContain(st.options[st.answer]);
    }
  });

  it("보기 글은 정해진 꼴이다: 약 이름(기본 약 일곱)이나 「약 없음」, 또는 점수", () => {
    const names = new Set([...Object.values(YAK_NAMES), NO_YAK]);
    for (const { step: st, data } of QUIZZES)
      for (const o of st.options)
        if (data.kind === "name") expect(names.has(o), o).toBe(true);
        else expect(o).toMatch(/^\d+점$/);
    expect(yakText([])).toBe(NO_YAK);
  });
});

/** 개념마다 그 개념을 가르치는 설명 글(단원은 아무 차례로 시작할 수 있다) */
const TAUGHT_BY: Record<YakNameConcept, RegExp> = {
  "month-four":
    /\*\*초약\*\*\(\*\*5월\*\* 난초\), \*\*풍약\*\*\(\*\*10월\*\* 단풍\), \*\*비약\*\*\(\*\*12월\*\* 비\)/,
  "ribbon-three":
    /\*\*홍단\*\*\(\*\*1·2·3월\*\*, 「홍단」 글씨가 쓰인 붉은 띠\), \*\*청단\*\*\(\*\*6·9·10월\*\*, 「청단」 글씨가 쓰인 파란 띠\)/,
  chodan: /기본 규칙에서는 약이에요/,
  saodong:
    /\*\*사오동\*\*.*옵션에서 켜야 .*약이 돼요\. 기본 규칙에서는 약이 아니에요/,
  "from-each": /약을 이루면 나를 뺀 나머지 사람 한 사람마다 약 점수를 받아요/,
};

describe("단원은 아무 차례로 시작할 수 있다", () => {
  const explainText = LESSON.steps
    .flatMap((s) => (s.kind === "explain" ? s.body : []))
    .join("\n");
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 모르면 답이 바뀌는 개념은 이 단원 설명 쪽에 있다",
    (_name, { data, step: st }) => {
      const needed = YAKNAME_CONCEPTS.filter(
        (c) => !fittingOptions(data, knowingWithout(c)).includes(st.answer),
      );
      expect(needed).toEqual([data.concept]);
      for (const c of needed) expect(explainText, c).toMatch(TAUGHT_BY[c]);
    },
  );
});

describe("글과 자리", () => {
  it("설명·물음·해설은 해요체 마침표·물음표 문장이다", () => {
    const texts = LESSON.steps.flatMap((s) =>
      s.kind === "explain" ? s.body : [s.question, s.explain],
    );
    expect(toneProblems(texts)).toEqual([]);
  });

  it("배우기 목록에서 「약」 바로 뒤에 놓이고 문제는 여덟이다", () => {
    const list = minhwatuLessons().map((l) => l.id);
    expect(list[list.indexOf("yak") + 1]).toBe(YAKNAME_LESSON_ID);
    expect(QUIZZES).toHaveLength(8);
  });
});
