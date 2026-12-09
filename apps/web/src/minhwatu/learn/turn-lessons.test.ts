// 민화투 「나누기와 뒤집기의 여러 경우」 단원(turn-lessons.ts)의 정답·숫자·장면을 엔진으로 다시 확인하고,
// 문제마다 가르치는 개념 하나만 모르는 셈으로는 정답이 나오지 않는지, 같은 단원 다른 개념만 모르는 셈으로는 정답이 나오는지,
// 보기 겉모습만 보는 지름길로는 많이 맞히지 못하는지 본다(고정 규칙 1절 「문제는 그 개념 때문에 풀린다」).
import { cardOf, HWATU_DECK, monthOf } from "@game/hwatu";
import {
  createMinhwatuScenario,
  DEAL_SIZES,
  dealRound,
  floorHasFour,
  type PlayerCount,
  scoreRound,
  step,
} from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import {
  boardProblems,
  flowProblems,
  monthCountProblems,
} from "@/hwatu/learn/realism";
import { toneProblems } from "@/study/tone";
import {
  answerSpreadFaults,
  optionShortcutFaults,
} from "@/tutorial/option-shortcuts";

import { minhwatuLessons } from "../tutorial";
import {
  TURN_LESSON_ID,
  TURN_STEP_FACTS,
  TURN_STEP_QUIZ,
  turnCasesLessonOnce,
} from "./turn-lessons";
import {
  countsOf,
  dealerByNumber,
  dealOf,
  dealWith,
  type EndScene,
  engineAnswer,
  engineFlip,
  engineRound,
  FLOOR_TAGS,
  type FlipScene,
  FULL,
  fittingOptions,
  flipWith,
  knowingWithout,
  lastSeatOf,
  ME,
  PLAYERS_LABEL,
  REDEAL_NONE,
  rulesFor,
  sceneDeal,
  seatName,
  TURN_CONCEPTS,
  type TurnConcept,
  type TurnFact,
  toldTurn,
  topSeats,
  turnAnswer,
} from "./turn-quiz";

