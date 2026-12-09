// 민화투 「판 점수」 세 단원(settle-lessons.ts)의 정답·숫자·장면을 엔진으로 다시 확인하고,
// 문제마다 가르치는 개념 하나만 모르는 셈으로는 정답이 나오지 않는지 본다(고정 규칙 1절 「문제는 그 개념 때문에 풀린다」).
import { cardOf, HWATU_DECK } from "@game/hwatu";
import {
  DEAL_SIZES,
  type MinhwatuRules,
  STANDARD_RULES,
  scoreRound,
  YAK_DESCRIPTIONS,
  YAK_NAMES,
  yakList,
  yaksOf,
} from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import { minhwatuLessons } from "../tutorial";
import {
  BASIC_RULES,
  SETTLE_STEP_FACTS,
  SETTLE_STEP_QUIZ,
  settleLessons,
} from "./settle-lessons";
import {
  engineAnswer,
  engineScores,
  FULL,
  fittingOptions,
  knowingWithout,
  ME,
  PLAYERS_LABEL,
  rulesOf,
  SETTLE_CONCEPTS,
  type SettleConcept,
  type SettleFact,
  type SettleScene,
  sceneOf,
  seatName,
  settleAnswer,
  settleWith,
  signed,
  toldSettle,
} from "./settle-quiz";

