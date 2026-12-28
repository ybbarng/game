// 민화투 「남은 패 세기」·「뒤집을 카드와 남의 손패 확률」 두 단원(count-lessons.ts)의 정답·보기·숫자·장면을 엔진 화면과
// 컴퓨터의 못 본 카드 셈, 늘어놓고 세기로 다시 확인하고, 문제마다 가르치는 개념 하나만 모르는 셈으로는 정답이 나오지 않는지,
// 같은 단원의 다른 개념만 모르는 셈으로는 정답이 나오는지 본다(고정 규칙 1절 「문제는 그 개념 때문에 풀린다」).

import { createRng } from "@game/core/rng";
import { cardOf, HWATU_DECK, type Month, monthOf } from "@game/hwatu";
import { minhwatuIntermediateBot, unseenCards } from "@game/minhwatu-ai";
import {
  cardPoints,
  createMatch,
  DEAL_SIZES,
  floorHasFour,
  type MinhwatuState,
  STANDARD_RULES,
  step,
  sumPoints,
  viewOf,
} from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import type { CountConcept } from "@/hwatu/learn/count-core";
import { enumerateOdds } from "@/hwatu/learn/count-enumerate-suite";
import {
  boardProblems,
  flowProblems,
  monthCountProblems,
} from "@/hwatu/learn/realism";
import { toneProblems } from "@/study/tone";
import {
  answerSpreadFaults,
  guessMissesEnough,
  optionShortcutFaults,
  rankShortcutHits,
} from "@/tutorial/option-shortcuts";

import { minhwatuLessons } from "../tutorial";
import {
  allCountLessons,
  CAPTION,
  COUNT_SCENES,
  COUNT_STEP_FACTS,
  COUNT_STEP_QUIZ,
  PLACE_NAME,
} from "./count-lessons";
import {
  COUNT_CONCEPTS,
  type CountFact,
  type CountQuiz,
  type CountScene,
  countDeal,
  countState,
  countWith,
  FULL,
  fittingOptions,
  isProbability,
  knowingWithout,
  LEFT_CONCEPTS,
  ME,
  type MinhwatuCountConcept,
  MONTHS,
  monthAsked,
  ODDS_CONCEPTS,
  optionOf,
  toldCount,
  WHERES,
  type Where,
  WRONG_CALCS,
} from "./count-quiz";

