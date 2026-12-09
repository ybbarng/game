import { describe, expect, it } from "vitest";

import {
  answerSlots,
  answerSlotsWhere,
  lessonQuizOrders,
  lessonSlotGroups,
  placeAnswer,
  type SlotTally,
  sequenceHits,
  slotFaults,
  slotOrder,
} from "./answer-slots";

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
      all.push(...answerSlots(`one-${i}`, [3], tally));
    const per = [0, 1, 2].map((s) => all.filter((x) => x === s).length);
    expect(Math.max(...per) - Math.min(...per)).toBeLessThanOrEqual(1);
    expect(tally.get(3)).toEqual(per);
  });

  it("answerSlotsWhere는 같은 섞기 가운데 조건을 넘는 첫 것을 낸다(없으면 null)", () => {
    const counts = threes(6);
    const first = answerSlotsWhere("w", counts, () => true);
    expect(first).toEqual(answerSlots("w", counts));
    const startsAtTwo = answerSlotsWhere("w", counts, (s) => s[0] === 2);
    expect(startsAtTwo?.[0]).toBe(2);
    expect(answerSlotsWhere("w", counts, () => false)).toBeNull();
  });
});

describe("보기 옮기기", () => {
  it("slotOrder는 정답을 정한 자리에, 나머지는 원래 차례대로 둔다", () => {
    expect(slotOrder(4, 0, 2)).toEqual([1, 2, 0, 3]);
    expect(slotOrder(3, 2, 0)).toEqual([2, 0, 1]);
    expect(slotOrder(3, 1, 1)).toEqual([0, 1, 2]);
  });

  it("placeAnswer는 나란한 칸도 같은 차례로 옮긴다", () => {
    const q = {
      options: ["가", "나", "다"],
      answer: 0,
      pictures: ["A", "B", "C"],
    };
    expect(
      placeAnswer(q, 2, (x, order) => ({
        pictures: order.map((i) => x.pictures[i] as string),
      })),
    ).toEqual({
      options: ["나", "다", "가"],
      answer: 2,
      pictures: ["B", "C", "A"],
    });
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
