import {
  applyMoves,
  faceColors,
  invertMoves,
  isSolved,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import { describe, expect, it } from "vitest";

import { caseAlgs } from "../practice/drill";
import { CUBIE_STAGES } from "../practice/size-stages";
import { ollClaims } from "./__test__/oll-claims";
import { TWO_LOOK_OLL, TWO_LOOK_PLL } from "./algs-2look";
import { OLL_CASES } from "./algs-oll";
import { PLL_CASES } from "./algs-pll";
import {
  type ChunkFrom,
  LL_CASES,
  LL_LESSONS,
  type LlCase,
  type UpTurn,
} from "./full-ll-picks";
import { goalMet } from "./judge";

const n = 3;
const TURNS: UpTurn[] = ["", "U", "U'", "U2"];
const SITE = [...OLL_CASES, ...PLL_CASES];
const TWO_LOOK = [...TWO_LOOK_OLL, ...TWO_LOOK_PLL];

/** 수 하나씩(띄어쓰기 없이 붙여 적은 CubeSkills 꼴 「RUR'U」도). 「R2'」는 「R2」와 같다 */
const tokens = (alg: string): string[] =>
  (alg.match(/[RLUDFBrludfbMESxyz]w?(?:2'|2|')?/g) ?? []).map((t) =>
    t.endsWith("2'") ? t.slice(0, -1) : t,
  );
const text = (ts: readonly string[]) => ts.join(" ");
const flip = (t: string) =>
  t.endsWith("2") ? t : t.endsWith("'") ? t.slice(0, -1) : `${t}'`;
const inverse = (ts: readonly string[]) => ts.toReversed().map(flip);
const contains = (hay: readonly string[], needle: readonly string[]) =>
  hay.some((_, i) => needle.every((t, j) => hay[i + j] === t));

/** 그림 모양: 맞춘 큐브를 z2로 쥐고(노란 면 위) 그림 공식의 거꾸로 */
const pictureOf = (c: LlCase) =>
  applyMoves(n, solvedCube(n), [
    ...parseMoves(n, "z2"),
    ...invertMoves(parseMoves(n, c.picture)),
  ]);
const isPll = (c: LlCase) => c.id.startsWith("pll-");
const run = (c: LlCase, pre: string, alg: string) =>
  applyMoves(n, pictureOf(c), parseMoves(n, `${pre} ${alg}`.trim()));
const solves = (c: LlCase, pre: string, alg: string) =>
  goalMet(n, run(c, pre, alg), isPll(c) ? "ll" : "oll");

const order = new Map(LL_CASES.map((c, i) => [c.id, i]));
const lessonIndex = (key: string) => LL_LESSONS.findIndex((l) => l.key === key);

/** 덩어리 출처의 공식(2단계 공식이나 이 표의 앞선 경우의 고른 공식) */
function refAlg(ref: string): string | undefined {
  return (
    TWO_LOOK.find((x) => x.id === ref)?.algs[0] ??
    LL_CASES.find((x) => x.id === ref)?.alg
  );
}

function matchesFrom(moves: string, from: ChunkFrom): boolean {
  const ref = refAlg(from.ref);
  if (!ref) return false;
  const mine = tokens(moves);
  const upper = (ts: string[]) => ts.map((t) => t.toUpperCase());
  // wide: 두 층(소문자)과 한 층(대문자)만 다르다. 어느 쪽이 두 층이든 같은 꼴로 본다
  const want = from.as === "wide" ? upper(tokens(ref)) : tokens(ref);
  const seen =
    from.as === "same"
      ? mine
      : from.as === "wide"
        ? upper(mine)
        : from.as === "flip"
          ? mine.map(flip)
          : inverse(mine);
  return from.part ? contains(want, seen) : text(seen) === text(want);
}

describe("전체 OLL·PLL 공식 고르기: 경우가 빠짐없다", () => {
  it("OLL 57과 PLL 21이 한 번씩, 모두 78개다", () => {
    expect(LL_CASES.map((c) => c.id).toSorted()).toEqual(
      SITE.map((c) => c.id).toSorted(),
    );
  });

  it("묶음 강은 차례대로 붙어 나오고 OLL 강이 아홉 칸 중 여덟, PLL 강이 다섯이다", () => {
    const seen = LL_CASES.map((c) => c.lesson).filter(
      (k, i, all) => all[i - 1] !== k,
    );
    expect(seen).toEqual(LL_LESSONS.map((l) => l.key));
    expect(seen.filter((k) => k.startsWith("pll-"))).toHaveLength(5);
    expect(seen.filter((k) => k.startsWith("oll-"))).toHaveLength(8);
  });

  it("묶음 강의 경우 수는 docs/57 2-2 표와 같다", () => {
    const count = Object.fromEntries(
      LL_LESSONS.map((l) => [
        l.key,
        LL_CASES.filter((c) => c.lesson === l.key).length,
      ]),
    );
    expect(count).toEqual({
      "pll-edges": 4,
      "pll-corners": 3,
      "pll-adjacent": 6,
      "pll-diagonal": 4,
      "pll-g": 4,
      "oll-ocll": 7,
      "oll-tscw": 8,
      "oll-ccp": 6,
      "oll-ifish": 8,
      "oll-knight": 8,
      "oll-l": 6,
      "oll-bolt": 6,
      "oll-dot": 8,
    });
  });

  it("그림 공식은 지금 사이트 자료의 공식 가운데 하나다(그림이 사이트와 같은 모양)", () => {
    for (const c of LL_CASES) {
      const site = SITE.find((x) => x.id === c.id);
      expect(site?.algs, c.id).toContain(c.picture);
    }
  });

  it("사이트 대표 공식(algs[0])은 강이 가르치는 고른 공식과 같다(공식 연습·Cubie 「공식 보기」가 강과 같은 공식)", () => {
    const differ = LL_CASES.filter(
      (c) => SITE.find((x) => x.id === c.id)?.algs[0] !== c.alg,
    ).map((c) => c.id);
    expect(differ).toEqual([]);
  });

  it("Cubie 상황 반복 연습의 OLL·PLL 단계는 78개 경우를 모두 갖고, 공식 목록 첫 줄이 강의 고른 공식이다", () => {
    const stages = CUBIE_STAGES.filter((s) => s.id === "oll" || s.id === "pll");
    expect(stages.map((s) => [s.id, s.cases.length])).toEqual([
      ["oll", 57],
      ["pll", 21],
    ]);
    const first = new Map(
      stages.flatMap((s) => s.cases.map((c) => [c.id, caseAlgs(c)[0]])),
    );
    const differ = LL_CASES.filter((c) => first.get(c.id) !== c.alg).map(
      (c) => c.id,
    );
    expect(differ).toEqual([]);
  });

  it("대표 공식을 옮겨도 공식 연습의 시작 모양(setup, 없으면 대표 공식의 거꾸로)은 강 그림과 같다", () => {
    for (const c of LL_CASES) {
      const site = SITE.find((x) => x.id === c.id);
      if (!site) throw new Error(c.id);
      const make = site.setup
        ? parseMoves(n, site.setup)
        : invertMoves(parseMoves(n, site.algs[0] as string));
      const start = applyMoves(n, solvedCube(n), [
        ...parseMoves(n, "z2"),
        ...make,
      ]);
      expect(Array.from(faceColors(n, start)).join(""), c.id).toBe(
        Array.from(faceColors(n, pictureOf(c))).join(""),
      );
    }
  });
});

describe("전체 OLL·PLL 공식 고르기: 엔진으로 푼다", () => {
  it.each(LL_CASES)(
    "$id: 그림 모양에서 윗면 돌리기 「$auf」 뒤 고른 공식이 그 경우를 푼다",
    (c) => {
      expect(solves(c, c.auf, c.alg)).toBe(true);
    },
  );

  it("PLL은 공식 뒤 윗면 돌리기까지 치면 큐브가 다 맞는다", () => {
    for (const c of LL_CASES.filter(isPll)) {
      expect(c.after, c.id).toBeDefined();
      const end = run(c, c.auf, `${c.alg} ${c.after ?? ""}`.trim());
      expect(isSolved(n, end), c.id).toBe(true);
    }
  });

  it("OLL은 공식 뒤 윗면 돌리기를 두지 않는다", () => {
    for (const c of LL_CASES.filter((x) => !isPll(x)))
      expect(c.after, c.id).toBeUndefined();
  });

  it("「어느 쪽으로 쥐어도 돼요」라고 한 경우는 윗면 돌리기 넷 모두에서 풀린다", () => {
    const any = LL_CASES.filter((c) => c.grip.startsWith("어느 쪽으로"));
    expect(any.map((c) => c.id)).toEqual([
      "pll-h",
      "pll-na",
      "pll-nb",
      "oll-20",
    ]);
    for (const c of any)
      for (const t of TURNS)
        expect(solves(c, t, c.alg), `${c.id} ${t}`).toBe(true);
  });

  it("그렇지 않은 경우는 넷 가운데 풀리지 않는 윗면 돌리기가 있다(쥐는 법이 필요하다)", () => {
    for (const c of LL_CASES.filter((x) => !x.grip.startsWith("어느 쪽으로")))
      expect(
        TURNS.filter((t) => !solves(c, t, c.alg)).length,
        c.id,
      ).toBeGreaterThan(0);
  });

  it("옮겨 적은 CubeSkills 제안 공식도 그 경우를 푼다(큐브 돌리기·윗면 돌리기를 앞에 붙여)", () => {
    const fronts = ["", "y", "y'", "y2"].flatMap((r) =>
      TURNS.map((t) => `${r} ${t}`.trim()),
    );
    for (const c of LL_CASES) {
      const alg = text(tokens(c.cubeSkills.replace(/\[.*?\]/g, "")));
      expect(
        fronts.some((f) => solves(c, f, alg)),
        `${c.id}: ${c.cubeSkills}`,
      ).toBe(true);
    }
  });
});

describe("전체 OLL·PLL 공식 고르기: 덩어리 짜임", () => {
  it.each(LL_CASES)("$id: 덩어리를 이으면 고른 공식과 같다", (c) => {
    expect(text(c.chunks.flatMap((k) => tokens(k.moves)))).toBe(
      text(tokens(c.alg)),
    );
  });

  it("「앞에서 배운」 덩어리는 그 공식에 실제로 그 꼴로 들어 있다", () => {
    for (const c of LL_CASES)
      for (const k of c.chunks)
        if (k.from)
          expect(
            matchesFrom(k.moves, k.from),
            `${c.id} ${k.moves} ← ${k.from.ref} ${k.from.as}`,
          ).toBe(true);
  });

  it("앞선 경우를 부른 덩어리는 앞 강(같은 강이면 앞 칸)의 경우를 부른다", () => {
    for (const c of LL_CASES)
      for (const k of c.chunks) {
        const ref = k.from?.ref;
        if (!ref || ref.startsWith("2look-")) continue;
        const r = LL_CASES.find((x) => x.id === ref);
        expect(r, `${c.id} → ${ref}`).toBeDefined();
        if (!r) continue;
        const before =
          lessonIndex(r.lesson) < lessonIndex(c.lesson) ||
          (r.lesson === c.lesson &&
            (order.get(r.id) ?? 0) < (order.get(c.id) ?? 0));
        expect(before, `${c.id} → ${ref}`).toBe(true);
      }
  });

  it("2단계에서 배운 공식은 그대로 고른다(기준 ①)", () => {
    const known = new Set(TWO_LOOK.map((x) => x.algs[0]));
    const picked = LL_CASES.filter((c) => known.has(c.alg)).map((c) => c.id);
    // docs/57 2-2: OLL 21–27·44·45·2, PLL Ua·Ub·H·Z·T·Y
    expect(picked.toSorted()).toEqual(
      [
        "oll-21",
        "oll-22",
        "oll-23",
        "oll-24",
        "oll-25",
        "oll-26",
        "oll-27",
        "oll-44",
        "oll-45",
        "oll-2",
        "pll-ua",
        "pll-ub",
        "pll-h",
        "pll-z",
        "pll-t",
        "pll-y",
      ].toSorted(),
    );
    for (const c of LL_CASES)
      expect(c.reason === "2look", c.id).toBe(known.has(c.alg));
  });

  it("고른 까닭 갈래가 공식과 맞는다", () => {
    for (const c of LL_CASES) {
      if (c.reason === "same") expect(c.alg, c.id).toBe(c.picture);
      if (c.reason === "cubeskills") {
        // CubeSkills 제안에서 앞의 큐브 돌리기(y)만 윗면 돌리기로 바꿨다
        const cs = tokens(c.cubeSkills.replace(/\[.*?\]/g, ""));
        const body = cs[0]?.startsWith("y") ? cs.slice(1) : cs;
        expect(text(tokens(c.alg)), c.id).toBe(text(body));
      }
      if (c.reason === "chunks")
        expect(
          c.chunks.some((k) => k.from),
          `${c.id}: 덩어리 까닭인데 출처 덩어리가 없음`,
        ).toBe(true);
    }
  });
});

describe("전체 OLL·PLL 공식 고르기: 글", () => {
  it("모든 경우에 알아보는 법·쥐는 법·고른 까닭이 해요체 마침표 문장으로 있다", () => {
    for (const c of LL_CASES)
      for (const s of [c.look, c.grip, c.why]) {
        expect(s.length, c.id).toBeGreaterThan(5);
        expect(s, c.id).toMatch(/요\.$|요\)\.?$|\)\.$/);
      }
  });

  it("PLL 알아보는 법이 「○를 △에 두면」으로 말하는 자리는 쥐는 법의 자리와 같다(헤드라이트를 뒤에 두고 알아본 뒤 오른쪽에 쥐게 하지 않는다)", () => {
    let checked = 0;
    for (const c of LL_CASES.filter(isPll)) {
      const said = c.look.match(/[을를] (앞|뒤|왼쪽|오른쪽)에 두면/)?.[1];
      const held = c.grip.match(
        /[을를] (앞|뒤|왼쪽|오른쪽)에 두고 쥐어요/,
      )?.[1];
      if (said) expect(held, c.id).toBe(said);
      checked += said ? 1 : 0;
    }
    expect(checked).toBe(12);
  });

  it("PLL 쥐는 법이 말한 옆면에 헤드라이트(양 끝 같은 색)나 윗줄 셋이 같은 색이 실제로 있다", () => {
    const FACE = { 앞: 2, 오른쪽: 1, 뒤: 5, 왼쪽: 4 } as const;
    let checked = 0;
    for (const c of LL_CASES.filter(isPll)) {
      const m = c.grip.match(
        /^(헤드라이트|윗줄 셋이 같은 색인 옆면)[을를] (앞|뒤|왼쪽|오른쪽)에 두고 쥐/,
      );
      if (!m) continue;
      checked++;
      const s = applyMoves(n, pictureOf(c), parseMoves(n, c.auf));
      const col = faceColors(n, s);
      const f = FACE[m[2] as keyof typeof FACE];
      const row = [0, 1, 2].map((i) => col[f * 9 + i]);
      expect(row[0], c.id).toBe(row[2]);
      if (m[1] !== "헤드라이트") expect(row[1], c.id).toBe(row[0]);
    }
    expect(checked).toBe(14);
  });

  it("OLL 알아보는 법이 「○를 △에 두면」으로 말하는 자리는 쥐는 법이 「○를 △에 두고」로 말하는 자리와 같다", () => {
    let checked = 0;
    const P = "(?:앞|뒤)-(?:왼쪽|오른쪽)|앞|뒤|왼쪽|오른쪽";
    const place = (end: string) =>
      new RegExp(`[을를] ((?:${P})(?:(?:과|와) (?:${P}))?)에 ${end}`);
    for (const c of LL_CASES.filter((x) => !isPll(x))) {
      // 쥐는 법은 「엣지 블럭 둘을 뒤와 왼쪽에, 코너 블럭을 뒤-오른쪽에 두고」처럼 자리를 여럿 말할 수 있다
      const said = c.look.match(place("두면"))?.[1];
      const held = [
        ...c.grip.matchAll(
          new RegExp(`[을를] ((?:${P})(?:(?:과|와) (?:${P}))?)에`, "g"),
        ),
      ].map((m) => m[1]);
      if (said) expect(held, c.id).toContain(said);
      checked += said ? 1 : 0;
    }
    expect(checked).toBe(28);
  });

  it("OLL 알아보는 법·쥐는 법이 말하는 모양(위를 보는 블럭, 옆면 윗줄 노란 스티커)이 쥔 모양에 실제로 있다", () => {
    let claims = 0;
    for (const c of LL_CASES.filter((x) => !isPll(x))) {
      const s = applyMoves(n, pictureOf(c), parseMoves(n, c.auf));
      const found = ollClaims(`${c.look} ${c.grip}`);
      for (const k of found)
        expect(k.holds(s), `${c.id}: ${k.text}`).toBe(true);
      if (!c.grip.startsWith("어느 쪽으로"))
        expect(found.length, `${c.id}: 맞춰 볼 낱말이 없음`).toBeGreaterThan(0);
      claims += found.length;
    }
    expect(claims).toBeGreaterThan(120);
  });

  it("낱말표(docs/47 1-1)에서 다른 뜻으로 정한 「칸」·「막대」와 화면 글에 안 쓰는 「단원」·「과정」을 쓰지 않는다", () => {
    for (const c of LL_CASES)
      for (const s of [c.look, c.grip, c.why])
        expect(s, c.id).not.toMatch(/칸|막대|단원|과정/);
  });
});
