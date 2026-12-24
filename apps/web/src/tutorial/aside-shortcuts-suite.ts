/*
 * 시험 도우미: 물음 앞 도움 문장만 보는 풀이. 물음은 앞에서 배운 것을 문장으로 알려 주기도 하는데, 그 문장이 있는지 없는지가 답을
 * 가리키면 표를 보지 않고도 답을 좁힐 수 있다(「도움 문장이 없는 문제만 알 수 없어요」). 판 기록으로 푸는 단원들이 함께 쓴다.
 */
import { STANDARD_SETTING } from "./standard-rules";

/** 단원의 한 단계 가운데 여기서 읽는 것. 게임마다 단계 형식이 달라 이만큼만 본다 */
type AnyStep =
  | { kind: "explain" | "mission" }
  | { kind: "quiz"; question: string; options: string[]; answer: number };

export interface AsideQuiz {
  question: string;
  /** 정답 보기 글 */
  right: string;
  /** 보기 글 모두 */
  options: readonly string[];
}

/** 카드·무늬·사람 이름은 문제마다 다르니 자리로 바꿔, 이름만 다른 문장을 같은 문장으로 본다. 이름을 따라 바뀌는 조사도 지운다 */
const plain = (sentence: string) =>
  sentence
    .replace(/\*\*/g, "")
    .replace(/[♠◆♥♣](10|[2-9JQKA])?/g, "□")
    .replace(/민준|서연|지호|하린/g, "○")
    .replace(/([□○])(이에요|예요|은|는|이|가|을|를|과|와|으로|로)/g, "$1");

/** 물음 앞 도움 문장. 마지막 문장은 물음이라 뺀다 */
export const asidesOf = (question: string): string[] =>
  question
    .split(/(?<=\.) /)
    .slice(0, -1)
    .map(plain);

/** 답의 갈래. 사람·무늬·카드 이름이 답이면 「이름」 하나로 본다(어느 이름인지는 도움 문장으로 알 수 없다) */
export function outcomeOf(right: string): string {
  if (/알 수 없|^확실한 .+ 없어요$/.test(right)) return "모름";
  if (/^(세|네) 사람 모두$/.test(right)) return "모두";
  return /(요|편)$/.test(right) ? right : "이름";
}

/** 설명 쪽 사이에 이어지는 문제를 한 묶음으로 보고, 그 안에서 묻는 꼴이 같은 문제끼리 모은다 */
export function asideGroups<S extends AnyStep>(
  steps: readonly S[],
  kindOf: (step: S) => string | undefined,
): Record<string, AsideQuiz[]> {
  const groups: Record<string, AsideQuiz[]> = {};
  let page = 0;
  for (const [i, step] of steps.entries()) {
    if (step.kind !== "quiz") {
      page = i + 1;
      continue;
    }
    const kind = kindOf(step);
    if (!kind) throw new Error(`묻는 꼴을 모르는 퀴즈: ${i + 1}쪽`);
    const name = `${page}쪽 뒤 ${kind}`;
    groups[name] ??= [];
    groups[name].push({
      question: step.question,
      right: step.options[step.answer] as string,
      options: step.options,
    });
  }
  return groups;
}

const most = (answers: readonly string[]) =>
  Math.max(0, ...answers.map((a) => answers.filter((b) => b === a).length));

/**
 * 도움 문장만 보고 답을 좁힐 수 있는 묶음. 문장마다 있는 문제와 없는 문제로 갈라 한쪽의 답이 한 갈래뿐이면 걸리고, 문장 하나나 보이는
 * 문장 전부로 가른 뒤 가장 잦은 답을 고르는 풀이가 3분의 2 넘게 맞혀도 걸린다. 문장을 보지 않아도 그만큼 맞히면 문장 탓이 아니다.
 * 묶음 모두에 있는 문장과 답이 원래 한 갈래뿐인 묶음은 알려 주는 것이 없다.
 *
 * 문장과 보기를 함께 보는 풀이도 잡는다. 문장이 있는(없는) 문제에서 어떤 보기가 보이면 늘 정답이거나, 늘 오답이면 걸린다.
 * 「늘 오답」은 그 보기가 묶음에서 두 번 이상 정답일 때만 본다. 한 번만 정답인 보기는 어느 문장으로 갈라도 한쪽에서는 늘 오답이다
 */
export function asideShortcutFaults(
  groups: Record<string, readonly AsideQuiz[]>,
): string[] {
  return Object.entries(groups).flatMap(([name, group]) => {
    const quizzes = group.map((q) => ({
      asides: asidesOf(q.question),
      answer: outcomeOf(q.right),
      // 이름은 어느 이름인지 문장이 말하지 않아 갈래로 묶어 보지 않는다
      offered: new Set(q.options.map(outcomeOf).filter((o) => o !== "이름")),
    }));
    const all = quizzes.map((q) => q.answer);
    const optionFaults = (sentence: string) =>
      [true, false].flatMap((shown) => {
        const half = quizzes.filter(
          (q) => q.asides.includes(sentence) === shown,
        );
        const when = `「${sentence}」 문장이 ${shown ? "있고" : "없고"}`;
        return [...new Set(half.flatMap((q) => [...q.offered]))].flatMap(
          (option) => {
            const seen = half.filter((q) => q.offered.has(option));
            const right = seen.filter((q) => q.answer === option).length;
            const often = all.filter((a) => a === option).length > 1;
            const always =
              right === seen.length
                ? "정답"
                : right === 0 && often
                  ? "오답"
                  : null;
            return always
              ? [
                  `${name}: ${when} 「${option}」 보기가 있으면 늘 ${always}(${seen.length}문제)`,
                ]
              : [];
          },
        );
      });
    if (new Set(all).size < 2) return [];
    const limit = Math.max(quizzes.length * (2 / 3), most(all));
    const splitBy = (key: (asides: string[]) => string) => {
      const parts = new Map<string, string[]>();
      for (const q of quizzes) {
        const k = key(q.asides);
        parts.set(k, [...(parts.get(k) ?? []), q.answer]);
      }
      return parts;
    };
    const hits = (parts: Map<string, string[]>) =>
      [...parts.values()].reduce((n, answers) => n + most(answers), 0);
    const faults: string[] = [];
    for (const sentence of new Set(quizzes.flatMap((q) => q.asides))) {
      // 어느 규칙으로 두는 판인지 알리는 문장은 볼 곳을 말하지 않고, 붙일지도 엔진이 정한다(standard-rule-lines.test.ts). 묶음에서 한
      // 문제에만 있으면 되풀이가 없어 단서로 쓸 수 없다. 둘 이상이면 다른 문장과 똑같이 본다
      if (
        sentence === STANDARD_SETTING &&
        quizzes.filter((q) => q.asides.includes(sentence)).length === 1
      )
        continue;
      const parts = splitBy((asides) =>
        asides.includes(sentence) ? "있으면" : "없으면",
      );
      if (parts.size < 2) continue;
      faults.push(...optionFaults(sentence));
      for (const [when, answers] of parts)
        if (new Set(answers).size === 1)
          faults.push(
            `${name}: 「${sentence}」 문장이 ${when} 답이 늘 「${answers[0]}」(${answers.length}문제)`,
          );
      if (hits(parts) > limit)
        faults.push(
          `${name}: 「${sentence}」 문장만 보고 ${hits(parts)}/${quizzes.length}`,
        );
    }
    const whole = splitBy((asides) => asides.join(" "));
    if (hits(whole) > limit)
      faults.push(
        `${name}: 도움 문장 전부를 보고 ${hits(whole)}/${quizzes.length}`,
      );
    return faults;
  });
}
