import { describe, expect, it } from "vitest";

import {
  answerSlots,
  answerSlotsBest,
  answerSlotsWhere,
  groupSlots,
  lessonQuizOrders,
  lessonSlotGroups,
  looksOrdered,
  numberLike,
  orderFlagFaults,
  placeAnswer,
  rankFaults,
  type SlotTally,
  screenFaults,
  screenOrderOf,
  screenShortcutHits,
  sequenceHits,
  shuffledOrder,
  slotChoices,
  slotFaults,
  slotsEven,
  slotsFeasible,
} from "./answer-slots";
import {
  chainMiddle,
  rankShortcutHits,
  SEQUENCE_SHORTCUTS,
  tightCluster,
} from "./option-shortcuts";

const threes = (n: number) => Array.from({ length: n }, () => 3);

describe("정답 화면 자리(answerSlots)", () => {
  it("같은 씨앗·같은 보기 수면 언제 돌려도 같은 자리가 나온다", () => {
    const counts = [3, 3, 2, 3, 4, 3, 2, 3, 3, 3];
    expect(answerSlots("gostop/eat", counts)).toEqual(
      answerSlots("gostop/eat", counts),
    );
    expect(answerSlots("gostop/eat", counts)).not.toEqual(
      answerSlots("gostop/floor", counts),
    );
  });

  it.each([1, 2, 4, 5, 7, 10, 15, 20, 31])(
    "보기 셋인 문제 %i개: 자리마다 정답 수 차이가 1 이하이고 차례 지름길 기준을 넘는다",
    (n) => {
      for (const seed of ["a", "b", "minhwatu/block", "baseball/split"]) {
        const slots = answerSlots(seed, threes(n));
        expect(slotFaults(seed, slots, threes(n))).toEqual([]);
      }
    },
  );

  it("보기 수가 섞인 묶음은 보기 수가 같은 문제끼리 고르게 나눈다", () => {
    const counts = [2, 3, 3, 2, 3, 3, 3, 2, 3, 3, 4, 4, 4, 4, 2];
    const slots = answerSlots("mixed", counts);
    expect(slotFaults("mixed", slots, counts)).toEqual([]);
    slots.forEach((s, i) => {
      expect(s).toBeLessThan(counts[i] as number);
    });
  });

  it("가·나·다를 차례로 돌린 옛 자리는 「앞 문제 정답 자리 다음」이 둘째 문제부터 다 맞힌다", () => {
    const old = threes(9).map((c, k) => k % c);
    expect(sequenceHits(old, threes(9))[0]).toEqual({
      name: "앞 문제 정답 자리 다음",
      hits: 8,
      total: 8,
    });
    expect(slotFaults("옛", old, threes(9))).toEqual([
      "옛: 앞 문제 정답 자리 다음 8/8",
    ]);
  });

  it("한쪽으로 쏠린 자리(가운데 없음)는 고르지 않다고 잡는다", () => {
    const skewed = [0, 2, 0, 2, 0, 2, 0, 2, 0, 2];
    expect(slotFaults("쏠림", skewed, threes(10))).toContain(
      "쏠림: 보기 3개 문제의 자리별 정답 5/0/5",
    );
  });

  it("「앞 문제 정답 자리와 같음」이 많이 맞히는 자리도 잡는다", () => {
    const same = [0, 0, 0, 1, 1, 1, 2, 2, 2];
    expect(slotFaults("같음", same, threes(9))).toEqual([
      "같음: 앞 문제 정답 자리와 같음 6/8",
    ]);
  });

  it("묶음을 넘겨 가며 남는 몫을 덜 쓴 자리에 둬, 퀴즈 하나짜리 단원이 많아도 목록 전체가 고르다", () => {
    const tally: SlotTally = new Map();
    const all: number[] = [];
    for (let i = 0; i < 11; i++)
      all.push(...answerSlots(`one-${i}`, [3], { tally }));
    const per = [0, 1, 2].map((s) => all.filter((x) => x === s).length);
    expect(Math.max(...per) - Math.min(...per)).toBeLessThanOrEqual(1);
    expect(tally.get(3)).toEqual(per);
  });

  it("allowed를 넘기면 문제마다 둘 수 있는 자리 안에서 고르게 채운다(글 보기 정답은 맨 뒤, 글자 정답은 글자 수 안)", () => {
    // 보기 넷: 0~3번 문제는 글자 셋 + 「판에서 나요」가 정답(3번 자리만), 나머지는 글자 넷 가운데 아무 자리
    const counts = Array.from({ length: 12 }, () => 4);
    const fixed = (i: number) => i < 3;
    const slots = answerSlotsWhere(
      "yut/home",
      counts,
      () => true,
      undefined,
      (i, s) => (fixed(i) ? s === 3 : true),
    );
    expect(slots?.slice(0, 3)).toEqual([3, 3, 3]);
    expect(slotFaults("조건", slots ?? [], counts)).toEqual([]);
    expect(
      answerSlotsWhere(
        "yut/home",
        [2, 2],
        () => true,
        undefined,
        () => false,
      ),
    ).toBeNull();
  });

  it("answerSlotsWhere는 같은 섞기 가운데 조건을 넘는 첫 것을 낸다(없으면 null)", () => {
    const counts = threes(6);
    const first = answerSlotsWhere("w", counts, () => true);
    expect(first).toEqual(answerSlots("w", counts));
    const startsAtTwo = answerSlotsWhere("w", counts, (s) => s[0] === 2);
    expect(startsAtTwo?.[0]).toBe(2);
    expect(answerSlotsWhere("w", counts, () => false)).toBeNull();
  });

  it("answerSlotsBest는 조건을 넘는 섞기 가운데 점수가 가장 작은 것을 낸다", () => {
    const counts = threes(9);
    const score = (s: readonly number[]) => s[0] ?? 0;
    const best = answerSlotsBest("w", counts, score, 50);
    expect(best?.[0]).toBe(0);
    expect(answerSlotsBest("w", counts, () => null, 50)).toBeNull();
  });

  it("다섯보다 적은 묶음은 차례 지름길을 가장 덜 맞히는 섞기를 고른다(보기 셋 넷이면 고르게 나눈 모든 자리 가운데 가장 작은 값)", () => {
    const counts = threes(4);
    const worst = (slots: readonly number[]) =>
      Math.max(...sequenceHits(slots, counts).map((h) => h.hits));
    // 고르게 나눈(자리마다 차이 1 이하) 모든 자리: 3^4 = 81가지 가운데
    let fewest = Number.POSITIVE_INFINITY;
    for (let code = 0; code < 81; code++) {
      const slots = [0, 1, 2, 3].map((i) => Math.floor(code / 3 ** i) % 3);
      if (!slotsEven(slots, counts)) continue;
      fewest = Math.min(fewest, worst(slots));
    }
    // 자리 이동(같음·다음·바로 앞)이 셋 모두 다르면 처음 자리로 돌아와 한 자리가 비니, 어느 지름길이든 두 번은 맞힌다
    expect(fewest).toBe(2);
    for (const seed of ["s1", "s2", "s3", "s4", "s5"])
      expect(worst(answerSlots(seed, counts))).toBe(fewest);
  });

  it("보기가 셋이면 「앞 문제 정답 자리 바로 앞」을 되풀이한 자리도 잡는다", () => {
    const back = [2, 1, 0, 2, 1, 0, 2, 1, 0];
    expect(slotFaults("앞", back, threes(9))).toEqual([
      "앞: 앞 문제 정답 자리 바로 앞 8/8",
    ]);
  });

  it("보기가 다섯이면 2칸 뒤 이동(나머지로 돌아 세기)을 되풀이한 자리를 잡는다", () => {
    const counts = [5, 5, 5, 5, 5, 5];
    const two = [0, 2, 4, 1, 3, 0];
    expect(slotFaults("둘", two, counts)).toContain(
      "둘: 앞 문제 정답 자리에서 2칸 뒤 5/5",
    );
  });

  it("보기 수 이상 옮기는 이동은 그 문제에서 찍지 않는다(보기 둘에서 「2칸 뒤」, 보기 셋에서 「3칸 앞」)", () => {
    const pick = (name: string, prev: number, count: number) =>
      SEQUENCE_SHORTCUTS.find((s) => s.name === name)?.pick(prev, count);
    expect(pick("앞 문제 정답 자리에서 2칸 뒤", 0, 2)).toBe(-1);
    expect(pick("앞 문제 정답 자리에서 2칸 뒤", 0, 3)).toBe(2);
    expect(pick("앞 문제 정답 자리에서 3칸 앞", 1, 3)).toBe(-1);
    expect(pick("앞 문제 정답 자리에서 3칸 앞", 1, 4)).toBe(2);
    expect(pick("앞 문제 정답 자리 바로 앞", 0, 2)).toBe(1);
  });

  it("보기 둘·셋이 섞인 묶음에서 「2칸 뒤」는 보기 셋 문제만 맞힌다", () => {
    // 보기 셋 문제는 2칸 뒤로 옮기고, 보기 둘 문제는 같은 자리에 둔다(나머지로 돌려 세면 2칸 뒤가 같은 자리라 모두 맞힌다)
    const counts = [3, 3, 2, 2, 3, 3];
    const slots = [0, 2, 0, 0, 2, 1];
    const two = sequenceHits(slots, counts).find(
      (h) => h.name === "앞 문제 정답 자리에서 2칸 뒤",
    );
    expect(two).toEqual({
      name: "앞 문제 정답 자리에서 2칸 뒤",
      hits: 3,
      total: 5,
    });
  });

  it("둘 수 있는 자리로 고르게 못 나누면 조용히 다른 자리로 돌아가지 않고 오류를 낸다", () => {
    expect(() => answerSlots("x", [2, 2], { allowed: () => false })).toThrow();
  });
});

