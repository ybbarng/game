// 중급 「별자리 완성이 승부」(docs/60-curriculum-galaxy.md 3절 차례 3).
// 퀴즈 정답이 판정 함수(judge)의 답인지, 그 답이 실제 판(엔진 step)에서 굴려 멈춘 뒤 사들이기 단계가 오는지·사들인 뒤
// 완성인지·자산이 얼마나 바뀌는지와 같은지, 손으로 센 규칙과도 같은지, 문제마다 가르치는 개념 하나만 모르는 풀이로는
// 답이 달라지는지, 글 속 숫자가 모두 대상 이름과 묶인 사실이고 다시 세면 같은지, 설명 글의 bench 숫자가 지금 소스로 잰
// 기록에서 나왔는지 본다.

import {
  assetsOf,
  BOARD_SIZE,
  isComplete,
  step,
  stepWithDice,
} from "@game/galaxy-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import RECORD from "./completion-bench.json";
import {
  completionSourceCount,
  completionSourceHash,
} from "./completion-hash-suite";
import { GALAXY_LESSONS } from "./tutorial";
import {
  benchPercents,
  COMPLETE_LESSON,
  CONCEPT_VARIANT,
  type CompleteFact,
  type CompleteProblem,
  type Concept,
  completeExplains,
  completeFactText,
  completeProblems,
  judge,
  TAKE_OPTIONS,
  takeDetail,
} from "./tutorial-complete";
import {
  type BoardScene,
  sceneFacts,
  sceneState,
  squareOfStar,
  TUTORIAL_BOARD,
} from "./tutorial-scene";
import { targetName } from "./tutorial-strategy";

const COMPLETE_EXPLAINS = completeExplains();
const COMPLETE_PROBLEMS = completeProblems();

/* ───────────── 손으로 세는 규칙(엔진 셈 코드를 쓰지 않는다, docs/48 2-2·2-8·2-10) ───────────── */

const HAND = {
  /** 사들이는 값: 별 값의 1.5배 */
  takeover: 1.5,
  /** 별 하나가 자산에 잡히는 몫 */
  starAsset: 0.8,
  rent: { single: 0.2, pair: 0.3, complete: 0.4 },
};
const HAND_PERMILLE: Record<string, number> = {
  takeover: 1500,
  starAsset: 800,
  single: 200,
  pair: 300,
  completeShare: 400,
};
/** 10 단위 반올림(5는 올림) */
const roundTen = (x: number) =>
  Math.floor(Math.round(x * 1000) / 10000 + 0.5) * 10;

const starOn = (sq: number) => {
  const s = TUTORIAL_BOARD.squares[sq]?.star;
  if (!s) throw new Error(`별 칸이 아니다: ${sq}`);
  return s;
};
const groupOf = (sq: number) => {
  const g = TUTORIAL_BOARD.groups[starOn(sq).group];
  if (!g) throw new Error(`별자리가 없다: ${sq}`);
  return g;
};
const starValue = (id: string) => starOn(squareOfStar(id)).value;

interface HandStar {
  owner: number;
  mortgaged: boolean;
}
const handBoard = (scene: BoardScene) =>
  new Map<number, HandStar>(
    (scene.stars ?? []).map((s) => [
      s.square,
      { owner: s.owner, mortgaged: s.mortgaged ?? false },
    ]),
  );

/** 손으로 센 이용료(1단만: 이 단원의 장면은 모두 1단) */
function handRent(scene: BoardScene, sq: number): number {
  const board = handBoard(scene);
  const s = board.get(sq);
  if (!s || s.mortgaged) return 0;
  const group = groupOf(sq).squares;
  const owned = group.filter((x) => board.get(x)?.owner === s.owner).length;
  const rate =
    owned === group.length
      ? HAND.rent.complete
      : owned === 2
        ? HAND.rent.pair
        : HAND.rent.single;
  return Math.max(10, roundTen(starOn(sq).value * rate));
}
const handRentPermille = (scene: BoardScene, sq: number) => {
  const board = handBoard(scene);
  const owner = board.get(sq)?.owner;
  const group = groupOf(sq).squares;
  const owned = group.filter((x) => board.get(x)?.owner === owner).length;
  return owned === group.length ? 400 : owned === 2 ? 300 : 200;
};
const handPrice = (id: string) => starValue(id) * HAND.takeover;
const handAsset = (id: string) => starValue(id) * HAND.starAsset;

