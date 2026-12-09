// 고스톱 「남은 패 세기·확률」 두 단원(count-lessons.ts)의 정답·숫자·장면을 엔진 화면과 늘어놓고 세기로 다시 확인하고,
// 문제마다 가르치는 개념 하나만 모르는 셈으로는 정답이 나오지 않는지 본다(고정 규칙 1절 「문제는 그 개념 때문에 풀린다」).
import { tableOf, unseenOfMonth } from "@game/gostop-ai";
import {
  createGostopScenario,
  createMatch,
  decisionFor,
  type GostopState,
  goThreshold,
  MATGO_RULES,
  scoreCaptured,
  step,
  viewOf,
} from "@game/gostop-engine";
import { cardOf, HWATU_DECK, type Month, monthOf } from "@game/hwatu";
import { describe, expect, it } from "vitest";

import { boardProblems, gostopMovable } from "@/hwatu/learn/realism";
import { toneProblems } from "@/study/tone";

import { DEFAULT_GUKJIN } from "../settings";
import { GOSTOP_LESSONS } from "../tutorial";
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
  type CountConcept,
  type CountFact,
  type CountQuiz,
  type CountScene,
  countDeal,
  countState,
  countWith,
  FULL,
  fittingOptions,
  knowingWithout,
  ME,
  MONTHS,
  monthAsked,
  OPP,
  optionOf,
  percent,
  toldCount,
  WHERES,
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
const PROBABILITY = new Set(["flip", "ppeok", "held", "none"]);

/* ---------- 엔진 화면에서 따로 세기(단원 코드의 셈을 쓰지 않는다) ---------- */

/** 엔진 화면과 컴퓨터의 못 본 카드 셈으로 센 장수 */
function engineCounts(state: GostopState) {
  const view = viewOf(state, ME);
  const table = tableOf(view);
  const revealed = view.revealed[OPP] ?? [];
  return {
    left: (m: Month) => unseenOfMonth(m, table),
    unseenIds: [...table.unseen],
    unseen: table.unseen.size,
    opp: view.handCounts[OPP] ?? 0,
    deck: view.deckCount,
    revealed: revealed.length,
    hidden: (view.handCounts[OPP] ?? 0) - revealed.length,
  };
}

/**
 * 늘어놓고 세기: 못 본 카드를 하나씩 보며, 상대 손패의 모르는 자리(`hidden`장)에 들어가는 묶음을
 * 그 달 카드가 몇 장 들었는지로 나눠 센다. 묶음마다 나머지는 더미이고, 더미 맨 위는 더미 카드 가운데 어느 것이든 같은 몫이다
 */
function enumerate(unseenIds: readonly string[], hidden: number, m: Month) {
  const ways: number[][] = Array.from({ length: hidden + 1 }, () =>
    Array.from({ length: 5 }, () => 0),
  );
  (ways[0] as number[])[0] = 1;
  for (const id of unseenIds) {
    const isM = monthOf(id) === m ? 1 : 0;
    for (let j = hidden; j >= 1; j--)
      for (let k = 4; k >= isM; k--)
        (ways[j] as number[])[k] =
          ((ways[j] as number[])[k] ?? 0) +
          ((ways[j - 1] as number[])[k - isM] ?? 0);
  }
  const row = ways[hidden] as number[];
  const all = row.reduce((a, b) => a + b, 0);
  const u = unseenIds.filter((id) => monthOf(id) === m).length;
  const deck = unseenIds.length - hidden;
  return {
    none: (row[0] ?? 0) / all,
    held: row.slice(1).reduce((a, b) => a + b, 0) / all,
    flip: row.reduce((p, w, k) => p + (w * (u - k)) / deck, 0) / all,
  };
}

/** 문제가 묻는 값을 엔진 화면과 늘어놓고 세기로 */
function engineValue(q: CountQuiz): number {
  const e = engineCounts(countState(q.scene));
  if (q.asked === "unseen") return e.unseen;
  const m = monthAsked(q);
  if (q.asked === "left") return e.left(m);
  const odds = enumerate(e.unseenIds, e.hidden, m);
  return q.asked === "ppeok" ? odds.flip : odds[q.asked];
}

