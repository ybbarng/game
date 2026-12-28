// docs/60-curriculum-mighty.md에 적은 규칙 배우기 단원 수와 단원마다의 (설명·퀴즈·미션) 수가 실제 단원과 같은지 본다. 단원을 고치고 문서를
// 그대로 두면 실패한다.
import { expect, it } from "vitest";

import { LESSONS } from "./lessons";

const DOCS = import.meta.glob<string>(
  "../../../../docs/60-curriculum-mighty.md",
  { query: "?raw", import: "default", eager: true },
);
const MAP = import.meta.glob<string>("../../../../docs/map.json", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** 만든 차례 표(docs/60)와 지도 할 일에서 단원을 부르는 이름 */
const NAMED = {
  "입문 10": "room-rules",
  "초급 1": "bid-count",
  "초급 4": "lead-trumps",
  "초급 6": "save-or-spend",
  "중급 4": "friend-who",
  "중급 5": "goal-value",
  "고급 2": "joker-play",
  "고급 3": "no-trump",
  "고급 4": "friend-play",
  "고급 5": "mighty-review",
};

it.each([
  ["docs/60의 만든 차례 표", DOCS, /^\| \d+ \|/],
  ["docs/map.json의 할 일", MAP, /docs\/60-curriculum-mighty\.md 3절/],
])("%s에 적은 단원의 설명·퀴즈 수는 실제와 같다", (_n, files, line) => {
  const text = Object.values(files)
    .join("\n")
    .split("\n")
    .filter((l) => line.test(l))
    .join("\n");
  const said = Object.keys(NAMED).map((name) => {
    const [, explain, quiz] =
      new RegExp(`${name}(?!\\d)[^(,.]{0,60}\\(설명 (\\d+)·퀴즈 (\\d+)`).exec(
        text,
      ) ?? [];
    return [name, Number(explain), Number(quiz)];
  });
  expect(said).toEqual(
    Object.entries(NAMED).map(([name, id]) => {
      const steps = LESSONS.find((l) => l.id === id)?.steps ?? [];
      const of = (kind: string) => steps.filter((s) => s.kind === kind).length;
      return [name, of("explain"), of("quiz")];
    }),
  );
});

it("docs/60의 단원 수와 단원마다의 설명·퀴즈·미션 수는 실제와 같다", () => {
  const counts = LESSONS.map(({ id, steps }) => {
    const of = (kind: string) => steps.filter((s) => s.kind === kind).length;
    const explain = of("explain");
    const quiz = of("quiz");
    return { id, explain, quiz, mission: steps.length - explain - quiz };
  });
  const sum = (of: "explain" | "quiz" | "mission") =>
    counts.reduce((n, c) => n + c[of], 0);
  // 문서 전체가 아니라 그 줄만 견줘 실패 글이 짧다
  const doc = Object.values(DOCS)[0]
    ?.split("\n")
    .find((line) => line.startsWith("지금 있는 규칙 배우기"));
  expect(doc).toContain(
    `${LESSONS.length}단원, 설명 ${sum("explain")}·퀴즈 ${sum("quiz")}·미션 ${sum("mission")}이다`,
  );
  expect(doc).toContain(
    counts
      .map((c) => `\`${c.id}\`(${c.explain}·${c.quiz}·${c.mission})`)
      .join(", "),
  );
});
