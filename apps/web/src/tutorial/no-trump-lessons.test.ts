// 마이티 고급 3 「노기루다·노프렌드·런」(no-trump-lessons.ts). 다섯 손을 보이는 문제의 정답과 풀이는 끝까지 읽어(end-scenes-suite.ts),
// 돈을 묻는 문제의 정답은 엔진의 점수 셈으로 다시 구한다.
import {
  type Card,
  isJoker,
  mightyOf,
  presetRules,
  rankPower,
  type Suit,
  suitOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { shownMoney } from "@/game/shown-money";
import { cardLabel } from "@/game/terms";
import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders, slotFaults } from "./answer-slots";
import { dealtHand } from "./bid-cells-suite";
import {
  type AnsweredScene,
  CARD,
  cardsIn,
  checkCards,
  countTaken,
  expectBestLines,
  expectDealt,
  expectOneAnswer,
  followExample,
  followTurns,
  goalOf,
  moveKey,
  PEOPLE_RE,
  sceneState,
  seatOf,
  winningSeat,
} from "./end-scenes-suite";
import { sureWins } from "./endgame-ideas-suite";
import { exampleRecord, playedOut } from "./endgame-lessons";
import {
  EndReader,
  type EndState,
  type Move,
  movesOf,
  playMove,
} from "./endgame-solver-suite";
import { LESSONS } from "./lessons";
import { ME, RECORD_RULES, replayGame } from "./mighty-record";
import {
  NO_TRUMP_EXAMPLES,
  NO_TRUMP_MIXED,
  type NoTrumpConcept,
} from "./no-trump-boards";
import { BID_HANDS, type BidHandId } from "./no-trump-hands";
import HANDS_RECORD_A from "./no-trump-hands-a.json";
import HANDS_RECORD_B from "./no-trump-hands-b.json";
import { NEARBY, type NearbyId, NO_TRUMP_HANDS } from "./no-trump-hands-suite";
import {
  aloneInSuit,
  canRun,
  NO_TRUMP_WRONG_IDEAS,
  noTrumpBlindMoves,
} from "./no-trump-ideas-suite";
import {
  bidOptions,
  CLOSE_WINS,
  DEALS,
  type Deal,
  NO_TRUMP_BID_DATA,
  NO_TRUMP_DATA,
  NO_TRUMP_LESSON_ID,
  NO_TRUMP_MEASURED,
  NO_TRUMP_MONEY_DATA,
} from "./no-trump-lessons";
import PAIRS_A from "./no-trump-pairs-a.json";
import PAIRS_B from "./no-trump-pairs-b.json";
import {
  noTrumpHandsSourceCount,
  noTrumpHandsSourceHash,
  noTrumpPairsSourceCount,
  noTrumpPairsSourceHash,
} from "./no-trump-pairs-hash-suite";
import {
  type FreeCount,
  type FreeKind,
  moneyStats,
  NO_TRUMP_IDS,
  NO_TRUMP_PAIRS,
  type NoTrumpId,
  type NoTrumpPair,
  nextFriend,
  richerSide,
  type SkillSide,
  type SkillTable,
  shapeOf,
} from "./no-trump-pairs-suite";
import { answerSpreadFaults, optionShortcutFaults } from "./option-shortcuts";
import { mightyIn } from "./power-ideas-suite";
import { dealPays, moneyAnswer } from "./rule-answers-suite";

