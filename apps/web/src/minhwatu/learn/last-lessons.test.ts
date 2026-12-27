/*
 * 민화투 배우기 고급 판단 「마지막 두 장」 단원(learn/last-lessons.ts `lastLessonOnce`, docs/60-curriculum-minhwatu.md M14).
 * 여기서는 기록이 지금 소스로 만든 것인지, 정답이 엔진으로 모든 경우를 둔 값과 맞는지, 문제가 그 개념 하나 때문에 풀리는지,
 * 가르치는 사실(끝까지 쥔 카드는 짝과 함께 내 것, 놓은 카드가 돌아올 확률)이 엔진에서도 그런지, 글 속 숫자와 그림이 맞는지 본다.
 */
import { cardOf, HWATU_DECK, monthOf } from "@game/hwatu";
import {
  cardPoints,
  createMatch,
  floorMatches,
  type MinhwatuState,
  STANDARD_RULES,
  scoreRound,
  step,
  YAK_CARDS,
  YAK_NAMES,
  yakList,
  yaksOf,
} from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import type { Explain, Quiz } from "@/hwatu/learn/card-lessons";
import { TAGS } from "@/hwatu/learn/card-quiz";
import { groupFaults, lessonSlots } from "@/hwatu/learn/strategy-select-suite";
import { toneProblems } from "@/study/tone";

import { minhwatuLessons } from "../tutorial";
import RECORD from "./last-bench.json";
import { type LastFact, toldLast } from "./last-facts";
import {
  BOTH_EXAMPLE,
  LAST_RECORD,
  LAST_STEP_FACTS,
  LAST_STEP_PROBLEM,
  type LastProblem,
  YAK_EXAMPLE,
} from "./last-lessons";
import {
  againstFloorLesson,
  keepWorth,
  LAST_CONCEPTS,
  LAST_FULL,
  LAST_LESSON_ID,
  lastShortcutHits,
  lastWithout,
  matesOf,
  pairPoints,
  putWith,
  returnChance,
  yakMakers,
} from "./last-quiz";
import {
  answerOf,
  blocksOnly,
  boundsOf,
  LAST_SELECT,
  lastPerConcept,
  lastSelector,
  putByValue,
} from "./last-select-suite";
import {
  lastSourceCount,
  lastSourceHash,
  strategySourceCount,
} from "./strategy-hash-suite";
import { ME, MIN_GAP, unseenOf, type YakScene } from "./yak-quiz";

const LESSONS = minhwatuLessons();
const LESSON = LESSONS.find((l) => l.id === LAST_LESSON_ID);
if (!LESSON) throw new Error("마지막 두 장 단원이 없다");
const STEPS = LESSON.steps as (Explain | Quiz)[];
const PAGES = STEPS.filter((s): s is Explain => s.kind === "explain");
const TEXT = PAGES.flatMap((s) => s.body).join("\n");
const PROBLEMS = LAST_RECORD.problems;
const PROBLEM_STEPS = STEPS.flatMap((s) => {
  if (s.kind !== "quiz") return [];
  const data = LAST_STEP_PROBLEM.get(s);
  return data ? [{ step: s, data }] : [];
});
const CASES = PROBLEMS.map(
  (p, i) =>
    [`${i}번 ${p.concept} ${p.scene.captured.length}명 ${p.game}`, p] as const,
);
const stepOf = (p: LastProblem) => {
  const q = PROBLEM_STEPS.find((x) => x.data.problem === p);
  if (!q) throw new Error("단원에 없는 문제");
  return q;
};
const rulesFor = (p: LastProblem) => ({
  ...STANDARD_RULES,
  players: p.scene.captured.length as 2 | 3,
});
const putOf = (p: LastProblem) =>
  p.scene.hand.indexOf(p.options[0].card) as 0 | 1;

/* ───────── 엔진으로 판 끝까지(장면 고르기 도구와 따로 만든 틀) ───────── */

function* permutations(xs: readonly string[]): Generator<string[]> {
  if (xs.length === 0) yield [];
  for (const x of xs)
    for (const rest of permutations(xs.filter((y) => y !== x)))
      yield [x, ...rest];
}
const play = (
  s: MinhwatuState,
  action: Parameters<typeof step>[2],
): MinhwatuState => {
  const r = step(s, s.turn, action);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};
/** `put`을 먼저 놓고 끝까지 둔 판의 먹은 패(짝이 둘이면 앞의 것) */
function finished(scene: YakScene, put: string, order: readonly string[]) {
  const n = scene.captured.length as 2 | 3;
  const keep = scene.hand.find((c) => c !== put) as string;
  let s: MinhwatuState = {
    ...createMatch({ ...STANDARD_RULES, players: n }, 1).state,
    phase: "play",
    turn: ME,
    dealer: 1,
    hands: scene.captured.map((_, i) =>
      i === ME ? [put, keep] : [order[i - 1] as string],
    ),
    floor: [...scene.floor],
    captured: scene.captured.map((c) => [...c]),
    deck: order.slice(n - 1),
  };
  while (s.phase === "play" || s.phase === "pick") {
    const card =
      s.phase === "pick"
        ? (s.pending?.flipped as string)
        : (s.hands[s.turn]?.[0] as string);
    const found = floorMatches(s.floor, card);
    const target = found.length === 2 ? { target: found[0] as string } : {};
    s = play(
      s,
      s.phase === "pick"
        ? { type: "pick", target: found[0] as string }
        : { type: "play", card, ...target },
    );
  }
  return s.captured;
}

