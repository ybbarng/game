// 판 위에 뜨는 상자(대화 상자·알림·채팅·행동 패널)에는 긴 이름이 들어도 넘치지 않게 `wrap-anywhere`를 둔다(고정 규칙 3절).
// 낱말 단위 줄바꿈은 `globals.css`의 `body`가 기본으로 주지만(화면 시험 `home.spec.ts`가 본다), 그 기본값(`break-word`)은
// 표·flex 칸을 낱말보다 좁게 줄이지 못한다.
import { describe, expect, it } from "vitest";

import { NOTICE_BOX } from "./components/notice-size";

const sources: Record<string, string> = import.meta.glob(
  ["./**/*.tsx", "!./**/*.test.tsx", "!./cube/**", "!./stardraw/**"],
  { query: "?raw", import: "default", eager: true },
);

/** 화면 틀 안에 그려 틀의 줄바꿈을 이어받는 곳(방 오류 글은 `RoomScreen` 안에 그린다) */
const INHERITS = ["./components/online-room.tsx"];

/** 온라인 연결·섞기 상태 상자가 든 파일과 상자 수 */
const STATUS_FILES = {
  "./components/FairBar.tsx": 2,
  "./components/FairOverlays.tsx": 1,
  "./components/LateKeys.tsx": 1,
  "./components/OnlineAlerts.tsx": 3,
};
/** 그 상자를 알아보는 표시 */
const STATUS_MARK = `(?:data-fair-notice="\\w+"|data-(?:unchecked|folds)-banner|role="status")`;

/** 그 역할을 단 여는 태그 */
const tags = (src: string, roles: string) =>
  tagsWith(src, `role="(?:${roles})"`);

/** 그 속성을 단 여는 태그. 한 줄로 쓴 것과 여러 줄로 쓴 것 모두 찾고, 화살표 함수의 `>`는 태그 끝으로 보지 않는다 */
function tagsWith(src: string, role: string): string[] {
  const oneLine = `<\\w+ (?:=>|[^>\\n])*?${role}(?:=>|[^>\\n])*>`;
  const manyLines = `<\\w+\\n(?:(?!^\\s*>$)[^\\n]*\\n)*?\\s*${role}\\n(?:(?!^\\s*>$)[^\\n]*\\n)*?\\s*>$`;
  return [...src.matchAll(new RegExp(`${oneLine}|${manyLines}`, "gm"))].map(
    (m) => m[0],
  );
}

/** 끊김·늦은 카드 알림은 클래스를 상수(`NOTICE_BOX`)로 함께 쓴다 */
const wraps = (tag: string) =>
  tag.replace("NOTICE_BOX", NOTICE_BOX).includes("wrap-anywhere");

const boxesOf = (files: string[]) =>
  files.flatMap((file) =>
    tags(sources[file] ?? "", "alert|alertdialog|dialog").map((tag) => ({
      file,
      tag,
    })),
  );

describe("여는 태그를 찾는 도우미", () => {
  it("한 줄로 쓴 태그와 여러 줄로 쓴 태그를 모두 찾는다", () => {
    const src = [
      `  <p role="alert" className="text-sm">`,
      `  <button onClick={() => close()} role="alert" className="b">닫기</button>`,
      `  <div`,
      `    onClick={(e) => e.stopPropagation()}`,
      `    role="alert"`,
      `    className="break-keep"`,
      `  >`,
      `  <p role="note" className="c">`,
      `  <div`,
      `    className="d"`,
      `  >`,
    ].join("\n");
    expect(tags(src, "alert")).toEqual([
      `<p role="alert" className="text-sm">`,
      `<button onClick={() => close()} role="alert" className="b">`,
      `<div\n    onClick={(e) => e.stopPropagation()}\n    role="alert"\n    className="break-keep"\n  >`,
    ]);
  });
});

describe("판 위에 뜨는 상자는 긴 이름이 들어도 넘치지 않는다", () => {
  it("알림과 대화 상자마다 wrap-anywhere를 둔다", () => {
    const boxes = boxesOf(
      Object.keys(sources).filter((file) => !INHERITS.includes(file)),
    );
    expect(boxes.length).toBeGreaterThanOrEqual(10);
    expect(boxes.filter((b) => !wraps(b.tag)).map((b) => b.file)).toEqual([]);
  });

  it("예외로 둔 파일에는 스스로 줄바꿈을 두지 않은 상자가 실제로 있다", () => {
    const loose = boxesOf(INHERITS).filter((b) => !wraps(b.tag));
    expect([...new Set(loose.map((b) => b.file))]).toEqual(INHERITS);
  });

  it("온라인 연결·섞기 상태 상자도 같다", () => {
    for (const [file, count] of Object.entries(STATUS_FILES)) {
      const boxes = tagsWith(sources[file] ?? "", STATUS_MARK);
      expect(boxes, file).toHaveLength(count);
      expect(boxes.filter((tag) => !wraps(tag))).toEqual([]);
    }
  });

  it.each([
    [
      "채팅 상자",
      "./components/ChatBox.tsx",
      /return \(\n\s*<div className="([^"]*)"/,
    ],
    [
      "다시 연결하는 중 알림",
      "./components/OnlineAlerts.tsx",
      /function ReconnectingNotice\(\) \{\n\s*return \(\n\s*<div className="([^"]*)"/,
    ],
    [
      "시작 직전에 바뀐 것 알림",
      "./components/LateNotice.tsx",
      /data-late-notice\n\s*className="([^"]*)"/,
    ],
    [
      "행동 패널",
      "./components/panels/common.tsx",
      /<div className="(panel [^"]*)"/,
    ],
    [
      "화투 셋의 판 끝 상자(검증 결과)",
      "./hwatu/components/HwatuTable.tsx",
      /data-hwatu-end\n\s*className="([^"]*)"/,
    ],
    [
      "다시 보기 상황판(해설)",
      "./review/ReplayView.tsx",
      /<aside\n\s*className=\{cn\(\n\s*"([^"]*)"/,
    ],
  ])("뿌리에 줄바꿈을 두는 상자: %s", (_, file, root) => {
    const names = (sources[file] ?? "").match(root)?.[1];
    expect(names).toContain("wrap-anywhere");
  });

  it("패널 안 결과 표는 수 칸을 가르지 않고 이름 칸만 줄을 바꾼다", () => {
    const tables = [
      "./components/panels/OtherPanels.tsx",
      "./hearts/components/HeartsTable.tsx",
      "./onecard/components/OnecardGame.tsx",
      "./hwatu/components/HwatuTotals.tsx",
      "./minhwatu/components/MinhwatuTable.tsx",
      "./nyrongppong/components/NyrongppongGame.tsx",
    ].flatMap((file) =>
      [...(sources[file] ?? "").matchAll(/<table[\s\S]*?<\/table>/g)].map(
        (m) => m[0],
      ),
    );
    expect(tables).toHaveLength(7);
    for (const table of tables) {
      expect(table).toMatch(/^<table[^>]*wrap-normal/);
      expect(table.match(/<td className="[^"]*wrap-anywhere/g)).toHaveLength(1);
    }
  });
});