/* ---------- 고정 씨앗으로 실제 판을 둬 내 차례 장면을 뽑는다 ---------- */

const RULES = { ...MATGO_RULES, gukjin: DEFAULT_GUKJIN };

function playedScenes(rounds: number): CountScene[] {
  let seed = 20261209;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(next() * xs.length)] as T;
  const out: CountScene[] = [];
  for (let r = 0; r < rounds; r++) {
    let s = createMatch(RULES, 1000 + r).state;
    while (s.phase === "play") {
      const seat = s.turn;
      const d = decisionFor(s, seat);
      if (!d) break;
      if (d.kind === "play" && seat === ME && s.stage === "play" && !d.flip) {
        const view = viewOf(s, ME);
        out.push({
          hand: [...view.hand],
          before:
            (view.handCounts[OPP] ?? 0) < view.hand.length ? 1 : (0 as const),
          floor: [...view.floor],
          captured: [
            [...(view.captured[ME] ?? [])],
            [...(view.captured[OPP] ?? [])],
          ],
          revealed: [...(view.revealed[OPP] ?? [])],
        });
      }
      // 폭탄은 하지 않는다(더미만 뒤집는 차례가 생겨 손패·더미 장수가 판의 어디쯤인지와 달라진다)
      const action =
        d.kind === "play"
          ? (() => {
              const card = pick(d.cards);
              const shake = d.shakeable.includes(card) && next() < 0.8;
              return {
                type: "play" as const,
                card,
                ...(shake ? { shake } : {}),
              };
            })()
          : d.kind === "choose"
            ? { type: "choose" as const, card: pick(d.options) }
            : d.kind === "goStop"
              ? { type: next() < 0.5 ? ("go" as const) : ("stop" as const) }
              : null;
      if (!action) break;
      const res = step(s, seat, action);
      if (!res.ok) throw new Error(res.error);
      s = res.state;
    }
  }
  return out;
}

describe("판정은 엔진과 같다", () => {
  it("모든 개념을 아는 셈: 달마다 못 본 장수·못 본 카드·상대 손패·더미는 엔진 화면과 컴퓨터의 못 본 카드 셈과 같다(문제 장면과 고정 씨앗으로 둔 판 300개의 내 차례 모두)", () => {
    const played = playedScenes(300);
    const scenes = [...QUIZZES.map((q) => q.data.scene), ...played];
    let shaken = 0;
    for (const scene of scenes) {
      const e = engineCounts(countState(scene));
      const v = countWith(scene, FULL);
      for (const m of MONTHS) expect(v.left(m), `${m}월`).toBe(e.left(m));
      expect(v.unseen).toBe(e.unseen);
      expect(v.hidden).toBe(e.hidden);
      expect(e.opp - e.revealed + e.deck).toBe(e.unseen);
      if (e.revealed > 0) shaken++;
    }
    // 둬 본 판은 흔들어 보인 카드가 있는 장면도 지난다
    expect(played.length).toBeGreaterThan(1000);
    expect(shaken).toBeGreaterThan(20);
  });

  it("둬 본 판의 장면을 문제 장면 꼴로 옮겨 엔진에 넣으면 같은 판이다(채운 카드 수가 맞는다)", () => {
    for (const scene of playedScenes(300)) {
      expect(countDeal(scene).extra).toBe(0);
      const view = viewOf(countState(scene), ME);
      expect(view.hand).toEqual(scene.hand);
      expect(view.revealed[OPP]).toEqual(scene.revealed);
    }
  });

  it("확률: 모든 개념을 아는 셈은 못 본 카드를 늘어놓고 센 값과 같다(문제 장면과 둬 본 판, 달마다)", () => {
    const scenes = [...QUIZZES.map((q) => q.data.scene), ...playedScenes(60)];
    for (const scene of scenes) {
      const e = engineCounts(countState(scene));
      const v = countWith(scene, FULL);
      for (const m of MONTHS) {
        const odds = enumerate(e.unseenIds, e.hidden, m);
        expect(v.flip(m)).toBeCloseTo(odds.flip, 12);
        expect(v.none(m)).toBeCloseTo(odds.none, 12);
        expect(v.held(m)).toBeCloseTo(odds.held, 12);
      }
    }
  });
});

