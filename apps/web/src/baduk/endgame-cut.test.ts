// 끝내기 문제 모두: 단수가 아니어도 끊겨서 받아야 하는 숨은 선수와, 처음부터 잡히는데 표시되지 않은 돌이 없는지 본다.
// 이런 판이라 정답이 틀렸거나 여럿이던 문제 여섯을 뺐다(2026-12-31, docs/25). 읽는 법과 보지 못하는 것은 endgame-cut-suite.ts,
// 판 전체를 끝까지 읽는 법은 endgame-whole-suite.ts, 첫 수마다의 값을 확정하는 법은 endgame-proof-suite.ts. 모두 다시 읽기는 bench endgame-checked.strength.ts가 한다
import { endgameReader, groupOf, neighbors, pointAt } from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import CHECKED from "./endgame-checked.json";
import {
  ENDGAMES,
  endgameSourceHash,
  endgameSourceNames,
  RETIRED,
} from "./endgame-checked-suite";
import { CUT_DEPTH, CUT_NEAR, hiddenSente } from "./endgame-cut-suite";
import { judgeSente, SENTE_LOSS, settleSente } from "./endgame-sente-suite";
import {
  type Endgame,
  type EndgameCheck,
  endgameKey,
  isKept,
  isSettled,
  READ_WHOLE,
} from "./endgame-settle-suite";
import { ROOM, readWhole, wholeArea } from "./endgame-whole-suite";
import { koFree } from "./ko-free";
import { endgameArea, PUZZLE_SIZE, puzzleState } from "./study";

const parsePoint = (name: string) => pointAt(name, PUZZLE_SIZE);
const checked = CHECKED.puzzles as EndgameCheck[];
const retired = CHECKED.retired as EndgameCheck[];
/**
 * 상한 안에서 끝까지 읽지 못해 선수인지 모르는 곳(docs/25에도 적는다). 판을 바꾸거나 읽기가 빨라지면 줄인다.
 * 1번 E2는 따내진 자리에 되놓는 수까지 넣어야 답이 나온다. 넣고 읽은 응수(G5·B7·A6·B8·C7)는 모두 2점 이상 손해였다
 */
const UNREAD: string[] = [
  "endgame-four-reverse-1 백 E2",
  "endgame-four-reverse-4 백 H6",
  "endgame-four-reverse-6 백 B3",
];
/**
 * 표시되지 않은 자리에 먼저 두어도 정답과 점수가 같은 첫 수(2027-01-01에 찾음). 흑 한 점을 버리고(2번은 F2, 백 G2) 다시
 * 정답 자리에 두는 순서다. 화면은 틀린 수라고 하니 판을 바꿔 없앤다(docs/map.json 할 일). 여기에 새로 더하지 않는다
 */
const SAME_OUTSIDE: string[] = ["endgame-sente-2 F2", "endgame-sente-6 D2"];