const CURRICULUM = Object.values(
  import.meta.glob<string>("../../../../docs/60-curriculum-mighty.md", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
).join("\n");
const LESSON = LESSONS.find((l) => l.id === NO_TRUMP_LESSON_ID);
const STEPS = LESSON?.steps ?? [];
const PAGES = Object.keys(NO_TRUMP_EXAMPLES) as NoTrumpConcept[];

const QUIZZES = STEPS.flatMap((s, i) => {
  const data = NO_TRUMP_DATA.get(s);
  if (s.kind !== "quiz" || !data) return [];
  const { problem, page } = data;
  const state = sceneState(problem);
  return [
    { problem, page, state, name: `${i + 1}쪽 ${page} ${problem.answer}` },
  ];
});
const EACH = QUIZZES.map((q) => [q.name, q] as const);
/** 판마다 [이름, 그 판이 보이는 개념, 판] */
const SCENES: (readonly [string, NoTrumpConcept, AnsweredScene])[] = [
  ...QUIZZES.map((q) => [q.name, q.problem.concept, q.problem] as const),
  ...PAGES.map((p) => [`설명 ${p}`, p, NO_TRUMP_EXAMPLES[p]] as const),
];
const MONEY = STEPS.flatMap((s) => {
  const data = NO_TRUMP_MONEY_DATA.get(s);
  return s.kind === "quiz" && data ? [[data.payer, s, data] as const] : [];
});

interface PairsRecord {
  source: string;
  free: { counts: Record<FreeKind, FreeCount> };
  skill: SkillTable;
  pairs: Record<NoTrumpId, NoTrumpPair[]>;
}
interface HandsRecord {
  source: string;
  hands: Record<BidHandId, NoTrumpPair[]>;
  nearby: Record<NearbyId, NoTrumpPair[]>;
}

/** 수순 글의 카드를 낸 차례로 */
const movesIn = (line: string) => line.split(" ").filter((c) => c !== "/");

/** 기루다가 아닌 카드 가운데 숫자가 가장 낮은 것들. 기루다뿐이면 그 가운데서 고른다 */
function lowest(s: EndState): Move[] {
  const all = movesOf(s);
  const plain = all.filter((m) => suitOf(m.card) !== s.kiruda);
  const moves = plain.length > 0 ? plain : all;
  const low = Math.min(...moves.map((m) => rankPower(m.card)));
  return moves.filter((m) => rankPower(m.card) === low);
}

/** 모든 설명 쪽 글 */
const TOLD = STEPS.flatMap((s) => (s.kind === "explain" ? s.body : [])).join(
  "\n",
);

/** 그 주제의 설명 쪽 글 */
function bodyOf(page: NoTrumpConcept): string[] {
  const record = JSON.stringify(exampleRecord(NO_TRUMP_EXAMPLES[page], true));
  const at = STEPS.find(
    (s) => s.kind === "explain" && JSON.stringify(s.record) === record,
  );
  if (at?.kind !== "explain") throw new Error(`설명 쪽이 없다: ${page}`);
  return at.body;
}

describe("다섯 손을 보이는 문제의 정답", () => {
  it.each(SCENES)(
    "%s: 내 차례이고, 공약(런)을 지키거나 막는 카드는 하나뿐이며 그것이 답이다",
    (_n, _c, scene) => expectOneAnswer(scene),
  );

  it.each(SCENES)(
    "%s: 풀이에 적은 수순은 첫 카드 뒤로 모두가 자기 편에 가장 좋은 카드만 낸다",
    (_n, _c, scene) => expectBestLines(scene),
  );

  it.each(SCENES)(
    "%s: 나눠 준 패부터 선거·바닥 카드·프렌드·낸 카드까지 엔진으로 두어 나오는 판이다",
    (_n, _c, scene) => expectDealt(scene),
  );
});

describe("쪽이 말하는 자리와 판이 같다", () => {
  /** 답대로 둔 뒤 이 턴부터 턴마다 이긴 사람 */
  const winners = (scene: AnsweredScene) =>
    playedOut(scene.game, scene.lines[scene.answer] as string)
      .round.tricks.slice(sceneState(scene).trickIndex)
      .map((t) => t.winner);

  it.each(SCENES)("%s", (_n, concept, scene) => {
    const s = sceneState(scene);
    const ours = (seat?: number) => s.ruling[seat as number] === s.ruling[ME];
    const mine = s.hands[ME] ?? [];
    const answer = mine.find((c) => c === scene.answer);
    if (!answer) throw new Error("정답이 내 손에 없다");
    const { declarer } = replayGame(scene.game).round;
    expect(s.kiruda === "NT").toBe(!scene.run);
    switch (concept) {
      // 다른 사람에게 없는 무늬라서 이긴다
      case "long":
        expect(aloneInSuit(s, answer)).toBe(true);
        expect(winners(scene)[0]).toBe(ME);
        break;
      // 이길 수 있는데 지고, 그다음 턴에 내가 선을 되찾아 마지막 턴도 우리 편이 이긴다
      case "back":
        expect(sureWins(s).length).toBeGreaterThan(0);
        expect(ours(winners(scene)[0])).toBe(false);
        expect(winners(scene)[1]).toBe(ME);
        expect(ours(winners(scene)[2])).toBe(true);
        break;
      // 주공에게 없는 무늬로 같은 야당이 이기고, 나는 꼭 이길 카드가 없다
      case "away":
        expect(s.ruling[ME]).toBe(false);
        expect(sureWins(s)).toEqual([]);
        expect(
          s.hands[declarer as number]?.filter(
            (c) => !isJoker(c) && suitOf(c) === suitOf(answer),
          ),
        ).toEqual([]);
        expect(ours(winners(scene)[0])).toBe(true);
        break;
      case "run":
        expect(s.ruling[ME]).toBe(true);
        break;
      case "stop":
        expect(s.ruling[ME]).toBe(false);
        break;
    }
  });

  it("런을 다투는 판은 지금까지 나온 점수 카드를 모두 여당이 얻었고, 어느 카드를 내도 공약은 지킨다", () => {
    const runs = SCENES.filter(([, , s]) => s.run);
    expect(runs.length).toBeGreaterThan(0);
    for (const [name, , scene] of runs) {
      const s = sceneState(scene);
      expect(canRun(s), name).toBe(true);
      expect(goalOf(scene)).toBe(20);
      const goal = replayGame(scene.game).round.goal?.score as number;
      for (const { value } of new EndReader().values(s))
        expect(value, name).toBeGreaterThanOrEqual(goal);
    }
  });

  it("설명이 지금 이기고 있다고 말하는 사람이 이기고 있다", () => {
    let seen = 0;
    for (const page of PAGES) {
      const s = sceneState(NO_TRUMP_EXAMPLES[page]);
      const text = bodyOf(page).join(" ");
      const says = new RegExp(
        `(${PEOPLE_RE})[이가] (${CARD}|마이티)(?:으로|로) 이기고 있`,
        "g",
      );
      for (const [, who] of text.matchAll(says)) {
        expect(winningSeat(s), text).toBe(seatOf(who as string));
        seen++;
      }
    }
    expect(seen).toBeGreaterThanOrEqual(2);
  });

  it("「○는 나에게만 남았다」, 「○가 없다」는 말은 그 판의 손과 같다", () => {
    let seen = 0;
    const texts: [string, AnsweredScene, string][] = [
      ...PAGES.map((p): [string, AnsweredScene, string] => [
        bodyOf(p)[2] as string,
        NO_TRUMP_EXAMPLES[p],
        "",
      ]),
      ...QUIZZES.flatMap(({ problem }) =>
        Object.entries(problem.why).map(
          ([move, why]): [string, AnsweredScene, string] => [
            why,
            problem,
            move,
          ],
        ),
      ),
    ];
    for (const [text, scene] of texts) {
      const s = sceneState(scene);
      const { declarer } = replayGame(scene.game).round;
      const holders = (symbol: string) => {
        const suit = suitOf(cardsIn(`${symbol}2`)[0] as never);
        return s.hands.flatMap((h, seat) =>
          h.some((c) => !isJoker(c) && suitOf(c) === suit) ? [seat] : [],
        );
      };
      for (const [, symbol] of text.matchAll(/([♠♥◆♣])[는은] 주공에게 없/g)) {
        expect(holders(symbol as string), text).not.toContain(declarer);
        seen++;
      }
      // 「이제」가 붙으면 이 턴이 끝난 뒤의 이야기다(아래 시험)
      for (const [, symbol] of text.matchAll(
        /(?<!이제 )([♠♥◆♣])[는은] 나에게만 남/g,
      )) {
        expect(holders(symbol as string), text).toEqual([ME]);
        seen++;
      }
    }
    expect(seen).toBeGreaterThanOrEqual(5);
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르는 풀이는 정답을 고르지 못하고, 다른 개념 하나만 모르는 풀이는 정답만 고른다",
    (_n, { problem, state }) => {
      for (const c of PAGES) {
        const picks = noTrumpBlindMoves(c, state).map(moveKey);
        if (c !== problem.concept) expect(picks, c).toEqual([problem.answer]);
        // 공약만 보면 어느 카드나 같아서 고르지 못한다
        else if (problem.run)
          expect(picks, c).toHaveLength(Object.keys(problem.lines).length);
        else expect(picks, c).not.toContain(problem.answer);
      }
    },
  );

  it.each(EACH)("%s: 틀린 보기마다 이름 붙은 틀린 생각이 있다", (_n, q) => {
    const named = new Set(
      Object.values(NO_TRUMP_WRONG_IDEAS).flatMap((idea) =>
        idea(q.state).map(moveKey),
      ),
    );
    for (const move of Object.keys(q.problem.lines))
      if (move !== q.problem.answer) expect(named).toContain(move);
  });

  it("틀린 생각이나 외운 답 하나로 묶음의 3분의 2 넘게 맞히지 못한다", () => {
    const ideas: Record<string, (s: EndState) => Move[]> = {
      ...NO_TRUMP_WRONG_IDEAS,
      "점수 카드가 아닌 카드를 낸다": (s) =>
        movesOf(s).filter((m) => !/[AKQJ]|10/.test(m.card)),
      "마이티는 늘 아낀다": (s) =>
        movesOf(s).filter((m) => m.card !== mightyIn(s)),
      "기루다를 빼고 가장 낮은 카드를 낸다": lowest,
      "낮은 카드를 내고, 같으면 보기에 혼자인 무늬를 낸다": (s) => {
        const low = lowest(s);
        const lone = low.filter(
          (m) =>
            movesOf(s).filter((x) => suitOf(x.card) === suitOf(m.card))
              .length === 1,
        );
        return lone.length > 0 ? lone : low;
      },
    };
    const mixed = QUIZZES.filter((q) => q.page === "mixed");
    for (const [name, idea] of Object.entries(ideas))
      for (const [part, quizzes] of [
        ["전체", QUIZZES],
        ["섞인 문제", mixed],
      ] as const) {
        const hits = quizzes.reduce((sum, q) => {
          const picks = idea(q.state).map(moveKey);
          return (
            sum + (picks.includes(q.problem.answer) ? 1 / picks.length : 0)
          );
        }, 0);
        expect(hits, `${part}: ${name}`).toBeLessThanOrEqual(
          quizzes.length * (2 / 3),
        );
      }
  });

  it("마이티가 보기에 있는 문제에는 마이티를 아낄 판과 지금 낼 판이 모두 있다", () => {
    const answers = QUIZZES.flatMap(({ problem, state }) => {
      const mighty = mightyIn(state);
      return mighty && mighty in problem.lines
        ? [problem.answer === mighty]
        : [];
    });
    expect(new Set(answers)).toEqual(new Set([true, false]));
  });

  it("섞인 문제는 설명 한 쪽 뒤에 이어 나오고, 쓰는 개념이 서로 다르며, 그 쪽은 어느 방법인지 말하지 않는다", () => {
    const at = STEPS.flatMap((s, i) =>
      NO_TRUMP_DATA.get(s)?.page === "mixed" ? i : [],
    );
    const first = at[0] as number;
    expect(at).toEqual(at.map((_, i) => first + i));
    expect(NO_TRUMP_MIXED.map((p) => p.concept).sort()).toEqual(
      [...PAGES].sort(),
    );
    const intro = STEPS[first - 1];
    if (intro?.kind !== "explain") throw new Error("섞인 문제 앞 설명이 없다");
    expect(intro.body.join(" ")).toContain("이어지는 다섯 문제는");
    expect(at).toHaveLength(5);
    expect(intro.body.join(" ")).not.toMatch(/남기|버리|되찾|♠|♥|◆|♣/);
    for (const c of PAGES)
      expect(
        QUIZZES.some((q) => q.problem.concept === c && q.page !== "mixed"),
        c,
      ).toBe(true);
  });
});

describe("돈이 커지는 판을 고르는 문제", () => {
  /** 세 판이 모두 같은 장수를 얻은 경우 */
  const same = (n: number): Record<Deal, number> => ({
    usual: n,
    alone: n,
    noTrump: n,
  });

  it("야당이 내는 돈과 주공이 내는 돈을 모두 묻고 답이 서로 다르다", () => {
    expect(MONEY.map(([payer]) => payer)).toEqual(["야당 한 사람", "주공"]);
    expect(new Set(MONEY.map(([, , p]) => p.right)).size).toBe(MONEY.length);
  });

  it.each(MONEY)(
    "%s이 돈을 가장 많이 내는 판은 엔진이 셈한 것과 같다",
    (_n, quiz, data) => {
      expect(moneyAnswer(data)).toEqual([data.right]);
      expect(quiz.options[quiz.answer]).toContain(DEALS[data.right]);
      // 장수가 판마다 다르면 보기에 그 판의 장수가 적혀 있다
      if (new Set(Object.values(data.points)).size > 1)
        for (const [deal, name] of Object.entries(DEALS))
          expect(quiz.options).toContain(
            `${name}, ${data.points[deal as Deal]}장`,
          );
    },
  );

  it("주공이 내는 돈 문제의 오답은 모자란 장수만 보거나, 져도 노기루다가 2배인 줄 알 때 나온다", () => {
    const data = MONEY[1]?.[2];
    if (!data) throw new Error("돈 문제가 없다");
    const most = (value: (d: Deal) => number) => {
      const all = Object.keys(DEALS) as Deal[];
      const top = Math.max(...all.map(value));
      return all.filter((d) => value(d) === top);
    };
    const paid = (d: Deal) => -dealPays(data, d);
    const times = (d: Deal) => (d === "noTrump" ? 2 : 1);
    expect(most((d) => data.goal - data.points[d])).toEqual(["usual"]);
    expect(most((d) => Math.abs(paid(d)) * times(d))).toEqual(["noTrump"]);
    const [usual, alone, noTrump] = (["usual", "alone", "noTrump"] as const)
      .map(paid)
      .map(Math.abs);
    const short = (d: Deal) => data.goal - data.points[d];
    for (const text of [
      `${short("alone")} × 4 = ${alone}점`,
      `${short("usual")} × 2 = ${usual}점`,
      `${short("noTrump")} × 2 = ${noTrump}점`,
    ])
      expect(data.explain).toContain(text);
  });

  it("설명과 풀이가 말하는 배수는 엔진의 점수 셈과 같다", () => {
    const [foe, asked] = MONEY.map(([, , p]) => p);
    if (!foe || !asked) throw new Error("돈 문제가 없다");
    const declarer = { ...asked, points: same(13) };
    const pays = (p: typeof foe, deals: Deal[]) =>
      deals.map((d) => dealPays(p, d));
    const all: Deal[] = ["usual", "alone", "noTrump"];
    // 이긴 판에서 야당 한 사람이 내는 돈은 노기루다만 2배, 진 판의 주공은 노프렌드만 2배(두 사람 몫 → 네 사람 몫)
    const [each] = pays(foe, ["usual"]) as [number];
    expect(pays(foe, all)).toEqual([each, each, each * 2]);
    const [two] = pays(declarer, ["usual"]) as [number];
    expect(pays(declarer, all)).toEqual([two, two * 2, two]);
    // 주공이 내는 돈은 야당 한 사람 몫의 몇 배인가
    const share = (deal: Deal) =>
      dealPays(declarer, deal) /
      dealPays({ ...declarer, payer: "야당 한 사람" }, deal);
    const people = ["", "한", "두", "세", "네"];
    const usual = people[Math.abs(share("usual"))];
    const alone = people[Math.abs(share("alone"))];
    for (const text of [
      `프렌드가 있으면 주공은 야당 ${usual} 사람 몫을 받거나 내요. 혼자 하면 ${alone} 사람 몫을 받거나 내요.`,
      "노기루다와 런은 이겼을 때 2배예요.",
      "야당 한 사람이 내는 돈이 2배가 돼요. 런은 공약이 20이 아니어도 돼요. 졌을 때는 노기루다도 2배가 아니에요.",
      "점수 카드 20장을 모두 가져오는 **런**",
      `노기루다나 런으로 이기면 2배예요. 노프렌드는 이겨도 져도 주공이 ${alone} 사람 몫을 받거나 내요.`,
    ])
      expect(TOLD).toContain(text);
    expect(foe.explain).toContain("야당 한 사람이 내는 돈이 2배가 돼요");
    expect(declarer.explain).toContain(
      `두 판의 주공은 ${usual} 사람 몫을 내요`,
    );
    expect(declarer.explain).toContain(`${alone} 사람 몫을 혼자 내요`);
    // 런은 공약이 20이 아니어도 2배다: 한 장마다 똑같이 늘던 돈이 20장에서만 그 2배가 된다. 노기루다면 여기에 다시 2배다
    const won = (points: number, deal: Deal = "usual") =>
      dealPays({ ...foe, points: same(points) }, deal);
    const step = won(19) - won(18);
    expect(won(18) - won(17)).toBe(step);
    expect(won(20)).toBe(2 * (won(19) + step));
    const both = won(20, "noTrump") / (won(19) + step);
    expect(TOLD).toContain(
      `노기루다로 런까지 하면 2배가 두 번 겹쳐서 ${both}배예요.`,
    );
  });

  it("다른 방의 2배를 말한 쪽은 표준 규칙에서 꺼져 있고, 켜면 말한 대로 커진다", () => {
    const standard = presetRules("standard5");
    expect(standard.doubleForNoFriend).toBe(false);
    expect(standard.doubleForReverseRun).toBe(false);
    const won = MONEY[0]?.[2];
    const lost = MONEY[1]?.[2];
    if (!won || !lost) throw new Error("돈 문제가 없다");
    const alone = { ...standard, doubleForNoFriend: true };
    expect(dealPays(won, "alone", alone)).toBe(2 * dealPays(won, "alone"));
    // 주공이 받는 돈은 네 사람 몫의 2배라, 프렌드가 있을 때(두 사람 몫)의 4배다
    const times =
      (4 * dealPays(won, "alone", alone)) / (2 * dealPays(won, "usual"));
    expect(TOLD).toContain(`프렌드가 있을 때의 ${times}배를 받아요`);
    expect(TOLD).toContain("표준 규칙에서는 꺼져 있어요");
    // 백런은 야당이 많이 가져간 판에만 붙는다
    const back = { ...standard, doubleForReverseRun: true };
    const few = { ...lost, points: same(3) };
    expect(dealPays(few, "usual", back)).toBe(2 * dealPays(few, "usual"));
    expect(dealPays(lost, "usual", back)).toBe(dealPays(lost, "usual"));
  });
});

describe("무엇을 부를까", () => {
  const [A, B] = [PAIRS_A, PAIRS_B] as unknown as [PairsRecord, PairsRecord];
  const [HANDS_A, HANDS_B] = [HANDS_RECORD_A, HANDS_RECORD_B] as unknown as [
    HandsRecord,
    HandsRecord,
  ];
  const both = (id: NoTrumpId) => [...A.pairs[id], ...B.pairs[id]];
  const BIDS = STEPS.flatMap((s) => {
    const problem = NO_TRUMP_BID_DATA.get(s);
    return s.kind === "quiz" && problem
      ? [[problem.hand, problem, s] as const]
      : [];
  });
  const page = (title: string) => {
    const step = STEPS.find((s) => s.kind === "explain" && s.title === title);
    if (step?.kind !== "explain") throw new Error(`설명 쪽이 없다: ${title}`);
    return { text: step.body.join("\n"), table: step.table };
  };
  const FLAT = page("노기루다가 나았던 패");
  const LONG = page("긴 무늬는 기루다로");
  const LONG_BACK = page("되찾아 올 카드가 여럿일 때");
  const ALONE = page("노프렌드가 드문 까닭");
  /** 뒤 갈래의 돈이 더 많았던 판 */
  const backRicher = (pairs: readonly NoTrumpPair[]) =>
    pairs.filter((p) => p[4] > p[3]).length;
  const frontRicher = (pairs: readonly NoTrumpPair[]) =>
    pairs.filter((p) => p[3] > p[4]).length;

  it("기록은 지금 소스 지문으로 만든 것이다(다르면 no-trump-pairs·no-trump-hands.strength.ts를 GROUP=a·b와 UPDATE=1로 다시 돌린다. 본 재기의 수가 그대로면 restamp.strength.ts)", () => {
    expect(noTrumpPairsSourceCount()).toBeGreaterThan(30);
    expect(noTrumpHandsSourceCount()).toBe(2);
    for (const record of [A, B]) {
      expect(record.source).toBe(noTrumpPairsSourceHash());
      expect(Object.keys(record.pairs)).toEqual(NO_TRUMP_IDS);
      for (const pairs of Object.values(record.pairs))
        expect(pairs).toHaveLength(NO_TRUMP_PAIRS.rounds);
    }
    for (const record of [HANDS_A, HANDS_B]) {
      expect(record.source).toBe(noTrumpHandsSourceHash());
      expect(Object.keys(record.hands)).toEqual(Object.keys(BID_HANDS));
      expect(Object.keys(record.nearby)).toEqual(Object.keys(NEARBY));
      for (const pairs of [
        ...Object.values(record.hands),
        ...Object.values(record.nearby),
      ])
        expect(pairs).toHaveLength(NO_TRUMP_HANDS.rounds);
    }
  });

  it("표에 쓴 이긴 판·런·돈은 기록을 센 것과 같다", () => {
    for (const [id, said] of Object.entries(NO_TRUMP_MEASURED)) {
      const { front, back } = moneyStats(both(id as NoTrumpId));
      for (const [arm, { won, runs, money }] of [
        [said.front, front],
        [said.back, back],
      ] as const)
        expect(arm, id).toEqual({
          won,
          runs,
          money: Math.round(shownMoney(money)),
        });
    }
    const row = (
      name: string,
      { won, runs, money }: { won: number; runs: number; money: number },
    ) => [
      name.replace("장 ", "장\xa0"),
      `${won}`,
      `${runs}`,
      money > 0 ? `+${money}` : `−${-money}`,
    ];
    const m = NO_TRUMP_MEASURED;
    expect(FLAT.table?.rows).toEqual([
      row("노기루다", m.flatHigh.front),
      row("기루다", m.flatHigh.back),
    ]);
    expect(LONG.table?.rows).toEqual([
      row("노기루다", m.longAlone.front),
      row("기루다", m.longAlone.back),
    ]);
    expect(LONG_BACK.table?.rows).toEqual([
      row("노기루다", m.longBack.front),
      row("기루다", m.longBack.back),
    ]);
    expect(ALONE.table?.rows).toEqual([
      row("6장 이상, 없음", m.friendLong.front),
      row("6장 이상, 있음", m.friendLong.back),
      row("5장 이하, 없음", m.friendShort.front),
      row("5장 이하, 있음", m.friendShort.back),
    ]);
    for (const { table } of [FLAT, LONG, LONG_BACK, ALONE])
      expect(table?.caption).toContain(
        `공약 13으로 ${2 * NO_TRUMP_PAIRS.rounds}판씩`,
      );
  });

  it("어느 쪽 돈이 더 많았다는 말은 두 묶음이 모두 뚜렷한 자리에만 쓴다. 공약 15는 뚜렷하지 않아 말하지 않는다", () => {
    const side = (id: NoTrumpId) => richerSide(A.pairs[id], B.pairs[id]);
    expect(side("flatHigh")).toBe("front");
    for (const id of ["longAlone", "friendLong", "friendShort"] as const)
      expect(side(id), id).toBe("back");
    expect(side("longBack")).toBeNull();
    expect(side("longBack15")).toBeNull();
    // 글이 말하는 쪽도 그렇다
    expect(FLAT.text).toContain(
      "다섯 장 이상이고 가장 많은 무늬도 네 장 이하인 패는, 노기루다로 했을 때 주공의 돈이 평균 더 많았어요.",
    );
    expect(LONG.text).toContain(
      "긴 무늬를 기루다로 했을 때 주공의 돈이 평균 더 많았어요.",
    );
    // 되찾아 올 카드가 여럿이면 두 묶음 모두 기루다가 많지만 한 묶음의 차이가 기준에 못 미친다
    expect(LONG_BACK.text).toContain(
      `**어느 쪽이 나은지는 뚜렷하지 않았어요.** ${NO_TRUMP_PAIRS.rounds}판씩 두 번 비교했더니 두 번 모두 기루다 쪽의 돈이 더 많았어요. 하지만 판마다 돈이 크게 달라서, 한 번은 우연히 생길 수도 있는 차이였어요.`,
    );
    const longBack = [A, B].map((r) => moneyStats(r.pairs.longBack));
    for (const { diff } of longBack) expect(diff).toBeLessThan(0);
    expect(
      longBack.filter(({ diff, se }) => Math.abs(diff) > 3 * se),
    ).toHaveLength(1);
    expect(ALONE.text).toContain(
      "프렌드를 불렀을 때 주공의 돈이 평균 더 많았어요.",
    );
    for (const said of [
      "공약 13으로 둔 판의 평균이에요.",
      "**노기루다는** A·K·조커를 모두 더해 다섯 장 이상이고 가장 많은 무늬도 네 장 이하일 때 나았어요. ♠ 말고 다른 무늬가 A와 K까지 여섯 장 이상이고 선을 되찾아 올 카드가 한 장 이하면, 그 무늬를 기루다로 하는 쪽이 나았어요. 되찾아 올 카드가 두 장 이상이면 어느 쪽이 나은지 뚜렷하지 않았어요.",
      "**프렌드는** 마이티·조커·기루다 A를 모두 쥐었을 때도 부르는 쪽이 나았어요.",
    ])
      expect(page("정리: 무엇을 부를까").text).toContain(said);
    // 이웃 패 둘에서 노기루다가 낫다고 말할 수 없다
    expect(FLAT.text).toContain(
      "노기루다가 낫다는 뚜렷한 결과는 없었어요. 그런 패는 「공약 어림하기」에서 배운 대로",
    );
    for (const id of ["flatSome", "five"] as const)
      expect(richerSide(HANDS_A.nearby[id], HANDS_B.nearby[id])).not.toBe(
        "front",
      );
    for (const { text, table } of [FLAT, LONG, LONG_BACK, ALONE])
      expect(`${text} ${table?.caption} ${table?.note}`).not.toContain(
        "공약 15",
      );
  });

  it("설명이 말하는 까닭과 드문 정도는 기록과 같다", () => {
    const m = NO_TRUMP_MEASURED;
    const n = 2 * NO_TRUMP_PAIRS.rounds;
    for (const [text, said] of [
      [FLAT.text, "이긴 판은 조금 적었지만"],
      [LONG_BACK.text, "노기루다로도 대부분 이겼어요"],
      [LONG_BACK.text, "절반이 런이었고"],
      [LONG.text, "되찾기 어려워서 진 판이 많았어요"],
      [ALONE.text, "이긴 판과 런이 모두 줄었어요"],
    ] as const)
      expect(text).toContain(said);
    // 「이긴 판은 조금 적었지만」
    expect(m.flatHigh.front.won).toBeLessThan(m.flatHigh.back.won);
    expect(m.flatHigh.back.won - m.flatHigh.front.won).toBeLessThan(n * 0.05);
    // 「노기루다로도 대부분 이겼어요」, 「절반이 런이었고」, 되찾을 카드가 한 장 이하면 「진 판이 많았어요」
    expect(m.longBack.front.won / n).toBeGreaterThan(0.8);
    expect(m.longBack.back.runs / n).toBeCloseTo(0.5, 1);
    expect(m.longAlone.front.won / n).toBeLessThan(0.6);
    for (const id of ["friendLong", "friendShort"] as const) {
      expect(m[id].front.won).toBeLessThan(m[id].back.won);
      expect(m[id].front.runs).toBeLessThan(m[id].back.runs);
    }
    // 맞는 패 하나가 나올 때까지 본 패의 수
    const every = (id: NoTrumpId) =>
      (["a", "b"] as const)
        .map(
          (g, i) =>
            ([A, B][i]?.pairs[id].at(-1)?.[0] as number) -
            NO_TRUMP_PAIRS.firstSeed[g] +
            1,
        )
        .reduce((a, b) => a + b, 0) / n;
    expect(FLAT.text).toContain("150번에 한 번쯤");
    expect(every("flatHigh")).toBeGreaterThan(140);
    expect(every("flatHigh")).toBeLessThan(165);
    // 긴 무늬는 「대부분 선을 되찾을 카드가 한 장 이하」
    expect(every("longBack")).toBeGreaterThan(20 * every("longAlone"));
    // 고수끼리 선거부터 둔 판
    const free = [A, B].map((r) => r.free.counts);
    const total = (kinds: FreeKind[]) =>
      free.flatMap((c) => kinds.map((k) => c[k][0])).reduce((a, b) => a + b, 0);
    expect(ALONE.text).toContain(
      `선거부터 둔 ${(2 * NO_TRUMP_PAIRS.free).toLocaleString("ko-KR")}판에서도 노프렌드는 ${total(["노프렌드", "둘 다"])}판뿐`,
    );
    // 잴 때 프렌드로 부른 카드
    expect(ALONE.text).toContain(
      "프렌드로는 기루다 K를 불렀어요. 기루다 K가 이미 나에게 있으면 다른 무늬의 A를 불렀어요.",
    );
    const strong: Card[] = ["SA", "JK", "HA"];
    expect(nextFriend("H", strong)).toBe("HK");
    expect(nextFriend("H", [...strong, "HK"])).toBe("DA");
  });

  it("표 아래 줄은 반대로 나온 판의 수를 말하고, 해요체 마침표 문장이다", () => {
    const pages = [FLAT, LONG, LONG_BACK, ALONE];
    const notes = pages.map((p) => p.table?.note ?? "");
    expect(notes[0]).toContain(
      `${2 * NO_TRUMP_PAIRS.rounds}판 가운데 ${backRicher(both("flatHigh"))}판은 기루다로`,
    );
    for (const note of notes.slice(1, 3))
      expect(note).toContain("세 판에 한 판쯤은 노기루다로");
    for (const id of ["longBack", "longAlone"] as const)
      expect(frontRicher(both(id)) / both(id).length).toBeCloseTo(1 / 3, 1);
    expect(notes[3]).toContain(
      `${2 * NO_TRUMP_PAIRS.rounds}판 가운데 ${frontRicher(both("friendLong"))}판이 혼자`,
    );
    for (const note of notes) expect(note).toContain("패마다 다를 수 있어요.");
    const captions = pages.map((p) => p.table?.caption ?? "");
    expect(toneProblems([...notes, ...captions])).toEqual([]);
  });

  it("긴 무늬에 A·K·조커가 다섯 장 이상인 판만 보면 어느 쪽도 뚜렷하지 않다(문서)", () => {
    const high = ({ pairs }: PairsRecord) =>
      [...pairs.longBack, ...pairs.longAlone].filter(
        ([seed]) => shapeOf(dealtHand(seed).hand).high >= 5,
      );
    const { n, diff, se } = moneyStats([...high(A), ...high(B)]);
    expect(Math.abs(diff)).toBeLessThan(3 * se);
    expect(CURRICULUM).toContain(
      `다섯 장 이상인 ${n}판은 −${(-diff).toFixed(2)} ± ${se.toFixed(2)}로`,
    );
  });

  it("커리큘럼 문서에 적은 드문 정도와 고수가 잃은 점수 카드는 기록과 같다", () => {
    const seen = (["a", "b"] as const)
      .map(
        (g, i) =>
          ([A, B][i]?.pairs.longBack.at(-1)?.[0] as number) -
          NO_TRUMP_PAIRS.firstSeed[g] +
          1,
      )
      .reduce((x, y) => x + y, 0);
    const every = Math.round(seen / (2 * NO_TRUMP_PAIRS.rounds) / 50) * 50;
    expect(CURRICULUM).toContain(
      `셋째 줄이 약 ${every.toLocaleString("ko-KR")}번에 한 번`,
    );
    const lost = (kiruda: "기루다" | "노기루다", side: SkillSide) => {
      const [x, y] = [A.skill[kiruda][side], B.skill[kiruda][side]];
      return ((x[2] + y[2]) / (x[0] + y[0])).toFixed(3);
    };
    const said = (["여당", "야당"] as const).map(
      (side) =>
        `${side} ${lost("기루다", side)}장 대 ${lost("노기루다", side)}장`,
    );
    expect(CURRICULUM).toContain(`(${said.join(", ")})`);
  });

  it.each(BIDS)(
    "%s: 네 보기 가운데 두 묶음에서 모두 뚜렷한 기록과 맞는 것은 답 하나뿐이고, 풀이의 말은 기록과 같다",
    (id, problem, step) => {
      const [a, b] = [HANDS_A.hands[id], HANDS_B.hands[id]];
      const side = richerSide(a, b);
      if (!side) throw new Error("두 묶음에서 뚜렷하지 않은 패다");
      const stats = moneyStats([...a, ...b]);
      const other = side === "front" ? "back" : "front";
      const more = stats[side].won - stats[other].won;
      // 비슷하지도, 훨씬 많지도 않은 어중간한 차이면 문제로 내지 않는다
      const how =
        Math.abs(more) <= CLOSE_WINS
          ? "Close"
          : more >= 3 * CLOSE_WINS
            ? "More"
            : null;
      expect(`${side}${how}`).toBe(problem.right);
      const options = bidOptions(problem);
      expect(step.options[step.answer]).toBe(options[problem.right]);
      expect([...step.options].sort()).toEqual(Object.values(options).sort());
      expect([...(step.cards ?? [])].sort()).toEqual(
        [...BID_HANDS[id].cards].sort(),
      );
      expect(step.question).toContain(
        "표준 규칙의 공약 13을 노기루다와 기루다",
      );
      expect(step.question).toContain(`${2 * NO_TRUMP_HANDS.rounds}판씩`);
      expect(step.question).toContain(`${CLOSE_WINS}판 안`);
      // 풀이의 까닭도 같은 기록이다
      expect(step.explain).toContain(
        `이긴 판이 노기루다 ${stats.front.won}판, 기루다 ${stats.back.won}판`,
      );
      if (how === "Close") expect(step.explain).toContain("비슷했어요");
      else {
        expect(step.explain).toContain(
          "크게 벌어져서, 노기루다가 이겼을 때 2배를 받아도 기루다의 돈이 더 많았어요. 런도 ◆를 기루다로 했을 때 더 많았어요.",
        );
        expect(side).toBe("back");
        expect(stats[side].runs).toBeGreaterThan(stats[other].runs);
      }
    },
  );

  it("뚜렷하지 않은 패와, 비슷한 패의 평균이 뚜렷하지 않은 패는 문제로 내지 않는다", () => {
    expect(BIDS.map(([id]) => id)).toEqual(["flat", "longOne"]);
    // 노프렌드로 할지 묻는 문제가 없는 까닭
    expect(richerSide(HANDS_A.hands.alone, HANDS_B.hands.alone)).toBeNull();
    const { cards, kiruda } = BID_HANDS.alone;
    expect(cards).toEqual(
      expect.arrayContaining([
        mightyOf(RECORD_RULES, kiruda),
        "JK",
        `${kiruda}A`,
      ]),
    );
    // A·K·조커가 네 장인 패(flatFour)를 내지 않는 까닭: 서너 장인 패의 평균이 뚜렷하지 않다
    expect(
      richerSide(HANDS_A.nearby.flatSome, HANDS_B.nearby.flatSome),
    ).toBeNull();
    // 되찾아 올 카드가 둘인 긴 무늬 패(long)를 내지 않는 까닭도 같다
    expect(richerSide(A.pairs.longBack, B.pairs.longBack)).toBeNull();
  });

  it("두 문제는 붙어 있지 않고, 바로 앞 설명이 답을 말하지 않는다", () => {
    const before = BIDS.map(([, , step]) => STEPS[STEPS.indexOf(step) - 1]);
    expect(before.map((s) => s?.kind === "explain" && s.title)).toEqual([
      "되찾아 올 카드가 여럿일 때",
      "노프렌드가 드문 까닭",
    ]);
  });

  it("문제의 패는 설명이 말한 조건에 든다", () => {
    const shape = (id: BidHandId) => shapeOf(BID_HANDS[id].cards);
    expect(shape("flat").length).toBe(3);
    expect(shape("flat").high).toBe(5);
    expect(shape("longOne")).toMatchObject({
      suit: "D",
      length: 6,
      topped: true,
      back: 1,
    });
    // 풀이가 말하는 되찾아 올 카드 한 장
    expect(BID_HANDS.longOne.cards).toContain("CA");
    expect(shape("alone")).toMatchObject({
      suit: BID_HANDS.alone.kiruda,
      length: 6,
    });
  });

  it("늘 노기루다, 늘 기루다, 센 카드가 많으면 노기루다, 정석대로 긴 무늬면 노기루다, 늘 비슷하거나 훨씬 많다고 찍으면 3분의 2 넘게 맞히지 못한다", () => {
    const rules: Record<string, (id: BidHandId) => "front" | "back"> = {
      "늘 노기루다": () => "front",
      "늘 기루다": () => "back",
      "센 카드가 셋 이상이면 노기루다": (id) =>
        shapeOf(BID_HANDS[id].cards).high >= 3 ? "front" : "back",
      "정석대로 긴 무늬면 노기루다": (id) =>
        shapeOf(BID_HANDS[id].cards).length >= 6 ? "front" : "back",
    };
    const limit = BIDS.length * (2 / 3);
    // 쪽만 맞혀도 맞힌 것으로 넉넉히 센다
    for (const [name, pick] of Object.entries(rules))
      expect(
        BIDS.filter(([id, p]) => p.right.startsWith(pick(id))).length,
        name,
      ).toBeLessThanOrEqual(limit);
    for (const how of ["Close", "More"])
      expect(
        BIDS.filter(([, p]) => p.right.endsWith(how)).length,
        how,
      ).toBeLessThanOrEqual(limit);
  });
});

describe("지름길", () => {
  const shown = STEPS.flatMap((s) => (s.kind === "quiz" ? [s] : []));

  it("보기 겉모습·화면 자리·앞 문제 정답 자리로 맞힐 수 없다", () => {
    expect(shown.length).toBeGreaterThan(QUIZZES.length);
    expect(optionShortcutFaults(shown)).toEqual([]);
    expect(answerSpreadFaults(shown)).toEqual([]);
    const slots = shown.map((s) => s.answer);
    const counts = shown.map((s) => s.options.length);
    expect(slotFaults(NO_TRUMP_LESSON_ID, slots, counts)).toEqual([]);
  });

  it("같은 무늬 두 장을 뺀 나머지 한 장을 고르면 3분의 2 넘게 맞히지 못한다", () => {
    const hits = QUIZZES.map(({ problem }) => {
      const moves = Object.keys(problem.lines);
      const odd = moves.filter(
        (m) => moves.filter((x) => x.charAt(0) === m.charAt(0)).length === 1,
      );
      const picks = odd.length === 1 ? odd : moves;
      return picks.includes(problem.answer) ? 1 / picks.length : 0;
    }).reduce((a, b) => a + b, 0);
    expect(hits).toBeLessThanOrEqual(QUIZZES.length * (2 / 3));
  });

  it("보기 차례를 단원이 정해, 다른 단원의 정답 자리를 바꾸지 않는다", () => {
    const others = LESSONS.filter((l) => l.id !== NO_TRUMP_LESSON_ID);
    const orders = new Map(lessonQuizOrders(LESSONS));
    orders.delete(NO_TRUMP_LESSON_ID);
    expect(orders).toEqual(lessonQuizOrders(others));
  });

  it("이웃한 두 문제의 정답 글이 다르다", () => {
    const right = shown.map((s) => s.options[s.answer]);
    for (const [i, r] of right.entries())
      if (i > 0) expect(r).not.toBe(right[i - 1]);
  });

  it("문제의 정답은 바로 앞 설명이 권한 카드와 다르다", () => {
    for (const { page, problem } of QUIZZES)
      if (page !== "mixed")
        expect(problem.answer).not.toBe(NO_TRUMP_EXAMPLES[page].answer);
  });

  it("설명에 쓴 판을 문제로 다시 내지 않는다", () => {
    const used = SCENES.map(([, , s]) => JSON.stringify(s.game));
    expect(new Set(used).size).toBe(used.length);
  });
});

describe("풀이 글", () => {
  // 「누가 다르게 냈다면」을 말하는 문장은 떼어서 그 수순과 견준다
  const WHYS = QUIZZES.flatMap(({ problem }) =>
    Object.entries(problem.why).flatMap(
      ([move, why]): [string, AnsweredScene, string][] => {
        const detours = problem.detours?.[move] ?? [];
        const line = problem.lines[move] as string;
        for (const { text } of detours) expect(why).toContain(text);
        return [
          [
            detours.reduce((rest, { text }) => rest.replace(text, ""), why),
            problem,
            line,
          ],
          ...detours.map((d): [string, AnsweredScene, string] => [
            d.text,
            problem,
            d.line,
          ]),
        ];
      },
    ),
  );
  const sum = (of: (...args: (typeof WHYS)[number]) => number) =>
    WHYS.reduce((n, args) => n + of(...args), 0);

  it("문제 풀이가 말하는 카드는 그 판에 있고, 말한 사람이 쥐거나 낸 카드다", () => {
    expect(
      sum((why, scene, line) => checkCards(why, scene, [line])),
    ).toBeGreaterThan(QUIZZES.length);
  });

  it("문제 풀이가 말하는 카드는 말한 턴에 나왔고, 이긴 사람도 맞다", () => {
    expect(sum(followTurns)).toBeGreaterThan(QUIZZES.length);
  });

  it("문제 풀이가 말하는 장수는 그 턴의 점수 카드 수이거나 공약과 견준 차다", () => {
    expect(sum(countTaken)).toBeGreaterThan(0);
  });

  it("다르게 냈다는 수순은 같은 카드로 시작하고, 공약(런)을 지키는지가 원래 수순과 같다", () => {
    let seen = 0;
    for (const { problem } of QUIZZES)
      for (const [move, all] of Object.entries(problem.detours ?? {}))
        for (const { line } of all) {
          const kept = [line, problem.lines[move] as string].map((l) => {
            const { round } = playedOut(problem.game, l);
            return (round.result?.rulingPoints as number) >= goalOf(problem);
          });
          expect(line.split(" ")[0]).toBe(move);
          expect(line).not.toBe(problem.lines[move]);
          expect(kept[0]).toBe(kept[1]);
          seen++;
        }
    expect(seen).toBeGreaterThan(0);
  });

  it("다르게 낸 뒤로는 아무도 공약(런)의 결과를 뒤집는 실수를 하지 않는다", () => {
    let seen = 0;
    for (const { problem } of QUIZZES)
      for (const [move, all] of Object.entries(problem.detours ?? {}))
        for (const { line } of all) {
          const main = movesIn(problem.lines[move] as string);
          const cards = movesIn(line);
          const turned = cards.findIndex((c, i) => c !== main[i]);
          const kept = (s: EndState) =>
            new EndReader().value(s) >= goalOf(problem);
          let s = sceneState(problem);
          for (const [i, card] of cards.entries()) {
            const played = movesOf(s).find((m) => moveKey(m) === card) as Move;
            const next = playMove(s, played);
            if (i > turned) expect(kept(next), `${line} ${card}`).toBe(kept(s));
            s = next;
          }
          seen++;
        }
    expect(seen).toBeGreaterThan(0);
  });

  // 여당이 더 버틸 수 있는데 일찍 진 수순을 보이면 「그럼 이렇게 내면?」에 답하지 못한다
  it("런을 막는 정답에 여당이 다르게 낸 수순 가운데 먼저 말하는 것은 마지막 턴까지 버틴 수순이다", () => {
    let seen = 0;
    for (const { problem, state } of QUIZZES) {
      if (problem.concept !== "stop") continue;
      const line = problem.detours?.[problem.answer]?.[0]?.line;
      if (!line) continue;
      const won = playedOut(problem.game, line)
        .round.tricks.slice(state.trickIndex)
        .map((t) => state.ruling[t.winner as number]);
      expect(won, line).toEqual([true, true, false]);
      seen++;
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("공약을 이미 지켰다고 말하지 않는다: 보이는 판은 모두 아직 공약에 모자란다", () => {
    for (const [name, , scene] of SCENES) {
      const { round } = replayGame(scene.game);
      expect(sceneState(scene).taken, name).toBeLessThan(
        round.goal?.score as number,
      );
    }
    for (const text of [TOLD, ...WHYS.map(([why]) => why)])
      expect(text).not.toMatch(/공약은? 이미|이미 공약/);
  });

  it.each(PAGES)("%s 설명이 말하는 사람·카드·턴·장수도 그렇다", (page) => {
    expect(
      followExample(bodyOf(page), NO_TRUMP_EXAMPLES[page]),
    ).toBeGreaterThanOrEqual(2);
  });
});

describe("무늬와 차례를 말하는 글", () => {
  /** 글마다 [글, 판, 그 글이 말하는 수순] */
  const TEXTS = SCENES.flatMap(
    ([, concept, scene]): [string, AnsweredScene, string][] =>
      "why" in scene
        ? Object.entries(scene.why as Record<string, string>).map(([m, t]) => [
            t,
            scene,
            scene.lines[m] as string,
          ])
        : bodyOf(concept).map((t) => [
            t,
            scene,
            // 첫머리에 나온 보기가 그 문단이 따라가는 수순이다
            (Object.entries(scene.lines).find(([m]) =>
              t.includes(`${cardLabel(m as Card)}`),
            )?.[1] ?? scene.lines[scene.answer]) as string,
          ]),
  );
  const suitsOf = (hand: readonly Card[]) =>
    new Set(hand.filter((c) => !isJoker(c)).map((c) => suitOf(c)));
  const suitNamed = (mark: string) =>
    suitOf(cardsIn(`${mark}3`)[0] as Card) as Suit;

  it("「○는 나에게만 남았다」는 이 턴 앞이나 뒤에 그 무늬가 그 사람 손에만 있다", () => {
    let seen = 0;
    for (const [text, scene, line] of TEXTS)
      for (const [, mark, who] of text.matchAll(
        new RegExp(`([♠◆♥♣])는 (나|${PEOPLE_RE})에게만`, "g"),
      )) {
        const { trickIndex, hands } = sceneState(scene);
        const { tricks } = playedOut(scene.game, line).round;
        const seat = who === "나" ? ME : seatOf(who as string);
        const only = [0, 1, 2].some((gone) => {
          const out = tricks
            .slice(trickIndex, trickIndex + gone)
            .flatMap((t) => t.plays.map((p) => p.card));
          const holders = hands.flatMap((hand, s) =>
            suitsOf(
              hand.filter(
                (c) => !out.includes(c) && c !== mightyOf(RECORD_RULES, "NT"),
              ),
            ).has(suitNamed(mark as string))
              ? [s]
              : [],
          );
          return holders.length === 1 && holders[0] === seat;
        });
        expect(only, text).toBe(true);
        seen++;
      }
    expect(seen).toBeGreaterThanOrEqual(6);
  });

  it("「주공에게 ○가 없다」는 주공의 손과 같다", () => {
    let seen = 0;
    for (const [text, scene] of TEXTS)
      for (const [, a, b] of text.matchAll(
        /([♠◆♥♣])는 주공에게 없어요|주공인 [가-힣]+에게는 ([♠◆♥♣])가 없어요/g,
      )) {
        const { hands } = sceneState(scene);
        const { declarer } = replayGame(scene.game).round;
        const held = suitsOf(hands[declarer as number] as Card[]);
        expect(held.has(suitNamed((a ?? b) as string)), text).toBe(false);
        seen++;
      }
    expect(seen).toBeGreaterThanOrEqual(4);
  });

  it("「내 뒤에 낼 사람이 없다」는 내가 턴의 마지막일 때만 말한다", () => {
    const said = TEXTS.filter(([t]) => t.includes("내 뒤에 낼 사람이"));
    expect(said).toHaveLength(1);
    for (const [text, scene] of said) {
      expect(text).toContain("내 뒤에 낼 사람이 없어요");
      expect(sceneState(scene).trick.plays).toHaveLength(4);
    }
  });

  it("런 문제의 물음은 런을, 나머지는 공약이나 여당을 말한다", () => {
    for (const { problem, state } of QUIZZES) {
      const step = STEPS.find((s) => NO_TRUMP_DATA.get(s)?.problem === problem);
      const mine = state.ruling[ME];
      expect(step?.kind === "quiz" && step.question).toMatch(
        problem.run
          ? mine
            ? /무엇을 내야 런을 할 수 있을까요\?/
            : /무엇을 내야 런을 막을 수 있을까요\?/
          : mine
            ? /무엇을 내야 공약을 지킬 수 있을까요\?/
            : /무엇을 내야 여당을 막을 수 있을까요\?/,
      );
    }
  });
});

describe("글", () => {
  it("설명은 한 쪽에 다섯 문단을 넘지 않는다", () => {
    for (const s of STEPS)
      if (s.kind === "explain")
        expect(s.body.length, s.title).toBeLessThanOrEqual(5);
  });

  it("설명·물음·풀이는 해요체 마침표 문장이다", () => {
    expect(LESSON).toBeDefined();
    // 단원 요약은 목록의 이름표라 문장이 아니다
    const texts = lessonTexts(LESSON ? [LESSON] : []).slice(1);
    expect(toneProblems(texts)).toEqual([]);
  });
});
