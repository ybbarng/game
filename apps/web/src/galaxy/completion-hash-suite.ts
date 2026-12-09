// 시험 도우미(시험·bench에서만 불러 쓴다): 「별자리 완성이 승부」 bench 기록(completion-bench.json)이 기댄 소스의
// 내용 지문. 소스가 바뀌면 기록이 낡았으니, 단위 시험 tutorial-complete.test.ts가 지문을 견주어 bench를 다시
// 돌리라고 실패한다(오목 forbidden-play-hash-suite.ts와 같은 방식).

/**
 * 결과를 정하는 소스: 엔진(시험 도우미 빼고)과 판 자료(사계절 하늘의 별 값·별자리·별 사실), 주사위 해시
 * (윷 엔진 sha256Hex·chainHash), 컴퓨터 판단·두기, 난수, bench 셈
 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/galaxy-engine/src/*.ts",
    "!../../../../packages/galaxy-engine/src/*.test.ts",
    "!../../../../packages/galaxy-engine/src/test-*.ts",
    "../../../../packages/galaxy-engine/src/sky/seasons.json",
    "../../../../packages/yut-engine/src/sha256.ts",
    "../../../../packages/yut-engine/src/chain.ts",
    "../../../../packages/galaxy-ai/src/bots.ts",
    "../../../../packages/galaxy-ai/src/evaluate.ts",
    "../../../../packages/galaxy-ai/src/odds.ts",
    "../../../../packages/galaxy-ai/src/outlook.ts",
    "../../../../packages/galaxy-ai/src/simulate.ts",
    "../../../../packages/core/src/rng.ts",
    "./completion-bench-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 내용 지문(경로 차례로 경로와 내용을 이어 FNV-1a 32비트 두 벌로 센 16자리) */
export function completionSourceHash(): string {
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
export const completionSourceCount = () => Object.keys(SOURCES).length;
