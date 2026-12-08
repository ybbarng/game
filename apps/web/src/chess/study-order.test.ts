// 체스 수 배우기 목록을 배우는 차례(CHESS_STUDY_ORDER)대로 이어 읽어, 용어를 뜻을 알린 뒤에 쓰는지 본다
// (tutorial/term-order.ts, docs/standing-rules.md 1절). 규칙 배우기 단원을 앞에 이어 읽는다.
// 「킹과 폰」·「바깥 패스 폰」 문제는 끝내기 단원 「폰을 퀸으로 만들기」에서 배우는 마주 보기·폰의 사각형·이기는 칸을 쓴다.
// 오프닝 수순은 등급 차례로 소개와 수마다 설명(갈래 포함)을 읽는다. 갬빗·묶임·폰 사슬·변화를 처음 쓰는 곳에서 푸는지 본다.
// 메이트 문제 해설은 고수 계산이라 무겁고 이 용어를 쓰지 않아 읽지 않는다(puzzle-themes.test.ts가 따로 본다).
import { describe, expect, it } from "vitest";

import { lineTexts } from "@/study/tone";
import {
  earlyUses,
  lessonPlaces,
  type OrderedTerm,
  splitSentences,
  type TextPlace,
} from "@/tutorial/term-order";

import { ENDGAME_SETS, endgamePages } from "./endgame";
import { CHESS_OPENING_SETS } from "./openings";
import { CHESS_PUZZLE_SETS } from "./puzzles";
import {
  explainEndgame,
  explainOutside,
  puzzleState,
  solutionMove,
} from "./study";
import {
  CHESS_STUDY_ORDER,
  CHESS_STUDY_UNITS,
  PAWN_PUZZLE_SET_IDS,
} from "./study-order";
import { explainTactic } from "./tactics";
import { CHESS_LESSONS } from "./tutorial";