/** 손으로 센 「사들이면 완성할까요?」 보기 차례 */
function handTake(scene: BoardScene, id: string): number {
  const board = handBoard(scene);
  const sq = squareOfStar(id);
  const s = board.get(sq);
  if (!s || s.owner === 0) throw new Error("남의 별이 아니다");
  const group = groupOf(sq).squares;
  const ownerComplete = group.every((x) => board.get(x)?.owner === s.owner);
  const cash = scene.cash?.[0] ?? 0;
  if (
    s.mortgaged ||
    ownerComplete ||
    cash - handRent(scene, sq) < handPrice(id)
  )
    return 2;
  const mineAfter = group.every((x) => x === sq || board.get(x)?.owner === 0);
  return mineAfter ? 0 : 1;
}

/** 손으로 센 셈 값 */
function handAmount(p: CompleteProblem): number {
  if (p.ask.kind !== "amount") throw new Error("셈 문제가 아니다");
  const id = p.ask.star;
  if (p.ask.amount === "price") return handPrice(id);
  if (p.ask.amount === "ownerGain") return handPrice(id) - handAsset(id);
  const sq = squareOfStar(id);
  return -handPrice(id) + handAsset(id) + groupOf(sq).base;
}

/** 손으로 센 정답 차례 */
function handAnswer(p: CompleteProblem): number {
  if (p.ask.kind === "take") return handTake(p.scene, p.ask.star);
  return judge(p.scene, p.ask).values.indexOf(handAmount(p));
}

const takes = COMPLETE_PROBLEMS.filter((p) => p.ask.kind === "take");
const amounts = COMPLETE_PROBLEMS.filter((p) => p.ask.kind === "amount");
const each = (list: readonly CompleteProblem[]) =>
  list.map((p) => [p.id, p] as const);

/* ───────────── 판정 ───────────── */

describe("판정과 셈", () => {
  it("열 문제가 「별자리 완성이 승부」 퀴즈로, 「무엇을 살까」와 「언제 올릴까」 사이에 있다", () => {
    const ids = GALAXY_LESSONS.map((l) => l.id);
    const at = ids.indexOf("complete");
    expect(ids.slice(at - 1, at + 2)).toEqual(["what", "complete", "when"]);
    expect(COMPLETE_PROBLEMS).toHaveLength(10);
    expect(COMPLETE_LESSON.steps.filter((s) => s.kind === "quiz")).toEqual(
      COMPLETE_PROBLEMS.map((p) => p.quiz),
    );
  });

  it.each(each(COMPLETE_PROBLEMS))(
    "%s: 퀴즈 정답과 보기는 판정 함수(judge)가 낸 것이고, 손으로 센 규칙과 같다",
    (_id, p) => {
      const { answer, values } = judge(p.scene, p.ask);
      expect(p.quiz.answer).toBe(answer);
      if (p.ask.kind === "take") expect(p.quiz.options).toEqual(TAKE_OPTIONS);
      else expect(p.quiz.options).toHaveLength(values.length);
      expect(handAnswer(p)).toBe(answer);
    },
  );

  it.each(each(COMPLETE_PROBLEMS))(
    "%s: 실제 판에서 그 별에 굴려 멈추면 사들이기 단계가 판정대로 오고, 사들인 뒤 완성·자산이 판정과 같다",
    (_id, p) => {
      const star = p.ask.star;
      const sq = squareOfStar(star);
      // 세 칸 뒤에서 1·2로 굴려 그 별에 멈춘다(우주국을 지나지 않아 지원금이 끼지 않는다)
      expect(sq).toBeGreaterThanOrEqual(3);
      const state = sceneState(p.scene);
      const positions = [sq - 3, ...state.positions.slice(1)];
      const rolled = stepWithDice({ ...state, positions }, 0, [1, 2]);
      if (!rolled.ok) throw new Error(rolled.error);
      expect(rolled.state.positions[0]).toBe(sq);
      const d = takeDetail(p.scene, star);
      expect(rolled.state.cash[0]).toBe((p.scene.cash?.[0] ?? 0) - d.rent);
      const can = d.blocked === null;
      expect(rolled.state.phase === "takeover").toBe(can);
      if (!can) return;
      expect(rolled.state.takeover?.price).toBe(d.price);
      const taken = step(rolled.state, 0, { type: "takeover" });
      if (!taken.ok) throw new Error(taken.error);
      expect(taken.state.owners[sq]).toBe(0);
      expect(isComplete(taken.state, 0, starOn(sq).group)).toBe(d.complete);
      if (p.ask.kind === "take") return;
      const seat = p.ask.amount === "ownerGain" ? d.owner : 0;
      const change = assetsOf(taken.state, seat) - assetsOf(rolled.state, seat);
      if (p.ask.amount === "price") expect(d.price).toBe(handPrice(star));
      else expect(change).toBe(handAmount(p));
    },
  );
});

