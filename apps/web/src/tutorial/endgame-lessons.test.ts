// 마이티 고급 1 「판 끝 읽기」(endgame-lessons.ts). 정답과 풀이 수순은 단원이 적어 둔 것을 믿지 않고, 다섯 손을 모두 알 때 서로
// 최선으로 두는 값을 끝까지 읽어(endgame-solver-suite.ts, 그 도구는 endgame-solver.test.ts가 엔진으로 확인) 다시 구한다.
// 판은 나눠 준 패부터 선거·바닥 카드·프렌드·낸 카드까지 엔진으로 다시 두어, 실제로 나올 수 있는 판인지 본다.
import {
  type Action,
  type Card,
  countPoints,
  createMatch,
  fullDeck,
  type Kiruda,
  type MatchState,
  step,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { obj } from "@/lib/josa";
import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders } from "./answer-slots";
import { asideGroups, asideShortcutFaults } from "./aside-shortcuts-suite";
import {
  blindMoves,
  plainDumps,
  WRONG_CALLS,
  WRONG_IDEAS,
} from "./endgame-ideas-suite";
import {
  ENDGAME_EXAMPLES,
  ENDGAME_PROBLEMS,
  ENDGAME_STEP_DATA,
  type EndConcept,
  type EndScene,
  playedOut,
} from "./endgame-lessons";
import {
  EndReader,
  type EndState,
  endStateOf,
  type Move,
  playMove,
} from "./endgame-solver-suite";
import { LESSONS } from "./lessons";
import { ME, playAction, RECORD_RULES, replayGame } from "./mighty-record";
import { answerSpreadFaults, optionShortcutFaults } from "./option-shortcuts";

const LESSON = LESSONS.find((l) => l.id === "endgame-open");
const CONCEPTS: EndConcept[] = [
  "top",
  "mate",
  "pass",
  "last",
  "dump",
  "win",
  "joker",
  "call",
];
const key = (m: Move) =>
  `${m.card}${m.jokerSuit ? `>${m.jokerSuit}` : ""}${m.jokerCall ? "!" : ""}`;

const QUIZZES = (LESSON?.steps ?? []).flatMap((s, i) => {
  if (s.kind !== "quiz") return [];
  const data = ENDGAME_STEP_DATA.get(s);
  if (!data) throw new Error(`판이 없는 퀴즈: ${i + 1}쪽`);
  const state = endStateOf(replayGame(data.game));
  return [
    { step: s, data, state, name: `${i + 1}쪽 ${data.concept} ${data.answer}` },
  ];
});
const EACH = QUIZZES.map((q) => [q.name, q] as const);
const SCENES: [string, EndScene & { answer: string }][] = [
  ...QUIZZES.map(
    (q) => [q.name, q.data] as [string, EndScene & { answer: string }],
  ),
  ...Object.entries(ENDGAME_EXAMPLES).map(
    ([k, g]) => [`설명 ${k}`, g] as [string, EndScene & { answer: string }],
  ),
];

const goalOf = (scene: EndScene) =>
  replayGame(scene.game).round.goal?.score as number;

