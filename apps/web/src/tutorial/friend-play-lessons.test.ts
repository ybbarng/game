// 마이티 고급 4 「프렌드의 운영」의 판(friend-play-boards.ts). 정답과 풀이는 끝까지 읽어(end-scenes-suite.ts) 다시 구한다.
import type { Card } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { cardLabel } from "@/game/terms";
import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders, slotFaults } from "./answer-slots";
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
  pointCards,
  sceneState,
  seatOf,
  winningSeat,
} from "./end-scenes-suite";
import { bestMoves, winsNow } from "./endgame-ideas-suite";
import { exampleRecord, playedOut } from "./endgame-lessons";
import {
  type EndState,
  type Move,
  movesOf,
  playMove,
} from "./endgame-solver-suite";
import {
  FRIEND_PLAY_EXAMPLES,
  FRIEND_PLAY_MIXED,
  FRIEND_PLAY_PROBLEMS,
  type FriendConcept,
} from "./friend-play-boards";
import {
  FRIEND_WRONG_IDEAS,
  friendBlindMoves,
  handsOver,
} from "./friend-play-ideas-suite";
import { FRIEND_PLAY_DATA, FRIEND_PLAY_LESSON_ID } from "./friend-play-lessons";
import { LESSONS } from "./lessons";
import { ME, RECORD_RULES, replayGame } from "./mighty-record";
import { answerSpreadFaults, optionShortcutFaults } from "./option-shortcuts";
import { mightyIn } from "./power-ideas-suite";
import { POWER_LESSON_ID, POWER_MEASURED } from "./power-lessons";
import POWER_A from "./power-pairs-a.json";
import POWER_B from "./power-pairs-b.json";

const LESSON = LESSONS.find((l) => l.id === FRIEND_PLAY_LESSON_ID);
const STEPS = LESSON?.steps ?? [];
const PAGES = Object.keys(FRIEND_PLAY_EXAMPLES) as FriendConcept[];

/** 두 장 기준을 배운 앞 단원의 이름 */
const POWER_NAME = `「${LESSONS.find((l) => l.id === POWER_LESSON_ID)?.title}」`;

/** 그 주제의 설명 쪽 글 */
function bodyOf(page: FriendConcept): string[] {
  const record = JSON.stringify(
    exampleRecord(FRIEND_PLAY_EXAMPLES[page], true),
  );
  const at = STEPS.find(
    (s) => s.kind === "explain" && JSON.stringify(s.record) === record,
  );
  if (at?.kind !== "explain") throw new Error(`설명 쪽이 없다: ${page}`);
  return at.body;
}
const QUIZZES = [
  ...PAGES.flatMap((page) =>
    FRIEND_PLAY_PROBLEMS[page].map((problem) => ({ page, problem })),
  ),
  ...FRIEND_PLAY_MIXED.map((problem) => ({ page: "mixed" as const, problem })),
].map((q) => ({
  ...q,
  state: sceneState(q.problem),
  name: `${q.page} ${q.problem.concept} ${q.problem.answer}`,
}));
const EACH = QUIZZES.map((q) => [q.name, q] as const);
const SCENES: (readonly [string, FriendConcept, AnsweredScene])[] = [
  ...QUIZZES.map((q) => [q.name, q.problem.concept, q.problem] as const),
  ...PAGES.map((p) => [`설명 ${p}`, p, FRIEND_PLAY_EXAMPLES[p]] as const),
];

