// 고스톱 「한 차례」 세 단원(turn-lessons.ts)의 정답·숫자·장면을 엔진 `step`으로 다시 확인하고,
// 문제마다 가르치는 개념 하나만 모르는 셈으로는 정답이 나오지 않는지 본다(고정 규칙 1절 「문제는 그 개념 때문에 풀린다」).
import {
  createGostopScenario,
  dealSizes,
  GOSTOP3_RULES,
  type GostopState,
  goThreshold,
  MATGO_RULES,
  scoreCaptured,
  settlementFor,
  step,
} from "@game/gostop-engine";
import { cardOf, HWATU_DECK, type Month, monthOf } from "@game/hwatu";
import { describe, expect, it } from "vitest";

import {
  boardProblems,
  gostopMovable,
  lastTurnProblems,
} from "@/hwatu/learn/realism";
import { toneProblems } from "@/study/tone";

import { GOSTOP_LESSONS } from "../tutorial";
import {
  allTurnLessons,
  PLAYERS_LABEL,
  TURN_STEP_FACTS,
  TURN_STEP_QUIZ,
} from "./turn-lessons";
import {
  AFTER_TEXT,
  countsOf,
  dealOf,
  engineOutcome,
  FULL,
  fittingOptions,
  isLastTurn,
  knowingWithout,
  ME,
  optionOf,
  rulesOf,
  sceneDeal,
  sceneState,
  seatName,
  TURN_CONCEPTS,
  type TurnConcept,
  type TurnFact,
  type TurnScene,
  toldTurn,
  turnAnswer,
  turnWith,
} from "./turn-quiz";