describe("기록과 단원 자리", () => {
  it("기록은 지금 소스로 만든 것이다(다르면 last.strength.ts를 UPDATE=1로 다시 돌린다)", () => {
    expect(lastSourceCount()).toBe(strategySourceCount() + 2);
    expect(RECORD.source).toBe(lastSourceHash());
  });

  it("기록의 문제는 모두 단원에 쓰이고, 개념·인원·모르는 꼴마다 정한 수만큼이며, 한 판에서 하나만 낸다", () => {
    expect(PROBLEM_STEPS.map((q) => q.data.index)).toEqual(
      PROBLEMS.map((_, i) => i),
    );
    for (const q of LAST_SELECT.quota)
      expect(
        PROBLEMS.filter(
          (p) =>
            p.concept === q.concept &&
            p.scene.captured.length === q.players &&
            (q.half === undefined || p.half === q.half),
        ),
        JSON.stringify(q),
      ).toHaveLength(q.count);
    for (const c of LAST_CONCEPTS)
      expect(PROBLEMS.filter((p) => p.concept === c)).toHaveLength(
        lastPerConcept(c),
      );
    expect(new Set(PROBLEMS.map((p) => p.game)).size).toBe(PROBLEMS.length);
  });

  it("「광 먼저냐 약 먼저냐」 뒤, 「인원에 따라」 앞에 까닭부터 여는 설명 일곱 → 문제", () => {
    const ids = LESSONS.map((l) => l.id);
    const at = ids.indexOf(LAST_LESSON_ID);
    expect([ids[at - 1], ids[at + 1]]).toEqual(["strategy-order", "players"]);
    expect(STEPS.map((s) => (s.kind === "explain" ? s.title : s.kind))).toEqual(
      [
        "끝까지 쥔 카드는 내 것",
        "먹는 법과 카드 점수",
        "약과 판 점수",
        "첫째, 못 본 짝 세기",
        "둘째, 약 보기",
        "셋째, 점수 보기",
        "대개 맞지만 늘 맞지는 않아요",
        ...PROBLEMS.map(() => "quiz"),
      ],
    );
    for (const p of PAGES) expect(p.body.length, p.title).toBeLessThan(6);
  });
});

describe("문제의 정답", () => {
  it.each(CASES)(
    "%s: 장면은 내가 맨 나중에 내는 두 장 자리다(모든 카드가 한 번씩, 남은 한 장씩, 두 장 모두 짝이 바닥에 없음)",
    (_n, p) => {
      const n = p.scene.captured.length;
      const seen = [
        ...p.scene.hand,
        ...p.scene.floor,
        ...p.scene.captured.flat(),
      ];
      expect(new Set(seen).size).toBe(seen.length);
      // 남의 손패 한 장씩 + 앞으로 낼 카드마다 뒤집을 더미
      expect(HWATU_DECK.length - seen.length).toBe(n - 1 + (n + 1));
      expect(p.scene.hand).toHaveLength(2);
      expect(new Set(p.scene.hand.map(monthOf)).size).toBe(2);
      for (const c of p.scene.hand)
        expect(floorMatches(p.scene.floor, c)).toEqual([]);
    },
  );

  it.each(CASES)(
    "%s: 모든 경우를 다시 두면 기록과 같고, 남이 어떻게 고르든 정답이 기준 넘게 낫다",
    (_n, p) => {
      const b = boundsOf(p.scene);
      expect(b).toEqual(p.bounds);
      expect(answerOf(b)).toBe(putOf(p));
      const put = putOf(p);
      expect(b.lo[put] - (b.hi[1 - put] as number)).toBeGreaterThan(MIN_GAP);
      expect(b.worlds).toBe(p.scene.captured.length === 2 ? 24 : 720);
    },
  );

  it.each(CASES)(
    "%s: 따로 만든 틀로 짝이 둘일 때 앞의 것을 먹게 해도 평균은 기록의 아래 값과 위 값 사이다",
    (_n, p) => {
      const rules = {
        ...STANDARD_RULES,
        players: p.scene.captured.length as 2 | 3,
      };
      for (const i of [0, 1] as const) {
        let sum = 0;
        let n = 0;
        for (const order of permutations(unseenOf(p.scene))) {
          n++;
          const end = finished(p.scene, p.scene.hand[i] as string, order);
          sum += scoreRound(end, rules)[ME]?.total ?? Number.NaN;
        }
        expect(sum / n).toBeGreaterThanOrEqual(p.bounds.lo[i] - 1e-9);
        expect(sum / n).toBeLessThanOrEqual(p.bounds.hi[i] + 1e-9);
      }
    },
  );

  it.each(CASES)(
    "%s: 가르치는 차례와 약 점수까지 더한 긴 셈도 정답을 고른다",
    (_n, p) => {
      expect(putWith(p.scene, LAST_FULL)).toBe(putOf(p));
      expect(putByValue(p.scene)).toBe(putOf(p));
    },
  );
});

