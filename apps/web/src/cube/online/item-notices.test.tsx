// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ItemNotices } from "./ItemBar";

afterEach(cleanup);

describe("아이템 대결에서 맞은 방해 알림", () => {
  it("방해를 받으면 앞서 있던 빈 상자에 들어온다", () => {
    const strip = (hit: boolean) => (
      <ItemNotices
        notices={
          hit ? [{ key: "p2-1", item: "fog", by: "p2", blocked: false }] : []
        }
        nameOf={() => "민준"}
        reduced
      />
    );
    const { container, rerender } = render(strip(false));
    const before = container.querySelector("[data-live-box]");
    expect(before?.childNodes).toHaveLength(0);
    rerender(strip(true));
    expect(container.querySelector("[data-live-box]")).toBe(before);
    expect(before?.textContent).toContain("민준");
  });
});
