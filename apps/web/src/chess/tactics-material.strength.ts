/*
 * 기물을 얻는 전술 문제 모두(포크~중간 수와 전술 더하기 둘째 묶음): 문제마다 기물 값만 센 탐색(material-line.ts)으로 정답의 기물
 * 이득과 주된 수순을 세고, 그 수순에서 전술이 말하는 이득이 일어나는지(tactic-gain.ts `lineProblems`), 해설이 수순 뒤에 더 말하는
 * 자료(흑이 되찾는 수·다른 받기)가 탐색과 같은지(`moreProblems`) 본다. 문제 하나에 몇 초 걸려
 * 단위 시험 밖에서
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/chess/tactics-material.strength.ts`로
 * 돈다. 단위 시험(tactics-suite.ts `material`)은 기록(tactics-material-checked.json)이 지금 소스 지문·문제 판에 맞는지와 그 값을 본다.
 *
 * 기록 새로 만들기: 탐색·판정·문제 판을 바꾸면 `UPDATE=1`을 주고 돌린다. 찍힌 「CHECKED」 JSON으로 기록 파일을 바꾼다.
 * 소스 지문이 그대로면 판이 바뀌거나 새로 든 문제만 세고 나머지는 기록에서 가져온다(`FRESH=1`이면 모두 센다).
 * 그냥 돌리면 모두 다시 세어 기록과 같은지 본다.
 */
import { moveToSan, parseFen, sanToMove } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { materialGain } from "./material-line";
import { CHESS_PUZZLE_SETS } from "./puzzles";
import { lineProblems, moreProblems, tacticLine } from "./tactic-gain";
import type { LineMore } from "./tactics";
import CHECKED from "./tactics-material-checked.json";
import { tacticsMaterialSourceHash } from "./tactics-material-hash-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

/** 기록의 문제 한 줄 */
interface Case {
  id: string;
  fen: string;
  solution: string;
  line: readonly string[] | null;
  more: LineMore | null;
  /** 수순을 깊은 읽기로 골라 적은 문제(`puzzles.ts` `picked`)만 있다 */
  picked?: true;
  gain: number;
  problems: readonly string[];
}

/**
 * 다시 세지 않고 기록에서 가져올 문제: 소스 지문이 기록과 같을 때, 판·정답·자료 수순·더 풀어 주는 자료가 기록과 같은 문제
 * (`FRESH=1`이면 모두 다시 센다). 판정·탐색 소스가 그대로면 같은 판의 값은 같으므로, 문제 몇을 바꾸거나 더했을 때 그 문제만 센다
 * (모두 세면 이 맥 20분쯤)
 */
function reusable(p: {
  id: string;
  fen: string;
  solution: string;
  line?: readonly string[];
  more?: LineMore;
  picked?: true;
}): Case | null {
  if (process.env.FRESH === "1") return null;
  if (CHECKED.source !== tacticsMaterialSourceHash()) return null;
  const old = CHECKED.cases.find((c) => c.id === p.id) as Case | undefined;
  return old &&
    old.fen === p.fen &&
    old.solution === p.solution &&
    old.picked === p.picked &&
    JSON.stringify(old.line) === JSON.stringify(p.line ?? null) &&
    JSON.stringify(old.more) === JSON.stringify(p.more ?? null)
    ? old
    : null;
}

/** 기록 한 벌(지문, 문제마다 판·정답·기물 이득·자료 수순·주된 수순 문제) */
function record() {
  const cases = CHESS_PUZZLE_SETS.flatMap((s) =>
    s.puzzles.flatMap((p): Case[] => {
      if (p.kind !== "tactic") return [];
      const kept = UPDATE ? reusable(p) : null;
      if (kept) return [kept];
      const t = performance.now();
      const position = parseFen(p.fen);
      const move = sanToMove(position, p.solution);
      if (!move) throw new Error(`둘 수 없는 정답: ${p.id}`);
      const gain = materialGain(position, move);
      const problems = [
        ...lineProblems(
          position,
          move,
          p.tactic,
          p.line,
          tacticLine(position, move, p.tactic, p.picked ? p.line : undefined),
        ),
        // 고칠 까닭이 없어진 표시가 남지 않게: 표시 없이도 같은 수순이면 뺀다
        ...(p.picked &&
        tacticLine(position, move, p.tactic).line?.join(" ") ===
          p.line.join(" ") &&
        moreProblems(position, move, p.tactic, p.line, p.more).length === 0
          ? ["`picked` 없이도 같은 수순"]
          : []),
        ...moreProblems(position, move, p.tactic, p.line, p.more, p.picked),
      ];
      console.log(
        `${p.id} ${moveToSan(position, move)}: ${((performance.now() - t) / 1000).toFixed(1)}초 기물 ${gain} ${problems.join(" | ") || "주된 수순 맞음"}`,
      );
      return [
        {
          id: p.id,
          fen: p.fen,
          solution: p.solution,
          line: p.line ?? null,
          more: p.more ?? null,
          ...(p.picked && { picked: p.picked }),
          gain,
          problems,
        },
      ];
    }),
  );
  return { source: tacticsMaterialSourceHash(), cases };
}

describe("기물을 얻는 전술 문제: 기물 셈과 주된 수순", () => {
  it(UPDATE ? "기록을 새로 만든다" : "다시 세면 기록과 같다", () => {
    const now = record();
    if (UPDATE) console.log(`CHECKED ${JSON.stringify(now)}`);
    else expect(now).toEqual(CHECKED);
  });
});
