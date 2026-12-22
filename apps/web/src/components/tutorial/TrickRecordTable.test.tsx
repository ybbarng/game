// 지난 턴 기록 표: 하트의 점수 카드·먹은 사람·넘긴 카드가 보이고, 마이티 표에는 하트 것이 나오지 않는지 본다.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { exampleAt } from "@/hearts/count-lessons";
import { exampleNow } from "@/tutorial/count-lessons";
import type { TrickRecord } from "@/tutorial/trick-record";

import { TrickRecordTable } from "./TrickRecordTable";

const htmlOf = (record: TrickRecord) =>
  renderToStaticMarkup(<TrickRecordTable record={record} />);
const count = (html: string, part: string) => html.split(part).length - 1;

describe("하트 판 기록", () => {
  const { record } = exampleAt(9);
  const html = htmlOf(record);

  it("표와 손·넘긴 카드에 보이는 하트와 ♠Q만 분홍 바탕이다", () => {
    const shown = [
      ...record.tricks.flatMap((t) => t.plays.map((p) => p.card)),
      ...record.hand,
      ...(record.passed ?? []),
    ].filter((c) => c === "SQ" || c.startsWith("H"));
    expect(shown.length).toBeGreaterThan(0);
    expect(count(html, "bg-pink-300")).toBe(shown.length);
  });

  it("끝난 턴마다 먹은 카드 하나를 화면 읽기에 「먹음」으로 알린다", () => {
    const ended = record.tricks.filter((t) => t.winner !== null).length;
    expect(count(html, ">먹음<")).toBe(ended);
    expect(html).not.toContain("이김");
  });

  it("넘긴 방향과 넘긴 카드 줄이 있다", () => {
    expect(html).toContain("오른쪽으로 넘김");
    expect(html).toContain('data-record-cards="넘긴 카드"');
  });
});

describe("마이티 판 기록", () => {
  it("분홍 바탕과 넘긴 카드 줄이 없고, 이긴 카드는 「이김」으로 알린다", () => {
    const html = htmlOf(exampleNow().record);
    expect(html).not.toContain("bg-pink-300");
    expect(html).not.toContain("넘긴 카드");
    expect(html).toContain(">이김<");
  });
});
