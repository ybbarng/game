// 시험 도우미(시험·bench에서만 불러 쓴다): 수상전 응용 넓혀 읽기 기록(race-apply-widened.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 race-apply.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다.
// 파일 자신은 glob에 잡히지 않아(불러오는 파일은 빠진다) 넓혀 읽기 파일과 따로 둔다.

/** 결과를 정하는 소스: 엔진 판·수상전 읽기, 판정, 넓혀 읽기 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/baduk-engine/src/board.ts",
    "../../../../packages/baduk-engine/src/puzzle.ts",
    "./study.ts",
    "./race-apply-widen-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 내용 지문(경로 차례로 경로와 내용을 이어 FNV-1a 32비트 두 벌로 센 16자리) */
export function widenSourceHash(): string {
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
export const widenSourceCount = () => Object.keys(SOURCES).length;
