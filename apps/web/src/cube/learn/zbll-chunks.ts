// ZBLL 공식을 덩어리로 나누고 외우기 좋은 정도를 잰다(고정 규칙 1절 「공식 구조를 보여 외우기 쉽게」, docs/47 16-66).
//
// 나누는 차례
// 1. 흐트러뜨리고 되돌리기: 앞 몇 수의 거꾸로가 끝에 있으면 [흐트러뜨리기 · 가운데 · 되돌리기].
// 2. 되풀이: 같은 덩어리를 두 번 넘게 치는 꼴.
// 3. 앞에서 배운 공식(범위 `KnownScope`: ZBLL은 ZZ 강 공식, 1LLL은 CFOP 전체 OLL·PLL까지, 그 거꾸로·거울) 통째나 그 이어진 일부(세 수 이상), 윗면 돌리기 한 수, 나머지 수로 가장 적은
//    비용이 되게 나눈다(통째 0 · 일부 1 · 윗면 돌리기 1 · 나머지 수마다 2).
import { copula, wa } from "@/lib/josa";
import { invertAlg } from "./notation";
import { KNOWN_ALGS, refAlg, refName, VARIANTS } from "./zbll-known";

export type ChunkKind =
  | "known"
  | "part"
  | "setup"
  | "undo"
  | "middle"
  | "repeat"
  | "auf"
  | "rest";

export interface AlgChunk {
  moves: string;
  kind: ChunkKind;
  /** known·part: 앞에서 배운 공식 이름(zbll-known `refAlg`) */
  ref?: string;
  /** 덩어리 설명 한 문장 */
  say: string;
  /** setup·middle·undo의 가운데를 다시 나눈 것 */
  inner?: AlgChunk[];
}

const toks = (a: string) => a.split(/\s+/).filter(Boolean);
const AUF = new Set(["U", "U'", "U2"]);

interface Piece {
  ref: string;
  /** 통째인가, 일부면 어디 */
  where: "whole" | "front" | "back" | "middle";
}
/**
 * 앞에서 배운 공식의 범위: zz는 ZZ 해법 강 공식(2단계 OLL·PLL, COLL)만, ll1은 CFOP 전체 OLL·PLL과 ZBLL 강 공식까지
 * (1LLL, HQ 결정 2026-12-03 「1LLL(CFOP 학습자)에서는 전체 OLL·PLL 이어 치기를 그대로 써도 된다」, 1LLL은 ZBLL 강을 함께 쓴다)
 */
export type KnownScope = "zz" | "ll1";
const pieceTables = new Map<KnownScope, Map<string, Piece>>();
/** 앞에서 배운 공식(범위 안 공식과 그 거꾸로·거울)의 통째와 이어진 일부(세 수 이상) → 이름 */
function pieces(scope: KnownScope): Map<string, Piece> {
  const cached = pieceTables.get(scope);
  if (cached) return cached;
  const m = new Map<string, Piece>();
  // 바꿈 차례를 바깥에 둔다: 같은 수가 여러 공식에 있으면 바꾸지 않은 공식 이름이 먼저 잡는다(안티수네 공식의 거꾸로 = 수네 공식)
  for (const v of VARIANTS)
    for (const k of KNOWN_ALGS.filter((x) => scope === "ll1" || x.basic)) {
      const ref = v ? `${k.id}:${v}` : k.id;
      const t = toks(refAlg(ref));
      const whole = t.join(" ");
      if (!m.has(whole) || m.get(whole)?.where !== "whole")
        m.set(whole, { ref, where: "whole" });
      for (let i = 0; i < t.length; i++)
        for (let j = i + 3; j <= t.length; j++) {
          if (i === 0 && j === t.length) continue;
          // 세 수짜리는 「R U R'」처럼 앞뒤가 서로 거꾸로인 것만(「R U R」 같은 토막은 덩어리로 보지 않는다)
          if (j - i === 3 && invertAlg(t[i] as string) !== t[i + 2]) continue;
          const s = t.slice(i, j).join(" ");
          if (m.has(s)) continue;
          m.set(s, {
            ref,
            where: i === 0 ? "front" : j === t.length ? "back" : "middle",
          });
        }
    }
  pieceTables.set(scope, m);
  return m;
}

const WHERE: Record<Piece["where"], string> = {
  whole: "",
  front: "앞부분",
  back: "뒷부분",
  middle: "가운데 부분",
};

