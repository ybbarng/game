// @vitest-environment jsdom
// 1초마다 줄어드는 시간을 화면 읽기 도구가 매초 읽지 않는지, 알림 띠는 앞서 있던 상자에 들어오는지
import { HOURLY } from "@game/stardraw-core/testing";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { starOf } from "../sky";
import { DrawnNotice } from "./DrawnNotice";
import { HurryNotice } from "./EntryDeadline";
import { RecordNotice } from "./MyRecords";
import { StarInfo } from "./parts";

afterEach(cleanup);

const box = () => document.querySelector("[data-live-box]");

describe("마감 1분 전 알림", () => {
  it("뜰 때 한 번 알리고, 남은 시간이 줄어도 알림 글은 그대로다", () => {
    const { container, rerender } = render(<HurryNotice left={61} />);
    const before = box();
    expect(before?.childNodes).toHaveLength(0);
    rerender(<HurryNotice left={60} />);
    expect(box()).toBe(before);
    const said = before?.firstChild;
    expect(said?.textContent).toBe(
      "곧 예측을 마감합니다. 예측 접수에 시간이 걸리니 서둘러 주세요.",
    );
    rerender(<HurryNotice left={42} />);
    expect(before?.firstChild).toBe(said);
    const shown = container.querySelector("[data-hurry]");
    expect(shown?.textContent).toContain("마감까지 0:42");
    expect(shown?.closest("[aria-live], [role='status']")).toBeNull();
  });
});

describe("관측 결과가 나왔다는 띠", () => {
  it("알릴 회차가 생기면 앞서 있던 빈 상자에 들어온다", () => {
    // 일정을 아직 받지 못한 첫 화면에도 상자가 있다
    const strip = (rounds: number[]) => (
      <DrawnNotice
        rounds={rounds}
        schedule={rounds.length > 0 ? HOURLY : undefined}
        onDraw={() => {}}
        onClose={() => {}}
      />
    );
    const { rerender } = render(strip([]));
    const before = box();
    expect(before?.childNodes).toHaveLength(0);
    rerender(strip([3, 5]));
    expect(box()).toBe(before);
    expect(before?.textContent).toContain(
      "예측한 2개 회차의 관측 결과가 나왔습니다.",
    );
  });
});

describe("새 기념 서류 띠", () => {
  it("받은 것이 생기면 앞서 있던 빈 상자에 들어온다", () => {
    const strip = (count: number) => (
      <RecordNotice count={count} onOpen={() => {}} onClose={() => {}} />
    );
    const { rerender } = render(strip(0));
    const before = box();
    expect(before?.childNodes).toHaveLength(0);
    rerender(strip(1));
    expect(box()).toBe(before);
    expect(before?.textContent).toContain("새 기념 서류가 도착했습니다.");
  });
});

describe("누른 별의 설명", () => {
  it("별을 누르면 앞서 있던 빈 상자에 들어오고, 다른 별이면 별의 글만 바뀐다", () => {
    const info = (n: number | null) => <StarInfo n={n} onClose={() => {}} />;
    const { rerender } = render(info(null));
    const before = box();
    expect(before?.childNodes).toHaveLength(0);
    rerender(info(7));
    expect(box()).toBe(before);
    // 바뀐 조각만 읽는 상자에서, 새로 들어온 글이 무엇인지 본다
    expect(before?.getAttribute("aria-atomic")).toBe("false");
    const seen = new MutationObserver(() => {});
    seen.observe(before as Element, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    rerender(info(1));
    const said = seen
      .takeRecords()
      .flatMap((r) =>
        r.type === "characterData" ? [r.target] : [...r.addedNodes],
      )
      .map((node) => node.textContent);
    expect(said).toContain(starOf(1).ko);
    expect(said.join(" ")).not.toContain("별 이야기에서 더 보기");
  });
});
