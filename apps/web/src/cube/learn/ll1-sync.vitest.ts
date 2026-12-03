// 단위 시험용 `ll1-sync.ts`(vitest.config.ts 별칭이 바꿔 끼운다): 사이트가 동적으로 불러오는 자료와 강 쪽을 바로 쓴다.

import { ll1LessonSteps } from "./lessons-cfop-1lll-steps";
import type { LlShown } from "./ll-sheets";
import algs from "./ll1-algs.json" with { type: "json" };
import type { Ll1Pick } from "./ll1-picks";
import bolt from "./ll1-picks/bolt.json" with { type: "json" };
import ccp from "./ll1-picks/ccp.json" with { type: "json" };
import dot from "./ll1-picks/dot.json" with { type: "json" };
import ifish from "./ll1-picks/ifish.json" with { type: "json" };
import knight from "./ll1-picks/knight.json" with { type: "json" };
import l from "./ll1-picks/l.json" with { type: "json" };
import tscw from "./ll1-picks/tscw.json" with { type: "json" };
import { ll1Shown } from "./ll1-shown";
import type { LessonStep } from "./types";

const casesOf = (f: { cases: unknown }) => f.cases as Record<string, Ll1Pick>;

export const LL1_SYNC: {
  algs: Record<string, string[]>;
  picks: Record<string, Record<string, Ll1Pick>>;
  steps: (lessonId: string) => LessonStep[];
  shown: (id: string) => LlShown;
} = {
  algs: algs as unknown as Record<string, string[]>,
  picks: {
    "oll-dot": casesOf(dot),
    "oll-tscw": casesOf(tscw),
    "oll-ccp": casesOf(ccp),
    "oll-ifish": casesOf(ifish),
    "oll-knight": casesOf(knight),
    "oll-l": casesOf(l),
    "oll-bolt": casesOf(bolt),
  },
  // 강 쪽 모듈과 서로 부르니 꺼낼 때 잇는다
  steps: (id) => ll1LessonSteps(id),
  shown: (id) => ll1Shown(id),
};
