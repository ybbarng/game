// 시험 도우미(시험·bench에서만 불러 쓴다): 민화투 「약 막기와 죽은 약」 bench 기록(yak-bench.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 yak-lessons.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다
// (고스톱 strategy-hash-suite.ts와 같은 방식).

/**
 * 결과를 정하는 소스: 민화투 엔진(시험 빼고), 화투 카드, 컴퓨터 판단(중수·고수), 난수, 공용 판정, 화투 공용 전략 셈 둘,
 * 판정(yak-quiz), 굴려 보기·장면 고르기
 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../../packages/minhwatu-engine/src/*.ts",
    "!../../../../../packages/minhwatu-engine/src/*.test.ts",
    "../../../../../packages/hwatu/src/*.ts",
    "!../../../../../packages/hwatu/src/*.test.ts",
    "../../../../../packages/minhwatu-ai/src/bots.ts",
    "../../../../../packages/core/src/rng.ts",
    "../../hwatu/learn/realism.ts",
    "../../hwatu/learn/strategy-pick.ts",
    "../../hwatu/learn/strategy-select-suite.ts",
    "../../tutorial/answer-slots.ts",
    "../../tutorial/option-shortcuts.ts",
    "./yak-quiz.ts",
    "./yak-rollout-suite.ts",
    "./yak-select-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 내용 지문(경로 차례로 경로와 내용을 이어 FNV-1a 32비트 두 벌로 센 16자리) */
export function yakSourceHash(): string {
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
export const yakSourceCount = () => Object.keys(SOURCES).length;