/* ───────────── 개념이 있어야 풀린다 ───────────── */

describe("문제가 가르치는 개념 때문에 풀린다", () => {
  it.each(each(COMPLETE_PROBLEMS))(
    "%s: 그 개념만 모르는 풀이로는 정답이 나오지 않는다",
    (_id, p) => {
      const right = judge(p.scene, p.ask);
      const wrong = judge(p.scene, p.ask, CONCEPT_VARIANT[p.concept]);
      if (p.ask.kind === "take") expect(wrong.answer).not.toBe(right.answer);
      else {
        const rightValue = right.values[right.answer];
        const wrongValue = wrong.values[wrong.answer];
        expect(wrongValue).not.toBe(rightValue);
        // 모르는 풀이가 고를 보기가 보기에 있다(그 풀이는 틀린 보기를 고른다)
        expect(right.values).toContain(wrongValue);
      }
    },
  );

  it("「사들이면 완성할까요?」 정답이 보기마다 둘이나 셋으로 고르다", () => {
    const counts = TAKE_OPTIONS.map(
      (_, i) => takes.filter((p) => p.quiz.answer === i).length,
    );
    expect(counts).toEqual([2, 2, 3]);
  });

  it("사들이기를 아예 모르는 풀이는 「사들이면 완성할까요?」 문제를 절반 넘게 틀린다", () => {
    const misses = takes.filter(
      (p) => judge(p.scene, p.ask, "noTakeover").answer !== p.quiz.answer,
    ).length;
    expect(misses * 2).toBeGreaterThan(takes.length);
  });

  it("가르치는 개념 아홉을 모두 문제로 묻는다", () => {
    const asked = [...new Set(COMPLETE_PROBLEMS.map((p) => p.concept))].sort();
    expect(asked).toEqual(
      (Object.keys(CONCEPT_VARIANT) as Concept[]).slice().sort(),
    );
  });

  /** 어림짐작: 개념 없이 고르는 법(「사들이면 완성할까요?」 보기 차례) */
  const SHORTCUTS: Record<string, (p: CompleteProblem) => number> = {
    "늘 완성해요": () => 0,
    "늘 완성하지 못해요": () => 1,
    "늘 사들일 수 없어요": () => 2,
    "내가 나머지 별을 가졌으면 완성해요": (p) => {
      const board = handBoard(p.scene);
      const sq = squareOfStar(p.ask.star);
      return groupOf(sq).squares.every(
        (x) => x === sq || board.get(x)?.owner === 0,
      )
        ? 0
        : 1;
    },
    "별빛이 별 값보다 많으면 사들여 완성해요": (p) =>
      (p.scene.cash?.[0] ?? 0) > starValue(p.ask.star) ? 0 : 2,
  };

  it.each(Object.keys(SHORTCUTS))(
    "어림짐작 「%s」은 「사들이면 완성할까요?」 문제를 3분의 1 넘게 틀린다",
    (name) => {
      const pick = SHORTCUTS[name] as (p: CompleteProblem) => number;
      const misses = takes.filter((p) => pick(p) !== p.quiz.answer).length;
      expect(misses * 3).toBeGreaterThan(takes.length);
    },
  );
});

