// 고스톱 「정산」 세 단원(settle-lessons.ts)의 정답·숫자·장면을 엔진 정산으로 다시 확인하고,
// 문제마다 가르치는 개념 하나만 모르는 셈으로는 정답이 나오지 않는지 본다(고정 규칙 1절 「문제는 그 개념 때문에 풀린다」).
import {
  CHONGTONG_POINTS,
  createGostopScenario,
  type GostopState,
  GUKJIN,
  goThreshold,
  MATGO_RULES,
  piCountOf,
  type Settlement,
  scoreCaptured,
  settlementFor,
} from "@game/gostop-engine";
import { cardOf, HWATU_DECK, type Month } from "@game/hwatu";
import { describe, expect, it } from "vitest";

import { boardProblems, gostopMovable } from "@/hwatu/learn/realism";
import { toneProblems } from "@/study/tone";

import { DEFAULT_GUKJIN } from "../settings";
import { GOSTOP_LESSONS } from "../tutorial";
import {
  PLAYERS_LABEL,
  SETTLE_STEP_FACTS,
  SETTLE_STEP_QUIZ,
  settleLessons,
} from "./settle-lessons";
import {
  BAK_NAME,
  DEFAULT_GUKJIN_LABEL,
  engineAnswer,
  engineSettlement,
  FULL,
  fittingOptions,
  knowingWithout,
  rulesOf,
  SETTLE_CONCEPTS,
  type SettleConcept,
  type SettleFact,
  type SettleScene,
  seatName,
  settleAnswer,
  settleWith,
  toldSettle,
  WINNER,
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
const num = (s: string) => Number(s.replace(/\D/g, ""));

/* ---------- 엔진에 따로 묻기(단원 코드의 장면 함수를 쓰지 않는다) ---------- */

/** 맞고 상태를 엔진 장면 함수로 바로 만든다: 고 횟수·흔들기·나가리를 상태 칸에 넣는다 */
function matgoState(
  captured: string[][],
  more: Partial<Pick<GostopState, "goCount" | "shakes" | "nagari">> = {},
): GostopState {
  return {
    ...createGostopScenario({
      rules: { ...MATGO_RULES, gukjin: "best" },
      hands: [[], []],
      floor: [],
      deck: [],
      captured,
    }),
    ...more,
  };
}
const FOUR_GWANG = ["01g", "03g", "08g", "11g"];
const SAFE_LOSER = ["12g", "04p", "04q", "05p", "05q", "06p", "06q"];
const plainPis = HWATU_DECK.map((c) => c.id).filter((id) => /[pq]$/.test(id));
const animals = HWATU_DECK.map((c) => c.id).filter(
  (id) => /a$/.test(id) && id !== GUKJIN,
);

/** 진 사람 피가 몇 장부터 피박이 아닌가(이긴 사람: 피 11장) */
function pibakFrom(): number {
  for (let n = 0; n <= 10; n++) {
    const s = settlementFor(
      matgoState([
        plainPis.slice(0, 11),
        ["12g", ...plainPis.slice(11, 11 + n)],
      ]),
      0,
    );
    if (!(s.baks[1] ?? []).includes("pi")) return n;
  }
  throw new Error("피박이 늘 붙는다");
}
/** 이긴 사람 열끗이 몇 장부터 멍박인가 */
function meongFrom(): number {
  for (let n = 0; n <= animals.length; n++) {
    const s = settlementFor(matgoState([animals.slice(0, n), SAFE_LOSER]), 0);
    if ((s.baks[1] ?? []).includes("meong")) return n;
  }
  throw new Error("멍박이 붙지 않는다");
}
/** 피·광이 몇 장부터 점수가 생기나(카드 글자로 고른다) */
function startOf(part: "pi" | "gwang"): number {
  const all = HWATU_DECK.map((c) => c.id).filter((id) =>
    part === "pi" ? /[pq]$/.test(id) : /g$/.test(id) && id !== "12g",
  );
  for (let n = 1; n <= all.length; n++)
    if (scoreCaptured(all.slice(0, n), "best")[part] > 0) return n;
  throw new Error("점수가 생기지 않는다");
}

/** 규칙 근거 항목의 값을 따로 센다 */
function computedRule(fact: SettleFact): string | null {
  switch (fact.kind) {
    case "goBonus": {
      const go = num(fact.go);
      const s = settlementFor(
        matgoState([FOUR_GWANG, SAFE_LOSER], { goCount: [go, 0] }),
        0,
      );
      // 판 점수에서 먹은 패 점수를 빼면 고 덤(곱하는 배수가 없을 때만)
      return go < 3 ? `${s.points - (s.breakdown?.total ?? 0)}점` : null;
    }
    case "goDouble": {
      const go = num(fact.go);
      const s = settlementFor(
        matgoState([FOUR_GWANG, SAFE_LOSER], { goCount: [go, 0] }),
        0,
      );
      return `${s.points / ((s.breakdown?.total ?? 0) + go)}배`;
    }
    case "shake":
    case "bomb": {
      const s = settlementFor(
        matgoState([FOUR_GWANG, SAFE_LOSER], { shakes: [1, 0] }),
        0,
      );
      return `${s.points / (s.breakdown?.total ?? 1)}배`;
    }
    case "nagari": {
      const s = settlementFor(
        matgoState([FOUR_GWANG, SAFE_LOSER], { nagari: num(fact.run) }),
        0,
      );
      return `${s.points / (s.breakdown?.total ?? 1)}배`;
    }
    case "chongtong":
      return `${CHONGTONG_POINTS}점`;
    case "bak": {
      // 진 사람: 고를 불렀다(고박). 둘이면 광도 없다(광박)
      const loser = ["04p", "04q", "05p", "05q", "06p", "06q"];
      const s = settlementFor(
        matgoState(
          [FOUR_GWANG, num(fact.count) >= 2 ? loser : ["12g", ...loser]],
          { goCount: [0, 1] },
        ),
        0,
      );
      expect(s.baks[1]).toHaveLength(num(fact.count));
      return `${-(s.deltas[1] ?? 0) / s.points}배`;
    }
    case "pibakUnder":
      return `${pibakFrom()}장`;
    case "meong":
      return `${meongFrom()}장`;
    case "piStart":
      return `${startOf("pi")}장`;
    case "gwangStart":
      return `${startOf("gwang")}장`;
    case "ssang":
      return `${cardOf("12d").piValue}장`;
    case "gukjinPi":
      return `${piCountOf([GUKJIN], "best")}장`;
    default:
      return null;
  }
}

/** 카드 글자로 장수를 센다(진 사람 피는 국진을 피 두 장으로) */
function countByLetter(
  cards: readonly string[],
  part: "pi" | "animal" | "gwang",
  loser: boolean,
): number {
  if (part === "gwang") return cards.filter((id) => /g$/.test(id)).length;
  if (part === "animal")
    return cards.filter((id) => /a$/.test(id) && (id !== GUKJIN || !loser))
      .length;
  return cards.reduce(
    (n, id) =>
      n +
      (/[pq]$/.test(id) ? 1 : 0) +
      (/d$/.test(id) ? 2 : 0) +
      (loser && id === GUKJIN ? 2 : 0),
    0,
  );
}

/* ---------- 시험 ---------- */

/** 고정 씨앗으로 판 끝 장면을 뽑는다(카드를 자리에 나누고 고·흔들기·폭탄·나가리를 고른다) */
function randomScenes(count: number): SettleScene[] {
  let seed = 20261209;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const ids = HWATU_DECK.map((c) => c.id);
  const out: SettleScene[] = [];
  for (let i = 0; i < count; i++) {
    const players: 2 | 3 = next() < 0.5 ? 2 : 3;
    const nagari = Math.floor(next() * 3);
    if (next() < 0.1) {
      out.push({
        players,
        captured: Array.from({ length: players }, () => []),
        chongtong: (1 + Math.floor(next() * 12)) as Month,
        nagari,
      });
      continue;
    }
    const captured: string[][] = Array.from({ length: players }, () => []);
    for (const id of ids) {
      const r = next();
      if (r < 0.7) captured[Math.floor((r / 0.7) * players)]?.push(id);
    }
    const goSeq = Array.from({ length: Math.floor(next() * 5) }, () =>
      Math.floor(next() * players),
    );
    const pick = () =>
      Array.from({ length: players }, () => (next() < 0.2 ? 1 : 0));
    out.push({
      players,
      captured,
      goSeq,
      shakes: pick(),
      bombs: pick(),
      nagari,
    });
  }
  return out;
}

describe("판정은 엔진과 같다", () => {
  it("모든 개념을 아는 셈은 엔진 정산과 같다: 문제 장면 모두와 고정 씨앗으로 뽑은 판 끝 장면 2천 개, 진 사람마다", () => {
    const scenes = [
      ...QUIZZES.map((q) => q.data.ask.scene),
      ...randomScenes(2000),
    ];
    for (const scene of scenes) {
      const s = engineSettlement(scene);
      for (let seat = 1; seat < scene.players; seat++)
        expect(settleWith({ scene, seat }, FULL), JSON.stringify(scene)).toBe(
          0 - (s.deltas[seat] ?? 0),
        );
    }
  });

  it("고스톱 배우기 글에 돈 셈(「원」·「점당」)이 없다: 이 사이트는 점수만 쌓는다", () => {
    for (const lesson of GOSTOP_LESSONS) {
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

  it("단원이 세는 국진 설정은 옵션 화면 기본값 「국진은 유리하게」이고, 국진 문제는 「열끗만」으로 세면 답이 바뀐다", () => {
    expect(DEFAULT_GUKJIN).toBe("best");
    expect(DEFAULT_GUKJIN_LABEL).toBe("국진은 유리하게");
    for (const { data } of QUIZZES) {
      if (data.concept !== "gukjin-loser") continue;
      const scene = data.ask.scene;
      expect(rulesOf(scene).gukjin).toBe("best");
      const asAnimal = settlementFor(
        {
          ...createGostopScenario({
            rules: { ...rulesOf(scene), gukjin: "animal" },
            hands: scene.captured.map(() => []),
            floor: [],
            deck: [],
            captured: scene.captured,
          }),
        },
        WINNER,
      );
      expect(-(asAnimal.deltas[data.ask.seat] ?? 0)).not.toBe(
        engineAnswer(data.ask),
      );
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

  it("개념마다 문제가 있다", () => {
    const taught = new Set(QUIZZES.map((q) => q.data.concept));
    expect(SETTLE_CONCEPTS.filter((c) => !taught.has(c))).toEqual([]);
  });

  /** 단원마다 중심 개념: 그 단원이 가르치는 셈 전부 */
  const CENTER: Record<string, SettleConcept[]> = {
    "settle-double": [
      "go-bonus",
      "go-double",
      "shake",
      "bomb",
      "shake-winner",
      "nagari",
      "nagari-chain",
      "chongtong-nagari",
    ],
    "settle-bak": [
      "pibak",
      "pibak-score",
      "ssang-loser",
      "gukjin-loser",
      "gwangbak",
      "gwangbak-score",
      "meongbak",
      "gobak",
      "bak-stack",
    ],
    "settle-three": ["dokbak", "dokbak-last"],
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

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진으로 다시 센다", () => {
  const stepFacts = LESSONS.flatMap((l) =>
    l.steps.map((s) => ({ step: s, facts: SETTLE_STEP_FACTS.get(s) ?? [] })),
  );
  const RULE_KINDS = new Set<SettleFact["kind"]>([
    "goBonus",
    "goDouble",
    "shake",
    "bomb",
    "nagari",
    "chongtong",
    "bak",
    "pibakUnder",
    "meong",
    "piStart",
    "gwangStart",
    "ssang",
    "gukjinPi",
  ]);
  const ruleFacts = stepFacts
    .flatMap((x) => x.facts)
    .filter((f) => RULE_KINDS.has(f.kind));

  it.each(ruleFacts.map((f) => [toldSettle(f), f] as const))(
    "규칙: %s",
    (_told, fact) => {
      expect(fact.shown).toBe(computedRule(fact));
    },
  );

  it("문제 글의 값: 먹은 패 점수·고 횟수·흔들기·폭탄·나가리·장수는 장면과 엔진에서 따로 센 값이다", () => {
    let seen = 0;
    for (const { facts } of stepFacts)
      for (const f of facts) {
        switch (f.kind) {
          case "base": {
            const b = scoreCaptured(f.scene.captured[WINNER] ?? [], "best");
            expect(f.shown).toBe(`${b.total}점`);
            expect(f.parts.reduce((n, p) => n + num(p.shown), 0)).toBe(b.total);
            seen++;
            break;
          }
          case "goCount":
            expect(f.shown).toBe(
              `${(f.scene.goSeq ?? []).filter((s) => s === WINNER).length}고`,
            );
            seen++;
            break;
          case "did":
            expect(f.shown).toBe(
              `${(f.what === "shake" ? f.scene.shakes : f.scene.bombs)?.[f.seat] ?? 0}번`,
            );
            seen++;
            break;
          case "nagariRun":
            expect(f.shown).toBe(`${f.scene.nagari}번`);
            seen++;
            break;
          case "count":
            expect(f.shown).toBe(
              `${countByLetter(f.scene.captured[f.seat] ?? [], f.part, f.seat !== WINNER)}장`,
            );
            seen++;
            break;
          default:
            break;
        }
      }
    expect(seen).toBeGreaterThan(QUIZZES.length);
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
          /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|고)(?![가-힣])/,
        );
      }
    }
  });

  it("풀이에 보인 숫자로 다시 셈해도 맞는다: (먹은 패 + 고 덤) × 배수 = 몫, 몫을 더하면 독박, 마지막 값은 정답 보기", () => {
    for (const { step, data } of QUIZZES) {
      const facts = SETTLE_STEP_FACTS.get(step) ?? [];
      const s: Settlement = engineSettlement(data.ask.scene);
      const shares = facts.filter((f) => f.kind === "share");
      expect(shares.length, step.question).toBeGreaterThan(0);
      for (const f of shares) {
        if (f.kind !== "share") continue;
        const product = f.factors.reduce(
          (n, x) => n * num(x.shown),
          num(f.base) + (f.bonus ? num(f.bonus) : 0),
        );
        expect(product, step.explain).toBe(num(f.shown));
        // 배수 이름: 박은 엔진이 붙인 박과 같다
        expect(
          f.factors
            .map((x) => x.name)
            .filter((n) => Object.values(BAK_NAME).includes(n)),
        ).toEqual((s.baks[f.seat] ?? []).map((b) => BAK_NAME[b]));
        if (s.payer === null)
          expect(num(f.shown)).toBe(-(s.deltas[f.seat] ?? 0));
      }
      const sum = facts.find((f) => f.kind === "sum");
      if (sum?.kind === "sum") {
        expect(sum.parts.reduce((n, p) => n + num(p.shown), 0)).toBe(
          num(sum.shown),
        );
        expect(sum.parts.map((p) => num(p.shown))).toEqual(
          shares.map((f) => num(f.shown)),
        );
      }
      // 풀이 마지막 값이 정답 보기
      const last = [...facts]
        .reverse()
        .find(
          (f) => f.kind === "share" || f.kind === "sum" || f.kind === "none",
        );
      expect(last?.shown).toBe(step.options[step.answer]);
    }
  });
});

describe("질문이 말하는 장면은 그림과 맞는다", () => {
  it("장면의 카드는 자리마다 겹치지 않는다", () => {
    for (const { data } of QUIZZES) {
      const all = data.ask.scene.captured.flat();
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it("먹은 패는 화투 공용 판정을 지난다: 달마다 모든 자리 합이 0·2·4장, 피가 아닌 카드는 먹은 자리에(피 받기로 옮긴 피는 받은 쪽에서 센다)", () => {
    // 판이 끝나도 바닥·손패에 남은 카드가 있을 수 있어 48장을 모두 쓰는지는 보지 않는다(총통은 먹은 패가 없다)
    const problems = Object.fromEntries(
      QUIZZES.map(
        (q) =>
          [
            q.name,
            boardProblems({
              captured: q.data.ask.scene.captured,
              movable: gostopMovable,
            }),
          ] as const,
      ).filter(([, p]) => p.length > 0),
    );
    expect(problems).toEqual({});
  });

  /**
   * 장면 기록(흔들기·폭탄·총통)이 먹은 패와 어긋나는 곳.
   * - 폭탄: 엔진은 폭탄 친 사람이 그 달 넉 장을 다 먹게 한다. 폭탄 수만큼 넉 장이 다 모인 달이 그 사람 먹은 패에 있어야 한다
   * - 흔들기: 그 달 석 장을 들고 있었다. 이 단원 장면은 흔든 사람이 그 달 석 장 이상을 먹은 것으로 둔다(폭탄과 다른 달)
   * - 총통: 판을 시작하자마자 끝나 아무도 먹은 패가 없다
   */
  function recordProblems(scene: SettleScene): string[] {
    if (scene.chongtong !== undefined)
      return scene.captured.some((c) => c.length > 0)
        ? ["총통인데 먹은 패가 있다"]
        : [];
    const out: string[] = [];
    for (let seat = 0; seat < scene.players; seat++) {
      const byMonth = new Map<number, number>();
      for (const id of scene.captured[seat] ?? [])
        byMonth.set(cardOf(id).month, (byMonth.get(cardOf(id).month) ?? 0) + 1);
      const four = [...byMonth.values()].filter((n) => n === 4).length;
      const three = [...byMonth.values()].filter((n) => n >= 3).length;
      const bombs = scene.bombs?.[seat] ?? 0;
      const shakes = scene.shakes?.[seat] ?? 0;
      if (bombs > four)
        out.push(`${seat}번 자리 폭탄 ${bombs}번인데 넉 장 모인 달 ${four}`);
      if (bombs + shakes > three)
        out.push(
          `${seat}번 자리 흔들기·폭탄 ${bombs + shakes}번인데 석 장 넘게 모인 달 ${three}`,
        );
    }
    return out;
  }

  it("장면 기록(흔들기·폭탄·총통)은 먹은 패와 어긋나지 않는다", () => {
    for (const { name, data } of QUIZZES)
      expect(recordProblems(data.ask.scene), name).toEqual([]);
  });

  it("어긋남 판정은 옛 폭탄 장면(넉 장 모인 달이 없음)과 흔든 달이 모자란 장면을 잡는다", () => {
    const W8 = ["01g", "03g", "08g", "11g", "01r", "02r", "03r", "09r", "10r"];
    const loser = [
      "12g",
      "04p",
      "04q",
      "05p",
      "05q",
      "06p",
      "06q",
      "07p",
      "05a",
    ];
    expect(
      recordProblems({ players: 2, captured: [W8, loser], bombs: [1, 0] }),
    ).toContain("0번 자리 폭탄 1번인데 넉 장 모인 달 0");
    expect(
      recordProblems({ players: 2, captured: [W8, loser], shakes: [1, 0] }),
    ).toEqual(["0번 자리 흔들기·폭탄 1번인데 석 장 넘게 모인 달 0"]);
    // 고친 장면(1월 넉 장)은 통과한다
    expect(
      recordProblems({
        players: 2,
        captured: [[...W8, "01p", "01q"], loser],
        bombs: [1, 0],
      }),
    ).toEqual([]);
    expect(
      recordProblems({
        players: 2,
        captured: [["01g"], []],
        chongtong: 5,
      }),
    ).toEqual(["총통인데 먹은 패가 있다"]);
  });

  it("총통 장면을 엔진에 물으면 총통으로 끝나고 나가리가 한 번 났으면 20점이다", () => {
    const s = engineSettlement({
      players: 2,
      captured: [[], []],
      chongtong: 5,
      nagari: 1,
    });
    expect(s.kind).toBe("chongtong");
    expect(s.points).toBe(20);
    expect(s.deltas).toEqual([20, -20]);
  });

  it("그림: 이긴 나는 먹은 패가 있는 종류, 진 사람은 네 종류 모두 줄로 나누고 줄 이름은 「자리 종류」다. 총통은 내 손패에 그 달 넉 장", () => {
    const KIND = {
      gwang: "광",
      animal: "열끗",
      ribbon: "띠",
      pi: "피",
    } as const;
    for (const { step, data } of QUIZZES) {
      const scene = data.ask.scene;
      const rows = step.scene?.rows ?? [];
      if (scene.chongtong !== undefined) {
        expect(rows.map((r) => r.label)).toEqual(["내 손패"]);
        const hand = rows[0]?.cards.map((c) => c.id) ?? [];
        expect(
          hand.filter((id) => cardOf(id).month === scene.chongtong),
        ).toHaveLength(4);
        continue;
      }
      for (let seat = 0; seat < scene.players; seat++) {
        const owner = seat === WINNER ? "내" : seatName(scene, seat);
        const mine = rows.filter((r) => r.label?.startsWith(`${owner} `));
        const shown = mine.flatMap((r) => r.cards.map((c) => c.id));
        expect([...shown].sort()).toEqual(
          [...(scene.captured[seat] ?? [])].sort(),
        );
        for (const r of mine)
          for (const c of r.cards)
            expect(r.label).toBe(`${owner} ${KIND[cardOf(c.id).kind]}`);
        if (seat !== WINNER) expect(mine).toHaveLength(4);
      }
    }
  });

  it("문제마다 인원 설정을 그림과 물음에 밝히고, 국진이 있으면 국진 설정도 밝힌다", () => {
    for (const { step, data } of QUIZZES) {
      const scene = data.ask.scene;
      const gukjin = scene.captured.some((c) => c.includes(GUKJIN));
      expect(step.scene?.caption).toBe(
        [
          PLAYERS_LABEL[scene.players],
          ...(gukjin ? ["국진은 유리하게"] : []),
        ].join(" · "),
      );
      expect(step.question).toContain(
        scene.players === 2 ? "맞고에서" : "셋이서 하는 고스톱에서",
      );
      expect(step.question.includes("「국진은 유리하게」")).toBe(gukjin);
    }
  });

  it("그림 속 글(줄 이름·설정)에 정답 값이나 박·독박 이름이 보이지 않는다", () => {
    const words = [
      ...Object.values(BAK_NAME),
      "독박",
      "총통",
      "나가리",
      "흔들",
      "폭탄",
    ];
    for (const { step } of QUIZZES) {
      const text = [
        step.scene?.caption ?? "",
        ...(step.scene?.rows ?? []).map((r) => r.label ?? ""),
      ].join(" ");
      expect(text).not.toContain(step.options[step.answer]);
      expect(text).not.toMatch(/\d/);
      for (const w of words) expect(text).not.toContain(w);
    }
  });

  it("정답에 닿는 판 사정(고·흔들기·폭탄·나가리·총통)은 물음에 있고, 없는 사정은 말하지 않는다", () => {
    for (const { step, data } of QUIZZES) {
      const { scene } = data.ask;
      const q = step.question;
      const has = (cond: boolean, word: string) =>
        expect(q.includes(word), `${word}: ${q}`).toBe(cond);
      has((scene.goSeq ?? []).includes(WINNER), "고**까지 ");
      // 셋이서 단원 설명은 「모두 셋이서」, 「이긴 나는 고를 부르지 않았어요」라고 밝힌다
      if (data.concept.startsWith("dokbak")) expect(scene.players).toBe(3);
      if (data.concept.startsWith("dokbak"))
        expect(scene.goSeq ?? []).not.toContain(WINNER);
      const goLosers = (scene.goSeq ?? []).filter((x) => x !== WINNER);
      has(goLosers.length === 1, "고를 불렀다가 졌어요");
      has(goLosers.length >= 2, "먼저 고를 불렀고");
      for (const seat of goLosers)
        expect(q).toContain(`${seatName(scene, seat)}`);
      has(
        (scene.shakes ?? []).some((n) => n > 0),
        "흔들기를",
      );
      has(
        (scene.bombs ?? []).some((n) => n > 0),
        "폭탄을",
      );
      has((scene.nagari ?? 0) > 0, "나가리가");
      has(scene.chongtong !== undefined, "총통");
    }
  });

  it("판의 흐름에 맞는 장면: 이긴 사람 점수는 기준 + 고 횟수 이상, 고를 부르고 진 사람도 기준 이상, 고를 부르지 않은 진 사람은 기준 아래, 이긴 사람에게 국진이 없다", () => {
    for (const { data } of QUIZZES) {
      const scene = data.ask.scene;
      if (scene.chongtong !== undefined) continue;
      const rules = rulesOf(scene);
      const score = (seat: number) =>
        scoreCaptured(scene.captured[seat] ?? [], "best").total;
      const goes = (seat: number) =>
        (scene.goSeq ?? []).filter((s) => s === seat).length;
      expect(score(WINNER)).toBeGreaterThanOrEqual(
        goThreshold(rules) + goes(WINNER),
      );
      for (let seat = 1; seat < scene.players; seat++)
        if (goes(seat) > 0)
          expect(score(seat)).toBeGreaterThanOrEqual(goThreshold(rules));
        // 고를 부르지 않은 진 사람은 기준 아래다(기준에 닿았으면 고·스톱을 물었다)
        else expect(score(seat)).toBeLessThan(goThreshold(rules));
      expect(scene.captured[WINNER]).not.toContain(GUKJIN);
    }
  });

  it("박을 가르는 장수 바로 근처는 피한다(진 사람 피 4·5장, 이긴 사람 피 9·10장·열끗 6·7장·광 2·3장 없음)", () => {
    for (const { name, data } of QUIZZES) {
      const scene = data.ask.scene;
      if (scene.chongtong !== undefined) continue;
      const w = scene.captured[WINNER] ?? [];
      expect([9, 10], name).not.toContain(countByLetter(w, "pi", false));
      expect([6, 7], name).not.toContain(countByLetter(w, "animal", false));
      expect([2, 3], name).not.toContain(countByLetter(w, "gwang", false));
      for (let seat = 1; seat < scene.players; seat++)
        expect([4, 5], name).not.toContain(
          countByLetter(scene.captured[seat] ?? [], "pi", true),
        );
    }
  });
});

/**
 * 개념마다 그 개념을 가르치는 설명 글. 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절)
 * 문제가 기대는 사실(그 개념을 모르면 답이 바뀌는 개념 모두)은 그 단원의 설명 쪽에 있어야 한다
 */
const TAUGHT_BY: Record<SettleConcept, RegExp> = {
  "go-bonus":
    /\*\*고 덤\*\*: 이긴 사람이 고를 부른 횟수만큼 점수를 더해요\. \*\*1고\*\*면 \*\*1점\*\*, \*\*2고\*\*면 \*\*2점\*\*을 더해요/,
  "go-double": /\*\*3고\*\*면 \*\*2배\*\*, \*\*4고\*\*면 \*\*4배\*\*로 곱해요/,
  shake: /흔들 때마다 \*\*2배\*\*/,
  bomb: /폭탄 한 번마다 \*\*2배\*\*/,
  "shake-winner": /\*\*이긴 사람이 한 것만\*\* 세요/,
  nagari: /나가리가 \*\*1번\*\* 나면 \*\*2배\*\*/,
  "nagari-chain": /나가리가 \*\*2번\*\* 잇달아 나면 \*\*4배\*\*/,
  "chongtong-nagari":
    /총통은 \*\*10점\*\*이에요\. 총통으로 이겨도 나가리 배수는 붙어요/,
  pibak:
    /\*\*피박\*\*: 이긴 사람에게 피 점수가 있는데 진 사람 피가 \*\*5장\*\*이 안 되면 두 배/,
  "pibak-score":
    /피는 \*\*10장\*\*부터 점수가 생겨요\. 이긴 사람에게 피 점수가 없으면 진 사람 피가 적어도 피박이 아니에요/,
  "ssang-loser":
    /쌍피 한 장은 피 \*\*2장\*\*으로 세요\. 진 사람 피를 셀 때도 같아요/,
  "gukjin-loser": /진 사람의 국진은 피 \*\*2장\*\*으로 세어 피에 더해요/,
  gwangbak:
    /\*\*광박\*\*: 이긴 사람에게 광 점수가 있는데 진 사람이 광이 하나도 없으면 두 배/,
  "gwangbak-score":
    /광은 \*\*3장\*\*부터 점수가 생겨요\. 이긴 사람에게 광 점수가 없으면 광박이 아니에요/,
  meongbak: /\*\*멍박\*\*: 이긴 사람 열끗이 \*\*7장\*\* 이상이면 두 배/,
  gobak: /\*\*고박\*\*: 고를 부르고 진 사람은 (제 몫이 )?두 배/,
  "bak-stack": /박이 \*\*1개\*\*면 \*\*2배\*\*, 박이 \*\*2개\*\*면 \*\*4배\*\*/,
  dokbak:
    /\*\*독박\*\*: 셋이 할 때 고를 부르고 진 사람은 다른 진 사람 몫까지 혼자 내요/,
  "dokbak-last":
    /진 두 사람이 모두 고를 불렀으면 나중에 부른 사람이 독박을 써요/,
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

  it("단원 id와 문제 수: 고·흔들기·나가리 · 박 · 셋이서, 배우기 목록에서 박 단원 뒤", () => {
    expect(LESSONS.map((l) => l.id)).toEqual([
      "settle-double",
      "settle-bak",
      "settle-three",
    ]);
    expect(QUIZZES.length).toBeGreaterThanOrEqual(20);
    const ids = GOSTOP_LESSONS.map((l) => l.id);
    expect(ids.slice(ids.indexOf("bak") + 1, ids.indexOf("bak") + 4)).toEqual(
      LESSONS.map((l) => l.id),
    );
  });
});
