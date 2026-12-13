// 장기 글은 판에 있는 기물을 옮겨 길(멱)을 막는다고 쓴다. 「…에 놓아 막아요」는 새 기물을 판에 올리는 것으로 읽힌다
// (2026-12-08 「막으며 장군 되받기」 처음 보는 독자 점검). 해설·화면 글·주석에 그 꼴이 다시 들지 않는지 본다.
// 새 기물을 실제로 올리는 뜻(상차림의 마·상 놓기, 시험용 기물을 놓아 보기)과 「다리를 놓다」·「면포를 놓다」는
// 막는 말과 함께 쓰지 않아 걸리지 않는다.
import { describe, expect, it } from "vitest";

import { JANGGI_PUZZLE_SETS } from "./puzzles";
import { explainSolved, parseMove, puzzleState } from "./study";

/** 자리에 기물을 놓아 막는 꼴: 「85에 놓아 길을 막아요」, 「멱에 기물을 놓으면 못 와요」 */
const PLACE = /(에|로) (내 )?(기물을 )?놓(아|으면|는|은)/;
const BLOCK = /막|못 와|못 가/;
const placesToBlock = (line: string) => PLACE.test(line) && BLOCK.test(line);

const SOURCES = import.meta.glob<string>(
  ["./**/*.{ts,tsx}", "!./**/*.test.{ts,tsx}"],
  { query: "?raw", import: "default", eager: true },
);

describe("장기 글의 막기 낱말", () => {
  it("장기 소스(해설·화면 글·주석)에 기물을 「놓아」 막는다는 꼴이 없다", () => {
    const hits = Object.entries(SOURCES).flatMap(([path, text]) =>
      text
        .split("\n")
        .flatMap((line, i) =>
          placesToBlock(line) ? [`${path}:${i + 1} ${line.trim()}`] : [],
        ),
    );
    expect(hits).toEqual([]);
  });

  it("모든 문제의 해설에도 그 꼴이 없다", () => {
    const hits = JANGGI_PUZZLE_SETS.flatMap((s) =>
      s.puzzles.flatMap((p) =>
        explainSolved(p, puzzleState(p).board, parseMove(p.solution))
          .filter(placesToBlock)
          .map((line) => `${p.id}: ${line}`),
      ),
    );
    expect(hits).toEqual([]);
  });

  it("판정은 막는 꼴만 잡고, 다리·면포·상차림 놓기는 잡지 않는다", () => {
    expect(placesToBlock("상을 85에 놓아 길을 막아요.")).toBe(true);
    expect(placesToBlock("멱에 기물을 놓으면 못 와요.")).toBe(true);
    expect(placesToBlock("상을 85로 옮겨 길을 막아요.")).toBe(false);
    expect(placesToBlock("포와 상대 기물 사이에 다리를 놓아 봐요.")).toBe(
      false,
    );
    expect(placesToBlock("면포를 놓아요. 궁 앞 가운데를 막고")).toBe(false);
    expect(placesToBlock("두기 전에 마와 상을 놓아요.")).toBe(false);
  });
});
