// 고급 「판 끝 셈」(docs/60-curriculum-galaxy.md 2절 고급).
// 퀴즈 정답이 판정 함수(judge)의 답인지, 그 답이 손으로 센 자산(docs/48 2-10, 엔진 코드를 쓰지 않음)과 같은지,
// 실제 판(엔진 step·stepWithDice)에서 그 행동을 하면 자산·순위가 판정과 같고 차례를 마치면 판이 끝나는지,
// 문제마다 가르치는 개념 하나만 모르는 풀이로는 답이 달라지는지, 글 속 숫자가 모두 대상 이름과 묶인 사실이고 다시 세면 같은지 본다.

import {
  type Action,
  assetsOf,
  type GalaxyState,
  standingsOf,
  step,
  stepWithDice,
} from "@game/galaxy-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import { GALAXY_LESSONS } from "./tutorial";
import {
  afterAct,
  CONCEPT_VARIANT,
  type Concept,
  changeOf,
  END_EXPLAINS,
  END_PROBLEMS,
  ENDGAME_LESSON,
  type EndFact,
  type EndProblem,
  endFactText,
  judge,
  RANK_PLACES,
  rankOf,
} from "./tutorial-endgame";
import {
  type BoardScene,
  sceneFacts,
  sceneState,
  squareOfStar,
  TUTORIAL_BOARD,
} from "./tutorial-scene";

/* ───────────── 손으로 세는 자산(docs/48 2-10 g5) ───────────── */

const HAND_PCT = {
  starAsset: 800,
  sellBack: 500,
  revisitBuild: 500,
  mortgage: 500,
  unmortgage: 550,
};
const LAST_ROUND = 36;

const value = (sq: number) => TUTORIAL_BOARD.squares[sq]?.star?.value ?? 0;
const groupOf = (sq: number) => TUTORIAL_BOARD.squares[sq]?.star?.group ?? -1;
const base = (g: number) => TUTORIAL_BOARD.groups[g]?.base ?? 0;
const levelCost = (sq: number) => base(groupOf(sq)) / 2;
const pctOf = (x: number, pm: number) => Math.floor((x * pm) / 1000);
const ceilPct = (x: number, pm: number) => Math.ceil((x * pm) / 1000);

interface HandStar {
  square: number;
  owner: number;
  level: number;
  mortgaged: boolean;
}
interface HandBoard {
  stars: HandStar[];
  cash: number[];
}

const handBoard = (scene: BoardScene): HandBoard => ({
  stars: (scene.stars ?? []).map((s) => ({
    square: s.square,
    owner: s.owner,
    level: s.level ?? 1,
    mortgaged: s.mortgaged ?? false,
  })),
  cash: [...(scene.cash ?? [])],
});

/** 손 셈 자산: 별빛 + 별 80%(맡긴 별은 80% − 되찾을 55%) + 올린 단마다 한 단 값의 절반 + 완성 덤 */
function handAssets(b: HandBoard, seat: number): number {
  let total = b.cash[seat] ?? 0;
  const mine = b.stars.filter((s) => s.owner === seat);
  for (const s of mine) {
    const share = pctOf(value(s.square), HAND_PCT.starAsset);
    total += s.mortgaged
      ? share - ceilPct(value(s.square), HAND_PCT.unmortgage)
      : share;
    total += (s.level - 1) * pctOf(levelCost(s.square), HAND_PCT.sellBack);
  }
  for (const g of new Set(mine.map((s) => groupOf(s.square)))) {
    const all = TUTORIAL_BOARD.squares.filter((x) => x.star?.group === g);
    if (all.every((x) => mine.some((s) => s.square === x.index)))
      total += base(g);
  }
  return total;
}