describe("끝내기 문제의 숨은 선수와 처음부터 잡히는 돌: 기록", () => {
  it("기록이 지금 판·해설과 지금 소스로 만든 것이다(다르면 bench를 UPDATE=1로 다시 돌린다)", () => {
    // 확인 기준과 수순 고르기까지 지문에 든다. 빠지면 그 계산을 잘못 바꿔도 옛 기록이 통과한다
    expect(endgameSourceNames().sort()).toEqual([
      "board.ts",
      "endgame-cut-suite.ts",
      "endgame-proof-suite.ts",
      "endgame-sente-suite.ts",
      "endgame-settle-suite.ts",
      "endgame-whole-suite.ts",
      "match.ts",
      "new-atari.ts",
      "puzzle.ts",
      "scenario.ts",
    ]);
    expect(CHECKED.source).toBe(endgameSourceHash());
    const keys = (ps: readonly Endgame[]) =>
      ps.map((p) => [p.id, endgameKey(p)]);
    expect(checked.map((c) => [c.id, c.key])).toEqual(keys(ENDGAMES));
    expect(retired.map((c) => [c.id, c.key])).toEqual(keys(RETIRED));
  });

  it("해설이 후수라고 한 수는 상대가 받지 않아도 새로 잡히는 돌이 없고, 선수라고 한 수는 있다", () => {
    // 단수가 되지만 선수가 아니라고 해설이 까닭까지 말하는 수는, 둔 뒤의 판을 읽은 답도 후수일 때만 뺀다
    const explained = (c: EndgameCheck, move: string) =>
      c.sente.some(
        (s) =>
          s.told === "후수" &&
          s.verdict === "후수" &&
          move.startsWith(`${s.move} →`),
      );
    expect(
      checked.flatMap((c) =>
        c.hidden
          .filter((move) => !explained(c, move))
          .map((move) => `${c.id} ${move}`),
      ),
    ).toEqual([]);
  });

  it("표시된 곳 밖에서 상대가 먼저 두어 잡히는 돌이 처음 판에 없다", () => {
    expect(checked.filter((c) => c.weak.length > 0)).toEqual([]);
  });

  it("읽는 범위는 세 칸 안, 일곱 수다(docs/25에 적은 값)", () => {
    expect([CUT_NEAR, CUT_DEPTH]).toEqual([3, 7]);
  });
});

describe("정답이 틀렸거나 여럿이라 뺀 옛 문제는 이 검사에 걸린다", () => {
  const found = (id: string) => retired.find((c) => c.id === id);

  it("「선수 끝내기부터」 옛 4·8번: 후수라던 곳에 두어도 백 한 점을 잡는다", () => {
    expect(found("endgame-sente-4")?.hidden).toEqual(["흑 E9 → D9"]);
    expect(found("endgame-sente-8")?.hidden).toEqual(["흑 E1 → F1"]);
  });

  it("「큰 끝내기부터」 옛 2번: 백 F9가 흑 G9를 끊는다", () => {
    expect(found("endgame-bigger-2")?.hidden).toEqual(["백 F9 → G9"]);
  });

  it("「큰 끝내기부터」 옛 3번:흑 D1 뒤에 백 D3과 C2·C1을 함께 노려 어느 하나를 잡는다", () => {
    expect(found("endgame-bigger-3")?.hidden).toEqual(["흑 D1 → D3·C2·C1"]);
    const p = RETIRED.find((x) => x.id === "endgame-bigger-3") as Endgame;
    expect(hiddenSente(p)).toEqual(found("endgame-bigger-3")?.hidden);
  });

  it("「큰 끝내기부터」 옛 4번: 흑 G1이 처음부터 G2로 잡힌다", () => {
    expect(found("endgame-bigger-4")?.weak).toEqual([
      expect.stringMatching(/^흑 .*G1.* ← .*G2/),
    ]);
  });

  it("「큰 끝내기부터」 옛 5번: 후수라던 흑 E3이 백 E2·E1을 끊는 선수이고, 받는 자리까지 읽으면 정답이라던 F9보다 E3이 2점 낫다", () => {
    expect(found("endgame-bigger-5")?.hidden).toContainEqual(
      expect.stringMatching(/^흑 E3 → .*E2·E1/),
    );
    const p = RETIRED.find((x) => x.id === "endgame-bigger-5") as Endgame;
    const { board } = puzzleState(p);
    const area = ["E3", "F9", "F2", "F1"].map(parsePoint);
    const read = endgameReader(board, area).choose(board, 1, false);
    const score = (at: string) =>
      read.choices.find((c) => c.at === parsePoint(at))?.score;
    expect([score("E3"), score("F9")]).toEqual([3, 1]);
  });
});

