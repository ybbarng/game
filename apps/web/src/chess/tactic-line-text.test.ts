// 전술 문제 해설의 주된 수순 뒤 글(2026-12-14 처음 보는 독자 점검 두 번): 흑이 되찾는 수와 주고받은 기물, 다른 받기마다 잃는 기물,
// 흑의 수가 하나뿐일 때 「어떻게 풀어도」를 쓰지 않는지, 수 표기가 누구의 수인지 갈리는지, 판에 둘 이상인 같은 종류 기물을
// 가르는지. 자료(`more`)가 기물 값만 센 탐색과 같은지는 bench 기록이 본다(tactics-suite.ts `material`).
import {
  applyMove,
  inCheck,
  type Kind,
  legalMoves,
  type Move,
  type Position,
  parseFen,
  sanToMove,
  squareAt,
  squareName,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS, type ChessPuzzle } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import {
  explainTactic,
  hastyLoss,
  intermezzoWhy,
  type LineMore,
  type MainLine,
  mateWhy,
  moverTaken,
  otherFirst,
  type Tactic,
  tacticsOf,
} from "./tactics";

type TacticPuzzle = Extract<ChessPuzzle, { kind: "tactic" }>;

const TACTICS = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).filter(
  (p): p is TacticPuzzle => p.kind === "tactic",
);

const byId = (id: string) => TACTICS.find((x) => x.id === id) as TacticPuzzle;

// 해설은 문제마다 한 번만 만든다(같은 입력이면 같은 글이고, 시험은 읽기만 한다)
const explained = new Map<string, readonly string[]>();
const explain = (id: string): readonly string[] => {
  const cached = explained.get(id);
  if (cached) return cached;
  const p = byId(id);
  const text = explainTactic(
    puzzleState(p).position,
    solutionMove(p),
    p.tactic,
    p.line,
    p.more,
  );
  explained.set(id, text);
  return text;
};

/** 문제 목록에 없는 판의 해설 */
const explainBoard = (
  fen: string,
  solution: string,
  tactic: Tactic,
  line: MainLine,
  more: LineMore,
) => {
  const pos = parseFen(`${fen} w - - 0 30`);
  return explainTactic(
    pos,
    sanToMove(pos, solution) as Move,
    tactic,
    line,
    more,
  );
};

