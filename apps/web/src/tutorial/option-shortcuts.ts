/*
 * 글 보기(「2장」·「풍약」·「다시 섞어 나눠요」)를 고르는 퀴즈의 지름길 풀이(고정 규칙 1절 「문제는 그 문제가 가르치는 개념 하나 때문에」).
 *
 * 지름길은 개념 없이 보기 겉모습만 보고 고르는 풀이다. 보기마다 보는 겉모습은 넷이다.
 * - 보기 글 자체(같은 글은 같은 종류): 그 보기를 고른다·뺀다. 수가 없는 글은 모두, 수가 든 글(「2장」·「40점」)은 묶음에서
 *   둘 이상의 문제에 나오는 것만 넣는다. 한 문제에만 나오는 수 글(「21장」)을 고르는 것은 그 문제 하나에 맞춘 셈이지만, 여러 문제에
 *   되풀이되는 글은 「늘 2장을 고른다」처럼 실제로 쓸 수 있는 지름길이다
 * - 보기 속 수(「8장」의 8, 천 단위 쉼표를 빼고 소수까지 읽어 「3,024개」는 3024·「2.6%」는 2.6, 부호 +·-·−(U+2212)는 수에
 *   붙여 「−10점」은 −10, 수가 없는 보기는 수 셈에서 빠진다): 가장 작은·큰 것, k번째로 작은·큰 것
 * - 화면 자리: 첫·마지막, k번째
 * - 글자 수: 가장 짧은·긴 것
 * 빼기(가장 ○○한 보기를 뺀다, 그 글을 뺀다)를 두 번까지 한 뒤 남은 보기에서 고른다. 고를 것이 여럿 남으면 그 가운데
 * 아무거나 고르니 맞힐 확률은 1 ÷ 남은 수다.
 * 묶음 기준: 어느 지름길도 묶음 문제의 3분의 1 넘게 틀린다(맞힌 수 기대값 < 문제 수 × 2/3).
 *
 * 모든 게임 배우기의 지름길 정의를 이 파일 한 곳에 둔다. 정답 화면 자리 공용 셈(`answer-slots.ts`)도 여기서 가져다 쓴다.
 * - 겉모습 값 지름길 틀(`shortcutTable`): 빼기 두 번까지와 고르기의 조합. 게임이 겉모습 값을 바꿔 끼운다. 글 보기는 위 넷,
 *   숫자야구 물을 수 고르기는 수의 크기·후보인지·앞 질문과 겹치는 숫자·같은 자리 숫자·지운 숫자·화면 자리(`question-quality.ts`),
 *   고급 「맞힐 확률 키우기」는 거기에 문제 글에 그대로 나온 수(앞서 물은 수·늘어놓은 남은 후보)를 더한다(`win-chance.ts`)
 * - 차례 지름길: 앞 문제 정답 자리만 보고 「같은 자리」나 일정한 칸만큼 옮긴 자리(「다음」·「바로 앞」·「2칸 뒤」…, 보기 c개면
 *   1~c−1칸)로 찍는다(`SEQUENCE_SHORTCUTS`). 앞 문제 정답 글을 다시 고르거나 빼는 찍기와 두 보기에서 같은 쪽·반대쪽을 고르는
 *   찍기는 시험 도우미 `neighbor-answers-suite.ts`가 센다
 * - 화면 보기 지름길: 수 보기에서 혼자 차례가 어긋난 보기·그 옆 보기, 가장 좁게 붙은 무리(정답 둘레를 채운 값),
 *   같은 간격 사슬의 가운데, k번째로 작은·큰 수(`SCREEN_SHORTCUTS`). 정답만 옮기거나 정답 둘레를 지어 채운 보기를 잡는다
 * - 순위 지름길: 차례 있는 보기(`ordered`)만 모아 가장 작은·큰 값, 가운데, k번째(`RANK_SHORTCUTS`). 오답은 이름 붙은
 *   틀린 셈에서만 나오므로(고정 규칙 1절) 차례 있는 보기는 자리 고르기에서 빼고 이 지름길로만 본다
 * - 화투 같은 달 빼고 고르기: 「같은 달」(다른 보기와 낼 카드 달이 같은 보기, 또는 달이 혼자 다른 보기)로 한 번 빼고, 남은
 *   보기에서 사람이 쓸 만한 겉모습 하나(낼 카드 종류와 그 종류가 아닌 보기, 바닥 카드를 먹는 보기, 먹는 카드 종류와 그 종류를
 *   먹지 않는 보기)로 고른다(`hwatu/learn/strategy-pick.ts` `sameMonthShortcuts`, 44가지, 남기고 뺀 근거는 그 파일 머리 주석). 빼기
 *   재료는 사람이 쓸 만한 겉모습 단서로만 둔다. 모든 낱개로 두 번까지 빼면(약 14,400가지) 사람이 쓰지 않을 조합이 네 문제
 *   묶음을 우연히 다 맞힌다(2026-12-10 HQ가 정함)
 *
 * 시험 자리: 이 파일과 정답 자리 공용 셈은 `option-shortcuts.test.ts`·`answer-slots.test.ts`가 본다. 공용 튜토리얼 단원은
 * `lesson-answer-slots-suite.ts`(`groupFaultsOf`: 자리 고르기·차례·화면 보기·순위 지름길, `orderFlagFaults`)를 게임마다
 * `tutorial-answer-slots.test.ts`로 부르고, 마이티는 `tutorial/lesson-answer-slots.test.ts`, 화투패 익히기는
 * `hwatu/learn/answer-slots.test.ts`, 원카드는 `onecard/tutorial/answer-slots.test.ts`로 부른다. 그 밖의 퀴즈 묶음:
 * 큐브 `quiz-order.test.ts` 둘, 보안·별 따기 배우기 `quiz-slots.test.tsx`, 체스 판 읽기 `reading.test.ts`(`orderFlagFaults`)와
 * 퀸 대 폰·룩 대 폰 `kqkp-quiz.test.ts`·`krkp-quiz.test.ts`(`groupFaultsOf`), 체스 스테일메이트로 비기는 수비
 * `draw-defense-quiz.test.ts`(판 칸 겉모습을 `shortcutTable`에 끼운 `draw-defense-shortcut-suite.ts`, 빼기 두 번까지).
 * 문제를 고르는 도구가 있는 단원은 고르기와 시험이 같은 셈을 쓴다: 체스 전술 더하기 둘째 묶음 `tactics-ideas.test.ts`(둘 수 있는
 * 모든 수의 겉모습을 `shortcutTable`에 끼운 `tactics-ideas-suite.ts` `MOVE_SHORTCUTS`, 빼기 두 번까지, 고르기 도구
 * `tactics-select-suite.ts`)와 기존 전술 여덟 묶음 `tactics-old-sets.test.ts`(같은 표, 기준을 넘는 묶음은 이름 붙은 예외),
 * 고스톱 `strategy-lessons.test.ts`, 고스톱 「폭탄 뒤 더미만 뒤집을까」 `flip-lessons.test.ts`(화투
 * 공용 카드 지름길을 같은 이름·셈으로 뒤집기 보기까지 넓힌 `flip-select-suite.ts` `flipCardShortcuts`와 보기 글
 * `optionShortcutHits` 빼기 두 번까지, 고르기 도구와 같은 셈), 민화투 `yak-lessons.test.ts`·`strategy-lessons.test.ts`·
 * `floor-lessons.test.ts`·`order-lessons.test.ts`·`review-lessons.test.ts`(화투 공용 `groupFaults`, 복기의 해설 평가 읽기는
 * `answerSpreadFaults`·`optionShortcutFaults`·`rankShortcutHits`), 민화투 나누기와 뒤집기·약 알아보기
 * `turn-lessons.test.ts`·`yakname-lessons.test.ts`(`answerSpreadFaults`·`optionShortcutFaults`), 고스톱·민화투 남은 패 세기
 * `count-lessons.test.ts` 둘과 민화투 카드 점수 `points-lessons.test.ts`(`answerSpreadFaults`·`optionShortcutFaults`·
 * `rankShortcutHits`), 숫자야구 `question-lessons.test.ts`(`question-quality.ts` `shortcutChances` 2,755가지)와 「답 두 개 겹쳐
 * 읽기」 `tutorial-answers.test.ts`(개수 보기 묶음의 `rankShortcutHits`), 숫자야구 고급 「맞힐 확률 키우기」
 * `win-lessons.test.ts`(`win-chance.ts` `winShortcutHits`, 문제 글에 나온 수 빼기·고르기를 더한 4,137가지, 같은 표로 중급 두
 * 묶음도 잼, 고르기 `win-select-suite.ts`와 같은 셈), 숫자야구 고급 「평균과 최악」 `worst-lessons.test.ts`(같은 표 4,137가지에
 * 셈 지름길 둘 「평균 남는 후보가 가장 큰 보기」·「답 묶음이 가장 적은 보기」를 더한 4,139가지, 고르기 `worst-select-suite.ts`와
 * 같은 셈), 숫자야구 초급 「0을 쓰는 판과 네 자리」 `tutorial-options.test.ts`(화면 차례의 글 보기 `optionShortcutHits`, 퀴즈
 * 다섯이 기준을 못 지키는 이름 붙은 예외: 가능한 보기 차례 아흔여섯 가지 가운데 가장 덜 맞히는 값 4/5와 공용 셈이 낸 차례의 값이
 * 같은지 본다), 숫자야구 중급 「첫 질문은 무엇이든 같다」 `tutorial-first.test.ts`(화면 차례의 글 보기 `optionShortcutHits`,
 * 퀴즈 둘이 기준을 못 지키는 이름 붙은 예외: 가능한 보기 차례 네 가지 가운데 가장 덜 맞히는 값 1.5/2를 공용 셈 `answerSlotsBest`로
 * 골라 단원 글이 정하고(placed), 그 값이 맞는지 본다),
 * 마이티 초급 「프렌드 고르기」 `tutorial/basics.test.ts`(이 파일의 글 보기 표와 사람이 쓸 만한 카드 단서만 둔 좁은 묶음
 * `tutorial/basics-shortcuts.ts`로 함께 잰다. 퀴즈가 한 칸(답이 늘 기루다 A) 셋뿐이라 둘 다 기준을 넘는 이름 붙은 예외),
 * 바둑 `race-eyes.test.ts`, 오목 금지에서 빠져나오기 `study-escape.test.ts`(판 자리 겉모습 지름길 `omok/point-shortcut-suite.ts`,
 * 빼기 두 번까지. 정답 자리가 여럿이라 이 파일의 빼기·고르기로 `shortcutTable`과 같은 짜임의 표를 짜고, 고른 자리 가운데
 * 정답의 몫으로 센다. 정답이 하나면 `shortcutTable`과 같은 값인지 시험이 본다. 고르기 도구 `escape-select.strength.ts`는 이 표만
 * 세고, 단위 시험은 늘 같은 자리 이름을 고르는 풀이(`sameNameHits`)까지 센다).
 * 앞 정답 글 찍기(`neighborGuessFaults`)는 `lesson-answer-slots-suite.ts`를 부르는 시험 모두와 큐브 `quiz-order.test.ts` 둘·
 * `interact.test.ts`, 체스 `reading.test.ts`(판 읽기 묶음 모두), 바둑 `race-eyes.test.ts`가 보고, 도우미 자신은
 * `neighbor-answers.test.ts`가 본다.
 * 개념 짝은 윷
 * `tutorial-risk.test.ts`처럼 게임마다 둔다
 */

