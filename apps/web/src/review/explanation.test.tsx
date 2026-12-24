// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NextMove } from "./ReplayView";
import type { StepReview } from "./step-review";

const review = (situation: string[], reasons: string[]): StepReview => ({
  commentary: { situation, verdict: "good", reasons },
});
const FULL = review(["2/13턴"], ["계산상 가장 좋은 카드예요."]);
/** 「다음 판」을 누른 걸음처럼 할 말이 없는 해설 */
const EMPTY = review([], []);
const WAITING = "해설을 계산하는 중…";

describe("상황판의 다음 수와 해설(NextMove)", () => {
  let height = 0;
  beforeEach(() => {
    // jsdom은 배치를 하지 않아 높이를 넣어 준다
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
      () => height,
    );
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  function open(first: StepReview | null, compact = false) {
    const draw = (review: StepReview | null, last = false) => (
      <NextMove
        move={last ? null : { who: "민준", actual: "♠2" }}
        expert={undefined}
        review={review}
        compact={compact}
      />
    );
    const view = render(draw(first));
    const box = () => view.container.firstElementChild as HTMLElement;
    return {
      show: (next: StepReview | null) => view.rerender(draw(next)),
      /** 둘 수가 없는 마지막 걸음 */
      showLast: () => view.rerender(draw(null, true)),
      text: () => box().textContent,
      kept: () => box().style.minHeight,
      details: () => box().querySelector("details") as HTMLDetailsElement,
    };
  }

  function unfold(details: HTMLDetailsElement) {
    act(() => {
      details.open = true;
      details.dispatchEvent(new Event("toggle"));
    });
  }

  it("셈하는 동안 앞 해설의 높이를 지키고, 새 해설이 뜨면 풀어 준다", () => {
    height = 118;
    const view = open(FULL);
    view.show(null);
    expect(view.kept()).toBe("118px");
    view.show(FULL);
    expect(view.kept()).toBe("");
  });

  it("해설이 없는 걸음을 지나도 앞 해설의 높이를 지킨다", () => {
    height = 118;
    const view = open(FULL);
    height = 40;
    view.show(EMPTY);
    expect(view.kept()).toBe("118px");
    view.show(null);
    expect(view.kept()).toBe("118px");
  });

  it("셈하지 못한 걸음은 계산하는 중이라고 하지 않는다", () => {
    const view = open(null);
    expect(view.text()).toContain(WAITING);
    view.show({ commentary: null });
    expect(view.text()).not.toContain(WAITING);
  });

  it("휴대폰에서 펼친 근거는 다음 걸음에서도 펼쳐져 있고, 펼친 높이를 지킨다", () => {
    height = 36;
    const view = open(FULL, true);
    expect(view.details().open).toBe(false);
    height = 140;
    unfold(view.details());
    view.show(null);
    expect(view.kept()).toBe("140px");
    view.show(FULL);
    expect(view.details().open).toBe(true);
  });

  it("휴대폰에서 접어 둘 근거가 없으면 펴는 단추 없이 한 줄만 보인다", () => {
    const view = open(
      {
        commentary: { situation: ["공약 단계"], verdict: null, reasons: [] },
      },
      true,
    );
    expect(view.text()).toContain("공약 단계");
    expect(view.details()).toBeNull();
  });

  it("마지막 걸음을 다녀와도 높이와 펼침을 기억한다", () => {
    height = 140;
    const view = open(FULL, true);
    unfold(view.details());
    view.showLast();
    view.show(null);
    expect(view.kept()).toBe("140px");
    view.show(FULL);
    expect(view.details().open).toBe(true);
  });
});
