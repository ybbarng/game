// 마이티 입문 4·5(마이티와 조커, 조커콜, 공약 걸기): 보기 겉모습만 보는 풀이와 글을 본다. 정답과 개념은 단원마다 따로 본다.
import { describe, expect, it } from "vitest";

import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders } from "./answer-slots";
import { asidesOf } from "./aside-shortcuts-suite";
import { ELECTION_STEP_DATA } from "./election-lessons";
import { JOKER_STEP_DATA } from "./joker-lessons";
import { LESSONS, type Step } from "./lessons";
import { pairGuessFaults, repeatedAnswers } from "./neighbor-answers-suite";
import { answerSpreadFaults, optionShortcutFaults } from "./option-shortcuts";

type Quiz = Extract<Step, { kind: "quiz" }>;
const IDS = ["mighty", "jokerCall", "election"] as const;
const lessonOf = (id: string) => LESSONS.filter((l) => l.id === id);
const quizzesOf = (id: string) =>
  lessonOf(id).flatMap((l) =>
    l.steps.filter((s): s is Quiz => s.kind === "quiz"),
  );

describe("앞 문제의 정답 글만 보고 찍는 풀이", () => {
  it.each(LESSONS.map((l) => [l.title, l.id]))("%s", (_, id) => {
    expect(pairGuessFaults(quizzesOf(id))).toEqual([]);
  });

  it("두 보기 문제의 정답이 번갈아 나오거나 한쪽만 이어지면 잡는다", () => {
    const quiz = (yes: boolean) => ({
      options: ["할 수 있어요", "할 수 없어요"],
      answer: yes ? 0 : 1,
    });
    const faults = (sides: string) =>
      pairGuessFaults([...sides].map((s) => quiz(s === "O")));
    expect(faults("OXOXOX")).toEqual(["두 보기 「앞 정답 글과 반대」: 5/5"]);
    expect(faults("OOOOOO")).toEqual(["두 보기 「앞 정답 글과 같음」: 5/5"]);
    expect(faults("OOXXOX")).toEqual([]);
  });
});

describe.each(IDS)("%s", (id) => {
  it("보기 글로 고르거나 빼는 풀이와 정답 쏠림이 기준 안이다", () => {
    const orders = lessonQuizOrders(LESSONS).get(id) ?? [];
    const problems = lessonOf(id).flatMap((l) =>
      l.steps.flatMap((step, i) => {
        const order = orders[i];
        return step.kind === "quiz" && order
          ? [
              {
                options: order.map((o) => step.options[o] as string),
                answer: order.indexOf(step.answer),
              },
            ]
          : [];
      }),
    );
    expect(problems).toHaveLength(quizzesOf(id).length);
    expect(optionShortcutFaults(problems)).toEqual([]);
    expect(answerSpreadFaults(problems)).toEqual([]);
  });

  it("보기가 셋 이상인 이웃한 두 문제의 정답 글은 다르다", () => {
    expect(repeatedAnswers(quizzesOf(id))).toEqual([]);
  });

  it("물음 앞 문장은 판 상황만 말하고, 규칙을 알려 주지 않는다", () => {
    const hints = quizzesOf(id)
      .filter((q) => JOKER_STEP_DATA.has(q) || ELECTION_STEP_DATA.has(q))
      .flatMap((q) => asidesOf(q.question))
      .filter((s) => /규칙|수 있어요|수 없어요|야 해요|때문/.test(s));
    expect(hints).toEqual([]);
  });

  it("설명은 한 쪽에 다섯 문단을 넘지 않고, 글은 해요체 마침표 문장이다", () => {
    for (const step of lessonOf(id).flatMap((l) => l.steps))
      if (step.kind === "explain")
        expect(step.body.length, step.title).toBeLessThanOrEqual(5);
    expect(toneProblems(lessonTexts(lessonOf(id)).slice(1))).toEqual([]);
  });
});