describe("선수인지: 둔 뒤의 판을 읽은 답", () => {
  const rows = checked.flatMap((c) => c.sente.map((s) => ({ ...s, id: c.id })));
  const name = (r: (typeof rows)[number]) => `${r.id} ${r.move}`;

  it("읽어서 답이 나온 곳은 해설의 이름표와 같다", () => {
    const known = rows.filter((r) => r.verdict !== "모름");
    expect(known.length).toBeGreaterThan(0);
    expect(known.filter((r) => r.verdict !== r.told).map(name)).toEqual([]);
  });

  it("선수라는 답은 받는 자리 하나가 다른 모든 수보다 2점 이상 나은 것이다", () => {
    for (const r of rows.filter((x) => x.verdict === "선수")) {
      expect(r.best, name(r)).toHaveLength(1);
      expect(r.best, name(r)).not.toEqual(["쉬기"]);
      expect(r.loss, name(r)).toBeGreaterThanOrEqual(SENTE_LOSS);
    }
  });

  it("끝까지 읽지 못해 모르는 곳은 적어 둔 것뿐이다(통과로 치지 않는다)", () => {
    expect(rows.filter((r) => r.verdict === "모름").map(name)).toEqual(UNREAD);
  });

  it("응수마다의 값으로 정한다: 받는 자리 하나만 2점 이상 나을 때만 선수다", () => {
    const verdict = (...scores: number[]) =>
      judgeSente(
        scores.map((score, i) => ({ at: [5, null, 7][i] as number, score })),
        [5],
      ).verdict;
    expect([
      verdict(9, 7, 7),
      verdict(9, 8, 7),
      verdict(9, 9, 7),
      verdict(7, 9, 7),
      // 단수를 받지 않고 다른 큰 곳에 두는 것이 하나뿐인 가장 좋은 응수
      verdict(7, 5, 9),
    ]).toEqual(["선수", "후수", "후수", "후수", "후수"]);
  });

  it("흑이 F2에 두면 백 세 점이 단수여도, 백이 다른 곳에 두어 손해가 없으면 후수다(올리기 전에 뺀 네 곳 끝내기 판)", () => {
    const text = [
      "..O.XX...",
      "..OO.X.XX",
      "..O.XX..X",
      "OOOOXXXXX",
      "...OXX.X.",
      "...OOXXX.",
      "OOOO.OX..",
      ".O.OO.XX.",
      ".O..OX.X.",
    ];
    const board = [...text.join("")].map((c) => ".XO".indexOf(c) as 0 | 1 | 2);
    const area = ["D9", "E8", "D7", "F2"].map(parsePoint);
    const receives = ["F3", "C2", "C1"].map(parsePoint);
    const read = (retake: boolean) =>
      settleSente(board, area, parsePoint("F2"), 1, 10_000, {
        receives,
        retake,
      });
    const { verdict, loss, best } = read(true);
    expect([verdict, loss]).toEqual(["후수", 0]);
    expect(best).toContain("D9");
    // 따내진 자리에 되놓는 수를 빼고 읽은 후수는 답으로 치지 않는다
    expect(read(false).verdict).toBe("모름");
  });
});

describe("첫 수마다의 값을 확정한 문제", () => {
  const settled = checked.filter((c) => c.settled);

  it("네 곳의 역끝내기를 뺀 끝내기 문제는 모두 확정한다", () => {
    expect(settled.map((c) => c.id)).toEqual(
      ENDGAMES.filter((p) => p.mode !== "four-reverse").map((p) => p.id),
    );
  });

  it.each(ENDGAMES.filter(isSettled).map((p) => [p.id, p] as const))(
    "%s: 표시된 곳과 단수 자리 안에서 정답 하나가 다른 모든 첫 수보다 2점 이상 낫다",
    (id, p) => {
      const now = settled.find((c) => c.id === id)?.settled;
      const [top, ...others] = (now?.scores ?? "")
        .split(", ")
        .map((s) => s.split(" "));
      const same = others.filter(([, score]) => score === top?.[1]);
      expect(same.map(([at]) => `${id} ${at}`)).toEqual(
        SAME_OUTSIDE.filter((x) => x.startsWith(`${id} `)),
      );
      const second = others[same.length];
      expect(top?.[0]).toBe(p.solution);
      expect(Number(top?.[1]) - Number(second?.[1])).toBeGreaterThanOrEqual(2);
      expect(now?.unproven).toBe("");
    },
  );

  it("상대가 판 어디에 두어도 정답이 그대로인지 보는 문제에는 걸린 첫 수가 없다", () => {
    const kept = settled.filter((c) => c.settled?.lost);
    expect(kept.map((c) => c.id)).toEqual(
      ENDGAMES.filter(isKept).map((p) => p.id),
    );
    expect(kept.filter((c) => c.settled?.lost?.length)).toEqual([]);
  });
});

