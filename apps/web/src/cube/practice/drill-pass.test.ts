// 상황 반복 연습의 통과 판정(docs/47 16-84): 목록의 공식을 끝까지 쳐야 통과한다. 마지막 층 자리 목표(옆면 맞추기·코너
// 자리·코너 방향·PLL 등)는 남은 윗면 돌리기도 봐주지 않는다. 그 밖의 목표는 마지막 수가 단계가 보지 않는 층 돌리기면
// 그 전에 통과해도 된다.
import {
  applyMoves,
  type CubeMove,
  faceColors,
  isRotation,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import { describe, expect, it } from "vitest";

import { goalMet } from "../learn/judge";
import type { GoalName } from "../learn/types";
import { DrillSession, freeFace } from "./drill";
import { CUBIE_STAGES } from "./size-stages";
import { type AnyStage, stageSize } from "./types";

const SEEDS = [11, 29, 47];

/**
 * 정확한 모양 목표라 이번 결정 밖인 것(docs/47 16-55): 루 첫 블록 대표 경우는 「U L′」 뒤에 이미 왼쪽 1×2×3 블록이
 * 생긴다(블록 색은 24 방향 중 아무것이나 본다)
 */
const KNOWN_EXACT_SHAPE = ["roux-fb/roux-fb-pair-left"];

/**
 * 강 판정이 남은 윗면 돌리기를 봐주던 마지막 층 자리 목표(연습은 봐주지 않는다)와 다 맞추기. 루 CMLL·LSE 방향은 연습도
 * 봐준다(LSE 동안 윗면을 자유롭게 돌려 다음 단계에 영향이 없다, docs/47 16-84)
 */
const PLACE_GOALS: readonly GoalName[] = [
  "ll",
  "yellow-edges",
  "ll-corners-placed",
  "yellow-corners",
  "2x2-corners-placed",
  "lse-ulur",
  "solved",
];

/** 공식을 한 낱말씩 쳐서 처음 통과한 낱말 차례(통과하지 않으면 -1) */
function passIndex(d: DrillSession, tokens: readonly string[]): number {
  for (let i = 0; i < tokens.length; i++) {
    for (const m of parseMoves(d.n, tokens[i] as string) as CubeMove[])
      d.input(m, i * 100);
    if (d.phase === "passed") return i;
  }
  return -1;
}

const isTurnToken = (n: number, tok: string) =>
  parseMoves(n, tok).some((m) => !isRotation(n, m));

/**
 * 낱말 `tok`가 쥔 방향의 면 `face` 돌리기인가. 공식 앞 낱말의 큐브 돌리기(x·y·z)만 따라가 그 면이 쥔 방향의 그 면인지
 * 본다(넓은 돌리기·가운데 줄은 쥔 손을 바꾸지 않는다)
 */
function isHeldFaceTurn(
  stage: AnyStage,
  face: "U" | "D" | "",
  before: readonly string[],
  tok: string,
): boolean {
  const n = stageSize(stage);
  if (!face || !new RegExp(`^${face}(2|2'|')?$`).test(tok)) return false;
  const nn = n * n;
  const at = face === "U" ? 0 : 3 * nn; // 엔진 면 차례 U R F D L B
  const hold = stage.hold ? parseMoves(n, stage.hold) : [];
  const want = faceColors(n, applyMoves(n, solvedCube(n), hold))[at];
  const rots = before
    .flatMap((t) => parseMoves(n, t))
    .filter((m) => isRotation(n, m));
  const frame = applyMoves(n, solvedCube(n), [...hold, ...rots]);
  return faceColors(n, frame)[at] === want;
}

interface Run {
  where: string;
  stage: AnyStage;
  pick: string;
  seed: number;
  tokens: string[];
  /** 처음 통과한 낱말 차례 */
  passed: number;
  /** 통과해도 되는 낱말 차례 */
  ok: number[];
  /** 끝 낱말이 위치만 바꾸는 층 돌리기인가 */
  endsWithFreeTurn: boolean;
}

/**
 * 모든 단계·상황 × 씨앗 × 공식 목록을 끝까지 쳐 본 것. 시작 위치 무작위를 켜(앞 돌리기가 붙는 공식이 생긴다) 씨앗마다
 * 위치가 다르게 한다
 */
function runs(): Run[] {
  const out: Run[] = [];
  for (const stage of CUBIE_STAGES) {
    const n = stageSize(stage);
    for (const c of stage.cases) {
      const strict = PLACE_GOALS.includes(stage.goal(c));
      for (const seed of SEEDS) {
        const open = () =>
          DrillSession.open(stage.id, c.id, seed, true) as DrillSession;
        const count = open().algs().length;
        for (let i = 0; i < count; i++) {
          const d = open();
          if (!d.setFollow(i)) continue;
          const tokens = [...d.followTokens];
          const turns = tokens
            .map((t, k) => (isTurnToken(n, t) ? k : -1))
            .filter((k) => k >= 0);
          const last = turns.at(-1) ?? -1;
          const prev = turns.at(-2) ?? -1;
          const lastIs = (face: "U" | "D" | "") =>
            last >= 0 &&
            isHeldFaceTurn(
              stage,
              face,
              tokens.slice(0, last),
              tokens[last] as string,
            );
          // 단계가 보지 않는 층: 쥐기 z2(위가 마지막 층)는 윗면, 흰 면 위로 쥔 단계는 아랫면
          const unseen = lastIs(stage.hold === "z2" ? "U" : "D");
          const free = lastIs(freeFace(stage));
          const ok = new Set([last]);
          if (unseen && !strict)
            // 그 전 수(와 사이의 큐브 돌리기) 뒤에 통과해도 된다
            for (let k = Math.max(prev, 0); k < last; k++) ok.add(k);
          // 큐브 돌리기로 끝나는 공식은 마지막 면 돌리기 뒤 어디서 통과해도 같다
          for (let k = last + 1; k < tokens.length; k++) ok.add(k);
          out.push({
            where: `${stage.id}/${c.id}/${seed}/${i}`,
            stage,
            pick: c.id,
            seed,
            tokens,
            passed: passIndex(d, tokens),
            ok: [...ok].sort((a, b) => a - b),
            endsWithFreeTurn: free && last === tokens.length - 1,
          });
        }
      }
    }
  }
  return out;
}

const ALL = runs();

describe("상황 반복 연습 통과 판정", () => {
  it("모든 단계·상황 × 씨앗 셋 × 공식 목록: 공식을 끝까지 쳐야 통과하고, 그 전에는 자리 목표가 아니고 마지막 수가 위치만 바꾸는 층 돌리기일 때만 통과한다", () => {
    const miss = ALL.filter((r) => !r.ok.includes(r.passed)).map(
      (r) => `${r.where}: ${r.tokens.join(" ")} → ${r.passed}`,
    );
    const known = miss.filter((m) =>
      KNOWN_EXACT_SHAPE.some((k) => m.startsWith(`${k}/`)),
    );
    expect(ALL.length).toBeGreaterThan(1800);
    expect(miss.filter((m) => !known.includes(m))).toEqual([]);
    // 결정 밖으로 둔 것이 실제로 그 모양인지(고쳐지면 목록에서 지운다)
    expect(known.length).toBe(KNOWN_EXACT_SHAPE.length * SEEDS.length);
  });

  it("마지막 층 자리 목표: 끝 윗면 돌리기 하나를 빼고 치면 통과하지 않는다(강 판정은 그 모양을 맞음으로 본다)", () => {
    const cut = ALL.filter(
      (r) =>
        r.endsWithFreeTurn &&
        PLACE_GOALS.includes(
          r.stage.goal(
            r.stage.cases.find((c) => c.id === r.pick) as AnyStage["cases"][0],
          ),
        ),
    );
    const bad = cut.flatMap((r) => {
      const i = Number(r.where.split("/").at(-1));
      const d = DrillSession.open(
        r.stage.id,
        r.pick,
        r.seed,
        true,
      ) as DrillSession;
      d.setFollow(i);
      const at = passIndex(d, r.tokens.slice(0, -1));
      return at === -1 ? [] : [`${r.where}: ${r.tokens.join(" ")} → ${at}`];
    });
    expect(cut.length).toBeGreaterThan(40);
    expect(bad).toEqual([]);
  });

  it("PLL T 퍼뮤는 끝 수 F′를 치기 전에는 통과하지 않는다(강 판정 「ll」은 그 전에 맞음으로 본다)", () => {
    const d = DrillSession.open("pll", "pll-t", 7) as DrillSession;
    d.setFollow(0);
    const tokens = [...d.followTokens];
    expect(tokens.at(-1)).toBe("F'");
    const before = applyMoves(
      3,
      d.start,
      parseMoves(3, tokens.slice(0, -1).join(" ")),
    );
    expect([goalMet(3, before, "ll"), passIndex(d, tokens)]).toEqual([
      true,
      tokens.length - 1,
    ]);
  });
});
