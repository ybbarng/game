// 체스 수 배우기 목록을 배우는 차례(CHESS_STUDY_ORDER)대로 이어 읽어, 용어를 뜻을 알린 뒤에 쓰는지 본다
// (tutorial/term-order.ts, docs/standing-rules.md 1절). 규칙 배우기 단원을 앞에 이어 읽는다.
// 「킹과 폰」·「바깥 패스 폰」 문제는 끝내기 단원 「폰을 퀸으로 만들기」에서 배우는 마주 보기·폰의 사각형·이기는 칸을 쓴다.
// 오프닝 수순은 두 가지로 읽는다: 소개와 수마다 설명을 갈래까지 모두(all), 반드시 지나가는 글만(sure: 소개와 갈래가 달린 첫 마디
// 앞까지의 설명, 그 뒤는 상대가 무작위로 골라 못 볼 수 있다). 수순마다 갈래 경로 하나씩을 따라가는 시험도 둔다(앞 수순은 sure만 읽음).
// 오프닝 용어 일곱(갬빗·묶임·폰 사슬·변화·긴 대각선·기보 기호·시실리안)을 뜻을 알린 뒤에 쓰는지 본다.
// 메이트 문제 해설은 고수 계산이라 무겁고 이 용어를 쓰지 않아 읽지 않는다(puzzle-themes.test.ts가 따로 본다).
import { describe, expect, it } from "vitest";

import { allPaths, type StudyLine } from "@/study/line";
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
import { explainReading, READING_SETS, readingHint } from "./reading";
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
  {
    term: "긴 대각선",
    use: /긴 대각선/,
    define: /판 구석에서 구석까지 가로지르는 두 대각선을 긴 대각선이라고 해요/,
  },
  // 글 속에 기보로 적은 수(Nxe4, Bxf3, Qf3+, Nd5#, O-O)
  {
    term: "기보 기호",
    use: /[KQRBNa-h][1-8a-h]?x[a-h][1-8]|[a-h][1-8][+#]|O-O/,
    define: /잡기를 x, 체크를 \+, 체크메이트를 #/,
  },
  {
    term: "시실리안",
    use: /시실리안/,
    define: /c5로 맞서는 시실리안 디펜스|\(시실리안\)/,
  },
  // 중반 판 읽기 묶음 넷(reading.ts)의 낱말
  { term: "폰 구조", use: /폰 구조/, define: /\*\*폰 구조\*\*라고 해요/ },
  { term: "c줄처럼 부르기", use: /[a-h]줄/, define: /c줄·e줄처럼 불러요/ },
  { term: "외톨이 폰", use: /외톨이/, define: /\*\*외톨이 폰\*\*이라고 해요/ },
  {
    term: "겹친 폰",
    use: /겹친 폰|겹쳤/,
    define: /\*\*겹친 폰\*\*이라고 해요/,
  },
  { term: "뒤처진 폰", use: /뒤처진/, define: /\*\*뒤처진 폰\*\*이라고 해요/ },
  {
    term: "패스 폰",
    use: /(?<!바깥 )패스 폰/,
    define: /패스 폰(\*\*)?이라고 해요/,
  },
  { term: "폰 섬", use: /폰 섬|섬이/, define: /\*\*폰 섬\*\*이라고 해요/ },
  { term: "구멍", use: /구멍/, define: /\*\*구멍\*\*이라고 해요/ },
  {
    term: "열린 줄",
    use: /(?<!반)열린 줄/,
    define: /\*\*열린 줄\*\*이라고 해요/,
  },
  {
    term: "반열린 줄",
    use: /반열린/,
    define: /\*\*반열린 줄\*\*이라고 해요/,
  },
  { term: "전초기지", use: /전초기지/, define: /\*\*전초기지\*\*라고 해요/ },
  {
    term: "나쁜 비숍",
    use: /나쁜 비숍/,
    define: /\*\*나쁜 비숍\*\*이라고 해요/,
  },
  {
    term: "좋은 비숍",
    use: /좋은 비숍/,
    define: /\*\*좋은 비숍\*\*이라고 해요/,
  },
  { term: "비숍 쌍", use: /비숍 쌍/, define: /\*\*비숍 쌍\*\*이라고 해요/ },
  {
    term: "열린 판·닫힌 판",
    use: /열린 판|닫힌 판/,
    define: /\*\*열린 판\*\*.*\*\*닫힌 판\*\*이라고 해요/,
  },
];

/**
 * 수순을 두면 반드시 읽는 설명: 본줄기에서 갈래가 달린 첫 마디 앞까지.
 * 갈래가 달린 마디부터는 상대가 본줄기·갈래 가운데 무작위로 골라(study/line.ts opponentPick) 못 볼 수 있다
 */
const sureNotes = (line: StudyLine): string[] => {
  const fork = line.moves.findIndex((n) => (n.branches?.length ?? 0) > 0);
  return line.moves
    .slice(0, fork < 0 ? line.moves.length : fork)
    .flatMap((n) => (n.note ? [n.note] : []));
};

/** 글 여러 개를 문장 자리로 */
const textPlaces = (
  texts: readonly string[],
  label: string,
  group: number,
): TextPlace[] =>
  texts.flatMap((text, i) =>
    splitSentences(text).map((sentence, j) => ({
      where: `${label} 글 ${i + 1}의 ${j + 1}째 문장`,
      group,
      text: sentence,
    })),
  );