describe("정답은 따로 센 값 하나다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 엔진 화면·늘어놓고 세기로 센 값과 같은 보기는 단원 정답 하나뿐이다",
    (_name, q) => {
      expect(fittingOptions(q.data, FULL)).toEqual([q.step.answer]);
      expect(q.step.options[q.step.answer]).toBe(
        optionOf(q.data.asked, engineValue(q.data)),
      );
      expect(new Set(q.step.options).size).toBe(q.step.options.length);
    },
  );

  it("정답 자리와 정답 보기가 한쪽으로 몰리지 않는다(어느 것도 반을 넘지 않는다, 단원마다)", () => {
    for (const lesson of LESSONS) {
      const mine = QUIZZES.filter((q) => q.lesson === lesson);
      for (let i = 0; i < 4; i++)
        expect(
          mine.filter((q) => q.step.answer === i).length,
          `${lesson.id} ${i}번 자리`,
        ).toBeLessThanOrEqual(mine.length / 2);
      const values = mine.map((q) => q.step.options[q.step.answer]);
      for (const v of new Set(values))
        expect(
          values.filter((x) => x === v).length,
          `${lesson.id} ${v}`,
        ).toBeLessThan(mine.length / 2);
    }
  });

  it("남은 장수 문제는 0·1·2·3장 갈래를 모두 지난다", () => {
    const answers = new Set(
      QUIZZES.filter((q) => q.data.asked === "left").map(
        (q) => q.step.options[q.step.answer],
      ),
    );
    for (const n of ["0장", "1장", "2장", "3장"]) expect(answers).toContain(n);
  });
});

