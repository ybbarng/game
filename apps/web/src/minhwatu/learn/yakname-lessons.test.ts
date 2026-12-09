// 민화투 「약 알아보기」 단원(yakname-lessons.ts)의 정답·숫자·장면을 엔진으로 다시 확인하고,
// 문제마다 가르치는 개념 하나만 모르는 셈으로는 정답이 나오지 않는지, 같은 단원 다른 개념만 모르는 셈으로는 정답이 나오는지,
// 보기 겉모습만 보는 지름길로는 단원과 개념마다의 묶음 모두에서 많이 맞히지 못하는지 본다(고정 규칙 1절 「문제는 그 개념 때문에 풀린다」).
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

import { boardProblems, monthCountProblems } from "@/hwatu/learn/realism";
import { toneProblems } from "@/study/tone";
import {
  answerSpreadFaults,
  optionShortcutFaults,
} from "@/tutorial/option-shortcuts";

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
  NO_PILE,
  NO_YAK,
  PILE_TAGS,
  rulesFor,
  toldYakName,
  YAKNAME_CONCEPTS,
  type YakNameConcept,
  type YakNameFact,
  yakEntriesWith,
  yakNameAnswer,
  yakValue,
} from "./yakname-quiz";

const LESSON = yakNameLessonOnce();
const QUIZZES = LESSON.steps.flatMap((s, i) => {
  if (s.kind !== "quiz") return [];
  const data = YAKNAME_STEP_QUIZ.get(s);
  if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${i}`);
  return [{ step: s, data, name: `${i + 1}쪽 ${data.concept} ${data.kind}` }];
});

const RULES3 = { ...STANDARD_RULES, players: 3 as const, rounds: 1 };

/** 근거 항목의 값을 엔진 규칙·카드 자료로 따로 센다 */
function computed(fact: YakNameFact): string {
  switch (fact.kind) {
    case "value": {
      const rules = { ...STANDARD_RULES, saodong: true };
      const y = yaksOf([...YAK_CARDS[fact.yak]], rules).find(
        (x) => x.id === fact.yak,
      );
      return `${y?.value}점`;
    }
    case "months":
      return `${[...new Set(YAK_CARDS[fact.yak].map((id) => cardOf(id).month))].join("·")}월`;
    case "count":
      return `${YAK_CARDS[fact.yak].length}장`;
    case "receive": {
      const { scene } = fact.quiz;
      return `${scoreRound(scene.captured, rulesFor(scene.players))[ME]?.yakNet}점`;
    }
    case "points":
      return `${yaksOf(fact.quiz.pile, RULES3).reduce((s, y) => s + y.value, 0)}점`;
  }
}

/** 고정 씨앗으로 먹은 패를 뽑는다(달마다 짝으로, 약 모양이 자주 나오게 띠·넉 장을 자주) */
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

const pilesOf = (q: (typeof QUIZZES)[number]["data"]): string[][] =>
  q.kind === "pick" ? q.piles : q.kind === "receive" ? [] : [q.pile];

describe("판정은 엔진과 같다", () => {
  it("모든 개념을 아는 셈은 엔진 약 판정과 같다(문제 먹은 패와 고정 씨앗으로 뽑은 먹은 패 2천 개, 기본 약 여섯을 모두 지난다)", () => {
    const piles = [
      ...QUIZZES.flatMap((q) => pilesOf(q.data)),
      ...randomPiles(2000),
    ];
    const seen = new Set<string>();
    for (const pile of piles) {
      const engine = yaksOf(pile, RULES3);
      expect(yakEntriesWith(pile, 3, FULL)).toEqual(engine);
      for (const y of engine) seen.add(y.id);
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

  it("이름 문제 정답은 엔진 약 판정을 그대로 보기 글로 옮긴 것이다", () => {
    for (const { step: st, data } of QUIZZES) {
      if (data.kind !== "name") continue;
      const ids = yaksOf(data.pile, RULES3).map((y) => y.id);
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

  it("개념마다 문제가 넷 넘게 있고, 기본 규칙 개념 여덟 가운데 사오동은 둘이다(답이 늘 「없다」라 많으면 그 보기 고르기로 풀린다)", () => {
    for (const c of YAKNAME_CONCEPTS)
      expect(
        QUIZZES.filter((q) => q.data.concept === c).length,
        c,
      ).toBeGreaterThanOrEqual(4);
    const basic = QUIZZES.filter((q) => q.data.concept === "basic-rules");
    const saodong = basic.filter((q) =>
      pilesOf(q.data).some((p) =>
        YAK_CARDS.saodong.every((id) => p.includes(id)),
      ),
    );
    expect([basic.length, saodong.length]).toEqual([8, 2]);
  });

  it("받는 점수: 셈(인원·약 점수)이 같은 문제가 둘 없고, 넷이서 문제에서는 「두 배 한다」 셈이 틀린 보기를 고른다", () => {
    const receives = QUIZZES.flatMap(({ step: st, data }) =>
      data.kind === "receive" ? [{ st, data }] : [],
    );
    const keys = receives.map(
      ({ data }) =>
        `${data.scene.players}|${yakValue(data.yak, data.scene.players)}`,
    );
    expect(new Set(keys).size).toBe(keys.length);
    const four = receives.filter(({ data }) => data.scene.players === 4);
    expect(four.length).toBeGreaterThanOrEqual(1);
    for (const { st, data } of four) {
      const doubled = `${yakValue(data.yak, 4) * 2}점`;
      expect(st.options).toContain(doubled);
      expect(st.options[st.answer]).not.toBe(doubled);
    }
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
  const GROUPS: [string, readonly YakNameConcept[]][] = [
    ["단원", YAKNAME_CONCEPTS],
    ...YAKNAME_CONCEPTS.map((c) => [c, [c]] as [string, YakNameConcept[]]),
  ];
  it.each(GROUPS)(
    "%s 묶음: 어느 지름길(보기 글·수·자리·글자 수로 빼고 고르기, 여럿이면 기대값)도 3분의 2에 못 미친다",
    (_name, concepts) => {
      const problems = QUIZZES.filter((q) =>
        concepts.includes(q.data.concept),
      ).map((q) => ({ options: q.step.options, answer: q.step.answer }));
      expect(problems.length).toBeGreaterThanOrEqual(4);
      expect(optionShortcutFaults(problems)).toEqual([]);
      // 정답 쏠림: 한 화면 자리나 한 정답 글이 묶음의 반을 넘지 않는다
      expect(answerSpreadFaults(problems)).toEqual([]);
    },
  );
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

  it("받는 점수·약 점수 풀이 마지막 값은 정답 보기다", () => {
    for (const { step: st, data } of QUIZZES) {
      if (data.kind !== "receive" && data.kind !== "points") continue;
      const last = (YAKNAME_STEP_FACTS.get(st) ?? []).at(-1);
      expect(last?.kind).toBe(data.kind);
      expect(last?.shown).toBe(st.options[st.answer]);
    }
  });
});

describe("실제 판에서 나올 수 있는 장면", () => {
  it("먹은 패: 달마다 짝으로 먹었고(다른 사람이 나머지를 채울 수 있다), 달 수가 셋이서 먹을 기회 이하다", () => {
    for (const { name, data } of QUIZZES)
      for (const pile of pilesOf(data)) {
        expect(
          boardProblems({ captured: [pile], partial: true }),
          name,
        ).toEqual([]);
        for (let m = 1; m <= 12; m++)
          expect([0, 2, 4], `${name} ${m}월`).toContain(
            pile.filter((id) => monthOf(id) === m).length,
          );
        expect(
          monthCountProblems([pile], [2 * DEAL_SIZES[3].hand]),
          name,
        ).toEqual([]);
      }
  });

  it("판정은 한 달 석 장인 먹은 패를 잡는다", () => {
    expect(
      boardProblems({ captured: [["05a", "05r", "05p"]], others: [] }),
    ).toContain("5월 먹은 패 3장");
  });

  it("여럿 가운데 고르기: 기본 규칙에서 약을 이룬 먹은 패는 많아야 하나이고, 나머지는 옵션 약까지 켜도 약이 없다", () => {
    const all = { ...RULES3, chodan: true, saodong: true };
    for (const { name, data } of QUIZZES) {
      if (data.kind !== "pick") continue;
      const made = data.piles.filter((p) => yaksOf(p, RULES3).length > 0);
      expect(made.length, name).toBeLessThanOrEqual(1);
      const others = data.piles.filter(
        (p) =>
          yaksOf(p, RULES3).length === 0 &&
          !YAK_CARDS.saodong.every((id) => p.includes(id)),
      );
      for (const p of others) expect(yaksOf(p, all), name).toEqual([]);
    }
  });

  it("받는 점수 판 끝 장면: 48장, 달마다 0·2·4장, 사람마다 달 수 ≤ 먹을 기회, 나만 그 약 하나를 이뤘다", () => {
    for (const { name, data } of QUIZZES) {
      if (data.kind !== "receive") continue;
      const { scene, yak } = data;
      const { hand, floor } = DEAL_SIZES[scene.players];
      const deck = HWATU_DECK.length - hand * scene.players - floor;
      const chances = hand + Math.ceil(deck / scene.players);
      expect(
        boardProblems({ captured: scene.captured, others: [] }),
        name,
      ).toEqual([]);
      expect(
        monthCountProblems(
          scene.captured,
          scene.captured.map(() => chances),
        ),
        name,
      ).toEqual([]);
      const rules = { ...rulesFor(scene.players), saodong: true };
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
  it("물음과 그림이 똑같아 보이는 문제가 둘 없다", () => {
    const looks = QUIZZES.map(({ step: st }) =>
      JSON.stringify([st.question, st.scene?.rows ?? null]),
    );
    expect(new Set(looks).size).toBe(looks.length);
  });

  it("이름·약 점수: 그림은 내 먹은 패를 종류마다 한 줄씩 모두 보이고, 그림 위에 인원과 「기본 규칙」", () => {
    for (const { step: st, data } of QUIZZES) {
      if (data.kind !== "name" && data.kind !== "points") continue;
      const shown = (st.scene?.rows ?? []).flatMap((r) =>
        r.cards.map((c) => c.id),
      );
      expect([...shown].sort()).toEqual([...data.pile].sort());
      for (const r of st.scene?.rows ?? [])
        for (const c of r.cards)
          expect(["광", "열끗", "띠", "피"].indexOf(r.label ?? "")).toBe(
            ["gwang", "animal", "ribbon", "pi"].indexOf(cardOf(c.id).kind),
          );
      expect(st.scene?.caption).toBe(
        `${PLAYERS_LABEL[data.players]} · ${BASIC_RULES}`,
      );
      expect(st.question).toContain(BASIC_RULES);
    }
  });

  it("여럿 가운데 고르기: 그림은 먹은 패마다 가·나·다 한 줄, 보기는 그 글자들과 「없어요」", () => {
    for (const { step: st, data } of QUIZZES) {
      if (data.kind !== "pick") continue;
      const tags = PILE_TAGS.slice(0, data.piles.length);
      expect(st.scene?.rows.map((r) => r.label)).toEqual(tags);
      expect(
        st.scene?.rows.map((r) => [...r.cards.map((c) => c.id)].sort()),
      ).toEqual(data.piles.map((p) => [...p].sort()));
      expect([...st.options].sort()).toEqual([...tags, NO_PILE].sort());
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

  it("그림 속 글(줄 이름·인원)에 숫자가 없고, 정답 보기는 가·나·다 글자가 아니면 없다", () => {
    for (const { step: st } of QUIZZES) {
      const text = [
        st.scene?.caption ?? "",
        ...(st.scene?.rows ?? []).map((r) => r.label ?? ""),
      ].join(" ");
      expect(text).not.toMatch(/\d/);
      const answer = st.options[st.answer] as string;
      if (!(PILE_TAGS as readonly string[]).includes(answer))
        expect(text).not.toContain(answer);
    }
  });
});

/** 개념마다 그 개념을 가르치는 설명 글(단원은 아무 차례로 시작할 수 있다) */
const TAUGHT_BY: Record<YakNameConcept, RegExp> = {
  "month-four":
    /\*\*초약\*\*\(\*\*5월\*\* 난초\), \*\*풍약\*\*\(\*\*10월\*\* 단풍\), \*\*비약\*\*\(\*\*12월\*\* 비\)/,
  "ribbon-three":
    /\*\*홍단\*\*\(\*\*1·2·3월\*\*, 「홍단」 글씨가 쓰인 붉은 띠\), \*\*청단\*\*\(\*\*6·9·10월\*\*, 「청단」 글씨가 쓰인 파란 띠\)/,
  "basic-rules":
    /초단은 .*기본 규칙에서는 약이에요\.\n\*\*사오동\*\*.*옵션에서 켜야 .*약이 돼요\. 기본 규칙에서는 약이 아니에요/,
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

  it("배우기 목록에서 「약」 바로 뒤에 놓이고 문제는 스물이다(개념마다 넷, 기본 규칙은 초단 넷·사오동 넷)", () => {
    const list = minhwatuLessons().map((l) => l.id);
    expect(list[list.indexOf("yak") + 1]).toBe(YAKNAME_LESSON_ID);
    expect(QUIZZES).toHaveLength(20);
  });
});
