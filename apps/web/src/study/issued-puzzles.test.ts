// @vitest-environment node
// 수 배우기 화면(오목·장기·바둑·체스)에서 푼 기록이 남는 번호가 늘 처음 내보낸 문제를 가리키는지. 기록은 번호로 기기에 남는다.
// 문제를 더하면 `issued-puzzles.strength.ts`를 돌려 새 줄을 더한다. 있는 줄은 고치지 않는다
import { describe, expect, it } from "vitest";

import {
  ISSUED_ROWS,
  issuedRow,
  LISTED_ELSEWHERE,
  nameOf,
  ON_SCREEN,
  puzzlesNow,
} from "./issued-puzzles-suite";

/** 바꾸거나 뺀 문제의 「게임 번호」. 옛 기록이 새 문제에 붙지 않게 다시 쓰지 않는다 */
const RETIRED: readonly string[] = [
  "janggi escape-5",
  "janggi escape-6",
  "janggi escape-9",
  "janggi escape-13",
  "janggi escape-14",
  "janggi counter-2",
  "janggi counter-3",
  "janggi counter-10",
  "janggi defend-6",
  "janggi fork-1",
  "janggi fork-3",
  "janggi fork-5",
  "janggi fork-6",
  "janggi fork-8",
  "janggi fork-11",
  "janggi trade-1",
  "janggi trade-2",
  "janggi trade-3",
  "janggi trade-4",
  "janggi trade-5",
  "janggi trade-6",
  "janggi trade-7",
  "janggi trade-8",
  "janggi trade-9",
  "janggi trade-10",
  "janggi trade-11",
  "janggi cannon-1",
  "janggi cannon-7",
  "janggi cannon-8",
  "janggi cannon-10",
  "janggi block-1",
  "janggi block-5",
  "janggi block-6",
  "janggi block-7",
  "janggi block-8",
  "janggi block-9",
  "janggi pin-2",
  "janggi pin-5",
  "janggi pin-6",
  "janggi pin-8",
  "janggi mate-behind-6",
  "baduk ladder-5",
  "baduk net-7",
  "baduk live-1",
  "baduk live-2",
  "baduk live-3",
  "baduk live-6",
  "baduk live-7",
  "baduk live-8",
  "baduk kill-2",
  "baduk kill-3",
  "baduk kill-4",
  "baduk kill-6",
  "baduk endgame-bigger-2",
  "baduk endgame-bigger-3",
  "baduk endgame-bigger-4",
  "baduk endgame-bigger-5",
  "baduk endgame-sente-2",
  "baduk endgame-sente-3",
  "baduk endgame-sente-4",
  "baduk endgame-sente-5",
  "baduk endgame-sente-6",
  "baduk endgame-sente-7",
  "baduk endgame-sente-8",
  "baduk endgame-compare-1",
  "baduk endgame-compare-2",
  "baduk endgame-compare-3",
  "baduk endgame-compare-4",
  "baduk endgame-compare-5",
  "baduk endgame-compare-6",
  "baduk race-1",
  "baduk race-3",
  "baduk race-4",
  "baduk race-5",
  "baduk race-7",
  "baduk race-apply-6",
  "baduk race-eyes-1",
  "baduk endgame-four-1",
  "baduk endgame-four-2",
  "baduk endgame-four-4",
  "baduk endgame-four-5",
  "baduk endgame-four-6",
  "baduk endgame-bigger-6",
  "baduk endgame-bigger-7",
  "baduk endgame-bigger-8",
  "janggi trade-12",
  "janggi trade-13",
  "janggi trade-14",
  "janggi trade-15",
  "janggi trade-16",
  "janggi trade-17",
  "janggi trade-18",
  "janggi trade-19",
  "janggi trade-20",
  "janggi trade-21",
];

/** 수 배우기 기록을 만드는 파일들(`createStudyProgress("omok-study")`) */
const PROGRESS_SOURCES = import.meta.glob<string>("../*/progress.ts", {
  query: "?raw",
  import: "default",
  eager: true,
});

describe("수 배우기 문제의 번호", () => {
  const now = puzzlesNow().map(issuedRow);

  it("지금 문제는 모두 그 번호로 처음 내보낸 문제 그대로다(새 문제면 issued-puzzles.strength.ts를 돌린다)", () => {
    const issued = new Set(ISSUED_ROWS);
    expect(now.filter((row) => !issued.has(row)).map(nameOf)).toEqual([]);
  });

  it("번호 하나는 한 문제만 가리킨다", () => {
    expect(new Set(now.map(nameOf)).size).toBe(now.length);
    expect(new Set(ISSUED_ROWS.map(nameOf)).size).toBe(ISSUED_ROWS.length);
  });

  it("내보낸 번호 가운데 지금 없는 것은 다시 쓰지 않는 목록에 있다", () => {
    const used = new Set(now.map(nameOf));
    expect(ISSUED_ROWS.map(nameOf).filter((name) => !used.has(name))).toEqual(
      RETIRED,
    );
  });

  it("배우기 화면이 목록에 보이는 번호는 모두 고정 목록이나 까닭을 적은 예외에 있다", () => {
    const shown = Object.entries(ON_SCREEN).flatMap(([game, ids]) =>
      ids.map((id) => `${game} ${id}`),
    );
    const known = new Set([
      ...ISSUED_ROWS.map(nameOf),
      ...LISTED_ELSEWHERE.flatMap((e) => e.names),
    ]);
    expect(shown.filter((name) => !known.has(name))).toEqual([]);
    // 예외가 화면에 없는 번호까지 넓게 잡지 않는다
    const seen = new Set(shown);
    for (const { why, names } of LISTED_ELSEWHERE)
      expect(
        names.filter((name) => !seen.has(name)),
        why,
      ).toEqual([]);
  });

  it("수 배우기 기록을 남기는 게임은 모두 화면 목록을 견준다", () => {
    const games = Object.values(PROGRESS_SOURCES).flatMap((source) =>
      [...source.matchAll(/createStudyProgress\("(\w+)-study"\)/g)].map(
        ([, game]) => game as string,
      ),
    );
    expect(games.sort()).toEqual(Object.keys(ON_SCREEN).sort());
  });
});
