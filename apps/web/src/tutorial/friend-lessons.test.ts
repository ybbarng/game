// 마이티 중급 4 「프렌드는 누구일까」(friend-lessons.ts). 정답을 될 수 있는 판을 모두 세어 구한 것과 견주고, 문제마다 가르치는 개념
// 하나만 모르는 풀이는 틀리고 다른 개념만 모르는 풀이는 맞히는지, 겉모습 지름길과 설명 글 속 말을 본다.
import { suitOf } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders } from "./answer-slots";
import { asideGroups, asideShortcutFaults } from "./aside-shortcuts-suite";
import {
  FRIEND_EXAMPLES,
  FRIEND_LESSON_ID,
  FRIEND_PROBLEMS,
  FRIEND_STEP_DATA,
} from "./friend-lessons";
import {
  candidatesOf,
  FRIEND_CONCEPTS,
  type FriendConcept,
  FULL,
  gifts,
  type Knows,
  moreOf,
  peopleText,
  SAME,
  SHARE_WRONG,
  shareOf,
  VERDICT_TEXT,
  verdictOf,
  WHO_WRONG,
  without,
} from "./friend-quiz";
import { LESSONS } from "./lessons";
import {
  ME,
  type RecordGame,
  type RecordScene,
  replayGame,
  SEAT_NAMES,
  sceneOf,
} from "./mighty-record";
import { neighborGuessFaults, repeatedAnswers } from "./neighbor-answers-suite";
import { countWorlds } from "./odds-exact-suite";
import { about } from "./odds-lessons";
import { nearestGap } from "./odds-options";
import { layoutOf, nearestOption, shareOptionTexts } from "./odds-quiz";
import { oppositeHit } from "./opposite-options-suite";
import {
  answerSpreadFaults,
  guessMissesEnough,
  optionShortcutFaults,
} from "./option-shortcuts";
import { missedFollows } from "./trick-record";
import { jokerDenials, OTHERS } from "./void-quiz";

const LESSON = LESSONS.find((l) => l.id === FRIEND_LESSON_ID);
const STEPS = LESSON?.steps ?? [];
const QUIZZES = STEPS.flatMap((step, i) => {
  if (step.kind !== "quiz") return [];
  const data = FRIEND_STEP_DATA.get(step);
  return data
    ? [{ step, data, name: `${i + 1}쪽 ${data.asked.kind} ${data.concept}` }]
    : [];
});
const EACH = QUIZZES.map((q) => [q.name, q] as const);
type Quiz = (typeof QUIZZES)[number];
const right = ({ step }: Quiz) => step.options[step.answer] as string;

/** 자리마다 프렌드 카드를 쥔 판의 비율. 될 수 있는 판을 엔진 규칙으로 모두 세어 구한다(0번은 나) */
function counted(game: RecordGame): number[] {
  const held = [ME, ...OTHERS].map((seat) => {
    if (seat === ME)
      return sceneOf(game).record.hand.includes(game.friend as "JK") ? 1 : 0;
    const { hits, all } = countWorlds(
      game,
      (c) => c === game.friend,
      (f) => f[seat]?.length === 1,
    );
    return Number(hits) / Number(all);
  });
  return held;
}
const COUNTED = new Map<RecordGame, number[]>();
const sharesIn = (game: RecordGame) => {
  const found = COUNTED.get(game) ?? counted(game);
  COUNTED.set(game, found);
  return found;
};

/** 그 앎으로 고르는 보기 */
function pick({ step, data }: Quiz, knows: Knows): string {
  const { asked, scene, values } = data;
  switch (asked.kind) {
    case "who":
      return peopleText(candidatesOf(scene, knows));
    case "sure":
      return VERDICT_TEXT[verdictOf(scene, asked.seat, knows)];
    case "share":
      return step.options[
        nearestOption(values, shareOf(scene, asked.seat, knows))
      ] as string;
    case "more":
      return moreOf(scene, asked.seats, knows);
  }
}

