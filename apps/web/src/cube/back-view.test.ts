import { describe, expect, it } from "vitest";

import {
  backViewFor,
  backViewText,
  lessonBackView,
  MIRROR_MIN_WIDTH,
  MIRROR_VIEW_MIN_WIDTH,
  mirrorFits,
} from "./back-view";
import { COURSES } from "./learn";
import { DEFAULT_SETTINGS } from "./settings";

describe("뒷면 보기 고르기", () => {
  it("3D를 못 그리면 거울 없이(큐브 그림 둘이 여섯 면을 보인다)", () => {
    for (const s of ["mirror", "off"] as const)
      expect(backViewFor(s, 800, false)).toBe("off");
  });

  it("거울인데 자리가 좁으면 끔, 넓거나 아직 안 쟀으면 거울", () => {
    expect(backViewFor("mirror", MIRROR_MIN_WIDTH - 1, true)).toBe("off");
    expect(backViewFor("mirror", MIRROR_MIN_WIDTH, true)).toBe("mirror");
    expect(backViewFor("mirror", null, true)).toBe("mirror");
    expect(backViewFor("off", 800, true)).toBe("off");
  });

  it("보기만 하는 큐브(모양 만들기 목표)는 더 좁은 자리에도 거울을 단다", () => {
    const w = MIRROR_VIEW_MIN_WIDTH;
    expect(w).toBeLessThan(MIRROR_MIN_WIDTH);
    expect(backViewFor("mirror", w, true)).toBe("off");
    expect(backViewFor("mirror", w, true, w)).toBe("mirror");
    expect(backViewFor("mirror", w - 1, true, w)).toBe("off");
    expect(backViewFor("off", 800, true, w)).toBe("off");
  });

  it("거울 판이 들어가는지는 폭을 잰 뒤에만 안다. 3D를 못 그리면 바로 없다고 안다", () => {
    expect(mirrorFits(null, true)).toBeNull();
    expect(mirrorFits(MIRROR_MIN_WIDTH - 1, true)).toBe(false);
    expect(mirrorFits(MIRROR_MIN_WIDTH, true)).toBe(true);
    expect(mirrorFits(null, false)).toBe(false);
    expect(mirrorFits(800, false)).toBe(false);
  });

  it("강 안 큐브는 설정이 거울이고 해 보기 「거울」 스위치가 켜졌을 때만 거울", () => {
    expect(lessonBackView({ backView: "mirror", backViewShown: true })).toBe(
      "mirror",
    );
    expect(lessonBackView({ backView: "mirror", backViewShown: false })).toBe(
      "off",
    );
    expect(lessonBackView({ backView: "off", backViewShown: true })).toBe(
      "off",
    );
    expect(lessonBackView(DEFAULT_SETTINGS)).toBe("mirror");
  });
});

describe("배우기 글의 낱말", () => {
  it("거울이면 그대로, 껐으면 거울을 가리키는 말을 둘러보기로", () => {
    const pick = "뒤쪽은 끌어서 둘러보거나 거울에서 눌러요.";
    expect(backViewText(pick, "mirror")).toBe(pick);
    expect(backViewText(pick, "off")).toBe("뒤쪽은 끌어서 둘러보고 눌러요.");
    // 거울 판을 처음 알리는 1강 3쪽(2026-12-05)
    expect(
      backViewText(
        "뒤쪽은 큐브를 끌어 둘러보거나, 큐브 둘레의 거울 판에서 눌러요. 거울 판은 큐브의 뒤쪽·아래쪽·왼쪽을 비춰 보여 줘요. 다음.",
        "off",
      ),
    ).toBe("뒤쪽은 큐브를 끌어 둘러보고 눌러요. 다음.");
    expect(
      backViewText("아래쪽은 끌어서 둘러보거나 거울 판에서 눌러요.", "off"),
    ).toBe("아래쪽은 끌어서 둘러보고 눌러요.");
    expect(backViewText("모두 찾아 눌러 보세요(뒤쪽은 거울에서).", "off")).toBe(
      "모두 찾아 눌러 보세요(뒤쪽은 끌어서 둘러보고).",
    );
    expect(backViewText("눌러 보세요(거울에서도 돼요).", "off")).toBe(
      "눌러 보세요(끌어서 둘러봐도 돼요).",
    );
  });

  it("배우기 글에 펼친 그림이 남지 않고, 껐을 때 거울도 남지 않는다", () => {
    for (const lesson of COURSES.flatMap((c) => c.lessons))
      for (const step of lesson.steps) {
        if (!("body" in step) || typeof step.body !== "string") continue;
        expect(step.body).not.toMatch(/펼친 그림|전개도/);
        if (step.kind === "find")
          expect(backViewText(step.body, "off")).not.toMatch(/거울/);
      }
  });
});