/**
 * 묶음 하나의 글: 소개 문장들과 문제 해설(문제 묶음), 단원 쪽(끝내기 단원), 수순 소개와 설명(오프닝 등급).
 * 오프닝 수순은 `read: "sure"`이면 반드시 읽는 글(소개와 첫 갈래 마디 앞까지의 설명)만 읽는다
 */
function placesOf(
  id: string,
  group: number,
  read: "all" | "sure" = "all",
): TextPlace[] {
  const opening = CHESS_OPENING_SETS.find((s) => s.id === id);
  if (opening)
    return textPlaces(
      read === "all"
        ? [opening.summary, ...lineTexts(opening.lines)]
        : [
            opening.summary,
            ...opening.lines.flatMap((l) => [l.summary, ...sureNotes(l)]),
          ],
      opening.title,
      group,
    );
  const reading = READING_SETS.find((s) => s.id === id);
  if (reading)
    return [
      ...textPlaces([reading.summary], `${reading.title} 소개`, group),
      ...reading.pages.map((page, i) => ({
        where: `${reading.title} ${i + 1}쪽(${page.title})`,
        group,
        text: [page.title, ...page.body].join("\n"),
      })),
      ...reading.quizzes.flatMap((q) =>
        textPlaces(
          [q.question, ...explainReading(q), readingHint(q.ask)],
          q.id,
          group,
        ),
      ),
    ];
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
              ? explainTactic(pos, solutionMove(p), p.tactic, p.line, p.more)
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

  it("중반 단원은 메이트·전술 문제 뒤에 판 읽기 넷, 맨 뒤에 세 수 메이트, 종반 단원은 끝내기 단원과 폰 끝내기 문제다", () => {
    expect(CHESS_STUDY_UNITS[1]?.setIds).toEqual([
      "mate1",
      "mate2",
      "fork",
      "pin",
      "skewer",
      "discovered",
      "back-rank",
      "deflection",
      "double-check",
      "undermining",
      "overload",
      "interference",
      "intermezzo",
      "trapped",
      "clearance",
      "decoy",
      "xray",
      "read-pawns",
      "read-files",
      "read-outposts",
      "read-bishops",
      "mate3",
    ]);
    expect(CHESS_STUDY_UNITS[2]?.setIds).toEqual([
      "end-queen",
      "end-rook",
      "end-rook-ladder",
      "end-pawn",
      "king-pawn",
      "outside-pawn",
      "end-lucena",
      "end-philidor",
      "end-qp",
      "qp-judge",
      "end-rp",
      "rp-judge",
      "draw-defense",
      "end-bn",
    ]);
  });

  it("폰 끝내기 문제 묶음은 끝내기 단원 「폰을 퀸으로 만들기」 뒤에 온다", () => {
    const pawnUnit = CHESS_STUDY_ORDER.indexOf("end-pawn");
    expect(
      PAWN_PUZZLE_SET_IDS.map((id) => CHESS_STUDY_ORDER.indexOf(id) > pawnUnit),
    ).toEqual(PAWN_PUZZLE_SET_IDS.map(() => true));
  });

  it("목록에는 문제 묶음·판 읽기 묶음·끝내기 단원·오프닝 등급이 하나씩 빠짐없이 있다", () => {
    const all = [
      ...CHESS_OPENING_SETS.map((s) => s.id),
      ...CHESS_PUZZLE_SETS.map((s) => s.id),
      ...READING_SETS.map((s) => s.id),
      ...ENDGAME_SETS.map((s) => s.id),
    ];
    expect([...CHESS_STUDY_ORDER].sort()).toEqual([...all].sort());
  });

  it.each(["all", "sure"] as const)(
    "배우는 차례로 이어 읽으면 용어를 뜻을 알린 뒤에 쓴다(오프닝 갈래: %s)",
    (read) => {
      const group = CHESS_LESSONS.length;
      const places = [
        ...lessonPlaces(CHESS_LESSONS),
        ...CHESS_STUDY_UNITS.flatMap((unit) => [
          ...unitPlaces(unit, group),
          ...unit.setIds.flatMap((id) => placesOf(id, group, read)),
        ]),
      ];
      expect(earlyUses(places, TERMS)).toEqual([]);
    },
  );

  it("오프닝 수순은 상대가 어느 갈래를 골라도, 앞 수순에서 반드시 읽는 글만 읽은 사람이 용어를 뜻을 안 뒤에 만난다", () => {
    // 상대 수는 본줄기·갈래 가운데 무작위로 골라(study/line.ts opponentPick) 갈래 안의 풀이는 못 볼 수 있다.
    const group = CHESS_LESSONS.length;
    const opening = CHESS_STUDY_UNITS[0];
    if (!opening) throw new Error("오프닝 단원 없음");
    const before: TextPlace[] = [
      ...lessonPlaces(CHESS_LESSONS),
      ...unitPlaces(opening, group),
    ];
    const problems: string[] = [];
    for (const set of CHESS_OPENING_SETS) {
      before.push(...textPlaces([set.summary], set.title, group));
      for (const line of set.lines) {
        for (const path of allPaths(line)) {
          const read = [
            line.summary,
            ...path.flatMap((n) => (n.note ? [n.note] : [])),
          ];
          const places = [...before, ...textPlaces(read, line.name, group)];
          // 이 길에서 쓰는 용어만 본다(쓰지 않는 용어는 뜻을 알리지 않아도 된다)
          const used = TERMS.filter((t) =>
            places.some((p) => t.use.test(p.text)),
          );
          problems.push(...earlyUses(places, used));
        }
        before.push(
          ...textPlaces([line.summary, ...sureNotes(line)], line.name, group),
        );
      }
    }
    expect([...new Set(problems)]).toEqual([]);
  });
});
