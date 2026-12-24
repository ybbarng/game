// 배우기 문제의 그림을 엔진으로 읽는 시험 도구. 그림이 물음과 같은지(quiz-pictures.test.ts)와 정답이 큐브로 다시 구한 답과
// 같은지(quiz-answers-*.test.ts)가 함께 쓴다.
import {
  applyMoves,
  cubeTopology,
  faceColors,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

import { COURSES } from "./courses";
import type { LessonStep } from "./types";

export const FACE = "URFDLB";

const seen = new Set<string>();

/** 모든 강의 문제(여러 강의에 든 강은 한 번) */
export const QUIZZES = COURSES.flatMap((c) =>
  c.lessons.flatMap((l) => {
    if (seen.has(l.id)) return [];
    seen.add(l.id);
    return l.steps.flatMap((step, i) =>
      step.quiz
        ? [
            {
              where: `${l.id} ${i + 1}쪽`,
              lesson: l.id,
              size: l.size as number,
              step: step as LessonStep,
              question: step.quiz.question,
              choices: step.quiz.choices as readonly string[],
              answer: step.quiz.choices[step.quiz.answer] as string,
            },
          ]
        : [],
    );
  }),
);
export type Quiz = (typeof QUIZZES)[number];

/** 그 강(물음이 같은 문제가 여럿이면 「강 id n쪽」)에서 물음에 이 글이 든 문제 하나(물음이 똑같은 것이 먼저) */
export function quizOf(lesson: string, text: string): Quiz {
  const near = QUIZZES.filter(
    (q) =>
      (q.lesson === lesson || q.where === lesson) && q.question.includes(text),
  );
  const same = near.filter((q) => q.question === text);
  const found = same.length ? same : near;
  if (found.length !== 1)
    throw new Error(
      `「${text}」가 든 ${lesson} 문제가 ${found.length}개: ${found.map((q) => q.where).join(", ")}`,
    );
  return found[0] as Quiz;
}

export const turn = (size: number, state: PuzzleState, alg: string) =>
  alg.trim() ? applyMoves(size, state, parseMoves(size, alg)) : state;

/** 문제의 그림. 그림을 정하지 않은 문제는 화면처럼 맞춘 큐브 */
export function pictureOf({ size, step, where }: Quiz) {
  const setup = step.setup;
  if (setup && !("alg" in setup)) throw new Error(`섞는 그림이다: ${where}`);
  return look(size, turn(size, solvedCube(size), setup?.alg ?? ""));
}

/** 그 큐브의 스티커 색 읽기 */
export function look(size: number, state: PuzzleState) {
  const topo = cubeTopology(size);
  const colors = faceColors(size, state);
  /** 면과 좌표(x 오른쪽, y 위, z 앞. 가장자리 면의 좌표는 그대로 두고 나머지 둘만 견준다)의 스티커 색 */
  const at = (face: string, x: number, y: number, z: number) => {
    const p = topo.stickers.findIndex(
      (s) =>
        FACE[s.face] === face &&
        [x, y, z].every((v, k) => {
          const axis = { U: 1, D: 1, F: 2, B: 2, R: 0, L: 0 }[face];
          return k === axis || s.position[k] === v;
        }),
    );
    if (p < 0) throw new Error(`자리 없음 ${face} ${x},${y},${z}`);
    return colors[p] as number;
  };
  return { size, state, at, colors, topo };
}
export type Look = ReturnType<typeof look>;

/** 큰 큐브 가운데 줄 날개: 줄(앞-오른쪽 등)과 위·아래 → 두 면의 색 */
export function wing(
  p: Look,
  line: "FR" | "FL" | "BR" | "BL",
  y: number,
  edge: number,
): number[] {
  const x = line[1] === "R" ? edge : -edge;
  const z = line[0] === "F" ? edge : -edge;
  return [
    p.at(line[0] as string, x, y, 0),
    p.at(line[1] as string, 0, y, z),
  ].sort();
}
