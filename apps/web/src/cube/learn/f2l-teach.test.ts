// F2L 41가지 갈래 강(f2l-teach.ts, lessons-f2l.ts, docs/47 16-87)을 엔진으로 본다: 41가지가 공식 연습 자료와 하나씩 맞고,
// 풀이가 모두 「윗면 돌리기 + 자리 올렸다 내리기」로 기본 모양을 만든 뒤 기본 넣기로 끝나며, 덩어리 글의 모양 주장이 맞고,
// 출처 공식이 그 경우를 풀고, 갈래 강 쪽이 모든 경우를 시연이나 해 보기로 다루는지.
import { solvedCube } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { ZZ_PAIRS } from "../practice/zz";
import { F2L_SOURCE } from "./__test__/f2l-source";
import { F2L_CASES } from "./algs-f2l";
import { BEGINNER_CASE_SHEETS } from "./beginner-cases";
import {
  BASIC_INSERTS,
  basicAfter,
  demoOrder,
  F2L_TEACH,
  F2L_TEACH_GROUPS,
  f2lCaption,
  f2lShape,
  f2lSolution,
  f2lStart,
  f2lTeach,
  GREEN,
  insertMoves,
  mirrorAlg,
  mirrorNeighbor,
  mirrorPartner,
  SELF_MIRRORED,
  sameShape,
  sideStickersMatch,
} from "./f2l-teach";
import { goalMet } from "./judge";
import { f2lPair } from "./lessons-cfop";
import { CROSS_F2L } from "./lessons-cross-f2l";
import { demoShapeWords, F2L_GROUP_LESSONS } from "./lessons-f2l";
import { setupFor } from "./notation";
import { play3 } from "./play3";

const AUFS = ["", "U", "U2", "U'"] as const;
const start = (id: string) => f2lStart(f2lTeach(id));
const solves = (s: PuzzleState, alg: string) =>
  goalMet(3, play3(s, alg), "f2l");
/** 윗면 돌리기를 이어 합친 꼴(「U' U'」 → 「U2」) */
function joinTurns(alg: string): string {
  const out: string[] = [];
  const q: Record<string, number> = { U: 1, U2: 2, "U'": 3 };
  for (const m of alg.split(/\s+/).filter(Boolean)) {
    const last = out.at(-1);
    if (last && last in q && m in q) {
      const t = ((q[last] as number) + (q[m] as number)) % 4;
      out.pop();
      if (t) out.push(["", "U", "U2", "U'"][t] as string);
    } else out.push(m);
  }
  return out.join(" ");
}

describe("41가지 경우", () => {
  it("공식 연습 자료(F2L_CASES)의 41가지와 같은 id·같은 시작 모양이다", () => {
    expect(F2L_TEACH.map((t) => t.id)).toEqual(F2L_CASES.map((c) => c.id));
    for (const c of F2L_CASES)
      expect(f2lTeach(c.id).setup).toBe(setupFor(c.algs[0] as string, "z2"));
  });

  it("41가지는 윗면을 돌려 봐도 서로 다른 모양이다", () => {
    const key = (s: PuzzleState) =>
      AUFS.map((a) => JSON.stringify(f2lShape(play3(s, a))))
        .sort()
        .join("|");
    expect(new Set(F2L_TEACH.map((t) => key(f2lStart(t)))).size).toBe(41);
  });

  it("표 글(모양 한 줄)도 41가지가 모두 다르다", () => {
    expect(new Set(F2L_TEACH.map((t) => f2lCaption(f2lStart(t)))).size).toBe(
      41,
    );
  });
});

