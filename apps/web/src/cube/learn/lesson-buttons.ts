// 강의 해 보기 큐브 아래 단추 줄에 더할 수(2026-12-06 큰 큐브·CFOP 처음 온 사람 점검).
// 기본 단추 줄은 바깥 면 여섯·M·x·y·z뿐이라, 큰 큐브 해 보기의 「2R U 2R'을 쳐 보세요」, OLL의 r·f처럼 강이 쓰는 수를
// 휴대폰에서 단추로 칠 수 없었다. 3D 큐브를 밀면 한 층씩만 돌아 Rw·Uw·r 같은 여러 층 수는 칠 길이가 없고, 3D를 못 그리는
// 기기는 안쪽 층도 돌릴 수 없었다. 한 수 해 보기(`TurnPanel`)가 그 공식의 수를 단추로 더하는 것과 같은 방식이다.
import { formatMove, parseMoves } from "@game/cube-engine";

import { buttonMoves } from "../input/actions";
import type { KeyResult } from "../input/interpreter";
import { algTokens } from "./notation";
import type { Lesson } from "./types";

/**
 * 단추 하나의 수를 엔진 표기로 읽는다. 키 해석기(`input/`, Cubie 코어와 같은 값)는 키가 내는 수만 읽어서, 강이 단추로
 * 더하는 여러 안쪽 층 수(6×6 패리티의 `2-3Rw`)는 읽지 못한다. 큐브 아래 단추는 해석기가 못 읽을 때만 이것을 쓴다
 */
export function buttonMove(n: number, text: string): KeyResult | null {
  try {
    const moves = parseMoves(n, text);
    const move = moves[0];
    return moves.length === 1 && move
      ? { kind: "move", action: text, notation: formatMove(n, move), move }
      : null;
  } catch {
    return null;
  }
}

/** 수에서 방향 표시(' 2)를 뗀 단추 이름(R2' → R, 2R2 → 2R, Rw' → Rw) */
export function buttonOf(move: string): string {
  return move.replace(/['2]+$/, "");
}

/**
 * 강의 쪽들이 쓰는 수(시연·한 수 해 보기·해 보기 모범 답) 가운데 기본 단추 줄에 없는 것, 강에 처음 나온 차례로.
 * 무작위 상황의 해 보기(모범 답이 없다)도 그 강에서 배운 수를 단추로 칠 수 있게 쪽 하나가 아니라 강 전체에서 모은다
 */
export function lessonButtons(lesson: Lesson): string[] {
  const base = buttonMoves(lesson.size);
  const out: string[] = [];
  for (const step of lesson.steps)
    for (const t of algTokens(step.alg ?? "")) {
      const b = buttonOf(t);
      if (!base.includes(b) && !out.includes(b)) out.push(b);
    }
  return out;
}