/* ───────────── 하나로 갈리나 ───────────── */

describe("셈 문제의 보기는 서로 20% 넘게 다르다", () => {
  it.each(each(amounts))("%s", (_id, p) => {
    const { values } = judge(p.scene, p.ask);
    for (let i = 1; i < values.length; i++) {
      const a = values[i - 1] ?? 0;
      const b = values[i] ?? 0;
      const top = Math.max(Math.abs(a), Math.abs(b));
      expect(b - a, `${a}·${b}`).toBeGreaterThan(0.2 * top);
    }
  });
});

/* ───────────── 글 속 숫자 ───────────── */

/** 사실의 값을 따로 다시 센다(손 셈과 판 자료, bench 기록으로) */
function recount(fact: CompleteFact, p: CompleteProblem | null): number[] {
  const sq = () => squareOfStar(fact.target);
  const scene = p?.scene;
  switch (fact.kind) {
    case "round":
      return [scene?.round ?? 0];
    case "seat":
      // 판 그림 이름(「컴퓨터 n」)이 장면에서 별을 가진 자리다
      return (scene?.stars ?? []).some(
        (s) => s.owner !== 0 && s.owner === fact.values[0],
      )
        ? [fact.values[0] ?? Number.NaN]
        : [Number.NaN];
    case "price":
      return [starValue(fact.target)];
    case "cash":
      return [scene?.cash?.[0] ?? 0];
    case "rent":
      return scene
        ? [
            handRent(scene, sq()),
            starValue(fact.target),
            handRentPermille(scene, sq()),
          ]
        : [];
    case "left":
      return scene && p
        ? [(scene.cash?.[0] ?? 0) - handRent(scene, squareOfStar(p.ask.star))]
        : [];
    case "takePrice":
      return [
        handPrice(fact.target),
        starValue(fact.target),
        HAND_PERMILLE.takeover ?? 0,
      ];
    case "extra":
      return p ? [handPrice(p.ask.star) - starValue(p.ask.star)] : [];
    case "starAsset":
      return [
        handAsset(fact.target),
        starValue(fact.target),
        HAND_PERMILLE.starAsset ?? 0,
      ];
    case "bonus":
      return [
        TUTORIAL_BOARD.groups.find((g) => g.id === fact.target)?.base ?? 0,
      ];
    case "ownerGain":
    case "myChange":
      return p ? [handAmount(p)] : [];
    case "times":
    case "rule":
      return [HAND_PERMILLE[fact.target] ?? 0];
    case "rounding":
      return [10];
    case "games":
      return [RECORD.games];
    case "benchDone":
      return [Math.round((RECORD.completedWins / RECORD.completedSeats) * 100)];
    case "benchNone":
      return [Math.round((RECORD.otherWins / RECORD.otherSeats) * 100)];
    case "benchShare":
      return [Math.round((RECORD.completedWins / RECORD.games) * 100)];
  }
}