/** 손으로 행동을 둔다 */
function handAct(p: EndProblem): HandBoard {
  const b = handBoard(p.scene);
  const act = p.ask.act;
  const sq = squareOfStar(act.star);
  const star = b.stars.find((s) => s.square === sq);
  const cash = b.cash;
  switch (act.type) {
    case "buy":
      b.stars.push({ square: sq, owner: 0, level: 1, mortgaged: false });
      cash[0] = (cash[0] ?? 0) - value(sq);
      break;
    case "raise":
      cash[0] =
        (cash[0] ?? 0) -
        (act.half
          ? pctOf(levelCost(sq), HAND_PCT.revisitBuild)
          : levelCost(sq));
      if (star) star.level += 1;
      break;
    case "sell":
      cash[0] = (cash[0] ?? 0) + pctOf(levelCost(sq), HAND_PCT.sellBack);
      if (star) star.level -= 1;
      break;
    case "mortgage":
      cash[0] = (cash[0] ?? 0) + pctOf(value(sq), HAND_PCT.mortgage);
      if (star) star.mortgaged = true;
      break;
    case "unmortgage":
      cash[0] = (cash[0] ?? 0) - ceilPct(value(sq), HAND_PCT.unmortgage);
      if (star) star.mortgaged = false;
      break;
  }
  return b;
}

const handChange = (p: EndProblem) =>
  handAssets(handAct(p), 0) - handAssets(handBoard(p.scene), 0);

/** 손 셈 순위: 0 혼자 1등, 1 같은 1등, 2 2등 */
function handRank(p: EndProblem): number {
  const b = handAct(p);
  const [me, them] = [handAssets(b, 0), handAssets(b, 1)];
  const diff = me !== them ? me - them : (b.cash[0] ?? 0) - (b.cash[1] ?? 0);
  return diff > 0 ? 0 : diff === 0 ? 1 : 2;
}

const each = (list: readonly EndProblem[]) =>
  list.map((p) => [p.id, p] as const);
const changes = END_PROBLEMS.filter((p) => p.ask.kind === "change");
const ranks = END_PROBLEMS.filter((p) => p.ask.kind === "rank");

/* ───────────── 엔진으로 두어 보기 ───────────── */

