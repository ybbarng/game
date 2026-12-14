/*
 * 장기 끝내기 승패표(`@game/janggi-ai/endgame-table`) 만들기와 확인. 묶음 하나(endgame-groups.ts)씩
 * `GROUP=one pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/janggi/endgame-table.strength.ts`
 * 로 돈다(단위 시험 밖, 묶음마다 25분 안쪽). 묶음: one, pair0, pair1, pair-a2, big-r, big-c, big-nep.
 * 표마다 만든 시간·판 수를 찍고, 판 번호를 고르게 골라(작은 표는 모두) 엔진 규칙으로 다시 센 값과 견준다.
 * 단위 시험 endgame-record.test.ts는 기록(endgame-table-checked.json)이 지금 소스 지문에 맞는지 본다.
 *
 * 기록 새로 만들기: 표·확인 도구를 바꾸면 `UPDATE=1`을 주고 묶음마다 돌린다. 찍힌 「CHECKED <묶음>」 JSON으로
 * 기록 파일의 그 묶음과 `source`를 바꾼다. 그냥 돌리면 다시 만들어 기록과 같은지 본다.
 * 한에 사 둘이 남은 큰 묶음(big-*)은 표 하나가 몇 분 걸려 `ONLY="R+C/2 score"`처럼 하나씩 돌려 이어 붙인다.
 */
import { checkTable, summarize } from "@game/janggi-ai/endgame-check";
import {
  boardOfIndex,
  clearEndgameTables,
  endgameTable,
  materialKey,
  tableSize,
} from "@game/janggi-ai/endgame-table";
import { pointName } from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { ENDGAME_GROUPS } from "./endgame-groups";
import { endgameSourceHash } from "./endgame-hash-suite";
import CHECKED from "./endgame-table-checked.json";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";
const GROUP = process.env.GROUP ?? "one";
/** 묶음 안에서 이 짜임·규칙만(「R+C/2 score,R+C/2 forbidden」). 큰 표는 하나씩 돌린다 */
const ONLY = process.env.ONLY?.split(",").map((s) => s.trim());

/** 확인할 판 수의 대강(큰 표는 판 번호를 이 수만큼 고르게 고른다) */
const CHECK_BUDGET = 300_000;

/** 판을 자리 이름으로(「95cK 85cA 25hK 41cR」) */
const describeBoard = (board: readonly string[]) =>
  board
    .map((c, at) => (c ? `${pointName(at)}${c}` : ""))
    .filter(Boolean)
    .join(" ");

function run() {
  const all = ENDGAME_GROUPS[GROUP];
  if (!all) throw new Error(`없는 묶음: ${GROUP}`);
  const entries = ONLY
    ? all.filter((e) => ONLY.includes(`${materialKey(e.material)} ${e.rule}`))
    : all;
  const out: Record<string, unknown>[] = [];
  for (const { material, rule } of entries) {
    clearEndgameTables();
    const started = performance.now();
    endgameTable(material, rule);
    const ms = performance.now() - started;
    const summary = summarize(material, rule);
    const size = tableSize(material);
    const step = Math.max(1, Math.ceil(size / CHECK_BUDGET));
    const check = checkTable(material, rule, step);
    const longest =
      summary.longestAt >= 0
        ? describeBoard(boardOfIndex(material, summary.longestAt)?.board ?? [])
        : null;
    const entry = {
      key: materialKey(material),
      rule,
      positions: summary.positions,
      wins: summary.wins,
      longest: summary.longest,
      longestBoard: longest,
      checked: check.checked,
      mismatches: check.mismatches,
    };
    console.log(
      `${entry.key} ${rule}: ${(ms / 1000).toFixed(1)}초, 판 ${size.toLocaleString()}칸, 초 차례 ${summary.positions}판 중 이김 ${summary.wins}, 가장 긴 ${summary.longest}수, 확인 ${check.checked}판 어긋남 ${check.mismatches}${check.first ? ` (${check.first})` : ""}`,
    );
    out.push(entry);
  }
  clearEndgameTables();
  return out;
}

describe.runIf(!UPDATE)("장기 끝내기 승패표: 만들기와 확인", () => {
  it(`묶음 ${GROUP}: 기록이 지금 소스로 만든 것이고, 다시 만든 값과 같으며 엔진과 어긋난 판이 없다`, () => {
    expect(CHECKED.source).toBe(endgameSourceHash());
    const now = run();
    const recorded = (
      (CHECKED.groups as Record<string, { key: string; rule: string }[]>)[
        GROUP
      ] ?? []
    ).filter((e) => !ONLY || ONLY.includes(`${e.key} ${e.rule}`));
    expect(now).toEqual(recorded);
    for (const e of now) expect(e.mismatches, String(e.key)).toBe(0);
  });
});

describe.runIf(UPDATE)("장기 끝내기 승패표: 기록 만들기", () => {
  it(`묶음 ${GROUP}: 만들어 기록 JSON을 찍는다`, () => {
    const now = run();
    console.log(`SOURCE ${endgameSourceHash()}`);
    console.log(`CHECKED ${GROUP} ${JSON.stringify(now)}`);
    for (const e of now) expect(e.mismatches, String(e.key)).toBe(0);
  });
});
