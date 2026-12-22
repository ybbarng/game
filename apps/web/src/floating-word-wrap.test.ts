// 판 위에 뜨는 상자(대화 상자·알림·채팅)의 글은 낱말 단위로 줄이 바뀐다(고정 규칙 3절). 화면 틀(`RoomScreen` 등) 밖에 떠서
// 틀의 `break-keep`을 이어받지 못하므로 상자마다 `break-keep`과 `wrap-anywhere`를 함께 둔다.
import { describe, expect, it } from "vitest";

const sources: Record<string, string> = import.meta.glob(
  ["./**/*.tsx", "!./**/*.test.tsx", "!./cube/**", "!./stardraw/**"],
  { query: "?raw", import: "default", eager: true },
);

/** 화면 틀 안에 그려 틀의 줄바꿈을 이어받는 곳 */
const INHERITS = ["./components/online-room.tsx"];

/** 상태를 알리는 상자(`role="status"`) 가운데 판 위에 뜨는 것이 든 파일 */
const STATUS_FILES = [
  "./components/FairBar.tsx",
  "./components/FairOverlays.tsx",
  "./components/OnlineAlerts.tsx",
];

/** 그 역할을 단 여는 태그(화살표 함수의 `>`를 태그 끝으로 보지 않게 줄 끝의 `>`까지 읽는다) */
function tags(src: string, roles: string): string[] {
  return [
    ...src.matchAll(
      new RegExp(
        `<\\w+\\n(?:(?!^\\s*>$)[^\\n]*\\n)*?\\s*role="(?:${roles})"\\n(?:(?!^\\s*>$)[^\\n]*\\n)*?\\s*>$`,
        "gm",
      ),
    ),
  ].map((m) => m[0]);
}

const keeps = (tag: string) =>
  tag.includes("break-keep") && tag.includes("wrap-anywhere");

describe("판 위에 뜨는 상자의 글은 낱말 단위로 줄이 바뀐다", () => {
  it("알림과 대화 상자마다 break-keep과 wrap-anywhere를 함께 둔다", () => {
    const boxes = Object.entries(sources)
      .filter(([file]) => !INHERITS.includes(file))
      .flatMap(([file, src]) =>
        tags(src, "alert|alertdialog|dialog").map((tag) => ({ file, tag })),
      );
    expect(boxes.length).toBeGreaterThanOrEqual(10);
    expect(boxes.filter((b) => !keeps(b.tag)).map((b) => b.file)).toEqual([]);
  });

  it("온라인 연결·섞기 상태 상자도 같다", () => {
    const boxes = STATUS_FILES.flatMap((file) =>
      tags(sources[file] ?? "", "status")
        // 위 상태 막대의 한 낱말짜리 꼬리표
        .filter((tag) => !tag.includes("data-shuffling"))
        .map((tag) => ({ file, tag })),
    );
    expect(boxes).toHaveLength(4);
    expect(boxes.filter((b) => !keeps(b.tag)).map((b) => b.file)).toEqual([]);
  });

  it("채팅 상자는 뿌리에 둔다", () => {
    const root = (sources["./components/ChatBox.tsx"] ?? "").match(
      /return \(\n\s*<div className="([^"]*)"/,
    )?.[1];
    expect(root).toContain("break-keep");
    expect(root).toContain("wrap-anywhere");
  });
});