describe("둘 수 있는 자리로 고르게 나눌 수 있나(slotsFeasible)", () => {
  const middle = (_: number, s: number) => s === 1 || s === 2;

  it("보기 넷 문제 셋이 모두 가운데 둘에만 갈 수 있으면 서로 다른 세 자리를 못 채운다", () => {
    expect(slotsFeasible([4, 4, 4], middle)).toBe(false);
    expect(slotsFeasible([4, 4], middle)).toBe(true);
  });

  it("넷이면 자리마다 하나씩이라 가운데만 갈 수 있는 문제 둘에 아무 데나 갈 수 있는 문제 둘이 있어야 한다", () => {
    const freeTail = (i: number, s: number) => i >= 2 || s === 1 || s === 2;
    const freeOne = (i: number, s: number) => i >= 3 || s === 1 || s === 2;
    expect(slotsFeasible([4, 4, 4, 4], freeTail)).toBe(true);
    expect(slotsFeasible([4, 4, 4, 4], freeOne)).toBe(false);
  });

  it("보기 수가 다른 문제는 따로 센다", () => {
    expect(
      slotsFeasible([4, 3, 4], (i, s) => i === 1 || s === 1 || s === 2),
    ).toBe(true);
  });
});

describe("여러 묶음을 함께(groupSlots)", () => {
  /** 묶음 넷, 묶음마다 보기 넷 문제 하나: 묶음 안은 늘 고르니 목록 전체를 맞추는지 본다 */
  const singles = ["a", "b", "c", "d"].map((seed) => ({
    seed,
    counts: [4],
  }));

  it("묶음마다 문제가 하나뿐이어도 목록 전체에서 자리마다 하나씩 나눈다", () => {
    const slots = groupSlots(singles).flat();
    expect([...slots].sort()).toEqual([0, 1, 2, 3]);
  });

  it("언제 돌려도 같은 자리가 나온다", () => {
    expect(groupSlots(singles)).toEqual(groupSlots(singles));
  });

  it("끝 자리에만 갈 수 있는 묶음이 있으면 다른 묶음이 가운데를 맡는다", () => {
    const ends = (_: number, s: number) => s === 0 || s === 3;
    const slots = groupSlots([
      { seed: "e1", counts: [4], allowed: ends },
      { seed: "e2", counts: [4], allowed: ends },
      { seed: "f1", counts: [4] },
      { seed: "f2", counts: [4] },
    ]);
    expect(slots.slice(0, 2).flat().sort()).toEqual([0, 3]);
    expect(slots.slice(2).flat().sort()).toEqual([1, 2]);
  });

  it("둘 수 있는 자리로 고르게 못 나누는 묶음은 오류를 낸다", () => {
    expect(() =>
      groupSlots([{ seed: "x", counts: [2, 2], allowed: () => false }]),
    ).toThrow("x:");
  });
});

