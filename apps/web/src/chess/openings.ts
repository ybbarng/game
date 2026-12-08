/*
 * 체스 오프닝 수순(docs/23 2절 "수순 따라 두기", docs/26 6절).
 * 입문 → 초급 → 중급 → 고급 네 등급으로 나눠 수 배우기 「오프닝」 단원에 차례로 보인다. 등급을 고른 기준과 근거는 docs/26 6절 「오프닝 등급」.
 * 수순은 기보(SAN)로 쓰고 영어 위키백과 각 오프닝 문서에서 확인했다(`source`). 설명 글은 직접 썼다.
 * openings.test.ts가 모든 수순(갈래 포함)을 엔진으로 처음부터 다시 둔다.
 */

import type { StudyLine } from "@/study/line";
import { BASIC_OPENINGS } from "./openings-basic";
import { HIGH_OPENINGS } from "./openings-high";
import { INTRO_OPENINGS } from "./openings-intro";
import { MID_OPENINGS } from "./openings-mid";

/** 등급 하나(목록에 보일 묶음 하나) */
export interface ChessOpeningSet {
  id: string;
  title: string;
  summary: string;
  lines: readonly StudyLine[];
}

/** 등급 차례대로 둔 오프닝 묶음 넷 */
export const CHESS_OPENING_SETS: readonly ChessOpeningSet[] = [
  {
    id: "openings-intro",
    title: "입문 오프닝",
    summary:
      "기물을 빨리 꺼내고 가운데를 차지하는 원칙대로 두는 백 오프닝이에요. 상대 수는 저절로 두고, 수마다 까닭을 알려 줘요. 기보에는 잡기를 x, 체크를 +, 체크메이트를 #, 킹 쪽 캐슬링을 O-O, 퀸 쪽 캐슬링을 O-O-O로 적어요.",
    lines: INTRO_OPENINGS,
  },
  {
    id: "openings-basic",
    title: "초급 오프닝",
    summary:
      "계획이 뚜렷한 단단한 오프닝이에요. 흑으로 e4·d4를 받는 법과, 같은 디펜스를 백으로 받는 법을 함께 익혀요.",
    lines: BASIC_OPENINGS,
  },
  {
    id: "openings-mid",
    title: "중급 오프닝",
    summary:
      "폰을 내주고 공격하는 갬빗과, 한 수만 틀려도 불리해지는 날카로운 오프닝이에요.",
    lines: MID_OPENINGS,
  },
  {
    id: "openings-high",
    title: "고급 오프닝",
    summary:
      "판이 처음부터 한쪽으로 크게 기울어, 수순과 함께 그 뒤 계획까지 알아야 둘 수 있는 오프닝이에요.",
    lines: HIGH_OPENINGS,
  },
];

/** 모든 오프닝 수순(등급 차례) */
export const CHESS_OPENINGS: readonly StudyLine[] = CHESS_OPENING_SETS.flatMap(
  (s) => s.lines,
);

/**
 * 목록에 보일 수순 이름: 배우는 편을 붙인다(「런던 시스템 · 백」). 같은 디펜스를 백·흑 두 편으로 배우는 수순이 있어
 * 이름만으로는 어느 편을 두는지 알 수 없다. 끝낸 수순은 화면 읽기 이름에 「(끝냄)」이 붙어 괄호를 겹치지 않게 「·」로 잇는다.
 * 오프닝 수순은 모두 처음 판에서 시작하므로 learner 0이 백이다
 */
export function openingLabel(line: StudyLine): string {
  return `${line.name} · ${line.learner === 0 ? "백" : "흑"}`;
}

/** 수순 id가 든 등급 묶음 */
export function openingSetOf(lineId: string): ChessOpeningSet | undefined {
  return CHESS_OPENING_SETS.find((s) => s.lines.some((l) => l.id === lineId));
}