describe("반올림 근처는 피한다", () => {
  const odds = QUIZZES.filter((q) => PROBABILITY.has(q.data.asked));

  it("확률 문제의 보기는 서로 3%p 넘게 떨어지고, 정답의 정확한 값은 반올림 경계(.5)에서 0.1%p 넘게 떨어진다", () => {
    for (const { name, step: st, data } of odds) {
      const values = st.options.map((o) => Number(o.replace("%", "")));
      for (const [i, a] of values.entries())
        for (const b of values.slice(i + 1))
          expect(Math.abs(a - b), `${name} ${a}·${b}`).toBeGreaterThanOrEqual(
            3,
          );
      const exact = engineValue(data) * 100;
      const frac = exact - Math.floor(exact);
      expect(Math.abs(frac - 0.5), `${name} ${exact}`).toBeGreaterThan(0.1);
    }
  });

  it("하나라도 쥐었을 확률은 반올림한 「하나도 쥐지 않았을 확률」을 100%에서 뺀 값과 같다(풀이를 따라 셈해도 같다)", () => {
    for (const { name, data } of odds) {
      if (data.asked !== "held") continue;
      const v = countWith(data.scene, FULL);
      const m = monthAsked(data);
      expect(percent(v.held(m)), name).toBe(
        `${100 - Math.round(v.none(m) * 100)}%`,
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

  it("개념마다 문제가 있다", () => {
    const taught = new Set(QUIZZES.map((q) => q.data.concept));
    expect(COUNT_CONCEPTS.filter((c) => !taught.has(c))).toEqual([]);
  });

  /** 단원마다 중심 개념 */
  const CENTER: Record<string, CountConcept[]> = {
    "count-left": ["hand", "floor", "theirs", "revealed"],
    "count-odds": [
      "mixed",
      "flip-ratio",
      "no-replace",
      "at-least-one",
      "revealed-hand",
    ],
  };
  it("중심 개념은 모든 개념을 한 번씩 나눠 가진다", () => {
    expect(Object.values(CENTER).flat().sort()).toEqual(
      [...COUNT_CONCEPTS].sort(),
    );
  });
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

/* ---------- 글 속 숫자 ---------- */

/** 흔들기를 엔진 결정(`decisionFor`)으로 따로 묻는다: 같은 달 `n`장을 들면 흔들 수 있는가 */
function shakeableWith(n: number): boolean {
  const s = createGostopScenario({
    rules: MATGO_RULES,
    hands: [["03g", "03r", "03p", "03q"].slice(0, n).concat(["06p"]), ["10q"]],
    floor: ["08p"],
    deck: ["12a"],
  });
  const d = decisionFor(s, ME);
  return d?.kind === "play" && d.shakeable.length > 0;
}

function computed(fact: CountFact): string {
  switch (fact.kind) {
    case "total":
      return `${HWATU_DECK.length}장`;
    case "perMonth":
      return `${HWATU_DECK.filter((c) => c.month === 1).length}장`;
    case "shakeHeld":
      return `${[1, 2, 3, 4].find(shakeableWith)}장`;
    case "shakeShown": {
      const s = createGostopScenario({
        rules: MATGO_RULES,
        hands: [["03g", "03r", "03p", "06p"], ["10q"]],
        floor: ["08p"],
        deck: ["12a"],
      });
      const r = step(s, ME, { type: "play", card: "03r", shake: true });
      if (!r.ok) throw new Error(r.error);
      return `${r.state.revealed[ME]?.length}장`;
    }
    case "certain":
      return "100%";
    case "never":
      return "0%";
    case "hundred":
      return "100";
    case "month":
      return `${fact.month}월`;
    case "seen": {
      const ids = WHERES.includes(fact.where)
        ? viewIds(fact.scene, fact.where)
        : [];
      return `${ids.filter((id) => monthOf(id) === fact.month).length}장`;
    }
    case "place":
      return `${viewIds(fact.scene, fact.where).length}장`;
    case "left":
      return `${engineCounts(countState(fact.scene)).left(fact.month)}장`;
    case "unseen":
      return `${engineCounts(countState(fact.scene)).unseen}장`;
    case "opp":
      return `${engineCounts(countState(fact.scene)).opp}장`;
    case "deck":
      return `${engineCounts(countState(fact.scene)).deck}장`;
    case "revealedCount":
      return `${engineCounts(countState(fact.scene)).revealed}장`;
    case "hidden":
      return `${engineCounts(countState(fact.scene)).hidden}장`;
    case "fraction": {
      const e = engineCounts(countState(fact.scene));
      return `${e.left(fact.month)}/${e.unseen}`;
    }
    case "chain": {
      const e = engineCounts(countState(fact.scene));
      const u = e.left(fact.month);
      const parts: string[] = [];
      for (let i = 0; i < e.hidden; i++)
        parts.push(`${e.unseen - u - i}/${e.unseen - i}`);
      return parts.join(" × ");
    }
    case "percent": {
      const e = engineCounts(countState(fact.scene));
      const odds = enumerate(e.unseenIds, e.hidden, fact.month);
      return `${Math.round(odds[fact.asked] * 100)}%`;
    }
  }
}

/** 엔진 화면에서 그곳에 보이는 카드 */
function viewIds(scene: CountScene, where: (typeof WHERES)[number]): string[] {
  const view = viewOf(countState(scene), ME);
  switch (where) {
    case "hand":
      return view.hand;
    case "floor":
      return view.floor;
    case "mine":
      return view.captured[ME] ?? [];
    case "theirs":
      return view.captured[OPP] ?? [];
    case "revealed":
      return view.revealed[OPP] ?? [];
  }
}

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진으로 다시 센다", () => {
  const stepFacts = LESSONS.flatMap((l) =>
    l.steps.map((s) => ({ step: s, facts: COUNT_STEP_FACTS.get(s) ?? [] })),
  );
  const facts = stepFacts.flatMap((x) => x.facts);

  it.each(facts.map((f, i) => [`${i} ${f.kind} ${toldCount(f)}`, f] as const))(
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
        for (const fact of COUNT_STEP_FACTS.get(st) ?? [])
          rest = rest.replace(toldCount(fact), "");
        expect(rest, rest).not.toMatch(/\d/);
        expect(rest, rest).not.toMatch(
          /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|고|배)(?![가-힣])/,
        );
      }
    }
  });

  /** 풀이에 보인 숫자만으로 다시 셈한다(반올림한 값으로) */
  const num = (shown: string) => Number(shown.replace(/[장%월]/g, ""));
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 풀이에 보인 숫자로 다시 셈해도 정답 보기가 나온다",
    (_name, { step: st, data }) => {
      const fs = COUNT_STEP_FACTS.get(st) ?? [];
      const of = (kind: CountFact["kind"]): CountFact[] =>
        fs.filter((f) => f.kind === kind);
      const answer = st.options[st.answer] as string;
      const one = (kind: CountFact["kind"]) => {
        const f = of(kind)[0];
        if (!f) throw new Error(`풀이에 ${kind} 값이 없다`);
        return num(f.shown);
      };
      if (data.asked !== "unseen") {
        // 그 달 장수 − 보이는 곳마다 장수 = 못 본 장수
        const left =
          one("perMonth") - of("seen").reduce((n, f) => n + num(f.shown), 0);
        expect(left).toBe(one("left"));
        if (data.asked === "left") expect(`${left}장`).toBe(answer);
      }
      if (data.asked === "unseen") {
        const unseen =
          one("total") - of("place").reduce((n, f) => n + num(f.shown), 0);
        expect(`${unseen}장`).toBe(answer);
      }
      if (data.asked !== "left") {
        // 상대 손패 (− 흔들어 보인 카드) + 더미 = 못 본 카드
        const shown = of("revealedCount")[0];
        expect(one("opp") - (shown ? num(shown.shown) : 0) + one("deck")).toBe(
          one("unseen"),
        );
      }
      if (data.asked === "flip" || data.asked === "ppeok") {
        const [a, b] = (of("fraction")[0]?.shown ?? "").split("/").map(Number);
        expect(`${Math.round(((a as number) / (b as number)) * 100)}%`).toBe(
          answer,
        );
      }
      if (data.asked === "none" || data.asked === "held") {
        const chain = (of("chain")[0]?.shown ?? "").split(" × ").map((x) => {
          const [a, b] = x.split("/").map(Number);
          return (a as number) / (b as number);
        });
        expect(chain).toHaveLength(one("hidden"));
        const none = Math.round(chain.reduce((p, x) => p * x, 1) * 100);
        const percents = of("percent");
        expect(percents[0]?.shown).toBe(`${none}%`);
        if (data.asked === "none") expect(`${none}%`).toBe(answer);
        else {
          expect(`${one("certain") - none}%`).toBe(answer);
          expect(percents[1]?.shown).toBe(answer);
        }
      }
    },
  );

  it("어림한 값에만 「약」을 붙인다", () => {
    for (const { step: st, data } of QUIZZES) {
      if (!PROBABILITY.has(data.asked)) continue;
      for (const f of COUNT_STEP_FACTS.get(st) ?? []) {
        if (f.kind !== "percent") continue;
        const p = countWith(f.scene, FULL)[f.asked](f.month) * 100;
        const exact = Math.abs(p - Math.round(p)) < 1e-9;
        expect(st.explain.includes(`약 ${toldCount(f)}`), f.shown).toBe(!exact);
      }
    }
  });
});