describe("가르치는 사실은 엔진에서도 그렇다", () => {
  it.each(CASES)(
    "%s: 맨 나중에 내는 사람은 끝까지 쥔 카드를 같은 달 카드와 함께 가져오고, 못 본 짝이 하나면 그 짝이, 셋이면 한 장만 올 때도 있다",
    (_n, p) => {
      for (const put of p.scene.hand) {
        const keep = p.scene.hand.find((c) => c !== put) as string;
        const mates = matesOf(p.scene, keep);
        let fewest = Number.POSITIVE_INFINITY;
        for (const order of permutations(unseenOf(p.scene))) {
          const mine = finished(p.scene, put, order)[ME] ?? [];
          expect(mine).toContain(keep);
          fewest = Math.min(
            fewest,
            mine.filter((c) => mates.includes(c)).length,
          );
        }
        // 짝이 하나면 언제나 그 짝까지 내 것이고, 셋이면 셋이 다 오지 않는 판이 있다
        expect(fewest).toBe(1);
      }
    },
  );

  it("짝을 모두 먹는다는 말은 짝이 하나일 때로만 한다", () => {
    expect(TEXT).toContain(
      "못 본 짝이 하나면 쥔 카드와 그 짝을 모두 내가 먹어요.",
    );
  });

  it("두 카드가 모두 약인 예: 내 초약과 하준만의 비약이고, 카드 점수만 더하면 반대로 고르지만 엔진 정답은 더한 값이 큰 쪽이다", () => {
    const [mine, his] = BOTH_EXAMPLE.hand as [string, string];
    const makers = (card: string) =>
      yakMakers(BOTH_EXAMPLE, card).map((m) => `${m.seat} ${m.yak}`);
    expect([makers(mine), makers(his)]).toEqual([["0 choyak"], ["2 biyak"]]);
    for (const c of BOTH_EXAMPLE.hand)
      expect(matesOf(BOTH_EXAMPLE, c)).toHaveLength(1);
    expect(pairPoints(BOTH_EXAMPLE, mine)).toBeLessThan(
      pairPoints(BOTH_EXAMPLE, his),
    );
    expect(keepWorth(BOTH_EXAMPLE, mine)).toBeGreaterThan(
      keepWorth(BOTH_EXAMPLE, his),
    );
    // 내려놓는 것은 둘째 카드(12월 띠)다
    expect(answerOf(boundsOf(BOTH_EXAMPLE))).toBe(1);
    expect(TEXT).toMatch(
      /하준의 비약을 막으면, .*그래서 \*\*5월 띠\*\*를 쥐어요/,
    );
  });

  it("약을 알아보는 예는 엔진에서도 지우만의 약이고, 문제에 나오는 약과 겹치지 않는다", () => {
    const { yak, eaten, card, mate } = YAK_EXAMPLE;
    const rules = { ...STANDARD_RULES, players: 3 as const };
    expect(yaksOf([...eaten], rules)).toEqual([]);
    expect(yaksOf([card, mate], rules)).toEqual([]);
    expect(yaksOf([...eaten, card, mate], rules).map((y) => y.id)).toEqual([
      yak,
    ]);
    for (const p of PROBLEMS.filter((x) => x.concept === "yak"))
      expect(
        yakMakers(p.scene, p.options[1].card).map((m) => m.yak),
      ).not.toContain(yak);
    expect(TEXT).toMatch(/지우가 [^.]* 먹었고, [^.]*라면 지우의 풍약이 돼요/);
  });

  it("지금 놓은 카드를 내가 도로 먹을 확률: 인원과 못 본 짝 수마다 모든 경우를 둬 센 비율과 같다", () => {
    const checked = new Set<string>();
    for (const p of PROBLEMS)
      for (const put of p.scene.hand) {
        const players = p.scene.captured.length as 2 | 3;
        const mates = matesOf(p.scene, put).length;
        checked.add(`${players}/${mates}`);
        let back = 0;
        let n = 0;
        for (const order of permutations(unseenOf(p.scene))) {
          n++;
          if (finished(p.scene, put, order)[ME]?.includes(put)) back++;
        }
        expect(back / n).toBeCloseTo(returnChance(players, mates), 12);
      }
    expect([...checked].sort()).toEqual(["2/1", "2/3", "3/1", "3/3"]);
  });

  it("못 본 짝 수가 다른 자리는 표에서 모두 짝이 적은 카드를 남기는 것이 정답이었다", () => {
    for (const t of LAST_RECORD.tables) {
      expect(t.mates.all).toBeGreaterThan(0);
      expect(t.mates.fewer).toBe(t.mates.all);
    }
  });

  it("셋이 칠 때 맞히지 못한 자리의 절반 넘게는 한 카드만 남의 약이 되는 자리였고, 둘이 칠 때는 그렇지 않아 셋이 칠 때만 말한다", () => {
    const share = (players: number) => {
      const t = tableOf(players);
      return (t.theirsOnly.all - t.theirsOnly.easy) / (t.clear - t.right.easy);
    };
    expect(share(3)).toBeGreaterThan(0.5);
    expect(share(2)).toBeLessThan(0.5);
    expect(TEXT).toMatch(
      /셋이 칠 때 맞히지 못한 자리의 절반 넘게는, 한 카드만/,
    );
    // 「그런 자리 열에 아홉은 이 차례가 맞으니」
    const { all, easy } = tableOf(3).theirsOnly;
    expect(Math.round((easy / all) * 10)).toBe(9);
    expect(TEXT).toContain("그래도 그런 자리 열에 아홉은 이 차례가 맞으니");
    // 「그 사람에게 갈 확률은 셋에 하나」: 셋이 칠 때 짝이 하나면 도로 먹을 확률을 뺀 나머지를 두 사람이 똑같이 나눈다
    expect((1 - returnChance(3, 1)) / 2).toBeCloseTo(1 / 3, 12);
  });

  it("두 카드가 모두 약인 자리에서는 약 점수까지 더한 셈이 카드 점수만 더한 셈보다 뚜렷이 많이 맞는다", () => {
    for (const { bothYak: t } of LAST_RECORD.tables) {
      expect(t.worth / t.all).toBeGreaterThan(0.9);
      expect(t.sum / t.all).toBeLessThan(0.75);
      expect(t.easy).toBeGreaterThanOrEqual(t.worth);
    }
    expect(TEXT).toContain("약으로 받을 점수나 내지 않을 점수까지 더해");
  });

  it("셋이 칠 때 내 약과 남의 약이 갈린 자리는 모두 내 약 쪽이 정답이었고, 둘이 칠 때는 그렇지 않아 셋이 칠 때만 말한다", () => {
    const [two, three] = LAST_RECORD.tables;
    expect(three?.mineOrTheirs.mine).toBe(three?.mineOrTheirs.all);
    expect(two?.mineOrTheirs.mine).toBeLessThan(two?.mineOrTheirs.all ?? 0);
    expect(TEXT).toContain(
      "셋이 칠 때 한쪽만 내 약이면, 점수를 더해 볼 것 없이 내 약 쪽을 쥐어요. 내 약은 두 사람에게서",
    );
  });

  // 두 카드가 모두 약인 자리는 문제로 내지 않으니, 모은 판에서 셋을 옮겨 적어 규칙이 엔진 정답과 같은지 본다
  it.each([
    {
      name: "셋이 칠 때 한쪽만 내 약이면 더한 값이 같아도 내 약(풍약) 쪽을 쥔다",
      hand: ["10p", "12g"],
      floor: "11q 08p",
      captured: [
        "09a 09p 07r 07p 05r 05q 03q 03p 04a 04p 01q 01r 02p 02q 11p 11g 10r 10a 01g 01p",
        "06r 06a 02r 02a 04r 04q 06p 06q 03g 03r",
        "12r 12a 05a 05p 08a 08q 07a 07q",
      ],
      sums: [0, 20],
      worths: [40, 40],
      put: 1,
    },
    {
      name: "둘이 칠 때 카드 점수가 작아도 약 점수까지 더해 큰 쪽(청단·풍약)을 쥔다",
      hand: ["10p", "12a"],
      floor: "11d 09p",
      captured: [
        "03g 03r 07r 07a 02a 02p 08q 08g 11q 11g 06q 06p 06a 06r 04a 04r 09r 09q 07q 07p 03q 03p 05p 05r",
        "12r 12g 01g 01q 05a 05q 08p 08a 10a 10q 02r 02q 01r 01p 04p 04q",
      ],
      sums: [5, 10],
      worths: [55, 30],
      put: 1,
    },
    {
      name: "둘이 칠 때는 한쪽만 내 약이어도 더한 값이 큰 남의 약(비약) 쪽을 쥔다",
      hand: ["10a", "12a"],
      floor: "05p 02r",
      captured: [
        "01r 01g 08q 08g 09a 09r 10r 10p 02q 02p 04a 04r 09p 09q 04q 04p 06p 06a",
        "03g 03q 05r 05a 07q 07p 11p 11g 06r 06q 03r 03p 08p 08a 01p 01q 07r 07a 11q 11d 12d 12r",
      ],
      sums: [10, 30],
      worths: [30, 50],
      put: 0,
    },
  ])("$name", ({ hand, floor, captured, sums, worths, put }) => {
    const scene: YakScene = {
      hand,
      floor: floor.split(" "),
      captured: captured.map((c) => c.split(" ")),
    };
    expect(hand.map((c) => pairPoints(scene, c))).toEqual(sums);
    expect(hand.map((c) => keepWorth(scene, c))).toEqual(worths);
    expect(putWith(scene, LAST_FULL)).toBe(put);
    expect(answerOf(boundsOf(scene))).toBe(put);
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(CASES)(
    "%s: 그 개념만 모르면 다른 카드를 놓고, 다른 개념만 모르면 정답을 놓는다",
    (_n, p) => {
      const put = putOf(p);
      expect(putWith(p.scene, lastWithout(p.concept), p.half)).toBe(1 - put);
      if (p.concept === "mates")
        expect(matesOf(p.scene, p.options[1].card).length).toBeLessThan(
          matesOf(p.scene, p.options[0].card).length,
        );
      // 짝 수가 갈리면 그것만으로, 약이 갈리면 짝 수(같음)와 약만으로 정해진다
      const others = {
        mates: ["yak", "both"],
        yak: ["mates", "both"],
        both: ["mates", "yak"],
      } as const;
      for (const c of others[p.concept])
        expect(putWith(p.scene, lastWithout(c), p.half), c).toBe(put);
    },
  );

  it("점수 합 문제는 어느 쪽도 약이 되지 않는 자리에서만 낸다", () => {
    for (const p of PROBLEMS.filter((x) => x.concept === "both"))
      for (const c of p.scene.hand) expect(yakMakers(p.scene, c)).toEqual([]);
  });

  it("약 문제에는 내 약을 이루는 것과 남의 약만 막는 것이 모두 있고, 「바닥에 둘 때」와 반대로 내려놓는 문제도 있다", () => {
    const yaks = PROBLEMS.filter((p) => p.concept === "yak");
    const blocks = yaks.filter(blocksOnly).length;
    expect(blocks).toBeGreaterThan(0);
    expect(blocks).toBeLessThan(yaks.length);
    const against = PROBLEMS.filter((p) =>
      againstFloorLesson(p.scene, putOf(p)),
    );
    expect(against.length).toBeGreaterThan(0);
    for (const p of against) {
      // 앞 단원의 말 그대로 다시 센다: 남 한 사람만 그 약 카드를 먹었고, 쥘 카드는 누가 혼자 모으는 약에도 들지 않는다
      const loners = (card: string) =>
        yakList(rulesFor(p)).flatMap(({ id }) => {
          if (!YAK_CARDS[id].includes(card)) return [];
          const have = p.scene.captured.flatMap((pile, seat) =>
            pile.some((c) => YAK_CARDS[id].includes(c)) ? [seat] : [],
          );
          return have.length === 1 ? [{ seat: have[0], yak: id }] : [];
        });
      const [put, keep] = p.options.map((o) => o.card) as [string, string];
      const fed = loners(put).filter((l) => l.seat !== ME);
      expect(fed).toHaveLength(1);
      expect(loners(keep)).toEqual([]);
      const told =
        /[가나] 카드는 (\S+)[이가] 모으는 (\S+) 카드지만, 짝까지 더해도 약이 다 모이지 않으니/.exec(
          stepOf(p).step.explain,
        );
      const names =
        p.scene.captured.length === 2 ? ["나", "상대"] : ["나", "지우", "하준"];
      expect([told?.[1], told?.[2]]).toEqual([
        names[fed[0]?.seat ?? 0],
        YAK_NAMES[fed[0]?.yak ?? "biyak"],
      ]);
    }
  });

  it.each(CASES.filter(([, p]) => p.concept === "yak"))(
    "%s: 점수 차이가 약 점수보다 작은 까닭을 말하고, 정말 그보다 작다",
    (_n, p) => {
      const put = putOf(p);
      const yak = yakMakers(p.scene, p.options[1].card)[0];
      const value = yakList(rulesFor(p)).find((y) => y.id === yak?.yak)?.value;
      const gap = p.bounds.hi[put] - (p.bounds.lo[1 - put] as number);
      expect(gap).toBeLessThan(value ?? 0);
      expect(stepOf(p).step.explain).toMatch(
        /점수 차이는 약 점수 \*\*\d+점\*\*보다 작아요\.$/,
      );
    },
  );

  const problems = PROBLEM_STEPS.map((q) => ({
    options: q.data.problem.options,
    at: q.step.answer,
    scene: q.data.problem.scene,
    concept: q.data.problem.concept,
  }));
  it("묶음 검사(화투 공용 groupFaults)에서 걸리는 지름길이 단원과 개념 묶음 어디에도 없고, 정답 자리는 공용 셈 그대로다", () => {
    expect(groupFaults(problems, lastSelector)).toEqual([]);
    expect(lessonSlots(LAST_LESSON_ID, PROBLEMS, lastSelector)).toEqual(
      PROBLEMS.map((p) => p.at),
    );
  });

  it("점수를 보는 요령을 뒤집은 「짝 점수가 큰 쪽」·「합이 큰 쪽을 놓는다」도 단원 문제의 3분의 2보다 적게 맞힌다", () => {
    const hits = lastShortcutHits(problems);
    // 따로 센다: 그 점수가 큰 쪽이 정답이면 1, 같으면 반
    const count = (points: (p: LastProblem, card: string) => number) =>
      PROBLEMS.reduce((n, p) => {
        const [put, keep] = p.options.map((o) => points(p, o.card)) as [
          number,
          number,
        ];
        return n + (put > keep ? 1 : put === keep ? 0.5 : 0);
      }, 0);
    const sum = (p: LastProblem, card: string) => pairPoints(p.scene, card);
    const mate = (p: LastProblem, card: string) =>
      sum(p, card) - cardPoints(card);
    expect(hits.get("짝 점수가 큰 쪽을 놓는다")).toBe(count(mate));
    expect(hits.get("카드와 짝의 점수 합이 큰 쪽을 놓는다")).toBe(count(sum));
    for (const n of [count(mate), count(sum)])
      expect(n / PROBLEMS.length).toBeLessThan(2 / 3);
  });

  it("한쪽 점수만 보는 두 풀이는 단원 문제의 3분의 2보다 적게 맞힌다", () => {
    for (const half of ["own", "mate"] as const) {
      const hits = PROBLEMS.map((p) => {
        const put = putWith(p.scene, new Set(), half);
        return put === null ? 0.5 : put === putOf(p) ? 1 : 0;
      }).reduce<number>((a, b) => a + b, 0);
      expect(hits / PROBLEMS.length, half).toBeLessThan(2 / 3);
    }
  });
});

/** 근거 항목의 값을 엔진·카드 자료·장면·기록으로 따로 센다 */
const KIND_LABEL = { gwang: "광", animal: "열끗", ribbon: "띠", pi: "피" };
const tableOf = (players: number) => {
  const t = RECORD.tables.find((x) => x.players === players);
  if (!t) throw new Error("표가 없다");
  return t;
};
function computed(fact: LastFact): string {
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
    case "points":
      return `${fact.cards.reduce((n, id) => n + cardPoints(id), 0)}점`;
    case "minGap":
      return `${MIN_GAP}점`;
    case "card":
      return `${monthOf(fact.id)}월 ${KIND_LABEL[cardOf(fact.id).kind]}`;
    case "perMonth":
      return `${HWATU_DECK.filter((c) => c.month === 1).length}장`;
    case "mates": {
      const seen = [
        ...fact.scene.hand,
        ...fact.scene.floor,
        ...fact.scene.captured.flat(),
      ].filter((id) => monthOf(id) === monthOf(fact.card));
      return `${4 - seen.length}장`;
    }
    case "worth": {
      // 정한 카드를 쥐고 짝까지 먹었을 때: 카드 점수 + 내 약은 사람마다 받을 점수, 남의 약은 내가 한 번 낼 점수
      const { scene, card: held } = fact;
      const got = [held, ...matesOf(scene, held)];
      const rules = {
        ...STANDARD_RULES,
        players: scene.captured.length as 2 | 3,
      };
      const yakSum = (seat: number) =>
        yaksOf([...(scene.captured[seat] ?? []), ...got], rules).reduce(
          (n, y) => n + y.value,
          0,
        );
      const others = scene.captured.slice(1).map((_, i) => yakSum(i + 1));
      const pts = got.reduce((n, id) => n + cardPoints(id), 0);
      return `${pts + yakSum(ME) * others.length + Math.max(...others)}점`;
    }
    case "back": {
      // 둘이서 4자리·셋이서 6자리에 짝을 고르게 놓고, 첫 짝이 맨 앞이나 맨 끝인 경우를 센다
      const spots = Array.from({ length: fact.players * 2 }, (_, i) => `${i}`);
      let mine = 0;
      let all = 0;
      for (const order of permutations(spots)) {
        const first = Math.min(...order.slice(0, fact.mates).map(Number));
        all++;
        if (first === 0 || first === spots.length - 1) mine++;
      }
      return `${Math.round((mine / all) * 100)}%`;
    }
    case "missRate": {
      const t = tableOf(fact.players);
      return `${Math.round((1 - t.right.easy / t.clear) * 100)}%`;
    }
    case "cases":
      return `${[...permutations(unseenOf(PROBLEMS[fact.problem]?.scene as YakScene))].length}가지`;
    case "sureGap": {
      const p = PROBLEMS[fact.problem] as LastProblem;
      const put = putOf(p);
      const gap = p.bounds.lo[put] - (p.bounds.hi[1 - put] as number);
      const shown = Number(fact.shown.replace("점", ""));
      // 소수 첫째 자리 아래는 버린다: 적은 값은 실제보다 크지 않고, 0.1점 넘게 작지 않다
      expect(shown).toBeLessThanOrEqual(gap + 1e-6);
      expect(gap - shown).toBeLessThan(0.1);
      return `${shown.toFixed(1)}점`;
    }
    default:
      throw new Error(`이 단원에 없을 근거 항목: ${fact.kind}`);
  }
}

describe("글과 그림", () => {
  const facts = STEPS.flatMap((s) => LAST_STEP_FACTS.get(s) ?? []);

  it("글 속 숫자는 모두 다시 센 값과 같다", () => {
    expect(facts.length).toBeGreaterThan(0);
    for (const f of facts) expect(f.shown, JSON.stringify(f)).toBe(computed(f));
  });

  it("근거 항목이 채운 자리를 지우면 숫자가 남지 않는다", () => {
    for (const st of STEPS) {
      let rest =
        st.kind === "explain"
          ? [st.title, ...st.body].join("\n")
          : [st.question, ...st.options, st.explain].join("\n");
      for (const f of LAST_STEP_FACTS.get(st) ?? [])
        rest = rest.replace(toldLast(f), "");
      expect(rest).not.toMatch(/\d/);
    }
  });

  it.each(CASES)(
    "%s: 물음은 인원과 조건을 밝히고, 그림은 장면과 같으며, 손패는 가·나 차례로 놓인다",
    (_n, p) => {
      const { step: s, data } = stepOf(p);
      const two = p.scene.captured.length === 2;
      expect(s.question).toContain(two ? "둘이서 기본" : "셋이서 기본");
      expect(s.question).toContain("내가 맨 나중에 내는 사람이고");
      const rows = s.scene?.rows ?? [];
      expect(rows.map((r) => r.cards.map((c) => c.id))).toEqual([
        data.order.map((i) => p.options[i]?.card),
        p.scene.floor,
        ...p.scene.captured,
      ]);
      expect(rows[0]?.cards.map((c) => ("tag" in c ? c.tag : ""))).toEqual(
        TAGS.slice(0, 2),
      );
      expect(data.order[s.answer]).toBe(0);
      expect(rows.slice(2).map((r) => r.label?.split(" ")[0])).toEqual(
        two ? ["내", "상대"] : ["내", "지우", "하준"],
      );
    },
  );

  it.each(CASES)(
    "%s: 풀이는 두 카드의 못 본 짝과, 그 개념의 까닭을 말한다",
    (_n, p) => {
      const { step: s, data } = stepOf(p);
      const name = (i: number) => `${TAGS[data.order.indexOf(i)]} 카드`;
      const [put, keep] = p.options.map((o) => o.card) as [string, string];
      for (const [i, c] of [put, keep].entries())
        expect(s.explain).toMatch(
          new RegExp(
            `${name(i)}\\([^)]*\\)의 못 본 짝은 [^.]*, \\*\\*${matesOf(p.scene, c).length}장\\*\\*이에요`,
          ),
        );
      if (p.concept === "mates") {
        expect(s.explain).toContain(`짝이 적은 ${name(1)}를 쥐면`);
        // 짝 수를 세지 않은 사람이 내려놓을 카드 쪽에 끌리는 까닭이 맞는 말이다
        const yak = (c: string) => yakMakers(p.scene, c).length > 0;
        const told = /못 본 짝까지 모두 먹으면 (\S+)이지만/.exec(s.explain);
        if (told) {
          expect([yak(put), yak(keep)]).toEqual([true, false]);
          expect(
            yakMakers(p.scene, put).map((m) => YAK_NAMES[m.yak]),
          ).toContain(told[1]);
        } else
          expect(pairPoints(p.scene, put)).toBeGreaterThan(
            pairPoints(p.scene, keep),
          );
      }
      if (p.concept === "yak") {
        const m = yakMakers(p.scene, keep)[0];
        expect(yakMakers(p.scene, put)).toEqual([]);
        const who = ["내가", "지우가", "하준이"];
        const maker =
          m?.seat && p.scene.captured.length === 2
            ? "상대가"
            : who[m?.seat ?? -1];
        expect(s.explain).toContain(
          `그 짝을 ${maker} 먹으면 ${YAK_NAMES[m?.yak ?? "biyak"]}`,
        );
        expect(pairPoints(p.scene, put)).toBeGreaterThan(
          pairPoints(p.scene, keep),
        );
      }
      if (p.concept === "both")
        expect(s.explain).toContain(
          p.half === "own" ? "내 카드만 보면" : "못 본 짝만 보면",
        );
    },
  );

  it.each(CASES.filter(([, p]) => p.concept !== "yak"))(
    "%s: 정답대로 놓으면 내가 더 자주 이루거나 남이 덜 이루는 약을 풀이가 빠짐없이 말하고, 없으면 말하지 않는다",
    (_n, p) => {
      const { step: s } = stepOf(p);
      const rules = {
        ...STANDARD_RULES,
        players: p.scene.captured.length as 2 | 3,
      };
      const names =
        p.scene.captured.length === 2 ? ["내", "상대"] : ["내", "지우", "하준"];
      /** 「사람 약」마다 그 약을 이룬 판 수 */
      const yaksAfter = (put: string) => {
        const seen = new Map<string, number>();
        for (const order of permutations(unseenOf(p.scene)))
          for (const [seat, pile] of finished(p.scene, put, order).entries())
            for (const y of yaksOf(pile, rules)) {
              const key = `${names[seat]} ${YAK_NAMES[y.id]}`;
              seen.set(key, (seen.get(key) ?? 0) + 1);
            }
        return seen;
      };
      const [put, keep] = p.options.map((o) => o.card) as [string, string];
      const right = yaksAfter(put);
      const wrong = yaksAfter(keep);
      const better = [...new Set([...right.keys(), ...wrong.keys()])].filter(
        (key) => {
          const more = (right.get(key) ?? 0) - (wrong.get(key) ?? 0);
          return key.startsWith("내 ") ? more > 0 : more < 0;
        },
      );
      const told = [
        ...s.explain.matchAll(
          /(내|상대|지우|하준)[이가] (?:그 짝과 함께 먹어 |남은 [^.]*?까지 먹어 |네 장을 모두 먹어 )?(\S+)[을를] (?:이루는 것도 막아서|이룰 수도 있어서|이룰 때도 있|이루는 일도 줄어서)/g,
        ),
      ].map((m) => `${m[1]} ${m[2]}`);
      expect(told.sort()).toEqual(better.sort());
      // 「남은 7월 띠까지 먹어」의 카드는 그 약에 모자란 카드 그대로다
      const rest = /내가 남은 ([^.]*?)까지 먹어 (\S+)[을를]/.exec(s.explain);
      if (rest) {
        const [, cards] =
          Object.entries(YAK_CARDS).find(
            ([id]) => YAK_NAMES[id as keyof typeof YAK_NAMES] === rest[2],
          ) ?? [];
        const have = [...(p.scene.captured[ME] ?? []), keep];
        const mates = matesOf(p.scene, keep);
        expect(rest[1]?.replaceAll("**", "")).toBe(
          (cards ?? [])
            .filter((c) => !have.includes(c) && !mates.includes(c))
            .map((c) => `${monthOf(c)}월 ${KIND_LABEL[cardOf(c).kind]}`)
            .join("·"),
        );
      }
    },
  );

  it("설명의 도로 먹을 확률은 짝이 하나일 때와 셋일 때, 둘이 칠 때와 셋이 칠 때를 바꿔 말하지 않는다", () => {
    const shown = (players: 2 | 3, mates: number) =>
      `\\*\\*${Math.round(returnChance(players, mates) * 100)}%\\*\\*`;
    expect(TEXT).toMatch(
      new RegExp(
        `같은 달 카드가 하나만 남았다면, .*둘이 칠 때 ${shown(2, 1)}, 셋이 칠 때 약 ${shown(3, 1)}`,
      ),
    );
    expect(TEXT).toMatch(
      new RegExp(
        `짝이 셋인 카드는 .*둘이 칠 때 ${shown(2, 3)}, 셋이 칠 때 ${shown(3, 3)}`,
      ),
    );
  });

  it("다루는 자리(둘이나 셋, 맨 나중, 두 장)는 첫 쪽과 마지막 쪽에 모두 있고, 틀릴 수 있다는 것을 숨기지 않으며, 문제 앞에서 무엇을 누를지 말한다", () => {
    const first = PAGES[0]?.body.join("\n") ?? "";
    const last = PAGES.at(-1)?.body.join("\n") ?? "";
    expect(first).toContain("두 장의 달이 다르고");
    expect(last).toMatch(
      /문제에서는 지금 내려놓을 카드를 골라요\. 쥘 카드를 정했으면 남은 카드를 누르세요\.$/,
    );
    for (const t of [first, last]) {
      expect(t).toMatch(/둘이나 셋이 칠 때/);
      expect(t).toMatch(/내가 맨 나중에 내/);
      expect(t).toMatch(/두 장/);
    }
    expect(first).toMatch(/^판에서 맨 나중에 내는 사람은 끝까지 쥔 카드를/);
    expect(TEXT).toContain("틀릴 때도 있어요");
  });

  it("풀이에서 보기 이름(「가 카드」·「나 카드」)은 앞말과 띄어 쓴다", () => {
    for (const p of PROBLEMS)
      expect(stepOf(p).step.explain).not.toMatch(/[^\s(][가나] 카드/);
  });

  it("설명·물음·풀이 글은 해요체 마침표·물음표 문장이다", () => {
    expect(
      toneProblems(
        STEPS.flatMap((s) =>
          s.kind === "explain" ? s.body : [s.question, s.explain],
        ),
      ),
    ).toEqual([]);
  });
});
