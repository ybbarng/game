// 마이티 고급 2 「조커콜·조커 판단」(joker-play-lessons.ts). 다섯 손을 보이는 문제의 정답과 풀이는 끝까지 읽어(end-scenes-suite.ts),
// 기록 문제의 정답은 될 수 있는 판을 모두 따져 다시 구한다.
import {
  type Card,
  isJoker,
  jokerCallOf,
  SUITS,
  type Suit,
  suitOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { cardLabel } from "@/game/terms";
import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders, slotFaults } from "./answer-slots";
import { asideGroups, asideShortcutFaults } from "./aside-shortcuts-suite";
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
  moveKey,
  PEOPLE_RE,
  sceneState,
  seatOf,
  winningSeat,
} from "./end-scenes-suite";
import { sureWins, winsNow } from "./endgame-ideas-suite";
import { exampleRecord, playedOut } from "./endgame-lessons";
import {
  type EndState,
  type Move,
  movesOf,
  playMove,
} from "./endgame-solver-suite";
import RECORD_A from "./joker-pairs-a.json";
import RECORD_B from "./joker-pairs-b.json";
import {
  jokerPairsSourceCount,
  jokerPairsSourceHash,
} from "./joker-pairs-hash-suite";
import {
  JOKER_IDS,
  JOKER_PAIRS,
  type JokerId,
  type JokerPlace,
} from "./joker-pairs-suite";
import {
  JOKER_PLAY_EXAMPLES,
  JOKER_PLAY_MIXED,
  type JokerPlayConcept,
  type JokerPlayPage,
} from "./joker-play-boards";
import {
  JOKER_WRONG_IDEAS,
  jokerBlindMoves,
  jokerSpotOf,
} from "./joker-play-ideas-suite";
import {
  JOKER_MEASURED,
  JOKER_PLAY_DATA,
  JOKER_PLAY_LESSON_ID,
  JOKER_READ_DATA,
  JOKER_SIDES,
} from "./joker-play-lessons";
import { clearLead, pairStats } from "./lead-pairs-suite";
import { LESSONS } from "./lessons";
import { ME, RECORD_RULES, replayGame, SEAT_NAMES } from "./mighty-record";
import { answerSpreadFaults, optionShortcutFaults } from "./option-shortcuts";
import { callCardIn, seatWith } from "./power-ideas-suite";
import type { PowerPair } from "./power-pairs-suite";
import { jokerReadAnswer } from "./rule-answers-suite";

const LESSON = LESSONS.find((l) => l.id === JOKER_PLAY_LESSON_ID);
const STEPS = LESSON?.steps ?? [];
const PAGES = Object.keys(JOKER_PLAY_EXAMPLES) as JokerPlayPage[];
const CONCEPTS: readonly JokerPlayConcept[] = PAGES;

const QUIZZES = STEPS.flatMap((s, i) => {
  const data = JOKER_PLAY_DATA.get(s);
  if (s.kind !== "quiz" || !data) return [];
  const { problem, page } = data;
  const state = sceneState(problem);
  return [
    { problem, page, state, name: `${i + 1}쪽 ${page} ${problem.answer}` },
  ];
});
const EACH = QUIZZES.map((q) => [q.name, q] as const);
/** 판마다 [이름, 그 판이 보이는 개념, 판] */
const SCENES: (readonly [string, JokerPlayConcept, AnsweredScene])[] = [
  ...QUIZZES.map((q) => [q.name, q.problem.concept, q.problem] as const),
  ...PAGES.map((p) => [`설명 ${p}`, p, JOKER_PLAY_EXAMPLES[p]] as const),
];
const READS = STEPS.flatMap((s, i) => {
  const data = JOKER_READ_DATA.get(s);
  return s.kind === "quiz" && data
    ? [[`${i + 1}쪽 ${data.asked}`, s, data] as const]
    : [];
});

/** 그 주제의 설명 쪽 글 */
function bodyOf(page: JokerPlayPage): string[] {
  const record = JSON.stringify(exampleRecord(JOKER_PLAY_EXAMPLES[page], true));
  const at = STEPS.find(
    (s) => s.kind === "explain" && JSON.stringify(s.record) === record,
  );
  if (at?.kind !== "explain") throw new Error(`설명 쪽이 없다: ${page}`);
  return at.body;
}