/** 사실이 다시 센 값과 맞지 않으면 그 까닭 */
function factProblems(
  facts: readonly CompleteFact[],
  p: CompleteProblem | null,
) {
  const problems: string[] = [];
  for (const fact of facts) {
    const text = completeFactText(fact.kind, fact.target, recount(fact, p));
    if (text !== fact.text)
      problems.push(
        `${fact.kind} ${fact.target}: 「${fact.text}」 ≠ 「${text}」`,
      );
    if (!fact.text.includes(targetName(fact.target)))
      problems.push(`${fact.kind} ${fact.target}: 글 조각에 대상 이름이 없다`);
  }
  return problems;
}

/** 사실 조각을 모두 지운 뒤 남은 숫자(정거장 단 이름 「1단」·「2단」은 낱말이라 뺀다) */
function strayNumbers(
  texts: readonly string[],
  facts: readonly CompleteFact[],
) {
  const pieces = [...new Set(facts.map((f) => f.text))].sort(
    (a, b) => b.length - a.length,
  );
  return texts.flatMap((t) => {
    let rest = t;
    for (const piece of pieces) rest = rest.split(piece).join("");
    return rest.replace(/[1-3]단(?!원)/g, "").match(/\d[\d.,]*/g) ?? [];
  });
}

const problemTexts = (p: CompleteProblem) => [
  p.quiz.question,
  p.quiz.explain,
  ...p.quiz.options,
];

describe("글 속 숫자는 대상 이름과 묶인 사실이다", () => {
  it.each(each(COMPLETE_PROBLEMS))(
    "%s: 사실마다 값을 따로 다시 세면 같은 글 조각이 나온다",
    (_id, p) => {
      expect(factProblems(p.facts, p)).toEqual([]);
    },
  );

  it.each(each(COMPLETE_PROBLEMS))(
    "%s: 질문·해설에 사실 밖 숫자가 없다(셈 문제의 금액 보기는 판정 값)",
    (_id, p) => {
      const texts =
        p.ask.kind === "take"
          ? problemTexts(p)
          : [p.quiz.question, p.quiz.explain];
      expect(strayNumbers(texts, p.facts)).toEqual([]);
    },
  );

  it.each(COMPLETE_EXPLAINS.map((e) => [e.step.title, e] as const))(
    "설명 「%s」: 숫자는 모두 사실이고 다시 세면 같다",
    (_title, e) => {
      expect(factProblems(e.facts, null)).toEqual([]);
      expect(strayNumbers(e.step.body, e.facts)).toEqual([]);
    },
  );

  it("두 사실의 값을 맞바꾸면 다시 센 값과 달라 잡힌다", () => {
    const p = COMPLETE_PROBLEMS.find(
      (x) => x.id === "rent-first",
    ) as CompleteProblem;
    const left = p.facts.findIndex((f) => f.kind === "left");
    const cash = p.facts.findIndex((f) => f.kind === "cash");
    const swapped = p.facts.map((f, i) => {
      const other = i === left ? p.facts[cash] : i === cash ? p.facts[left] : f;
      const values = other?.values ?? f.values;
      return { ...f, values, text: completeFactText(f.kind, f.target, values) };
    });
    expect(factProblems(swapped, p)).toHaveLength(2);
  });

  it("글에 손으로 적은 숫자를 잡는다", () => {
    const p = COMPLETE_PROBLEMS.find(
      (x) => x.id === "take-third",
    ) as CompleteProblem;
    expect(
      strayNumbers([`${p.quiz.explain} 별빛이 ✦400 남아요.`], p.facts),
    ).toEqual(["400"]);
  });
});

/* ───────────── 배우는 사람이 보인 값으로 다시 셈한다 ───────────── */

const shown = (p: CompleteProblem, kind: CompleteFact["kind"]) =>
  p.facts.find((f) => f.kind === kind)?.values[0];