// 공식 연습 이름은 표 번호 + 엔진이 잰 모양 한 줄(docs/47 16-88). 기억으로 옮긴 번호(자료의 F2L 5가 출처 16번)와 엔진 판정과
// 다른 이름(「흰색 위·붙은 짝」은 엔진으로 가짜 짝)이 다시 들어오지 않게 묶는다
describe("공식 연습 이름", () => {
  const sourceNo = (id: string) => F2L_SOURCE.find((s) => s.id === id)?.no;

  it("이름은 「F2L <출처 표 번호> <그 경우 시작 모양의 f2lCaption>」이다", () => {
    for (const c of F2L_CASES)
      expect(c.name, c.id).toBe(
        `F2L ${sourceNo(c.id)} ${f2lCaption(f2lStart(f2lTeach(c.id)))}`,
      );
  });

  it("자료 차례는 출처 표 번호 차례(1~41)다", () => {
    expect(F2L_CASES.map((c) => sourceNo(c.id))).toEqual(
      Array.from({ length: 41 }, (_, i) => i + 1),
    );
  });

  it("출처 번호가 경우 id 번호와 다른 경우도 이름은 출처 번호를 쓴다: f2l-5는 F2L 16", () => {
    expect(F2L_CASES.find((c) => c.id === "f2l-5")?.name).toBe(
      "F2L 16 코너 블럭 흰색 앞\xa0· 엣지 블럭 위-뒤, 초록이 위",
    );
  });

  // 좁은 카드에서 「흰색 앞 / · 엣지 블럭」처럼 「·」가 줄 첫머리에 오지 않게(고정 규칙 3절)
  it("「·」 앞은 줄바꿈 없는 빈칸이다: F2L 41가지 이름과 ZZ 짝 넣기 열두 이름", () => {
    const names = [...F2L_CASES, ...ZZ_PAIRS].map((c) => c.name);
    expect(names).toHaveLength(53);
    expect(names.filter((n) => / ·/.test(n))).toEqual([]);
    expect(names.filter((n) => !n.includes("\xa0· "))).toEqual([]);
  });
});

describe("갈래", () => {
  it("다섯 갈래가 41가지를 한 번씩 나눈다(4·12·12·8·5)", () => {
    expect(F2L_TEACH_GROUPS.map((g) => g.ids.length)).toEqual([
      4, 12, 12, 8, 5,
    ]);
    const all = F2L_TEACH_GROUPS.flatMap((g) => g.ids).sort();
    expect(all).toEqual(F2L_CASES.map((c) => c.id).sort());
  });

  it("갈래는 두 블럭의 자리와 코너 블럭 흰색 방향으로 정해진다", () => {
    const groupBy = (s: PuzzleState): string => {
      const sh = f2lShape(s);
      const cornerIn = sh.corner === "DFR";
      const edgeIn = sh.edge === "FR";
      if (cornerIn && edgeIn) return "f2l-slot-both";
      if (cornerIn || edgeIn) return "f2l-slot-one";
      if (BASIC_INSERTS.some((b) => solves(s, b.alg))) return "f2l-basic";
      return sh.white === "U" ? "f2l-up" : "f2l-side";
    };
    for (const t of F2L_TEACH) expect(groupBy(f2lStart(t)), t.id).toBe(t.group);
  });

  it("위 층에 있는 코너 블럭은 모두 넣을 자리 바로 위(앞-오른쪽 위)에서 시작한다", () => {
    for (const t of F2L_TEACH) {
      const sh = f2lShape(f2lStart(t));
      if (sh.corner !== "DFR") expect(sh.corner, t.id).toBe("UFR");
    }
  });
});