function play(state: GalaxyState, action: Action): GalaxyState {
  const r = step(state, 0, action);
  if (!r.ok) throw new Error(r.error);
  return r.state;
}
function rollTo(state: GalaxyState, dice: [number, number]): GalaxyState {
  const r = stepWithDice(state, 0, dice);
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

/**
 * 실제 판에서 문제의 행동을 한 뒤 상태. 사기는 그 별 세 칸 뒤에서 1·2로 굴려 멈춘 뒤 사고, 다시 멈춘 차례의 반값은 그 별
 * 세 칸 뒤에서 굴려 내 별에 멈춘 뒤 올린다. 나머지 행동은 굴리기 전 내 차례에 한다
 */
function acted(p: EndProblem): GalaxyState {
  const act = p.ask.act;
  // 공문 칸에 멈추면 모두 같은 값을 받는 공문(5 보급선)이 나와 견주는 값이 바뀌지 않는다
  const s0 = sceneState(p.scene, { deck: [5] });
  const sq = squareOfStar(act.star);
  if (act.type === "buy") {
    const here = rollTo(
      { ...s0, positions: [sq - 3, ...s0.positions.slice(1)] },
      [1, 2],
    );
    return play(here, { type: "buy" });
  }
  if (act.type === "raise" && act.half) {
    const at = p.scene.positions?.[0] ?? 0;
    const here = rollTo(
      { ...s0, positions: [at - 3, ...s0.positions.slice(1)] },
      [1, 2],
    );
    return play(here, { type: "build", square: sq });
  }
  const type = act.type === "raise" ? "build" : act.type;
  return play(s0, { type, square: sq } as Action);
}

/** 내 차례를 마친다(아직 굴리지 않았으면 공문 칸으로 굴린다) */
function endTurn(state: GalaxyState): GalaxyState {
  let s = state;
  if (s.turn.next === "roll") {
    const at = s.positions[0] ?? 0;
    const notice = [4, 12, 20, 28].find((n) => {
      const k = (n - at + 32) % 32;
      return k >= 3 && k <= 11;
    });
    const k = ((notice ?? 0) - at + 32) % 32;
    const a = Math.max(1, k - 6);
    s = rollTo(s, [a, k - a]);
  }
  return play(s, { type: "end" });
}

describe("판정과 셈", () => {
  it("일곱 문제가 「판 끝 셈」 퀴즈로, 배우기 마지막 단원이다", () => {
    const ids = GALAXY_LESSONS.map((l) => l.id);
    expect(ids.at(-1)).toBe("endgame");
    expect(END_PROBLEMS).toHaveLength(7);
    expect(ENDGAME_LESSON.steps.filter((s) => s.kind === "quiz")).toEqual(
      END_PROBLEMS.map((p) => p.quiz),
    );
  });

  it.each(each(END_PROBLEMS))(
    "%s: 퀴즈 정답과 보기는 판정 함수(judge)가 낸 것이고, 손으로 센 자산·순위와 같다",
    (_id, p) => {
      const { answer, values } = judge(p.scene, p.ask);
      expect(p.quiz.answer).toBe(answer);
      expect(p.quiz.options).toHaveLength(values.length);
      expect(changeOf(p.scene, p.ask.act)).toBe(handChange(p));
      if (p.ask.kind === "rank") expect(answer).toBe(handRank(p));
      else expect(values[answer]).toBe(handChange(p));
    },
  );

  it.each(each(END_PROBLEMS))(
    "%s: 실제 판에서 그 행동을 하면 판 사실·자산·순위가 판정과 같고, 내 차례를 마치면 판이 끝난다",
    (_id, p) => {
      const before = sceneState(p.scene);
      const after = acted(p);
      const expected = afterAct(sceneFacts(p.scene), p.ask.act);
      expect(after.owners).toEqual(expected.owners);
      expect(after.levels).toEqual(expected.levels);
      expect(after.mortgaged).toEqual(expected.mortgaged);
      expect(after.cash).toEqual(expected.cash);
      expect(assetsOf(after, 0) - assetsOf(before, 0)).toBe(
        changeOf(p.scene, p.ask.act),
      );
      const ended = endTurn(after);
      expect(["requestReveal", "gameOver"]).toContain(ended.phase);
      expect(ended.round).toBe(LAST_ROUND);
      if (p.ask.kind === "rank") {
        const rows = standingsOf(ended);
        const me = rows.find((r) => r.seat === 0);
        const tied = rows.filter((r) => r.rank === me?.rank).length > 1;
        const [place, tie] = RANK_PLACES[p.quiz.answer] ?? [0, 0];
        expect(me?.rank).toBe(place);
        expect(tied ? 1 : 0).toBe(tie);
      }
    },
  );

  it("「마지막 자리」 장면이 아니면 같은 차례를 마쳐도 판이 끝나지 않는다(시험이 끝남을 잡는다)", () => {
    const p = END_PROBLEMS[0] as EndProblem;
    const s = endTurn(acted({ ...p, scene: { ...p.scene, last: false } }));
    expect(s.phase).toBe("turn");
    expect(s.turn.seat).toBe(1);
  });
});

/* ───────────── 개념이 있어야 풀린다 ───────────── */

describe("문제가 가르치는 개념 때문에 풀린다", () => {
  it.each(each(END_PROBLEMS))(
    "%s: 그 개념만 모르는 풀이로는 정답이 나오지 않고, 그 풀이가 고를 보기가 있다",
    (_id, p) => {
      const variant = CONCEPT_VARIANT[p.concept];
      const right = judge(p.scene, p.ask);
      const wrong = judge(p.scene, p.ask, variant).answer;
      expect(wrong).not.toBe(right.answer);
      expect(wrong).toBeGreaterThanOrEqual(0);
      expect(wrong).toBeLessThan(right.values.length);
    },
  );

  it("가르치는 개념 일곱을 모두 문제로 묻는다", () => {
    expect([...new Set(END_PROBLEMS.map((p) => p.concept))].sort()).toEqual(
      (Object.keys(CONCEPT_VARIANT) as Concept[]).slice().sort(),
    );
  });

  it("단원의 중심 개념(자산에는 낸 값보다 적게 잡힌다)을 모르는 풀이는 문제의 절반 넘게 틀린다", () => {
    const misses = END_PROBLEMS.filter(
      (p) => judge(p.scene, p.ask, "atCost").answer !== p.quiz.answer,
    ).length;
    expect(misses * 2).toBeGreaterThan(END_PROBLEMS.length);
  });

  it("정답 보기 자리가 한쪽으로 쏠리지 않는다(어느 자리도 절반을 넘지 않는다)", () => {
    for (const i of [0, 1, 2]) {
      const c = END_PROBLEMS.filter((p) => p.quiz.answer === i).length;
      expect(c * 2).toBeLessThanOrEqual(END_PROBLEMS.length);
    }
  });

  const SHORTCUTS: Record<string, (p: EndProblem) => number> = {
    "늘 「그대로예요」·혼자 1등": (p) =>
      p.ask.kind === "rank" ? 0 : p.quiz.options.indexOf("그대로예요"),
    "늘 가장 많이 주는 보기": () => 0,
    "늘 가장 적게 주는 보기": (p) => p.quiz.options.length - 1,
  };
  it.each(Object.keys(SHORTCUTS))(
    "어림짐작 「%s」은 문제를 3분의 1 넘게 틀린다",
    (name) => {
      const pick = SHORTCUTS[name] as (p: EndProblem) => number;
      const misses = END_PROBLEMS.filter(
        (p) => pick(p) !== p.quiz.answer,
      ).length;
      expect(misses * 3).toBeGreaterThan(END_PROBLEMS.length);
    },
  );
});

describe("가름 폭: 견주는 값이 20% 넘게 다르다", () => {
  const apart = (a: number, b: number) =>
    Math.abs(a - b) > 0.2 * Math.max(Math.abs(a), Math.abs(b));

  it.each(each(changes))("%s: 자산 변화 보기끼리", (_id, p) => {
    const { values } = judge(p.scene, p.ask);
    for (let i = 1; i < values.length; i++)
      expect(apart(values[i - 1] ?? 0, values[i] ?? 0), `${values}`).toBe(true);
  });

  it.each(each(ranks))(
    "%s: 순위를 가르는 자산 차이(맞는 풀이와 개념을 모르는 풀이)",
    (_id, p) => {
      const facts = sceneFacts(p.scene);
      const gap = assetsOf(facts, 1) - assetsOf(facts, 0);
      const change = changeOf(p.scene, p.ask.act);
      // 자산이 같은 장면(별빛으로 가름)은 별빛 차이를 본다
      if (gap === 0 && change === 0) {
        const after = afterAct(facts, p.ask.act);
        expect(apart(after.cash[0] ?? 0, after.cash[1] ?? 0)).toBe(true);
        return;
      }
      expect(apart(change, gap)).toBe(true);
      expect(
        apart(changeOf(p.scene, p.ask.act, CONCEPT_VARIANT[p.concept]), gap),
      ).toBe(true);
    },
  );
});

/* ───────────── 글 속 숫자 ───────────── */

function recount(facts: readonly EndFact[], p: EndProblem | null): number[][] {
  const scene = p?.scene;
  const after = p ? handAct(p) : null;
  let assetsSeen = 0;
  let cashSeen = 0;
  return facts.map((fact) => {
    const [a = 0, b = 0] = fact.values;
    const t = fact.target;
    switch (fact.kind) {
      case "round":
        return [LAST_ROUND];
      case "price":
        return [value(squareOfStar(t))];
      case "share": {
        const pm = HAND_PCT[t as keyof typeof HAND_PCT];
        const result = t === "unmortgage" ? ceilPct(a, pm) : pctOf(a, pm);
        return [a, pm, result];
      }
      case "pct":
        return [HAND_PCT[t as keyof typeof HAND_PCT]];
      case "levelCost": {
        const g = TUTORIAL_BOARD.groups.findIndex((x) => x.id === t);
        return [base(g) / 2];
      }
      case "level": {
        // 질문은 「내 별 셋 모두 n단」이라, 내 별의 단이 모두 같고 그 값이다
        const levels = new Set(
          (scene?.stars ?? [])
            .filter((s) => s.owner === 0)
            .map((s) => s.level ?? 1),
        );
        return levels.size === 1 ? [...levels] : [Number.NaN];
      }
      case "bonus": {
        const g = TUTORIAL_BOARD.groups.findIndex((x) => x.id === t);
        return [base(g)];
      }
      case "remain": {
        const share = pctOf(
          value(squareOfStar(p?.ask.act.star ?? "")),
          HAND_PCT.starAsset,
        );
        const back = ceilPct(
          value(squareOfStar(p?.ask.act.star ?? "")),
          HAND_PCT.unmortgage,
        );
        return [share, back, share - back];
      }
      case "assets": {
        // 질문이 먼저 만들어져, 처음 둘(나·컴퓨터)은 행동 전이고 그 뒤 둘은 해설의 행동 뒤다
        const board =
          assetsSeen++ < 2
            ? handBoard(scene as BoardScene)
            : (after as HandBoard);
        return [handAssets(board, Number(t))];
      }
      case "cash": {
        const board =
          cashSeen++ < 2
            ? handBoard(scene as BoardScene)
            : (after as HandBoard);
        return [board.cash[Number(t)] ?? 0];
      }
      case "change":
        return [p ? handChange(p) : a];
      case "rank":
        return RANK_PLACES[p ? handRank(p) : 0] ?? [a, b];
      default:
        return [Number.NaN];
    }
  });
}

function factProblems(facts: readonly EndFact[], p: EndProblem | null) {
  const again = recount(facts, p);
  const problems: string[] = [];
  facts.forEach((fact, i) => {
    const text = endFactText(fact.kind, fact.target, again[i] ?? []);
    if (text !== fact.text)
      problems.push(`${fact.kind}: 「${fact.text}」 ≠ 「${text}」`);
  });
  return problems;
}

function strayNumbers(texts: readonly string[], facts: readonly EndFact[]) {
  const pieces = [...new Set(facts.map((f) => f.text))].sort(
    (a, b) => b.length - a.length,
  );
  return texts.flatMap((t) => {
    let rest = t;
    for (const piece of pieces) rest = rest.split(piece).join("");
    return rest.match(/\d[\d.,]*/g) ?? [];
  });
}

describe("글 속 숫자는 대상 이름과 묶인 사실이다", () => {
  it.each(each(END_PROBLEMS))(
    "%s: 사실마다 값을 손으로 다시 세면 같은 글 조각이 나온다",
    (_id, p) => {
      expect(factProblems(p.facts, p)).toEqual([]);
    },
  );

  it.each(each(END_PROBLEMS))(
    "%s: 질문·해설에 사실 밖 숫자가 없다",
    (_id, p) => {
      expect(strayNumbers([p.quiz.question, p.quiz.explain], p.facts)).toEqual(
        [],
      );
    },
  );

  it.each(END_EXPLAINS.map((e) => [e.step.title, e] as const))(
    "설명 「%s」: 숫자는 모두 사실이고 다시 세면 같다",
    (_title, e) => {
      expect(factProblems(e.facts, null)).toEqual([]);
      expect(strayNumbers(e.step.body, e.facts)).toEqual([]);
    },
  );

  it("두 사실의 값을 맞바꾸면 다시 센 값과 달라 잡힌다", () => {
    const p = END_PROBLEMS.find((x) => x.id === "mortgage") as EndProblem;
    const i = p.facts.findIndex((f) => f.kind === "share");
    const j = p.facts.findIndex((f) => f.kind === "remain");
    const swapped = p.facts.map((f, k) => {
      if (k !== i && k !== j) return f;
      const values = k === i ? [220, 500, 55] : [176, 121, 110];
      return { ...f, values, text: endFactText(f.kind, f.target, values) };
    });
    expect(factProblems(swapped, p).length).toBeGreaterThanOrEqual(2);
  });

  it("글에 손으로 적은 숫자를 잡는다", () => {
    const p = END_PROBLEMS.find((x) => x.id === "lone") as EndProblem;
    expect(
      strayNumbers([`${p.quiz.explain} 다음에는 ✦44를 잃어요.`], p.facts),
    ).toEqual(["44"]);
  });
});

describe("배우는 사람이 글에 보인 값으로 셈해도 같은 답이 나온다", () => {
  it.each(each(END_PROBLEMS))(
    "%s: 해설에 보인 셈 조각을 이으면 자산 변화가 나온다",
    (_id, p) => {
      const share = p.facts
        .filter((f) => f.kind === "share")
        .map((f) => f.values);
      const price =
        p.facts.find((f) => f.kind === "price" && f.target === p.ask.act.star)
          ?.values[0] ?? 0;
      const bonus = p.facts.find((f) => f.kind === "bonus")?.values[0] ?? 0;
      const cost = p.facts.find((f) => f.kind === "levelCost")?.values[0] ?? 0;
      const remain = p.facts.find((f) => f.kind === "remain")?.values ?? [
        0, 0, 0,
      ];
      const act = p.ask.act;
      let shown: number;
      switch (act.type) {
        case "buy":
          shown = -price + (share[0]?.[2] ?? 0) + bonus;
          break;
        case "raise":
          shown = act.half
            ? -(share[0]?.[2] ?? 0) + (share[1]?.[2] ?? 0)
            : -cost + (share[0]?.[2] ?? 0);
          break;
        case "sell":
          // 돌려받는 별빛(첫 조각) − 자산에서 빠지는 그 단의 몫(둘째 조각). 둘 다 해설에 있어야 한다
          expect(share).toHaveLength(2);
          shown = (share[0]?.[2] ?? Number.NaN) - (share[1]?.[2] ?? Number.NaN);
          break;
        case "mortgage":
          shown = (share[0]?.[2] ?? 0) + (remain[2] ?? 0) - (remain[0] ?? 0);
          break;
        case "unmortgage":
          shown =
            -(share.find((s) => s[1] === 550)?.[2] ?? 0) +
            (remain[0] ?? 0) -
            (remain[2] ?? 0);
          break;
      }
      expect(shown).toBe(changeOf(p.scene, act));
    },
  );
});

/* ───────────── 단원 하나만 보고 풀기 ───────────── */

const explainText = END_EXPLAINS.flatMap((e) => e.step.body).join("\n");

const CONCEPT_RULE: Record<Concept, RegExp> = {
  starShare: /\*\*자산\*\*은 별빛에 가진 별 값의 80%/,
  bonus: /완성한 별자리마다 \*\*완성 덤\*\*/,
  levelShare: /올린 정거장 한 단마다 한 단 값의 50%/,
  revisitHalf:
    /다시 멈춘 차례에는 그 별자리 정거장 한 단을 한 단 값의 50%로 올려요/,
  mortgageShare: /맡긴 별은 자산에 별 몫에서 되찾을 값을 뺀 만큼만 잡혀요/,
  sellBack: /올린 단을 하나 내리면 한 단 값의 50%를 돌려받아요/,
  tieBreak: /자산이 같으면 별빛이 많은 사람이 앞서고/,
};

describe("단원 하나만 보고도 풀 수 있다(단원은 아무 차례로 시작한다)", () => {
  it.each(Object.entries(CONCEPT_RULE))(
    "개념 %s: 그 규칙이 이 단원 설명 글에 있다",
    (_c, rule) => {
      expect(explainText).toMatch(rule);
    },
  );

  it.each(each(END_PROBLEMS))(
    "%s: 질문이 말한 자리·별·맡김이 판 그림과 같다",
    (_id, p) => {
      const state = sceneState(p.scene);
      const act = p.ask.act;
      const sq = squareOfStar(act.star);
      if (p.quiz.question.includes("멈췄어요")) {
        const named =
          TUTORIAL_BOARD.squares[state.positions[0] ?? -1]?.star?.star.ko ?? "";
        expect(p.quiz.question).toContain(`${named}`);
        expect(p.quiz.question).toMatch(
          new RegExp(`${named}(\\(✦\\d+\\))?에 (이번 차례에 다시 )?멈췄어요`),
        );
      }
      if (act.type === "buy") expect(state.owners[sq]).toBe(-1);
      else expect(state.owners[sq]).toBe(0);
      if (act.type === "unmortgage") expect(state.mortgaged[sq]).toBe(true);
      if (p.quiz.question.includes("우주국에 맡겼어요"))
        expect(state.mortgaged.filter(Boolean).length).toBe(2);
      expect(p.scene.last).toBe(true);
      expect(p.scene.round).toBe(LAST_ROUND);
    },
  );
});

describe("글 말투", () => {
  it("설명·질문·해설은 해요체 마침표 문장이다", () => {
    expect(
      toneProblems([
        ...END_EXPLAINS.flatMap((e) => e.step.body),
        ...END_PROBLEMS.flatMap((p) => [p.quiz.question, p.quiz.explain]),
      ]),
    ).toEqual([]);
  });

  it("판정 순위 함수와 엔진 순위가 같은 꼴로 읽힌다(rankOf는 엔진 standingsOf를 쓴다)", () => {
    for (const p of ranks)
      expect(rankOf(p.scene, p.ask.act)).toBe(p.quiz.answer);
  });
});