describe("전술 해설: 주된 수순 뒤 흑이 되찾는 것", () => {
  it("interference-1: 기물 점수로 받기끼리 같으므로 「가장 좋게」라고 하지 않고, Rxf3 뒤 흑 Bxb6+와 받기마다 잃는 기물을 말한 뒤 어떻게 받아도 3점 이상 잃는다고 맺는다", () => {
    expect(explain("interference-1").slice(2)).toEqual([
      "흑이 퀸(h3)으로 백 비숍(f3)을 잡으면(Qxf3), 백 룩(f6)이 흑 퀸(f3)을 잡아요(Rxf3). 그 뒤 흑 비숍(e3)이 백 비숍(b6)을 잡아도(Bxb6+), 여기까지 백은 비숍 둘을 주고 퀸을 얻어요.",
      "다른 받기에서는 퀸(h3)을 g2로 옮기거나 킹(h1)을 g1·h2로 옮기면(Qg2·Kg1·Kh2) 백 비숍(b6)이 흑 비숍(e3)을 잡아요. 흑은 어떻게 받아도 기물 점수로 3점 이상 잃어요.",
    ]);
  });

  it("intermezzo-10: 바로 되잡는 수보다 나은 수가 있어, 흑이 룩을 되찾는 데서 멈추고 거기까지의 셈을 말한다", () => {
    expect(explain("intermezzo-10")[3]).toBe(
      "흑이 가장 좋게 받아 킹(g8)을 f7로 옮겨도(Kf7), 백 나이트(f5)가 흑 퀸(d4)을 잡아요(Nxd4). 그 뒤 흑 킹(f7)이 백 룩(e8)을 잡아도(Kxe8), 여기까지 백은 룩을 주고 퀸을 얻어요.",
    );
  });

  it("어느 전술 해설도 엔진 안의 점수(3.2·3.3점)나 「컴퓨터 셈」을 말하지 않는다", () => {
    const said = TACTICS.flatMap((p) => explain(p.id)).filter((t) =>
      /3\.[23]|\b3[23]0\b|컴퓨터/.test(t),
    );
    expect(said).toEqual([]);
  });

  it("fork-6: 다른 받기는 더 잃는다고 하고 받기마다 잃는 기물과 메이트를 말한다", () => {
    expect(explain("fork-6").at(-1)).toBe(
      "다른 받기는 더 잃어요. 킹(a3)을 b2로 옮기면(Kb2) 백 룩(f3)이 흑 퀸(h3)을 잡고, 킹(a3)을 a2·b4로 옮기면(Ka2·Kb4) 백이 메이트할 수 있어요.",
    );
  });

  it("clearance-6: 포크한 룩을 흑 퀸이 잡으면 백 비숍이 되잡는다고 말한다", () => {
    expect(explain("clearance-6").at(-1)).toBe(
      "흑이 둘 수 있는 수는 하나뿐이에요. 킹(h8)을 h7로 옮기면(Kh7), 백 룩(g4)이 비운 h4로 가서(Rh4+) 흑 퀸(h2)·킹(h7)을 함께 노려요(포크). 그 뒤 흑 퀸(h2)이 백 룩(h4)을 잡으면(Qxh4) 백 비숍(f6)이 되잡아(Bxh4), 여기까지 백은 룩을 주고 퀸을 얻어요.",
    );
  });

  it("clearance-8: 포크한 비숍을 흑 퀸이 잡으면 백 룩이 되잡는다고 말한다", () => {
    expect(explain("clearance-8").at(-1)).toBe(
      "흑이 어떻게 받아도 백은 적어도 다음 수순만큼 얻어요. 예를 들어 비숍(g8)을 h7로 옮기면(Bh7), 백 비숍(g1)이 비운 d4로 가서(Bd4+) 흑 킹(h8)·퀸(b2)을 함께 노려요(포크). 그 뒤 흑 퀸(b2)이 백 비숍(d4)을 잡으면(Qxd4) 백 룩(h4)이 되잡아(Rxd4), 여기까지 백은 비숍을 주고 퀸을 얻어요.",
    );
  });

  it("백이 옮긴 기물을 흑이 바로 잡아 버리는 자료(길 비우기, Re4+ Rxe4): 포크라 하지 않고 체크로 말하며, 수마다 누가 두는지 밝히고 「수밖에 없어」를 한 번만 쓴다", () => {
    const last = explainBoard(
      "2N1r3/1p6/8/8/6QR/3k2K1/3q3B/2n5",
      "Qc4+",
      "clearance",
      ["Ke3", "Re4+"],
      { regain: ["Rxe4", "Bg1+", "Qf2+", "Bxf2+", "Kd2", "Qxe4"] },
    ).at(-1) as string;
    expect(last).toBe(
      "흑이 둘 수 있는 수는 하나뿐이에요. 킹(d3)을 e3으로 옮기면(Ke3), 백 룩(h4)이 비운 g4를 지나 e4로 가서(Re4+) 흑 킹을 체크해요. 그 뒤 흑 룩(e8)이 백 룩(e4)을 잡을 수밖에 없어요(Rxe4). 백은 비숍(h2)을 g1로 옮겨 체크해요(Bg1+). 흑은 퀸(d2)을 f2로 옮겨 막아야 하는데, 이 수는 백 킹을 체크해요(Qf2+). 백 비숍(g1)이 흑 퀸(f2)을 잡아요(Bxf2+). 흑 킹이 갈 곳은 d2뿐이고(Kd2), 백 퀸(c4)이 흑 룩(e4)도 잡아요(Qxe4). 여기까지 백은 룩을 주고 퀸·룩을 얻어요.",
    );
    expect(last.match(/수밖에 없/g)).toHaveLength(1);
    expect(last).not.toContain("포크");
  });

  it("되찾는 수 문장은 수마다 「흑 ○」·「백 ○」로 주어를 밝힌다(주어 없이 수 표기로 시작하지 않는다)", () => {
    const regain = TACTICS.filter((p) => p.more?.regain).map(
      (p) => explain(p.id).find((t) => t.includes("그 뒤 ")) as string,
    );
    expect(
      regain.filter((t) =>
        /그 뒤 [A-Z]|[.,] [A-Z][a-h1-8x+=QRBN#]*(?:으)?로 /.test(
          t.slice(t.indexOf("그 뒤 ")),
        ),
      ),
    ).toEqual([]);
  });

  it("skewer-6: Kxg8 뒤 흑이 막지 못하는 백 c폰 승급까지 말해 탐색 값(룩을 주고 퀸, 폰이 퀸으로)과 셈이 맞고, Kf6·Kh6이면 흑 킹이 룩을 되잡지 못하므로 「같아요」 대신 「적어도」로 말한다", () => {
    expect(explain("skewer-6").at(-1)).toBe(
      "흑이 어떻게 받아도 백은 적어도 다음 수순만큼 얻어요. 예를 들어 킹(g7)을 h7로 옮기면(Kh7), 백 룩(g2)이 흑 퀸(g8)을 잡아요(Rxg8). 그 뒤 흑 킹(h7)이 백 룩(g8)을 잡아도(Kxg8), 흑은 백 폰(c6)을 막지 못해요. 백 폰은 c7을 지나 c8에서 퀸이 돼요(c7, c8=Q). 여기까지 백은 룩을 주고 퀸을 얻고, 폰 하나를 퀸으로 바꿔요.",
    );
  });

  // 문제 목록에 있던 판(옛 interference-7)
  const swapped = explainBoard(
    "2K4b/7p/5k2/8/4q1P1/1R4Q1/6n1/8",
    "Rf3+",
    "interference",
    ["Kg5", "Qxg2"],
    {
      regain: ["Qxg4+", "Qxg4+", "Kxg4"],
      others: [
        ["Kg7", "Qxg2"],
        ["Qf4", "Rxf4+"],
        ["Nf4", "Rxf4+"],
      ],
    },
  );

  it("되찾는 수순이 퀸끼리 바꾸기로 끝나는 자료: 흑 Qxg4+ 뒤 백이 퀸을 잡고 흑 킹이 되잡아 퀸끼리 바꾸는 데까지 말한다", () => {
    expect(swapped[2]).toBe(
      "흑이 가장 좋게 받아 킹(f6)을 g5로 옮겨도(Kg5), 백 퀸(g3)이 흑 나이트(g2)를 잡아요(Qxg2). 그 뒤 흑 퀸(e4)이 백 폰(g4)을 잡으며 체크해요(Qxg4+). 백 퀸(g2)이 흑 퀸(g4)을 잡고(Qxg4+) 흑 킹(g5)이 되잡아(Kxg4), 퀸끼리 바꿔요. 여기까지 백은 폰을 주고 나이트를 얻어요.",
    );
  });

  it("다른 받기는 백의 같은 수라도 잡히는 기물이 다르면 따로 말한다(Qf4·Nf4 뒤 Rxf4+)", () => {
    const others = swapped.at(-1) as string;
    expect(others).toContain(
      "퀸(e4)을 f4로 옮기면(Qf4) 백 룩(f3)이 흑 퀸(f4)을 잡고,",
    );
    expect(others).toContain(
      "나이트(g2)를 f4로 옮기면(Nf4) 백 룩(f3)이 흑 나이트(f4)를 잡아요.",
    );
  });

  it("skewer-1: 다른 받기(Ke7은 메이트, Kc7은 e8을 되잡지 못함)를 말해 왜 Kd7인지 보인다", () => {
    expect(explain("skewer-1").at(-1)).toBe(
      "다른 받기는 더 잃어요. 킹(d8)을 e7로 옮기면(Ke7) 백이 메이트할 수 있고, 킹(d8)을 c7로 옮기면(Kc7) 백 룩(b8)이 흑 퀸(e8)을 잡아요.",
    );
  });

  it("undermining-4: 되잡지 않는 받기 뒤 백이 나이트를 옮기는 까닭(흑 비숍이 노림)을 말하고, 잡은 흑 나이트는 지금 백 나이트가 선 칸으로 부르지 않는다", () => {
    expect(explain("undermining-4").at(-1)).toBe(
      "흑의 가장 좋은 받기는 여럿이에요. 그 가운데 룩(e5)을 b5로 옮기면(Rb5), 되잡지 않았으니 백은 d3에서 잡은 흑 나이트를 그대로 가져요. 그다음 백은 흑 비숍(f5)이 노리는 나이트(d3)를 c5로 옮겨요(Nc5).",
    );
  });

  it("중간 수: 주된 수순에서 체크한 기물이 잡히는 문제는 「체크하며 피해요」라고 하지 않고, 그 밖에 노려지던 기물이 체크하는 문제는 그 까닭을 말한다", () => {
    const sets = TACTICS.filter((p) => p.tactic === "intermezzo").map((p) => {
      const pos = puzzleState(p).position;
      const move = solutionMove(p);
      return {
        id: p.id,
        taken: moverTaken(pos, move, p.line, p.more),
        hunted: intermezzoWhy(pos, move),
        flees: explain(p.id).join(" ").includes("그래서 먼저 체크하며 피해요."),
      };
    });
    expect(sets.filter((s) => s.taken).map((s) => s.id)).toEqual([
      "intermezzo-10",
    ]);
    expect(sets.filter((s) => s.flees !== (s.hunted && !s.taken))).toEqual([]);
    expect(sets.some((s) => s.flees)).toBe(true);
  });

  it("중간 수: 문제마다 왜 바로 잡지 않는지 말하고, 바로 잡으면 체크할 기물을 잃는다는 글은 판에서 사실이다", () => {
    const sets = TACTICS.filter((p) => p.tactic === "intermezzo");
    const said = sets.map((p) => ({
      id: p.id,
      hasty: explain(p.id).find((t) => t.startsWith("바로 흑 ")),
      flees: explain(p.id).join(" ").includes("그래서 먼저 체크하며 피해요."),
    }));
    expect(said.filter((s) => !s.hasty === !s.flees)).toEqual([]);
    expect(said.filter((s) => s.hasty)).toEqual([
      {
        id: "intermezzo-3",
        hasty:
          "바로 흑 나이트(b6)를 잡으면(Rxb6), 흑 퀸(a6)이 a8로 가서 체크하며(Qa8+) 백 비숍(f8)을 함께 노려요. 먼저 비숍을 b4로 옮겨 체크해 두면, 나중에 흑 퀸이 a8에서 체크해도 비숍은 노리지 못해요.",
        flees: false,
      },
      {
        id: "intermezzo-10",
        hasty:
          "바로 흑 퀸(d4)을 잡으면(Nxd4), 흑 나이트(g2)가 백 룩(e3)을 잡으며 빠져나가요(Nxe3).",
        flees: false,
      },
    ]);

    const play = (id: string, sans: string[]) =>
      sans.reduce(
        (pos, san) => {
          const m = sanToMove(pos, san);
          if (!m) throw new Error(`${id}: ${san}을 둘 수 없다`);
          return applyMove(pos, m);
        },
        puzzleState(byId(id)).position,
      );
    const canTake = (pos: Position, square: string) =>
      legalMoves(pos).some((m) => squareName(m.to) === square);

    // Qa8+ 뒤 백이 무엇을 두어도 흑이 f8의 비숍을 잡고, 백은 퀸을 잡을 수 없다
    const forked = play("intermezzo-3", ["Rxb6", "Qa8+"]);
    expect(inCheck(forked.board, "w")).toBe(true);
    expect(canTake(forked, "a8")).toBe(false);
    expect(
      legalMoves(forked).every((w) => canTake(applyMove(forked, w), "f8")),
    ).toBe(true);
    // Nxe3 뒤 백은 룩을 잡은 나이트를 되잡을 수 없다. 체크부터 하면 백 비숍이 g2의 나이트를 잡을 수 있다
    expect(canTake(play("intermezzo-10", ["Nxd4", "Nxe3"]), "e3")).toBe(false);
    expect(canTake(play("intermezzo-10", ["Re8+", "Kf7"]), "g2")).toBe(true);
  });

  it.each([
    [
      "룩을 잡은 나이트를 백 킹이 되잡으면",
      "6k1/8/7b/P4N2/3q4/1p2RB2/4K1n1/8",
      "Re8+",
    ],
    ["비숍을 묶어 잡는 수가 체크가 아니면", "3B3K/8/8/1b6/8/2N5/7k/r7", "Bc7+"],
    // Qxd8 Qa3+ 뒤 f1의 나이트를 노리는 것은 체크한 퀸이 아니라 흑 킹(e2)이다
    [
      "남은 기물을 체크한 기물이 아니라 다른 흑 기물이 노리면",
      "3nQ3/4K3/8/8/8/5q2/4k3/5N2",
      "Ng3+",
    ],
    // 바로 Bxg6이면 Nd5+가 b6의 비숍을, 체크부터 하면 같은 Nd5+가 c7로 간 비숍을 함께 노린다
    [
      "체크부터 해도 같은 체크가 옮겨 간 기물을 함께 노리면",
      "1k2B3/8/1B3nr1/8/5K2/8/8/8",
      "Bc7+",
    ],
    // 바로 Bxf8이면 Qh4가 체크메이트라, 기물을 잃는다는 말이 맞지 않는다
    ["흑의 체크가 체크메이트면", "5q2/4B1r1/8/8/1Nq5/8/5k2/7K", "Nd3+"],
  ])("중간 수: %s, 바로 잡으면 잃는다고 말하지 않는다", (_, fen, san) => {
    const pos = parseFen(`${fen} w - - 0 30`);
    const move = sanToMove(pos, san) as Move;
    expect(tacticsOf(pos, move).map((s) => s.tactic)).toContain("intermezzo");
    expect(hastyLoss(pos, move)).toBeNull();
  });

  it("중간 수: 체크부터 한 뒤 다른 칸으로 가는 체크만 그 기물을 노리면, 바로 잡으면 같은 칸의 체크에 잃는다고 말한다", () => {
    // 바로 Bxe3이면 Qf5+가 c8의 킹과 f3의 나이트를 함께 노린다. 나이트가 e5로 가며 체크한 뒤에는 f5에서 노리지 못한다
    const pos = parseFen("2K5/8/8/1q4B1/2k5/2b1bN2/8/8 w - - 0 30");
    const loss = hastyLoss(pos, sanToMove(pos, "Ne5+") as Move);
    expect(loss).toMatchObject({
      take: sanToMove(pos, "Bxe3"),
      reply: { to: squareAt("f5") },
      check: true,
    });
  });

  it("과부하: 문제마다 다른 하나부터 잡으면 왜 정답만 못한지, 그것을 잡는 백 수마다 한 줄로 말하고 정말 손해일 때만 손해라고 한다", () => {
    const said = TACTICS.filter((p) => p.tactic === "overload").map((p) => {
      const text = explain(p.id);
      return [
        p.id,
        text.slice(text.findIndex((t) => t.includes("부터 잡으면"))),
      ];
    });
    expect(Object.fromEntries(said)).toEqual({
      "overload-1": [
        "나이트(b6)부터 잡으면 오히려 손해예요. 백 룩(f6)으로 잡으면(Rfxb6) 흑 룩(b2)이 백 룩(b5)을 잡아요(Rxb5). 백이 다시 잡아도(Rxb5) 흑 킹(a4)이 또 잡아요(Kxb5).",
        "백 룩(b5)으로 잡아도(Rbxb6) 흑 나이트(c4)가 되잡아요(Nxb6). 백이 다시 잡아도(Rxb6) 흑 룩(b2)이 또 잡아요(Rxb6).",
      ],
      "overload-4": [
        "나이트(b7)부터 잡으면 오히려 손해예요. 백 퀸(b8)으로 잡으면(Qxb7+) 흑 룩(b5)이 되잡아요(Rxb7). 나이트(d5)까지 잡아도(Bxd5) 퀸값에 못 미쳐요.",
      ],
      "overload-7": [
        "룩(b6)부터 잡으면 오히려 손해예요. 백 비숍(d4)으로 잡으면(Bxb6) 흑 퀸(a8)이 백 퀸(a2)을 잡아요(Qxa2).",
      ],
      // 퀸(9)을 주고 나이트·룩(8)을 얻는다. 이어지는 폰 잡기까지 세면 본전이라 손해라고 하지 않는다
      "overload-9": [
        "나이트(b6)부터 잡으면 정답만큼 얻지 못해요. 백 퀸(a6)으로 잡으면(Qxb6) 흑 비숍(e3)이 되잡아요(Bxb6). 룩(g5)까지 잡아도(Rxg5) 퀸값에 못 미쳐요.",
      ],
      "overload-10": [
        "나이트(b6)부터 잡으면 오히려 손해예요. 백 퀸(b7)으로 잡으면(Qxb6) 흑 비숍(c7)이 되잡아요(Bxb6). 나이트(d6)까지 잡아도(Bxd6) 퀸값에 못 미쳐요.",
      ],
      "overload-11": [
        "룩(b3)부터 잡으면 정답만큼 얻지 못해요. 백 나이트(a5)로 잡으면(Nxb3) 흑 비숍(b5)이 백 비숍(c6)을 잡아(Bxc6), 나이트(f3)를 잡을 백 기물이 없어져요.",
      ],
      "overload-12": [
        "퀸(d4)부터 잡으면 오히려 손해예요. 백 퀸(a7)으로 잡으면(Qxd4+) 흑 나이트(f3)가 체크하며 되잡아요(Nxd4+). 체크를 푸는 사이 흑 룩(h2)이 백 룩(h7)을 잡아요.",
      ],
      "overload-13": [
        "비숍(f7)부터 잡으면 정답만큼 얻지 못해요. 백 폰(g6)으로 잡으면(gxf7) 흑 나이트(h6)가 체크하며 되잡아요(Nxf7+). 체크를 푸는 사이 흑이 나이트(g4)를 살릴 수 있어요.",
      ],
    });
  });

  it("과부하: 다른 하나부터 잡을 때 말한 잡기까지 주고받은 기물 점수를 센다", () => {
    const points = TACTICS.filter((p) => p.tactic === "overload").map((p) => [
      p.id,
      otherFirst(puzzleState(p).position, solutionMove(p)).map((r) => r.points),
    ]);
    expect(Object.fromEntries(points)).toEqual({
      "overload-1": [3 - 5 + 5 - 5, 3 - 5 + 3 - 5],
      "overload-4": [3 - 9 + 3],
      "overload-7": [5 - 9],
      "overload-9": [3 - 9 + 5],
      "overload-10": [3 - 9 + 3],
      "overload-11": [5 - 3],
      "overload-12": [9 - 9 - 5],
      "overload-13": [3 - 1],
    });
  });

  it("과부하: 체크를 푸는 사이 무엇을 잃는지는 백이 체크를 어떻게 풀어도 사실이다", () => {
    const after = (id: string, sans: string[]) =>
      sans.reduce(
        (pos, san) => applyMove(pos, sanToMove(pos, san) as Move),
        puzzleState(byId(id)).position,
      );
    const rook = after("overload-12", ["Qxd4+", "Nxd4+"]);
    expect(inCheck(rook.board, "w")).toBe(true);
    for (const w of legalMoves(rook))
      expect(sanToMove(applyMove(rook, w), "Rxh7")).not.toBeNull();
    const knight = after("overload-13", ["gxf7", "Nxf7+"]);
    expect(inCheck(knight.board, "w")).toBe(true);
    // 백이 체크를 풀며 g4의 나이트를 잡지 못한다
    expect(legalMoves(knight).map((w) => squareName(w.to))).not.toContain("g4");
  });

  it.each([
    // overload-7의 나이트를 c1로 옮기면 a2의 퀸을 지켜, 먼저 잡아도 퀸끼리 바꿀 뿐이다
    [
      "흑이 잡을 백 퀸을 다른 백 기물이 지켜 바꾸기만 되면",
      "qr1n3R/8/1r6/7P/1k1B4/8/Q7/2N1K3",
      "Qxa8",
    ],
    // overload-1의 나이트를 a7로 옮기면 b5의 룩을 지킨다. Rfxb6 Nxb6 뒤에도 Rxb2로 룩을 얻는다(다른 잡기 Rbxb6은 까닭이 있다)
    [
      "잡는 수 가운데 하나라도 되잡힌 뒤 남은 기물을 잡아 이득이면",
      "8/N7/1n3R2/1R6/k1n5/6K1/1r6/8",
      "Rxb2",
    ],
    // Rxc5 Rxd4면 남은 비숍(d7)을 잡을 룩이 없어지지만, 백 퀸(e4)이 되잡아 룩끼리 바꿀 뿐이다
    [
      "흑이 남은 기물을 잡을 백 룩을 잡아도 바꾸기만 되면",
      "2R5/3bq3/k7/2b5/1r1RQ3/8/6K1/8",
      "Rxd7",
    ],
    // overload-9에 흑 룩(a3)을 더한 판: Rxg5 Rxa6으로 퀸을 잃어도 나이트(b6)는 백 킹(b7)이 여전히 노린다
    [
      "흑이 남은 기물을 노리던 백 퀸을 잡아도 다른 백 기물이 그 기물을 노리면",
      "8/1K6/Qn2B3/6r1/2p3R1/r3b3/8/2n4k",
      "Qxb6",
    ],
    // overload-13에 백 퀸(h5)을 더한 판: gxf7 Nxf7+ 뒤 백이 체크를 푸는 수에 따라 나이트(g4)가 살 수도, 못 살 수도 있다
    [
      "백이 체크를 어떻게 푸느냐에 따라 남은 기물이 살지 못하기도 하면",
      "3K4/5b2/P5Pn/7Q/6n1/7B/8/3k4",
      "Qxg4+",
    ],
  ])(
    "과부하: %s, 다른 하나부터 잡으면 정답만 못하다고 말하지 않는다",
    (_, fen, san) => {
      const pos = parseFen(`${fen} w - - 0 30`);
      const move = sanToMove(pos, san) as Move;
      expect(tacticsOf(pos, move).map((s) => s.tactic)).toContain("overload");
      expect(otherFirst(pos, move)).toEqual([]);
    },
  );

  it("과부하: 되잡힌 뒤 남은 기물을 잡으면 손해인 판에서는 그 잡기를 잇지 않는다", () => {
    // overload-4에 흑 룩(b4)을 더하고, Qxb7+를 정답으로 본 판: Bxd5 Rxd5 뒤 Qxb7+는 흑 룩이 퀸을 되잡는다
    const pos = parseFen("1Q6/1n5k/6b1/pr1n4/1r6/K1P5/R5B1/8 w - - 0 30");
    const rows = otherFirst(pos, sanToMove(pos, "Qxb7+") as Move);
    expect(rows.map((r) => [r.why, r.then, r.points])).toEqual([
      ["dear", [], 3 - 3],
    ]);
  });

  it("과부하: 체크를 푸는 사이 흑이 노리던 룩을 백 비숍이 지키면, 잡는다고 하지 않고 노려진 흑 룩을 살릴 수 있다고 말한다", () => {
    const text = explainBoard(
      "6B1/Q6R/2K5/8/1P1q4/5n2/5k1r/8",
      "Rxh2+",
      "overload",
      ["Nxh2", "Qxd4+"],
      {},
    );
    expect(text.at(-1)).toMatch(
      /체크하며 되잡아요\(Nxd4\+\)\. 체크를 푸는 사이 흑이 룩\(h2\)을 살릴 수 있어요\.$/,
    );
  });

  it("과부하: 잡은 기물이 더 비싼 백 기물도 노리고 있던 문제만 그것을 말한다", () => {
    const said = TACTICS.filter((p) => p.tactic === "overload").flatMap((p) =>
      explain(p.id).filter((t) => t.includes("도 노리고 있었어요")),
    );
    expect(said).toEqual([
      "잡은 나이트(d6)는 백 퀸(b7)도 노리고 있었어요. 이제 퀸을 노리는 흑 기물은 없어요.",
    ]);
    // overload-10의 룩을 b8로 옮기면 나이트를 잡은 뒤에도 룩이 퀸을 노린다
    const stillHit = explainBoard(
      "1r1k4/1Qb5/1nPn4/8/8/2P4K/7B/8",
      "Bxd6",
      "overload",
      ["Bxd6", "Qxb6+"],
      {},
    );
    expect(stillHit[0]).toContain("(과부하)");
    expect(stillHit.join(" ")).not.toContain("도 노리고 있었어요");
    // 잡은 나이트(d5)가 노리던 것이 값이 같은 백 나이트(f6)면 말하지 않는다
    const even = parseFen("1Knb3k/1b2r3/4NN2/1pQn4/8/5B2/8/8 w - - 0 30");
    const same = explainTactic(
      even,
      sanToMove(even, "Qxd5") as Move,
      "overload",
    );
    expect(same[0]).toContain("(과부하)");
    expect(same.join(" ")).not.toContain("도 노리고 있었어요");
  });

  it("정답 칸이 흑 킹 바로 옆이고 다른 백 기물이 지키는 문제는, 킹이 왜 잡을 수 없는지 말한다", () => {
    const beside = TACTICS.flatMap((p) => {
      const pos = puzzleState(p).position;
      const move = solutionMove(p);
      const after = applyMove(pos, move);
      const king = after.board.indexOf("bK");
      const [dx, dy] = [
        Math.abs((king % 8) - (move.to % 8)),
        Math.abs((king >> 3) - (move.to >> 3)),
      ];
      const taken = legalMoves(after).some(
        (r) => r.from === king && r.to === move.to,
      );
      return Math.max(dx, dy) === 1 && !taken ? [p.id] : [];
    });
    const said = TACTICS.filter((p) =>
      explain(p.id).some((t) => t.endsWith("지켜서 흑 킹이 잡을 수 없어요.")),
    ).map((p) => p.id);
    expect(said).toEqual(beside);
    expect(explain("intermezzo-11")).toContain(
      "퀸(f4)은 백 비숍(g5)이 지켜서 흑 킹이 잡을 수 없어요.",
    );
  });

  it("발견 공격: 두 기물이 같은 흑 기물을 노리면 「두 노림」 대신 그 기물이 왜 못 달아나는지 말하고, 그것은 판에서 사실이다", () => {
    const sets = TACTICS.filter((p) => p.tactic === "discovered");
    const same = sets.filter((p) => explain(p.id)[1]?.includes("같은 "));
    expect(same.map((p) => p.id)).toEqual(["discovered-9"]);
    expect(
      sets.filter(
        (p) =>
          explain(p.id).join(" ").includes("두 노림을 한 번에") ===
          same.includes(p),
      ),
    ).toEqual([]);
    expect(explain("discovered-9")[1]).toBe(
      "옮긴 룩도 같은 퀸(f7)을 노려요. 퀸(f7) 뒤에 흑 킹(h7)이 있어 퀸은 그 줄을 떠날 수 없고, 줄 위 어디로 옮겨도 백이 잡아요.",
    );
    const p = byId("discovered-9");
    const after = applyMove(puzzleState(p).position, solutionMove(p));
    const flights = legalMoves(after).filter(
      (m) => squareName(m.from) === "f7",
    );
    expect(flights.map((m) => squareName(m.to)).sort()).toEqual([
      "b7",
      "c7",
      "d7",
      "e7",
      "g7",
    ]);
    expect(
      flights.filter(
        (m) => !legalMoves(applyMove(after, m)).some((w) => w.to === m.to),
      ),
    ).toEqual([]);
  });

  it("skewer-4·intermezzo-3: 백이 잡은 기물을 흑이 잡으면 백이 되잡아 흑이 더 잃는다고 말해, 흑이 왜 그 기물을 잡지 않는지 보인다", () => {
    expect(explain("skewer-4").at(-1)).toMatch(
      /잡아요\(Bxf8\)\. 흑 퀸\(g8\)이 백 비숍\(f8\)을 잡으면\(Qxf8\) 백 퀸\(f5\)이 되잡아\(Qxf8\) 흑이 더 잃어요\.$/,
    );
    expect(explain("intermezzo-3").at(-1)).toMatch(
      /흑 퀸\(a6\)이 백 룩\(b6\)을 잡으면\(Qxb6\+\) 백 킹\(c6\)이 되잡아\(Kxb6\) 흑이 더 잃어요\.$/,
    );
  });
});

