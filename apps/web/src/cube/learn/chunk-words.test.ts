// 공식 덩어리 말(chunk-words.ts, docs/47 16-76): 덩어리를 뜻으로 나누고 하는 일을 말하는지, ZBLL 강 472가지와 1LLL 강 새 공식
// 전부를 엔진으로 본다. 말이 가리키는 짝·자리·위 층 블럭은 시연 큐브(흰 면 아래로 쥔 모양)에서 덩어리 앞뒤 상태로 맞춰 본다.
import {
  applyMoves,
  cubeTopology,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { beforeAll, describe, expect, it } from "vitest";
import {
  brokenPairs,
  PAIR_NAMES,
  type PairName,
  pairClaimErrors,
} from "./__test__/ll-pairs";
import { LL1_IDS, ll1Alg, ll1Role, loadLl1Algs } from "./algs-1lll";
import {
  demoStart,
  KNOWN_TRIGGERS,
  NEW_CHUNK,
  NEXT_CHUNK,
  teachChunks,
} from "./chunk-words";
import { goalMet } from "./judge";
import {
  INTRO_CASE,
  ll1Chunks,
  ll1HeldSetup,
  previewOf,
} from "./lessons-cfop-1lll-steps";
import { zbllChunks, zbllHeldSetup } from "./lessons-zz-zbll-steps";
import { mirrorAlg } from "./ll-cases";
import { invertAlg } from "./notation";
import type { AlgChunk } from "./types";
import { chunkAlg } from "./zbll-chunks";
import { ZBLL_PICKS, type ZbllPick } from "./zbll-picks";

const n = 3;
const play = (alg: string, s: PuzzleState = solvedCube(n)) =>
  alg.trim() === "" ? s : applyMoves(n, s, parseMoves(n, alg));
const toks = (a: string) => a.split(" ").filter(Boolean);

// ── 위상: 조각마다 스티커 자리(엔진 위상에서 읽는다) ──
const topo = cubeTopology(n);
const U_FACE = 0;
/** 조각(자리) → 그 스티커 자리들, 첫째는 윗면·아랫면 쪽 스티커가 있으면 그것 */
const spotsOfPiece = new Map<number, number[]>();
topo.stickers.forEach((s, i) => {
  const xs = spotsOfPiece.get(s.piece) ?? [];
  xs.push(i);
  spotsOfPiece.set(s.piece, xs);
});
const FACE = (i: number) => topo.stickers[i]?.face as number;
const upSpots = [...spotsOfPiece.values()].filter(
  (xs) => xs.length >= 2 && xs.some((i) => FACE(i) === U_FACE),
);
const upLayer = new Set(upSpots.flat());
const FACE_OF: Record<string, number> = { 앞: 2, 뒤: 5, 오른쪽: 1, 왼쪽: 4 };
const D_FACE = 3;
/** 짝 자리(코너 자리, 엣지 자리)의 스티커 자리들 */
function slotSpots(p: PairName): number[][] {
  const [a, b] = p.split("-") as [string, string];
  const fs = [FACE_OF[a], FACE_OF[b]];
  return [...spotsOfPiece.values()].filter((xs) => {
    const faces = xs.map(FACE).sort();
    const corner = [...fs, D_FACE].sort();
    const edge = [...fs].sort();
    return faces.join() === corner.join() || faces.join() === edge.join();
  });
}
const where = (s: PuzzleState, id: number) => s.perm.indexOf(id);
/** 스티커 자리 i에 지금 든 스티커의 색(맞춘 큐브에서 그 스티커가 있던 면) */
const color = (s: PuzzleState, i: number) =>
  Math.floor((s.perm[i] as number) / 9);

// ── 말 → 엔진 확인 ──
const NAME = "(?:앞|뒤)-(?:오른쪽|왼쪽)";
const LIST = `(${NAME}(?:·${NAME})*)`;
const NUM: Record<string, number> = { 하나: 1, 둘: 2, 셋: 3, 넷: 4 };

/** 위 층 코너·엣지 자리에서 조각이 바뀐 수와 제자리에서 돈 수 */
function upMoves(before: PuzzleState, after: PuzzleState) {
  const r = { cm: 0, ct: 0, em: 0, et: 0 };
  for (const xs of upSpots) {
    const b = xs.map((i) => before.perm[i] as number);
    const a = xs.map((i) => after.perm[i] as number);
    const corner = xs.length === 3;
    if ([...b].sort().join() !== [...a].sort().join()) {
      if (corner) r.cm++;
      else r.em++;
    } else if (b.join() !== a.join()) {
      if (corner) r.ct++;
      else r.et++;
    }
  }
  return r;
}

/** 덩어리 말이 틀린 블럭을 가리키나(틀린 것 설명 목록) */
function claimErrors(says: string, before: PuzzleState, after: PuzzleState) {
  const errs = pairClaimErrors(says, after);
  if (/아래 두 층이 돌아와요/.test(says) && !goalMet(n, after, "f2l"))
    errs.push("아래 두 층이 돌아온다 했는데 아님");
  const slot = says.match(
    new RegExp(
      `${LIST} 자리에 든 블럭을 위 층으로 올(?:리고, 위 층 블럭을 그 자리에 넣어요|려요)`,
    ),
  );
  if (slot) {
    const swap = slot[0].includes("그 자리에 넣어요");
    for (const p of (slot[1] as string).split("·") as PairName[])
      for (const xs of slotSpots(p)) {
        const was = before.perm[xs[0] as number] as number;
        if (!upLayer.has(where(after, was)))
          errs.push(`${p} 자리 블럭이 위 층으로 가지 않음`);
        const now = after.perm[xs[0] as number] as number;
        if (swap && !upLayer.has(where(before, now)))
          errs.push(`${p} 자리에 든 블럭이 위 층에서 오지 않음`);
      }
  }
  if (/짝 자리는 그대로 두고/.test(says))
    for (const p of PAIR_NAMES)
      for (const xs of slotSpots(p))
        for (const i of xs)
          if (before.perm[i] !== after.perm[i]) errs.push(`${p} 자리가 바뀜`);
  // 짝을 위 층으로 꺼냈으면 그 짝의 코너 블럭·엣지 블럭(지금 센터 색과 같은 색의 조각)이 위 층에 있다
  const out = says.match(new RegExp(`${LIST} 짝을 위 층으로 꺼내`));
  if (out) {
    for (const p of (out[1] as string).split("·") as PairName[])
      for (const xs of slotSpots(p)) {
        // 그 자리의 집 색(센터 색) 조합을 가진 조각을 찾는다
        const homeColors = xs
          .map((i) => color(after, Math.floor(i / 9) * 9 + 4))
          .sort()
          .join();
        const holder = [...spotsOfPiece.values()].find(
          (ys) =>
            ys.length === xs.length &&
            ys
              .map((i) => color(after, i))
              .sort()
              .join() === homeColors,
        );
        if (!holder?.some((i) => upLayer.has(i)))
          errs.push(`${p} 짝 조각이 위 층에 없음`);
      }
  }
  // 「흐트러진 짝은 (여전히) 앞 덩어리와 같아요」면 흐트러진 짝이 덩어리 앞뒤로 같다
  if (
    /흐트러진 짝은 (여전히 )?앞 덩어리와 같아요/.test(says) &&
    brokenPairs(before).join() !== brokenPairs(after).join()
  )
    errs.push(
      `흐트러진 짝이 그대로라 했는데 ${brokenPairs(before)} → ${brokenPairs(after)}`,
    );
  // 아래 층 엣지 블럭: 「아직 제자리가 아니에요」면 덩어리 뒤 그 자리 스티커가 센터 색과 다르고 말하지 않은 자리는
  // 맞다. 「도 비켜나요」면 덩어리 앞에는 맞던 자리가 뒤에 다르고, 말하지 않은 자리는 새로 비켜나지 않았다
  const SIDES = "((?:앞|오른쪽|뒤|왼쪽)(?:·(?:앞|오른쪽|뒤|왼쪽))*)";
  const downOff = (s: PuzzleState, side: string) => {
    const face = FACE_OF[side] as number;
    const spot = [...spotsOfPiece.values()].find(
      (xs) =>
        xs.length === 2 &&
        [...xs.map(FACE)].sort().join() === [D_FACE, face].sort().join(),
    ) as number[];
    return spot.some(
      (i) => color(s, i) !== color(s, Math.floor(i / 9) * 9 + 4),
    );
  };
  const still = says.match(
    new RegExp(`아래 층 ${SIDES} 엣지 블럭은 아직 제자리가 아니에요`),
  );
  if (still) {
    const said = (still[1] as string).split("·");
    for (const side of Object.keys(FACE_OF))
      if (downOff(after, side) !== said.includes(side))
        errs.push(
          `아래 층 ${side} 엣지 블럭: 말 ${said.includes(side)} 엔진 ${downOff(after, side)}`,
        );
  }
  const moved = says.match(new RegExp(`아래 층 ${SIDES} 엣지 블럭도 비켜나요`));
  if (moved) {
    const said = (moved[1] as string).split("·");
    for (const side of Object.keys(FACE_OF)) {
      const fresh = downOff(after, side) && !downOff(before, side);
      if (fresh !== said.includes(side))
        errs.push(
          `아래 층 ${side} 엣지 블럭이 새로 비켜남: 말 ${said.includes(side)} 엔진 ${fresh}`,
        );
    }
  }
  if (/짝은 모두 제자리에 둔 채 위 층에서/.test(says)) {
    const m = upMoves(before, after);
    const c = says.match(/코너 블럭 (하나|둘|셋|넷)의 자리를 바(?:꾸|꿔)/);
    const ct = says.match(/코너 블럭 (하나|둘|셋|넷)[을를] 제자리에서 돌/);
    const e = says.match(/엣지 블럭 (하나|둘|셋|넷)의 자리를 바(?:꾸|꿔)/);
    const et = says.match(
      /(?:엣지 블럭 |바꾸고 )(하나|둘|셋|넷)[을를] 제자리에서 뒤집/,
    );
    const said = {
      cm: c ? NUM[c[1] as string] : 0,
      ct: ct ? NUM[ct[1] as string] : 0,
      em: e ? NUM[e[1] as string] : 0,
      et: et ? NUM[et[1] as string] : 0,
    };
    if (JSON.stringify(said) !== JSON.stringify(m))
      errs.push(`위 층: 말 ${JSON.stringify(said)} 엔진 ${JSON.stringify(m)}`);
  }
  return errs;
}

/** 시연 하나: 쥔 모양에서 덩어리마다 앞뒤 상태와 함께 */
function* steps(setup: string, chunks: AlgChunk[]) {
  let s = play(setup);
  for (const [i, c] of chunks.entries()) {
    const before = s;
    s = play(c.moves, s);
    yield { c, i, before, after: s, prev: chunks[i - 1] };
  }
}

const ZBLL_IDS = Object.keys(ZBLL_PICKS);
let LL1_NEW: string[] = [];
beforeAll(async () => {
  await loadLl1Algs();
  LL1_NEW = LL1_IDS.filter((id) => ll1Role(id).role === "new");
});
/** 몸통 덩어리(새로 외우는 덩어리 말이 정하는 것): ZBLL 고른 공식, 1LLL 새 공식 */
const zbllBody = (id: string) => {
  const p = ZBLL_PICKS[id] as ZbllPick;
  const moves = p.chunks.flatMap((c) => c.inner ?? [c]).map((c) => c.moves);
  const demo = [p.pre, ...moves, p.post].filter((m) => m !== "").join(" ");
  return teachChunks(p.chunks, demoStart(demo, p.pre));
};
const allDemos = () => [
  ...ZBLL_IDS.map((id) => ({
    id,
    setup: zbllHeldSetup(id),
    chunks: zbllChunks(id),
  })),
  ...LL1_NEW.map((id) => ({
    id,
    setup: ll1HeldSetup(id),
    chunks: ll1Chunks(id),
  })),
];

describe("덩어리 나누기", () => {
  it("덩어리를 이으면 원 공식과 같다(ZBLL 472, 1LLL 새 공식 336)", () => {
    for (const id of ZBLL_IDS) {
      const p = ZBLL_PICKS[id] as ZbllPick;
      expect(
        zbllBody(id)
          .map((c) => c.moves)
          .join(" "),
        id,
      ).toBe(p.chunks.map((c) => c.moves).join(" "));
    }
    expect(LL1_NEW).toHaveLength(336);
    for (const id of LL1_NEW) {
      const body = ll1Chunks(id).filter((c) => !c.says.startsWith("공식 앞에"));
      expect(body.map((c) => c.moves).join(" "), id).toBe(ll1Alg(id).alg);
    }
  });

  it("몸통에 한 수짜리 덩어리가 없다", () => {
    const ones: string[] = [];
    for (const id of ZBLL_IDS)
      for (const c of zbllBody(id))
        if (toks(c.moves).length === 1) ones.push(`${id} ${c.moves}`);
    for (const id of LL1_NEW)
      for (const c of ll1Chunks(id).filter(
        (x) => !x.says.startsWith("공식 앞에"),
      ))
        if (toks(c.moves).length === 1) ones.push(`${id} ${c.moves}`);
    expect(ones).toEqual([]);
  });

  it("한 수를 앞 덩어리에 붙이고, 알려진 덩어리는 그 이름으로 잡는다", () => {
    // 앞에서 배운 2단계 공식 뒤의 윗면 돌리기 한 수는 그 덩어리 끝에 붙는다
    const said = teachChunks(chunkAlg("F R U R' U' F' U2", "ll1"));
    expect(said).toEqual([
      {
        moves: "F R U R' U' F' U2",
        says: "앞에서 배운 2단계 「가로줄」 공식이에요. 이어서 U2로 윗면을 돌려요.",
      },
    ]);
    // 흐트러뜨리고 되돌리는 사이의 R U R' U'는 이름으로 잡고, 하는 일을 엔진으로 말한다
    const trig = teachChunks(chunkAlg("R2 D R U R' U' D' R2", "ll1"));
    expect(trig.map((c) => c.moves)).toEqual(["R2 D", "R U R' U'", "D' R2"]);
    expect(trig[1]?.says).toBe(
      "R U R' U' 덩어리예요. 앞-오른쪽 자리에 든 블럭을 위 층으로 올리고, 위 층 블럭을 그 자리에 넣어요.",
    );
  });

  it("R U R' U'(그 거꾸로·거울)와 R' F R F' 그대로는 모두 그 이름으로 잡히고, 거꾸로·거울이라 한 말이 수와 맞는다", () => {
    let named = 0;
    for (const { id, chunks } of allDemos())
      for (const c of chunks) {
        const core = toks(c.moves)
          .filter(
            (m, i, a) => !(/^U/.test(m) && (i === 0 || i === a.length - 1)),
          )
          .join(" ");
        const hit = KNOWN_TRIGGERS.get(core);
        // 앞에서 배운 공식(의 앞부분·뒷부분)·짝 시연·흐트러뜨리기와 되돌리기로 이름이 붙은 것은 그 이름이 먼저다
        const otherName = /앞에서 배운|공식의|되돌려요|옮겨 둬요/.test(c.says);
        // R' F R F'의 거꾸로·거울은 배우지 않았을 수 있어 이름 대신 하는 일만 말한다
        const learned = hit && (hit[0] === "R U R' U'" || hit[1] === "");
        if (learned && !otherName) {
          expect(c.says, `${id} ${c.moves}`).toMatch(
            new RegExp(`${hit[0]} 덩어리|같은 덩어리를 한 번 더`),
          );
          named++;
        }
        const m = c.says.match(
          /^(?:.*?)([RLUFr' 2]+)는? (R U R' U'|R' F R F') 덩어리를 (거울에 비춰 거꾸로|거울에 비춰|거꾸로) 친 수예요/,
        );
        if (m) {
          const [, mv, base, how] = m as unknown as [
            string,
            string,
            string,
            string,
          ];
          const turned =
            how === "거꾸로"
              ? invertAlg(base)
              : how === "거울에 비춰"
                ? mirrorAlg(base)
                : invertAlg(mirrorAlg(base));
          expect(mv.trim(), `${id} ${c.moves}`).toBe(turned);
        }
      }
    expect(named).toBeGreaterThanOrEqual(5);
  });
});

describe("덩어리 말", () => {
  it("말이 가리키는 짝·자리·위 층 블럭이 시연 큐브의 덩어리 앞뒤 상태와 맞는다", () => {
    const errs: string[] = [];
    let claims = 0;
    for (const { id, setup, chunks } of allDemos())
      for (const { c, before, after, prev } of steps(setup, chunks)) {
        for (const e of claimErrors(c.says, before, after))
          errs.push(`${id} [${c.moves}] ${e} — ${c.says}`);
        if (/짝|자리 블럭|위 층에서/.test(c.says)) claims++;
        if (c.says.startsWith("같은 덩어리를 한 번 더"))
          expect(prev?.moves, `${id} ${c.moves}`).toBe(c.moves);
      }
    expect(errs.slice(0, 5)).toEqual([]);
    expect(claims).toBeGreaterThan(800);
  });

  it("하는 일을 말하지 못한 덩어리(「새로 외우는 덩어리」)가 ZBLL·1LLL 어디에도 없다", () => {
    const left = allDemos().flatMap(({ id, chunks }) =>
      chunks
        .filter((c) => c.says === NEW_CHUNK || c.says === NEXT_CHUNK)
        .map((c) => `${id} ${c.moves}`),
    );
    expect(left).toEqual([]);
  });

  it("ZBLL 수네 모양 3 「U2 R' U2 R」은 돌아온 짝과 아직 비켜난 아래 층 엣지 블럭을 말한다", () => {
    // 처음 옮겨 두는 덩어리가 그 엣지 블럭을 옮긴다고 먼저 말한다
    expect(
      zbllChunks("zbll-s3-h").find((x) => x.moves === "F R' F'")?.says,
    ).toContain("아래 층 오른쪽 엣지 블럭도 비켜나요.");
    const c = zbllChunks("zbll-s3-h").find((x) => x.moves === "U2 R' U2 R");
    expect(c?.says).toBe(
      "먼저 U2로 윗면을 돌려요. 뒤-오른쪽 짝을 제자리에 넣어요. 아래 층 오른쪽 엣지 블럭은 아직 제자리가 아니에요.",
    );
  });

  it("잇따른 두 덩어리의 말풍선이 같지 않다(ZBLL 472, 1LLL 3,422 모두)", () => {
    const same: string[] = [];
    const demos = [
      ...ZBLL_IDS.map((id) => ({ id, chunks: zbllChunks(id) })),
      ...LL1_IDS.map((id) => ({ id, chunks: ll1Chunks(id) })),
    ];
    for (const { id, chunks } of demos)
      chunks.forEach((c, i) => {
        if (i > 0 && chunks[i - 1]?.says === c.says)
          same.push(`${id} [${c.moves}] ${c.says}`);
      });
    expect(same.slice(0, 5)).toEqual([]);
  });

  it("앞 덩어리와 같은 일은 짧게 말하고, 「같은 공식을 한 번 더」는 바로 앞 덩어리와 공식 몸통이 같다", () => {
    let short = 0;
    // 앞뒤에 붙은 윗면 돌리기를 뺀 몸통
    const core = (m: string) =>
      toks(m)
        .filter(
          (x, i, a) => !(/^U[2']?$/.test(x) && (i === 0 || i === a.length - 1)),
        )
        .join(" ");
    for (const { id, chunks } of allDemos())
      chunks.forEach((c, i) => {
        if (
          /흐트러진 짝은 (여전히 )?앞 덩어리와 같아요|같은 일을 (한 번 더|또 한 번)/.test(
            c.says,
          )
        )
          short++;
        if (c.says.includes("같은 공식을 한 번 더 쳐요."))
          expect(core(chunks[i - 1]?.moves ?? ""), `${id} ${c.moves}`).toBe(
            core(c.moves),
          );
        // 짧게 줄인 말 앞에는 줄이기 전 말이 있다(첫 덩어리가 줄인 말로 시작하지 않는다)
        if (/앞 덩어리와 같/.test(c.says))
          expect(i, `${id} ${c.moves}`).toBeGreaterThan(0);
      });
    expect(short).toBeGreaterThan(30);
  });

  it("공식 끝 윗면 돌리기는 위 층이 옆 센터와 어긋나 있다는 까닭을 엔진 상태로 확인해 말한다", () => {
    const plain: string[] = [];
    let said = 0;
    for (const id of ZBLL_IDS) {
      const chunks = zbllChunks(id);
      const last = chunks[chunks.length - 1] as AlgChunk;
      if (!(ZBLL_PICKS[id] as ZbllPick).post) continue;
      const before = play(
        chunks
          .slice(0, -1)
          .map((c) => c.moves)
          .join(" "),
        play(zbllHeldSetup(id)),
      );
      // 그 앞에서 위 층 블럭끼리는 맞았지만 다 맞지는 않았고, 이 수로 다 맞는다
      expect(goalMet(n, before, "ll"), id).toBe(true);
      expect(goalMet(n, before, "solved"), id).toBe(false);
      expect(goalMet(n, play(last.moves, before), "solved"), id).toBe(true);
      if (
        !/어긋나 있어요\. 끝으로 U[2']?로 윗면을 돌려 제자리에 맞춰요\.$/.test(
          last.says,
        )
      )
        plain.push(`${id} ${last.says}`);
      else said++;
    }
    expect(plain).toEqual([]);
    expect(said).toBe(338);
  });

  it("「1LLL 소개」 미리 읽기 시연의 끝 윗면 돌리기도 까닭을 말한다", () => {
    const { chunks } = previewOf(INTRO_CASE);
    const last = chunks[chunks.length - 1] as AlgChunk;
    expect(last.moves).toMatch(/^U[2']?$/);
    expect(last.says).toBe(
      `공식을 치면 위 층 블럭끼리는 서로 맞지만 위 층이 옆 센터와 ${last.moves === "U2" ? "반 바퀴" : "4분의 1바퀴"} 어긋나 있어요. 끝으로 ${last.moves}로 윗면을 돌려 제자리에 맞춰요.`,
    );
  });

  it("같은 수 덩어리가 둘 넘는 짝 시연은 몇째 덩어리인지 붙여 가른다", () => {
    for (const { id, chunks } of allDemos()) {
      const says = chunks
        .map((c) => c.says)
        .filter((s) => s.includes("공식의 「"));
      expect(new Set(says).size, id).toBe(says.length);
    }
  });
});