describe("정답과 보기", () => {
  it("문제가 모두 단원에 있다", () => {
    expect(QUIZZES).toHaveLength(Object.values(FRIEND_PROBLEMS).flat().length);
    expect(STEPS.filter((s) => s.kind === "quiz")).toHaveLength(QUIZZES.length);
  });

  it.each(EACH)(
    "%s: 정답은 될 수 있는 판을 모두 세어 구한 것과 같다",
    (_n, q) => {
      const { asked, game } = q.data;
      const shares = sharesIn(game);
      const can = shares.flatMap((v, seat) => (v > 0 ? [seat] : []));
      switch (asked.kind) {
        case "who":
          expect(right(q)).toBe(peopleText(can));
          break;
        case "sure": {
          const v = shares[asked.seat] as number;
          expect(right(q)).toBe(
            VERDICT_TEXT[v === 1 ? "friend" : v === 0 ? "not" : "unsure"],
          );
          break;
        }
        case "share":
          expect(q.data.values[q.step.answer]).toBeCloseTo(
            shares[asked.seat] as number,
            12,
          );
          break;
        case "more": {
          const [a, b] = asked.seats.map((s) => shares[s] as number) as [
            number,
            number,
          ];
          // 물음이 두 사람 모두 프렌드일 수 있다고 말한다
          expect(Math.min(a, b)).toBeGreaterThan(0);
          expect(right(q)).toBe(
            Math.abs(a - b) < 1e-12 ? SAME : q.step.options[a > b ? 0 : 1],
          );
        }
      }
    },
  );

  it("모든 판은 카드로 부른 프렌드가 아직 드러나지 않은 내 차례다", () => {
    const games = [
      ...QUIZZES.map((q) => q.data.game),
      ...Object.values(FRIEND_EXAMPLES),
    ];
    for (const game of games) {
      const { round } = replayGame(game);
      expect(round.turn).toBe(ME);
      expect(round.friendDeclaration?.kind).toBe("card");
      expect(round.friendRevealed).toBe(false);
    }
  });

  it.each(EACH)(
    "%s: 오답은 모두 개념 하나를 모르는 풀이나 이름 붙은 틀린 생각에서 나온다",
    (_n, q) => {
      const { asked, scene, tells } = q.data;
      const blind = FRIEND_CONCEPTS.map((c) => without(c, tells));
      const named: Record<typeof asked.kind, () => string[]> = {
        who: () => [
          ...blind.map((k) => peopleText(candidatesOf(scene, k))),
          ...WHO_WRONG.map((w) => peopleText(w.value(scene))),
        ],
        share: () =>
          asked.kind === "share"
            ? shareOptionTexts([
                ...blind.map((k) => shareOf(scene, asked.seat, k)),
                ...SHARE_WRONG.flatMap((w) => w.value(scene, asked.seat) ?? []),
              ])
            : [],
        // 있을 수 있는 답을 모두 보인다
        sure: () => Object.values(VERDICT_TEXT),
        more: () => q.step.options,
      };
      for (const o of q.step.options)
        if (o !== right(q)) expect(named[asked.kind]()).toContain(o);
      expect(new Set(q.step.options).size).toBe(q.step.options.length);
      expect(q.step.options.length).toBeGreaterThanOrEqual(3);
      expect(q.step.options.length).toBeLessThanOrEqual(5);
    },
  );
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르면 틀리고, 다른 개념만 모르면 맞힌다",
    (_n, q) => {
      expect(pick(q, FULL)).toBe(right(q));
      for (const c of FRIEND_CONCEPTS) {
        const answer = pick(q, without(c, q.data.tells));
        if (c === q.data.concept) expect(answer, c).not.toBe(right(q));
        else expect(answer, c).toBe(right(q));
      }
    },
  );

  it.each(EACH.filter(([, q]) => q.data.asked.kind === "share"))(
    "%s: 개념 하나를 모르고 셈한 값마다 가장 가까운 보기가 하나로 뚜렷하다",
    (_n, q) => {
      const { asked, scene, tells, values } = q.data;
      if (asked.kind !== "share") return;
      for (const c of FRIEND_CONCEPTS) {
        const v = shareOf(scene, asked.seat, without(c, tells));
        const near = Math.min(...values.map((x) => Math.abs(x - v)));
        // 둘째로 가까운 보기는 2%p 넘게, 거리로는 두 배 넘게 더 멀다. 값의 차례를 뒤집어도 같은 보기를 고른다
        expect(nearestGap(values, v), `${c} ${v}`).toBeGreaterThan(
          Math.max(0.02, near),
        );
      }
    },
  );

  it("개념마다 문제가 있다", () => {
    expect(new Set(QUIZZES.map((q) => q.data.concept))).toEqual(
      new Set<FriendConcept>(FRIEND_CONCEPTS),
    );
  });
});

