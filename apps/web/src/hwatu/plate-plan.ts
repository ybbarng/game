import { AWAY_LABEL, AWAY_SHORT } from "@/components/away-tag";
import { cardWidth, HWATU_SHAPE } from "@/components/card-fx/kind";

/*
 * 화투 자리 판의 글을 몇 줄로 놓을지 정한다. 들 자리가 있으면 원래 글자 크기로 한 줄에 두고, 들지 않을 때만 작은 글자로
 * 두 줄, 그래도 넘치면 세 줄로 나눈다. 글꼴이 기기마다 달라 재지 않고 넉넉한 글자 폭으로 셈한다
 */

/** 글 폭의 어림(px). 글꼴에 상관없이 실제보다 좁지 않게 잡는다(점검: 화면 시험 `hwatu-plate.spec.ts`) */
export function textWidth(text: string, size: number): number {
  let em = 0;
  for (const ch of text)
    em += /[0-9]/.test(ch) ? 0.64 : /[ .·:]/.test(ch) ? 0.32 : 1;
  return em * size;
}

/** 자리 판에 적을 것 */
export interface PlateText {
  name: string;
  dealer: boolean;
  /** 이름 옆 표시(연결 끊김, 3고, 흔들 1, 초약) */
  marks: readonly string[];
  /** 손패 장수. 내 자리는 없다 */
  count?: number | undefined;
  /** 오른쪽 끝에 먼저 오는 점수(고스톱의 지금 점수) */
  lead?: string;
  /** 오른쪽 끝 점수 */
  score: string;
  /** 펴 보인 손패 장수(고스톱 흔들기) */
  revealed?: number;
}

export interface PlatePlan {
  rows: 1 | 2 | 3;
  /** 줄마다 놓을 표시. 한 줄이면 모두 `first`에 있다 */
  first: readonly string[];
  second: readonly string[];
  third: readonly string[];
  /** 펴 보인 손패를 글 줄에 두지 않고 판 바로 아래, 손패 뒷면 위에 놓는다 */
  hang: boolean;
}

/** 펴 보인 손패 한 장의 폭과, 겹친 카드 사이 간격 */
export const REVEALED = { width: 14, step: 10 };

/** 테두리와 좌우 여백(`hwatuPlateClass`) */
export const plateInset = (rows: number) => (rows === 1 ? 18 : 14);

/** 글과 테두리·위아래 여백이 쓰는 높이. 나머지에 카드를 놓는다 */
const HEAD_H = { 1: 38, 2: 37, 3: 50 } as const;
export const plateHeadH = (plan: PlatePlan) => HEAD_H[plan.rows];

/** 먹은 패 묶음 이름 줄의 높이 */
const GROUP_LABEL_H = 16;

/** 글을 뺀 높이에 드는 먹은 패 한 장의 폭 */
export const plateCardWidth = (plateH: number, plan: PlatePlan) =>
  Math.max(
    11,
    Math.floor(
      cardWidth(HWATU_SHAPE, plateH - plateHeadH(plan) - GROUP_LABEL_H),
    ),
  );

/** 이름을 줄일 때도 남기는 폭(글자 수) */
export const MIN_NAME_EM = 3.25;

