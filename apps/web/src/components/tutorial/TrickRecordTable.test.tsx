// 지난 턴 기록 표: 하트의 점수 카드·먹은 사람·넘긴 카드가 보이고, 마이티 표에는 하트 것이 나오지 않는지 본다.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { exampleAt } from "@/hearts/count-lessons";
import { exampleNow } from "@/tutorial/count-lessons";
import {
  ENDGAME_EXAMPLES,
  lineRecord,
  openRecord,
} from "@/tutorial/endgame-lessons";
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

describe("모든 손이 보이는 마이티 판", () => {
  const { game, lines, answer } = ENDGAME_EXAMPLES.first;

  it("표 위 글은 항목마다 따로 두고 「·」를 글에 섞지 않는다(줄 끝에 「·」만 남지 않게)", () => {
    const record = openRecord(game);
    const facts = htmlOf(record).split("data-record-facts")[1] ?? "";
    const list = facts.split("</ul>")[0] ?? "";
    expect(count(list, "<li")).toBe(record.facts.length);
    expect(list.replaceAll("content-[&#x27;·&#x27;]", "")).not.toContain("·");
  });

  it("「손」 줄에 다섯 사람의 남은 카드가 모두 있고 「내 손」은 따로 두지 않는다", () => {
    const record = openRecord(game);
    const html = htmlOf(record);
    const row = html.split("data-open-hands")[1]?.split("</tr>")[0] ?? "";
    expect(count(row, "<td")).toBe(5);
    expect(count(row, "rounded")).toBe(record.open?.flat().length);
    expect(html).not.toContain("내 손");
  });

  it("뒤 턴만 보이는 표는 판의 턴 번호로 세고, 손이 비면 「내 손」 줄이 없다", () => {
    const html = htmlOf(lineRecord(game, lines[answer] as string));
    const turns = [...html.matchAll(/<th scope="row"[^>]*>(\d+)</g)];
    expect(turns.map((m) => m[1])).toEqual(["9", "10"]);
    expect(html).not.toContain("내 손");
  });
});