/* ───────────────────────── 찍기 기준 ───────────────────────── */

/** 찍기 기준: 3분의 1 넘게 틀린다(맞힌 수 < 전체 × 2/3). 화투 지름길 기준(`shortcutOk`)과 같은 셈 */
export const guessMissesEnough = (hits: number, total: number) =>
  total - hits > total / 3 + 1e-9;

/* ───────────────────────── 차례 지름길 ───────────────────────── */

/** 차례 지름길을 따지는 가장 작은 묶음(문제 수) */
export const SEQUENCE_MIN_GROUP = 5;

/** 앞 문제의 정답 자리만 보고 이번 자리를 찍는 풀이(이번 문제의 보기 수 안으로, 찍지 않는 문제는 -1) */
export interface SequenceShortcut {
  name: string;
  pick: (prev: number, count: number) => number;
}

/** 일정한 자리 이동 지름길이 보는 가장 먼 칸 수(보기 여섯까지의 모든 이동) */
export const SEQUENCE_MAX_SHIFT = 5;

/**
 * 앞 문제 정답 자리에서 `shift`칸 옮긴 자리(맨 끝을 넘으면 처음으로 돌아 센다). 옮기는 칸 수가 이번 보기 수 이상이면 그 보기
 * 수에서는 따로 있는 이동이 아니라(보기 둘에서 「3칸 뒤」는 「다음」과 같다) 찍지 않는다(-1). 나머지로 돌려 세면 보기 둘·셋이
 * 섞인 묶음에서 ±1~±5칸이 두 보기 수의 모든 이동 조합을 덮어, 아무도 쓰지 않을 풀이가 거의 모든 차례를 맞힌다
 */