const LESSON = turnCasesLessonOnce();
const QUIZZES = LESSON.steps.flatMap((s, i) => {
  if (s.kind !== "quiz") return [];
  const data = TURN_STEP_QUIZ.get(s);
  if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${i}`);
  return [{ step: s, data, name: `${i + 1}쪽 ${data.concept}` }];
});

const ids = HWATU_DECK.map((c) => c.id);

/* ---------- 엔진에 따로 묻기(단원 코드의 셈 함수를 쓰지 않는다) ---------- */

/** 장면을 엔진 `step`으로 직접 둬서 먹은 카드 수와 바닥 장수를 센다 */
function stepped(scene: FlipScene) {
  const deal = sceneDeal(scene);
  let s = createMinhwatuScenario({
    rules: rulesFor(scene.players),
    hands: deal.hands,
    floor: scene.floor,
    deck: deal.deck,
    captured: scene.captured,
  });
  const picks = [...(scene.choose ?? [])];
  const same = scene.floor.filter((id) => monthOf(id) === monthOf(scene.play));
  let r = step(s, ME, {
    type: "play",
    card: scene.play,
    ...(same.length === 2 ? { target: picks.shift() ?? same[0] } : {}),
  });
  if (!r.ok) throw new Error(r.error);
  s = r.state;
  if (s.phase === "pick" && s.turn === ME) {
    r = step(s, ME, {
      type: "pick",
      target: picks.shift() ?? (s.pending?.options[0] as string),
    });
    if (!r.ok) throw new Error(r.error);
    s = r.state;
  }
  return {
    eat: (s.captured[ME]?.length ?? 0) - (scene.captured[ME]?.length ?? 0),
    floor: s.floor.length,
  };
}

/** 규칙·문제 근거 항목의 값을 따로 센다 */
function computed(fact: TurnFact): string {
  switch (fact.kind) {
    case "deal": {
      const size = DEAL_SIZES[fact.players];
      const deck = ids.length - fact.players * size.hand - size.floor;
      return `${fact.part === "hand" ? size.hand : fact.part === "floor" ? size.floor : deck}장`;
    }
    case "total":
      return `${ids.length}장`;
    case "perMonth":
      return `${ids.filter((id) => cardOf(id).month === 1).length}장`;
    case "eat":
      return `${stepped(fact.scene).eat}장`;
    case "floorAfter":
      return `${stepped(fact.scene).floor}장`;
    case "month":
      return `${Number(fact.card.slice(0, 2))}월`;
    case "score": {
      const t =
        scoreRound(fact.scene.captured, rulesFor(fact.scene.players))[fact.seat]
          ?.total ?? Number.NaN;
      return t > 0 ? `+${t}점` : t < 0 ? `−${-t}점` : "0점";
    }
  }
}

/* ---------- 시험 ---------- */

/** 고정 씨앗으로 뒤집기 장면을 뽑는다(뒤집은 카드가 낸 카드와 같은 달인 장면을 자주) */
function randomFlips(count: number): FlipScene[] {
  let seed = 20261210;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const out: FlipScene[] = [];
  while (out.length < count) {
    const deck = [...ids];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [deck[i], deck[j]] = [deck[j] as string, deck[i] as string];
    }
    const play = deck[0] as string;
    const m = monthOf(play);
    const sameMonth = deck.filter((id) => id !== play && monthOf(id) === m);
    // 바닥의 같은 달 0~2장(뒤집은 카드가 같은 달이면 그 달은 넷을 넘지 않는다)
    const onFloor = sameMonth.slice(0, Math.floor(next() * 3));
    const flip =
      next() < 0.6
        ? (sameMonth[onFloor.length] as string)
        : (deck.find((id) => monthOf(id) !== m) as string);
    const rest = deck.filter(
      (id) => id !== play && id !== flip && monthOf(id) !== m,
    );
    const floor = [...onFloor, ...rest.slice(0, 2 + Math.floor(next() * 8))];
    if (floorHasFour(floor)) continue;
    const players = (2 + Math.floor(next() * 3)) as PlayerCount;
    const pairs = (id: string) =>
      floor.filter((x) => monthOf(x) === monthOf(id));
    const choose = [
      ...(pairs(play).length === 2 ? [pairs(play)[1] as string] : []),
    ];
    out.push({
      players,
      left: 3,
      floor,
      play,
      flip,
      captured: Array.from({ length: players }, () => []),
      ...(choose.length > 0 ? { choose } : {}),
    });
  }
  return out;
}

describe("판정은 엔진과 같다", () => {
  it("뒤집기: 모든 개념을 아는 셈은 엔진 step과 같다(문제 장면과 고정 씨앗으로 뽑은 장면 1,500개, 같은 달이 뒤집힌 세 경우를 모두 지난다)", () => {
    const flips = QUIZZES.flatMap((q) =>
      q.data.kind === "flip" ? [q.data.scene] : [],
    );
    const seen = new Set<number>();
    for (const scene of [...flips, ...randomFlips(1500)]) {
      expect(flipWith(scene, FULL), JSON.stringify(scene)).toEqual(
        engineFlip(scene),
      );
      expect(engineFlip(scene)).toEqual(stepped(scene));
      if (monthOf(scene.flip) === monthOf(scene.play))
        seen.add(
          scene.floor.filter((id) => monthOf(id) === monthOf(scene.play))
            .length,
        );
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });

  it("나누기: 모든 개념을 아는 셈은 엔진 DEAL_SIZES와 같다(인원 셋 × 손패·바닥·더미)", () => {
    for (const p of [2, 3, 4] as const)
      for (const part of ["hand", "floor", "deck"] as const)
        expect(dealWith(p, part, FULL)).toBe(dealOf(p)[part]);
    expect(dealOf(2)).toEqual({ hand: 10, floor: 8, deck: 20 });
    expect(dealOf(4)).toEqual({ hand: 5, floor: 8, deck: 20 });
  });

  it("다시 섞기: 엔진은 같은 달 넉 장이 깔린 바닥으로 시작하지 않는다(씨앗 500개)", () => {
    for (const players of [2, 3, 4] as const)
      for (let seed = 1; seed <= 500; seed++)
        expect(floorHasFour(dealRound(rulesFor(players), seed, 1).floor)).toBe(
          false,
        );
  });

  it("선: 엔진이 연 둘째 판의 선은 판정과 같다(앞 판 선 셋 × 판 끝 장면 둘)", () => {
    for (const { data } of QUIZZES) {
      if (data.kind !== "dealer") continue;
      for (let dealer = 0; dealer < data.scene.players; dealer++) {
        const totals = scoreRound(
          data.scene.captured,
          rulesFor(data.scene.players),
        ).map((s) => s.total);
        const best = Math.max(...totals);
        const first = Array.from(
          { length: data.scene.players },
          (_, k) => (dealer + k) % data.scene.players,
        ).find((s) => totals[s] === best);
        expect(engineRound(data.scene, dealer).next).toBe(first);
      }
    }
  });
});

describe("정답은 엔진으로 센 하나다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 엔진 결과와 같은 보기는 단원 정답 하나뿐이다",
    (_name, q) => {
      expect(fittingOptions(q.data, FULL)).toEqual([q.step.answer]);
      expect(turnAnswer(q.data)).toBe(q.step.answer);
      expect(q.step.options[q.step.answer]).toBe(engineAnswer(q.data));
      expect(new Set(q.step.options).size).toBe(q.step.options.length);
    },
  );

  it("정답 자리와 정답 보기가 한쪽으로 몰리지 않는다(어느 것도 반을 넘지 않는다)", () => {
    for (let i = 0; i < 4; i++)
      expect(
        QUIZZES.filter((q) => q.step.answer === i).length,
        `${i}번 자리`,
      ).toBeLessThanOrEqual(QUIZZES.length / 2);
    const values = QUIZZES.map((q) => q.step.options[q.step.answer]);
    for (const v of new Set(values))
      expect(values.filter((x) => x === v).length, v).toBeLessThan(
        QUIZZES.length / 2,
      );
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 그 개념만 모르는 셈은 틀린 보기 하나를 고른다",
    (_name, q) => {
      const picked = fittingOptions(q.data, knowingWithout(q.data.concept));
      expect(picked).toHaveLength(1);
      expect(picked).not.toEqual([q.step.answer]);
    },
  );

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 같은 단원의 다른 개념 하나만 모르는 셈은 정답을 고른다",
    (_name, q) => {
      for (const c of TURN_CONCEPTS)
        if (c !== q.data.concept)
          expect(
            fittingOptions(q.data, knowingWithout(c)),
            `${c}만 모름`,
          ).toEqual([q.step.answer]);
    },
  );

  it("개념마다 문제가 있다", () => {
    const taught = new Set(QUIZZES.map((q) => q.data.concept));
    expect(TURN_CONCEPTS.filter((c) => !taught.has(c))).toEqual([]);
  });

  it("단원 개념을 모두 모르는 셈은 문제의 반 넘게 틀린다", () => {
    const naive = knowingWithout(...TURN_CONCEPTS);
    const wrong = QUIZZES.filter(
      (q) => !fittingOptions(q.data, naive).includes(q.step.answer),
    );
    expect(wrong.length).toBeGreaterThan(QUIZZES.length / 2);
  });
});

describe("지름길: 보기 겉모습만 보는 풀이는 많이 맞히지 못한다", () => {
  /** 묶음: 단원 전체와 개념마다 */
  const GROUPS: [string, readonly TurnConcept[]][] = [
    ["단원", TURN_CONCEPTS],
    ...TURN_CONCEPTS.map((c) => [c, [c]] as [string, TurnConcept[]]),
  ];
  it.each(GROUPS)(
    "%s 묶음: 어느 지름길(보기 글·수·자리·글자 수로 빼고 고르기, 여럿이면 기대값)도 3분의 2에 못 미친다",
    (_name, concepts) => {
      const problems = QUIZZES.filter((q) =>
        concepts.includes(q.data.concept),
      ).map((q) => ({ options: q.step.options, answer: q.step.answer }));
      expect(problems.length).toBeGreaterThanOrEqual(4);
      expect(optionShortcutFaults(problems)).toEqual([]);
      // 정답 쏠림: 한 화면 자리나 한 정답 글이 묶음의 반을 넘지 않는다
      expect(answerSpreadFaults(problems)).toEqual([]);
    },
  );
});

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진으로 다시 센다", () => {
  const stepFacts = LESSON.steps.map((s) => ({
    step: s,
    facts: TURN_STEP_FACTS.get(s) ?? [],
  }));

  it("근거 항목의 값은 엔진·카드 자료로 따로 센 값이다", () => {
    let seen = 0;
    for (const { facts } of stepFacts)
      for (const f of facts) {
        expect(f.shown, f.kind).toBe(computed(f));
        seen++;
      }
    expect(seen).toBeGreaterThanOrEqual(QUIZZES.length);
  });

  it("근거 항목이 채운 자리를 지우면 숫자도 수 낱말도 남지 않는다", () => {
    expect(`${LESSON.title} ${LESSON.summary}`).not.toMatch(/\d/);
    for (const st of LESSON.steps) {
      let rest =
        st.kind === "explain"
          ? [st.title, ...st.body].join("\n")
          : [st.question, st.explain].join("\n");
      for (const fact of TURN_STEP_FACTS.get(st) ?? [])
        rest = rest.replace(toldTurn(fact), "");
      expect(rest, rest).not.toMatch(/\d/);
      expect(rest, rest).not.toMatch(
        /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|배)(?![가-힣])/,
      );
    }
  });

  it("뒤집기 풀이 마지막 값은 정답 보기다", () => {
    for (const { step: st, data } of QUIZZES) {
      if (data.kind !== "flip") continue;
      const last = (TURN_STEP_FACTS.get(st) ?? []).at(-1);
      expect(last?.kind).toBe(data.asked === "eat" ? "eat" : "floorAfter");
      expect(last?.shown).toBe(st.options[st.answer]);
    }
  });
});

/** 뒤집기 장면이 실제 판에서 나올 수 있는지: 판의 어디쯤인지(`left`·`before`)로 센 장수와 흐름 */
function flipProblems(scene: FlipScene): string[] {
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
  // 화투 공용 판정: 48장, 달마다 먹은 패 0·2·4장, 민화투는 옮겨 가는 카드가 없다
  out.push(
    ...boardProblems({
      captured: scene.captured,
      others: [...scene.floor, ...deal.hands.flat(), ...deal.deck],
    }),
  );
  if (floorHasFour(scene.floor)) out.push("바닥에 같은 달 넉 장");
  const { done, deck } = countsOf(scene);
  if (deck < 1) out.push("더미가 비었다");
  // 화투 공용 판 흐름: 차례마다 낸 카드와 뒤집은 카드 두 장이 바닥이나 먹은 패로 간다
  out.push(
    ...flowProblems({
      floor: scene.floor.length,
      captured: scene.captured.flat().length,
      firstFloor: dealOf(scene.players).floor,
      played: 2 * done,
    }),
  );
  // 화투 공용 달 수: 한 사람이 먹을 기회는 그 사람이 둔 차례 × 2
  const hand = dealOf(scene.players).hand;
  const n = scene.players;
  const before = scene.before ?? 0;
  out.push(
    ...monthCountProblems(
      scene.captured,
      scene.captured.map(
        (_, seat) =>
          2 * (hand - scene.left + (seat !== ME && seat >= n - before ? 1 : 0)),
      ),
    ),
  );
  return out;
}

/** 판 끝 장면이 실제 판에서 나올 수 있는지: 48장, 달마다 0·2·4장, 사람마다 달 수 ≤ 먹을 기회(손패 + 뒤집는 장수) */
function endProblems(scene: EndScene): string[] {
  const { hand, floor, deck } = dealOf(scene.players);
  void floor;
  const chances = hand + Math.ceil(deck / scene.players);
  return [
    ...boardProblems({ captured: scene.captured, others: [] }),
    ...monthCountProblems(
      scene.captured,
      scene.captured.map(() => chances),
    ),
  ];
}

describe("실제 판에서 나올 수 있는 장면", () => {
  it("뒤집기 장면은 48장을 모두 쓰고, 장수·바닥·먹은 패가 판의 흐름에 맞는다", () => {
    const problems = Object.fromEntries(
      QUIZZES.flatMap((q) =>
        q.data.kind === "flip"
          ? [[q.name, flipProblems(q.data.scene)] as const]
          : [],
      ).filter(([, p]) => p.length > 0),
    );
    expect(problems).toEqual({});
  });

  it("판정은 카드가 남는 장면·흐름보다 바닥이 많은 장면·혼자 한 달 석 장을 잡는다", () => {
    const good: FlipScene = {
      players: 3,
      left: 6,
      floor: ["02r", "04p", "06q", "08a", "09p", "12r"],
      play: "10a",
      flip: "10q",
      captured: [
        ["05a", "05r"],
        ["07p", "07q"],
        ["11g", "11p"],
      ],
    };
    expect(flipProblems(good)).toEqual([]);
    expect(flipProblems({ ...good, left: 5 })).toContain(
      "바닥 6장 + 먹은 패 6장 ≠ 처음 바닥 6장 + 낸·뒤집은 카드 12장",
    );
    expect(
      flipProblems({
        ...good,
        captured: [
          ["05a", "05r", "05p"],
          ["07p", "07q"],
          ["11g", "11p"],
        ],
      }),
    ).toContain("5월 먹은 패 3장");
  });

  it("다시 섞기 바닥 후보는 저마다 처음 바닥 장수이고 겹친 카드가 없으며, 같은 달 넉 장인 바닥은 꼭 하나다(다른 바닥에는 같은 달 석 장이 섞인다)", () => {
    for (const { name, data } of QUIZZES) {
      if (data.kind !== "redeal") continue;
      for (const floor of data.floors) {
        expect(floor, name).toHaveLength(dealOf(data.players).floor);
        expect(new Set(floor).size, name).toBe(floor.length);
      }
      expect(
        data.floors.filter((f) => floorHasFour(f)),
        name,
      ).toHaveLength(1);
      for (const f of data.floors.filter((x) => !floorHasFour(x)))
        expect(
          f.some(
            (id) => f.filter((x) => monthOf(x) === monthOf(id)).length === 3,
          ),
          name,
        ).toBe(true);
    }
  });

  it("판 끝 장면은 48장, 달마다 0·2·4장, 사람마다 달 수가 먹을 기회 이하이고, 마지막 차례 자리가 같은 달 둘을 가졌다", () => {
    for (const { name, data } of QUIZZES) {
      if (data.kind !== "dealer") continue;
      expect(endProblems(data.scene), name).toEqual([]);
      const last =
        data.scene.captured[lastSeatOf(data.scene.players, data.dealer)] ?? [];
      expect(
        last.some(
          (id) => last.filter((x) => monthOf(x) === monthOf(id)).length >= 2,
        ),
        name,
      ).toBe(true);
    }
  });

  it("판정은 48장이 안 되는 판 끝 장면을 잡는다", () => {
    expect(
      endProblems({ players: 3, captured: [["01g", "01p"], [], []] }),
    ).toContain("판 전체 2장");
  });
});

describe("질문이 말하는 장면은 그림과 맞는다", () => {
  it("물음과 그림이 똑같아 보이는 문제가 둘 없다", () => {
    const looks = QUIZZES.map(({ step: st }) =>
      JSON.stringify([st.question, st.scene?.rows ?? null]),
    );
    expect(new Set(looks).size).toBe(looks.length);
  });

  it("뒤집기: 바닥·낼 카드·뒤집을 카드 줄과 그림 위 인원, 고를 카드는 물음에", () => {
    for (const { step: st, data } of QUIZZES) {
      if (data.kind !== "flip") continue;
      const rows = st.scene?.rows ?? [];
      const row = (label: string) =>
        rows.find((r) => r.label === label)?.cards.map((c) => c.id);
      expect(row("바닥")).toEqual(data.scene.floor);
      expect(row("낼 카드")).toEqual([data.scene.play]);
      expect(row("뒤집을 카드")).toEqual([data.scene.flip]);
      expect(st.scene?.caption).toBe(PLAYERS_LABEL[data.scene.players]);
      expect(st.question).toContain(
        `${PLAYERS_LABEL[data.scene.players]} 하는`,
      );
      // 고를 카드는 묻는 값을 바꾸지 않아(아래 시험) 물음에 적지 않는다
      expect(st.question).not.toContain("골라");
    }
  });

  it("고를 카드가 정해진 장면은 바닥에 그 달이 둘이고, 다른 카드를 골라도 묻는 값이 같다", () => {
    for (const { name, data } of QUIZZES)
      if (data.kind === "flip" && data.scene.choose) {
        const same = data.scene.floor.filter(
          (id) => monthOf(id) === monthOf(data.scene.play),
        );
        expect(same, name).toHaveLength(2);
        for (const pick of same)
          expect(engineFlip({ ...data.scene, choose: [pick] }), name).toEqual(
            engineFlip(data.scene),
          );
      }
  });

  it("다시 섞기: 그림은 바닥 후보마다 가·나·다 한 줄, 보기는 그 글자들과 「모두 그대로 시작해요」", () => {
    for (const { step: st, data } of QUIZZES) {
      if (data.kind !== "redeal") continue;
      expect(st.scene?.rows.map((r) => r.cards.map((c) => c.id))).toEqual(
        data.floors,
      );
      const tags = FLOOR_TAGS.slice(0, data.floors.length);
      expect(st.scene?.rows.map((r) => r.label)).toEqual(tags);
      expect([...st.options].sort()).toEqual([...tags, REDEAL_NONE].sort());
    }
  });

  it("선: 물음이 앞 판 선과 사람마다 판 점수를 모두 말한다", () => {
    for (const { step: st, data } of QUIZZES) {
      if (data.kind !== "dealer") continue;
      expect(st.question).toContain(
        `첫 판의 선은 ${seatName(data.scene.players, data.dealer)}`,
      );
      for (const f of TURN_STEP_FACTS.get(st) ?? [])
        if (f.kind === "score") expect(st.question).toContain(toldTurn(f));
      expect(
        (TURN_STEP_FACTS.get(st) ?? []).filter((f) => f.kind === "score"),
      ).toHaveLength(data.scene.players);
    }
  });

  it("선: 동점 문제는 앞 판 선이 1등이 아니고, 「1등 가운데 자리 번호가 앞인 사람」으로 고르면 틀린다(세 셈이 모두 갈린다)", () => {
    let ties = 0;
    for (const { name, step: st, data } of QUIZZES) {
      if (data.kind !== "dealer") continue;
      const top = topSeats(data.scene, data.dealer);
      expect(top, name).not.toContain(data.dealer);
      if (top.length < 2) continue;
      ties++;
      const byNumber = seatName(
        data.scene.players,
        dealerByNumber(data.scene, data.dealer),
      );
      expect(byNumber, name).not.toBe(st.options[st.answer]);
      expect(st.options, name).toContain(byNumber);
    }
    expect(ties).toBe(4);
  });

  it("그림 속 글(줄 이름·인원)에 숫자가 없고, 정답 보기는 가·나·다 글자가 아니면 없다", () => {
    for (const { step: st } of QUIZZES) {
      const text = [
        st.scene?.caption ?? "",
        ...(st.scene?.rows ?? []).map((r) => r.label ?? ""),
      ].join(" ");
      expect(text).not.toMatch(/\d/);
      const answer = st.options[st.answer] as string;
      if (!(FLOOR_TAGS as readonly string[]).includes(answer))
        expect(text).not.toContain(answer);
    }
  });
});

/**
 * 개념마다 그 개념을 가르치는 설명 글. 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절)
 * 문제가 기대는 사실(그 개념을 모르면 답이 바뀌는 개념 모두)은 이 단원 설명 쪽에 있어야 한다
 */
const TAUGHT_BY: Record<TurnConcept, RegExp> = {
  "flip-onto":
    /낸 카드가 짝이 없어 바닥에 놓였으면, 뒤집은 카드가 그 낸 카드를 먹어요/,
  "flip-pair":
    /낸 카드가 바닥의 같은 달 하나를 먹었으면 그 달이 바닥에 없어, 뒤집은 카드는 바닥에 놓여요/,
  "flip-choose":
    /낸 카드가 바닥의 같은 달 둘 가운데 하나를 골라 먹었으면, 뒤집은 카드가 바닥에 남은 그 달 카드를 먹어요/,
  deal: /둘이서 하면 손패 \*\*10장\*\*씩, 바닥 \*\*8장\*\*, 더미 \*\*20장\*\*이에요\.\n넷이서 하면 손패 \*\*5장\*\*씩, 바닥 \*\*8장\*\*, 더미 \*\*20장\*\*이에요/,
  redeal:
    /처음 깐 바닥에 같은 달 카드 \*\*4장\*\*이 다 깔리면 .*다시 섞어 나눠요/,
  dealer:
    /다음 판의 선은 앞 판에서 판 점수가 가장 높은 사람이에요\.\n판 점수가 가장 높은 사람이 여럿이면, 앞 판 선부터 자리 차례로 보아 그 가운데 먼저 오는 사람이 선이에요/,
};

describe("단원은 아무 차례로 시작할 수 있다", () => {
  const explainText = LESSON.steps
    .flatMap((s) => (s.kind === "explain" ? s.body : []))
    .join("\n");
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 모르면 답이 바뀌는 개념은 모두 이 단원 설명 쪽에 있다",
    (_name, { data, step: st }) => {
      const needed = TURN_CONCEPTS.filter(
        (c) => !fittingOptions(data, knowingWithout(c)).includes(st.answer),
      );
      expect(needed).toEqual([data.concept]);
      for (const c of needed) expect(explainText, c).toMatch(TAUGHT_BY[c]);
    },
  );
});

describe("글과 자리", () => {
  it("설명·물음·해설은 해요체 마침표·물음표 문장이다", () => {
    const texts = LESSON.steps.flatMap((s) =>
      s.kind === "explain" ? s.body : [s.question, s.explain],
    );
    expect(toneProblems(texts)).toEqual([]);
  });

  it("배우기 목록에서 「뒤집기와 고르기」 바로 뒤에 놓인다", () => {
    const list = minhwatuLessons().map((l) => l.id);
    expect(list[list.indexOf("flip") + 1]).toBe(TURN_LESSON_ID);
    // 개념마다 넷, 선은 1등 하나 넷과 동점 넷
    expect(QUIZZES).toHaveLength(28);
  });
});

/** 지름길 검사가 쏠린 묶음을 잡는지: 정답이 모두 같은 자리면 「화면 첫 보기」가 다 맞힌다 */
describe("지름길 검사 자체", () => {
  it("정답이 모두 첫 보기인 묶음은 걸린다", () => {
    const biased = QUIZZES.map((q) => {
      const options = [
        q.step.options[q.step.answer] as string,
        ...q.step.options.filter((_, i) => i !== q.step.answer),
      ];
      return { options, answer: 0 };
    });
    expect(
      optionShortcutFaults(biased).some((f) => f.startsWith("화면 첫 보기 ")),
    ).toBe(true);
  });
});
