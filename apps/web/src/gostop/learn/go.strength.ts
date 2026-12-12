/*
 * 고스톱 「흔들기·폭탄 할까」 조사와 「고 할까 스톱할까」 장면 고르기(shake-survey-suite.ts·go-select-suite.ts). 판을 수천 번 두고
 * 장면마다 굴려 보느라 몇 분이 걸려
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/gostop/learn/go.strength.ts`로
 * 돈다(단위 시험 밖). 단위 시험 go-lessons.test.ts는 기록(go-bench.json)이 지금 소스 지문에 맞는지, 기록의 장면과 굴려 보기 결과가
 * 기준을 넘는지, 단원 글 숫자가 기록에서 나온 것인지 본다.
 *
 * 기록 새로 만들기: 엔진·컴퓨터 판단·판정·고르기 셈을 바꾸면 `UPDATE=1`을 주고 돌린다. 기록 파일을 새로 쓴다(그 뒤
 * `pnpm exec biome format --write`로 줄을 맞춘다). 그냥 돌리면 다시 골라 기록과 같은지 본다.
 */
import { writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import RECORD from "./go-bench.json";
import { goSourceHash } from "./go-hash-suite";
import {
  GO_AGREEMENT,
  GO_SELECT,
  goAgreement,
  selectGo,
} from "./go-select-suite";
import {
  FLIP_SURVEY,
  SHAKE_SURVEY,
  surveyFlip,
  surveyShake,
} from "./shake-survey-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

describe("고스톱 흔들기·폭탄 조사와 고·스톱 장면 고르기(컴퓨터 중수 둘이 둔 맞고 첫 판)", () => {
  it(UPDATE ? "기록 파일을 새로 쓴다" : "다시 고르면 기록과 같다", () => {
    const started = performance.now();
    const go = selectGo(GO_SELECT, (line) => console.log(line));
    console.log(
      `고·스톱 문제 ${go.problems.length}개(장면 ${go.scenes}), ${Math.round(performance.now() - started)}ms`,
    );
    const shake = surveyShake(SHAKE_SURVEY);
    console.log(`흔들기·폭탄 ${JSON.stringify(shake)}`);
    const shakeAware = surveyShake(SHAKE_SURVEY, true);
    console.log(
      `흔들기·폭탄(상대가 드러난 달을 노림) ${JSON.stringify(shakeAware)}`,
    );
    const agreement = goAgreement(GO_AGREEMENT, (line) => console.log(line));
    console.log(`판정 규칙과 굴려 보기 ${JSON.stringify(agreement)}`);
    const flip = surveyFlip(FLIP_SURVEY);
    console.log(
      `더미만 뒤집기 ${JSON.stringify(flip)}, ${Math.round(performance.now() - started)}ms`,
    );
    const record = JSON.parse(
      JSON.stringify({
        source: goSourceHash(),
        go: {
          ...GO_SELECT,
          gamesUsed: go.gamesUsed,
          scenes: go.scenes,
          problems: go.problems,
        },
        agreement,
        shake: { ...SHAKE_SURVEY, ...shake },
        shakeAware,
        flip: { ...FLIP_SURVEY, ...flip },
      }),
    );
    if (UPDATE)
      writeFileSync(
        new URL("./go-bench.json", import.meta.url),
        `${JSON.stringify(record)}\n`,
      );
    else expect(record).toEqual(RECORD);
  });
});
