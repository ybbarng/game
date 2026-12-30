/*
 * 바둑 수 배우기의 단원 짜임(docs/25 7절, 2026-12-08 사용자 요청 「바둑도 꼼꼼하게 학습 가능하게」).
 * 배우는 차례: 기초 → 수읽기와 맥 → 포석 → 정석 → 중반 → 끝내기. 단원 안은 쉬운 것부터 둔다.
 * 단원은 잠그지 않는다(고정 규칙 1절 「강·단원은 아무 곳이나 자유롭게」). 목록은 안 마친 맨 앞 단원만 눈에 띄게 둔다.
 * 항목은 문제 묶음 id(puzzles.ts), 읽는 단원 id(`lesson-`, study-lessons.ts), 따라 두기 묶음 id(정석·포석)다.
 * study-units.test.ts가 모든 묶음·단원이 꼭 한 단원에 한 번씩 들어 있는지 본다.
 */
import { BADUK_FUSEKI_SET } from "./fuseki";
import { BADUK_JOSEKI_SET } from "./joseki";
import { BADUK_PUZZLE_SETS } from "./puzzles";
import { BADUK_STUDY_LESSONS } from "./study-lessons";

export interface BadukStudyUnit {
  id: string;
  title: string;
  summary: string;
  /** 단원 안 차례: 읽는 단원(`lesson-…`), 문제 묶음, 따라 두기 묶음 */
  items: readonly string[];
}

export const BADUK_STUDY_UNITS: readonly BadukStudyUnit[] = [
  {
    id: "basics",
    title: "기초: 돌 잡기와 살리기",
    summary:
      "단수로 돌을 잡고, 두 눈을 만들어 무리를 살리고, 눈을 빼앗아 잡아요. 눈처럼 보이는 가짜 눈(옥집)을 알아보고, 눈 자리를 넓혀 살고 좁혀 잡아요.",
    items: ["atari", "live", "kill", "false-eye", "widen", "narrow", "shapes"],
  },
  {
    id: "tactics",
    title: "수읽기와 맥",
    summary:
      "몇 수 앞을 미리 읽어(수읽기) 돌을 잡는 요긴한 수(맥)를 익혀요. 단수를 이어 쳐 모는 축, 한 칸 떨어져 길을 막는 장문, 두 무리를 함께 단수 치는 양단수, 일부러 한 점을 내주는 환격·먹여치기, 이어도 다시 단수인 촉촉수, 패를 따내며 모는 패 따내기를 이 단원에서 하나씩 배워요.",
    items: [
      "ladder",
      "net",
      "double-atari",
      "snapback",
      "throw-in",
      "connect-die",
      "ko",
      "lesson-ladder",
      "long-ladder",
      "breaker",
      "blocked-net",
    ],
  },
  {
    id: "fuseki",
    title: "포석",
    summary: "빈 판에서 첫 몇 수를 귀, 변, 가운데 차례로 두는 법을 배워요.",
    items: ["lesson-fuseki", BADUK_FUSEKI_SET.id],
  },
  {
    id: "joseki",
    title: "정석",
    summary: "내 귀에 상대가 다가올 때 서로 주고받는 정해진 수순을 따라 둬요.",
    items: ["lesson-joseki", BADUK_JOSEKI_SET.id],
  },
  {
    id: "middle",
    title: "중반: 싸움",
    summary:
      "맞붙은 무리끼리 활로를 메우는 수상전과 눈이 낀 수상전, 돌을 늘려 가는 모양, 패를 두고 버티는 법을 배워요.",
    items: [
      "lesson-middle",
      "lesson-ko-fight",
      "lesson-race-eyes",
      "race",
      "race-apply",
      "race-eyes",
      "ko-threat",
      "ko-answer",
      "ko-connect",
    ],
  },
  {
    id: "endgame",
    title: "끝내기",
    summary:
      "집의 경계가 거의 정해졌을 때 남은 곳을 어디부터 둘지, 크기와 선수를 세어 골라요.",
    items: [
      "lesson-endgame",
      "endgame-bigger",
      "endgame-sente",
      "endgame-reverse",
      "endgame-double",
      "endgame-compare",
      "endgame-four",
      "endgame-four-reverse",
    ],
  },
];

/** 단원 목록·묶음 화면이 쓰는 묶음 하나(StudyHome의 `StudySetSummary`와 같은 꼴) */
export interface UnitSet {
  id: string;
  title: string;
  summary: string;
  puzzleIds: readonly string[];
  labels?: readonly string[];
}

/** 이어진 읽는 단원들을 「단원 읽기」 묶음 하나로(단원 이름 목록). 소개는 단원마다의 한 줄 소개를 잇는다 */
function lessonSet(ids: readonly string[]): UnitSet {
  const lessons = ids.map((id) => {
    const lesson = BADUK_STUDY_LESSONS.find((l) => l.id === id);
    if (!lesson) throw new Error(`읽는 단원이 없다: ${id}`);
    return lesson;
  });
  return {
    id: `read-${ids.join("+")}`,
    title: "단원 읽기",
    summary: lessons.map((l) => l.summary).join(" "),
    puzzleIds: lessons.map((l) => l.id),
    labels: lessons.map((l) => l.title),
  };
}

/** 문제 묶음·따라 두기 묶음 id 하나를 화면 묶음으로. 따라 두기는 수순 이름 목록 */
function unitSetOf(item: string): UnitSet {
  for (const lines of [BADUK_JOSEKI_SET, BADUK_FUSEKI_SET])
    if (lines.id === item)
      return {
        id: lines.id,
        title: lines.title,
        summary: lines.summary,
        puzzleIds: lines.lines.map((l) => l.id),
        labels: lines.lines.map((l) => l.name),
      };
  const set = BADUK_PUZZLE_SETS.find((s) => s.id === item);
  if (!set) throw new Error(`단원 항목이 없다: ${item}`);
  return {
    id: set.id,
    title: set.title,
    summary: set.summary,
    puzzleIds: set.puzzles.map((p) => p.id),
  };
}

/** 단원의 묶음들. 이어진 읽는 단원은 「단원 읽기」 하나로 묶는다 */
export function unitSets(unit: BadukStudyUnit): UnitSet[] {
  const out: UnitSet[] = [];
  let lessons: string[] = [];
  const flush = () => {
    if (lessons.length > 0) out.push(lessonSet(lessons));
    lessons = [];
  };
  for (const item of unit.items) {
    if (item.startsWith("lesson-")) lessons.push(item);
    else {
      flush();
      out.push(unitSetOf(item));
    }
  }
  flush();
  return out;
}

/** 단원에 든 모든 문제·수순·읽는 단원 id */
export const unitItemIds = (unit: BadukStudyUnit): string[] =>
  unitSets(unit).flatMap((s) => [...s.puzzleIds]);

/** 문제·수순·읽는 단원 id가 든 단원 */
export function unitOf(itemId: string): BadukStudyUnit | undefined {
  return BADUK_STUDY_UNITS.find((u) => unitItemIds(u).includes(itemId));
}