describe("차례 있는 보기", () => {
  it("수만 든 보기는 수를 뺀 글이 모두 같을 때만 수 보기다", () => {
    expect(numberLike(["2점", "15점", "3점"])).toEqual([2, 15, 3]);
    expect(numberLike(["✦1,200", "✦130"])).toEqual([1200, 130]);
    expect(numberLike(["♣8", "♠5"])).toBeNull();
    expect(numberLike(["1·2", "3"])).toBeNull();
    expect(numberLike(["늘어나요", "줄어요"])).toBeNull();
  });

  it("작은 수부터나 큰 수부터인 수 보기는 차례 있는 보기로 본다", () => {
    expect(looksOrdered(["2", "4", "6", "8"])).toBe(true);
    expect(looksOrdered(["8점", "4점", "2점"])).toBe(true);
    expect(looksOrdered(["2점", "8점", "4점"])).toBe(false);
  });

  it("ordered를 적지 않은 차례 있는 수 보기는 시험이 막는다(false로 적으면 지나간다)", () => {
    const q = { options: ["2", "4", "6", "8"], answer: 2 };
    expect(orderFlagFaults("마이티", [q])).toEqual([
      '마이티: 차례 있는 수 보기에 ordered가 없다 ["2","4","6","8"]',
    ]);
    expect(orderFlagFaults("마이티", [{ ...q, ordered: true }])).toEqual([]);
    expect(orderFlagFaults("장기", [{ ...q, ordered: false }])).toEqual([]);
  });

  it("차례 있는 보기는 원래 차례나 거꾸로만 보이고, 정답 자리 후보는 순위와 거꾸로 순위 둘이다", () => {
    const q = { options: ["2", "4", "6", "8"], answer: 2, ordered: true };
    expect(slotChoices(q)).toEqual([2, 1]);
    expect(screenOrderOf(q, 2, "k")).toEqual([0, 1, 2, 3]);
    expect(screenOrderOf(q, 1, "k")).toEqual([3, 2, 1, 0]);
    expect(() => screenOrderOf(q, 0, "k")).toThrow();
  });

  it("차례 없는 보기는 정답을 정한 자리에 두고 나머지 전체를 씨앗으로 섞는다(같은 씨앗이면 같은 차례)", () => {
    const q = { options: ["가", "나", "다", "라", "마"], answer: 0 };
    const a = screenOrderOf(q, 3, "lesson#1");
    expect(a[3]).toBe(0);
    expect([...a].sort()).toEqual([0, 1, 2, 3, 4]);
    expect(screenOrderOf(q, 3, "lesson#1")).toEqual(a);
    // 씨앗마다 나머지 차례가 달라 원래 차례(1,2,3,4)가 늘 남지는 않는다
    const rests = ["a", "b", "c", "d", "e", "f"].map((s) =>
      shuffledOrder(s, 5, 0, 0).slice(1).join(""),
    );
    expect(new Set(rests).size).toBeGreaterThan(1);
  });

  it("placeAnswer는 나란한 칸도 같은 차례로 옮긴다", () => {
    const q = {
      options: ["가", "나", "다"],
      answer: 0,
      pictures: ["A", "B", "C"],
    };
    const placed = placeAnswer(q, 2, "pic", (x, order) => ({
      pictures: order.map((i) => x.pictures[i] as string),
    }));
    expect(placed.answer).toBe(2);
    expect(placed.options[2]).toBe("가");
    expect(placed.pictures[2]).toBe("A");
    expect(placed.options.map((o) => "가나다".indexOf(o))).toEqual(
      placed.pictures.map((p) => "ABC".indexOf(p)),
    );
  });
});