const LESSONS = allCountLessons();
const QUIZZES = LESSONS.flatMap((lesson) =>
  lesson.steps.flatMap((s, i) => {
    if (s.kind !== "quiz") return [];
    const data = COUNT_STEP_QUIZ.get(s);
    if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${lesson.id} ${i}`);
    return [{ lesson, step: s, data, name: `${lesson.id} ${i + 1}쪽` }];
  }),
);
const CONCEPTS_OF: Record<string, readonly MinhwatuCountConcept[]> = {
  "count-left": LEFT_CONCEPTS,
  "count-odds": ODDS_CONCEPTS,
};

/* ---------- 엔진 화면에서 따로 세기(단원 코드의 셈을 쓰지 않는다) ---------- */

/** 엔진 화면과 컴퓨터의 못 본 카드 셈(`unseenCards`)으로 센 장수 */
function engineCounts(state: MinhwatuState) {
  const view = viewOf(state, ME);
  const unseenIds = unseenCards(view);
  return {
    unseenIds,
    left: (m: Month) => unseenIds.filter((id) => monthOf(id) === m),
    unseen: unseenIds.length,
    hands: view.handCounts,
    deck: view.deckCount,
  };
}

/** 문제가 묻는 값을 엔진 화면·카드 점수·늘어놓고 세기로 */
function engineValue(q: CountQuiz): number {
  const e = engineCounts(countState(q.scene));
  if (q.asked === "unseen") return e.unseen;
  const m = monthAsked(q);
  const next = e.hands[1] ?? 0;
  const both = next + (e.hands[2] ?? 0);
  switch (q.asked) {
    case "left":
      return e.left(m).length;
    case "leftPoints":
      return e.left(m).reduce((n, id) => n + cardPoints(id), 0);
    case "flip":
      return enumerateOdds(e.unseenIds, both, m).flip;
    case "heldNext":
      return enumerateOdds(e.unseenIds, next, m).held;
    case "noneAny":
      return enumerateOdds(e.unseenIds, both, m).none;
    case "heldAny":
      return enumerateOdds(e.unseenIds, both, m).held;
  }
}

/* ---------- 고정 씨앗으로 실제 판을 둬 내 차례 장면을 뽑는다 ---------- */

function playedScenes(games: number): CountScene[] {
  const out: CountScene[] = [];
  for (let g = 0; g < games; g++) {
    const rng = createRng(4650 + g);
    let s = createMatch({ ...STANDARD_RULES, rounds: 1 }, 9000 + g).state;
    while (s.phase === "play" || s.phase === "pick") {
      const seat = s.turn;
      const view = viewOf(s, seat);
      if (seat === ME && s.phase === "play") {
        const mine = view.hand.length;
        out.push({
          hand: [...view.hand],
          before: view.handCounts.filter((c, i) => i !== ME && c < mine)
            .length as 0 | 1 | 2,
          floor: [...view.floor],
          captured: [
            [...(view.captured[0] ?? [])],
            [...(view.captured[1] ?? [])],
            [...(view.captured[2] ?? [])],
          ],
        });
      }
      const r = step(s, seat, minhwatuIntermediateBot.decide(view, rng));
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
  }
  return out;
}
const PLAYED = playedScenes(40);

describe("판정은 엔진과 같다", () => {
  it("모든 개념을 아는 셈: 달마다 못 본 카드·못 본 카드 장수·남의 손패·더미는 엔진 화면과 컴퓨터의 못 본 카드 셈과 같다(문제 장면과 고정 씨앗으로 둔 판 마흔의 내 차례 모두)", () => {
    const scenes = [...QUIZZES.map((q) => q.data.scene), ...PLAYED];
    expect(PLAYED.length).toBeGreaterThan(200);
    for (const scene of scenes) {
      const e = engineCounts(countState(scene));
      const v = countWith(scene, FULL);
      for (const m of MONTHS)
        expect([...v.unseenOf(m)].sort(), `${m}월`).toEqual(
          [...e.left(m)].sort(),
        );
      expect(v.unseen).toBe(e.unseen);
      expect(v.hidden(false)).toBe(e.hands[1]);
      expect(v.hidden(true)).toBe((e.hands[1] ?? 0) + (e.hands[2] ?? 0));
      expect((e.hands[1] ?? 0) + (e.hands[2] ?? 0) + e.deck).toBe(e.unseen);
    }
  });

  it("둬 본 판의 장면을 문제 장면 꼴로 옮겨 엔진에 넣으면 같은 판이다(채운 카드 수가 맞는다)", () => {
    for (const scene of PLAYED) {
      expect(countDeal(scene).extra).toBe(0);
      const view = viewOf(countState(scene), ME);
      expect([...view.hand].sort()).toEqual([...scene.hand].sort());
      expect(view.floor).toEqual(scene.floor);
    }
  });

  it("확률: 모든 개념을 아는 셈은 못 본 카드를 늘어놓고 센 값과 같다(문제 장면과 둬 본 판, 달마다)", () => {
    const scenes = [
      ...QUIZZES.map((q) => q.data.scene),
      ...PLAYED.slice(0, 60),
    ];
    for (const scene of scenes) {
      const e = engineCounts(countState(scene));
      const v = countWith(scene, FULL);
      const next = e.hands[1] ?? 0;
      const both = next + (e.hands[2] ?? 0);
      for (const m of MONTHS) {
        const one = enumerateOdds(e.unseenIds, next, m);
        const two = enumerateOdds(e.unseenIds, both, m);
        if (e.deck > 0) expect(v.flip(m)).toBeCloseTo(two.flip, 12);
        expect(v.none(m, false)).toBeCloseTo(one.none, 12);
        expect(v.held(m, false)).toBeCloseTo(one.held, 12);
        expect(v.none(m, true)).toBeCloseTo(two.none, 12);
        expect(v.held(m, true)).toBeCloseTo(two.held, 12);
      }
    }
  });
});

describe("정답과 보기", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 엔진 화면·늘어놓고 세기로 센 값과 같은 보기는 단원 정답 하나뿐이고, 보기는 작은 값부터 서로 다르다",
    (_name, q) => {
      expect(fittingOptions(q.data, q.step.options, FULL)).toEqual([
        q.step.answer,
      ]);
      expect(q.step.options[q.step.answer]).toBe(
        optionOf(q.data.asked, engineValue(q.data)),
      );
      expect(new Set(q.step.options).size).toBe(q.step.options.length);
      const ns = q.step.options.map((o) => Number(o.replace(/[장점%]/g, "")));
      expect(ns).toEqual([...ns].sort((a, b) => a - b));
      expect(q.step.ordered).toBe(true);
      expect(q.step.options.length).toBeGreaterThanOrEqual(3);
    },
  );

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 오답은 모두 이름 붙은 틀린 셈이 낸 값이다(값을 지어 채우지 않는다)",
    (_name, q) => {
      const named = new Set(
        WRONG_CALCS.flatMap((w) => {
          const v = w.value(q.data);
          return v === null ? [] : [optionOf(q.data.asked, v)];
        }),
      );
      for (const [i, o] of q.step.options.entries())
        if (i !== q.step.answer) expect(named, o).toContain(o);
    },
  );

  it("틀린 셈은 이름이 모두 다르고, 개념 셈은 그 개념만 모르는 셈이다", () => {
    expect(new Set(WRONG_CALCS.map((w) => w.name)).size).toBe(
      WRONG_CALCS.length,
    );
    for (const w of WRONG_CALCS) {
      if (!w.concept) continue;
      for (const { data } of QUIZZES) {
        const v = w.value(data);
        if (v !== null)
          expect(optionOf(data.asked, v)).toBe(
            optionOf(data.asked, conceptValue(data, w.concept)),
          );
      }
    }
  });
});

/** 그 개념만 모르는 셈의 값(공용 셈을 묻는 것마다 따로 불러 센다) */
function conceptValue(q: CountQuiz, concept: CountConcept): number {
  const v = countWith(q.scene, knowingWithout(concept));
  if (q.asked === "unseen") return v.unseenCounted;
  const m = monthAsked(q);
  switch (q.asked) {
    case "left":
      return v.left(m);
    case "leftPoints":
      return sumPoints(v.unseenOf(m));
    case "flip":
      return v.flip(m);
    case "heldNext":
      return v.held(m, false);
    case "noneAny":
      return v.none(m, true);
    case "heldAny":
      return v.held(m, true);
  }
}

describe("반올림 근처는 피한다", () => {
  const odds = QUIZZES.filter((q) => isProbability(q.data.asked));

  it("확률 문제의 보기는 서로 3%p 이상 떨어지고, 0%·100%가 없으며, 정답의 정확한 값은 반올림 경계(.5)에서 0.1%p 넘게 떨어진다", () => {
    expect(odds.length).toBeGreaterThan(0);
    for (const { name, step: st, data } of odds) {
      const values = st.options.map((o) => Number(o.replace("%", "")));
      for (const [i, a] of values.entries()) {
        expect(a, name).toBeGreaterThan(0);
        expect(a, name).toBeLessThan(100);
        for (const b of values.slice(i + 1))
          expect(Math.abs(a - b), `${name} ${a}·${b}`).toBeGreaterThanOrEqual(
            3,
          );
      }
      const exact = engineValue(data) * 100;
      const frac = exact - Math.floor(exact);
      expect(Math.abs(frac - 0.5), `${name} ${exact}`).toBeGreaterThan(0.1);
    }
  });

  it("하나라도 쥐었을 확률은 반올림한 「하나도 쥐지 않았을 확률」을 100%에서 뺀 값과 같다(풀이를 따라 셈해도 같다)", () => {
    for (const { name, data } of odds) {
      if (data.asked !== "heldNext" && data.asked !== "heldAny") continue;
      const all = data.asked === "heldAny";
      const v = countWith(data.scene, FULL);
      const m = monthAsked(data);
      expect(Math.round(v.held(m, all) * 100), name).toBe(
        100 - Math.round(v.none(m, all) * 100),
      );
    }
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(QUIZZES.map((q) => [q.name, q.data.concept, q] as const))(
    "%s(%s): 그 개념만 모르는 셈은 틀린 보기 하나를 고르고, 같은 단원의 다른 개념만 모르는 셈은 정답을 고른다",
    (_name, concept, q) => {
      const picked = fittingOptions(
        q.data,
        q.step.options,
        knowingWithout(concept),
      );
      expect(picked).toHaveLength(1);
      expect(picked).not.toEqual([q.step.answer]);
      for (const other of CONCEPTS_OF[q.lesson.id] ?? [])
        if (other !== concept)
          expect(
            fittingOptions(q.data, q.step.options, knowingWithout(other)),
            other,
          ).toEqual([q.step.answer]);
    },
  );

  it("단원마다 개념은 그 단원 문제에만 쓰이고, 개념마다 문제가 넷 이상이다", () => {
    for (const lesson of LESSONS) {
      const mine = QUIZZES.filter((q) => q.lesson === lesson);
      const concepts = CONCEPTS_OF[lesson.id] ?? [];
      for (const q of mine) expect(concepts).toContain(q.data.concept);
      for (const c of concepts)
        expect(
          mine.filter((q) => q.data.concept === c).length,
          c,
        ).toBeGreaterThanOrEqual(4);
    }
    expect(Object.values(CONCEPTS_OF).flat().sort()).toEqual(
      [...COUNT_CONCEPTS].sort(),
    );
  });

  it.each(LESSONS.map((l) => [l.id, l] as const))(
    "%s: 단원의 개념을 모두 모르는 셈은 그 단원 문제의 반 넘게 틀린다",
    (id, lesson) => {
      const naive = knowingWithout(...(CONCEPTS_OF[id] ?? []));
      const mine = QUIZZES.filter((q) => q.lesson === lesson);
      const wrong = mine.filter(
        (q) =>
          !fittingOptions(q.data, q.step.options, naive).includes(
            q.step.answer,
          ),
      );
      expect(wrong.length).toBeGreaterThan(mine.length / 2);
    },
  );
});

describe("지름길: 보기 겉모습만 보는 풀이는 많이 맞히지 못한다", () => {
  const GROUPS = LESSONS.flatMap((lesson) => {
    const mine = QUIZZES.filter((q) => q.lesson === lesson);
    return [
      [lesson.id, mine] as const,
      ...(CONCEPTS_OF[lesson.id] ?? []).map(
        (c) =>
          [
            `${lesson.id} ${c}`,
            mine.filter((q) => q.data.concept === c),
          ] as const,
      ),
    ];
  });
  it.each(GROUPS)(
    "%s 묶음: 보기 글·수·자리·글자 수로 빼고 고르기와 순위(가장 작은·큰·가운데·k번째)가 모두 3분의 2에 못 미친다(여럿이면 기대값)",
    (_name, qs) => {
      const problems = qs.map((q) => ({
        options: q.step.options,
        answer: q.step.answer,
      }));
      expect(problems.length).toBeGreaterThanOrEqual(4);
      expect(optionShortcutFaults(problems)).toEqual([]);
      expect(answerSpreadFaults(problems)).toEqual([]);
      for (const h of rankShortcutHits(
        problems.map((p) => ({ rank: p.answer, count: p.options.length })),
      ))
        expect(guessMissesEnough(h.hits, h.total), `${h.name} ${h.hits}`).toBe(
          true,
        );
    },
  );
});

/* ---------- 글 속 숫자 ---------- */

/** 엔진 화면에서 그곳에 보이는 카드 */
function viewIds(scene: CountScene, where: Where): string[] {
  const view = viewOf(countState(scene), ME);
  switch (where) {
    case "hand":
      return view.hand;
    case "floor":
      return view.floor;
    case "mine":
      return view.captured[0] ?? [];
    case "next":
      return view.captured[1] ?? [];
    case "last":
      return view.captured[2] ?? [];
  }
}

const KIND_OF_CARD = (id: string) => cardOf(id).kind;

function computed(fact: CountFact): string {
  switch (fact.kind) {
    case "total":
      return `${HWATU_DECK.length}장`;
    case "perMonth":
      return `${HWATU_DECK.filter((c) => c.month === 1).length}장`;
    case "kind":
      return `${cardPoints(fact.card)}점`;
    case "certain":
      return "100%";
    case "never":
      return "0%";
    case "hundred":
      return "100";
    case "month":
      return `${fact.month}월`;
    case "seen":
      return `${viewIds(fact.scene, fact.where).filter((id) => monthOf(id) === fact.month).length}장`;
    case "left":
      return `${engineCounts(countState(fact.scene)).left(fact.month).length}장`;
    case "unseen":
      return `${engineCounts(countState(fact.scene)).unseen}장`;
    case "deck":
      return `${engineCounts(countState(fact.scene)).deck}장`;
    case "hand":
      return `${engineCounts(countState(fact.scene)).hands[fact.seat]}장`;
    case "hidden": {
      const h = engineCounts(countState(fact.scene)).hands;
      return `${(h[1] ?? 0) + (fact.all ? (h[2] ?? 0) : 0)}장`;
    }
    case "leftKind":
      return `${
        engineCounts(countState(fact.scene))
          .left(fact.month)
          .filter((id) => KIND_OF_CARD(id) === KIND_OF_CARD(fact.card)).length
      }장`;
    case "leftPoints":
      return `${sumPoints(engineCounts(countState(fact.scene)).left(fact.month))}점`;
    case "fraction": {
      const e = engineCounts(countState(fact.scene));
      return `${e.left(fact.month).length}/${e.unseen}`;
    }
    case "chain": {
      const e = engineCounts(countState(fact.scene));
      const u = e.left(fact.month).length;
      const hidden = (e.hands[1] ?? 0) + (fact.all ? (e.hands[2] ?? 0) : 0);
      const parts: string[] = [];
      for (let i = 0; i < hidden; i++)
        parts.push(`${e.unseen - u - i}/${e.unseen - i}`);
      return parts.join(" × ");
    }
    case "percent": {
      const e = engineCounts(countState(fact.scene));
      const next = e.hands[1] ?? 0;
      const both = next + (e.hands[2] ?? 0);
      const m = fact.month;
      const p =
        fact.asked === "flip"
          ? enumerateOdds(e.unseenIds, both, m).flip
          : fact.asked === "heldNext"
            ? enumerateOdds(e.unseenIds, next, m).held
            : fact.asked === "noneNext"
              ? enumerateOdds(e.unseenIds, next, m).none
              : fact.asked === "noneAny"
                ? enumerateOdds(e.unseenIds, both, m).none
                : enumerateOdds(e.unseenIds, both, m).held;
      return `${Math.round(p * 100)}%`;
    }
  }
}

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진으로 다시 센다", () => {
  const facts = LESSONS.flatMap((l) =>
    l.steps.flatMap((s) => COUNT_STEP_FACTS.get(s) ?? []),
  );

  it("근거 항목의 값은 엔진·카드 자료·늘어놓고 세기로 따로 센 값이다", () => {
    expect(facts.length).toBeGreaterThan(QUIZZES.length * 3);
    for (const f of facts) expect(f.shown, `${f.kind}`).toBe(computed(f));
  });

  it("근거 항목이 채운 자리를 지우면 숫자도 수 낱말도 남지 않는다", () => {
    for (const lesson of LESSONS) {
      expect(`${lesson.title} ${lesson.summary}`).not.toMatch(/\d/);
      for (const st of lesson.steps) {
        let rest =
          st.kind === "explain"
            ? [st.title, ...st.body].join("\n")
            : [st.question, st.explain].join("\n");
        for (const fact of COUNT_STEP_FACTS.get(st) ?? [])
          rest = rest.replace(toldCount(fact), "");
        expect(rest, rest).not.toMatch(/\d/);
        expect(rest, rest).not.toMatch(
          /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|배)(?![가-힣])/,
        );
      }
    }
  });

  /** 풀이에 보인 숫자만으로 다시 셈한다(반올림한 값으로) */
  const num = (shown: string) => Number(shown.replace(/[장점%월]/g, ""));
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 풀이에 보인 숫자로 다시 셈해도 정답 보기가 나온다",
    (_name, { step: st, data }) => {
      const fs = COUNT_STEP_FACTS.get(st) ?? [];
      const of = (kind: CountFact["kind"]) => fs.filter((f) => f.kind === kind);
      const one = (kind: CountFact["kind"]) => {
        const f = of(kind)[0];
        if (!f) throw new Error(`풀이에 ${kind} 값이 없다`);
        return num(f.shown);
      };
      const answer = st.options[st.answer] as string;
      if (isProbability(data.asked) || data.asked === "unseen") {
        // 지우 손패 + 하준 손패 + 더미 = 못 본 카드
        const hands = of("hand").slice(-2);
        expect(hands).toHaveLength(2);
        expect(
          hands.reduce((n, f) => n + num(f.shown), 0) +
            num(of("deck").at(-1)?.shown ?? ""),
        ).toBe(one("unseen"));
      }
      if (data.asked === "unseen") {
        expect(`${one("unseen")}장`).toBe(answer);
        return;
      }
      // 그 달 장수 − 보이는 곳마다 장수 = 못 본 장수
      const left =
        one("perMonth") - of("seen").reduce((n, f) => n + num(f.shown), 0);
      expect(left).toBe(one("left"));
      if (data.asked === "left") expect(`${left}장`).toBe(answer);
      if (data.asked === "leftPoints") {
        // 종류마다 장수 × 한 장 점수를 더한다(물음 첫 사실 「카드 점수」의 근거는 풀이 끝 쪽에 있다)
        const kinds = of("leftKind");
        const per = of("kind").slice(-kinds.length);
        const sum = kinds.reduce(
          (n, f, i) => n + num(f.shown) * num(per[i]?.shown ?? "0"),
          0,
        );
        expect(kinds.reduce((n, f) => n + num(f.shown), 0)).toBe(left);
        expect(`${sum}점`).toBe(answer);
        expect(one("leftPoints")).toBe(sum);
      }
      if (data.asked === "flip") {
        const [a, b] = (of("fraction")[0]?.shown ?? "").split("/").map(Number);
        expect(`${Math.round(((a as number) / (b as number)) * 100)}%`).toBe(
          answer,
        );
      }
      if (data.asked !== "flip" && isProbability(data.asked)) {
        const chain = (of("chain")[0]?.shown ?? "").split(" × ").map((x) => {
          const [a, b] = x.split("/").map(Number);
          return (a as number) / (b as number);
        });
        expect(chain).toHaveLength(one("hidden"));
        const none = Math.round(chain.reduce((p, x) => p * x, 1) * 100);
        const percents = of("percent");
        expect(percents[0]?.shown).toBe(`${none}%`);
        if (data.asked === "noneAny") expect(`${none}%`).toBe(answer);
        else {
          expect(`${one("certain") - none}%`).toBe(answer);
          expect(percents[1]?.shown).toBe(answer);
        }
      }
    },
  );

  it("어림한 값에만 「약」을 붙인다", () => {
    for (const { step: st } of QUIZZES)
      for (const f of COUNT_STEP_FACTS.get(st) ?? []) {
        if (f.kind !== "percent") continue;
        const p = Number(computedExact(f)) * 100;
        const exact = Math.abs(p - Math.round(p)) < 1e-9;
        expect(st.explain.includes(`약 ${toldCount(f)}`), f.shown).toBe(!exact);
      }
  });
});

function computedExact(f: Extract<CountFact, { kind: "percent" }>): number {
  const v = countWith(f.scene, FULL);
  switch (f.asked) {
    case "flip":
      return v.flip(f.month);
    case "heldNext":
      return v.held(f.month, false);
    case "noneNext":
      return v.none(f.month, false);
    case "noneAny":
      return v.none(f.month, true);
    case "heldAny":
      return v.held(f.month, true);
  }
}

/* ---------- 장면 ---------- */

/** 처음 나누는 장수(셋이서) */
const DEAL = DEAL_SIZES[3];

/** 장면이 실제 판에서 나올 수 있는지(셋이서, 내 차례를 시작할 때) */
function realismProblems(scene: CountScene): string[] {
  const out: string[] = [];
  const deal = countDeal(scene);
  if (deal.extra !== 0) out.push(`장수가 ${deal.extra}장 어긋난다`);
  out.push(
    ...boardProblems({
      captured: scene.captured,
      others: [...scene.floor, ...deal.hands.flat(), ...deal.deck],
    }),
  );
  // 지난 차례 수: 사람마다 낸 장수 = 처음 손패 − 지금 손패. 한 차례에 낸 카드·뒤집은 카드 두 번 먹을 수 있다
  const hands = deal.hands.map((h) => h.length);
  const turns = hands.map((h) => DEAL.hand - h);
  out.push(
    ...monthCountProblems(
      scene.captured,
      turns.map((t) => 2 * t),
    ),
  );
  out.push(
    ...flowProblems({
      floor: scene.floor.length,
      captured: scene.captured.flat().length,
      firstFloor: DEAL.floor,
      played: 2 * turns.reduce((a, b) => a + b, 0),
    }),
  );
  if (floorHasFour(scene.floor)) out.push("바닥에 같은 달 넉 장");
  // 먹은 패가 있는 자리는 한 번은 냈다
  for (const [seat, pile] of scene.captured.entries())
    if (pile.length > 0 && (turns[seat] ?? 0) === 0)
      out.push(`${seat}번 자리가 내지 않고 먹었다`);
  return out;
}

describe("실제 판에서 나올 수 있는 장면", () => {
  it("문제 장면은 48장을 모두 쓰고, 달마다 먹은 패·바닥·먹은 패 장수·먹은 달 수가 판의 흐름에 맞는다", () => {
    const scenes = [
      ...Object.entries(COUNT_SCENES),
      ...QUIZZES.map((q) => [q.name, q.data.scene] as const),
    ];
    const problems = Object.fromEntries(
      scenes
        .map(([name, s]) => [name, realismProblems(s)] as const)
        .filter(([, p]) => p.length > 0),
    );
    expect(problems).toEqual({});
  });

  it("둬 본 판의 장면도 이 판정을 지난다(판정이 실제 판을 잘못 잡지 않는다)", () => {
    for (const s of PLAYED)
      expect(realismProblems(s), JSON.stringify(s)).toEqual([]);
  });

  it("판정은 한 달을 홀수로 먹은 장면·카드가 모자란 장면을 잡는다", () => {
    const base = PLAYED.find((s) => s.captured[0].length >= 2) as CountScene;
    expect(realismProblems(base)).toEqual([]);
    const dropped = base.captured[0][0] as string;
    expect(
      realismProblems({
        ...base,
        captured: [
          base.captured[0].slice(1),
          base.captured[1],
          base.captured[2],
        ],
      }).some((p) => p.includes(`${monthOf(dropped)}월`)),
    ).toBe(true);
    expect(realismProblems({ ...base, hand: base.hand.slice(1) })).not.toEqual(
      [],
    );
  });
});

describe("질문이 말하는 장면은 그림과 맞는다", () => {
  it("그림: 곳마다 한 줄(내 손패·바닥·내 먹은 패·지우 먹은 패·하준 먹은 패), 그림 위에 「셋이서」", () => {
    for (const { step: st, data } of QUIZZES) {
      const rows = st.scene?.rows ?? [];
      expect(st.scene?.caption).toBe(CAPTION);
      expect(rows.map((r) => r.label)).toEqual(
        WHERES.map((w) => PLACE_NAME[w]),
      );
      for (const [i, w] of WHERES.entries())
        expect(rows[i]?.cards.map((c) => c.id)).toEqual(
          w === "hand" ? data.scene.hand : viewIds(data.scene, w),
        );
    }
  });

  it("그림 속 글(줄 이름·인원)에 숫자·정답 보기가 없다", () => {
    for (const { step: st } of QUIZZES) {
      const text = [
        st.scene?.caption ?? "",
        ...(st.scene?.rows ?? []).map((r) => r.label ?? ""),
      ].join(" ");
      expect(text).not.toMatch(/\d/);
      expect(text).not.toContain(st.options[st.answer]);
    }
  });

  it("정답에 닿는 판 사정은 물음에 있다: 확률·못 본 카드 장수 문제는 지우·하준 손패와 더미 장수, 달을 묻는 문제는 그 달", () => {
    for (const { name, step: st, data } of QUIZZES) {
      const q = st.question;
      const counts = isProbability(data.asked) || data.asked === "unseen";
      expect(q.includes("지우 손패는"), name).toBe(counts);
      expect(q.includes("하준 손패는"), name).toBe(counts);
      expect(q.includes("더미는"), name).toBe(counts);
      if (data.asked === "unseen") expect(q, name).not.toMatch(/\d+월/);
      else expect(q, name).toContain(`${monthAsked(data)}월`);
    }
  });
});

/**
 * 개념마다 그 개념을 가르치는 설명 글. 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절)
 * 문제가 기대는 사실(그 개념을 모르면 답이 바뀌는 개념 모두)은 그 단원의 설명 쪽에 있어야 한다
 */
const TAUGHT_BY: Partial<Record<CountConcept, RegExp>> = {
  hand: /앞면이 보이는 카드는 내 손패/,
  floor: /앞면이 보이는 카드는 내 손패, 바닥/,
  theirs: /지우와 하준이 먹은 패도 앞면이 보여요/,
  mixed:
    /못 본 카드 장수는 지우 손패 장수, 하준 손패 장수, 더미 장수를 더한 것과 같아요/,
  "unseen-hands":
    /못 본 카드 장수는 지우 손패 장수, 하준 손패 장수, 더미 장수를 더한 것과 같아요/,
  "flip-ratio": /못 본 그 달 카드 장수를 못 본 카드 장수로 나눈 것이에요/,
  "no-replace":
    /한 장을 따져 볼 때마다 못 본 카드도, 그 달이 아닌 카드도 하나씩 줄어요/,
  "at-least-one":
    /하나라도 쥐었을 확률은 \*\*100%\*\*에서 하나도 쥐지 않았을 확률을 빼요/,
  "all-hands": /곱하는 분수의 개수가 두 사람 손패 장수를 더한 만큼이에요/,
};
const CHECKED: readonly CountConcept[] = [
  "hand",
  "floor",
  "theirs",
  "mixed",
  "unseen-hands",
  "flip-ratio",
  "no-replace",
  "at-least-one",
  "all-hands",
];

describe("단원은 아무 차례로 시작할 수 있다", () => {
  const explainText = (lesson: (typeof LESSONS)[number]) =>
    lesson.steps
      .flatMap((s) => (s.kind === "explain" ? s.body : []))
      .join("\n");

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 모르면 답이 바뀌는 개념은 모두 같은 단원 설명 쪽에 있다",
    (_name, { lesson, data, step: st }) => {
      const needed = CHECKED.filter(
        (c) =>
          !fittingOptions(data, st.options, knowingWithout(c)).includes(
            st.answer,
          ),
      );
      expect(needed).toContain(data.concept);
      for (const c of needed)
        expect(explainText(lesson), c).toMatch(TAUGHT_BY[c] as RegExp);
      // 점수 문제는 종류마다 카드 점수를 그 단원에서 알린다
      if (data.asked === "leftPoints")
        expect(explainText(lesson)).toMatch(/민화투의 \*\*카드 점수\*\*는 광/);
    },
  );

  it("확률 단원은 보이지 않는 카드가 고르게 섞여 있다는 가정과, 남이 낸 수로 짐작하지 않는다는 것을 밝힌다", () => {
    const odds = LESSONS.find((l) => l.id === "count-odds");
    const text = odds ? explainText(odds) : "";
    expect(text).toMatch(/고르게 섞여 있다고 봐요/);
    expect(text).toMatch(/짐작하는 것은 넣지 않아요/);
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

  it("단원 id와 문제 수, 배우기 목록 자리: 「바닥에 둘 때」와 「광 먼저냐 약 먼저냐」 사이에 차례로", () => {
    expect(LESSONS.map((l) => l.id)).toEqual(["count-left", "count-odds"]);
    expect(QUIZZES.length).toBeGreaterThanOrEqual(20);
    const ids = minhwatuLessons().map((l) => l.id);
    expect(ids.slice(ids.indexOf("strategy-floor") + 1)).toEqual([
      "count-left",
      "count-odds",
      "strategy-order",
      "last-two",
      "players",
      "review",
      "real",
    ]);
  });
});