describe("정답", () => {
  it.each(SCENES)(
    "%s: 공약을 지키는(막는) 수는 하나뿐이고 그것이 답이다",
    (_n, scene) => {
      const state = endStateOf(replayGame(scene.game));
      const goal = goalOf(scene);
      const values = new EndReader().values(state);
      const good = values.filter((v) => v.value >= goal === state.ruling[ME]);
      expect(good.map((v) => key(v.move))).toEqual([scene.answer]);
      // 낼 수 있는 카드가 보기와 빠짐없이 같다
      expect(Object.keys(scene.lines).sort()).toEqual(
        values.map((v) => key(v.move)).sort(),
      );
    },
  );

  it.each(SCENES)(
    "%s: 풀이에 적은 수순은 첫 카드 뒤로 모두가 자기 편에 가장 좋은 카드만 낸다",
    (_n, scene) => {
      const start = endStateOf(replayGame(scene.game));
      const reader = new EndReader();
      const best = new Map(
        reader.values(start).map((v) => [key(v.move), v.value]),
      );
      for (const [first, line] of Object.entries(scene.lines)) {
        const moves = line.replaceAll(" / ", " ").split(" ").map(playAction);
        expect(key(moves[0] as Move)).toBe(first);
        let now: EndState = start;
        for (const move of moves) {
          now = playMove(now, move);
          if (now.trickIndex < 10)
            expect(reader.value(now), `${first}: ${key(move)}`).toBe(
              best.get(first),
            );
        }
        expect(now.taken).toBe(best.get(first));
        expect(playedOut(scene.game, line).round.result?.rulingPoints).toBe(
          best.get(first),
        );
      }
    },
  );

  it("풀이의 장수와 공약을 지키는지는 판 끝 셈과 같다", () => {
    for (const { step: quiz, data } of QUIZZES) {
      const goal = goalOf(data);
      const taken = endStateOf(replayGame(data.game)).taken;
      for (const [i, line] of Object.values(data.lines).entries()) {
        const total = playedOut(data.game, line).round.result
          ?.rulingPoints as number;
        const text = quiz.outcomes?.[i]?.text as string;
        expect(text).toContain(
          total > taken
            ? `여당은 ${total - taken}장을 더`
            : "여당은 점수를 더 얻지 못해",
        );
        const kept = `공약 ${obj(String(goal))}`;
        expect(text).toContain(
          total >= goal
            ? `모두 ${total}장이고, ${kept} 지켜요.`
            : `모두 ${total}장이라, ${kept} 지키지 못해요.`,
        );
      }
      expect(quiz.explain).toBe(quiz.outcomes?.[quiz.answer]?.text);
    }
  });

  it("풀이 표의 턴마다 적은 장수는 그 턴에 나온 점수 카드이고, 표의 첫 턴 번호가 맞다", () => {
    for (const { step: quiz, state } of QUIZZES)
      for (const { record } of quiz.outcomes ?? []) {
        expect(record.from).toBe(state.trickIndex + 1);
        expect(record.tricks).toHaveLength(10 - state.trickIndex);
        expect(record.facts).toEqual(
          record.tricks.map((t, i) => {
            const side = state.ruling[t.winner as number] ? "여당" : "야당";
            const n = countPoints(t.plays.map((p) => p.card));
            return `${state.trickIndex + 1 + i}턴 ${side} ${n}장`.replaceAll(
              " ",
              "\u00a0",
            );
          }),
        );
      }
  });

  it("물음 표는 다섯 손과 여당이 얻은 장수를 엔진 그대로 보인다", () => {
    for (const { step: quiz, state } of QUIZZES) {
      expect(quiz.record?.open?.map((h) => [...h].sort())).toEqual(
        state.hands.map((h) => [...h].sort()),
      );
      expect(quiz.record?.facts).toContain(`여당 ${state.taken}장`);
      expect(quiz.record?.seats.map((s) => s.role !== "야당")).toEqual(
        state.ruling,
      );
    }
  });
});