const LESSONS = allTurnLessons();
const QUIZZES = LESSONS.flatMap((lesson) =>
  lesson.steps.flatMap((s, i) => {
    if (s.kind !== "quiz") return [];
    const data = TURN_STEP_QUIZ.get(s);
    if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${lesson.id} ${i}`);
    return [{ lesson, step: s, data, name: `${lesson.id} ${i + 1}쪽` }];
  }),
);

/* ---------- 엔진에 따로 묻기(단원 코드의 장면 함수를 쓰지 않는다) ---------- */

const ids = HWATU_DECK.map((c) => c.id);

/** 맞고 상태를 엔진 장면 함수로 바로 만든다(상대 손패가 남아 마지막 차례가 아니다) */
function matgo(
  floor: string[],
  play: string,
  flip: string,
  captured: string[][],
  owner: number | null = null,
): GostopState {
  const s = createGostopScenario({
    rules: MATGO_RULES,
    hands: [[play], ["12r"]],
    floor,
    deck: [flip, "12a"],
    captured,
  });
  return { ...s, stacks: s.stacks.map((x) => ({ ...x, owner })) };
}
function played(s: GostopState, card: string) {
  const r = step(s, 0, { type: "play", card });
  if (!r.ok) throw new Error(r.error);
  return r;
}
const stolen = (r: ReturnType<typeof played>) =>
  r.events.filter((e) => e.type === "stolen").length;
const OPP = [[], ["04p", "04q", "05p", "05q"]];

/** 규칙 근거 항목의 값을 따로 센다 */
function computedRule(fact: TurnFact): string | null {
  switch (fact.kind) {
    case "deal": {
      const rules = fact.players === 2 ? MATGO_RULES : GOSTOP3_RULES;
      const size = dealSizes(rules);
      const deck = ids.length - fact.players * size.hand - size.floor;
      return `${fact.part === "hand" ? size.hand : fact.part === "floor" ? size.floor : deck}장`;
    }
    case "perMonth":
      return `${ids.filter((id) => cardOf(id).month === 1).length}장`;
    case "stackSize": {
      // 낸 카드가 바닥 하나와 맞고, 뒤집은 카드도 같은 달: 그 달이 바닥에 남는다
      const r = played(matgo(["01p", "07p"], "01g", "01q", OPP), "01g");
      return `${r.state.floor.filter((id) => /^01/.test(id)).length}장`;
    }
    case "eatAll": {
      const r = played(
        matgo(["01p", "01q", "01r", "07p"], "01g", "02a", OPP),
        "01g",
      );
      return `${r.state.captured[0]?.length}장`;
    }
    case "steal": {
      const r =
        fact.what === "jjok"
          ? played(matgo(["06p", "07p"], "01g", "01p", OPP), "01g")
          : fact.what === "ttadak"
            ? played(matgo(["01p", "01q", "07p"], "01g", "01r", OPP), "01g")
            : fact.what === "sweep"
              ? played(matgo(["01p", "02p"], "01g", "02a", OPP), "01g")
              : played(
                  matgo(
                    ["01p", "01q", "01r", "07p"],
                    "01g",
                    "02a",
                    OPP,
                    fact.what === "selfStack" ? 0 : 1,
                  ),
                  "01g",
                );
      return `${stolen(r)}장`;
    }
    case "threshold":
      return `${goThreshold(fact.players === 2 ? MATGO_RULES : GOSTOP3_RULES)}점`;
    case "nagari": {
      const s = {
        ...matgo([], "05p", "06p", [["01g", "03g", "08g", "11g"], ["04p"]]),
        nagari: fact.run,
      };
      const out = settlementFor(s, 0);
      return `${out.points / (out.breakdown?.total ?? 1)}배`;
    }
    default:
      return null;
  }
}

/* ---------- 시험 ---------- */

/** 고정 씨앗으로 한 차례 장면을 뽑는다(바닥·낼 카드·뒤집을 카드·먹은 패·뻑 주인·고·마지막 차례) */
function randomScenes(count: number): TurnScene[] {
  let seed = 20261209;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const out: TurnScene[] = [];
  while (out.length < count) {
    const deck = [...ids];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [deck[i], deck[j]] = [deck[j] as string, deck[i] as string];
    }
    const players: 2 | 3 = next() < 0.6 ? 2 : 3;
    // 바닥은 같은 달을 일부러 모아 둘·셋이 자주 나오게 한다
    const floorSize = Math.floor(next() * 9);
    const months = [1 + Math.floor(next() * 12), 1 + Math.floor(next() * 12)];
    const near = deck.filter((id) => months.includes(cardOf(id).month));
    const floor = [
      ...new Set([...near.slice(0, Math.floor(next() * 4)), ...deck]),
    ]
      .slice(0, floorSize)
      .filter((id, _i, all) => {
        const m = cardOf(id).month;
        return all.filter((x) => cardOf(x).month === m).length <= 3;
      });
    const rest = deck.filter((id) => !floor.includes(id));
    const play =
      next() < 0.6
        ? (rest.find((id) => months.includes(cardOf(id).month)) ??
          (rest[0] as string))
        : (rest[0] as string);
    const rest2 = rest.filter((id) => id !== play);
    const flip =
      next() < 0.5
        ? (rest2.find((id) => cardOf(id).month === cardOf(play).month) ??
          (rest2[0] as string))
        : (rest2[0] as string);
    const pool = rest2.filter((id) => id !== flip);
    const captured: string[][] = Array.from({ length: players }, () => []);
    for (const id of pool.slice(0, Math.floor(next() * 30)))
      captured[Math.floor(next() * players)]?.push(id);
    const owners: Partial<Record<Month, number>> = {};
    for (const m of new Set(floor.map((id) => cardOf(id).month)))
      if (floor.filter((id) => cardOf(id).month === m).length === 3) {
        const r = next();
        if (r < 0.66) owners[m] = Math.floor((r / 0.66) * players);
      }
    const last = next() < 0.3;
    out.push({
      players,
      left: last ? 1 : 5,
      before: last ? players - 1 : 0,
      floor,
      play,
      flip,
      captured,
      owners,
      ...(next() < 0.3
        ? { myGo: { count: 1, score: Math.floor(next() * 12) } }
        : {}),
    });
  }
  return out;
}

describe("판정은 엔진과 같다", () => {
  it("모든 개념을 아는 셈은 엔진 step과 같다: 문제 장면 모두와 고정 씨앗으로 뽑은 한 차례 장면 3천 개", () => {
    const scenes = [...QUIZZES.map((q) => q.data.scene), ...randomScenes(3000)];
    const kinds = new Set<string>();
    for (const scene of scenes) {
      const engine = engineOutcome(scene);
      expect(turnWith(scene, FULL), JSON.stringify(scene)).toEqual(engine);
      kinds.add(engine.after);
      if (engine.choose) kinds.add("choose");
      if (engine.pi >= 2) kinds.add("pi2");
    }
    // 뽑은 장면이 고르기·여러 장 받기·차례 뒤 네 갈래를 모두 지난다
    expect([...kinds].sort()).toEqual(
      ["choose", "goStop", "nagari", "next", "pi2", "stop"].sort(),
    );
  });
});

describe("정답은 엔진으로 센 하나다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 엔진 결과와 같은 보기는 단원 정답 하나뿐이다",
    (_name, q) => {
      expect(fittingOptions(q.data, FULL)).toEqual([q.step.answer]);
      expect(turnAnswer(q.data)).toBe(q.step.answer);
      expect(q.step.options[q.step.answer]).toBe(
        optionOf(q.data.asked, engineOutcome(q.data.scene)),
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
    expect(TURN_CONCEPTS.filter((c) => !taught.has(c))).toEqual([]);
  });

  /** 단원마다 중심 개념: 그 단원이 가르치는 규칙 전부 */
  const CENTER: Record<string, TurnConcept[]> = {
    "turn-cases": ["choose-two", "same-value", "match-three", "unowned-stack"],
    "turn-special": [
      "ppeok",
      "jjok",
      "ttadak",
      "stack",
      "self-stack",
      "sweep",
      "sweep-last",
      "steal-sum",
      "ssang-give",
      "no-pi",
      "each-opponent",
    ],
    "turn-gostop": [
      "threshold-matgo",
      "threshold-three",
      "go-higher",
      "last-turn-stop",
      "nagari-end",
    ],
  };
  it("중심 개념은 모든 개념을 한 번씩 나눠 가진다", () => {
    expect(Object.values(CENTER).flat().sort()).toEqual(
      [...TURN_CONCEPTS].sort(),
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

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진으로 다시 센다", () => {
  const stepFacts = LESSONS.flatMap((l) =>
    l.steps.map((s) => ({ step: s, facts: TURN_STEP_FACTS.get(s) ?? [] })),
  );
  const RULE_KINDS = new Set<TurnFact["kind"]>([
    "deal",
    "perMonth",
    "stackSize",
    "eatAll",
    "steal",
    "threshold",
    "nagari",
  ]);
  const ruleFacts = stepFacts
    .flatMap((x) => x.facts)
    .filter((f) => RULE_KINDS.has(f.kind));

  it.each(ruleFacts.map((f) => [`${f.kind} ${toldTurn(f)}`, f] as const))(
    "규칙: %s",
    (_told, fact) => {
      expect(fact.shown).toBe(computedRule(fact));
    },
  );

  it("문제 글의 값: 먹은 카드·받은 피·점수·달·고 점수는 장면을 엔진으로 따로 둬서 센 값이다", () => {
    let seen = 0;
    for (const { facts } of stepFacts)
      for (const f of facts) {
        if (f.kind === "month") {
          expect(f.shown).toBe(`${Number(f.card.slice(0, 2))}월`);
          seen++;
          continue;
        }
        if (f.kind === "goScore") {
          expect(f.shown).toBe(`${f.scene.myGo?.score}점`);
          seen++;
          continue;
        }
        if (f.kind !== "eat" && f.kind !== "pi" && f.kind !== "score") continue;
        const s = sceneState(f.scene);
        let r = step(s, ME, { type: "play", card: f.scene.play });
        const events = [];
        const picks = [...(f.scene.choose ?? [])];
        for (;;) {
          if (!r.ok) throw new Error(r.error);
          events.push(...r.events);
          if (r.state.stage !== "chooseHand" && r.state.stage !== "chooseFlip")
            break;
          r = step(r.state, ME, {
            type: "choose",
            card: picks.shift() ?? (r.state.pending?.options[0] as string),
          });
        }
        const value =
          f.kind === "eat"
            ? events.flatMap((e) =>
                e.type === "captured" && e.seat === ME ? e.cards : [],
              ).length
            : f.kind === "pi"
              ? events.filter((e) => e.type === "stolen" && e.to === ME).length
              : scoreCaptured(r.state.captured[ME] ?? [], "best").total;
        expect(f.shown).toBe(`${value}${f.kind === "score" ? "점" : "장"}`);
        seen++;
      }
    expect(seen).toBeGreaterThanOrEqual(QUIZZES.length);
  });

  it("근거 항목이 채운 자리를 지우면 숫자도 수 낱말도 남지 않는다", () => {
    for (const lesson of LESSONS) {
      expect(`${lesson.title} ${lesson.summary}`).not.toMatch(/\d/);
      // 미션 글은 판 장면의 카드(「8월 피」)를 가리키므로 보지 않는다. 미션 정답은 tutorial.test.ts가 엔진으로 둔다
      for (const st of lesson.steps) {
        if (st.kind === "mission") continue;
        let rest =
          st.kind === "explain"
            ? [st.title, ...st.body].join("\n")
            : [st.question, st.explain].join("\n");
        for (const fact of TURN_STEP_FACTS.get(st) ?? [])
          rest = rest.replace(toldTurn(fact), "");
        expect(rest, rest).not.toMatch(/\d/);
        expect(rest, rest).not.toMatch(
          /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|고|배)(?![가-힣])/,
        );
      }
    }
  });

  it("풀이 마지막 값은 정답 보기다(먹은 카드·받은 피를 묻는 문제)", () => {
    for (const { step: st, data } of QUIZZES) {
      if (data.asked !== "eat" && data.asked !== "pi") continue;
      const facts = TURN_STEP_FACTS.get(st) ?? [];
      const last = facts.at(-1);
      expect(last?.kind).toBe(data.asked);
      expect(last?.shown).toBe(st.options[st.answer]);
    }
  });
});

/** 장면이 실제 판에서 나올 수 있는지: 판의 어디쯤인지(`left`·`before`)로 센 장수와 흐름 */
function realismProblems(scene: TurnScene): string[] {
  const out: string[] = [];
  const deal = sceneDeal(scene);
  const visible = [
    ...scene.floor,
    scene.play,
    scene.flip,
    ...scene.captured.flat(),
  ];
  if (new Set(visible).size !== visible.length) out.push("겹친 카드");
  if (deal.extra !== 0) out.push(`장수가 ${deal.extra}장 어긋난다`);
  // 화투 공용 판정: 48장, 달마다 먹은 패 0·2·4장, 피가 아닌 카드는 먹은 자리에, 마지막 차례에 남은 카드는 달마다 짝수
  out.push(
    ...boardProblems({
      captured: deal.captured,
      others: [...scene.floor, ...deal.hands.flat(), ...deal.deck],
      movable: gostopMovable,
    }),
  );
  if (isLastTurn(scene))
    out.push(...lastTurnProblems([...scene.floor, scene.play, scene.flip]));
  // 손패에 같은 달 넉 장이면 처음 받을 때 총통으로 끝났다
  for (const [seat, hand] of deal.hands.entries())
    for (let m = 1; m <= 12; m++)
      if (hand.filter((id) => cardOf(id).month === m).length === 4)
        out.push(`${seat}번 자리 손패에 ${m}월 넉 장`);
  // 바닥: 같은 달 넉 장은 없고, 차례마다 많아야 둘씩 줄어든다
  for (let m = 1; m <= 12; m++)
    if (scene.floor.filter((id) => cardOf(id).month === m).length > 3)
      out.push(`바닥에 ${m}월 넉 장`);
  const first = dealOf(scene.players);
  const done = (first.hand - scene.left) * scene.players + (scene.before ?? 0);
  if (scene.floor.length < first.floor - 2 * done)
    out.push(`바닥 ${scene.floor.length}장은 ${done}차례 만에 너무 적다`);
  // 남이 싼 뻑: 그 사람이 앞에서 차례를 가졌다
  for (const owner of Object.values(scene.owners ?? {}))
    if (owner !== undefined && owner !== ME && done === 0)
      out.push("아무도 내지 않았는데 뻑이 있다");
  // 차례 앞 점수: 고를 부른 사람은 그때 점수 이하, 아니면 기준 아래
  const state = sceneState(scene);
  const threshold = goThreshold(rulesOf(scene));
  for (let seat = 0; seat < scene.players; seat++) {
    const score = scoreCaptured(deal.captured[seat] ?? [], "best").total;
    const went = (state.goCount[seat] ?? 0) > 0;
    if (
      went &&
      !(
        score <= (state.lastGoScore[seat] ?? 0) &&
        (state.lastGoScore[seat] ?? 0) >= threshold
      )
    )
      out.push(`${seat}번 자리 고 뒤 점수 ${score}`);
    if (!went && score >= threshold)
      out.push(`${seat}번 자리가 고를 부르지 않고 ${score}점`);
  }
  return out;
}

describe("실제 판에서 나올 수 있는 장면", () => {
  it("문제 장면은 48장을 모두 쓰고, 장수·바닥·뻑·점수가 판의 흐름에 맞는다", () => {
    const problems = Object.fromEntries(
      QUIZZES.map(
        (q) => [q.name, realismProblems(q.data.scene)] as const,
      ).filter(([, p]) => p.length > 0),
    );
    expect(problems).toEqual({});
  });

  it("판정은 카드가 모자란 장면·바닥이 너무 빨리 준 장면·고 없이 기준을 넘은 장면을 잡는다", () => {
    const good: TurnScene = {
      players: 2,
      left: 10,
      floor: ["05p", "05q", "05r", "01p", "02q", "07a", "09q", "11p"],
      play: "05a",
      flip: "03r",
      captured: [[], []],
    };
    expect(realismProblems(good)).toEqual([]);
    expect(realismProblems({ ...good, floor: good.floor.slice(2) })).toContain(
      "바닥 6장은 0차례 만에 너무 적다",
    );
    expect(realismProblems({ ...good, left: 9 })).toContain(
      "장수가 4장 어긋난다",
    );
    expect(
      realismProblems({
        ...good,
        left: 9,
        floor: ["02q", "07a", "09q", "11p"],
        captured: [["01g", "03g", "08g", "11g", "01r", "02r", "03r"], ["04p"]],
      }),
    ).toContain("0번 자리가 고를 부르지 않고 7점");
  });

  it("마지막 차례 장면은 손패·더미가 모두 이 차례로 끝나고, 나머지 카드를 먹은 상대도 고 없이 기준 아래다", () => {
    let seen = 0;
    for (const { name, data } of QUIZZES) {
      if (!isLastTurn(data.scene)) continue;
      const c = countsOf(data.scene);
      expect(c.deck, name).toBe(1);
      expect(c.hands, name).toEqual([1, 0]);
      const rest = data.scene.rest as number;
      const theirs = sceneDeal(data.scene).captured[rest] ?? [];
      expect(theirs.length, name).toBeGreaterThan(15);
      expect(sceneState(data.scene).goCount, name).toEqual([0, 0]);
      expect(scoreCaptured(theirs, "best").total, name).toBeLessThan(
        goThreshold(MATGO_RULES),
      );
      seen++;
    }
    expect(seen).toBeGreaterThanOrEqual(5);
  });

  it("판정은 나머지 카드를 먹은 상대가 기준을 넘은 장면을 잡는다", () => {
    expect(
      realismProblems({
        players: 2,
        left: 1,
        before: 1,
        floor: ["01p", "06q"],
        play: "01g",
        flip: "06p",
        captured: [["02a", "04a"], []],
        rest: 1,
      }).some((p) => p.startsWith("1번 자리가 고를 부르지 않고")),
    ).toBe(true);
  });

  it("판정은 5월 셋을 두 사람이 나눠 가진 싹쓸이 장면과 10·11월이 한 장씩 남는 마지막 차례 장면을 잡는다", () => {
    // 5월 셋을 두 사람이 나눠 가진 싹쓸이 장면: 나는 5월 띠·피, 상대는 5월 열끗
    const sweep: TurnScene = {
      players: 2,
      left: 6,
      floor: ["01p", "06q"],
      play: "01g",
      flip: "06p",
      captured: [
        ["02a", "02p", "03p", "03q", "04r", "04p", "05r", "05p", "07p", "07q"],
        [
          ...["08p", "08q", "09p", "09q", "10a", "10q", "11p", "11q"],
          ...["12r", "12a", "04a", "05a"],
        ],
      ],
    };
    expect(realismProblems(sweep)).toContain("5월 먹은 패 3장");
    // 10·11월이 한 장씩 남는 마지막 차례 장면: 바닥에 10월 띠·11월 피가 하나씩 남는다
    const last: TurnScene = {
      players: 2,
      left: 1,
      before: 1,
      floor: ["03p", "05q", "10r", "11q"],
      play: "03g",
      flip: "05p",
      captured: [
        [
          ...["01g", "08g", "02a", "04a", "06a", "07a", "01r", "02r", "04r"],
          ...["05r", "09r", "01p", "01q", "02p", "02q", "04p", "04q", "06p"],
          ...["06q", "07p", "07q"],
        ],
        [],
      ],
      rest: 1,
    };
    const p = realismProblems(last);
    expect(p).toContain("마지막 차례에 남은 10월 1장");
    expect(p).toContain("마지막 차례에 남은 11월 1장");
  });
});

describe("질문이 말하는 장면은 그림과 맞는다", () => {
  it("그림: 바닥·낼 카드·뒤집을 카드 줄, 피를 묻는 문제는 상대마다 피 줄. 그림 위에 인원", () => {
    for (const { step: st, data } of QUIZZES) {
      const { scene } = data;
      const rows = st.scene?.rows ?? [];
      const row = (label: string) =>
        rows.find((r) => r.label === label)?.cards.map((c) => c.id);
      expect(row("바닥")).toEqual(scene.floor);
      expect(row("낼 카드")).toEqual([scene.play]);
      expect(row("뒤집을 카드")).toEqual([scene.flip]);
      expect(st.scene?.caption).toBe(PLAYERS_LABEL[scene.players]);
      const piRows = rows.filter((r) => r.label?.endsWith(" 피"));
      if (data.asked === "pi") {
        expect(piRows.map((r) => r.label)).toEqual(
          Array.from(
            { length: scene.players - 1 },
            (_, i) => `${seatName(scene, i + 1)} 피`,
          ),
        );
        // 엔진이 보는 판(나머지 카드를 먹은 자리까지)의 먹은 패와 같다
        const engineCaptured = sceneState(scene).captured;
        for (const [i, r] of piRows.entries())
          expect(r.cards.map((c) => c.id)).toEqual(
            (engineCaptured[i + 1] ?? []).filter(
              (id) => cardOf(id).kind === "pi",
            ),
          );
      } else expect(piRows).toEqual([]);
    }
  });

  it("피를 묻는 문제에서 상대 피 줄이 비는 것은 「피가 없는 상대」 문제뿐이다(그 밖에는 규칙을 몰라도 0장으로 풀리지 않게)", () => {
    for (const { name, step: st, data } of QUIZZES) {
      if (data.asked !== "pi") continue;
      const empty = (st.scene?.rows ?? []).some(
        (r) => r.label?.endsWith(" 피") && r.cards.length === 0,
      );
      expect(empty, name).toBe(data.concept === "no-pi");
    }
  });

  it("기준 점수 바로 근처는 피한다: 차례 뒤를 묻는 문제의 점수는 맞고·셋이서 기준과 같거나 바로 아래가 아니다(「이상」을 헷갈려 갈리지 않게)", () => {
    const limits = [goThreshold(MATGO_RULES), goThreshold(GOSTOP3_RULES)];
    for (const { name, data } of QUIZZES) {
      if (data.asked !== "after") continue;
      const score = engineOutcome(data.scene).score;
      for (const t of limits)
        expect([t - 1, t], `${name} ${score}점`).not.toContain(score);
    }
  });

  it("피 줄이 없는 문제는 받는 피가 답을 바꾸지 않는다: 차례 뒤를 묻는 문제는 피를 받지 않는다", () => {
    for (const { name, data } of QUIZZES)
      if (data.asked === "after")
        expect(engineOutcome(data.scene).pi, name).toBe(0);
  });

  it("그림 속 글(줄 이름·인원)에 숫자·정답 보기·경우 이름이 없다", () => {
    const words = ["뻑", "쪽", "따닥", "싹쓸이", "나가리", "스톱"];
    for (const { step: st } of QUIZZES) {
      const text = [
        st.scene?.caption ?? "",
        ...(st.scene?.rows ?? []).map((r) => r.label ?? ""),
      ].join(" ");
      expect(text).not.toMatch(/\d/);
      expect(text).not.toContain(st.options[st.answer]);
      for (const w of words) expect(text).not.toContain(w);
    }
  });

  it("정답에 닿는 판 사정(마지막 차례·뻑 주인·고·고를 바닥 카드·차례 뒤 점수)은 물음에 있고, 없는 사정은 말하지 않는다", () => {
    for (const { step: st, data } of QUIZZES) {
      const { scene } = data;
      const q = st.question;
      const has = (cond: boolean, word: string) =>
        expect(q.includes(word), `${word}: ${q}`).toBe(cond);
      has(isLastTurn(scene), "판의 마지막 차례예요");
      has(scene.myGo !== undefined, "나는 앞에서 고를 불렀고");
      has(data.asked === "after", "이 차례 뒤 내 점수는");
      has(scene.players === 3, "셋이서 하는 고스톱에서");
      const triples = [...new Set(scene.floor.map(monthOf))].filter(
        (m) => scene.floor.filter((id) => monthOf(id) === m).length === 3,
      );
      has(triples.length > 0, "바닥의 ");
      for (const m of triples) {
        const owner = scene.owners?.[m];
        expect(q).toContain(
          owner === undefined
            ? "처음 깔 때부터 바닥에 있던 카드예요"
            : owner === ME
              ? "내가 싼 뻑이에요"
              : `${seatName(scene, owner)}가 싼 뻑이에요`,
        );
      }
      has((scene.choose ?? []).length > 0, "골라야 하면");
    }
  });

  it("뻑 주인이 적힌 달은 바닥에 그 달이 셋 있다", () => {
    for (const { name, data } of QUIZZES)
      for (const m of Object.keys(data.scene.owners ?? {}))
        expect(
          data.scene.floor.filter((id) => monthOf(id) === Number(m)),
          name,
        ).toHaveLength(3);
  });
});

/**
 * 개념마다 그 개념을 가르치는 설명 글. 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절)
 * 문제가 기대는 사실(그 개념을 모르면 답이 바뀌는 개념 모두)은 그 단원의 설명 쪽에 있어야 한다
 */
const TAUGHT_BY: Record<TurnConcept, RegExp> = {
  "choose-two": /바닥에 같은 달이 둘이면 둘 가운데 하나를 골라 먹어요/,
  "same-value":
    /둘이 모두 보통 피라 값이 같으면 무엇을 먹어도 같아, 고르지 않고 먹어요/,
  "match-three": /바닥에 같은 달이 셋이면 넷째 카드로 \*\*4장\*\*을 다 먹어요/,
  "unowned-stack":
    /처음 깐 바닥에 같은 달이 셋 깔린 것은 .*싼 사람이 없어(요\. 이것을 넷째 카드로 다 먹어도 피는|, 다 먹어도 피를) 받지 않아요/,
  ppeok:
    /\*\*뻑\*\*: 낸 카드로 바닥 카드 하나를 먹으려는데 뒤집은 카드도 같은 달이라, 낸 카드·바닥 카드·뒤집은 카드가 모두 바닥에 남은 것이에요/,
  jjok: /\*\*쪽\*\*: .*상대마다 피를 \*\*1장\*\* 받아요/,
  ttadak: /\*\*따닥\*\*: .*상대마다 피를 \*\*1장\*\* 받아요/,
  stack: /상대가 싼 뻑을 이렇게 먹으면 상대마다 피를 \*\*1장\*\* 받아요/,
  "self-stack":
    /\*\*자뻑\*\*: 내가 싼 뻑을 내가 먹는 것이에요\. 상대마다 피를 \*\*2장\*\*씩 받아요/,
  sweep: /\*\*싹쓸이\*\*: .*상대마다 피를 \*\*1장\*\* 받아요/,
  "sweep-last": /판의 마지막 차례에 바닥을 쓸면 싹쓸이 피는 받지 않아요/,
  "steal-sum": /한 차례에 여러 경우가 겹치면 받는 피를 모두 더해요/,
  "ssang-give": /보통 피가 없으면 쌍피를 줘요/,
  "no-pi": /피가 하나도 없으면 주지 않아요/,
  "each-opponent": /셋이서 하면 두 상대에게서 따로 받아요/,
  "threshold-matgo": /먹은 패 점수가 맞고는 \*\*7점\*\*/,
  "threshold-three": /셋이서는 \*\*3점\*\* 이상이 되면/,
  "go-higher": /고를 부른 뒤에는 점수가 그때보다 올라야 다시 물어요/,
  "last-turn-stop":
    /마지막 차례에 점수가 나면 이어 갈 차례가 없어, 묻지 않고 바로 스톱해 이겨요/,
  "nagari-end":
    /\*\*나가리\*\*: 판의 마지막 차례까지 아무도 스톱하지 못해 이긴 사람 없이 끝나는 판이에요\. 점수가 높은 사람이 있어도 이기지 않아요/,
};

describe("단원은 아무 차례로 시작할 수 있다", () => {
  const explainText = (lesson: (typeof LESSONS)[number]) =>
    lesson.steps
      .flatMap((s) => (s.kind === "explain" ? s.body : []))
      .join("\n");

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 모르면 답이 바뀌는 개념은 모두 같은 단원 설명 쪽에 있다",
    (_name, { lesson, data, step: st }) => {
      const needed = TURN_CONCEPTS.filter(
        (c) => !fittingOptions(data, knowingWithout(c)).includes(st.answer),
      );
      expect(needed).toContain(data.concept);
      for (const c of needed)
        expect(explainText(lesson), c).toMatch(TAUGHT_BY[c]);
    },
  );
});

describe("글", () => {
  it("설명·물음·해설·미션 글은 해요체 마침표·물음표 문장이다", () => {
    const texts = LESSONS.flatMap((l) =>
      l.steps.flatMap((s) =>
        s.kind === "explain"
          ? s.body
          : s.kind === "quiz"
            ? [s.question, s.explain]
            : [s.objective, s.hint, s.success, s.fail],
      ),
    );
    expect(toneProblems(texts)).toEqual([]);
  });

  it("미션: 고르기·쪽·따닥을 한 번씩 직접 해 본다(정답·실수는 tutorial.test.ts가 엔진으로 둔다)", () => {
    expect(
      LESSONS.flatMap((l) =>
        l.steps.flatMap((s) =>
          s.kind === "mission" ? [`${l.id} ${s.title}`] : [],
        ),
      ),
    ).toEqual([
      "turn-cases 골라 먹기",
      "turn-special 쪽 하기",
      "turn-special 따닥 하기",
    ]);
  });

  it("엔진은 「점수가 높은 사람이 이긴다」로 끝내지 않는다: 그 보기는 잘못 아는 셈만 고른다", () => {
    for (const { step: st } of QUIZZES)
      expect(st.options[st.answer]).not.toBe(AFTER_TEXT.higher);
  });

  it("단원 id와 문제 수, 배우기 목록 자리: 첫 단원 뒤 · 점수 단원 뒤 · 고·스톱 단원 뒤", () => {
    expect(LESSONS.map((l) => l.id)).toEqual([
      "turn-cases",
      "turn-special",
      "turn-gostop",
    ]);
    expect(QUIZZES.length).toBeGreaterThanOrEqual(24);
    const ids = GOSTOP_LESSONS.map((l) => l.id);
    const after = (id: string) => ids[ids.indexOf(id) + 1];
    expect(after("goal")).toBe("turn-cases");
    expect(after("points")).toBe("turn-special");
    expect(after("gostop")).toBe("turn-gostop");
  });
});
