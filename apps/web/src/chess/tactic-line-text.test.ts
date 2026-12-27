// 전술 문제 해설의 주된 수순 뒤 글(2026-12-14 처음 보는 독자 점검 두 번): 흑이 되찾는 수와 주고받은 기물, 다른 받기마다 잃는 기물,
// 흑의 수가 하나뿐일 때 「어떻게 풀어도」를 쓰지 않는지, 수 표기가 누구의 수인지 갈리는지, 판에 둘 이상인 같은 종류 기물을
// 가르는지. 자료(`more`)가 기물 값만 센 탐색과 같은지는 bench 기록이 본다(tactics-suite.ts `material`).
import {
  applyMove,
  type Kind,
  legalMoves,
  type Position,
  sanToMove,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS, type ChessPuzzle } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import { explainTactic, tacticsOf } from "./tactics";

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

describe("전술 해설: 주된 수순 뒤 흑이 되찾는 것", () => {
  it("interference-1: 기물 점수로 받기끼리 같으므로 「가장 좋게」라고 하지 않고, Rxf3 뒤 흑 Bxb6+와 받기마다 잃는 기물을 말한 뒤 어떻게 받아도 3점 이상 잃는다고 맺는다", () => {
    expect(explain("interference-1").slice(2)).toEqual([
      "흑이 퀸(h3)으로 백 비숍(f3)을 잡으면(Qxf3), 백 룩(f6)이 흑 퀸(f3)을 잡아요(Rxf3). 그 뒤 흑 비숍(e3)이 백 비숍(b6)을 잡아도(Bxb6+), 여기까지 백은 비숍 둘을 주고 퀸을 얻어요.",
      "다른 받기에서는 퀸(h3)을 g2로 옮기면(Qg2) 백 비숍(f3)이 흑 퀸(g2)을 잡고, 킹(h1)을 g1·h2로 옮기면(Kg1·Kh2) 백 비숍(b6)이 흑 비숍(e3)을 잡아요. 흑은 어떻게 받아도 기물 점수로 3점 이상 잃어요.",
    ]);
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

  it("clearance-2: 흑이 바로 잡아 버리는 Re4+는 포크라 하지 않고 체크로 말하며, 수마다 누가 두는지 밝히고 「수밖에 없어」를 한 번만 쓴다", () => {
    const last = explain("clearance-2").at(-1) as string;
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

  it("interference-7: 흑 Qxg4+ 뒤 백이 퀸을 잡고 흑 킹이 되잡아 퀸끼리 바꾸는 데까지 말한다", () => {
    expect(explain("interference-7")[2]).toBe(
      "흑이 가장 좋게 받아 킹(f6)을 g5로 옮겨도(Kg5), 백 퀸(g3)이 흑 나이트(g2)를 잡아요(Qxg2). 그 뒤 흑 퀸(e4)이 백 폰(g4)을 잡으며 체크해요(Qxg4+). 백 퀸(g2)이 흑 퀸(g4)을 잡고(Qxg4+) 흑 킹(g5)이 되잡아(Kxg4), 퀸끼리 바꿔요. 여기까지 백은 폰을 주고 나이트를 얻어요.",
    );
  });

  it("interference-7: 다른 받기는 백의 같은 수라도 잡히는 기물이 다르면 따로 말한다(Qf4·Nf4 뒤 Rxf4+)", () => {
    const others = explain("interference-7").at(-1) as string;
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
      "흑의 가장 좋은 받기는 여럿이에요. 그 가운데 룩(e5)을 b5로 옮기면(Rb5), 되잡지 않았으니 백은 d3에서 잡은 흑 나이트를 그대로 가져요. 그다음 백은 흑 비숍(f5)이 노리는 나이트(d3)를 f2로 옮겨요(Nf2).",
    );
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
      .filter((p) => blackTakes(p) || p.more?.regain || p.more?.retake)
      .map((p) => p.id);
    const got = lined
      .filter((p) => explain(p.id).some((t) => t.includes("여기까지 백은 ")))
      .map((p) => p.id);
    expect(got).toEqual(want);
    expect(want).toEqual(
      expect.arrayContaining(["fork-6", "fork-8", "clearance-3"]),
    );
  });

  it("decoy-3: 주된 수순이 포크에서 끝나도, 흑이 체크를 풀어야 해서 백이 퀸을 잡는 데까지 말하고 셈을 붙인다", () => {
    expect(explain("decoy-3").slice(2)).toEqual([
      "흑이 가장 좋게 받아 킹(g8)으로 백 비숍(f7)을 잡아도(Kxf7), 백 나이트(d7)가 e5로 가서(Nde5+) 흑 킹(f7)·퀸(d3)을 함께 노려요(포크). 킹이 체크를 받아 흑은 체크부터 풀어야 해서, 그다음 백 나이트(e5)가 흑 퀸(d3)을 잡아요. 여기까지 백은 비숍을 주고 퀸을 얻어요.",
      "흑이 잡지 않고 킹(g8)을 h7로 옮기면(Kh7), 백 나이트(d7)가 f8로 가서(Nf8#) 메이트예요.",
    ]);
  });

  it("끌어들이기는 어느 흑 기물이 끌려오는지 말하고, 흑이 잡지 않으면 메이트하는 수를 말한다(기물을 잡으며 메이트하는 decoy-5)", () => {
    expect(explain("decoy-5")[1]).toBe(
      "흑이 e1에서 잡으면 흑 퀸이 그 칸으로 끌려와요.",
    );
    expect(explain("decoy-5").at(-1)).toBe(
      "흑이 잡지 않고 나이트(h3)를 f2로 옮기면(Nf2), 백 비숍(e1)이 흑 나이트(f2)를 잡아(Bxf2#) 메이트예요.",
    );
  });

  it("끌어들이기에서 흑이 잡지 않아도 메이트가 아니라고 적힌 받기는 메이트라고 하지 않고 잃는 기물을 말한다", () => {
    const p = TACTICS.find((x) => x.id === "decoy-5") as (typeof TACTICS)[0];
    const said = explainTactic(
      puzzleState(p).position,
      solutionMove(p),
      "decoy",
      p.line,
      { others: [["Nf2", "Bxf2#"]] },
    );
    expect(said.at(-1)).toContain("백 비숍(e1)이 흑 나이트(f2)를 잡아요.");
    expect(said.at(-1)).not.toContain("메이트");
  });

  it("decoy-8: 포크 뒤 흑이 비숍을 하나 더 잡으면, 내준 비숍 둘을 모두 세고 퀸을 잡는 말은 한 번만 한다", () => {
    expect(explain("decoy-8")[2]).toBe(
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

  it("overload-4: 주된 수순(Kh6 Bxb7)과 셈을 먼저 말하고(셈은 일어나지 않는 Rxb7 Qxb7 앞에), 다음 줄에 「d5에서 되잡으면 더 잃어요」의 근거 수순(Rxd5 Qxb7+ Kh6 Qxd5)과 셈을 말해 견주게 한다", () => {
    expect(explain("overload-4").slice(2)).toEqual([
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

  it("흑의 수가 하나뿐인 문제가 있다(clearance-1·2·4·5·6·7, decoy-1·2, intermezzo-6, fork-2)", () => {
    expect(only.map((p) => p.id).sort()).toEqual(
      [
        "clearance-1",
        "clearance-2",
        "clearance-4",
        "clearance-5",
        "clearance-6",
        "clearance-7",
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
