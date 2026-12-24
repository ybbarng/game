// 배우기 문제의 정답을 큐브로 다시 구해 `answer`가 가리키는 보기와 견주는 시험 틀. 표마다 시험 파일 하나가 부른다.
import { solvedCube } from "@game/cube-engine";
import { describe, expect, it } from "vitest";

import { reps } from "./beginner-path";
import { look, pictureOf, type Quiz, quizOf, turn } from "./quiz-fixture";
import {
  back,
  type QuizTable,
  type Read,
  type Says,
  TIMES,
  type Try,
} from "./quiz-read-fixture";

const TOKEN = /(?:\d(?:-\d)?)?[URFDLBMESxyzurfdlb]w?(?:2'?|')?(?![A-Za-z·])/g;

/** 보기의 글을 칠 수로 바꾼다 */
function movesOf(choice: string, t: Try, start: ReturnType<typeof look>) {
  const said = t.moves?.[choice];
  if (said !== undefined)
    return typeof said === "function" ? said(start) : [said].flat();
  const times = TIMES.findIndex((w) => w && choice.includes(`${w} 번`));
  let text = choice;
  for (const [name, alg] of Object.entries(t.names ?? {}))
    text = text.replace(name, ` ${alg} `);
  const alg = text.match(TOKEN)?.join(" ");
  const base = t.base && (choice.includes("거꾸로") ? back(t.base) : t.base);
  const one = alg ?? base;
  if (!one) throw new Error(`수를 못 읽었다: ${choice}`);
  return [reps(one, times > 0 ? times : 1)];
}

/** 읽은 답(여럿이면 어느 말이든)과 같은 보기 하나. 똑같은 것이 없으면 그 글이 든 보기 */
function choiceOf(quiz: Quiz, wanted: string[]): string {
  const same = quiz.choices.filter((c) => wanted.includes(c));
  const found = same.length
    ? same
    : quiz.choices.filter((c) => wanted.some((w) => c.includes(w)));
  return found.length === 1
    ? (found[0] as string)
    : `맞는 보기 ${found.length}개(읽은 답: ${wanted.join(" / ")})`;
}

const checkSays = (quiz: Quiz, says: Says | undefined) => {
  for (const s of says?.(pictureOf(quiz)) ?? [])
    expect(quiz.question).toContain(s);
};

function checkRead([lesson, text, answer, says]: Read) {
  const quiz = quizOf(lesson, text);
  checkSays(quiz, says);
  // 그림을 읽지 않는 답(개수·공식의 성질)은 섞는 그림이어도 된다
  const p = answer.length === 0 ? look(3, solvedCube(3)) : pictureOf(quiz);
  expect(choiceOf(quiz, [answer(p, quiz)].flat())).toBe(quiz.answer);
}

export function quizAnswersSuite({ read, data, tries, situation }: QuizTable) {
  if (read.length)
    describe("그림에서 읽은 답이 정답이다", () => {
      it.each(read)("%s: %s", (...row) => checkRead(row));
    });

  if (data.length)
    describe("단계·공식 목록에서 읽은 답이 정답이다", () => {
      it.each(data)("%s: %s", (...row) => checkRead(row));
    });

  if (tries.length)
    describe("칠 수 있는 보기 가운데 정답만 목표에 닿는다", () => {
      it.each(tries)("$lesson: $text", (t) => {
        const quiz = quizOf(t.lesson, t.text);
        checkSays(quiz, t.says);
        const start = pictureOf(quiz);
        // 보기의 글을 고치면 칠 수도 다시 보게 한다
        const untried = Object.keys(t.untried ?? {});
        for (const said of [...Object.keys(t.moves ?? {}), ...untried])
          expect(quiz.choices).toContain(said);
        expect(untried).not.toContain(quiz.answer);
        /** 목표에 닿는 가장 짧은 수. 닿지 않으면 Infinity */
        const cost = (c: string) =>
          Math.min(
            ...movesOf(c, t, start)
              .filter((alg) =>
                t.goal(
                  look(
                    start.size,
                    turn(start.size, start.state, `${alg} ${t.rest ?? ""}`),
                  ),
                  start,
                ),
              )
              .map((alg) => alg.split(" ").filter(Boolean).length),
          );
        const tried = quiz.choices.filter((c) => !untried.includes(c));
        const works = tried.filter((c) => cost(c) < Number.POSITIVE_INFINITY);
        if (t.fewest) {
          expect(works).toEqual(quiz.choices);
          const least = Math.min(...works.map(cost));
          expect(works.filter((c) => cost(c) === least)).toEqual([quiz.answer]);
        } else expect(works).toEqual([quiz.answer]);
      });
    });

  if (situation.length)
    describe("물음이 말한 상황이 그림에 있다", () => {
      it.each(situation)("%s: %s", (lesson, text, says) => {
        checkSays(quizOf(lesson, text), says);
      });
    });
}
