// CFOP(1LLL) 해법의 「1LLL」 단계 강 목록(docs/59 4절, docs/47 16-73): 「1LLL 소개」, OLL마다 강 하나(50, OLL 강 묶음 일곱을
// 해법 화면 소제목으로), 「1LLL 한 번에 알아보기」. 단계 차례·카드 띠(십자 → F2L → 1LLL)는 그대로다.
//
// HQ가 정한 짜임은 「소개 + 묶음 강 일곱 + 한 번에 알아보기」 아홉이었다. 묶음 하나가 400~494가지이고 새로 외우는 공식과 그 짝을
// 경우마다 시연·해 보기로 두면 점 묶음은 쪽이 200을 넘어, 묶음 안을 OLL마다 다시 나눴다(해외 안내도 OLL 하나씩 배우기를 권한다,
// docs/59 2-2 [S4]). 묶음은 해법 화면 소제목으로 남는다(ZBLL 묶음 강이 모양 소제목으로 묶이는 것과 같은 장치).
//
// 이 모듈은 해법 화면·지도가 처음부터 쓰는 것(제목·요약·소제목·해 보기 수)만 둔다. 쪽은 1LLL 공식·고른 공식 묶음이 커서
// `lessons-cfop-1lll-steps.ts`에 두고 강을 열 때 불러온다(`load`). 단위 시험은 `ll1-sync.ts` 별칭으로 쪽을 바로 만든다.
import { copula } from "@/lib/josa";
import { LL1_OLLS, type Ll1OllInfo, ll1GroupKey, ll1Role } from "./algs-1lll";
import { LL_LESSONS } from "./full-ll-picks";
import { LL1_SYNC } from "./ll1-sync";
import type { Lesson, LessonStep } from "./types";

export const LL1_INTRO_ID = "cfop-1lll-intro";
export const LL1_RECOG_ID = "cfop-1lll-recognize";
export const ll1LessonId = (oll: string) =>
  `cfop-1lll-o${oll.replace("oll-", "")}`;

/** 묶음 이름(OLL 강 제목에서 「OLL: 」를 뺀 것) */
export const ll1BundleTitle = (bundle: string): string =>
  (LL_LESSONS.find((l) => l.key === bundle)?.title ?? bundle).replace(
    /^OLL: /,
    "",
  );

/** 쪽을 나중에 불러오는 강: 사이트는 `load`로, 단위 시험은 처음 꺼낼 때 바로 만든다 */
function lazyLesson(meta: Omit<Lesson, "steps" | "load">): Lesson {
  let made: LessonStep[] | null = null;
  return {
    ...meta,
    get steps(): LessonStep[] {
      if (!LL1_SYNC) return [];
      made ??= LL1_SYNC.steps(meta.id);
      return made;
    },
    load: () =>
      import("./lessons-cfop-1lll-steps").then((m) =>
        m.loadLl1LessonSteps(meta.id),
      ),
  };
}

/** OLL 하나의 경우를 갈래로 센 것 */
export function ll1Counts(o: Ll1OllInfo): {
  combo: number;
  fresh: number;
  pair: number;
} {
  const n = (r: string) =>
    o.caseIds.filter((id) => ll1Role(id).role === r).length;
  return { combo: n("combo"), fresh: n("new"), pair: n("pair") };
}

function ollLesson(o: Ll1OllInfo): Lesson {
  const c = ll1Counts(o);
  const rest = [
    c.fresh > 0 ? `새로 외우는 공식 ${c.fresh}가지` : "",
    c.pair > 0 ? `1LLL 새 공식을 거꾸로·거울로 친 공식 ${c.pair}가지` : "",
  ].filter((x) => x !== "");
  return lazyLesson({
    id: ll1LessonId(o.oll),
    size: 3,
    title: `1LLL: OLL ${o.num}`,
    summary: `OLL ${o.num} 모양의 ${o.caseIds.length}가지를 공식 하나로 끝내요. ${c.combo}가지는 앞에서 배운 공식으로 이루어진 공식이에요.${rest.length > 0 ? ` 나머지는 ${copula(rest.join("와 "))}.` : ""}`,
    drill: "1lll",
    drillGroup: ll1GroupKey(o.oll),
    section: ll1BundleTitle(o.bundle),
    // 이어 치기 해 보기 + 외우는 공식·짝마다 해 보기 + OLL 섞기 해 보기
    tries: 2 + c.fresh + c.pair,
    // 깊은 주소로 바로 온 사람: 이름 읽는 법·미리 읽기를 푸는 소개와 이 OLL을 쥐는 법을 배우는 CFOP OLL 강(docs/47 16-81)
    before: [LL1_INTRO_ID, `cfop-${o.bundle}`],
  });
}

/** 「1LLL 소개」 */
export const LL1_INTRO: Lesson = lazyLesson({
  id: LL1_INTRO_ID,
  size: 3,
  title: "1LLL 소개",
  summary:
    "마지막 층을 공식 한 번으로 끝내요. 3,915가지 가운데 ZBLL이 아닌 3,422가지를 OLL 모양별로 익히고, 그 전에는 미리 읽기로 풀어요.",
  drill: "1lll",
  drillGroup: ll1GroupKey("oll-45"),
  tries: 1,
  // 「전체 OLL·PLL로는 …」로 여는 강이라 그 강을 먼저(docs/47 16-81)
  before: ["cfop-full"],
});

/** 「1LLL 한 번에 알아보기」 */
export const LL1_RECOG: Lesson = lazyLesson({
  id: LL1_RECOG_ID,
  size: 3,
  title: "1LLL 한 번에 알아보기",
  summary:
    "3,422가지를 섞어 만나요. 노란 엣지 블럭으로 ZBLL인지 보고, OLL 모양 → 코너 꼴 → 엣지 블럭 둘의 자리 차례로 알아봐요.",
  drill: "1lll",
  tries: 1,
  before: [LL1_INTRO_ID, "cfop-oll-recognize"],
});

/** OLL 강(묶음 차례 → OLL 강 차례) */
export const LL1_OLL_LESSONS: Lesson[] = LL1_OLLS.map(ollLesson);

/** CFOP 강의에 1LLL 강을 놓는 차례(OLL 강 뒤): 소개 → OLL 강 50 → 한 번에 알아보기 */
export const CFOP_1LLL_LESSONS: Lesson[] = [
  LL1_INTRO,
  ...LL1_OLL_LESSONS,
  LL1_RECOG,
];
