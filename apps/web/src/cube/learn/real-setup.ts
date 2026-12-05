// 실물 큐브로 따라 하는 사람의 「내 큐브로 같은 상황 만들기」(2026-12-05 처음 온 사람 점검, docs/47 16-78): 시연·해 보기·
// 따라 하기 쪽은 정해 둔 상황에서 시작하는데 실물 큐브로 그 상황을 만들 길이 없었다. 맞춘 큐브에서 칠 수는 쪽 자료의 상황
// 공식(`setup.alg`, judge.ts `stepStart`가 그대로 친다) 그대로이고, 표기를 배우기 전 강은 수마다 말로 쓴다(move-words.ts).
// 무작위로 섞는 쪽(섞기 규칙·묶음 섞기)은 그때그때 상황이 달라 손으로 섞으라고(앞 단계가 맞아 있는 상황이면 거기까지
// 맞추라고) 알린다. 보이는 수로 실제로 그 상황이 되는지는 real-setup.test.ts가 엔진으로 확인한다.
import { moveClause, moveSentence } from "./move-words";
import { algTokens } from "./notation";
import { knowsNotation } from "./notation-taught";
import type { Lesson, LessonStep } from "./types";

export type RealSetup =
  /** 맞춘 큐브 그대로 시작 */
  | { kind: "solved"; lead: string }
  /** 표기로 칠 수 */
  | { kind: "moves"; lead: string; alg: string }
  /** 표기를 배우기 전: 수마다 말로 */
  | { kind: "words"; lead: string; lines: string[] }
  /** 무작위 상황 */
  | { kind: "random"; lead: string };

/** 실물 큐브로 따라 할 쪽(정해 둔 상황에서 큐브를 돌리는 쪽) */
const KINDS: readonly LessonStep["kind"][] = ["demo", "try", "turn"];

const HOLD = "맞춘 큐브를 흰 면이 위, 초록 면이 앞으로 오게 쥐어요.";

export function realSetup(lesson: Lesson, step: LessonStep): RealSetup | null {
  if (!KINDS.includes(step.kind)) return null;
  const rule = step.setup && "rule" in step.setup ? step.setup.rule : null;
  if (step.cases || rule)
    return {
      kind: "random",
      // 섞기 규칙 이름에 random이 든 것(모두 섞음)은 앞 단계가 없다(types.ts SCRAMBLE_RULES)
      lead:
        rule?.includes("random") && !step.cases
          ? "이 쪽은 상황을 그때그때 섞어 만들어요. 내 큐브는 손으로 고루 섞은 뒤 해 보세요."
          : "이 쪽은 상황을 그때그때 섞어 만들어요. 내 큐브는 손으로 섞은 뒤 앞 단계까지 맞추고 해 보세요.",
    };
  if (!step.setup || !("alg" in step.setup))
    return { kind: "solved", lead: `${HOLD} 그대로 시작해요.` };
  const alg = step.setup.alg;
  if (!knowsNotation(lesson.id)) {
    const tokens = algTokens(alg);
    // 면 돌리기가 아닌 수(가운데 층·큐브 돌려 쥐기)는 말로 쓰지 않는다: 그런 쪽은 안내를 두지 않는다
    if (tokens.some((t) => moveClause(t) === null)) return null;
    return {
      kind: "words",
      lead: `${HOLD} 아래 차례대로 돌리면 화면과 같은 상황이 돼요.`,
      lines: tokens.map(moveSentence),
    };
  }
  return {
    kind: "moves",
    lead: `${HOLD} 아래 공식을 차례대로 치면 화면과 같은 상황이 돼요.`,
    alg,
  };
}