const shifted = (shift: number) => (prev: number, count: number) =>
  Math.abs(shift) < count ? (((prev + shift) % count) + count) % count : -1;

const shiftName = (shift: number) =>
  shift === 1
    ? "앞 문제 정답 자리 다음"
    : shift === -1
      ? "앞 문제 정답 자리 바로 앞"
      : `앞 문제 정답 자리에서 ${Math.abs(shift)}칸 ${shift > 0 ? "뒤" : "앞"}`;

/**
 * 차례 지름길: 앞 문제 정답 자리와 같은 자리, 그리고 일정한 칸만큼 옮긴 자리(뒤로·앞으로 1~`SEQUENCE_MAX_SHIFT`칸, 보기
 * c개인 문제에서는 1~c−1칸만). 보기가 셋이면 「바로 앞」은 「2칸 뒤」와 같은 자리지만, 보기 수가 섞인 묶음에서는 달라 둘 다 센다
 */
export const SEQUENCE_SHORTCUTS: readonly SequenceShortcut[] = [
  { name: shiftName(1), pick: shifted(1) },
  {
    name: "앞 문제 정답 자리와 같음",
    pick: (prev, count) => Math.min(prev, count - 1),
  },
  ...Array.from({ length: SEQUENCE_MAX_SHIFT }, (_, k) => k + 1)
    .flatMap((k) => [k, -k])
    .filter((shift) => shift !== 1)
    .map((shift) => ({ name: shiftName(shift), pick: shifted(shift) })),
];

/**
 * 차례 지름길마다 맞힌 수(둘째 문제부터 센다, `total` = 문제 수 − 1). 이 묶음에서 찍는 자리가 모두 같은 지름길(보기가 셋이면
 * 「다음」과 「2칸 앞」)은 앞에 있는 이름 하나로만 센다
 */