describe("화면 보기 지름길", () => {
  it("혼자 차례가 어긋난 보기와 그 옆 보기를 고르는 풀이를 센다", () => {
    // 정답만 옮긴 옛 꼴: 「6,2,4,8」에서 6이 혼자 어긋나고 정답이다
    const old = { shown: ["6", "2", "4", "8"], at: 0 };
    const hits = screenShortcutHits([old]);
    expect(
      hits.find((h) => h.name === "화면에서 차례가 어긋난 보기")?.hits,
    ).toBe(1);
    // 「2,4,8,6」(정답 6이 맨 뒤): 8 또는 6을 빼면 차례가 되니 둘 가운데 하나(0.5)
    const near = screenShortcutHits([{ shown: ["2", "4", "8", "6"], at: 3 }]);
    expect(
      near.find((h) => h.name === "화면에서 차례가 어긋난 보기")?.hits,
    ).toBe(0.5);
  });

  it("옛 꼴이 다섯 넘게 이어지면 화면 보기 지름길 어긋남으로 잡는다", () => {
    const old = Array.from({ length: 6 }, () => ({
      shown: ["6", "2", "4", "8"],
      at: 0,
    }));
    expect(screenFaults("옛", old)).toContain(
      "옛: 화면에서 차례가 어긋난 보기 6.00/6",
    );
  });

  it("수 보기에서 k번째로 작은 수를 고르는 풀이도 센다", () => {
    const qs = [
      { shown: ["1", "2", "3"], at: 1 },
      { shown: ["3", "2", "1"], at: 1 },
    ];
    expect(
      screenShortcutHits(qs).find(
        (h) => h.name === "수 보기에서 2번째로 작은 수",
      )?.hits,
    ).toBe(2);
  });

  it("정답 둘레를 같은 값으로 채운 보기는 「정답 둘레 값 고르기」·「같은 간격 사슬의 가운데」가 잡는다", () => {
    // 틀린 셈 48·200에 정답 50을 두고 둘레를 40·60으로 채운 꼴: 50이 가장 좁게 붙은 무리(48·50)에 든다
    expect(tightCluster(["✦40", "✦48", "✦50", "✦200"])).toEqual([1, 2]);
    // 고르게 벌어진 보기는 무리가 없다
    expect(tightCluster(["✦10", "✦20", "✦30"])).toEqual([]);
    // 정답 ±10, ±20으로 채운 사슬 30·40·50·60·70의 가운데는 50
    expect(chainMiddle(["30", "40", "50", "60", "70"])).toEqual([2]);
    // 넷이면 가운데 둘
    expect(chainMiddle(["20", "40", "60", "80"])).toEqual([1, 2]);
    expect(chainMiddle(["1", "5", "60"])).toEqual([]);
  });
});