describe("다섯 손을 보이는 문제의 정답", () => {
  it.each(SCENES)(
    "%s: 내 차례이고, 공약을 지키는 카드는 하나뿐이며 그것이 답이다",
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
  it.each(SCENES)("%s", (_n, concept, scene) => {
    const s = sceneState(scene);
    const { round } = replayGame(scene.game);
    expect(round.friend).toBe(ME);
    expect(round.declarer).not.toBe(ME);
    const mighty = mightyIn(s);
    const [first] = playedOut(
      scene.game,
      scene.lines[scene.answer] as string,
    ).round.tricks.slice(s.trickIndex);
    const leading = s.trick.plays.length === 0;
    const passes = handsOver(s).map(moveKey);
    switch (concept) {
      // 야당이 이기고 있고, 마이티가 있는데 다른 카드로 이긴다
      case "other":
        expect(s.ruling[winningSeat(s)]).toBe(false);
        expect(s.hands[ME]).toContain(mighty);
        expect(scene.answer).not.toBe(mighty);
        expect(first?.winner).toBe(ME);
        break;
      // 주공이 이기고 있고, 마이티를 남긴 채 점수 카드를 싣는다
      case "load":
        expect(winningSeat(s)).toBe(round.declarer);
        expect(s.hands[ME]).toContain(mighty);
        expect(scene.answer).toMatch(/[AKQJ]$|10$/);
        expect(scene.answer).not.toBe(mighty);
        expect(first?.winner).toBe(round.declarer);
        break;
      // 야당이 이기고 있고 마이티로만 이길 수 있는데 아낀다
      case "save":
        expect(s.ruling[winningSeat(s)]).toBe(false);
        expect(winsNow(s).map(moveKey)).toEqual([mighty]);
        expect(scene.answer).not.toBe(mighty);
        break;
      // 야당이 이기고 있고 마이티로 이긴다
      case "spend":
        expect(s.ruling[winningSeat(s)]).toBe(false);
        expect(scene.answer).toBe(mighty);
        break;
      // 선인 내가 주공에게 선을 넘긴다
      case "pass":
        expect(leading).toBe(true);
        expect(passes).toContain(scene.answer);
        expect(first?.winner).toBe(round.declarer);
        break;
      // 주공에게 바로 넘길 수 있는데 먼저 이긴다
      case "keep":
        expect(leading).toBe(true);
        expect(passes.length).toBeGreaterThan(0);
        expect(passes).not.toContain(scene.answer);
        expect(first?.winner).toBe(ME);
        break;
    }
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르는 풀이는 정답을 고르지 못하고, 다른 개념 하나만 모르는 풀이는 정답만 고른다",
    (_n, { problem, state }) => {
      for (const c of PAGES) {
        const picks = friendBlindMoves(c, state).map(moveKey);
        if (c === problem.concept)
          expect(picks, c).not.toContain(problem.answer);
        else expect(picks, c).toEqual([problem.answer]);
      }
    },
  );

  it.each(EACH)("%s: 틀린 보기마다 이름 붙은 틀린 생각이 있다", (_n, q) => {
    const named = new Set(
      Object.values(FRIEND_WRONG_IDEAS).flatMap((idea) =>
        idea(q.state).map(moveKey),
      ),
    );
    for (const move of Object.keys(q.problem.lines))
      if (move !== q.problem.answer) expect(named).toContain(move);
  });

  it("틀린 생각이나 외운 답 하나로 묶음의 3분의 2 넘게 맞히지 못한다", () => {
    const ideas: Record<string, (s: EndState) => Move[]> = {
      ...FRIEND_WRONG_IDEAS,
      "마이티는 늘 아낀다": (s) =>
        movesOf(s).filter((m) => m.card !== mightyIn(s)),
      "점수 카드를 낸다": (s) =>
        movesOf(s).filter((m) => /[AKQJ]|10/.test(m.card)),
    };
    for (const [name, idea] of Object.entries(ideas))
      for (const [part, quizzes] of [
        ["전체", QUIZZES],
        ["섞인 문제", QUIZZES.filter((q) => q.page === "mixed")],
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

  it("마이티를 쥔 문제에서 마이티를 쓰는 답도, 아끼는 답도 3분의 2를 넘지 않는다", () => {
    const uses = QUIZZES.flatMap(({ problem, state }) => {
      const mighty = mightyIn(state);
      return mighty && mighty in problem.lines
        ? [problem.answer === mighty]
        : [];
    });
    for (const use of [true, false])
      expect(uses.filter((u) => u === use).length).toBeLessThanOrEqual(
        uses.length * (2 / 3),
      );
  });

  it("앞 단원에서 배운 「점수 카드가 두 장 이상 나왔으면 쓴다」만으로는 쓰기·아끼기 문제의 3분의 2 넘게 맞히지 못한다", () => {
    const right = QUIZZES.filter(({ problem }) =>
      ["save", "spend"].includes(problem.concept),
    ).map(({ problem, state }) => {
      const out = pointCards(state.trick.plays.map((p) => p.card)).length;
      return out >= 2 === (problem.concept === "spend");
    });
    expect(right.filter(Boolean).length).toBeLessThanOrEqual(
      right.length * (2 / 3),
    );
  });

  it("선 넘기기 문제에는 주공이 높은 카드로 이기는 판과 간을 쳐서 이기는 판이 모두 있다", () => {
    const ruffs = QUIZZES.filter(
      ({ problem }) => problem.concept === "pass",
    ).map(({ problem, state }) => {
      const trick = playedOut(
        problem.game,
        problem.lines[problem.answer] as string,
      ).round.tricks[state.trickIndex];
      const won = trick?.plays.find((p) => p.seat === trick.winner)?.card;
      return won?.charAt(0) !== problem.answer.charAt(0);
    });
    expect(new Set(ruffs)).toEqual(new Set([true, false]));
  });

  it("선 넘기기 연습에서 주공이 간을 쳐서 이기는 판은 야당이 무엇을 따라 내도 주공이 간을 쳐서 이긴다", () => {
    /** 야당은 낼 수 있는 카드를 모두, 우리 편은 가장 좋은 카드를 낸다 */
    const alwaysRuffs = (s: EndState, declarer: number, trick: number) => {
      if (s.trickIndex !== trick) return s.turn === declarer;
      const moves = s.ruling[s.turn] ? bestMoves(s) : movesOf(s);
      return moves.every(
        (m): boolean =>
          (s.turn !== declarer || m.card.charAt(0) === s.kiruda) &&
          alwaysRuffs(playMove(s, m), declarer, trick),
      );
    };
    const ruffs = FRIEND_PLAY_PROBLEMS.pass.flatMap((problem) => {
      const s = sceneState(problem);
      const { declarer } = replayGame(problem.game).round;
      if (declarer === null) throw new Error("주공이 없다");
      const suited = (s.hands[declarer] ?? []).some(
        (c) => c.charAt(0) === problem.answer.charAt(0),
      );
      const move = movesOf(s).find((m) => moveKey(m) === problem.answer);
      if (suited || !move) return [];
      return [alwaysRuffs(playMove(s, move), declarer, s.trickIndex)];
    });
    expect(ruffs).toEqual([true]);
  });

  it("가장 낮은 카드를 내는 것만으로는 선 넘기기 문제의 3분의 2 넘게 맞히지 못한다", () => {
    const RANKS = "23456789TJQKA";
    const rank = (move: string) =>
      RANKS.indexOf(move.slice(1).replace("10", "T"));
    const passes = QUIZZES.filter((q) => q.problem.concept === "pass");
    const hits = passes.filter(({ problem }) => {
      const lowest = Math.min(...Object.keys(problem.lines).map(rank));
      return rank(problem.answer) === lowest;
    });
    expect(hits.length).toBeLessThanOrEqual(passes.length * (2 / 3));
  });

  it("문제의 정답은 바로 앞 설명이 권한 카드와 다르고, 이웃한 두 문제의 정답도 다르다", () => {
    for (const { page, problem } of QUIZZES)
      if (page !== "mixed")
        expect(problem.answer).not.toBe(FRIEND_PLAY_EXAMPLES[page].answer);
    const answers = QUIZZES.map((q) => q.problem.answer);
    for (const [i, a] of answers.entries())
      if (i > 0) expect(a, QUIZZES[i]?.name).not.toBe(answers[i - 1]);
  });
});

describe("풀이 글", () => {
  // 남길 카드와 낼 카드를 견주는 문장은 수순이 아니라 손을 말해, 아래 시험이 따로 본다
  const LOWER = new RegExp(
    `(${CARD})[은는] (${PEOPLE_RE})의 (${CARD})보다 낮아 남겨도 이기기 어려우니, (${CARD})[이가] 아니라 (${CARD})[을를] 실어요\\.`,
  );
  // 「누가 다르게 냈다면」을 말하는 문장은 떼어서 그 수순과 견준다
  const WHYS = QUIZZES.flatMap(({ problem }) =>
    Object.entries(problem.why).flatMap(
      ([move, why]): [string, AnsweredScene, string][] => {
        const detours = problem.detours?.[move] ?? [];
        for (const { text } of detours) expect(why).toContain(text);
        return [
          [
            detours
              .reduce((rest, { text }) => rest.replace(text, ""), why)
              .replace(LOWER, ""),
            problem,
            problem.lines[move] as string,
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

  it("말하는 카드는 그 판에 있고, 말한 사람이 쥐거나 낸 카드다", () => {
    expect(
      sum((why, scene, line) => checkCards(why, scene, [line])),
    ).toBeGreaterThan(QUIZZES.length);
  });

  it("말하는 카드는 말한 턴에 나왔고, 이긴 사람도 맞다", () => {
    expect(sum(followTurns)).toBeGreaterThan(QUIZZES.length);
  });

  it("말하는 장수는 그 턴의 점수 카드 수이거나 공약과 견준 차다", () => {
    expect(sum(countTaken)).toBeGreaterThan(0);
  });

  it("다르게 냈다는 수순은 같은 카드로 시작하고, 공약을 지키는지와 같다고 말한 장수가 원래 수순과 같다", () => {
    let seen = 0;
    let samePoints = 0;
    for (const { problem } of QUIZZES)
      for (const [move, all] of Object.entries(problem.detours ?? {}))
        for (const { line, text } of all) {
          const points = [line, problem.lines[move] as string].map(
            (l) =>
              playedOut(problem.game, l).round.result?.rulingPoints as number,
          );
          const kept = points.map((p) => p >= goalOf(problem));
          expect(line.split(" ")[0]).toBe(move);
          expect(line).not.toBe(problem.lines[move]);
          expect(kept[0]).toBe(kept[1]);
          if (text.includes("얻는 장수는 같아요")) {
            expect(points[0]).toBe(points[1]);
            samePoints++;
          }
          seen++;
        }
    expect(seen).toBeGreaterThan(0);
    expect(samePoints).toBeGreaterThan(0);
  });

  it.each(PAGES)("%s 설명이 말하는 사람·카드·턴·장수도 그렇다", (page) => {
    // 앞 단원의 기준을 짚는 문단과 마이티를 빼고 견주는 문단의 장수는 바로 아래 두 시험이 본다
    const body = bodyOf(page).filter(
      (text) =>
        !text.startsWith(POWER_NAME) && !text.startsWith("마이티는 언제 쓰든"),
    );
    expect(
      followExample(body, FRIEND_PLAY_EXAMPLES[page]),
    ).toBeGreaterThanOrEqual(2);
  });

  it("앞 단원에서 배운 두 장 기준은 단원 이름과 비교한 조건을 밝히고, 그 단원의 글과 기록대로 말한다", () => {
    const said =
      /야당이 이기고 있는 턴에 점수 카드가 두 장 이상 나왔으면 (?:마이티를 )?쓰는 쪽이 나았어요/;
    expect(POWER_MEASURED.friendMighty).toMatch(said);
    expect(bodyOf("spend")[0]).toMatch(said);
    const last = Math.max(
      ...[POWER_A, POWER_B].flatMap(({ pairs }) =>
        [...pairs.friendMightyRich, ...pairs.friendMightyPoor].map(
          (p) => p[1] as number,
        ),
      ),
    );
    expect(last).toBe(7);
    const summary = STEPS.at(-1);
    const text = (summary?.kind === "explain" && summary.body.at(-1)) || "";
    expect(text).toMatch(
      /야당이 이기고 있는 턴에 점수 카드가 두 장 이상 나왔으면 마이티를 쓰는 쪽이 나았고, 한 장 이하면 어느 쪽이 나은지 뚜렷하지 않았어요\. 일곱째 턴까지만 비교했으니/,
    );
    for (const said of [bodyOf("spend")[0], text]) {
      expect(said).toContain(POWER_NAME);
      expect(said).toMatch(/손이 보이지 않는 판을 고수 컴퓨터끼리 .*평균/);
    }
    // 등급 이름은 화면에 나오지 않는다
    expect(lessonTexts(LESSON ? [LESSON] : []).join(" ")).not.toMatch(
      /입문|초급|중급|고급/,
    );
    expect(POWER_MEASURED.friendMighty).toContain(
      "한 장 이하면 어느 쪽이 나은지 뚜렷하지 않았어요.",
    );
  });

  it("아끼는 쪽이 마이티를 빼고 견준 장수는 두 수순에서 여당이 얻은 점수 카드 수다", () => {
    const scene = FRIEND_PLAY_EXAMPLES.save;
    const s = sceneState(scene);
    const mighty = mightyIn(s) as string;
    /** 이 턴과 뒤의 턴에서 마이티를 빼고 여당이 얻은 점수 카드 수 */
    const won = (move: string) => {
      const { round } = playedOut(scene.game, scene.lines[move] as string);
      const [now, ...later] = round.tricks
        .slice(s.trickIndex)
        .map((t) =>
          s.ruling[t.winner as number]
            ? pointCards(t.plays.map((p) => p.card)).filter((c) => c !== mighty)
                .length
            : 0,
        );
      return { now, later: later.reduce((a, b) => a + b, 0) };
    };
    expect(won(scene.answer)).toEqual({ now: 0, later: 8 });
    expect(won(mighty)).toEqual({ now: 1, later: 4 });
    // 아낄 때 이 턴에 빼앗기는 점수 카드
    const [lost] = playedOut(
      scene.game,
      scene.lines[scene.answer] as string,
    ).round.tricks.slice(s.trickIndex);
    expect(pointCards(lost?.plays.map((p) => p.card) ?? [])).toEqual(["HK"]);
    expect(bodyOf("save").at(-1)).toContain(
      "뒤의 두 턴에서 아끼면 여덟 장, 지금 쓰면 네 장을 얻어요. 아끼면 뒤에 네 장을 더 얻고, 이 턴에 빼앗기는 것은 ♥K 한 장이에요. 그래서 아껴요.",
    );
    expect(s.hands[seatOf("서연")]).toContain("SK");
    expect(bodyOf("save").at(-1)).toContain("♠9는 서연의 ♠K 때문에");
  });

  it("「내 ♣J」라고 말하는 카드는 내가 쥐고 있다", () => {
    let seen = 0;
    for (const [why, scene] of WHYS)
      for (const [text, card] of why.matchAll(
        new RegExp(`(?<![가-힣])내 (${CARD})`, "g"),
      )) {
        expect(sceneState(scene).hands[ME], `${why} (${text})`).toEqual(
          expect.arrayContaining(cardsIn(card as string)),
        );
        seen++;
      }
    expect(seen).toBeGreaterThan(0);
  });

  it("「마지막 턴에 남긴 ♥K로는 이기지 못하고」의 카드는 마지막 턴에 내가 냈고, 다른 사람이 이겼다", () => {
    let seen = 0;
    for (const [why, scene, line] of WHYS)
      for (const [text, card] of why.matchAll(
        new RegExp(
          `마지막 턴에 [^.]*남긴 (${CARD})(?:으로|로)는 이기지 못하고`,
          "g",
        ),
      )) {
        const last = playedOut(scene.game, line).round.tricks.at(-1);
        expect(last?.plays, text).toContainEqual(
          expect.objectContaining({
            seat: ME,
            card: cardsIn(card as string)[0],
          }),
        );
        expect(last?.winner, text).not.toBe(ME);
        seen++;
      }
    expect(seen).toBe(1);
  });

  it("「다음 턴에 누가 이 카드를 낼 때 내가 저 카드를 내면」은 다음 턴에 두 사람이 낸 카드다", () => {
    const says = new RegExp(
      `다음 턴에 (${PEOPLE_RE})[이가] (${CARD})[을를] 낼 때 (${CARD})[을를] 내면`,
      "g",
    );
    let seen = 0;
    for (const [why, scene, line] of WHYS)
      for (const [text, who, theirs, mine] of why.matchAll(says)) {
        const next = playedOut(scene.game, line).round.tricks[
          sceneState(scene).trickIndex + 1
        ];
        for (const [seat, card] of [
          [seatOf(who as string), theirs],
          [ME, mine],
        ] as const)
          expect(next?.plays, text).toContainEqual(
            expect.objectContaining({ seat, card: cardsIn(card as string)[0] }),
          );
        seen++;
      }
    expect(seen).toBeGreaterThan(0);
  });

  it("따라 내야 하는 카드는 그 사람에게 하나뿐인 그 무늬이고, 더 높은 카드를 쥐었다는 사람은 정말 쥐고 있다", () => {
    const RANKS = "23456789TJQKA";
    const rank = (card: string) =>
      RANKS.indexOf(card.slice(1).replace("10", "T"));
    const forced = new RegExp(
      `(${PEOPLE_RE})[은는] (${CARD})[을를] 따라 내야 해서 (?:더 높은 기루다로 )?간을 치지 못`,
      "g",
    );
    const higher = new RegExp(
      `(${PEOPLE_RE})[이가] 더 높은 [♠♥♣◆]를 쥐고 있어서, (${CARD})`,
      "g",
    );
    const seen = { forced: 0, higher: 0 };
    for (const { problem, state } of QUIZZES)
      for (const why of Object.values(problem.why)) {
        const read = (says: RegExp) =>
          [...why.matchAll(says)].map(([text, who, said]) => {
            const [card] = cardsIn(said as string);
            const hand = state.hands[seatOf(who as string)] ?? [];
            if (!card) throw new Error(text);
            const suited = hand.filter((c) => c.charAt(0) === card.charAt(0));
            return { text, card, hand, suited };
          });
        for (const { text, card, hand, suited } of read(forced)) {
          expect(suited, text).toEqual([card]);
          const kiruda = problem.game.goal.charAt(0);
          expect(hand.map((c) => c.charAt(0))).toContain(kiruda);
          seen.forced++;
        }
        for (const { text, card, suited } of read(higher)) {
          expect(Math.max(...suited.map(rank)), text).toBeGreaterThan(
            rank(card),
          );
          seen.higher++;
        }
      }
    expect(seen).toEqual({ forced: 2, higher: 2 });
  });

  it("한 사람에게 그 무늬가 그 카드뿐이라는 말과, 남길 카드보다 높은 카드를 누가 쥐었다는 말은 손과 같다", () => {
    const RANKS = "23456789TJQKA";
    const rank = (card: string) =>
      RANKS.indexOf(card.slice(1).replace("10", "T"));
    const only = new RegExp(
      `(${PEOPLE_RE})(?:의 [♠♥♣◆]는 (${CARD})뿐이라|[은는] (${CARD})[을를] 따라 내야 하고)`,
      "g",
    );
    const none = new RegExp(
      `(${PEOPLE_RE})(?:[와과] (${PEOPLE_RE}))?에게는 ([♠♥♣◆])도 기루다도 없어요`,
      "g",
    );
    const seen = { only: 0, none: 0, lower: 0 };
    for (const { problem, state } of QUIZZES)
      for (const [move, why] of Object.entries(problem.why)) {
        const hand = (who: string) => state.hands[seatOf(who)] ?? [];
        for (const [text, a, b, suit] of why.matchAll(none)) {
          // 이 턴에 따라 내야 하는 무늬를 말한다
          expect(cardLabel(state.trick.plays[0]?.card as Card)[0]).toBe(suit);
          for (const who of [a, b])
            if (who)
              for (const card of hand(who)) {
                expect(cardLabel(card)[0], text).not.toBe(suit);
                expect(card.charAt(0), text).not.toBe(state.kiruda);
              }
          seen.none++;
        }
        for (const [text, who, a, b] of why.matchAll(only)) {
          const [card] = cardsIn((a ?? b) as string);
          expect(
            hand(who as string).filter((c) => c.charAt(0) === card?.charAt(0)),
            text,
          ).toEqual([card]);
          seen.only++;
        }
        const said = LOWER.exec(why);
        if (!said) continue;
        const [low, high, other, load] = [1, 3, 4, 5].map(
          (i) => cardsIn(said[i] as string)[0] as string,
        ) as [string, string, string, string];
        expect(hand(said[2] as string)).toContain(high);
        expect(state.hands[ME]).toEqual(expect.arrayContaining([low, other]));
        expect([load, move]).toEqual([low, low]);
        for (const c of [high, other]) expect(c.charAt(0)).toBe(low.charAt(0));
        expect(rank(low)).toBeLessThan(rank(high));
        expect(rank(high)).toBeLessThan(rank(other));
        seen.lower++;
      }
    expect(seen).toEqual({ only: 3, none: 2, lower: 1 });
  });

  it("「뒤의 몇 턴」은 지금 턴 뒤에 남은 턴 수다", () => {
    const texts = [
      ...QUIZZES.flatMap(({ problem, state }) =>
        Object.values(problem.why).map((why) => [why, state] as const),
      ),
      ...PAGES.map(
        (page) =>
          [
            bodyOf(page).join(" "),
            sceneState(FRIEND_PLAY_EXAMPLES[page]),
          ] as const,
      ),
    ];
    let seen = 0;
    for (const [text, state] of texts)
      for (const [said, count] of text.matchAll(/뒤의 (\S+) 턴/g)) {
        const left = (state.hands[ME]?.length ?? 0) - 1;
        expect(count, said).toBe(["한", "두", "세"][left - 1]);
        seen++;
      }
    expect(seen).toBeGreaterThan(PAGES.length);
  });

  it("설명이 지금 이기고 있다고 말하는 사람이 이기고 있다", () => {
    let seen = 0;
    const says = new RegExp(`(${PEOPLE_RE})[이가] ${CARD}로 이기고 있`, "g");
    for (const page of PAGES)
      for (const [text, who] of bodyOf(page).join(" ").matchAll(says)) {
        const s = sceneState(FRIEND_PLAY_EXAMPLES[page]);
        expect(winningSeat(s), text).toBe(seatOf(who as string));
        seen++;
      }
    expect(seen).toBe(4);
  });

  it("마이티의 무늬라고 말한 무늬는 그 판의 마이티와 같고, 마지막 턴에 못 낸다는 카드는 표준 규칙의 조커다", () => {
    const keep = bodyOf("keep").join(" ");
    const suits = [
      ...keep.matchAll(/내 (.)가 마이티뿐이면|주공이 (.)로 이길 턴/g),
    ].map((m) => m[1] ?? m[2]);
    const mighty = cardLabel(
      mightyIn(sceneState(FRIEND_PLAY_EXAMPLES.keep)) as Card,
    );
    expect(suits).toEqual(suits.map(() => mighty.charAt(0)));
    expect(suits).toHaveLength(3);

    const all = lessonTexts(LESSON ? [LESSON] : []).join(" ");
    const last = all.match(
      /(\S+)[를을] 쥔 프렌드라면, 표준 규칙에서는 마지막 턴에 낼 수 없으니/,
    );
    expect(last?.[1]).toBe("조커");
    expect(RECORD_RULES.jokerInLastTrick).toBe(false);
  });

  it("설명은 한 쪽에 다섯 문단을 넘지 않고, 모든 글은 해요체 마침표 문장이다", () => {
    for (const s of STEPS)
      if (s.kind === "explain")
        expect(s.body.length, s.title).toBeLessThanOrEqual(5);
    // 단원 요약은 목록의 이름표라 문장이 아니다
    expect(toneProblems(lessonTexts(LESSON ? [LESSON] : []).slice(1))).toEqual(
      [],
    );
  });
});

describe("지름길", () => {
  const shown = STEPS.flatMap((s) => (s.kind === "quiz" ? [s] : []));

  it("단원의 문제는 고른 판 차례 그대로다", () => {
    expect(
      STEPS.flatMap((s) => FRIEND_PLAY_DATA.get(s)?.problem ?? []),
    ).toEqual(QUIZZES.map((q) => q.problem));
    expect(shown).toHaveLength(QUIZZES.length);
  });

  it("보기 겉모습·화면 자리·앞 문제 정답 자리로 맞힐 수 없다", () => {
    expect(optionShortcutFaults(shown)).toEqual([]);
    expect(answerSpreadFaults(shown)).toEqual([]);
    const slots = shown.map((s) => s.answer);
    const counts = shown.map((s) => s.options.length);
    expect(slotFaults(FRIEND_PLAY_LESSON_ID, slots, counts)).toEqual([]);
  });

  it("같은 무늬 두 장을 뺀 나머지 한 장을 고르면 3분의 2 넘게 맞히지 못한다", () => {
    for (const quizzes of [
      QUIZZES,
      QUIZZES.filter((q) => q.problem.concept === "pass"),
    ]) {
      const hits = quizzes
        .map(({ problem }) => {
          const moves = Object.keys(problem.lines);
          const odd = moves.filter(
            (m) =>
              moves.filter((x) => x.charAt(0) === m.charAt(0)).length === 1,
          );
          const picks = odd.length === 1 ? odd : moves;
          return picks.includes(problem.answer) ? 1 / picks.length : 0;
        })
        .reduce((a, b) => a + b, 0);
      expect(hits).toBeLessThanOrEqual(quizzes.length * (2 / 3));
    }
  });

  it("보기 차례를 단원이 정해, 다른 단원의 정답 자리를 바꾸지 않는다", () => {
    const others = LESSONS.filter((l) => l.id !== FRIEND_PLAY_LESSON_ID);
    const orders = new Map(lessonQuizOrders(LESSONS));
    orders.delete(FRIEND_PLAY_LESSON_ID);
    expect(orders).toEqual(lessonQuizOrders(others));
  });

  it("섞인 문제는 설명 한 쪽 뒤에 이어 나오고, 쓰는 개념이 서로 다르며, 그 쪽은 어느 방법인지 말하지 않는다", () => {
    const at = STEPS.flatMap((s, i) =>
      FRIEND_PLAY_DATA.get(s)?.page === "mixed" ? i : [],
    );
    const first = at[0] as number;
    expect(at).toEqual(at.map((_, i) => first + i));
    expect(FRIEND_PLAY_MIXED.map((p) => p.concept).sort()).toEqual(
      [...PAGES].sort(),
    );
    const intro = STEPS[first - 1];
    if (intro?.kind !== "explain") throw new Error("섞인 문제 앞 설명이 없다");
    expect(intro.body.join(" ")).toContain(
      "이어지는 여섯 문제는 다시 다섯 손이 모두 보이는 판이에요.",
    );
    for (const p of FRIEND_PLAY_MIXED) expect(p.game.hands).toHaveLength(5);
    expect(at).toHaveLength(6);
    expect(intro.body.join(" ")).not.toMatch(/아끼|싣|넘기|♠|♥|◆|♣/);
  });
});