export function sequenceHits(
  slots: readonly number[],
  counts: readonly number[],
): { name: string; hits: number; total: number }[] {
  const seen = new Set<string>();
  return SEQUENCE_SHORTCUTS.flatMap((s) => {
    const picks: number[] = [];
    let hits = 0;
    for (let i = 1; i < slots.length; i++) {
      const p = s.pick(slots[i - 1] as number, counts[i] as number);
      picks.push(p);
      if (p === slots[i]) hits++;
    }
    const key = picks.join(",");
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ name: s.name, hits, total: Math.max(0, slots.length - 1) }];
  });
}

/**
 * 가장 센 차례 지름길의 맞힌 수(`sequenceHits`의 가장 큰 `hits`와 같다). 정답 자리를 고를 때 섞기마다 부르므로 이름·배열을
 * 만들지 않고 센다
 */
export function sequenceMaxHits(
  slots: readonly number[],
  counts: readonly number[],
): number {
  let max = 0;
  for (const s of SEQUENCE_SHORTCUTS) {
    let hits = 0;
    for (let i = 1; i < slots.length; i++)
      if (s.pick(slots[i - 1] as number, counts[i] as number) === slots[i])
        hits++;
    if (hits > max) max = hits;
  }
  return max;
}

/** 차례 지름길이 모두 기준을 넘는가(작은 묶음은 따지지 않는다) */
export function sequenceOk(
  slots: readonly number[],
  counts: readonly number[],
): boolean {
  if (slots.length < SEQUENCE_MIN_GROUP) return true;
  return guessMissesEnough(sequenceMaxHits(slots, counts), slots.length - 1);
}

/* ───────────────────────── 화면 보기 지름길 ───────────────────────── */

/**
 * 수를 읽기 좋게 고친 보기 글: 천 단위 쉼표를 빼고, 화면 글의 마이너스 기호(U+2212 「−」, 점수 글 `signed`·`points` 등이 쓴다)를
 * ASCII 「-」로 바꾼다. 범위에 쓰는 「–」(U+2013, 「2006–2011」)는 부호가 아니라 그대로 둔다
 */
const plainNumbers = (text: string) =>
  text.replaceAll(",", "").replaceAll("−", "-");

/**
 * 보기 글 속 수 조각들(`plainNumbers`로 고친 글에서, 글자 그대로). 「3,024개」는 3024 하나, 소수 「2.6%」는 2.6, 부호(+·-·−)는
 * 수에 붙여 「−10점」은 −10, 「+5점」은 5다. 수 보기(`numberLike`)와 보기 속 수 지름길(`factsOf`)이 같은 셈으로 읽는다
 */
const numberPieces = (text: string): string[] =>
  plainNumbers(text).match(/[+-]?\d+(\.\d+)?/g) ?? [];

/** 보기 글 속 첫 수(없으면 null, 읽는 셈은 `numberPieces`) */
export const firstNumberIn = (text: string): number | null => {
  const m = numberPieces(text)[0];
  return m === undefined ? null : Number(m);
};

/**
 * 보기마다 수가 하나씩이고 수를 뺀 나머지 글이 모두 같으면 그 수들(「2점」·「15점」, 「✦130」, 부호까지 수라 「+5점」·「−10점」·
 * 「0점」도). 아니면 null. 「1·2」처럼 수가 둘 이상이거나 글이 다른 보기(「♣8」·「♠5」)는 수 보기가 아니다
 */
export function numberLike(options: readonly string[]): number[] | null {
  if (options.length < 2) return null;
  const parts = options.map((o) => {
    const [m, ...more] = numberPieces(o);
    return m !== undefined && more.length === 0
      ? { n: Number(m), rest: plainNumbers(o).replace(m, "#") }
      : null;
  });
  if (parts.some((p) => p === null)) return null;
  const rest = parts[0]?.rest;
  if (!parts.every((p) => p?.rest === rest)) return null;
  return parts.map((p) => p?.n as number);
}

/** 작은 수부터나 큰 수부터인가 */
export const monotone = (ns: readonly number[]) =>
  ns.every((n, i) => i === 0 || n > (ns[i - 1] as number)) ||
  ns.every((n, i) => i === 0 || n < (ns[i - 1] as number));

/** 수 보기에서 빼면 나머지가 차례가 되는 보기(혼자 차례가 어긋난 보기) */
export function oddOnes(shown: readonly string[]): number[] {
  const ns = numberLike(shown);
  if (!ns || monotone(ns)) return [];
  return ns.flatMap((_, i) =>
    monotone(ns.filter((_, k) => k !== i)) ? [i] : [],
  );
}

/** 혼자 차례가 어긋난 보기의 옆 보기 */
export function oddNeighbors(shown: readonly string[]): number[] {
  const odd = oddOnes(shown);
  return [...new Set(odd.flatMap((i) => [i - 1, i + 1]))].filter(
    (i) => i >= 0 && i < shown.length && !odd.includes(i),
  );
}