const LESSONS = settleLessons();
const QUIZZES = LESSONS.flatMap((lesson) =>
  lesson.steps.flatMap((step, i) => {
    if (step.kind !== "quiz") return [];
    const data = SETTLE_STEP_QUIZ.get(step);
    if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${lesson.id} ${i}`);
    return [{ lesson, step, data, name: `${lesson.id} ${i + 1}쪽` }];
  }),
);
/** 「+20점」·「−15점」·「**80점**」을 수로 */
const num = (s: string) => {
  const n = Number(s.replace(/[^\d]/g, ""));
  return /[−-]/.test(s) ? -n : n;
};

/* ---------- 엔진·덱에 따로 묻기(단원 코드의 셈 함수를 쓰지 않는다) ---------- */

/** 카드 글자로 센 한 장 점수: 광 g 20, 열끗 a 10, 띠 r 5, 피 p·q·d 0(docs/29 1절) */
const LETTER_POINTS: Record<string, number> = {
  g: 20,
  a: 10,
  r: 5,
  p: 0,
  q: 0,
  d: 0,
};
const letterPoints = (id: string) => LETTER_POINTS[id.slice(-1)] ?? Number.NaN;
const letterSum = (ids: readonly string[]) =>
  ids.reduce((s, id) => s + letterPoints(id), 0);

const rules = (players: 2 | 3 | 4): MinhwatuRules => ({
  ...STANDARD_RULES,
  players,
  rounds: 1,
});

/** 엔진 점수 함수로 바로 센 판 점수(마지막 차례를 돌리지 않는다) */
const roundTotals = (scene: SettleScene) =>
  scoreRound(scene.captured, rules(scene.players)).map((s) => s.total);

/**
 * 실제 판에서 나올 수 없는 곳.
 * - 판이 끝나면 바닥이 비어 48장이 모두 누군가의 먹은 패다(겹치거나 빠진 카드가 없다)
 * - 한 번 먹을 때 같은 달 둘(짝 하나, 둘 중 하나 고르기)이나 넷(석 장 다 먹기)을 가져가니 사람마다 한 달에 0·2·4장이다
 * - 한 번 먹으면 한 달만 가져가고, 한 사람이 먹을 기회는 제 차례마다 두 번(낸 패, 뒤집은 패)이다.
 *   그래서 한 사람이 가진 달 수는 「손패 장수(차례 수) + 그 사람이 뒤집는 장수」를 넘지 못한다(넷이서면 손패 5장이라 10달)
 */
function monthLimit(players: 2 | 3 | 4): number {
  const { hand, floor } = DEAL_SIZES[players];
  const deck = HWATU_DECK.length - hand * players - floor;
  // 더미는 차례마다 한 장씩 뒤집으니, 한 사람이 뒤집는 장수는 많아야 더미 ÷ 인원(올림)이다
  return hand + Math.ceil(deck / players);
}
function realismProblems(scene: SettleScene): string[] {
  const out: string[] = [];
  const all = scene.captured.flat();
  if (all.length !== HWATU_DECK.length) out.push(`먹은 패 ${all.length}장`);
  if (new Set(all).size !== all.length) out.push("겹친 카드");
  if (scene.captured.length !== scene.players) out.push("자리 수");
  scene.captured.forEach((pile, seat) => {
    for (let month = 1; month <= 12; month++) {
      const n = pile.filter((id) => cardOf(id).month === month).length;
      if (![0, 2, 4].includes(n)) out.push(`${seat}번 자리 ${month}월 ${n}장`);
    }
    const months = new Set(pile.map((id) => cardOf(id).month)).size;
    if (months > monthLimit(scene.players))
      out.push(`${seat}번 자리 ${months}달`);
  });
  return out;
}

/** 고정 씨앗으로 판 끝 장면을 뽑는다(달마다 넉 장을 한 사람에게, 또는 둘씩 두 사람에게) */
function randomScenes(count: number): SettleScene[] {
  let seed = 20261209;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const PAIRS = ["0011", "0101", "0110", "1001", "1010", "1100"];
  const out: SettleScene[] = [];
  while (out.length < count) {
    const players = (2 + Math.floor(next() * 3)) as 2 | 3 | 4;
    const months = Array.from({ length: 12 }, () => {
      const a = Math.floor(next() * players);
      if (next() < 0.3) return `${a}`.repeat(4);
      const b = (a + 1 + Math.floor(next() * (players - 1))) % players;
      const pat = PAIRS[Math.floor(next() * PAIRS.length)] as string;
      return [...pat].map((c) => (c === "0" ? a : b)).join("");
    });
    const scene = sceneOf(players, months);
    // 내 먹은 패에 같은 달 짝이 있어야 마지막 차례를 만든다(없는 장면은 따로 시험한다)
    if (
      scene.captured[ME]?.some(
        (id) =>
          (scene.captured[ME] ?? []).filter(
            (x) => cardOf(x).month === cardOf(id).month,
          ).length >= 2,
      )
    )
      out.push(scene);
  }
  return out;
}

/* ---------- 시험 ---------- */

describe("판정은 엔진과 같다", () => {
  it("모든 개념을 아는 셈은 엔진 판 점수와 같다: 문제 장면 모두와 고정 씨앗으로 뽑은 판 끝 장면 2천 개, 자리마다", () => {
    const scenes = [
      ...QUIZZES.map((q) => q.data.ask.scene),
      ...randomScenes(2000),
    ];
    for (const scene of scenes) {
      const totals = roundTotals(scene);
      expect(engineScores(scene).map((s) => s.total)).toEqual(totals);
      for (let seat = 0; seat < scene.players; seat++)
        expect(settleWith({ scene, seat }, FULL)).toBe(totals[seat]);
    }
  });

  it("단원이 세는 규칙은 사이트 기본 규칙(옵션 화면 처음 값)에 인원만 장면대로다", () => {
    for (const { data } of QUIZZES)
      expect(rulesOf(data.ask.scene)).toEqual({
        ...STANDARD_RULES,
        players: data.ask.scene.players,
        rounds: 1,
      });
    expect(STANDARD_RULES).toMatchObject({
      yakScore: 20,
      chodan: true,
      saodong: false,
    });
  });

  it("민화투 배우기 글에 돈 셈(「원」·「점당」)이 없다: 이 사이트는 점수만 쌓는다", () => {
    for (const lesson of minhwatuLessons()) {
      const text = [
        lesson.title,
        lesson.summary,
        ...lesson.steps.flatMap((s) =>
          s.kind === "explain"
            ? [s.title, ...s.body]
            : s.kind === "quiz"
              ? [s.question, ...s.options, s.explain]
              : [s.title, s.objective, s.hint ?? "", s.success, s.fail],
        ),
      ].join("\n");
      expect(text, lesson.id).not.toMatch(/점당/);
      expect(text, lesson.id).not.toMatch(/\d원|(^|[^가-힣])원([^가-힣]|$)/);
    }
  });
});

describe("정답은 엔진으로 센 하나다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 엔진 답과 같은 보기는 단원 정답 하나뿐이다",
    (_name, q) => {
      expect(fittingOptions(q.data, FULL)).toEqual([q.step.answer]);
      expect(settleAnswer(q.data)).toBe(q.step.answer);
      expect(q.data.options[q.step.answer]).toBe(engineAnswer(q.data.ask));
      expect(q.step.options[q.step.answer]).toBe(
        signed(roundTotals(q.data.ask.scene)[q.data.ask.seat] ?? Number.NaN),
      );
      expect(new Set(q.step.options).size).toBe(q.step.options.length);
    },
  );

  it("정답 자리와 정답 값이 한쪽으로 몰리지 않는다(어느 것도 반을 넘지 않는다, 단원마다)", () => {
    for (const lesson of LESSONS) {
      const mine = QUIZZES.filter((q) => q.lesson === lesson);
      for (let i = 0; i < 4; i++)
        expect(
          mine.filter((q) => q.step.answer === i).length,
          `${lesson.id} ${i}번 자리`,
        ).toBeLessThanOrEqual(mine.length / 2);
      const values = mine.map((q) => engineAnswer(q.data.ask));
      for (const v of new Set(values))
        expect(values.filter((x) => x === v).length).toBeLessThan(
          mine.length / 2,
        );
    }
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(QUIZZES.map((q) => [q.name, q.data.concept, q] as const))(
    "%s(%s): 그 개념만 모르는 셈은 틀린 보기 하나를 고른다",
    (_name, concept, q) => {
      const picked = fittingOptions(q.data, knowingWithout(concept));
      expect(picked).toHaveLength(1);
      expect(picked).not.toEqual([q.step.answer]);
    },
  );

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 틀린 보기 하나를 두 개념의 모르는 셈이 함께 고르지 않는다(어느 개념을 놓쳤는지 보기로 갈린다)",
    (_name, q) => {
      const pickedBy = new Map<number, SettleConcept[]>();
      for (const c of SETTLE_CONCEPTS)
        for (const i of fittingOptions(q.data, knowingWithout(c)))
          if (i !== q.step.answer)
            pickedBy.set(i, [...(pickedBy.get(i) ?? []), c]);
      for (const [i, cs] of pickedBy)
        expect(cs, `${q.step.options[i]} 보기`).toHaveLength(1);
    },
  );

  it("개념마다 문제가 있다", () => {
    const taught = new Set(QUIZZES.map((q) => q.data.concept));
    expect(SETTLE_CONCEPTS.filter((c) => !taught.has(c))).toEqual([]);
  });

  /** 단원마다 중심 개념: 그 단원이 가르치는 셈 전부 */
  const CENTER: Record<string, SettleConcept[]> = {
    "settle-base": ["base", "base-players", "gukjin"],
    "settle-yak": [
      "yak-receive",
      "yak-players",
      "yak-pay",
      "yak-pay-each",
      "yak-cards",
      "chodan",
    ],
    "settle-yaks": ["yak-multi", "saodong", "yak-pay", "yak-receive"],
  };
  it.each(LESSONS.map((l) => [l.id, l] as const))(
    "%s: 단원의 중심 개념을 모르는 셈은 그 단원 문제의 반 넘게 틀린다",
    (id, lesson) => {
      const naive = knowingWithout(...(CENTER[id] ?? []));
      const mine = QUIZZES.filter((q) => q.lesson === lesson);
      const wrong = mine.filter(
        (q) => !fittingOptions(q.data, naive).includes(q.step.answer),
      );
      expect(wrong.length).toBeGreaterThan(mine.length / 2);
    },
  );
});

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진·카드 글자로 다시 센다", () => {
  const stepFacts = LESSONS.flatMap((l) =>
    l.steps.map((s) => ({ step: s, facts: SETTLE_STEP_FACTS.get(s) ?? [] })),
  );
  const allFacts = stepFacts.flatMap((x) => x.facts);
  const yakValue = (id: string) =>
    yakList({ ...STANDARD_RULES, chodan: true, saodong: true }).find(
      (y) => y.id === id,
    )?.value;

  /** 규칙 근거 항목의 값을 따로 센다 */
  function computed(fact: SettleFact): string | null {
    switch (fact.kind) {
      case "kind": {
        const ids = HWATU_DECK.filter((c) => c.kind === fact.what).map(
          (c) => c.id,
        );
        const values = new Set(ids.map(letterPoints));
        expect(values.size).toBe(1);
        return `${[...values][0]}점`;
      }
      case "ssang":
        return `${letterPoints("11d")}점`;
      case "gukjin":
        return `${letterPoints("09a")}점`;
      case "deck":
        expect(fact.count).toBe(`${HWATU_DECK.length}장`);
        return `${letterSum(HWATU_DECK.map((c) => c.id))}점`;
      case "base":
        return `${letterSum(HWATU_DECK.map((c) => c.id)) / fact.players}점`;
      case "zero":
        return "0";
      case "yakName":
        expect(fact.desc).toBe(YAK_DESCRIPTIONS[fact.yak]);
        return null;
      case "yakValue":
        for (const y of fact.yaks) expect(`${yakValue(y)}점`).toBe(fact.shown);
        return fact.shown;
      default:
        return null;
    }
  }

  it("규칙 글의 값: 종류마다 점수·덱 합·본·약 점수는 카드 글자와 엔진 약 목록으로 따로 센 값이다", () => {
    let seen = 0;
    for (const f of allFacts) {
      const c = computed(f);
      if (c === null) continue;
      expect(f.kind === "yakName" ? null : f.shown, toldSettle(f)).toBe(c);
      seen++;
    }
    expect(seen).toBeGreaterThan(10);
  });

  it("판 점수 합은 엔진으로 세어도 0이다(설명 쪽 「늘 0」)", () => {
    for (const scene of randomScenes(50))
      expect(roundTotals(scene).reduce((a, b) => a + b, 0)).toBe(0);
  });

  it("문제 글의 값: 카드 점수·받은 약·낸 약·본은 카드 글자와 엔진 약 판정으로 따로 센 값이다", () => {
    let seen = 0;
    for (const f of allFacts) {
      if (!("scene" in f)) continue;
      const scene = f.scene;
      const n = scene.players;
      switch (f.kind) {
        case "cards": {
          const mine = scene.captured[f.seat] ?? [];
          expect(f.shown).toBe(`${letterSum(mine)}점`);
          expect(f.parts.reduce((s, p) => s + num(p.shown), 0)).toBe(
            letterSum(mine),
          );
          for (const p of f.parts) {
            const letter = { 광: "g", 열끗: "a", 띠: "r" }[p.name];
            expect(p.shown).toBe(
              `${letterSum(mine.filter((id) => id.endsWith(letter ?? "?")))}점`,
            );
          }
          break;
        }
        case "get": {
          const value = yakValue(f.yak) ?? Number.NaN;
          expect(f.value).toBe(`${value}점`);
          expect(f.from).toBe(`${n - 1}명`);
          expect(f.shown).toBe(`${value * (n - 1)}점`);
          break;
        }
        case "pay":
          expect(f.shown).toBe(`${yakValue(f.yak)}점`);
          break;
        case "baseOf":
          expect(f.shown).toBe(`${240 / n}점`);
          break;
        case "total":
          expect(f.shown).toBe(signed(roundTotals(scene)[f.seat] ?? 0));
          break;
        default:
          break;
      }
      seen++;
    }
    expect(seen).toBeGreaterThan(QUIZZES.length * 3);
  });

  it("근거 항목이 채운 자리를 지우면 숫자도 수 낱말도 남지 않는다", () => {
    for (const lesson of LESSONS) {
      expect(`${lesson.title} ${lesson.summary}`).not.toMatch(/\d/);
      for (const step of lesson.steps) {
        let rest =
          step.kind === "explain"
            ? [step.title, ...step.body].join("\n")
            : [step.question, step.explain].join("\n");
        for (const fact of SETTLE_STEP_FACTS.get(step) ?? [])
          rest = rest.replace(toldSettle(fact), "");
        expect(rest, rest).not.toMatch(/\d/);
        expect(rest, rest).not.toMatch(
          /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|명)(?![가-힣])/,
        );
      }
    }
  });

  it("풀이에 보인 숫자로 다시 셈해도 맞는다: 받은 약 = 약 점수 × 사람 수, 판 점수 = 더한 것 − 뺀 것, 마지막 값은 정답 보기", () => {
    for (const { step, data } of QUIZZES) {
      const facts = SETTLE_STEP_FACTS.get(step) ?? [];
      const { scene, seat } = data.ask;
      const cards = facts.find((f) => f.kind === "cards");
      const gets = facts.filter((f) => f.kind === "get");
      const pays = facts.filter((f) => f.kind === "pay");
      const base = facts.find((f) => f.kind === "baseOf");
      const total = facts.find((f) => f.kind === "total");
      if (total?.kind !== "total" || !cards || !base)
        throw new Error(`셈 항목이 모자란다: ${step.explain}`);
      for (const g of gets)
        if (g.kind === "get")
          expect(num(g.value) * num(g.from)).toBe(num(g.shown));
      // 판 점수 셈의 항목은 풀이에 보인 값 그대로다
      expect(total.plus).toEqual([cards.shown, ...gets.map((g) => g.shown)]);
      expect(total.minus).toEqual([...pays.map((p) => p.shown), base.shown]);
      const sum =
        total.plus.reduce((s, x) => s + num(x), 0) -
        total.minus.reduce((s, x) => s + num(x), 0);
      expect(signed(sum)).toBe(total.shown);
      expect(total.shown).toBe(step.options[step.answer]);
      // 받은 약·낸 약은 엔진 약 판정(기본 규칙)으로 그 사람과 남이 이룬 약 모두다
      const yaksOfSeat = (s: number) =>
        yaksOf(scene.captured[s] ?? [], rules(scene.players)).map((y) => y.id);
      expect(gets.map((g) => (g.kind === "get" ? g.yak : ""))).toEqual(
        yaksOfSeat(seat),
      );
      expect(pays.map((p) => (p.kind === "pay" ? p.yak : ""))).toEqual(
        Array.from({ length: scene.players }, (_, s) => s)
          .filter((s) => s !== seat)
          .flatMap(yaksOfSeat),
      );
    }
  });
});

describe("실제 판에서 나올 수 있는 장면", () => {
  it("문제 장면은 48장을 겹치지 않게 모두 나눠 가지고, 사람마다 한 달에 0·2·4장이다", () => {
    for (const { name, data } of QUIZZES)
      expect(realismProblems(data.ask.scene), name).toEqual([]);
  });

  it("한 사람이 가질 수 있는 달 수는 엔진 손패·바닥 장수로 센다: 둘이서 20달, 셋이서 14달, 넷이서 10달", () => {
    expect([2, 3, 4].map((n) => monthLimit(n as 2 | 3 | 4))).toEqual([
      20, 14, 10,
    ]);
  });

  it("판정은 한 달 석 장·빠진 카드·겹친 카드·넷이서 한 사람이 11달을 가진 장면을 잡는다", () => {
    const good = sceneOf(3, Array(12).fill("0011"));
    expect(realismProblems(good)).toEqual([]);
    // 넷이서 내가 11달에서 두 장씩(나머지 두 장은 다른 셋이 돌아가며 가짐)
    const others = ["0011", "0022", "0033"];
    const mine = (n: number) =>
      Array.from({ length: 12 }, (_, i) =>
        i < n ? (others[i % 3] as string) : "1133",
      );
    expect(realismProblems(sceneOf(4, mine(11)))).toEqual(["0번 자리 11달"]);
    expect(realismProblems(sceneOf(4, mine(10)))).toEqual([]);
    // 1월 석 장(나 셋, 지우 하나)
    expect(
      realismProblems(sceneOf(3, ["0001", ...Array(11).fill("0011")])),
    ).toEqual(["0번 자리 1월 3장", "1번 자리 1월 1장"]);
    const missing: SettleScene = {
      players: 3,
      captured: [good.captured[0]?.slice(1) ?? [], ...good.captured.slice(1)],
    };
    expect(realismProblems(missing)).toContain("먹은 패 47장");
    const twice: SettleScene = {
      players: 3,
      captured: [
        [...(good.captured[0] ?? []), "01p"],
        ...good.captured.slice(1),
      ],
    };
    expect(realismProblems(twice)).toContain("겹친 카드");
  });

  it("엔진은 판에서 나올 수 없는 먹은 패도 받는다(그래서 위 시험이 거른다). 멈추는 것은 내 먹은 패로 마지막 차례를 만들 수 없을 때다", () => {
    // 지우가 1월 석 장을 가진 장면도 엔진은 점수를 매긴다
    const odd = sceneOf(3, ["0111", ...Array(11).fill("0011")]);
    expect(realismProblems(odd)).not.toEqual([]);
    expect(engineScores(odd).map((s) => s.total)).toEqual(roundTotals(odd));
    // 내 먹은 패에 같은 달 둘·넷이 없으면 마지막 차례(내 손패 한 장으로 짝 먹기)를 만들 수 없어 멈춘다
    const noPair = sceneOf(3, Array(12).fill("0112"));
    expect(() => engineScores(noPair)).toThrow(/마지막 차례/);
  });

  it("그림: 사람마다 광·열끗·띠·피 네 줄, 줄 이름은 「자리 종류」이고 48장이 모두 보인다", () => {
    const KIND = { gwang: "광", animal: "열끗", ribbon: "띠", pi: "피" };
    for (const { step, data } of QUIZZES) {
      const scene = data.ask.scene;
      const rows = step.scene?.rows ?? [];
      expect(rows).toHaveLength(scene.players * 4);
      expect(rows.flatMap((r) => r.cards.map((c) => c.id)).sort()).toEqual(
        HWATU_DECK.map((c) => c.id).sort(),
      );
      for (let seat = 0; seat < scene.players; seat++) {
        const owner = seat === ME ? "내" : seatName(scene, seat);
        const mine = rows.filter((r) => r.label?.startsWith(`${owner} `));
        expect(mine.map((r) => r.label)).toEqual(
          ["광", "열끗", "띠", "피"].map((k) => `${owner} ${k}`),
        );
        expect(mine.flatMap((r) => r.cards.map((c) => c.id)).sort()).toEqual(
          [...(scene.captured[seat] ?? [])].sort(),
        );
        for (const r of mine)
          for (const c of r.cards)
            expect(r.label).toBe(`${owner} ${KIND[cardOf(c.id).kind]}`);
      }
    }
  });

  it("문제마다 인원을 그림 위와 물음에 밝히고, 약 모양이 있는 장면은 「기본 규칙」도 밝힌다", () => {
    for (const { step, data } of QUIZZES) {
      const scene = data.ask.scene;
      // 옵션으로 켜고 끄는 약(초단·사오동)까지 모두 켠 규칙으로 약 모양을 찾는다
      const anyYak = scene.captured.some(
        (c) =>
          yaksOf(c, { ...rules(scene.players), chodan: true, saodong: true })
            .length > 0,
      );
      expect(step.scene?.caption).toBe(
        [PLAYERS_LABEL[scene.players], ...(anyYak ? [BASIC_RULES] : [])].join(
          " · ",
        ),
      );
      expect(step.question).toContain(`${PLAYERS_LABEL[scene.players]} 하는`);
      expect(step.question.includes(`규칙은 ${BASIC_RULES}`)).toBe(anyYak);
    }
  });

  it("「카드와 본」 단원 장면에는 약 모양이 없다(설명 쪽이 「약을 이룬 사람이 없어요」라고 한다)", () => {
    for (const { lesson, data } of QUIZZES) {
      if (lesson.id !== "settle-base") continue;
      const scene = data.ask.scene;
      for (const c of scene.captured)
        expect(
          yaksOf(c, { ...rules(scene.players), chodan: true, saodong: true }),
        ).toEqual([]);
    }
  });

  it("그림 속 글(줄 이름·설정)에 정답 값·숫자·약 이름이 보이지 않는다", () => {
    for (const { step } of QUIZZES) {
      const text = [
        step.scene?.caption ?? "",
        ...(step.scene?.rows ?? []).map((r) => r.label ?? ""),
      ].join(" ");
      expect(text).not.toContain(step.options[step.answer]);
      expect(text).not.toMatch(/\d/);
      for (const name of Object.values(YAK_NAMES))
        expect(text).not.toContain(name);
    }
  });
});

/**
 * 개념마다 그 개념을 가르치는 설명 글. 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절)
 * 문제가 기대는 사실(그 개념을 모르면 답이 바뀌는 개념 모두)은 그 단원의 설명 쪽에 있어야 한다
 */
const TAUGHT_BY: Record<SettleConcept, RegExp> = {
  base: /\*\*판 점수\*\*는 카드 점수(에서 본을 뺀|에 약으로 받은 점수를 더하고, 약으로 낸 점수와 본을 빼서)/,
  "base-players":
    /본은 둘이서 하면 \*\*120점\*\*, 셋이서 하면 \*\*80점\*\*, 넷이서 하면 \*\*60점\*\*이에요/,
  gukjin: /열끗\(\*\*국진\*\*\)도 열끗이라 \*\*10점\*\*이에요/,
  // 개념마다 다른 문장을 찾는다(한 정규식이 다른 개념의 문장 일부와 겹치지 않는다, 아래 시험이 본다)
  "yak-receive":
    /약을 이루면 나머지 사람 \*\*한 사람마다\*\* 약 점수만큼 받아요\./,
  "yak-players":
    /나머지 사람은 약을 이룬 사람을 뺀 모두라서, 같이 하는 사람이 많을수록 많이 받아요\./,
  "yak-pay": /남이 약을 이루면 나는 그 약 점수를 내요\./,
  "yak-pay-each":
    /내가 내는 것은 그 약 점수 하나뿐이고, 나머지 사람도 저마다 같은 만큼 내요\./,
  "yak-cards": /약을 이룬 카드도 카드 점수는 그대로 세요/,
  "yak-multi": /한 사람이 약을 여럿 이루면 모두 받아요/,
  chodan:
    /기본 규칙에서 \*\*초단\*\*\(4·5·7월 띠 3장\)은 약이고 \*\*30점\*\*이에요/,
  saodong: /\*\*사오동\*\*\(11월 오동 4장\)은 기본 규칙에서 약이 아니에요/,
};

describe("단원은 아무 차례로 시작할 수 있다", () => {
  const explainText = (lesson: (typeof LESSONS)[number]) =>
    lesson.steps
      .flatMap((s) => (s.kind === "explain" ? s.body : []))
      .join("\n");

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 모르면 답이 바뀌는 개념은 모두 같은 단원 설명 쪽에 있다",
    (_name, { lesson, data, step }) => {
      const needed = SETTLE_CONCEPTS.filter(
        (c) => !fittingOptions(data, knowingWithout(c)).includes(step.answer),
      );
      expect(needed).toContain(data.concept);
      for (const c of needed)
        expect(explainText(lesson), c).toMatch(TAUGHT_BY[c]);
    },
  );

  it("개념마다 가르치는 문장은 다른 개념의 정규식에 걸리지 않는다(한 문장이 두 개념을 대신 가르친 것으로 세지 않는다)", () => {
    const all = LESSONS.map(explainText).join("\n");
    for (const a of SETTLE_CONCEPTS) {
      const found = all.match(TAUGHT_BY[a])?.[0];
      expect(found, a).toBeTruthy();
      for (const b of SETTLE_CONCEPTS)
        if (b !== a)
          expect(
            TAUGHT_BY[b].test(found ?? ""),
            `${a} 문장이 ${b}에도 걸린다`,
          ).toBe(false);
    }
  });

  it("옵션으로 바뀌는 값(같은 달 넉 장 약 점수·초단·사오동)에만 「기본 규칙에서」를 붙이고, 고정 값(홍단·청단 점수, 본)에는 붙이지 않는다", () => {
    for (const lesson of LESSONS)
      for (const step of lesson.steps) {
        if (step.kind !== "explain") continue;
        for (const line of step.body) {
          const sentences = line.split(/(?<=[.?!])\s+/);
          for (const s of sentences) {
            if (/\*\*초약\*\*|\*\*초단\*\*|\*\*사오동\*\*/.test(s))
              expect(s, s).toContain("기본 규칙에서");
            if (/\*\*홍단\*\*|본은|카드 점수는/.test(s))
              expect(s, s).not.toContain("기본 규칙");
          }
        }
      }
  });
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

  it("단원 id와 문제 수: 카드와 본 · 약 주고받기 · 약이 여럿, 배우기 목록에서 약 단원 뒤", () => {
    expect(LESSONS.map((l) => l.id)).toEqual([
      "settle-base",
      "settle-yak",
      "settle-yaks",
    ]);
    expect(QUIZZES.length).toBeGreaterThanOrEqual(15);
    expect(QUIZZES.length).toBeLessThanOrEqual(21);
    const ids = minhwatuLessons().map((l) => l.id);
    expect(ids.slice(ids.indexOf("yak") + 1, ids.indexOf("yak") + 4)).toEqual(
      LESSONS.map((l) => l.id),
    );
  });
});
