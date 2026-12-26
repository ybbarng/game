// 마이티 고급 4 「프렌드의 운영」의 판(friend-play-boards.ts). 정답과 풀이는 끝까지 읽어(end-scenes-suite.ts) 다시 구한다.
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import {
  type AnsweredScene,
  checkCards,
  countTaken,
  expectBestLines,
  expectDealt,
  expectOneAnswer,
  followTurns,
  goalOf,
  moveKey,
  sceneState,
  winningSeat,
} from "./end-scenes-suite";
import { playedOut } from "./endgame-lessons";
import { type EndState, type Move, movesOf } from "./endgame-solver-suite";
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
import { ME, replayGame } from "./mighty-record";
import { mightyIn } from "./power-ideas-suite";

const PAGES = Object.keys(FRIEND_PLAY_EXAMPLES) as FriendConcept[];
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
  // 「누가 다르게 냈다면」을 말하는 문장은 떼어서 그 수순과 견준다
  const WHYS = QUIZZES.flatMap(({ problem }) =>
    Object.entries(problem.why).flatMap(
      ([move, why]): [string, AnsweredScene, string][] => {
        const detours = problem.detours?.[move] ?? [];
        for (const { text } of detours) expect(why).toContain(text);
        return [
          [
            detours.reduce((rest, { text }) => rest.replace(text, ""), why),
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

  it("다르게 냈다는 수순은 같은 카드로 시작하고, 공약을 지키는지가 원래 수순과 같다", () => {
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

  it("해요체 마침표 문장이다", () => {
    expect(
      toneProblems(QUIZZES.flatMap((q) => Object.values(q.problem.why))),
    ).toEqual([]);
  });
});