/**
 * 수 보기에서 다른 보기와 가장 좁은 간격으로 붙은 무리(정답 둘레 값 고르기). 정답 둘레를 일정한 값으로 채운 보기는 정답과
 * 채운 값이 한 무리로 붙는다. 가장 좁은 간격이 여러 곳이면 그 무리 모두
 */
export function tightCluster(shown: readonly string[]): number[] {
  const ns = numberLike(shown);
  if (!ns || ns.length < 3) return [];
  const sorted = ns.map((n, i) => ({ n, i })).sort((a, b) => a.n - b.n);
  const gaps = sorted
    .slice(1)
    .map((x, k) => x.n - (sorted[k] as { n: number }).n);
  const least = Math.min(...gaps);
  // 가장 좁은 간격이 모든 간격이면(고르게 벌어진 보기) 무리가 없다
  if (gaps.every((g) => g === least)) return [];
  const out = new Set<number>();
  gaps.forEach((g, k) => {
    if (g !== least) return;
    out.add((sorted[k] as { i: number }).i);
    out.add((sorted[k + 1] as { i: number }).i);
  });
  return [...out];
}

/**
 * 수 보기에서 같은 간격으로 이어진 가장 긴 사슬(셋 이상)의 가운데(넷이면 가운데 둘). 정답 위·아래를 같은 간격으로 채운 보기는
 * 정답이 사슬 가운데에 온다
 */
export function chainMiddle(shown: readonly string[]): number[] {
  const ns = numberLike(shown);
  if (!ns || ns.length < 3) return [];
  const sorted = ns.map((n, i) => ({ n, i })).sort((a, b) => a.n - b.n);
  let best: number[] = [];
  for (let s = 0; s < sorted.length - 2; s++) {
    const d =
      (sorted[s + 1] as { n: number }).n - (sorted[s] as { n: number }).n;
    if (d === 0) continue;
    const run = [s, s + 1];
    for (
      let k = s + 2;
      k < sorted.length &&
      (sorted[k] as { n: number }).n - (sorted[k - 1] as { n: number }).n === d;
      k++
    )
      run.push(k);
    if (run.length >= 3 && run.length > best.length) best = run;
  }
  if (best.length === 0) return [];
  const mid = (best.length - 1) / 2;
  return best
    .filter((_, k) => k === Math.floor(mid) || k === Math.ceil(mid))
    .map((k) => (sorted[k] as { i: number }).i);
}

/** 수 보기에서 값이 k번째(0부터)로 작은 것(`big`이면 큰 것) */
function rankPick(shown: readonly string[], k: number, big: boolean): number[] {
  const ns = numberLike(shown);
  if (!ns || k >= ns.length) return [];
  const sorted = [...ns].sort((a, b) => (big ? b - a : a - b));
  return [ns.indexOf(sorted[k] as number)];
}

/** 화면에 보인 문제 하나(보기 글은 화면 차례, `at`은 정답 화면 자리) */
export interface ShownQuiz {
  shown: readonly string[];
  at: number;
}

/** 화면 보기만 보고 고르는 풀이: 고를 수 있는 화면 자리들(여럿이면 1 ÷ 수의 기대값으로 센다) */
export interface ScreenShortcut {
  name: string;
  picks: (shown: readonly string[]) => number[];
}

export const SCREEN_SHORTCUTS: readonly ScreenShortcut[] = [
  { name: "화면에서 차례가 어긋난 보기", picks: oddOnes },
  { name: "차례가 어긋난 보기의 옆 보기", picks: oddNeighbors },
  { name: "정답 둘레 값 고르기(가장 좁게 붙은 무리)", picks: tightCluster },
  { name: "같은 간격 사슬의 가운데", picks: chainMiddle },
  ...[0, 1, 2, 3].flatMap((k) => [
    {
      name: `수 보기에서 ${k + 1}번째로 작은 수`,
      picks: (shown: readonly string[]) => rankPick(shown, k, false),
    },
    {
      name: `수 보기에서 ${k + 1}번째로 큰 수`,
      picks: (shown: readonly string[]) => rankPick(shown, k, true),
    },
  ]),
];

/** 화면 보기 지름길마다 맞힌 수(기대값) */
export function screenShortcutHits(
  quizzes: readonly ShownQuiz[],
): { name: string; hits: number; total: number }[] {
  return SCREEN_SHORTCUTS.map((s) => {
    let hits = 0;
    for (const q of quizzes) {
      const p = s.picks(q.shown);
      if (p.includes(q.at)) hits += 1 / p.length;
    }
    return { name: s.name, hits, total: quizzes.length };
  });
}

/* ───────────────────────── 차례 있는 보기의 순위 지름길 ───────────────────────── */

/** 차례 있는 보기 문제 하나: 정답 순위(원래 차례에서 0부터)와 보기 수 */
export interface RankedQuiz {
  rank: number;
  count: number;
}

/** 순위만 보고 고르는 풀이: 고를 수 있는 순위들(여럿이면 1 ÷ 수의 기대값) */
export interface RankShortcut {
  name: string;
  picks: (count: number) => number[];
}