/* ---------- 장면 ---------- */

/** 장면이 실제 판에서 나올 수 있는지(맞고, 내 차례를 시작할 때) */
function realismProblems(scene: CountScene): string[] {
  const out: string[] = [];
  const deal = countDeal(scene);
  const visible = [
    ...scene.hand,
    ...scene.floor,
    ...scene.captured.flat(),
    ...(scene.revealed ?? []),
  ];
  if (new Set(visible).size !== visible.length) out.push("겹친 카드");
  if (deal.extra !== 0) out.push(`장수가 ${deal.extra}장 어긋난다`);
  // 화투 공용 판정: 48장, 달마다 먹은 패 0·2·4장, 피가 아닌 카드는 먹은 자리에
  out.push(
    ...boardProblems({
      captured: scene.captured,
      others: [...scene.floor, ...scene.hand, ...deal.opp, ...deal.deck],
      movable: gostopMovable,
    }),
  );
  // 손패에 같은 달 넉 장이면 처음 받을 때 총통으로 끝났다. 바닥에 같은 달 넉 장은 없다
  for (const [who, cards] of [
    ["내 손패", scene.hand],
    ["상대 손패", deal.opp],
    ["바닥", scene.floor],
  ] as const)
    for (const m of MONTHS)
      if (cards.filter((id) => monthOf(id) === m).length === 4)
        out.push(`${who}에 ${m}월 넉 장`);
  // 두 사람 모두 고를 부르지 않았으니 기준 아래다
  const threshold = goThreshold(MATGO_RULES);
  for (const [seat, cards] of scene.captured.entries()) {
    const score = scoreCaptured(cards, DEFAULT_GUKJIN).total;
    if (score >= threshold)
      out.push(`${seat}번 자리가 고를 부르지 않고 ${score}점`);
  }
  // 흔들기: 같은 달 둘이 상대 손패에, 그때 낸 셋째는 바닥이나 먹은 패에 있다. 상대가 한 번은 냈다
  const revealed = scene.revealed ?? [];
  if (revealed.length > 0) {
    const m = monthOf(revealed[0] as string);
    if (!revealed.every((id) => monthOf(id) === m))
      out.push("흔들어 보인 카드의 달이 다르다");
    const played = [...scene.floor, ...scene.captured.flat()].filter(
      (id) => monthOf(id) === m,
    );
    if (played.length === 0) out.push("흔들 때 낸 카드가 보이지 않는다");
    if (countDeal(scene).opp.length >= 10) out.push("상대가 아직 내지 않았다");
  }
  if (scene.play !== undefined) {
    if (!scene.hand.includes(scene.play)) out.push("낼 카드가 손패에 없다");
    if (
      scene.floor.filter((id) => monthOf(id) === monthOf(scene.play as string))
        .length !== 1
    )
      out.push("낼 카드와 같은 달이 바닥에 하나가 아니다");
  }
  return out;
}

