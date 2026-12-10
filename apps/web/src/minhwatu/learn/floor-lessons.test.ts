/*
 * 민화투 배우기 기본 전략 「바닥에 둘 때」 단원(learn/strategy-lessons.ts `floorLessonOnce`). 문제 없이 설명 쪽만 둔다
 * (docs/60-curriculum-minhwatu.md M8, 문제를 고르지 못한 까닭은 bench floor.strength.ts가 다시 센다).
 * 여기서는 단원 자리, 글 속 숫자가 근거 항목에서 나오고 엔진·카드 자료로 다시 센 값과 같은지, 설명이 판정(strategy-quiz.ts
 * `lossOf`)이 보는 개념 둘과 그 개념이 기대는 규칙을 이 단원 안에서 알리는지, 설명이 말하는 카드 사실이 엔진과 맞는지 본다.
 */
import { cardOf, HWATU_DECK, monthOf } from "@game/hwatu";
import {
  cardPoints,
  STANDARD_RULES,
  YAK_CARDS,
  YAK_NAMES,
  yakList,
} from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import type { Explain, Quiz } from "@/hwatu/learn/card-lessons";
import { toneProblems } from "@/study/tone";

import { minhwatuLessons } from "../tutorial";
import { type StrategyFact, toldStrategy } from "./strategy-facts";
import { STRATEGY_STEP_FACTS } from "./strategy-lessons";
import { FLOOR_CONCEPTS, FLOOR_LESSON_ID } from "./strategy-quiz";

const LESSONS = minhwatuLessons();
const LESSON = LESSONS.find((l) => l.id === FLOOR_LESSON_ID);
if (!LESSON) throw new Error("바닥에 둘 때 단원이 없다");
const STEPS = LESSON.steps as (Explain | Quiz)[];
const BODY = STEPS.flatMap((s) => (s.kind === "explain" ? s.body : []));
const TEXT = BODY.join("\n");

describe("단원 자리", () => {
  it("「약 막기와 죽은 약」 바로 뒤에 설명 쪽 둘(「카드 점수와 약」·「바닥에 둘 때」)만 둔다", () => {
    const ids = LESSONS.map((l) => l.id);
    expect(ids[ids.indexOf("block") + 1]).toBe(FLOOR_LESSON_ID);
    expect(STEPS.map((s) => (s.kind === "explain" ? s.title : s.kind))).toEqual(
      ["카드 점수와 약", "바닥에 둘 때"],
    );
  });
});

/** 근거 항목의 값을 엔진·카드 자료로 따로 센다 */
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
    default:
      throw new Error(`이 단원에 없을 근거 항목: ${fact.kind}`);
  }
}

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진·카드 자료로 다시 센다", () => {
  const facts = STEPS.flatMap((s) => STRATEGY_STEP_FACTS.get(s) ?? []);

  it.each(
    facts.map((f, i) => [`${i} ${f.kind} ${toldStrategy(f)}`, f] as const),
  )("%s", (_t, fact) => {
    expect(fact.shown).toBe(computed(fact));
  });

  it("근거 항목이 채운 자리를 지우면 숫자도 수 낱말도 남지 않는다", () => {
    expect(`${LESSON.title} ${LESSON.summary}`).not.toMatch(/\d/);
    for (const st of STEPS) {
      let rest = st.kind === "explain" ? [st.title, ...st.body].join("\n") : "";
      for (const fact of STRATEGY_STEP_FACTS.get(st) ?? [])
        rest = rest.replace(toldStrategy(fact), "");
      expect(rest, rest).not.toMatch(/\d/);
      expect(rest, rest).not.toMatch(
        /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|배)(?![가-힣])/,
      );
    }
  });

  it("「바닥에 둘 때」 쪽의 광 점수는 근거 항목이 채운다(맞바꾸면 다시 센 값과 어긋난다)", () => {
    const page = STEPS[1] as Explain;
    const [gwang] = STRATEGY_STEP_FACTS.get(page) ?? [];
    expect(gwang?.kind).toBe("kindPoints");
    if (!gwang) throw new Error("근거 항목이 없다");
    expect(page.body.join("\n")).toContain(toldStrategy(gwang));
    expect({ ...gwang, shown: "5점" }.shown).not.toBe(computed(gwang));
  });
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

  it("설명이 기대는 규칙(바닥에 내려놓기, 카드 종류와 점수, 기본 규칙의 약 여섯, 죽은 약)을 이 단원이 알린다", () => {
    expect(TEXT).toMatch(/없으면 바닥에 내려놓아요/);
    expect(TEXT).toMatch(
      /\*\*광\*\*·\*\*열끗\*\*·\*\*띠\*\*·\*\*피\*\* 네 종류예요/,
    );
    for (const { id } of yakList(STANDARD_RULES))
      expect(TEXT).toContain(`**${YAK_NAMES[id]}**(`);
    expect(TEXT).toMatch(/\*\*죽은 약\*\*이라고/);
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
    // 기본 규칙에서 한 달 카드를 모두 모으는 약은 이 셋뿐이다(사오동은 옵션)
    const monthYaks = yakList(STANDARD_RULES).filter(
      ({ id }) => new Set(YAK_CARDS[id].map(monthOf)).size === 1,
    );
    expect(monthYaks.map((y) => y.id).sort()).toEqual([...named].sort());
  });
});

describe("글", () => {
  it("설명 글은 해요체 마침표 문장이다", () => {
    expect(toneProblems(BODY)).toEqual([]);
  });
});
