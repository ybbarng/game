// 시험 도우미(시험·bench에서만 불러 쓴다): 「룩 대 폰」 확인 기록(krkp-checked.json)이 기댄 소스의 내용 지문.
// 소스가 바뀌면 기록이 낡았으니, 단위 시험 krkp-lesson.test.ts가 지문을 견주어 bench를 다시 돌리라고 실패한다.

/** 결과를 정하는 소스: 표 만들기(승급 뒤 짧게 읽기 포함), 연습 판정과 수순, 연습 수순·그림 판·문제 판과 판정, 확인 도구 */
const SOURCES: Record<string, string> = import.meta.glob(
  [
    "../../../../packages/chess-ai/src/tablebase.ts",
    "../../../../packages/chess-ai/src/kqkp.ts",
    "../../../../packages/chess-ai/src/krkp.ts",
    "../../../../packages/chess-ai/src/krkp-line.ts",
    "../../../../packages/chess-ai/src/stop-line.ts",
    "./krkp-drills.ts",
    "./krkp-cases.ts",
    "./krkp-check-suite.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 소스 내용 지문(경로 차례로 경로와 내용을 이어 FNV-1a 32비트 두 벌로 센 16자리) */
export function krkpSourceHash(): string {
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
export const krkpSourceCount = () => Object.keys(SOURCES).length;