/**
 * 차례 있는 보기는 화면에서 원래 차례나 거꾸로만 보여, 정답 순위가 한쪽으로 몰리면 「가장 큰 것」·「가운데」로 찍어 맞힌다.
 * 오답은 이름 붙은 틀린 셈에서만 나오므로(고정 규칙 1절) 순위를 고르게 맞출 수 없는 묶음도 있다. 그래도 이 지름길들이 묶음
 * 문제의 3분의 2 넘게 맞히지 못해야 한다
 */
export const RANK_SHORTCUTS: readonly RankShortcut[] = [
  { name: "가장 작은 값", picks: () => [0] },
  { name: "가장 큰 값", picks: (n) => [n - 1] },
  {
    name: "가운데 값",
    picks: (n) => [
      ...new Set([Math.floor((n - 1) / 2), Math.ceil((n - 1) / 2)]),
    ],
  },
  { name: "둘째로 작은 값", picks: (n) => (n >= 3 ? [1] : []) },
  { name: "둘째로 큰 값", picks: (n) => (n >= 3 ? [n - 2] : []) },
  { name: "셋째로 작은 값", picks: (n) => (n >= 4 ? [2] : []) },
  { name: "셋째로 큰 값", picks: (n) => (n >= 4 ? [n - 3] : []) },
];

/** 순위 지름길마다 맞힌 수(기대값) */
export function rankShortcutHits(
  quizzes: readonly RankedQuiz[],
): { name: string; hits: number; total: number }[] {
  return RANK_SHORTCUTS.map((s) => {
    let hits = 0;
    for (const q of quizzes) {
      const p = s.picks(q.count);
      if (p.includes(q.rank)) hits += 1 / p.length;
    }
    return { name: s.name, hits, total: quizzes.length };
  });
}

/* ───────────────────────── 겉모습 값 지름길 틀(게임마다 값을 바꿔 끼운다) ───────────────────────── */

/**
 * 보기 하나의 겉모습 값(`K`마다 수, 그 셈에 값이 없으면 null). 글 보기는 보기 속 수·화면 자리·글자 수, 숫자야구 물을 수
 * 고르기는 수의 크기·후보인지·앞 질문과 겹치는 숫자 등(`baseball/question-quality.ts`)
 */
export type FeatureFacts<K extends string> = Record<K, number | null>;

/** 고르기: 남은 보기에서 고를 보기들(여럿이면 그 가운데 아무거나) */
export type Chooser<F> = (
  left: readonly number[],
  facts: readonly F[],
) => number[];

/** 빼기: 남은 보기에서 뺀 나머지 */
export interface Drop<F> {
  name: string;
  apply(left: readonly number[], facts: readonly F[]): number[];
}

/** 겉모습 값 하나와 그 값이 가장 작은·큰 보기의 이름 */
export interface FeatureDef<K extends string> {
  key: K;
  min: string;
  max: string;
}

/** k번째로 작은·큰 값 고르기 */
export interface KthDef<K extends string> {
  name: string;
  key: K;
  k: number;
  want: "small" | "large";
}

/** 남은 보기 가운데 그 값이 있는(null이 아닌) 것들 */
const valued = <K extends string>(
  key: K,
  left: readonly number[],
  facts: readonly FeatureFacts<K>[],
) => left.filter((i) => (facts[i] as FeatureFacts<K>)[key] !== null);
const featureOf = <K extends string>(key: K, f: FeatureFacts<K>) =>
  f[key] as number;

/*
 * 가장 작은·큰 것과 k번째 고르기는 값이 있는 보기만 본다(값이 null인 보기는 그 셈에서 빠진다).
 * 그 셈으로 고를 수 없으면(값이 있는 보기가 없거나 k번째가 없으면) 풀이는 그래도 답을 내야 하니 남은 보기 아무거나를 고른다
 * (0으로 세면 고를 수 없는 문제를 늘 틀린다고 봐 맞힌 수를 낮게 센다)
 */

/** 남은 보기 가운데 값이 가장 작은(큰) 것들 */
export const extreme =
  <K extends string>(key: K, want: "min" | "max"): Chooser<FeatureFacts<K>> =>
  (left, facts) => {
    const has = valued(key, left, facts);
    if (has.length === 0) return [...left];
    const values = has.map((i) => featureOf(key, facts[i] as FeatureFacts<K>));
    const target = want === "min" ? Math.min(...values) : Math.max(...values);
    return has.filter(
      (i) => featureOf(key, facts[i] as FeatureFacts<K>) === target,
    );
  };

/** 남은 보기를 값 차례로 놓았을 때 k번째와 같은 값인 것들(모자라면 남은 것 아무거나) */
export const kth =
  <K extends string>(
    key: K,
    k: number,
    want: "small" | "large",
  ): Chooser<FeatureFacts<K>> =>
  (left, facts) => {
    const has = valued(key, left, facts);
    if (has.length < k) return [...left];
    const value = (i: number) => featureOf(key, facts[i] as FeatureFacts<K>);
    const sorted = [...has].sort(
      (a, b) => (value(a) - value(b)) * (want === "small" ? 1 : -1),
    );
    const v = value(sorted[k - 1] as number);
    return has.filter((i) => value(i) === v);
  };