describe("지름길: 개념을 쓰지 않는 풀이", () => {
  const orders = lessonQuizOrders(LESSONS).get(FRIEND_LESSON_ID) ?? [];
  const problems = STEPS.flatMap((step, i) => {
    const order = orders[i];
    return step.kind === "quiz" && order
      ? [
          {
            options: order.map((o) => step.options[o] as string),
            answer: order.indexOf(step.answer),
          },
        ]
      : [];
  });

  it("보기 글로 고르거나 빼는 풀이와 정답 쏠림이 기준 안이다", () => {
    expect(problems).toHaveLength(QUIZZES.length);
    expect(optionShortcutFaults(problems)).toEqual([]);
    expect(answerSpreadFaults(problems)).toEqual([]);
  });

  it("물음 앞 도움 문장이나 앞 문제의 정답 글로는 답을 좁히지 못한다", () => {
    const groups = asideGroups(
      STEPS,
      (step) => FRIEND_STEP_DATA.get(step)?.asked.kind ?? "",
    );
    expect(asideShortcutFaults(groups)).toEqual([]);
    expect(neighborGuessFaults(problems)).toEqual([]);
    expect(repeatedAnswers(problems)).toEqual([]);
  });

  const asks = (kind: Quiz["data"]["asked"]["kind"]) => (q: Quiz) =>
    q.data.asked.kind === kind;
  const people = (o: string) =>
    o === "네 사람 모두" ? OTHERS.length : o === "나" ? 0 : o.split("·").length;
  /** 사람을 더 많이(적게) 담은 보기. 같은 것이 여럿이면 하나를 찍는다 */
  const bySize = (sign: number) => (q: Quiz) => {
    if (!asks("who")(q)) return null;
    const best = Math.max(...q.step.options.map((o) => sign * people(o)));
    return q.step.options.filter((o) => sign * people(o) === best);
  };
  /** 사람을 둘째로 많이 담은 보기 */
  const secondMost = (q: Quiz) => {
    if (!asks("who")(q)) return null;
    const sizes = [...new Set(q.step.options.map(people))].sort(
      (a, b) => b - a,
    );
    return q.step.options.filter((o) => people(o) === sizes[1]);
  };
  /** 앞 단원 요령: 선 무늬를 내지 않은 사람을 까닭(조커·마이티)도 보지 않고 모두 뺀다(주공도 뺀다) */
  const dropMissers = (q: Quiz) => {
    const { asked, scene, tells } = q.data;
    // 물음이 「◆를 따라 내지 않은 사람을 빼고 보면」이라고 알려 주면 요령이 아니다
    if (tells?.includes("follow")) return null;
    const missed = missedFollows(scene.record).map((m) => m.seat);
    const left = OTHERS.filter(
      (s) => !missed.includes(s) && s !== scene.view.declarer,
    );
    if (asked.kind === "who") return [peopleText(left)];
    if (asked.kind !== "sure") return null;
    if (!left.includes(asked.seat)) return [VERDICT_TEXT.not];
    return [left.length === 1 ? VERDICT_TEXT.friend : VERDICT_TEXT.unsure];
  };
  const at = (index: (n: number) => number) => (q: Quiz) =>
    q.step.ordered
      ? [q.step.options[index(q.step.options.length)] as string]
      : null;
  /** 점수 카드를 주공에게 가장 많이 낸 사람 */
  const giver = (q: Quiz) => {
    const n = OTHERS.map(
      (s) => gifts(q.data.scene).filter((g) => g.seat === s).length,
    );
    const top = Math.max(...n);
    return top === 0 ? [] : OTHERS.filter((_, i) => n[i] === top);
  };
  /** 주공 바로 뒤에 앉은 사람 */
  const next = (q: Quiz) => [((q.data.scene.view.declarer ?? 0) + 1) % 5];
  /** 사람을 가리키는 요령으로 고르는 보기 */
  const person = (find: (q: Quiz) => number[]) => (q: Quiz) => {
    const { asked } = q.data;
    const seats = find(q);
    const name = seats.map((s) => peopleText([s]));
    if (asked.kind === "who")
      return q.step.options.filter((o) => name.some((n) => o.includes(n)));
    if (asked.kind === "sure")
      return [VERDICT_TEXT[seats.includes(asked.seat) ? "friend" : "not"]];
    if (asked.kind === "more")
      return name.filter((n) => q.step.options.includes(n));
    return null;
  };
  const always = (text: string) => (q: Quiz) =>
    q.step.options.includes(text) ? [text] : null;

  /** 고를 보기를 돌려준다. 여럿이면 기대값으로 세고, 쓸 수 없는 문제면 null */
  const TRICKS: Record<string, (q: Quiz) => string[] | null> = {
    "가장 많은 사람을 담은 보기": bySize(1),
    "둘째로 많은 사람을 담은 보기": secondMost,
    "가장 적은 사람을 담은 보기": bySize(-1),
    "「나」가 보이면 나를 고른다": always("나"),
    "「네 사람 모두」가 보이면 고른다": always("네 사람 모두"),
    "따라 내지 않은 사람을 모두 뺀다": dropMissers,
    "가장 작은 값": at(() => 0),
    "둘째로 작은 값": at(() => 1),
    "가운데 값": at((n) => Math.floor((n - 1) / 2)),
    "둘째로 큰 값": at((n) => n - 2),
    "가장 큰 값": at((n) => n - 1),
    "점수 카드를 가장 많이 낸 사람": person(giver),
    "주공 바로 뒤에 앉은 사람": person(next),
    "알 수 없다고 답한다": always(VERDICT_TEXT.unsure),
    "똑같다고 답한다": always(SAME),
  };
  const GROUPS = Object.fromEntries(
    Object.entries(FRIEND_PROBLEMS).map(([name, list]) => [
      name,
      QUIZZES.filter((q) => list.some((p) => p.asked === q.data.asked)),
    ]),
  );

  it.each(Object.entries(TRICKS))(
    "「%s」는 쓸 수 있는 문제 전부에서도 설명 묶음마다도 3분의 1 넘게 틀린다",
    (_n, trick) => {
      const score = (qs: readonly Quiz[]) => {
        const used = qs.flatMap((q) => {
          const chosen = trick(q);
          if (chosen === null) return [];
          return [chosen.includes(right(q)) ? 1 / chosen.length : 0];
        });
        return {
          hits: used.reduce<number>((a, b) => a + b, 0),
          total: used.length,
        };
      };
      const all = score(QUIZZES);
      expect(all.total).toBeGreaterThan(0);
      expect(guessMissesEnough(all.hits, all.total), `${all.hits}`).toBe(true);
      for (const [group, own] of Object.entries(GROUPS)) {
        const { hits, total } = score(own);
        if (total >= 2)
          expect(guessMissesEnough(hits, total), `${group} ${hits}`).toBe(true);
      }
    },
  );

  it.each(["작은 쪽", "큰 쪽"] as const)(
    "확률 문제에서 「더해서 100%인 두 보기 가운데 %s」을 고르면 3분의 1 넘게 틀린다",
    (side) => {
      const percent = QUIZZES.filter((q) => asks("share")(q));
      const hits = percent.reduce(
        (n, q) =>
          n +
          oppositeHit({ values: q.data.values, answer: q.step.answer }, side),
        0,
      );
      expect(guessMissesEnough(hits, percent.length), `${hits}`).toBe(true);
    },
  );

  it("「나」와 「네 사람 모두」는 정답일 때도, 오답일 때도 보기에 나온다", () => {
    for (const text of ["나", "네 사람 모두"]) {
      const shown = QUIZZES.filter((q) => q.step.options.includes(text));
      expect(new Set(shown.map((q) => right(q) === text)), text).toEqual(
        new Set([true, false]),
      );
    }
  });

  it("설명에 딸린 문제는 모두 그 설명의 판과 답이 다르고, 조커콜을 외친 사람도 다르다", () => {
    const callers = (scene: RecordScene) =>
      scene.record.tricks.filter((t) => t.called).map((t) => t.leader);
    let compared = 0;
    let example: { answers: string[]; callers: number[] } | null = null;
    for (const step of STEPS) {
      if (step.kind === "explain") {
        const game = Object.values(FRIEND_EXAMPLES).find(
          (g) =>
            JSON.stringify(sceneOf(g).record) === JSON.stringify(step.record),
        );
        const shares = game ? sharesIn(game) : [];
        example = game
          ? {
              answers: [
                peopleText(candidatesOf(sceneOf(game))),
                SEAT_NAMES[shares.indexOf(Math.max(...shares))] as string,
                ...shares.map((v) => shareOptionTexts([v])[0] as string),
              ],
              callers: callers(sceneOf(game)),
            }
          : null;
      } else if (step.kind === "quiz" && example) {
        const { scene, asked } = FRIEND_STEP_DATA.get(step) ?? {};
        compared++;
        expect(example.answers).not.toContain(step.options[step.answer]);
        if (scene && asked?.kind === "who")
          for (const s of callers(scene))
            expect(example.callers).not.toContain(s);
      }
    }
    const without = ["rule", "certain"];
    expect(compared).toBe(
      Object.entries(FRIEND_PROBLEMS)
        .filter(([group]) => !without.includes(group))
        .reduce((n, [, list]) => n + list.length, 0),
    );
  });
});