describe("실제 판에서 나올 수 있는 장면", () => {
  it("문제 장면은 48장을 모두 쓰고, 달마다 먹은 패·손패·바닥·점수·흔들기가 판의 흐름에 맞는다", () => {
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
    const played = playedScenes(100).filter(
      // 이 판정은 고를 부르지 않은 판만 본다
      (s) =>
        s.captured.every(
          (c) =>
            scoreCaptured(c, DEFAULT_GUKJIN).total < goThreshold(MATGO_RULES),
        ),
    );
    expect(played.length).toBeGreaterThan(300);
    for (const s of played)
      expect(realismProblems(s), JSON.stringify(s)).toEqual([]);
  });

  it("판정은 한 달을 홀수로 먹은 장면·카드가 모자란 장면·낸 카드 없는 흔들기를 잡는다", () => {
    const base = COUNT_SCENES.SHAKEN;
    expect(realismProblems(base)).toEqual([]);
    // 내 먹은 패의 9월 열끗을 뺀다
    expect(
      realismProblems({
        ...base,
        captured: [
          base.captured[0].filter((id) => id !== "09a"),
          base.captured[1],
        ],
      }),
    ).toContain("9월 먹은 패 1장");
    // 내 손패 하나를 빼면 판이 한 바퀴 뒤로 보여, 그림에 없는 카드 자리(상대 손패·더미)와 남은 카드 수가 어긋난다
    expect(realismProblems({ ...base, hand: base.hand.slice(1) })).toContain(
      "판 전체 44장",
    );
    // 흔들 때 낸 7월 피를 바닥에서 빼고 그 자리에 다른 달을 둔다
    expect(
      realismProblems({
        ...base,
        floor: base.floor.filter((id) => id !== "07p").concat("03q"),
      }),
    ).toContain("흔들 때 낸 카드가 보이지 않는다");
  });
});

