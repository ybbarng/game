// ZZ(ZBLL) 해법의 「ZBLL」 단계 강 목록(docs/59, docs/47 16-68): 「ZBLL 소개」와 묶음 강(COLL 경우 하나 = 묶음 하나). 단계 차례·
// 카드 띠(EO라인 → 블록 → ZBLL)는 그대로다. 묶음 강은 모양 차례(T·U·나비넥타이·H·파이·수네·안티수네)로
// 놓고, 마지막에 「ZBLL 472 한 번에 알아보기」를 둔다(docs/59 6절 5번).
//
// 이 모듈은 해법 화면·지도가 처음부터 쓰는 것(제목·요약·소제목·해 보기 수)만 둔다. 쪽은 고른 공식 자료가 커서
// `lessons-zz-zbll-steps.ts`에 두고 강을 열 때 불러온다(`load`). 단위 시험은 `zbll-sync.ts` 별칭으로 쪽을 바로 만든다.
import { copula } from "@/lib/josa";
import { zbllKind } from "./algs-zbll";
import { type CollKey, collShape } from "./coll-picks";
import { type ZbllGroup, zbllCatalog } from "./ll-cases";
import type { Lesson, LessonStep } from "./types";
import { ZBLL_SYNC } from "./zbll-sync";

export const ZBLL_INTRO_ID = "zz-zbll-intro";

export const PLACE_WORD: Record<ZbllGroup["place"], string> = {
  solved: "코너 블럭이 이미 서로 제자리인",
  diagonal: "대각선으로 놓인 코너 블럭 둘이 바뀐",
  adjacent: "이웃한 코너 블럭 둘이 바뀐",
};

const { groups } = zbllCatalog();

/** 묶음 강을 만든 모양(배우는 차례, ll-cases.ts ZBLL_SHAPES) */
export const ZBLL_DONE_SHAPES: CollKey[] = [
  "coll-t",
  "coll-u",
  "coll-l",
  "coll-h",
  "coll-pi",
  "coll-s",
  "coll-as",
];

/** 지금 만든 묶음 강(배우는 차례) */
export const ZBLL_LESSON_GROUPS = groups
  .filter((g) => ZBLL_DONE_SHAPES.includes(g.coll.lesson))
  .map((g) => g.key);

export const zbllLessonId = (key: string) => `zz-${key}`;

/** 쪽을 나중에 불러오는 강: 사이트는 `load`로, 단위 시험은 처음 꺼낼 때 바로 만든다 */
function lazyLesson(meta: Omit<Lesson, "steps" | "load">): Lesson {
  let made: LessonStep[] | null = null;
  return {
    ...meta,
    get steps(): LessonStep[] {
      if (!ZBLL_SYNC) return [];
      made ??= ZBLL_SYNC.steps(meta.id);
      return made;
    },
    load: () =>
      import("./lessons-zz-zbll-steps").then((m) => m.zbllLessonSteps(meta.id)),
  };
}

function groupLesson(key: string): Lesson {
  const g = groups.find((x) => x.key === key) as ZbllGroup;
  const shape = collShape(g.coll.lesson).name;
  const n = g.caseIds.length;
  const count = (k: string) =>
    g.caseIds.filter((id) => zbllKind(id) === k).length;
  const restParts = [
    count("new") > 0 ? `새로 외우는 공식 ${count("new")}가지` : "",
    count("pair") > 0
      ? `앞서 익힌 공식을 거꾸로·거울로 친 공식 ${count("pair")}가지`
      : "",
  ].filter((x) => x !== "");
  const rest =
    restParts.length === 0 ? "" : ` 나머지는 ${copula(restParts.join("와 "))}.`;
  return lazyLesson({
    id: zbllLessonId(key),
    size: 3,
    title: `ZBLL: ${g.coll.name}`,
    summary: `COLL 「${g.coll.name}」(${PLACE_WORD[g.place]} ${shape})의 ${n}가지를 공식 하나로 끝내요. ${count("combo")}가지는 앞에서 배운 공식으로 이루어진 공식이에요.${rest}`,
    drill: "zbll",
    drillGroup: key,
    section: shape,
    // 경우마다 해 보기 하나 + 묶음 섞기 해 보기
    tries: n + 1,
    // 깊은 주소로 바로 온 사람: 엣지 꼴·기준 스티커를 푸는 소개와 이 묶음의 COLL 강(docs/47 16-81)
    before: [ZBLL_INTRO_ID, `zz-${g.coll.lesson}`],
  });
}

/** 「ZBLL 소개」 */
export const ZBLL_INTRO: Lesson = lazyLesson({
  id: ZBLL_INTRO_ID,
  size: 3,
  title: "ZBLL 소개",
  summary:
    "엣지 방향이 맞은 마지막 층을 공식 하나로 끝내요. COLL 공식과 엣지 자리 공식을 한 공식으로 줄인 472가지예요.",
  drill: "zbll",
  drillGroup: "zbll-t2",
  tries: 1,
});

export const ZBLL_RECOG_ID = "zz-zbll-recognize";

/** 「ZBLL 472 한 번에 알아보기」: 묶음을 모른 채 만나는 마지막 층을 알아보는 두 걸음, 빠르게 하는 법(BH 꼴), 모든 묶음 섞기 */
export const ZBLL_RECOG: Lesson = lazyLesson({
  id: ZBLL_RECOG_ID,
  size: 3,
  title: "ZBLL 472 한 번에 알아보기",
  summary:
    "40묶음을 섞어 만나요. 코너 블럭으로 묶음을, 기준 스티커로 엣지 꼴을 알아보고, 더 빠르게 알아보는 BH 꼴도 봐요.",
  drill: "zbll",
  // 모든 묶음 섞기 해 보기 하나
  tries: 1,
  before: [ZBLL_INTRO_ID],
});

/** ZZ 강의에 ZBLL 강을 놓는 차례(COLL 강 뒤): 소개 → 묶음 강 40 → 한 번에 알아보기 */
export const ZZ_ZBLL_LESSONS: Lesson[] = [
  ZBLL_INTRO,
  ...ZBLL_LESSON_GROUPS.map(groupLesson),
  ZBLL_RECOG,
];