describe("판 전체를 끝까지 읽은 문제", () => {
  const whole = ENDGAMES.filter((p) => READ_WHOLE.includes(p.id));

  it("적어 둔 문제가 모두 자료에 있고 기록에 결과가 있다", () => {
    expect(whole).toHaveLength(READ_WHOLE.length);
    expect(whole.map((p) => p.id)).toEqual(
      checked.filter((c) => c.whole).map((c) => c.id),
    );
  });

  it.each(whole.map((p) => [p.id, p] as const))(
    "%s: 판 어디에 두어도 가장 좋은 첫 수는 정답 하나이고, 상대가 잡을 수도 있는 돌은 표시된 곳에 닿은 돌뿐이다",
    (id, p) => {
      const scores = (checked.find((c) => c.id === id)?.whole?.scores ?? "")
        .split(", ")
        .map((s) => s.split(" "));
      expect(scores[0]?.[0]).toBe(p.solution);
      expect(Number(scores[0]?.[1])).toBeGreaterThan(Number(scores[1]?.[1]));
      const { board } = puzzleState(p);
      const marked = new Set(endgameArea(p));
      const apart = wholeArea(board).shaky.filter(
        (at) =>
          !groupOf(board, at).stones.some((s) =>
            neighbors(s, PUZZLE_SIZE).some((n) => marked.has(n)),
          ),
      );
      expect(apart).toEqual([]);
    },
  );

  it("「큰 끝내기부터」 9번을 다시 읽으면, 큰 곳(6점)부터 두는 것이 작은 곳(4점)부터보다 크기 차이만큼 낫다", () => {
    const p = whole.find((x) => x.id === "endgame-bigger-9") as Endgame;
    expect(readWhole(puzzleState(p).board)).toEqual([
      { at: parsePoint("F9"), score: -3 },
      { at: parsePoint("E3"), score: -5 },
      { at: null, score: -5 },
    ]);
  });

  it("산 돌로 둘러싸인 땅이라도 여섯 점보다 넓으면 상대가 둘 수 있게 연다", () => {
    expect(ROOM).toBe(6);
    // 흑 돌만 있는 판에 한 점짜리 눈 둘(J9·J7)과 1선 땅 하나
    const open = (land: number) => {
      const board = Array.from({ length: 81 }, () => 1 as 0 | 1 | 2);
      const empty = ["A1", "B1", "C1", "D1", "E1", "F1", "G1"].slice(0, land);
      for (const at of ["J9", "J7", ...empty]) board[parsePoint(at)] = 0;
      return wholeArea(board).open.length;
    };
    expect([open(6), open(7)]).toEqual([0, 7]);
  });
});

describe("「큰 끝내기부터」는 두 곳에 패가 없다", () => {
  it.each(
    ENDGAMES.filter((p) => p.mode === "bigger").map((p) => [p.id, p] as const),
  )(
    "%s: 두 곳 안에서 어떤 차례로 두어도 같은 판이 다시 나오지 않는다",
    (_id, p) => {
      expect(koFree(puzzleState(p).board, endgameArea(p))).toBe(true);
    },
  );
});