describe("설명 글", () => {
  const body = (title: string) => {
    const step = STEPS.find((s) => s.kind === "explain" && s.title === title);
    return step?.kind === "explain" ? step.body.join(" ") : "";
  };
  const E = FRIEND_EXAMPLES;

  it.each([
    [
      "프렌드 카드의 무늬를 따라 내지 않은 사람",
      E.follow,
      "민준·서연·하린이 남아요",
    ],
    ["마이티를 프렌드로 불렀을 때", E.mighty, "서연·지호·하린이 남아요"],
    ["조커를 프렌드로 불렀을 때", E.joker, "민준과 서연이 남아요"],
  ])(
    "「%s」의 판에서 남는 사람은 판을 모두 세어도 같다",
    (title, game, said) => {
      const can = sharesIn(game).flatMap((v, s) => (v > 0 ? [s] : []));
      const names = said.replace(/이 남아요$/, "").replace("과 ", "·");
      expect(body(title)).toContain(said);
      expect(peopleText(can)).toBe(names);
    },
  );

  it("설명 쪽의 퍼센트는 모두 판을 세어 따로 구한 값이다", () => {
    const filled = sharesIn(E.filled);
    const PERCENTS: Record<string, string[]> = {
      "남은 사람을 칸으로 셈하기": [about(sharesIn(E.share)[2] as number)],
      "남은 사람에게 없는 무늬가 보일 때": [
        about(1 / 4),
        about(filled[2] as number),
        about(filled[1] as number),
      ],
    };
    for (const s of STEPS)
      if (s.kind === "explain")
        expect(
          [...s.body.join(" ").matchAll(/(?:약 )?\d+(?:\.\d+)?%/g)].map(
            (m) => m[0],
          ),
          s.title,
        ).toEqual(PERCENTS[s.title] ?? []);
    expect(filled[3]).toBeCloseTo(filled[1] as number, 12);
    expect(filled[4]).toBeCloseTo(filled[1] as number, 12);
  });

  it("셈하는 두 쪽의 칸 수와 못 본 ♥ 장수는 판과 같다", () => {
    const sizes = (g: RecordGame) =>
      layoutOf(sceneOf(g)).seats.map((s) => s.size);
    expect(candidatesOf(sceneOf(E.share))).toEqual([2, 4]);
    expect([sizes(E.share)[1], sizes(E.share)[3]]).toEqual([8, 7]);
    expect(sizes(E.filled)).toEqual([7, 7, 7, 7]);
    const hearts = layoutOf(sceneOf(E.filled)).unseen.filter(
      (c) => suitOf(c) === "H",
    );
    expect(hearts).toHaveLength(8);
    expect(body("남은 사람에게 없는 무늬가 보일 때")).toContain("못 본 ♥ 8장");
  });

  it("칸만 세는 설명과 문제에는 남은 사람에게 못 본 카드가 남은 무늬가 없다는 기록도, 남은 조커의 단서도 보이지 않는다", () => {
    const scenes = [
      sceneOf(E.share),
      ...QUIZZES.filter((q) => q.data.asked.kind === "share").map(
        (q) => q.data.scene,
      ),
    ];
    for (const scene of scenes) {
      const all = candidatesOf(scene);
      const { unseen, voids } = layoutOf(scene);
      expect(voids.filter((v) => all.includes(v.seat))).toEqual([]);
      if (unseen.includes("JK"))
        expect(jokerDenials(scene).filter((d) => all.includes(d.seat))).toEqual(
          [],
        );
    }
  });

  it("조커콜 문제의 풀이는 남은 사람마다 왜 남는지 말한다", () => {
    const q = QUIZZES.find((x) => x.data.concept === "answer");
    const text = q?.step.explain ?? "";
    expect(text).toContain("지호는 조커콜을 외친 사람이라");
    expect(text).toContain("민준은 아직 내지 않아서");
  });

  it("조커콜을 당해 낸 조커는 낼 수 있어서가 아니라 내야 해서 낸 것으로 풀이한다", () => {
    const q = QUIZZES.find((x) => x.data.concept === "free");
    expect(q?.step.explain).toContain("서연은 조커만 낼 수 있었어요");
  });

  it("설명·물음·풀이는 해요체 마침표 문장이고, 한 쪽은 다섯 문단까지다", () => {
    const texts = lessonTexts(LESSON ? [LESSON] : []).slice(1);
    expect(toneProblems(texts)).toEqual([]);
    for (const s of STEPS)
      if (s.kind === "explain") expect(s.body.length).toBeLessThanOrEqual(5);
  });

  it("풀이는 정답을 말하고, 딱 떨어지는 값에는 「약」을 붙이지 않는다", () => {
    for (const q of QUIZZES) {
      const { asked } = q.data;
      const text = q.step.explain;
      if (asked.kind === "share")
        expect(text, q.name).toContain(
          about(q.data.values[q.step.answer] as number),
        );
      if (asked.kind === "who" && right(q) !== "나")
        expect(text, q.name).toMatch(
          new RegExp(`프렌드일 수 있는 사람은 ${right(q)}(?:이에요|예요)\\.$`),
        );
      if (asked.kind === "sure")
        expect(text, q.name).toContain(
          right(q).replace("아직 알 수 없어요", "알 수 없어요"),
        );
    }
  });
});