const TERMS: OrderedTerm[] = [
  {
    term: "마주 보기",
    use: /마주 (보|봐|볼|섰|서)/,
    define: /마주 보게\*\*\(한 칸 띄우고|\*\*마주 보기\*\*/,
  },
  { term: "폰의 사각형", use: /사각형/, define: /\*\*폰의 사각형\*\*/ },
  { term: "이기는 칸", use: /이기는 칸/, define: /\*\*이기는 칸\*\*/ },
  { term: "갬빗", use: /갬빗/, define: /갬빗이라고 해요/ },
  // 「칸 묶음」(끝내기 단원의 상자)은 다른 뜻이라 묶다·묶임 꼴만 본다
  { term: "묶임", use: /묶(어|여|였|임|고|는|을)/, define: /묶였다고 해요/ },
  { term: "폰 사슬", use: /사슬/, define: /폰 사슬\(대각선으로 서로 받치는/ },
  { term: "변화", use: /변화/, define: /변화라고 해요/ },
  { term: "긴 대각선", use: /긴 대각선/, define: /판을 가로지르는 긴 대각선/ },
  { term: "기보 기호", use: /를 x|를 \+/, define: /잡기를 x, 체크를 \+/ },
];

/** 묶음 하나의 글: 소개 문장들과 문제 해설(문제 묶음), 단원 쪽(끝내기 단원), 수순 소개와 설명(오프닝 등급) */
function placesOf(id: string, group: number): TextPlace[] {
  const opening = CHESS_OPENING_SETS.find((s) => s.id === id);
  if (opening)
    return [opening.summary, ...lineTexts(opening.lines)].flatMap((text, i) =>
      splitSentences(text).map((sentence, j) => ({
        where: `${opening.title} 글 ${i + 1}의 ${j + 1}째 문장`,
        group,
        text: sentence,
      })),
    );
  const end = ENDGAME_SETS.find((s) => s.id === id);
  if (end)
    return endgamePages(end.piece).map((page, i) => ({
      where: `${end.title} ${i + 1}쪽(${page.title})`,
      group,
      text: [page.title, ...page.body].join("\n"),
    }));
  const set = CHESS_PUZZLE_SETS.find((s) => s.id === id);
  if (!set) throw new Error(`목록에 없는 묶음: ${id}`);
  return [
    ...splitSentences(set.summary).map((text, i) => ({
      where: `${set.title} 소개 ${i + 1}째 문장`,
      group,
      text,
    })),
    ...set.puzzles.flatMap((p) => {
      const pos = puzzleState(p).position;
      const lines =
        p.kind === "endgame"
          ? explainEndgame(pos, solutionMove(p))
          : p.kind === "outside"
            ? explainOutside(pos, solutionMove(p))
            : p.kind === "tactic"
              ? explainTactic(pos, solutionMove(p), p.tactic)
              : [];
      return lines.map((text, i) => ({
        where: `${p.id} 해설 ${i + 1}줄`,
        group,
        text,
      }));
    }),
  ];
}

/** 단원 소개 문장 */
const unitPlaces = (unit: (typeof CHESS_STUDY_UNITS)[number], group: number) =>
  splitSentences(unit.summary).map((text, i) => ({
    where: `${unit.title} 단원 소개 ${i + 1}째 문장`,
    group,
    text,
  }));

describe("체스 수 배우기 단원과 차례", () => {
  it("단원은 오프닝·중반·종반 셋이다", () => {
    expect(CHESS_STUDY_UNITS.map((u) => u.title)).toEqual([
      "오프닝",
      "중반",
      "종반",
    ]);
  });

  it("오프닝 단원은 입문·초급·중급·고급 등급 차례다", () => {
    const opening = CHESS_STUDY_UNITS[0];
    expect(opening?.setIds).toEqual([
      "openings-intro",
      "openings-basic",
      "openings-mid",
      "openings-high",
    ]);
  });

  it("중반 단원은 메이트·전술 문제, 종반 단원은 끝내기 단원과 폰 끝내기 문제다", () => {
    expect(CHESS_STUDY_UNITS[1]?.setIds).toEqual([
      "mate1",
      "mate2",
      "fork",
      "pin",
      "skewer",
      "discovered",
      "back-rank",
      "deflection",
      "mate3",
    ]);
    expect(CHESS_STUDY_UNITS[2]?.setIds).toEqual([
      "end-queen",
      "end-rook",
      "end-rook-ladder",
      "end-pawn",
      "king-pawn",
      "outside-pawn",
    ]);
  });

  it("폰 끝내기 문제 묶음은 끝내기 단원 「폰을 퀸으로 만들기」 뒤에 온다", () => {
    const pawnUnit = CHESS_STUDY_ORDER.indexOf("end-pawn");
    expect(
      PAWN_PUZZLE_SET_IDS.map((id) => CHESS_STUDY_ORDER.indexOf(id) > pawnUnit),
    ).toEqual(PAWN_PUZZLE_SET_IDS.map(() => true));
  });

  it("목록에는 문제 묶음·끝내기 단원·오프닝 등급이 하나씩 빠짐없이 있다", () => {
    const all = [
      ...CHESS_OPENING_SETS.map((s) => s.id),
      ...CHESS_PUZZLE_SETS.map((s) => s.id),
      ...ENDGAME_SETS.map((s) => s.id),
    ];
    expect([...CHESS_STUDY_ORDER].sort()).toEqual([...all].sort());
  });

  it("배우는 차례로 이어 읽으면 용어를 뜻을 알린 뒤에 쓴다", () => {
    const group = CHESS_LESSONS.length;
    const places = [
      ...lessonPlaces(CHESS_LESSONS),
      ...CHESS_STUDY_UNITS.flatMap((unit) => [
        ...unitPlaces(unit, group),
        ...unit.setIds.flatMap((id) => placesOf(id, group)),
      ]),
    ];
    expect(earlyUses(places, TERMS)).toEqual([]);
  });
});