describe("실제로 나올 수 있는 판", () => {
  const act = (state: MatchState, action: Action): MatchState => {
    const result = step(state, state.round.turn as number, action);
    if (!result.ok)
      throw new Error(`${JSON.stringify(action)}: ${result.error}`);
    return result.state;
  };

  it.each(SCENES)(
    "%s: 52장과 조커를 나눠, 주공이 선거에서 그 공약을 부르고 이긴 뒤 바닥 카드를 묻고 여기까지 둔다",
    (_n, { game }) => {
      const hands = game.hands.map((h) => h.split(" ") as Card[]);
      const kitty = game.kitty.split(" ") as Card[];
      expect([...hands.flat(), ...kitty].sort()).toEqual(fullDeck().sort());
      let { state } = createMatch({
        rules: RECORD_RULES,
        seed: 1,
        firstBeginner: game.declarer,
        presetDeal: { hands, kitty },
      });
      const [, kiruda, score] = /^(\D+)(\d+)$/.exec(game.goal) ?? [];
      const goal = { kiruda: kiruda as Kiruda, score: Number(score) };
      while (state.round.phase === "election")
        state = act(
          state,
          state.round.turn === game.declarer && !state.round.election.goal
            ? { type: "bid", goal }
            : { type: "pass" },
        );
      expect(state.round.declarer).toBe(game.declarer);
      state = act(state, {
        type: "exchange",
        goal,
        discard: game.buried.split(" ") as Card[],
      });
      state = act(state, {
        type: "friend",
        friend: { kind: "card", card: game.friend as Card },
      });
      for (const text of game.tricks.flatMap((t) => t.split(" ")))
        state = act(state, playAction(text));
      expect(endStateOf(state)).toEqual(endStateOf(replayGame(game)));
    },
  );
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르는 풀이는 틀리고, 다른 개념 하나만 모르는 풀이는 정답만 고른다",
    (_n, { data, state }) => {
      for (const c of CONCEPTS) {
        const picks = blindMoves(c, state).map(key);
        if (c === data.concept) expect(picks, c).not.toContain(data.answer);
        else expect(picks, c).toEqual([data.answer]);
      }
    },
  );

  it.each(EACH)("%s: 틀린 보기마다 이름 붙은 틀린 생각이 있다", (_n, q) => {
    const ideas = q.data.concept === "call" ? WRONG_CALLS : WRONG_IDEAS;
    const named = new Set(
      Object.values(ideas).flatMap((idea) => idea(q.state).map(key)),
    );
    for (const move of Object.keys(q.data.lines))
      if (move !== q.data.answer) expect(named).toContain(move);
  });

  it("틀린 생각 하나로 묶음의 3분의 2 넘게 맞히지 못한다", () => {
    for (const [name, idea] of Object.entries(WRONG_IDEAS)) {
      // 「내가 이기는 턴만 센다」는 같은 편이 없는 듯 끝까지 읽는 풀이라, 맡기기 문제가 아니면 맞는 것이 옳다(위 개념 짝 시험)
      if (name === "내가 이기는 턴만 센다") continue;
      const cards = QUIZZES.filter((q) => q.data.concept !== "call");
      const hits = cards.reduce((sum, q) => {
        const picks = idea(q.state).map(key);
        return sum + (picks.includes(q.data.answer) ? 1 / picks.length : 0);
      }, 0);
      expect(hits, name).toBeLessThanOrEqual(cards.length * (2 / 3));
    }
  });

  it("「기루다도 점수 카드도 아닌 카드를 버린다」만으로는 버릴 카드 문제의 절반만 맞는다", () => {
    const dumps = QUIZZES.filter((q) => q.data.concept === "dump");
    const right = dumps.filter((q) => {
      const picks = plainDumps(q.state)?.map(key) ?? [];
      return picks.length === 1 && picks[0] === q.data.answer;
    });
    expect(right.map((q) => q.data.answer)).toEqual(["S4", "C7"]);
    expect(dumps).toHaveLength(4);
  });

  it("선 넘기기 문제는 여당인 판과 야당인 판이 하나씩이고, 정답을 내면 이긴 같은 편이 선이 된다", () => {
    const passes = QUIZZES.filter((q) => q.data.concept === "pass");
    expect(passes.map((q) => q.state.ruling[ME])).toEqual([false, true]);
    for (const { data, state } of passes) {
      const line = data.lines[data.answer] as string;
      let now = state;
      for (const card of (line.split(" / ")[0] as string).split(" "))
        now = playMove(now, playAction(card));
      expect(now.turn).not.toBe(ME);
      expect(now.ruling[now.turn]).toBe(state.ruling[ME]);
      // 나나 상대편이 선이었다면 목표를 이루지 못한다
      const goal = goalOf(data);
      for (const [seat, ruling] of state.ruling.entries())
        if (seat === ME || ruling !== state.ruling[ME]) {
          const other = {
            ...now,
            turn: seat,
            trick: { ...now.trick, leader: seat },
          };
          const kept = new EndReader().value(other) >= goal;
          expect(kept, `${data.answer} 뒤 ${seat}번 선`).not.toBe(
            state.ruling[ME],
          );
        }
    }
  });

  it("개념을 모두 묻고, 여당인 판과 야당인 판이 모두 셋 이상이다", () => {
    expect(new Set(QUIZZES.map((q) => q.data.concept))).toEqual(
      new Set(CONCEPTS),
    );
    expect(QUIZZES).toHaveLength(Object.values(ENDGAME_PROBLEMS).flat().length);
    const mine = QUIZZES.filter((q) => q.state.ruling[ME]).length;
    expect(mine).toBeGreaterThanOrEqual(3);
    expect(QUIZZES.length - mine).toBeGreaterThanOrEqual(3);
  });
});