describe("다섯 손을 보이는 문제의 정답", () => {
  it.each(SCENES)(
    "%s: 내 차례이고, 공약을 지키거나 막는 카드는 하나뿐이며 그것이 답이다",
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
  /** 답대로 둔 뒤 다음 턴의 선 */
  const nextLead = (scene: AnsweredScene) =>
    playedOut(scene.game, scene.lines[scene.answer] as string).round.tricks[
      sceneState(scene).trickIndex
    ]?.winner as number;

  it.each(SCENES)("%s", (_n, concept, scene) => {
    const s = sceneState(scene);
    const next = nextLead(scene);
    const ours = (seat: number) => s.ruling[seat] === s.ruling[ME];
    const called = ` / ${callCardIn(s)}!`;
    const line = scene.lines[scene.answer];
    const joker = scene.answer.startsWith("JK");
    switch (concept) {
      // 내가 이겨 선이 되고, 다음 턴에 외친다
      case "take":
        expect(jokerSpotOf(s)).toBe("take");
        expect(next).toBe(ME);
        expect(line).toContain(called);
        break;
      // 이 턴을 꼭 이기고 다음 턴에 외칠 수 있는데 참는다(애초에 못 이기는 판이 아니다)
      case "yield":
        expect(jokerSpotOf(s)).toBe("take");
        expect(next).not.toBe(ME);
        expect(
          sureWins(s)
            .map(moveKey)
            .filter((m) => m !== scene.answer && scene.lines[m]?.includes("!")),
        ).not.toEqual([]);
        break;
      // 같은 편이 선이 되어 다음 턴에 외친다
      case "pass":
        expect(jokerSpotOf(s)).toBe("pass");
        expect(next).toBe(seatWith(s, callCardIn(s)));
        expect(ours(next)).toBe(true);
        expect(line).toContain(called);
        break;
      case "escape":
        expect(jokerSpotOf(s)).toBe("escape");
        expect(joker).toBe(true);
        break;
      // 조커를 아끼고, 다음 턴의 선은 우리 편이다. 이 턴에 조커콜 카드가 나와 버려서 안전해진 판이 아니다
      case "wait":
        expect(jokerSpotOf(s)).toBe("escape");
        expect(joker).toBe(false);
        expect(ours(next)).toBe(true);
        expect(line?.split(" / ")[0]).not.toContain(callCardIn(s));
        break;
      // 외칠 수 있는 상대편이 선이 되지 못한다
      case "deny":
        expect(jokerSpotOf(s)).toBe("deny");
        expect(ours(next)).toBe(true);
        break;
    }
  });

  it("설명이 지금 이기고 있다고 말하는 사람이 그 카드로 이기고 있다", () => {
    let seen = 0;
    for (const page of PAGES) {
      const s = sceneState(JOKER_PLAY_EXAMPLES[page]);
      const text = bodyOf(page).join(" ");
      const says = new RegExp(
        `(${PEOPLE_RE})[이가] (${CARD})(?:으로|로) (?:간을 쳐서 )?이기고 있`,
        "g",
      );
      for (const [, who, card] of text.matchAll(says)) {
        const seat = seatOf(who as string);
        expect(winningSeat(s), text).toBe(seat);
        expect(s.trick.plays).toContainEqual({
          seat,
          card: cardsIn(card as string)[0],
        });
        seen++;
      }
    }
    expect(seen).toBeGreaterThanOrEqual(4);
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르는 풀이는 틀리고, 다른 개념 하나만 모르는 풀이는 정답만 고른다",
    (_n, { problem, state }) => {
      for (const c of CONCEPTS) {
        const picks = jokerBlindMoves(c, state).map(moveKey);
        if (c === problem.concept)
          expect(picks, c).not.toContain(problem.answer);
        else expect(picks, c).toEqual([problem.answer]);
      }
    },
  );

  it.each(EACH)("%s: 틀린 보기마다 이름 붙은 틀린 생각이 있다", (_n, q) => {
    const named = new Set(
      Object.values(JOKER_WRONG_IDEAS).flatMap((idea) =>
        idea(q.state).map(moveKey),
      ),
    );
    for (const move of Object.keys(q.problem.lines))
      if (move !== q.problem.answer) expect(named).toContain(move);
  });

  it("틀린 생각이나 외운 답 하나로 묶음의 3분의 2 넘게 맞히지 못한다", () => {
    for (const [name, idea] of Object.entries(JOKER_WRONG_IDEAS)) {
      const hits = QUIZZES.reduce((sum, q) => {
        const picks = idea(q.state).map(moveKey);
        return sum + (picks.includes(q.problem.answer) ? 1 / picks.length : 0);
      }, 0);
      expect(hits, name).toBeLessThanOrEqual(QUIZZES.length * (2 / 3));
    }
  });

  const idea = (name: string) =>
    JOKER_WRONG_IDEAS[name] as (s: EndState) => Move[];
  /** 바로 앞 설명의 제목이 시키는 대로만 고르는 카드 */
  const TITLE_SAYS: Record<JokerPlayPage, (s: EndState) => Move[]> = {
    take: idea("이길 수 있으면 이긴다"),
    // 이 턴을 이기지 않는 카드를 낸다
    yield: (s) => {
      const wins = winsNow(s).map(moveKey);
      return movesOf(s).filter((m) => !wins.includes(moveKey(m)));
    },
    // 이기지 못할 만한 카드를 낸다
    pass: (s) => movesOf(s).filter((m) => !/[AKQJ]|10/.test(m.card)),
    escape: (s) => movesOf(s).filter((m) => isJoker(m.card)),
    wait: (s) => movesOf(s).filter((m) => !isJoker(m.card)),
    deny: movesOf,
  };

  it("바로 앞 설명의 제목대로만 고르는 풀이는 단원 문제의 3분의 2를 넘게 맞히지 못한다", () => {
    let hits = 0;
    let total = 0;
    for (const s of STEPS) {
      if (s.kind !== "quiz") continue;
      total++;
      const data = JOKER_PLAY_DATA.get(s);
      if (!data || data.page === "mixed") {
        hits += 1 / s.options.length;
        continue;
      }
      const picks = TITLE_SAYS[data.page](sceneState(data.problem)).map(
        moveKey,
      );
      if (picks.includes(data.problem.answer)) hits += 1 / picks.length;
    }
    expect(hits).toBeGreaterThan(total / 3);
    expect(hits).toBeLessThanOrEqual(total * (2 / 3));
  });

  it("섞인 문제는 설명 한 쪽 뒤에 이어 나오고, 쓰는 개념이 서로 다르며, 그 쪽은 어느 방법인지 말하지 않는다", () => {
    const at = STEPS.flatMap((s, i) =>
      JOKER_PLAY_DATA.get(s)?.page === "mixed" ? i : [],
    );
    const first = at[0] as number;
    expect(at).toEqual(at.map((_, i) => first + i));
    expect(new Set(JOKER_PLAY_MIXED.map((p) => p.concept)).size).toBe(
      at.length,
    );
    expect(at.length).toBeGreaterThanOrEqual(3);
    const intro = STEPS[first - 1];
    if (intro?.kind !== "explain") throw new Error("섞인 문제 앞 설명이 없다");
    expect(intro.body.join(" ")).not.toMatch(/외치|아끼|♠|♥|◆|♣/);
    for (const c of CONCEPTS)
      expect(
        QUIZZES.some((q) => q.problem.concept === c && q.page !== "mixed"),
        c,
      ).toBe(true);
  });
});

describe("기록으로 조커와 조커콜 카드의 자리를 찾는 문제", () => {
  it("두 가지를 모두 묻고, 조커의 편은 아는 판과 모르는 판이 다 있다", () => {
    expect(new Set(READS.map(([, , d]) => d.asked))).toEqual(
      new Set(["side", "caller"]),
    );
    const sides = READS.flatMap(([, , d]) =>
      d.asked === "side" ? [d.right] : [],
    );
    expect(new Set(sides).size).toBe(sides.length);
    expect(sides).toContain("unknown");
  });

  it.each(READS)("%s: 될 수 있는 판을 모두 따진 답이다", (_n, quiz, data) => {
    expect(jokerReadAnswer(data)).toEqual([data.right]);
    expect(quiz.options[quiz.answer]).toBe(
      data.asked === "side" ? JOKER_SIDES[data.right] : SEAT_NAMES[data.right],
    );
  });

  it.each(READS)(
    "%s: 물음이 말하는 카드를 내가 쥐었고, 조커와 조커콜 카드는 아직 나오지 않았다",
    (_n, quiz, data) => {
      const { round } = replayGame(data.game);
      const call = jokerCallOf(RECORD_RULES, round.goal?.kiruda ?? "NT");
      expect(cardsIn(quiz.question)).toEqual([call]);
      expect(round.hands[ME]).toContain(data.asked === "side" ? call : "JK");
      const played = round.tricks.flatMap((t) => t.plays.map((p) => p.card));
      expect(played.filter((c) => c === call || isJoker(c))).toEqual([]);
    },
  );

  it.each(READS)(
    "%s: 풀이가 말하는 턴의 카드와 사람이 기록과 같다",
    (_n, quiz, data) => {
      const { round } = replayGame(data.game);
      const says = new RegExp(
        `(${PEOPLE_RE})[은는이가] (?:마이티 )?(${CARD})[을를]`,
        "g",
      );
      const lead = (turn: number) =>
        cardLabel(round.tricks[turn - 1]?.plays[0]?.card as Card).charAt(0);
      let turn = 0;
      let count = 0;
      // 「3턴의 선 무늬는 ♣인데 …」부터 다음 턴 이야기까지 그 턴의 카드다
      for (const part of quiz.explain.split(/(?=\d턴의)/)) {
        const [, no, suit] =
          /^(\d)턴의 선 무늬[는도] ([♠♥◆♣])인데/.exec(part) ?? [];
        if (no) {
          turn = Number(no);
          expect(lead(turn)).toBe(suit);
        }
        for (const [, who, label] of part.matchAll(says)) {
          const seat = seatOf(who as string);
          const [card] = cardsIn(label as string);
          const plays = turn
            ? round.tricks[turn - 1]?.plays
            : round.tricks.flatMap((t) => t.plays);
          expect(plays).toContainEqual({ seat, card });
          count++;
        }
      }
      expect(count).toBe(
        data.asked === "caller" ? 3 : data.right === "unknown" ? 1 : 0,
      );
    },
  );

  it("풀이가 말하는 내 역할과 상대편·같은 야당은 그 판과 같다", () => {
    let seen = 0;
    for (const [, quiz, data] of READS) {
      const { declarer, friend } = replayGame(data.game).round;
      const ruling = (seat: number) => seat === declarer || seat === friend;
      const { explain } = quiz;
      const [, left] =
        new RegExp(`남은 (${PEOPLE_RE})[은는]`).exec(explain) ?? [];
      if (left) expect(seatOf(left), explain).toBe(data.right);
      const [, mine] = /나는 (프렌드|야당)이/.exec(explain) ?? [];
      if (mine) {
        expect(mine === "프렌드", explain).toBe(friend === ME);
        expect(declarer).not.toBe(ME);
        seen++;
      }
      const sides: [string, boolean][] = [
        ...[
          ...explain.matchAll(
            new RegExp(`(${PEOPLE_RE})[은는] (?:[^.,]* )?상대편`, "g"),
          ),
        ].map((m): [string, boolean] => [m[1] as string, false]),
        ...[
          ...explain.matchAll(
            new RegExp(
              `(상대편|같은 야당)인 (${PEOPLE_RE})[과와] (${PEOPLE_RE})`,
              "g",
            ),
          ),
        ].flatMap(([, side, a, b]): [string, boolean][] => [
          [a as string, side === "같은 야당"],
          [b as string, side === "같은 야당"],
        ]),
      ];
      for (const [who, same] of sides) {
        expect(ruling(seatOf(who)) === ruling(ME), explain).toBe(same);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(0);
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
    expect(slotFaults(JOKER_PLAY_LESSON_ID, slots, counts)).toEqual([]);
  });

  it("같은 무늬 두 장을 뺀 나머지 한 장을 고르면 3분의 2 넘게 맞히지 못한다", () => {
    const hits = QUIZZES.map(({ problem }) => {
      const moves = Object.keys(problem.lines);
      const odd = moves.filter(
        (m) => moves.filter((x) => x.charAt(0) === m.charAt(0)).length === 1,
      );
      // 무늬가 모두 다르면 좁히지 못한다
      const picks = odd.length === 1 ? odd : moves;
      return picks.includes(problem.answer) ? 1 / picks.length : 0;
    }).reduce((a, b) => a + b, 0);
    expect(hits).toBeLessThanOrEqual(QUIZZES.length * (2 / 3));
  });

  it("내 손에 조커가 있을 때 늘 조커를 내면 3분의 2 넘게 맞히지 못한다", () => {
    const mine = QUIZZES.filter((q) =>
      movesOf(q.state).some((m) => isJoker(m.card)),
    );
    expect(mine.length).toBeGreaterThan(2);
    const hits = mine.filter((q) => q.problem.answer.startsWith("JK")).length;
    expect(hits).toBeLessThanOrEqual(mine.length * (2 / 3));
  });

  it("조커콜 카드의 무늬로 턴을 시작한 다른 사람을 고르면 3분의 2 넘게 맞히지 못한다", () => {
    const callers = READS.flatMap(([, , d]) =>
      d.asked === "caller" ? [d] : [],
    );
    const hits = callers.map((d) => {
      const { round } = replayGame(d.game);
      const suit = suitOf(
        jokerCallOf(RECORD_RULES, round.goal?.kiruda ?? "NT"),
      );
      const leads = new Set(
        round.tricks.flatMap(({ plays: [first] }) =>
          first && first.seat !== ME && suitOf(first.card) === suit
            ? [first.seat]
            : [],
        ),
      );
      return leads.has(d.right) ? 1 / leads.size : 0;
    });
    expect(hits.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(
      callers.length * (2 / 3),
    );
  });

  it("보기 차례를 단원이 정해, 다른 단원의 정답 자리를 바꾸지 않는다", () => {
    const others = LESSONS.filter((l) => l.id !== JOKER_PLAY_LESSON_ID);
    const orders = new Map(lessonQuizOrders(LESSONS));
    orders.delete(JOKER_PLAY_LESSON_ID);
    expect(orders).toEqual(lessonQuizOrders(others));
  });

  it("물음 앞 문장으로 답을 좁힐 수 없다", () => {
    const kindOf = (s: (typeof STEPS)[number]) =>
      JOKER_READ_DATA.get(s)?.asked ?? "카드";
    expect(asideShortcutFaults(asideGroups(STEPS, kindOf))).toEqual([]);
  });

  it("이웃한 두 문제의 정답 글이 다르다", () => {
    const right = STEPS.flatMap((s) =>
      s.kind === "quiz" ? [s.options[s.answer]] : [],
    );
    for (const [i, r] of right.entries())
      if (i > 0) expect(r).not.toBe(right[i - 1]);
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

  it("다르게 냈다는 수순은 같은 카드로 시작하고, 손해라서 내지 않는다는 것만 빼면 공약을 지키는지가 원래 수순과 같다", () => {
    let seen = 0;
    for (const { problem } of QUIZZES)
      for (const [move, { line, worse }] of Object.entries(
        problem.detours ?? {},
      ).flatMap(([m, all]) => all.map((d) => [m, d] as const))) {
        const kept = [line, problem.lines[move] as string].map((l) => {
          const { round } = playedOut(problem.game, l);
          const points = round.result?.rulingPoints as number;
          return points >= (round.goal?.score as number);
        });
        expect(line.split(" ")[0]).toBe(move);
        expect(line).not.toBe(problem.lines[move]);
        expect(kept[0] === kept[1], line).toBe(!worse);
        seen++;
      }
    expect(seen).toBeGreaterThan(0);
  });

  it.each(PAGES)("%s 설명이 말하는 사람·카드·턴·장수도 그렇다", (page) => {
    expect(
      followExample(bodyOf(page), JOKER_PLAY_EXAMPLES[page]),
    ).toBeGreaterThanOrEqual(2);
  });

  it("외친다고 말하는 풀이의 수순에는 조커콜이 있고, 외칠 수 없다는 풀이에는 없다", () => {
    const said = { yes: 0, no: 0 };
    for (const [why, , line] of WHYS) {
      if (/외쳐서|외치면/.test(why)) {
        expect(line, why).toContain("!");
        said.yes++;
      }
      if (/외칠 수 없|외칠 카드가 없/.test(why)) {
        expect(line, why).not.toContain("!");
        said.no++;
      }
    }
    expect(said.yes).toBeGreaterThan(0);
    expect(said.no).toBeGreaterThan(0);
  });

  it("그 카드를 내야 한다는 사람은 그때 낼 수 있는 카드가 그것뿐이다", () => {
    let seen = 0;
    for (const [why, scene, line] of WHYS)
      for (const [, who, label] of why.matchAll(
        new RegExp(
          `(${PEOPLE_RE})[은이] [^.]*(${CARD})[을를] (?:따라 )?내야 해요`,
          "g",
        ),
      )) {
        const seat = seatOf(who as string);
        const [card] = cardsIn(label as string);
        let state = sceneState(scene);
        for (const key of line.split(" ").filter((k) => k !== "/")) {
          const moves = movesOf(state);
          if (state.turn === seat && key === card) {
            expect(
              moves.filter((m) => !isJoker(m.card)).map(moveKey),
              why,
            ).toEqual([card]);
            seen++;
          }
          state = playMove(
            state,
            moves.find((m) => moveKey(m) === key) as Move,
          );
        }
      }
    expect(seen).toBeGreaterThanOrEqual(3);
  });

  it("선이 누구에게 가지 않는다는 풀이는 다른 카드를 냈으면 이 턴을 이겼을 사람을 말한다", () => {
    let seen = 0;
    for (const [why, scene] of WHYS)
      for (const [, who] of why.matchAll(
        new RegExp(`선이 (${PEOPLE_RE})에게 가지 않아요`, "g"),
      )) {
        const { trickIndex } = sceneState(scene);
        const winners = Object.values(scene.lines).map(
          (line) =>
            playedOut(scene.game, line).round.tricks[trickIndex]?.winner,
        );
        expect(winners, why).toContain(seatOf(who as string));
        seen++;
      }
    expect(seen).toBeGreaterThan(0);
  });

  it("규칙을 말하는 글은 표준 규칙과 같다: 조커콜 카드, 마지막 턴의 조커, 섞인 문제 수", () => {
    const all = STEPS.flatMap((s) => (s.kind === "explain" ? s.body : []));
    const [, usual, kiruda, other] =
      /조커콜 카드는 (\S+)이고, 기루다가 (\S)이면 (\S+)이에요/.exec(
        all.join("\n"),
      ) ?? [];
    const suit = suitOf(cardsIn(`${kiruda}3`)[0] as Card) as Suit;
    for (const s of SUITS)
      expect(cardLabel(jokerCallOf(RECORD_RULES, s)), s).toBe(
        s === suit ? other : usual,
      );
    expect(RECORD_RULES.jokerInLastTrick).toBe(false);
    expect(all.filter((t) => t.includes("조커는 마지막 턴에"))).toHaveLength(1);
    expect(all.join("\n")).toContain("마지막 턴에는 조커를 낼 수 없다는");
    const counts = ["한", "두", "세", "네", "다섯", "여섯"];
    expect(all.join("\n")).toContain(
      `이어지는 ${counts[JOKER_PLAY_MIXED.length - 1]} 문제는`,
    );
  });
});

describe("손이 보이지 않는 판의 비교 기록", () => {
  type PairRecord = {
    source: string;
    rounds: number;
    places: { counts: Record<JokerPlace, number> };
    pairs: Record<JokerId, PowerPair[]>;
  };
  const [A, B] = [RECORD_A, RECORD_B] as unknown as [PairRecord, PairRecord];
  const both = (id: JokerId) => [...A.pairs[id], ...B.pairs[id]];
  const placed = (place: JokerPlace) =>
    A.places.counts[place] + B.places.counts[place];

  it("기록은 지금 소스 지문으로 만든 것이다(다르면 joker-pairs.strength.ts를 GROUP=a·b와 UPDATE=1로 다시 돌린다. 수가 그대로면 restamp.strength.ts)", () => {
    expect(jokerPairsSourceCount()).toBeGreaterThan(30);
    for (const record of [A, B]) {
      expect(record.source).toBe(jokerPairsSourceHash());
      expect(record.rounds).toBe(JOKER_PAIRS.rounds);
      expect(Object.keys(record.pairs)).toEqual(JOKER_IDS);
      for (const pairs of Object.values(record.pairs))
        expect(pairs).toHaveLength(JOKER_PAIRS.rounds);
      const counts = Object.values(record.places.counts);
      expect(counts.reduce((a, b) => a + b, 0)).toBe(JOKER_PAIRS.places);
    }
  });

  it("조커가 어디에 있었는지 말한 판 수와 비율은 기록을 센 것과 같다", () => {
    const said = [
      ...JOKER_MEASURED.places.matchAll(/(\d+)판에서 (주공|프렌드|야당)/g),
    ].map(([, count, place]) => [place, Number(count)]);
    expect(said).toEqual(
      (["주공", "프렌드", "야당"] as const).map((p) => [p, placed(p)]),
    );
    expect(placed("묻은 카드")).toBe(0);
    expect(JOKER_MEASURED.places).toContain(
      `마이티를 부른 ${(2 * JOKER_PAIRS.places).toLocaleString("ko-KR")}판을`,
    );
    // 야당 세 사람의 자리에서 하나씩 보면, 다른 야당이 조커를 쥔 판은 두 사람의 자리에서만 「내 손에 없다」
    const seats = {
      주공: 3 * placed("주공"),
      프렌드: 3 * placed("프렌드"),
      야당: 2 * placed("야당"),
    };
    const all = seats.주공 + seats.프렌드 + seats.야당;
    expect(
      [
        ...JOKER_MEASURED.foeView.matchAll(
          /(주공|프렌드|야당)(?: 두 사람)?에게 약 (\d+)%/g,
        ),
      ].map(([, place, percent]) => [place, Number(percent)]),
    ).toEqual(
      Object.entries(seats).map(([place, n]) => [
        place,
        Math.round((100 * n) / all),
      ]),
    );
    expect(seats.주공 + seats.프렌드).toBeGreaterThan(all / 2);
  });

  it("다르게 둔 턴은 둘째~일곱째이고, 자리마다 열에 아홉은 넷째 턴까지다", () => {
    expect(JOKER_MEASURED.early).toContain(
      "둘째 턴부터 일곱째 턴 사이인데, 열에 아홉은 넷째 턴까지",
    );
    for (const id of JOKER_IDS) {
      const turns = both(id).map((p) => p[1]);
      expect(Math.min(...turns), id).toBeGreaterThanOrEqual(2);
      expect(Math.max(...turns), id).toBeLessThanOrEqual(7);
      const early = turns.filter((t) => t <= 4).length / turns.length;
      expect(early, id).toBeGreaterThanOrEqual(0.9);
    }
  });

  it("야당의 조커콜: 외치는 쪽이 낫다는 말은 두 묶음에서 모두 뚜렷하고, 글의 숫자는 기록과 같다", () => {
    // 여당의 점수 카드를 재므로 뒤 갈래(외치지 않기)가 많으면 야당은 외치는 쪽이 낫다
    expect(clearLead(A.pairs.leadCall, B.pairs.leadCall)).toBe("back");
    const said =
      /야당은 외치는 쪽이 나았어요.*평균 ([\d.]+)장 적었어요\.$/.exec(
        JOKER_MEASURED.leadCall,
      )?.[1];
    expect(said).toBe(Math.abs(pairStats(both("leadCall")).diff).toFixed(1));
  });

  it("나머지 자리는 뚜렷하지 않고, 글도 어느 쪽이 낫다고 하지 않는다. 차이가 작다는 말은 0.35장이 안 될 때만 쓴다", () => {
    for (const id of JOKER_IDS.filter((i) => i !== "leadCall")) {
      expect(clearLead(A.pairs[id], B.pairs[id]), id).toBeNull();
      const { diff } = pairStats(both(id));
      expect(JOKER_MEASURED[id], id).toMatch(
        Math.abs(diff) < 0.35
          ? /차이가 작았어요\.$/
          : /낫다고 할 만큼 뚜렷하지는 않았어요\.$/,
      );
      expect(JOKER_MEASURED[id], id).not.toContain("쪽이 나았어요");
      // 어느 쪽이 많았는지 말하면 기록의 방향과 같다(앞 갈래가 조커를 쓴 쪽이다)
      if (/조금 [많적]/.test(JOKER_MEASURED[id])) {
        expect(JOKER_MEASURED[id]).toContain(
          "조커를 썼을 때 여당의 점수 카드가 조금 많았어요",
        );
        for (const { pairs } of [A, B])
          expect(pairStats(pairs[id]).diff, id).toBeGreaterThan(0);
      }
    }
  });

  it("비교한 결과는 모두 단원에 한 번씩 나온다", () => {
    const texts = STEPS.flatMap((s) => (s.kind === "explain" ? s.body : []));
    for (const text of Object.values(JOKER_MEASURED))
      expect(
        texts.filter((t) => t.includes(text)),
        text,
      ).toHaveLength(1);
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