/** 글에 보인 숫자만으로 다시 셈해, 글·정답과 다르면 그 까닭 */
function displayedMismatches(p: CompleteProblem): string[] {
  const out: string[] = [];
  const cash = shown(p, "cash");
  const rent = shown(p, "rent");
  const left = shown(p, "left");
  const price = shown(p, "takePrice");
  const value = shown(p, "price");
  if (left !== undefined && left !== (cash ?? 0) - (rent ?? 0))
    out.push(`남는 별빛 ${left} ≠ ${cash} − ${rent}`);
  if (p.ask.kind === "take" && left !== undefined && price !== undefined) {
    const can = left >= price;
    if (can !== (p.quiz.answer !== 2))
      out.push(`남는 별빛 ${left}와 사들이는 값 ${price}로는 답이 다르다`);
  }
  if (p.ask.kind === "amount") {
    const asset = shown(p, "starAsset") ?? 0;
    const bonus = p.facts.filter((f) => f.kind === "bonus").at(-1)?.values[0];
    const again =
      p.ask.amount === "price"
        ? price
        : p.ask.amount === "ownerGain"
          ? (price ?? 0) - asset
          : -(price ?? 0) + asset + (bonus ?? 0);
    const answer = judge(p.scene, p.ask).values[p.quiz.answer];
    if (again !== answer) out.push(`보인 값으로 ${again}, 정답 ${answer}`);
    const extra = shown(p, "extra");
    if (extra !== undefined && extra !== (price ?? 0) - (value ?? 0))
      out.push(`더 받는 몫 ${extra} ≠ ${price} − ${value}`);
  }
  return out;
}

describe("배우는 사람이 보인 값으로 셈해도 같은 답이 나온다", () => {
  it.each(each(COMPLETE_PROBLEMS))("%s", (_id, p) => {
    expect(displayedMismatches(p)).toEqual([]);
  });

  it("보인 값으로 셈한 결과가 정답과 다르면 잡는다(남는 별빛을 이용료를 내기 전 값으로 보인 경우)", () => {
    const p = COMPLETE_PROBLEMS.find(
      (x) => x.id === "rent-first",
    ) as CompleteProblem;
    const facts = p.facts.map((f) =>
      f.kind === "left" ? { ...f, values: [p.scene.cash?.[0] ?? 0] } : f,
    );
    expect(displayedMismatches({ ...p, facts })).toHaveLength(2);
  });
});

/* ───────────── 단원 하나만 보고 풀기 ───────────── */

const explainText = COMPLETE_EXPLAINS.flatMap((e) => e.step.body).join("\n");
const explainFacts = COMPLETE_EXPLAINS.flatMap((e) => e.facts);

/** 개념마다 그 단원 설명 글에 있어야 하는 규칙 */
const CONCEPT_RULE: Record<Concept, RegExp> = {
  takeover: /\*\*사들이기\*\*는 남의 별에 멈춰 이용료를 낸 뒤/,
  oneStar: /사들이면 그 별 하나만 내 것이 돼요/,
  mortgagedCounts: /맡긴 별도 같은 별자리 별 수에는 들어요/,
  ownerComplete: /주인이 완성한 별자리의 별은 사들일 수 없어요/,
  mortgagedTarget: /맡긴 별은 이용료를 받지 않고, 사들일 수도 없어요/,
  price: /별 값의 1\.5배에 주인에게서 사는/,
  rentFirst:
    /이용료를 내고 남는 별빛이 사들이는 값보다 적으면 사들일 수 없어요/,
  starAsset: /별 하나는 자산에 별 값의 80%로 잡혀요/,
  bonus:
    /완성하는 순간 \*\*완성 덤\*\*도 자산에 더해져요. 완성 덤은 그 별자리에서 가장 비싼 별을 뺀 보통 별 하나의 값이에요/,
};