/** 빼기: 고른 보기들을 뺀다. 다 빠지거나 고른 것이 없으면 빼지 않는다 */
export const dropOf = <F>(name: string, choose: Chooser<F>): Drop<F> => ({
  name,
  apply(left, facts) {
    const hit = choose(left, facts);
    const rest = left.filter((i) => !hit.includes(i));
    return rest.length > 0 ? rest : [...left];
  },
});

/** 고를 수 있는 보기들 가운데 아무거나 고를 때 정답을 맞힐 확률(고를 것이 없으면 0) */
export const hitChance = (picks: readonly number[], answer: number) =>
  picks.includes(answer) ? 1 / picks.length : 0;

/** 지름길 표: 이름(빼기 차례 → 고르기)과, 문제 하나에서 이름 차례로 맞힐 확률 */
export interface ShortcutTable<F> {
  names: readonly string[];
  chances(facts: readonly F[], answer: number): Float64Array;
}

/**
 * 겉모습 값으로 지름길 표를 만든다. 빼기는 값마다 가장 작은·큰 보기 빼기(+ `drops`), 고르기는 아무거나, 값마다 가장 작은·큰 것,
 * k번째(`kths`, + `picks`). 빼기를 두 번까지(없음, 하나, 서로 다른 둘) 한 뒤 남은 보기에서 고른다
 */
export function shortcutTable<
  K extends string,
  F extends FeatureFacts<K>,
>(spec: {
  features: readonly FeatureDef<K>[];
  kths: readonly KthDef<K>[];
  drops?: readonly Drop<F>[];
  picks?: readonly { name: string; pick: Chooser<F> }[];
}): ShortcutTable<F> {
  const drops: Drop<F>[] = [
    ...spec.features.flatMap((f) => [
      dropOf<F>(`${f.min} 빼기`, extreme(f.key, "min")),
      dropOf<F>(`${f.max} 빼기`, extreme(f.key, "max")),
    ]),
    ...(spec.drops ?? []),
  ];
  const picks: { name: string; pick: Chooser<F> }[] = [
    { name: "아무거나", pick: (left) => [...left] },
    ...spec.features.flatMap((f) => [
      { name: f.min, pick: extreme(f.key, "min") },
      { name: f.max, pick: extreme(f.key, "max") },
    ]),
    ...spec.kths.map((d) => ({
      name: d.name,
      pick: kth(d.key, d.k, d.want),
    })),
    ...(spec.picks ?? []),
  ];
  const chains: Drop<F>[][] = [
    [],
    ...drops.map((d) => [d]),
    ...drops.flatMap((a) => drops.filter((b) => b !== a).map((b) => [a, b])),
  ];
  return {
    names: chains.flatMap((chain) =>
      picks.map((p) => [...chain.map((d) => d.name), p.name].join(" → ")),
    ),
    chances(facts, answer) {
      const all = facts.map((_, i) => i);
      const out = new Float64Array(chains.length * picks.length);
      let at = 0;
      for (const chain of chains) {
        let left: number[] = all;
        for (const d of chain) left = d.apply(left, facts);
        for (const p of picks)
          out[at++] = hitChance(p.pick(left, facts), answer);
      }
      return out;
    },
  };
}

/** 지름길 표로 묶음 문제에서 지름길마다 맞힌 수의 기대값 */
export function tableHits<F>(
  table: ShortcutTable<F>,
  problems: readonly { facts: readonly F[]; answer: number }[],
): Map<string, number> {
  const sums = new Float64Array(table.names.length);
  for (const p of problems) {
    const c = table.chances(p.facts, p.answer);
    for (let i = 0; i < sums.length; i++)
      sums[i] = (sums[i] as number) + (c[i] as number);
  }
  return new Map(table.names.map((n, i) => [n, sums[i] as number]));
}

/* ───────────────────────── 글 보기 지름길 ───────────────────────── */

/** 문제 하나: 화면 차례의 보기와 정답 화면 자리 */
export interface OptionProblem {
  options: readonly string[];
  answer: number;
}

type Key = "num" | "pos" | "len";
interface Facts extends FeatureFacts<Key> {
  text: string;
  /** 보기 속 첫 수(없으면 null, 천 단위 쉼표를 빼고 읽는다) */
  num: number | null;
  pos: number;
  len: number;
}

const factsOf = (options: readonly string[]): Facts[] =>
  options.map((text, pos) => ({
    text,
    num: firstNumberIn(text),
    pos,
    len: [...text].length,
  }));

const FEATURES: readonly FeatureDef<Key>[] = [
  { key: "num", min: "수가 가장 작은 보기", max: "수가 가장 큰 보기" },
  { key: "pos", min: "화면 첫 보기", max: "화면 마지막 보기" },
  { key: "len", min: "가장 짧은 보기", max: "가장 긴 보기" },
];