describe("지름길", () => {
  const orders = lessonQuizOrders(LESSONS).get("endgame-open") ?? [];
  const shown = (LESSON?.steps ?? []).flatMap((s, i) => {
    const order = orders[i];
    return s.kind === "quiz" && order
      ? [
          {
            options: order.map((o) => s.options[o] as string),
            answer: order.indexOf(s.answer),
          },
        ]
      : [];
  });

  it("보기 겉모습·화면 자리·앞 문제 정답 자리로 맞힐 수 없다", () => {
    expect(shown).toHaveLength(QUIZZES.length);
    expect(optionShortcutFaults(shown)).toEqual([]);
    expect(answerSpreadFaults(shown)).toEqual([]);
  });

  it("물음 앞 문장으로 답을 좁힐 수 없다", () => {
    expect(
      asideShortcutFaults(asideGroups(LESSON?.steps ?? [], () => "카드")),
    ).toEqual([]);
  });

  it("이웃한 두 문제의 정답 글이 다르다", () => {
    const right = QUIZZES.map((q) => q.step.options[q.step.answer]);
    for (const [i, r] of right.entries())
      if (i > 0) expect(r).not.toBe(right[i - 1]);
  });

  it("바로 앞 설명이 권한 카드와 같은 끗수나 같은 무늬 부르기를 고르면 맞는 문제가 없다", () => {
    const steps = LESSON?.steps ?? [];
    const examples = Object.values(ENDGAME_EXAMPLES);
    // 카드는 끗수만, 부르기는 무늬가 기루다인지로 견준다
    const look = ({ answer, game }: EndScene & { answer: string }) => {
      const suit = playAction(answer).jokerSuit;
      return suit ? `부르기 ${suit === game.goal[0]}` : answer.slice(1);
    };
    const copied = QUIZZES.flatMap((q) => {
      const before = steps[steps.indexOf(q.step) - 1];
      if (before?.kind !== "explain") return [];
      const open = JSON.stringify(before.record?.open);
      const example = examples.find(
        (e) =>
          JSON.stringify(
            [...(replayGame(e.game).round.hands ?? [])].map((h) =>
              [...h].sort(),
            ),
          ) === JSON.stringify(before.record?.open?.map((h) => [...h].sort())),
      );
      if (!example) throw new Error(`설명 판이 없음: ${open}`);
      return [{ name: q.name, same: look(example) === look(q.data) }];
    });
    expect(copied).toHaveLength(9);
    expect(copied.filter((c) => c.same)).toEqual([]);
  });

  it("설명에 쓴 판을 문제로 다시 내지 않는다", () => {
    const used = SCENES.map(([, s]) => JSON.stringify(s.game));
    expect(new Set(used).size).toBe(used.length);
  });
});

describe("글", () => {
  it("설명은 한 쪽에 다섯 문단을 넘지 않는다", () => {
    for (const s of LESSON?.steps ?? [])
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
