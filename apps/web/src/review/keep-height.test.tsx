// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { KeepHeight } from "./ReplayView";

describe("상황판 해설 칸의 높이(KeepHeight)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("셈하는 동안 앞 해설의 높이를 지키고, 새 해설이 뜨면 풀어 준다", () => {
    // jsdom은 배치를 하지 않아 높이를 넣어 준다
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(118);
    const view = render(<KeepHeight busy={false}>긴 해설</KeepHeight>);
    const box = view.container.firstElementChild as HTMLElement;
    view.rerender(<KeepHeight busy>해설을 계산하는 중…</KeepHeight>);
    expect(box.style.minHeight).toBe("118px");
    view.rerender(<KeepHeight busy={false}>짧은 해설</KeepHeight>);
    expect(box.style.minHeight).toBe("");
  });
});