/** 앞에서 배운 공식 조각·윗면 돌리기·나머지로 가장 적은 비용이 되게 나눈다 */
function segment(t: string[], scope: KnownScope): AlgChunk[] {
  const n = t.length;
  const P = pieces(scope);
  const best: { cost: number; chunks: AlgChunk[] }[] = [
    { cost: 0, chunks: [] },
  ];
  for (let j = 1; j <= n; j++) {
    let cur: { cost: number; chunks: AlgChunk[] } | null = null;
    // 이기는 후보만 만든다(이름·조사를 고르는 말 만들기가 견주기보다 무겁다). `count`는 만들 덩어리 수
    const offer = (cost: number, count: number, make: () => AlgChunk[]) => {
      if (
        !cur ||
        cost < cur.cost ||
        (cost === cur.cost && count < cur.chunks.length)
      )
        cur = { cost, chunks: make() };
    };
    for (let i = 0; i < j; i++) {
      const prev = best[i];
      if (!prev) continue;
      const s = t.slice(i, j).join(" ");
      const p = j - i >= 3 ? P.get(s) : undefined;
      const next = prev.chunks.length + 1;
      if (p)
        offer(prev.cost + (p.where === "whole" ? 0 : 1), next, () => {
          const name = refName(p.ref);
          return [
            ...prev.chunks,
            p.where === "whole"
              ? {
                  moves: s,
                  kind: "known",
                  ref: p.ref,
                  say: `앞에서 배운 ${copula(name)}.`,
                }
              : {
                  moves: s,
                  kind: "part",
                  ref: p.ref,
                  say: `${name}의 ${wa(WHERE[p.where])} 같아요.`,
                },
          ];
        });
      if (j - i === 1) {
        const m = t[i] as string;
        const last = prev.chunks[prev.chunks.length - 1];
        if (AUF.has(m))
          offer(prev.cost + 1, next, () => [
            ...prev.chunks,
            { moves: m, kind: "auf", say: "윗면을 돌려요." },
          ]);
        else if (last?.kind === "rest")
          offer(prev.cost + 2, next - 1, () => [
            ...prev.chunks.slice(0, -1),
            { ...last, moves: `${last.moves} ${m}` },
          ]);
        else
          offer(prev.cost + 2, next, () => [
            ...prev.chunks,
            { moves: m, kind: "rest", say: "앞뒤 덩어리를 잇는 수예요." },
          ]);
      }
    }
    best[j] = cur as unknown as { cost: number; chunks: AlgChunk[] };
  }
  return best[n]?.chunks ?? [];
}

/** 공식을 덩어리로 나눈다 */
export function chunkAlg(alg: string, scope: KnownScope = "zz"): AlgChunk[] {
  const t = toks(alg);
  const n = t.length;
  // 1. 흐트러뜨리고 되돌리기(가장 긴 앞부분)
  for (let p = Math.floor((n - 1) / 2); p >= 1; p--) {
    const pre = t.slice(0, p).join(" ");
    const post = t.slice(n - p).join(" ");
    if (invertAlg(pre) !== post) continue;
    const mid = t.slice(p, n - p);
    return [
      {
        moves: pre,
        kind: "setup",
        say: "먼저 이 수로 흐트러뜨려요. 끝에서 거꾸로 쳐 되돌려요.",
      },
      {
        moves: mid.join(" "),
        kind: "middle",
        say: "흐트러뜨린 채로 이 덩어리를 쳐요.",
        inner: segment(mid, scope),
      },
      {
        moves: post,
        kind: "undo",
        say: "처음 흐트러뜨린 수를 거꾸로 쳐 되돌려요.",
      },
    ];
  }
  // 2. 되풀이(전체가 같은 덩어리 k번)
  for (let len = 2; len <= n / 2; len++) {
    if (n % len !== 0) continue;
    const unit = t.slice(0, len).join(" ");
    let ok = true;
    for (let i = len; i < n; i += len)
      if (t.slice(i, i + len).join(" ") !== unit) ok = false;
    if (ok)
      return Array.from({ length: n / len }, () => ({
        moves: unit,
        kind: "repeat" as const,
        say: `같은 덩어리를 ${n / len}번 쳐요.`,
      }));
  }
  // 3. 앞에서 배운 공식 조각
  return segment(t, scope);
}

/** 덩어리에서 「나머지 수」(앞에서 배운 공식 조각이 아닌 수) 수 */
export function restMoves(chunks: AlgChunk[]): number {
  let n = 0;
  for (const c of chunks) {
    if (c.inner) n += restMoves(c.inner);
    else if (c.kind === "rest") n += toks(c.moves).length;
  }
  return n;
}

/**
 * 짜임이 보이는 꼴인가: 되풀이, 또는 흐트러뜨리고 되돌리기 가운데 감싸는 수가 두 수 넘거나 가운데가 앞에서 배운 공식 통째인 것
 * (한 수로 감싼 「R … R'」는 거의 모든 공식에 있어 짜임으로 치지 않는다)
 */
export function hasShape(chunks: AlgChunk[]): boolean {
  if (chunks.some((c) => c.kind === "repeat")) return true;
  const setup = chunks.find((c) => c.kind === "setup");
  if (!setup) return false;
  const mid = chunks.find((c) => c.kind === "middle");
  return (
    toks(setup.moves).length >= 2 ||
    (mid?.inner?.length === 1 && mid.inner[0]?.kind === "known")
  );
}

/**
 * 외우기 어려운 정도(낮을수록 좋다): 최단보다 긴 수 × 2 + 반 바퀴로 도는 F·L·B·D 면과 두 층(F2·l2 등) × 1.5 +
 * 두 층 f·u × 3 + 나머지 수 × 1 + 덩어리 수 × 0.3 − 흐트러뜨리고 되돌리기·되풀이 꼴 2
 */
export function memoCost(
  alg: string,
  opt: number,
  chunks = chunkAlg(alg),
): number {
  const t = toks(alg);
  const len = t.reduce(
    (s, m) => s + (/^[MES]/.test(m) ? 2 : /^[xyz]/.test(m) ? 0 : 1),
    0,
  );
  const halfTurns = t.filter((m) => /^[FLBDflbdu]w?2/.test(m)).length;
  const fu = t.filter((m) => /^[fu]/.test(m)).length;
  const shape = hasShape(chunks) ? 2 : 0;
  return (
    (len - opt) * 2 +
    halfTurns * 1.5 +
    fu * 3 +
    restMoves(chunks) +
    chunks.length * 0.3 -
    shape
  );
}
