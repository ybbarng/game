// 시험 도우미(시험 파일에서만 불러 쓴다): 바둑 문제 묶음의 소개 글과 해설이 용어의 뜻을 먼저 알리고 쓰는지 본다
// (tutorial/term-order.ts, 2026-12-09 #601 검토: 수상전 응용 소개 글이 「약한 돌」을 풀기 전에 썼다).
// 묶음은 목록에서 바로 열 수 있으니, 앞에 읽었다고 볼 수 있는 것은 규칙 배우기와 그 묶음이 든 단원에서 묶음보다 앞에 놓인
// 단원 읽기뿐이다. 그 뒤에 묶음 소개 글, 문제 차례대로 푼 순간의 해설을 이어 읽는다. 용어 목록은 study-terms.ts.
// 해설을 만드는 데 오래 걸리는 묶음이 있어 두 파일(study-set-terms·study-set-terms-endgame.test.ts)이 나눠 부른다
import { describe, expect, it } from "vitest";
import {
  earlyUses,
  lessonPlaces,
  splitSentences,
  type TextPlace,
} from "@/tutorial/term-order";

import { BADUK_PUZZLE_SETS, type BadukPuzzleSet } from "./puzzles";
import { BADUK_STUDY_LESSONS } from "./study-lessons";
import { solvedLines } from "./study-solved";
import { BADUK_SET_TERMS } from "./study-terms";
import { BADUK_STUDY_UNITS } from "./study-units";
import { BADUK_LESSONS } from "./tutorial";

/** 묶음보다 먼저 읽었다고 볼 수 있는 글: 규칙 배우기와 같은 단원에서 묶음보다 앞의 단원 읽기 */
function before(setId: string): TextPlace[] {
  const unit = BADUK_STUDY_UNITS.find((u) => u.items.includes(setId));
  const earlier = unit ? unit.items.slice(0, unit.items.indexOf(setId)) : [];
  const lessons = BADUK_STUDY_LESSONS.filter((l) => earlier.includes(l.id));
  return lessonPlaces([...BADUK_LESSONS, ...lessons]);
}

/** 묶음 소개 글과 문제마다 푼 순간의 해설을 문장으로 나눈 자리 */
function ownPlaces(set: BadukPuzzleSet): TextPlace[] {
  const group = 1000;
  return [
    ...splitSentences(set.summary).map((text, i) => ({
      where: `${set.id} 소개 ${i + 1}문장`,
      group,
      text,
    })),
    ...set.puzzles.flatMap((p) =>
      solvedLines(p).flatMap((line, i) =>
        splitSentences(line).map((text) => ({
          where: `${p.id} 해설 ${i + 1}줄`,
          group,
          text,
        })),
      ),
    ),
  ];
}

/** 묶음 `ids`의 소개·해설 용어 차례 시험 */
export function setTermsSuite(ids: readonly string[]) {
  const sets = BADUK_PUZZLE_SETS.filter((s) => ids.includes(s.id));
  describe("바둑 문제 묶음 소개·해설 용어", () => {
    it("고른 묶음이 모두 있다", () => {
      expect(sets.map((s) => s.id)).toEqual([...ids]);
    });

    it.each(sets.map((s) => [s.id, s] as const))(
      "%s: 소개 글과 해설에 쓴 용어는 규칙 배우기·앞 단원 읽기·소개 글에서 뜻을 먼저 알렸다",
      (_id, set) => {
        const own = ownPlaces(set);
        const used = BADUK_SET_TERMS.filter((t) =>
          own.some((p) => t.use.test(p.text)),
        );
        expect(
          // 실패하면 그 용어를 처음 쓴 문장을 함께 보인다
          earlyUses([...before(set.id), ...own], used).map((e) => {
            const term = used.find((t) => e.startsWith(`${t.term}:`));
            const at = own.find((p) => term?.use.test(p.text));
            return at ? `${e} 「${at.text}」` : e;
          }),
        ).toEqual([]);
      },
    );
  });
}
