/*
 * 「퀸 대 폰」·「룩 대 폰」 비김 도움말이 기대는 판과 이어지는 수(stop-hint-suite.ts)를 연습 표로 다시 세어 기록
 * (stop-hint-moves.json)과 맞춘다.
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/stop-hint.strength.ts`로
 * 돈다(몇 초). 표·수순·판정이나 stop-hint-suite.ts를 바꾸면 맨 끝에 `-u`를 붙여 돌려 기록을 새로 쓴다
 * (`-u`를 파일 이름 앞에 두면 파일 이름을 `-u`의 값으로 읽어 bench가 모두 돈다).
 */
import { expect, it } from "vitest";
import { stopHintSourceHash } from "./stop-hint-hash-suite";
import { buildStopHints } from "./stop-hint-suite";

it("흑 폰을 막는 연습: 기록한 판과 이어지는 수가 연습 표로 다시 센 것과 같다", async () => {
  const now = {
    source: stopHintSourceHash(),
    QP: buildStopHints("QP"),
    RP: buildStopHints("RP"),
  };
  await expect(`${JSON.stringify(now, null, 2)}\n`).toMatchFileSnapshot(
    "./stop-hint-moves.json",
  );
});
