// Cubie 공식 연습(상황 반복 연습, docs/47 16-52): 미니 모드는 Cubie 앱과 같은 방식이다. 상황 만들기·통과·공식 고르기는
// `practice/drill.ts`(코어 drill.rs와 같은 결과)가 하고, 이 파일은 미니 모드에만 있는 것을 둔다: 고르기 창에 보일 단계,
// 화면 글(앱 말풍선 줄과 같은 낱말), 작은 창일 때 앱 말풍선에 보낼 줄.
import type { DrillSession } from "../practice/drill";
import { MORE_METHOD_TITLE } from "../practice/method-stages";
import { SIZE_METHOD_TITLE, stagesForSize } from "../practice/size-stages";
import { METHOD_TITLE } from "../practice/stages";
import type {
  AnyStage,
  MoreMethod,
  PracticeMethod,
  SizeMethod,
} from "../practice/types";
import { formatSeconds } from "../records";
import type { BubbleLine, BubbleSpan } from "./app-bridge";
import { stageCaseTitle } from "./stage-case-title";

/** 「연습할 상황 고르기」 왼쪽에 보일 단계(해법 차례대로) */
export interface MenuStage {
  id: string;
  title: string;
  /** 묶음 이름(「처음 맞추기」·「CFOP」) */
  group: string;
}

/** 해법 묶음 이름(3×3은 사이트 공식 연습과 같은 이름, 다른 크기는 그 크기 해법 카드 이름) */
export const methodTitle = (s: AnyStage): string =>
  s.method in METHOD_TITLE
    ? METHOD_TITLE[s.method as PracticeMethod]
    : s.method in MORE_METHOD_TITLE
      ? MORE_METHOD_TITLE[s.method as MoreMethod]
      : SIZE_METHOD_TITLE[s.method as SizeMethod];

/** 크기 n의 큐브에서 메뉴에 보일 단계: 그 크기 해법들의 공식(docs/47 16-43) */
export function menuStagesFor(n: number): MenuStage[] {
  return stagesForSize(n).map((s) => ({
    id: s.id,
    title: s.title,
    group: methodTitle(s),
  }));
}

/** 3×3 메뉴 */
export const MENU_STAGES: MenuStage[] = menuStagesFor(3);

/** 고르기 창의 맨 앞 카드(앱 `PracticePicker`와 같은 이름) */
export const MIXED_TITLE = "모든 상황 섞어서";
/** 「연습할 상황 고르기」 창 이름과 메뉴 항목·키(앱과 같다, docs/47 16-61) */
export const PICKER_TITLE = "연습할 상황 고르기";
export const PICKER_ITEM = "연습할 상황 고르기…";
export const PICKER_KEY = "F3";
/**
 * 고르기 창의 「시작 위치를 무작위로」 스위치 이름(앱과 같다, docs/47 16-84). 공식을 익힌 뒤 상황이 놓인 자리를 스스로
 * 찾아 진행하는 연습으로 넘어가는 선택이다. 덧붙임 설명은 두지 않는다(고정 규칙 3절)
 */
export const RANDOM_PLACE_TITLE = "익힌 뒤: 시작 위치를 무작위로";
/** 공식 목록 창·메뉴 항목 이름(앱과 같다, F2) */
export const ALGS_TITLE = "공식 목록";
export const ALGS_KEY = "F2";

/** 말풍선·창 머리·공식 목록 머리: 「단계 · 상황」, 상황 이름에 단계 이름이 낱말로 들어 있으면 상황 이름만(`stageCaseTitle`, 앱 `drill.rs`와 같은 글) */
export const drillTitle = (d: DrillSession): string =>
  stageCaseTitle(d.stage.title, d.case.name);

/** 통과 줄: 「통과 · 3.50초 · 15수」(1분 넘으면 「1:02.00」, 뒤에 「초」를 붙이지 않는다) */
export function drillPassText(d: DrillSession): string | null {
  if (d.phase !== "passed" || !d.result) return null;
  return `통과 · ${formatSeconds(d.result.ms)} · ${d.result.moves}수`;
}

export type FollowState = "done" | "now" | "wrong" | "next";

/**
 * 고른 공식의 낱말마다 꼴(앱 말풍선과 같다): 친 데까지 done(초록), 다음 수 now(밑줄), 벗어났으면 그 수 wrong(빨강),
 * 남은 것 next. 통과했거나 맞춘 모양이면 모두 done. 고른 공식이 없으면 빈 목록
 */
export function followStates(
  d: DrillSession,
): { token: string; state: FollowState }[] {
  const p = d.followProgress();
  if (!p) return [];
  const finished = d.phase !== "play";
  return d.followTokens.map((token, i) => ({
    token,
    state:
      finished || i < p.at
        ? "done"
        : i === p.at
          ? p.onTrack
            ? "now"
            : "wrong"
          : "next",
  }));
}

/** 작은 창일 때 앱 말풍선 줄(코어 `drill_lines`와 같은 줄): 제목, 고른 공식, 통과 */
export function drillBubbleLines(d: DrillSession): BubbleLine[] {
  const lines: BubbleLine[] = [{ text: drillTitle(d), style: "title" }];
  const states = followStates(d);
  if (states.length > 0) {
    const spans: BubbleSpan[] = [];
    states.forEach((s, i) => {
      if (i > 0) spans.push({ text: " ", style: "next" });
      spans.push({ text: s.token, style: s.state });
    });
    lines.push({
      text: states.map((s) => s.token).join(" "),
      style: "alg",
      spans,
    });
  }
  const pass = drillPassText(d);
  if (pass) lines.push({ text: pass, style: "ok" });
  return lines;
}

/**
 * 공식 목록에서 줄 하나를 눌렀다(코어 `drill_follow`): 같은 줄을 다시 누르면 끄고, 지금 모양에 맞출 수 없는 공식이면 끈다
 */
export function toggleFollow(d: DrillSession, index: number): void {
  const next = d.followIndex === index ? null : index;
  if (!d.setFollow(next)) d.setFollow(null);
}
