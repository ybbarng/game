// 시험 도우미(시험·bench에서만 불러 쓴다): 고스톱 「기본 전략」 bench 기록(strategy-bench.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 strategy-lessons.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다
// (은하 completion-hash-suite.ts와 같은 방식).

/**
 * 결과를 정하는 소스: 고스톱 엔진(시험 빼고), 화투 카드, 컴퓨터 판단(중수·고수 수 고르기와 카드 값 어림), 난수,
 * 장면 꼴과 못 본 카드 셈(count-quiz·turn-quiz, 화투 공용 count-core), 판정(strategy-quiz), 굴려 보기·장면 고르기, 공용 판정, 설정 기본값
 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../../packages/gostop-engine/src/*.ts",
    "!../../../../../packages/gostop-engine/src/*.test.ts",
    "../../../../../packages/hwatu/src/*.ts",
    "!../../../../../packages/hwatu/src/*.test.ts",
    "../../../../../packages/gostop-ai/src/bots.ts",
    "../../../../../packages/gostop-ai/src/knowledge.ts",
    "../../../../../packages/core/src/rng.ts",
    "../../hwatu/learn/count-core.ts",
    "../../hwatu/learn/realism.ts",
    "../../hwatu/learn/strategy-pick.ts",
    "../../hwatu/learn/strategy-select-suite.ts",
    "../../tutorial/answer-slots.ts",
    "../../tutorial/option-shortcuts.ts",
    "../settings.ts",
    "./count-quiz.ts",
    "./turn-quiz.ts",
    "./strategy-quiz.ts",
    "./strategy-rollout-suite.ts",
    "./strategy-select-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 내용 지문(경로 차례로 경로와 내용을 이어 FNV-1a 32비트 두 벌로 센 16자리) */
export function strategySourceHash(): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (const path of Object.keys(SOURCES).sort()) {
    const text = `${path}\n${SOURCES[path] ?? ""}`;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 0x01000193) >>> 0;
      b = Math.imul(b ^ c, 0x811c9dc5 | 1) >>> 0;
    }
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

/** 지문에 든 소스 파일 수(경로를 잘못 적으면 줄어든다) */
export const strategySourceCount = () => Object.keys(SOURCES).length;