describe("전술 해설: 수 표기는 그 수를 두는 쪽 문장에 붙는다", () => {
  it("fork-6: 흑의 Qxf3와 백의 Qxf3+가 각자 주어 문장 끝에 붙어 누구의 수인지 갈린다", () => {
    expect(explain("fork-6")[2]).toBe(
      "흑이 가장 좋게 받아 퀸(h3)으로 백 룩(f3)을 잡아도(Qxf3), 백 퀸(c6)이 흑 퀸(f3)을 잡아요(Qxf3+). 여기까지 백은 룩을 주고 퀸을 얻어요.",
    );
  });

  it("어느 해설도 수 표기 뒤에 「(으)로 백 ○이」를 붙여 수 표기를 앞세우지 않는다", () => {
    const front = TACTICS.flatMap((p) => explain(p.id)).filter((t) =>
      /[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?(?:으)?로 백 /.test(t),
    );
    expect(front).toEqual([]);
  });
});

describe("전술 해설: 주고받은 기물 셈", () => {
  // 기준: 보인 수순에서 흑이 백 기물을 잡으면(되잡기·내주는 잡기·되찾기) 「여기까지 백은 …」으로 센다. 흑이 백 기물을 잡지 않는
  // 수순은 백이 잡은 기물이 곧 얻은 것이라 세지 않는다(예전에는 되찾기가 있는 문제만 세어 fork-6·8, clearance-3 등에서 빠졌다)
  const blackTakes = (p: TacticPuzzle) => {
    if (!p.line) return false;
    const after = applyMove(puzzleState(p).position, solutionMove(p));
    const reply = sanToMove(after, p.line[0]);
    return !!reply && after.board[reply.to]?.[0] === "w";
  };

  it("보인 수순(되잡았을 때의 수순 포함)에서 흑이 백 기물을 잡는 문제만, 그리고 그런 문제는 모두 셈 문장이 있다", () => {
    const lined = TACTICS.filter((p) => p.line);
    const want = lined
      .filter(
        (p) =>
          blackTakes(p) || p.more?.regain || p.more?.retake || p.more?.block,
      )
      .map((p) => p.id);
    const got = lined
      .filter((p) => explain(p.id).some((t) => t.includes("여기까지 백은 ")))
      .map((p) => p.id);
    expect(got).toEqual(want);
    expect(want).toEqual(
      expect.arrayContaining(["fork-6", "fork-8", "clearance-3"]),
    );
  });

  it("끌어들이기: 주된 수순이 포크에서 끝나도, 흑이 체크를 풀어야 해서 백이 퀸을 잡는 데까지 말하고 셈을 붙인다", () => {
    expect(explain("decoy-4")[2]).toBe(
      "흑이 가장 좋게 받아 킹(b8)으로 백 룩(c8)을 잡아도(Kxc8), 백 나이트(c4)가 d6으로 가서(Nd6+) 흑 퀸(f7)·킹(c8)을 함께 노려요(포크). 흑은 체크부터 풀어야 해서, 그다음 백 나이트(d6)가 흑 퀸(f7)을 잡아요. 여기까지 백은 룩을 주고 퀸을 얻어요.",
    );
  });

  it("끌어들이기: 폰을 잡으며 포크하면, 잡은 뒤 무엇을 함께 노리는지 말하고 퀸·폰을 얻는다고 센다", () => {
    expect(explain("decoy-7")[2]).toBe(
      "흑이 가장 좋게 받아 킹(g8)으로 백 룩(g7)을 잡아도(Kxg7), 백 나이트(d8)가 흑 폰(e6)을 잡아요(Nxe6+). 그러면서 흑 킹(g7)·퀸(c5)을 함께 노려요(포크). 흑은 체크부터 풀어야 해서, 그다음 백 나이트(e6)가 흑 퀸(c5)을 잡아요. 여기까지 백은 룩을 주고 퀸·폰을 얻어요.",
    );
  });

  it("끌어들이기는 어느 흑 기물이 끌려오고 왜 그 칸인지 말하고, 흑이 잡지 않으면 메이트하는 수를 말한다(피하는 킹, 체크를 막는 퀸)", () => {
    expect(explain("decoy-5").slice(0, 2)).toEqual([
      "비숍을 d5로(Bd5+): 비숍을 내주어 흑 퀸을 그 칸으로 불러들여요(끌어들이기).",
      "백 나이트가 c7로 가면 킹을 노려요. 퀸이 d6에 있으면 킹만 노리지만, d5로 끌려와 있으면 퀸까지 함께 노려요.",
    ]);
    expect(explain("decoy-5")[3]).toBe(
      "흑이 잡지 않고 퀸(d6)을 c6으로 옮겨 체크를 막으면(Qc6), 백 비숍(d5)이 흑 퀸(c6)을 잡아(Bxc6#) 메이트예요. 흑 킹(a8) 옆의 빈칸은 모두 백이 노려요.",
    );
    // 킹 옆에 내준 기물이 남으면 왜 잡지 못하는지, 다른 칸으로는 왜 못 가는지 말한다
    expect(explain("decoy-4")[3]).toBe(
      "흑이 잡지 않고 킹(b8)이 b7로 피하면(Kb7), 백 나이트(c4)가 d6으로 가서(Nd6#) 메이트예요. 흑 킹 옆의 백 룩(c8)은 백 나이트(d6)가 지키고, 빈칸도 모두 백이 노려서 킹이 갈 곳이 없어요.",
    );
  });

  it("메이트한 까닭: 킹 옆에 빈칸이 있을 때만 백이 빈칸을 노린다고 하고, 지켜진 백 기물이 있을 때만 그것을 말한다", () => {
    const why = (fen: string) => mateWhy(parseFen(`${fen} b - - 0 30`).board);
    expect(why("R5k1/5ppp/8/8/8/8/8/4K3")).toBe(
      "흑 킹(g8) 옆의 빈칸은 모두 백이 노려요.",
    );
    expect(why("6rk/5Npp/8/8/8/8/8/4K3")).toBe(
      "흑 킹(h8) 옆에는 빈칸이 없어요.",
    );
    expect(why("5rk1/5ppQ/8/8/8/3B4/8/4K3")).toBe(
      "흑 킹 옆의 백 퀸(h7)은 백 비숍(d3)이 지키고, 빈칸도 모두 백이 노려서 킹이 갈 곳이 없어요.",
    );
    expect(why("5rkr/5ppQ/8/8/8/3B4/8/4K3")).toBe(
      "흑 킹 옆의 백 퀸(h7)은 백 비숍(d3)이 지켜서 킹이 잡을 수 없어요.",
    );
  });

  it("끌어들이기: 흑의 받기가 하나뿐이면 왜 하나뿐인지 먼저 말하고, 받기가 여럿이면 말하지 않는다", () => {
    const only = "흑이 둘 수 있는 수는 하나뿐이에요.";
    expect(
      TACTICS.filter((p) =>
        explain(p.id).join(" ").includes("체크를 막을 길도 없어요."),
      ).map((p) => p.id),
    ).toEqual(["decoy-1", "decoy-2"]);
    expect(explain("decoy-1")[2]).toContain(
      `흑 킹(h1) 옆의 빈칸은 모두 백이 노리고, 체크를 막을 길도 없어요. ${only}`,
    );
    expect(explain("decoy-2")[2]).toContain(
      `흑 킹(a8) 옆의 빈칸은 모두 백이 노리고, 체크를 막을 길도 없어요. ${only}`,
    );
  });

  // decoy-2: 흑 퀸을 백이 잡을 수 있으면, 정답보다 무엇을 더 내주는지까지 말한다. decoy-3·7: 킹이 잡으면 포크가 되니, 흑이 킹이
  // 아니라 퀸으로 잡는다고 말한다
  it("끌어들이기: 나이트가 아닌 기물로 하는 다른 체크마다, 흑이 어떻게 받아 포크가 되지 않는지 한 줄로 말한다", () => {
    const said = TACTICS.filter((p) => p.tactic === "decoy").map((p) => [
      p.id,
      explain(p.id).filter((t) => t.includes("함께 노릴 수 없어요.")),
    ]);
    const open = "다른 체크로는 안 돼요.";
    const end = "그러면 나이트로 킹과 퀸을 함께 노릴 수 없어요.";
    expect(Object.fromEntries(said)).toEqual({
      "decoy-1": [
        `${open} 백 룩(a2)을 h2로 옮기면(Rh2+) 흑 킹(h1)이 그 룩을 잡아요(Kxh2). ${end}`,
        "백 룩(a2)을 a1로 옮기면(Ra1+) 흑 킹(h1)이 g2로 피해요(Kg2). 이때도 함께 노릴 수 없어요.",
      ],
      "decoy-2": [
        `${open} 백 비숍(a6)을 b7로 옮기면(Bb7+) 흑 퀸(e7)이 그 비숍을 잡아요(Qxb7). ${end} 백 룩(b5)이 그 퀸을 잡아도(Rxb7) 흑 킹(a8)이 되잡아(Kxb7), 정답보다 비숍을 하나 더 내줘요.`,
      ],
      "decoy-3": [
        `${open} 백 룩(g3)을 h3으로 옮기면(Rh3+) 흑은 킹이 아니라 퀸(e6)으로 그 룩을 잡아요(Qxh3). ${end}`,
      ],
      "decoy-4": [
        `${open} 백 룩(c6)을 b6으로 옮기면(Rb6+) 흑 폰(a7)이 그 룩을 잡아요(axb6+). ${end}`,
      ],
      "decoy-5": [
        `${open} 백 폰(b6)을 b7로 옮기면(b7+) 흑 킹(a8)이 그 폰을 잡아요(Kxb7). ${end}`,
      ],
      "decoy-6": [
        `${open} 백 룩(e6)을 f6으로 옮기면(Rf6+) 흑 폰(g7)이 그 룩을 잡아요(gxf6). ${end}`,
      ],
      "decoy-7": [
        `${open} 백 룩(f7)을 f8로 옮기면(Rf8+) 흑은 킹이 아니라 퀸(c5)으로 그 룩을 잡아요(Qxf8). ${end}`,
      ],
    });
  });

  it("끌어들이기: 다른 체크가 둘이고 둘째에서 더 내줘도, 둘째 줄에 무엇을 더 내주는지 말한다", () => {
    // decoy-2 판에 백 비숍(e8) 하나를 더 놓은 판
    const said = explainBoard(
      "k3B3/p3q3/B4p2/1R2N3/2KP4/8/6n1/8",
      "Rb8+",
      "decoy",
      ["Kxb8", "Nc6+"],
      {},
    );
    expect(said.slice(-2)).toEqual([
      "다른 체크로는 안 돼요. 백 비숍(e8)을 c6으로 옮기면(Bc6+) 흑 퀸(e7)이 b7로 가서 막아요(Qb7). 그러면 나이트로 킹과 퀸을 함께 노릴 수 없어요.",
      "백 비숍(a6)을 b7로 옮기면(Bb7+) 흑 퀸(e7)이 그 비숍을 잡아요(Qxb7). 이때도 함께 노릴 수 없어요. 백 룩(b5)이 그 퀸을 잡아도(Rxb7) 흑 킹(a8)이 되잡아(Kxb7), 정답보다 비숍을 하나 더 내줘요.",
    ]);
  });

  it("끌어들이기: 다른 체크에서 내주는 둘 가운데 정답이 내주는 것과 같은 기물이 없으면, 하나 더라고 하지 않고 모두 말한다", () => {
    // decoy-4 판에 백 나이트(a8)·비숍(d8)과 흑 룩(g7)을 더 놓은 판: 룩만 주는 정답과 달리 비숍과 나이트를 준다
    const said = explainBoard(
      "Nk1B4/p4qr1/2R5/Kp6/2N5/3P4/8/8",
      "Rc8+",
      "decoy",
      ["Kxc8", "Nd6+"],
      {},
    );
    expect(said.at(-2)).toBe(
      "다른 체크로는 안 돼요. 백 비숍(d8)을 c7로 옮기면(Bc7+) 흑 퀸(f7)이 그 비숍을 잡아요(Qxc7+). 그러면 나이트로 킹과 퀸을 함께 노릴 수 없어요. 백 나이트(a8)가 그 퀸을 잡아도(Nxc7) 흑 룩(g7)이 되잡아(Rxc7), 백은 비숍·나이트를 주고 퀸을 얻어요. 룩만 주는 정답보다 많이 내줘요.",
    );
  });

  // 묶음에 없는 꼴: 기물이 막아서는 받기, 포크 뒤 흑이 기물을 하나 더 잡는 수순
  const BLOCKED = "8/8/8/4N1pp/5N1k/7n/2KB4/7q";

  it("끌어들이기: 흑이 나이트로 체크를 막으면 옮겨 막는다고 말하고, 백이 그 나이트를 잡으며 메이트하는 수를 보인다", () => {
    expect(
      explainBoard(BLOCKED, "Be1+", "decoy", ["Qxe1", "Ng2+"], {
        others: [["Nf2", "#"]],
      })[3],
    ).toBe(
      "흑이 잡지 않고 나이트(h3)를 f2로 옮겨 체크를 막으면(Nf2), 백 비숍(e1)이 흑 나이트(f2)를 잡아(Bxf2#) 메이트예요. 흑 킹(h4) 옆의 빈칸은 모두 백이 노려요.",
    );
  });

  it("끌어들이기에서 흑이 잡지 않아도 메이트가 아니라고 적힌 받기는 메이트라고 하지 않고 잃는 기물을 말한다", () => {
    const said = explainBoard(BLOCKED, "Be1+", "decoy", ["Qxe1", "Ng2+"], {
      others: [["Nf2", "Bxf2#"]],
    });
    expect(said[3]).toContain("백 비숍(e1)이 흑 나이트(f2)를 잡아요.");
    expect(said[3]).not.toContain("메이트");
  });

  it("끌어들이기: 포크 뒤 흑이 비숍을 하나 더 잡으면, 내준 비숍 둘을 모두 세고 퀸을 잡는 말은 한 번만 한다", () => {
    expect(
      explainBoard(
        "5q2/8/2B4p/6Bk/3KN1p1/8/8/8",
        "Be8+",
        "decoy",
        ["Qxe8", "Nf6+"],
        { regain: ["Kxg5", "Nxe8"], others: [["Qf7", "#"]] },
      )[2],
    ).toBe(
      "흑이 가장 좋게 받아 퀸(f8)으로 백 비숍(e8)을 잡아도(Qxe8), 백 나이트(e4)가 f6으로 가서(Nf6+) 흑 킹(h5)·퀸(e8)을 함께 노려요(포크). 그 뒤 흑 킹(h5)이 백 비숍(g5)을 잡으면(Kxg5) 백 나이트(f6)가 흑 퀸(e8)을 잡아(Nxe8), 여기까지 백은 비숍 둘을 주고 퀸을 얻어요.",
    );
  });

  // 셈 문장은 얻은 기물이 없으면 만들지 않는다(`sumText`). 끌어들이기 후보 해설이 「여기까지 백은 룩을 주고 을(를) 얻어요」로
  // 깨진 적이 있다(2026-12-16)
  it("어느 해설에도 빈 이름에 붙은 조사(「주고 을(를) 얻어요」 꼴)가 없다", () => {
    const broken = TACTICS.flatMap((p) =>
      explain(p.id)
        .filter((t) =>
          /(^|[\s,(])(을\(를\)|이\(가\)|은\(는\)|와\(과\))/.test(t),
        )
        .map((t) => `${p.id}: ${t}`),
    );
    expect(broken).toEqual([]);
  });

  // 셈 문장이 비면 앞 문장 뒤 빈칸도 붙이지 않는다(`withSum`)
  it("어느 해설에도 끝 빈칸·앞 빈칸·겹 빈칸이 없다", () => {
    const spaced = TACTICS.flatMap((p) =>
      explain(p.id)
        .filter((t) => /^\s|\s$|\s{2}/.test(t))
        .map((t) => `${p.id}: ${JSON.stringify(t)}`),
    );
    expect(spaced).toEqual([]);
  });

  it("overload-4: 되잡으러 간 룩이 지키던 나이트를 잡는, 과부하가 보이는 수순을 말한다", () => {
    expect(explain("overload-4")).toContain(
      "흑이 룩(b5)으로 백 비숍(d5)을 잡으면(Rxd5), 백 퀸(b8)이 흑 나이트(b7)를 잡아요(Qxb7+). 여기까지 백은 비숍을 주고 나이트 둘을 얻어요. 백 퀸(b7)은 체크하면서 흑 룩(d5)도 노려요.",
    );
    // 마지막 백 수가 체크하며 지키는 기물 없는 흑 기물을 더 노리는 문제는 이것 하나다
    expect(
      TACTICS.filter((p) =>
        / 백 \S+ 체크하면서 흑 /.test(explain(p.id).join(" ")),
      ).map((p) => p.id),
    ).toEqual(["overload-4"]);
  });

  it("과부하: 마지막 퀸이 노리는 룩을 다른 흑 룩이 지키고 있으면, 룩도 노린다고 말하지 않는다", () => {
    const text = explainBoard(
      "1Q6/1n5k/6b1/rr1n4/8/2P5/6B1/7K",
      "Bxd5",
      "overload",
      ["Rxd5", "Qxb7+"],
      {},
    );
    expect(text.filter((t) => /나이트 둘을 얻어요\.$/.test(t))).toHaveLength(1);
  });

  it("되잡지 않는 받기를 주된 수순으로 든 자료(overload-4 판, Kh6 Bxb7): 그 수순과 셈을 먼저 말하고(셈은 일어나지 않는 Rxb7 Qxb7 앞에), 다음 줄에 「d5에서 되잡으면 더 잃어요」의 근거 수순(Rxd5 Qxb7+ Kh6 Qxd5)과 셈을 말해 견주게 한다", () => {
    const p = byId("overload-4");
    const text = explainTactic(
      puzzleState(p).position,
      solutionMove(p),
      p.tactic,
      ["Kh6", "Bxb7"],
      {
        close: true,
        guard: ["Rxb7", "Qxb7"],
        retake: ["Rxd5", "Qxb7+", "Kh6", "Qxd5"],
      },
    );
    expect(text.slice(2, 4)).toEqual([
      "흑이 킹(h7)을 h6으로 옮기면(Kh6), 백은 d5에서 잡은 흑 나이트를 그대로 가진 채 백 비숍(d5)이 흑 나이트(b7)를 잡아요(Bxb7). 여기까지 백은 나이트 둘을 얻어요. 흑 룩(b5)이 백 비숍(b7)을 잡으면(Rxb7) 백 퀸(b8)이 되잡아(Qxb7) 흑이 더 잃어요.",
      "흑이 d5에서 되잡으면 더 잃어요. 흑 룩(b5)이 백 비숍(d5)을 잡으면(Rxd5) 백 퀸(b8)이 흑 나이트(b7)를 잡으며 체크하고(Qxb7+), 흑 킹이 h6으로 피하면(Kh6) 백 퀸(b7)이 흑 룩(d5)도 잡아요(Qxd5). 여기까지 백은 비숍을 주고 룩 하나와 나이트 둘을 얻어요.",
    ]);
  });

  it("셈 문장은 언제나 흑이 잡지 않는 까닭(가정 수순) 문장보다 앞에 온다", () => {
    const after = TACTICS.filter((p) => p.more?.guard).filter((p) => {
      const t = explain(p.id).join(" ");
      const sum = t.indexOf("여기까지 백은");
      return sum >= 0 && sum > t.indexOf("흑이 더 잃어요.");
    });
    expect(after.map((p) => p.id)).toEqual([]);
  });
});

describe("전술 해설: 노리는 것에 킹이 낀 포크", () => {
  const kingForks = TACTICS.filter((p) => {
    if (p.tactic !== "fork") return false;
    const pos = puzzleState(p).position;
    const after = applyMove(pos, solutionMove(p)).board;
    const shape = tacticsOf(pos, solutionMove(p)).find(
      (s) => s.tactic === "fork",
    );
    return !!shape?.targets.some((t) => after[t] === "bK");
  });

  it("「하나만 지킬 수 있어」가 아니라 체크부터 풀어야 한다고 말한다(fork-6·8 등)", () => {
    expect(kingForks.map((p) => p.id)).toEqual(
      expect.arrayContaining(["fork-6", "fork-8"]),
    );
    for (const p of kingForks) {
      const text = explain(p.id)[1] as string;
      expect(text).toMatch(/^킹이 체크를 받아 흑은 체크부터 풀어야 해서, /);
      expect(text).not.toContain("하나만 지킬 수 있어");
    }
  });

  it("「그다음 백이 흑 ○을 잡을 수 있어요」는 흑의 모든 받기 뒤에 참이다(그 기물이 옮겨 갔으면 옮긴 칸에서)", () => {
    const wrong: string[] = [];
    for (const p of kingForks) {
      const pos = puzzleState(p).position;
      const move = solutionMove(p);
      const after = applyMove(pos, move);
      const shape = tacticsOf(pos, move).find((s) => s.tactic === "fork");
      const others = (shape?.targets ?? []).filter(
        (t) => after.board[t] !== "bK",
      );
      for (const r of legalMoves(after)) {
        const next: Position = applyMove(after, r);
        const ok = others.some((t) => {
          const at = r.from === t ? r.to : t;
          const kind = after.board[t]?.[1] as Kind;
          return legalMoves(next).some(
            (m) => m.to === at && next.board[at] === `b${kind}`,
          );
        });
        if (!ok) wrong.push(`${p.id} ${r.from}-${r.to}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe("전술 해설: 첫머리의 옮기는 기물", () => {
  it("interference-3: c1·g1 나이트가 모두 e2를 노리므로(g1은 묶임) 출발 칸을 밝힌다", () => {
    expect(explain("interference-3")[0]).toMatch(
      /^나이트\(c1\)를 e2로\(Ne2\+\): /,
    );
  });

  it("판에 같은 종류 기물이 하나 더 있으면 그 칸에 못 가는 기물이어도 출발 칸을 밝힌다(pin-4 h3 룩은 h4 룩에 막힘)", () => {
    expect(explain("pin-4")[0]).toMatch(/^룩\(h4\)을 h8로\(Rh8\): /);
  });

  it("판에 같은 종류 기물이 하나뿐이면 출발 칸을 붙이지 않는다", () => {
    expect(explain("fork-1")[0]).toMatch(/^퀸을 h1로\(Qh1\+\): /);
  });
});

describe("전술 해설: 흑의 수가 하나뿐인 문제", () => {
  const only = TACTICS.filter(
    (p) =>
      legalMoves(applyMove(puzzleState(p).position, solutionMove(p))).length ===
      1,
  );

  it("흑의 수가 하나뿐인 문제가 있다(clearance-4·6·9·10·11·12, decoy-1·2, intermezzo-6, fork-2)", () => {
    expect(only.map((p) => p.id).sort()).toEqual(
      [
        "clearance-4",
        "clearance-6",
        "clearance-9",
        "clearance-10",
        "clearance-11",
        "clearance-12",
        "decoy-1",
        "decoy-2",
        "fork-2",
        "intermezzo-6",
      ].sort(),
    );
  });

  it.each(only.map((p) => [p.id]))(
    "%s: 해설이 「흑이 둘 수 있는 수는 하나뿐이에요」와 어긋나게 「어떻게」 받아도·풀어도·두어도라고 말하지 않는다",
    (id) => {
      const text = explain(id).join(" ");
      expect(text).toContain("흑이 둘 수 있는 수는 하나뿐이에요.");
      expect(text).not.toMatch(/어떻게 (받아도|풀어도|두어도)/);
    },
  );
});