export function platePlan(plateW: number, text: PlateText): PlatePlan {
  const { marks, revealed = 0 } = text;
  const held = text.count === undefined ? "" : `${text.count}장`;
  const row = (gap: number, widths: number[]) => {
    const used = widths.filter((w) => w > 0);
    return used.reduce((a, b) => a + b, 0) + gap * Math.max(0, used.length - 1);
  };
  const mark = (pad: number) => (t: string) => textWidth(t, 10) + pad;
  const shown = revealed && REVEALED.width + (revealed - 1) * REVEALED.step;

  const right = text.lead ? `${text.lead} · ${text.score}` : text.score;
  const line = row(6, [
    textWidth(text.name, 14),
    ...(text.dealer ? ["선", ...marks] : marks).map(mark(8)),
    textWidth(held, 12),
    textWidth(right, 12),
  ]);
  const one = plateW - plateInset(1);
  if (line + (shown && shown + 6) <= one)
    return { rows: 1, first: marks, second: [], third: [], hang: false };
  if (line <= one)
    return { rows: 1, first: marks, second: [], third: [], hang: true };

  const two = plateW - plateInset(2);
  const hang = revealed > 0;
  const full = textWidth(text.name, 13);
  const least = Math.min(full, MIN_NAME_EM * 13);
  for (const name of [full, least]) {
    const fits = (at: number) =>
      row(4, [
        name,
        ...(text.dealer
          ? ["선", ...marks.slice(0, at)]
          : marks.slice(0, at)
        ).map(mark(4)),
        textWidth(text.lead ?? "", 11),
      ]) <= two &&
      row(4, [
        textWidth(held, 11),
        ...marks.slice(at).map(mark(4)),
        textWidth(text.score, 11),
      ]) <= two;
    // 표시는 되도록 한 줄에 모으고, 안 되면 앞줄부터 채운다
    const tries = [marks.length, 0];
    for (let at = marks.length - 1; at > 0; at--) tries.push(at);
    const at = tries.find(fits);
    if (at !== undefined)
      return {
        rows: 2,
        first: marks.slice(0, at),
        second: marks.slice(at),
        third: [],
        hang,
      };
  }
  // 끊긴 자리는 표시가 하나 더 붙어 셋째 줄도 넘칠 수 있다. 그때는 짧은 글로, 그래도 넘치면 장수 줄에 둔다
  const others = marks.filter((t) => t !== AWAY_LABEL);
  const third = (list: readonly string[]) =>
    row(2, list.map(mark(4))) <= two ? list : null;
  const all =
    third(marks) ??
    (others.length < marks.length ? third([AWAY_SHORT, ...others]) : null);
  if (all || others.length === marks.length)
    return { rows: 3, first: [], second: [], third: all ?? marks, hang };
  return { rows: 3, first: [], second: [AWAY_SHORT], third: others, hang };
}

/** 먹은 패 묶음 하나: 카드 장수와 그 위에 적는 글(「열끗 3」) */
export interface CapturedGroup {
  cards: number;
  label: string;
}

/**
 * 먹은 패 묶음들을 폭 `fit` 안 한 줄에 놓는 카드 폭·겹침 간격·묶음 사이. 폭이 남으면 겹치지 않게 벌리고, 카드가 많으면
 * 겹치고, 그래도 넘치면 묶음 글과 사이를 좁히고(`tight`), 마지막으로 카드를 줄인다. 빈 묶음도 카드 한 장 자리를 쓰고,
 * 묶음은 글보다 좁아지지 않는다. `steps`는 묶음마다의 간격이다. 카드보다 글이 넓은 묶음은 글 아래 남는 폭까지 벌린다
 */
export function capturedFit(
  fit: number,
  width: number,
  groups: readonly CapturedGroup[],
) {
  const { step, ...rest } = evenFit(fit, width, groups);
  const size = rest.tight ? 9 : 10;
  const steps = groups.map((g) => {
    if (g.cards < 2) return step;
    const label = rest.tight ? g.label.replace(" ", "") : g.label;
    const under = (textWidth(label, size) - rest.width) / (g.cards - 1);
    return Math.min(rest.width + CARD_GAP, Math.max(step, under));
  });
  return { ...rest, steps };
}

/** 겹치지 않게 놓을 때 카드 사이 */
const CARD_GAP = 1;

/** 묶음마다 같은 간격으로 놓기 */
function evenFit(fit: number, width: number, groups: readonly CapturedGroup[]) {
  const used = (w: number, step: number, gap: number, size: number) =>
    groups.reduce(
      (sum, g) =>
        sum +
        Math.max(
          textWidth(size < 10 ? g.label.replace(" ", "") : g.label, size),
          w + Math.max(0, g.cards - 1) * step,
        ),
      (groups.length - 1) * gap,
    );
  /** 폭 안에 드는 가장 넓은 간격. 없으면 null */
  const widest = (w: number, least: number, gap: number, size: number) => {
    for (let step = w + CARD_GAP; step >= least; step -= 0.25)
      if (used(w, step, gap, size) <= fit) return step;
    return used(w, least, gap, size) <= fit ? least : null;
  };
  const roomy = widest(width, 2, 8, 10);
  if (roomy !== null) return { tight: false, gap: 8, width, step: roomy };
  for (let w = width; w > 10; w--) {
    const step = widest(w, 1, 4, 9);
    if (step !== null) return { tight: true, gap: 4, width: w, step };
  }
  // 넷이 하는 320px 휴대폰은 묶음 글만으로도 폭이 찬다
  for (const gap of [4, 2]) {
    const step = widest(10, 0.5, gap, 9);
    if (step !== null) return { tight: true, gap, width: 10, step };
  }
  return { tight: true, gap: 2, width: 10, step: 0.5 };
}
