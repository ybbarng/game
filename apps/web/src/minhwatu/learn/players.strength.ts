/*
 * 민화투 「인원에 따라」 판단 조사와 장면 고르기(players-select-suite.ts). 둘이서·넷이서 판을 컴퓨터 중수끼리 두고 「인원」으로
 * 갈리는 장면마다 굴려 보고 고수 컴퓨터를 돌리고, 퀴즈를 다시 고르느라 몇 분 걸려(이 맥에서 기록 약 4분, 퀴즈 다시 고르기 약
 * 12분(문제 수 차례마다 찾기 약 6분, 가장 적게 걸린 배치 찾기 약 6분), 모두 약 16분)
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/minhwatu/learn/players.strength.ts`로
 * 돈다(단위 시험 밖). 단위 시험 players-lessons.test.ts는 기록(players-bench.json)이 지금 소스 지문에 맞는지, 단원 글 숫자가
 * 기록에서 나온 것인지 본다.
 *
 * 기록 새로 만들기: 엔진·컴퓨터 판단·판정·고르기 셈을 바꾸면 `UPDATE=1`을 주고 돌린다. 기록 파일을 새로 쓴다
 * (그 뒤 `pnpm exec biome format --write`로 줄을 맞춘다). 그냥 돌리면 다시 세어 기록과 같은지 본다.
 *
 * 판단 문제는 기준을 지키는 넷을 찾지 못해 두지 않았다(후보 모두 정답이 「가져오는 카드 점수가 가장 큰 보기」다). 기록에는 그 근거
 * (후보 수와 꼴, 조합 찾기 결과)를 남긴다.
 */
import { writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import RECORD from "./players-bench.json";
import { PLAYERS_QUIZZES, playersLessonWith } from "./players-lessons";
import {
  leastFaultQuizzes,
  PLAYERS_SLOT_EXCEPTION,
  pickQuizzes,
  quizBank,
} from "./players-quiz-suite";
import {
  candidateShapes,
  PLAYERS_SELECT,
  PLAYERS_SURVEY,
  playersSurvey,
  selectPlayers,
} from "./players-select-suite";
import { playersSourceHash } from "./strategy-hash-suite";
import { playersOf } from "./yak-quiz";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

describe("민화투 인원에 따라: 판정과 굴려 보기 대조, 판단 문제 찾기(컴퓨터 중수끼리 둔 둘이서·넷이서 판)", () => {
  it(UPDATE ? "기록 파일을 새로 쓴다" : "다시 세면 기록과 같다", () => {
    const started = performance.now();
    const log = (line: string) =>
      console.log(`${Math.round(performance.now() - started)}ms ${line}`);
    const survey = playersSurvey(PLAYERS_SURVEY);
    log(`조사 ${JSON.stringify(survey)}`);
    const { pool, problems, checks, leaves, stopped } = selectPlayers(
      PLAYERS_SELECT,
      log,
    );
    const record = JSON.parse(
      JSON.stringify({
        source: playersSourceHash(),
        survey,
        select: {
          ...PLAYERS_SELECT,
          candidates: {
            "2": pool.filter((c) => playersOf(c.scene) === 2).length,
            "4": pool.filter((c) => playersOf(c.scene) === 4).length,
          },
          ...candidateShapes(pool),
          found: problems !== null,
          checks,
          leaves,
          stopped,
        },
      }),
    );
    log(`기록 ${JSON.stringify(record.select)}`);
    if (UPDATE)
      writeFileSync(
        new URL("./players-bench.json", import.meta.url),
        `${JSON.stringify(record)}\n`,
      );
    else expect(record).toEqual(RECORD);
  });
});

describe("민화투 인원에 따라: 퀴즈 고르기(이 맥에서 약 12분)", () => {
  it("문제 수 차례 어디에서도 모든 검사를 지나는 조합이 없고, 화면 정답 자리 지름길이 가장 적게 걸린 배치가 단원의 문제·차례·보기 화면 차례와 같다(이름 붙은 예외)", () => {
    const bank = quizBank();
    expect(pickQuizzes(bank, playersLessonWith)).toBeNull();
    const least = leastFaultQuizzes(bank, playersLessonWith);
    expect(least?.problems).toEqual(PLAYERS_QUIZZES);
    expect(least?.faults).toEqual(PLAYERS_SLOT_EXCEPTION);
  });
});