describe("차례 있는 보기", () => {
  it("자리 고르기에서 빼고 순위 지름길로 본다: 정답이 늘 가장 큰 값이면 걸린다", () => {
    const ranks = [2, 2, 2, 2, 2];
    const counts = [3, 3, 3, 3, 3];
    expect(rankFaults("묶음", ranks, counts)).toContain(
      "묶음 차례 있는 보기: 가장 큰 값 5.00/5",
    );
    expect(rankFaults("묶음", [0, 2, 1, 0, 2], counts)).toEqual([]);
    // 다섯보다 적으면 보지 않는다
    expect(rankFaults("묶음", [2, 2], [3, 3])).toEqual([]);
  });

  it("차례 있는 보기는 자리 고르기에 넣지 않는다(늘 같은 자리여도 자리 고르기로는 걸리지 않는다)", () => {
    const slots = [2, 2, 2, 0, 1, 2];
    const counts = [3, 3, 3, 3, 3, 3];
    const free = [false, false, false, true, true, true];
    expect(slotFaults("묶음", slots, counts)).toContain(
      "묶음: 보기 3개 문제의 자리별 정답 1/1/4",
    );
    expect(
      slotFaults("묶음", slots, counts, free).filter((f) =>
        f.includes("자리별"),
      ),
    ).toEqual([]);
  });

  it("rankShortcutHits: 가운데 값은 보기 수가 짝수면 가운데 둘의 기대값으로 센다", () => {
    const hits = rankShortcutHits([
      { rank: 1, count: 4 },
      { rank: 1, count: 3 },
    ]);
    expect(hits.find((h) => h.name === "가운데 값")?.hits).toBe(1.5);
  });
});

describe("공용 튜토리얼 단원의 화면 차례(lessonQuizOrders)", () => {
  const quiz = (answer: number) => ({
    kind: "quiz",
    options: ["첫", "둘", "셋"],
    answer,
  });
  const lessons = [
    { id: "l1", steps: [{ kind: "explain" }, quiz(0), quiz(0), quiz(0)] },
    {
      id: "l2",
      steps: [
        quiz(0),
        { ...quiz(1), placed: "문제" },
        quiz(0),
        quiz(0),
        quiz(0),
        quiz(0),
      ],
    },
  ];

  it("퀴즈만 섞고, 설명과 단원 글이 정한 퀴즈는 그대로 둔다", () => {
    const orders = lessonQuizOrders(lessons);
    expect(orders.get("l1")?.[0]).toBeNull();
    expect(orders.get("l2")?.[1]).toBeNull();
    for (const order of [
      ...(orders.get("l1") ?? []),
      ...(orders.get("l2") ?? []),
    ])
      if (order) expect([...order].sort()).toEqual([0, 1, 2]);
  });

  it("원래 정답이 모두 첫 보기여도 화면 자리는 고르다", () => {
    const groups = lessonSlotGroups("시험", lessons);
    expect(groups.map((g) => g.name)).toEqual([
      "시험 l1",
      "시험 l2",
      "시험 전체",
      "시험 l2 문제",
    ]);
    const whole = groups.find((g) => g.name === "시험 전체");
    expect(whole?.slots).toHaveLength(8);
    expect(slotFaults("전체", whole?.slots ?? [], whole?.counts ?? [])).toEqual(
      [],
    );
  });
});