describe("질문이 말하는 장면은 그림과 맞는다", () => {
  it("그림: 곳마다 한 줄(내 손패·바닥·내 먹은 패·상대 먹은 패, 흔들어 보인 카드는 있을 때만), 그림 위에 「맞고」", () => {
    for (const { step: st, data } of QUIZZES) {
      const { scene } = data;
      const rows = st.scene?.rows ?? [];
      expect(st.scene?.caption).toBe(CAPTION);
      const expected = WHERES.filter(
        (w) => w !== "revealed" || (scene.revealed ?? []).length > 0,
      );
      expect(rows.map((r) => r.label)).toEqual(
        expected.map((w) => PLACE_NAME[w]),
      );
      for (const [i, w] of expected.entries())
        expect(rows[i]?.cards.map((c) => c.id)).toEqual(viewIds(scene, w));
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

  it("정답에 닿는 판 사정은 물음에 있다: 확률·못 본 카드 문제는 상대 손패·더미 장수, 흔든 장면은 흔들기, 뻑 문제는 낼 카드의 달", () => {
    for (const { name, step: st, data } of QUIZZES) {
      const q = st.question;
      const has = (cond: boolean, word: string) =>
        expect(q.includes(word), `${name} ${word}: ${q}`).toBe(cond);
      has(data.asked !== "left", "상대 손패는");
      has(data.asked !== "left", "더미는");
      has((data.scene.revealed ?? []).length > 0, "흔들기를 했고");
      has(data.asked === "ppeok", "뻑");
      if (data.asked !== "unseen")
        expect(q, name).toContain(`${monthAsked(data)}월`);
    }
  });
});

/**
 * 개념마다 그 개념을 가르치는 설명 글. 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절)
 * 문제가 기대는 사실(그 개념을 모르면 답이 바뀌는 개념 모두)은 그 단원의 설명 쪽에 있어야 한다
 */
const TAUGHT_BY: Record<CountConcept, RegExp> = {
  hand: /앞면이 보이는 카드는 내 손패/,
  floor: /앞면이 보이는 카드는 내 손패, 바닥/,
  theirs: /나와 상대의 먹은 패예요/,
  revealed:
    /상대가 흔들어 보인 카드는 상대 손패에 남아 있지만, 앞면을 이미 보았으니 보이는 카드로 쳐요/,
  mixed:
    /못 본 카드 장수는 상대 손패에서 흔들어 보인 카드를 뺀 장수에 더미 장수를 더한 것과 같아요/,
  "flip-ratio": /못 본 그 달 카드 장수를 못 본 카드 장수로 나눈 것이에요/,
  "no-replace":
    /하나를 뒤집어 볼 때마다 못 본 카드도, 그 달이 아닌 카드도 하나씩 줄어요/,
  "at-least-one":
    /하나라도 쥐었을 확률은 \*\*100%\*\*에서 하나도 쥐지 않았을 확률을 빼요/,
  "revealed-hand":
    /상대 손패 가운데 내가 모르는 카드는 흔들어 보인 카드를 뺀 나머지예요/,
};

describe("단원은 아무 차례로 시작할 수 있다", () => {
  const explainText = (lesson: (typeof LESSONS)[number]) =>
    lesson.steps
      .flatMap((s) => (s.kind === "explain" ? s.body : []))
      .join("\n");

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 모르면 답이 바뀌는 개념은 모두 같은 단원 설명 쪽에 있다",
    (_name, { lesson, data, step: st }) => {
      const needed = COUNT_CONCEPTS.filter(
        (c) => !fittingOptions(data, knowingWithout(c)).includes(st.answer),
      );
      expect(needed).toContain(data.concept);
      for (const c of needed)
        expect(explainText(lesson), c).toMatch(TAUGHT_BY[c]);
    },
  );

  it("확률 단원은 보이지 않는 카드가 고르게 섞여 있다는 가정과, 상대가 낸 수로 짐작하지 않는다는 것을 밝힌다", () => {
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

  it("단원 id와 문제 수, 배우기 목록 자리: 실전 뒤에 차례로", () => {
    expect(LESSONS.map((l) => l.id)).toEqual(["count-left", "count-odds"]);
    expect(QUIZZES.length).toBeGreaterThanOrEqual(20);
    const ids = GOSTOP_LESSONS.map((l) => l.id);
    expect(ids.slice(ids.indexOf("real") + 1)).toEqual([
      "count-left",
      "count-odds",
    ]);
  });

  it("문제 카드 그림의 카드는 모두 화투 카드다", () => {
    for (const { step: st } of QUIZZES)
      for (const r of st.scene?.rows ?? [])
        for (const c of r.cards) expect(cardOf(c.id).id).toBe(c.id);
  });
});
