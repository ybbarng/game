// 수 배우기 글의 말투: 해설·안내·설명 문장은 해요체 + 마침표(docs/standing-rules.md 3절, study/tone.ts)
import { describe, expect, it } from "vitest";

import { lessonTexts, lineTexts, toneProblems } from "@/study/tone";

import { ENDGAME_SETS, endgamePages, methodSteps } from "./endgame";
import { CHESS_OPENING_SETS, CHESS_OPENINGS } from "./openings";
import { CHESS_PUZZLE_SETS } from "./puzzles";
import { explainReading, READING_SETS, readingHint } from "./reading";
import {
  explainEndgame,
  explainMate,
  explainOutside,
  puzzleState,
  solutionMove,
} from "./study";
import { CHESS_STUDY_UNITS } from "./study-order";
import { explainTactic } from "./tactics";
import { CHESS_LESSONS } from "./tutorial";

describe("체스 수 배우기 글 말투", () => {
  it("문제 묶음·오프닝 등급·단원 소개는 해요체 문장이다", () => {
    expect(
      toneProblems([
        ...CHESS_PUZZLE_SETS.map((s) => s.summary),
        ...CHESS_OPENING_SETS.map((s) => s.summary),
        ...CHESS_STUDY_UNITS.map((u) => u.summary),
      ]),
    ).toEqual([]);
  });

  it("모든 문제의 해설 문장이 해요체 + 마침표다", () => {
    const lines = CHESS_PUZZLE_SETS.flatMap((s) =>
      s.puzzles.flatMap((p) => {
        const pos = puzzleState(p).position;
        const move = solutionMove(p);
        if (p.kind === "tactic")
          return explainTactic(pos, move, p.tactic, p.line, p.more);
        if (p.kind === "endgame") return explainEndgame(pos, move);
        if (p.kind === "outside") return explainOutside(pos, move);
        return explainMate(pos, move);
      }),
    );
    expect(toneProblems(lines)).toEqual([]);
  });

  it("오프닝 수순 소개와 수마다 설명이 해요체 + 마침표다", () => {
    expect(toneProblems(lineTexts(CHESS_OPENINGS))).toEqual([]);
  });

  it("판 읽기 묶음 소개·설명 쪽·퀴즈 물음·해설·틀렸을 때 도움말이 해요체 + 마침표다", () => {
    expect(
      toneProblems(
        READING_SETS.flatMap((s) => [
          s.summary,
          ...s.pages.flatMap((p) => p.body),
          ...s.quizzes.flatMap((q) => [
            q.question,
            ...explainReading(q),
            readingHint(q.ask),
          ]),
        ]),
      ),
    ).toEqual([]);
  });

  it("배우기 단원 글이 해요체 + 마침표다", () => {
    expect(toneProblems(lessonTexts(CHESS_LESSONS))).toEqual([]);
  });

  it("엔드게임 묶음 소개·단원 쪽 글·방법 단계 설명이 해요체 + 마침표다", () => {
    // 묶음 목록에서 읽어 새 끝내기 단원도 저절로 본다
    const pieces = ENDGAME_SETS.map((s) => s.piece);
    expect(pieces).toContain("PH");
    expect(
      toneProblems([
        ...ENDGAME_SETS.map((s) => s.summary),
        ...pieces.flatMap((p) => endgamePages(p).flatMap((page) => page.body)),
        ...pieces.flatMap((p) => methodSteps(p).map((s) => s.text)),
      ]),
    ).toEqual([]);
  });
});