describe("풀이", () => {
  it.each(F2L_TEACH.map((t) => [t.id, t] as const))(
    "%s: 풀이가 십자와 다른 자리를 지키며 짝을 넣는다",
    (_id, t) => {
      expect(solves(f2lStart(t), f2lSolution(t))).toBe(true);
    },
  );

  it("모양을 만드는 덩어리는 윗면 돌리기와 자리 올렸다 내리기(R x R'·F' x F)로만 이루어진다", () => {
    const TURN = /^U['2]?$/;
    const bad: string[] = [];
    for (const t of F2L_TEACH) {
      for (const ch of t.chunks.slice(0, -1)) {
        const ms = ch.moves.split(" ");
        let i = 0;
        while (i < ms.length) {
          const m = ms[i] as string;
          if (TURN.test(m)) {
            i += 1;
            continue;
          }
          const [a, x, b] = ms.slice(i, i + 3);
          const ok =
            ((a === "R" && b === "R'") || (a === "F'" && b === "F")) &&
            TURN.test(x ?? "");
          if (!ok) bad.push(`${t.id}: ${ch.moves}`);
          i += 3;
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("자리 올렸다 내리기 여섯은 십자와 다른 세 자리를 흐트러뜨리지 않는다", () => {
    const held = play3(solvedCube(3), "z2");
    for (const t of [
      "R U R'",
      "R U' R'",
      "R U2 R'",
      "F' U' F",
      "F' U F",
      "F' U2 F",
    ]) {
      const s = play3(held, t);
      for (const g of ["f2l-pair:FL", "f2l-pair:BR", "f2l-pair:BL"] as const)
        expect(goalMet(3, s, g), `${t} ${g}`).toBe(true);
    }
  });

  it("마지막 덩어리는 윗면 돌리기 + 기본 넣기이고, 그 앞 모양이 정말 그 기본 모양이다", () => {
    for (const t of F2L_TEACH) {
      const before = play3(
        f2lStart(t),
        t.chunks
          .slice(0, -1)
          .map((c) => c.moves)
          .join(" "),
      );
      const last = t.chunks.at(-1)?.moves ?? "";
      const hit = AUFS.flatMap((auf) =>
        BASIC_INSERTS.filter(
          (b) =>
            insertMoves(auf, b.alg) === last &&
            basicAfter(before, auf)?.alg === b.alg,
        ),
      );
      expect(hit.length, `${t.id}: ${last}`).toBeGreaterThan(0);
    }
  });

  it("덩어리 글의 모양 주장(붙은 짝·붙이며 넣기·앞에서 본 경우)이 엔진과 맞는다", () => {
    const PAIR = ["U R U' R'", "U' F' U F"];
    const JOIN = ["R U R'", "F' U' F"];
    for (const t of F2L_TEACH) {
      let s = f2lStart(t);
      for (const ch of t.chunks) {
        s = play3(s, ch.moves);
        if (!ch.makes) continue;
        const basics = AUFS.map((a) => basicAfter(s, a)?.alg);
        if (ch.makes === "pair")
          expect(
            basics.some((b) => b && PAIR.includes(b)),
            `${t.id} ${ch.moves}`,
          ).toBe(true);
        else if (ch.makes === "join")
          expect(
            basics.some((b) => b && JOIN.includes(b)),
            `${t.id} ${ch.moves}`,
          ).toBe(true);
        else
          expect(
            AUFS.some((a) => sameShape(play3(s, a), start(ch.makes as string))),
            `${t.id} ${ch.moves} → ${ch.makes}`,
          ).toBe(true);
      }
    }
  });

  it("글이 「붙은 짝이 돼요」·「붙이며 넣기 모양」이라고 하면 덩어리의 모양 주장도 그것이다", () => {
    for (const t of F2L_TEACH)
      for (const ch of t.chunks) {
        if (/붙은 짝이 돼요/.test(ch.says))
          expect(ch.makes, `${t.id} ${ch.moves}`).toBe("pair");
        if (/붙이며 넣기 모양(이 돼요|이에요)\.$/.test(ch.says))
          expect(ch.makes, `${t.id} ${ch.moves}`).toBe("join");
      }
  });

  it("앞에서 본 경우로 이어지는 덩어리는 그 경우 풀이를 그대로 잇는다(윗면 돌리기만 합침)", () => {
    for (const t of F2L_TEACH)
      t.chunks.forEach((ch, i) => {
        if (!ch.makes || ch.makes === "pair" || ch.makes === "join") return;
        const rest = joinTurns(
          t.chunks
            .slice(i + 1)
            .map((c) => c.moves)
            .join(" "),
        );
        const ref = f2lSolution(f2lTeach(ch.makes));
        const ok = AUFS.some((a) => joinTurns(`${a} ${ref}`) === rest);
        expect(ok, `${t.id}: ${rest} / ${ch.makes}: ${ref}`).toBe(true);
      });
  });

  it("흰색이 위인 코너 블럭 옆에 붙은 엣지 블럭 넷은 옆면 스티커로 갈린다: 색이 같으면 코너 블럭을 먼저 자리에(23·24), 다르면 엣지 블럭을 숨긴다(17·18)", () => {
    const touching = F2L_TEACH.filter((t) => {
      const sh = f2lShape(f2lStart(t));
      return (
        sh.white === "U" &&
        sh.corner === "UFR" &&
        sh.edge.startsWith("U") &&
        sh.kind !== "apart"
      );
    });
    const byRule = (match: boolean) =>
      touching
        .filter((t) => sideStickersMatch(f2lStart(t)) === match)
        .map((t) => t.id);
    expect(byRule(true)).toEqual(["f2l-23", "f2l-24"]);
    expect(byRule(false)).toEqual(["f2l-17", "f2l-18"]);
    for (const t of touching) {
      // 첫 덩어리 뒤 코너 블럭이 넣을 자리에 들어가는지가 글의 갈림과 같다
      const after = play3(f2lStart(t), t.chunks[0]?.moves ?? "");
      expect(f2lShape(after).corner === "DFR", t.id).toBe(
        sideStickersMatch(f2lStart(t)),
      );
    }
    // 시연 쪽 글과 덩어리 글도 같은 기준을 말한다
    expect(demoShapeWords("f2l-17")).toContain("색이 달라요");
    expect(demoShapeWords("f2l-23")).toContain("색이 같아요");
    expect(f2lTeach("f2l-17").chunks[0]?.says).toContain("색이 다르니");
    expect(f2lTeach("f2l-23").chunks[0]?.says).toContain("색이 같으니");
  });

  it("맞바꾼 짝이 없는 시연 경우는 맞바꾸고 윗면을 돌리면 같은 갈래의 이웃 시연 경우가 된다(해 보기 글의 주장)", () => {
    for (const g of F2L_TEACH_GROUPS) {
      const order = demoOrder(g.key);
      order.forEach((id, i) => {
        if (
          mirrorPartner(id) ||
          (SELF_MIRRORED as readonly string[]).includes(id)
        )
          return;
        const m = mirrorAlg(f2lSolution(f2lTeach(id)));
        const near = [order[i - 1], order[i + 1]].filter(
          (x): x is string => x !== undefined,
        );
        const hit = near.filter((n) =>
          AUFS.some((a) => solves(start(n), `${a} ${m}`)),
        );
        expect(hit.length, id).toBe(1);
        // 글이 대는 이웃과 「윗면을 먼저 돌려야」: 맞바꾼 수는 윗면 돌리기 없이는 그 모양을 풀지 못한다
        const n = mirrorNeighbor(id);
        expect(n?.id, id).toBe(hit[0]);
        expect(n?.auf, id).not.toBe("");
        expect(solves(start(n?.id ?? ""), m), id).toBe(false);
      });
    }
  });

  it("해 보기로 가르치는 경우는 시연 경우의 풀이를 좌우로 뒤바꾼 것이다", () => {
    for (const t of F2L_TEACH) {
      if (!t.mirrorOf) continue;
      expect(f2lSolution(t)).toBe(mirrorAlg(f2lSolution(f2lTeach(t.mirrorOf))));
    }
  });
});

describe("출처(solvethecube.com F2L 표)", () => {
  it("41가지 공식이 하나씩 이 사이트 경우와 짝지어지고, 공식마다 그 경우를 푼다", () => {
    expect(F2L_SOURCE.map((s) => s.no)).toEqual(
      Array.from({ length: 41 }, (_, i) => i + 1),
    );
    expect(new Set(F2L_SOURCE.map((s) => s.id)).size).toBe(41);
    for (const s of F2L_SOURCE) {
      const ok = AUFS.some((a) => solves(start(s.id), `${a} ${s.alg}`));
      expect(ok, `${s.no} ${s.alg} → ${s.id}`).toBe(true);
    }
  });

  it("「강 풀이가 출처 공식과 같다」는 표시가 맞다", () => {
    for (const s of F2L_SOURCE) {
      const taught = joinTurns(f2lSolution(f2lTeach(s.id)));
      const same = AUFS.some((a) => joinTurns(`${a} ${s.alg}`) === taught);
      expect(same, `${s.no} ${s.alg} / ${taught}`).toBe(s.same);
    }
  });
});

describe("갈래 강", () => {
  it("「3×3 십자와 F2L」 강의가 「F2L 짝」 뒤에 갈래 강 넷을 갈래 차례로 둔다", () => {
    const ids = CROSS_F2L.lessons.map((l) => l.id);
    expect(ids.slice(ids.indexOf(f2lPair.id))).toEqual(
      F2L_TEACH_GROUPS.map((g) => g.lesson),
    );
  });

  it("강마다 첫 쪽에 그 갈래 표, 강 끝 연습·확인은 그 갈래", () => {
    for (const l of [f2lPair, ...F2L_GROUP_LESSONS]) {
      const g = F2L_TEACH_GROUPS.find((x) => x.lesson === l.id);
      expect(l.drill).toBe("f2l");
      expect(l.drillGroup).toBe(g?.key);
    }
    for (const l of F2L_GROUP_LESSONS)
      expect(l.steps[0]?.sheet).toBe(`beginner-${l.drillGroup}`);
    expect(f2lPair.steps.some((s) => s.sheet === "beginner-f2l-look")).toBe(
      true,
    );
  });

  it("갈래 강이 그 갈래의 모든 경우를 시연이나 해 보기로 다룬다(시연은 덩어리째, 해 보기는 그 경우 풀이를 힌트로)", () => {
    for (const l of F2L_GROUP_LESSONS) {
      const g = F2L_TEACH_GROUPS.find((x) => x.lesson === l.id);
      for (const id of g?.ids ?? []) {
        const t = f2lTeach(id);
        const pages = l.steps.filter(
          (s) => s.setup && "alg" in s.setup && s.setup.alg === t.setup,
        );
        const demo = pages.find((s) => s.kind === "demo");
        const tries = pages.filter((s) => s.kind === "try");
        if (t.mirrorOf) {
          expect(demo, `${id} 시연 없음`).toBeUndefined();
          expect(tries.map((s) => s.alg)).toEqual([f2lSolution(t)]);
        } else {
          expect(demo?.alg, id).toBe(f2lSolution(t));
          expect(demo?.chunks?.map((c) => c.moves)).toEqual(
            t.chunks.map((c) => c.moves),
          );
          // 좌우를 뒤바꾼 짝이 있으면 그 짝을 해 보고, 없으면 같은 경우를 해 본다
          expect(tries.length, `${id} 해 보기`).toBe(mirrorPartner(id) ? 0 : 1);
        }
        for (const s of tries) {
          expect(s.goal).toBe("f2l-pair:FR");
          // 해 보기 힌트 공식도 정말 그 모양을 푼다(같은 모양을 뒤바꾼 손놀림 포함)
          expect(solves(f2lStart(t), s.alg ?? "")).toBe(true);
        }
      }
    }
  });

  it("첫머리 문제의 답이 그림의 모양과 맞는다", () => {
    const [side, slotOne, up, both] = F2L_GROUP_LESSONS.map(
      (l) => l.steps[0]?.quiz,
    );
    expect(side?.choices[side.answer]).toBe("떨어져 있어요");
    expect(slotOne?.choices[slotOne.answer]).toBe("코너 블럭");
    expect(up?.choices[up.answer]).toBe("위");
    expect(both?.choices[both.answer]).toBe("엣지 블럭만 뒤집혔어요");
  });

  it("첫머리 문제 해설이 말하는 자리·방향이 그림의 엔진 상태와 맞는다", () => {
    const [side, slotOne, up, both] = F2L_GROUP_LESSONS.map((l) => {
      const st = l.steps[0];
      const alg = st?.setup && "alg" in st.setup ? st.setup.alg : "";
      return {
        why: st?.quiz?.why ?? "",
        sh: f2lShape(play3(solvedCube(3), alg)),
      };
    });
    // 흰색이 옆: 「엣지 블럭이 위-뒤에 있어」
    expect(side?.why).toContain("엣지 블럭이 위-뒤에");
    expect(side?.sh.edge).toBe("UB");
    // 박힌 블럭 하나: 「흰색을 아래로 하고 넣을 자리에 들어가 있어요. 엣지 블럭은 위 층」
    expect(slotOne?.why).toContain("흰색을 아래로 하고 넣을 자리에");
    expect(slotOne?.why).toContain("엣지 블럭은 위 층");
    expect([slotOne?.sh.corner, slotOne?.sh.white]).toEqual(["DFR", "D"]);
    expect(slotOne?.sh.edge.startsWith("U")).toBe(true);
    // 흰색이 위: 「흰 스티커가 위를 봐요」
    expect(up?.why).toContain("흰 스티커가 위");
    expect(up?.sh.white).toBe("U");
    // 박힌 두 블럭: 「코너 블럭은 흰색이 아래를 보며 제대로 들어가 있고, 엣지 블럭만 뒤집혀」
    expect(both?.why).toContain("흰색이 아래를 보며 제대로");
    expect(both?.why).toContain("엣지 블럭만 뒤집혀");
    expect([both?.sh.corner, both?.sh.white, both?.sh.edge]).toEqual([
      "DFR",
      "D",
      "FR",
    ]);
    expect(both?.sh.edgeShown).not.toBe(GREEN);
  });

  it("갈래 표의 할 일 한 줄은 모양을 만드는 수와 넣는 수를 차례로 대어 풀이 전체가 된다", () => {
    for (const g of F2L_TEACH_GROUPS) {
      const sheet = BEGINNER_CASE_SHEETS[`beginner-${g.key}`];
      for (const c of sheet.cases) {
        const moves = (c.action.match(/[RUF]['2]?(?=[ 로으])/g) ?? []).join(
          " ",
        );
        expect(moves, c.id).toBe(f2lSolution(f2lTeach(c.id)));
      }
    }
  });
});