const KTHS: readonly KthDef<Key>[] = [2, 3].flatMap((k) =>
  (["num", "pos"] as const).flatMap((key) =>
    (["small", "large"] as const).map((want) => ({
      name: `${key} ${k}째로 ${want === "small" ? "작은" : "큰"}`,
      key,
      k,
      want,
    })),
  ),
);

/** 그 글인 보기(남은 보기에 없으면 남은 보기 아무거나, 위와 같다) */
const textIs =
  (text: string): Chooser<Facts> =>
  (left, facts) => {
    const hit = left.filter((i) => (facts[i] as Facts).text === text);
    return hit.length > 0 ? hit : [...left];
  };

/** 「그 글 고르기·빼기」에 쓰는 글: 수가 없는 글 모두와, 묶음에서 둘 이상의 문제에 나오는 글 */
export function shortcutTexts(problems: readonly OptionProblem[]): string[] {
  const seen = new Map<string, number>();
  for (const p of problems)
    for (const o of new Set(p.options)) seen.set(o, (seen.get(o) ?? 0) + 1);
  return [...seen].flatMap(([text, n]) =>
    !/\d/.test(text) || n >= 2 ? [text] : [],
  );
}

/** 묶음 문제들에 나온 보기 글로 지름길 표를 만든다 */
function shortcutsFor(
  problems: readonly OptionProblem[],
): ShortcutTable<Facts> {
  const texts = shortcutTexts(problems);
  return shortcutTable<Key, Facts>({
    features: FEATURES,
    kths: KTHS,
    drops: texts.map((t) => dropOf(`「${t}」 빼기`, textIs(t))),
    picks: [
      ...texts.map((t) => ({ name: `「${t}」 고르기`, pick: textIs(t) })),
      // 화면 보기 지름길(`SCREEN_SHORTCUTS`와 같은 정의): 화면 보기 전체로 셈해, 남은 보기 가운데 그것을 고른다
      ...[
        { name: "화면에서 차례가 어긋난 보기", of: oddOnes },
        { name: "차례가 어긋난 보기의 옆 보기", of: oddNeighbors },
        { name: "정답 둘레 값 고르기(가장 좁게 붙은 무리)", of: tightCluster },
        { name: "같은 간격 사슬의 가운데", of: chainMiddle },
      ].map(({ name, of }) => ({
        name,
        pick: ((left, facts) => {
          const hit = of(facts.map((f) => f.text)).filter((i) =>
            left.includes(i),
          );
          return hit.length > 0 ? hit : [...left];
        }) as Chooser<Facts>,
      })),
    ],
  });
}

/** 묶음 문제에서 지름길마다 맞힌 수의 기대값 */
export function optionShortcutHits(
  problems: readonly OptionProblem[],
): Map<string, number> {
  return tableHits(
    shortcutsFor(problems),
    problems.map((p) => ({ facts: factsOf(p.options), answer: p.answer })),
  );
}

/** 지름길 기준: 어느 지름길도 묶음 문제의 3분의 1 넘게 틀린다(맞힌 수 기대값 < 문제 수 × 2/3) */
export const optionShortcutOk = guessMissesEnough;

/**
 * 정답 쏠림: 묶음에서 한 화면 자리나 한 정답 글이 문제의 반을 넘으면 걸린다(없으면 빈 배열).
 * 문제가 다섯 이상이면 차례 지름길(앞 문제 정답 자리와 같음, 일정한 칸 이동)도 본다.
 * 개념 묶음마다 본다. 지름길 검사와 함께 쓰면 「늘 같은 답」을 문제 고르기 단계에서 미리 막는다
 */
export function answerSpreadFaults(
  problems: readonly OptionProblem[],
): string[] {
  const out: string[] = [];
  const half = problems.length / 2;
  const count = <T>(xs: readonly T[]) => {
    const m = new Map<T, number>();
    for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
    return m;
  };
  for (const [pos, n] of count(problems.map((p) => p.answer)))
    if (n > half) out.push(`화면 ${pos + 1}째 자리 ${n}/${problems.length}`);
  for (const [text, n] of count(
    problems.map((p) => p.options[p.answer] as string),
  ))
    if (n > half) out.push(`정답 「${text}」 ${n}/${problems.length}`);
  if (problems.length >= SEQUENCE_MIN_GROUP)
    for (const h of sequenceHits(
      problems.map((p) => p.answer),
      problems.map((p) => p.options.length),
    ))
      if (!guessMissesEnough(h.hits, h.total))
        out.push(`${h.name} ${h.hits}/${h.total}`);
  return out;
}

/** 묶음에서 기준을 넘는 지름길(없으면 빈 배열) */
export function optionShortcutFaults(
  problems: readonly OptionProblem[],
): string[] {
  const out: string[] = [];
  for (const [name, hits] of optionShortcutHits(problems))
    if (!optionShortcutOk(hits, problems.length))
      out.push(`${name} ${hits.toFixed(2)}/${problems.length}`);
  return out;
}