describe("단원 하나만 보고도 풀 수 있다(단원은 아무 차례로 시작한다)", () => {
  it.each(Object.entries(CONCEPT_RULE))(
    "개념 %s: 그 규칙이 이 단원 설명 글에 있다",
    (_concept, rule) => {
      expect(explainText).toMatch(rule);
    },
  );

  it("사들이는 배수와 별 자산 몫은 설명 글의 사실이다", () => {
    expect(
      explainFacts
        .filter((f) => f.kind === "times" || f.kind === "rule")
        .map((f) => f.target)
        .sort(),
    ).toEqual(["completeShare", "pair", "single", "starAsset", "takeover"]);
  });

  it.each(each(COMPLETE_PROBLEMS))(
    "%s: 「멈췄어요」라고 한 별에 내 우주선이 있고, 질문이 말한 주인·맡김이 판 그림과 같다",
    (_id, p) => {
      expect(p.quiz.question).toContain("멈췄어요");
      const state = sceneState(p.scene);
      expect(state.positions[0]).toBe(squareOfStar(p.at));
      const facts = sceneFacts(p.scene);
      const sq = squareOfStar(p.at);
      // 묻는 별은 컴퓨터 1의 별이고, 맡긴 별이면 질문이 그렇다고 말한다
      expect(facts.owners[sq]).toBe(1);
      for (const s of p.scene.stars ?? [])
        if (s.mortgaged)
          expect(p.quiz.question).toMatch(
            new RegExp(
              `${targetName(starOn(s.square).star.id)}[은는을를] 우주국에 맡겼어요`,
            ),
          );
    },
  );
});

/* ───────────── bench 기록 ───────────── */

describe("설명 글의 bench 숫자", () => {
  it("기록이 지금 소스(엔진·컴퓨터 판단·bench 셈)로 만든 것이다", () => {
    expect(completionSourceCount()).toBe(22);
    expect(RECORD.source).toBe(completionSourceHash());
  });

  it("글의 퍼센트는 기록 수에서 나온다(완성한 사람 1등 몫이 못 한 사람보다 크다)", () => {
    const pct = benchPercents(RECORD);
    expect(pct).toEqual({
      done: Math.round((100 * RECORD.completedWins) / RECORD.completedSeats),
      none: Math.round((100 * RECORD.otherWins) / RECORD.otherSeats),
      share: Math.round((100 * RECORD.completedWins) / RECORD.games),
    });
    expect(RECORD.completedWins + RECORD.otherWins).toBe(RECORD.games);
    expect(RECORD.completedSeats + RECORD.otherSeats).toBe(RECORD.games * 4);
    expect(pct.done).toBeGreaterThan(pct.none);
  });

  it("「컴퓨터끼리 둔 판」이라고 밝히고, 「완성하면 이긴다」로 쓰지 않는다", () => {
    expect(explainText).toContain("컴퓨터끼리 둔 판이라");
    expect(explainText).not.toMatch(/완성하면 이(겨|긴)/);
  });
});

describe("글 말투", () => {
  it("설명·질문·해설은 해요체 마침표 문장이다(보기는 단추 글이라 뺀다)", () => {
    expect(
      toneProblems([
        ...COMPLETE_EXPLAINS.flatMap((e) => e.step.body),
        ...COMPLETE_PROBLEMS.flatMap((p) => [p.quiz.question, p.quiz.explain]),
      ]),
    ).toEqual([]);
  });
});

/* ───────────── 장면 ───────────── */

describe("장면", () => {
  it("넷이서 하는 기본 판, 제철 하늘을 끈 판이다(「무엇을 살까」·「언제 올릴까」와 같다)", () => {
    for (const p of COMPLETE_PROBLEMS) {
      expect(p.scene.players).toBe(4);
      expect(p.scene.sky).toBeUndefined();
      const state = sceneState(p.scene);
      expect(state.rules.players).toBe(4);
      expect(state.rules.takeover).toBe(true);
      expect(state.turn.seat).toBe(0);
      expect(state.positions).toHaveLength(4);
      expect(BOARD_SIZE).toBe(32);
    }
  });

  it.each(each(takes))("%s: 장면의 이용료가 손으로 센 값과 같다", (_id, p) => {
    const sq = squareOfStar(p.ask.star);
    expect(takeDetail(p.scene, p.ask.star).rent).toBe(handRent(p.scene, sq));
  });
});
