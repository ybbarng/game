import type { Locator, Page } from "@playwright/test";
import { COURSE_LINES } from "../src/cube/nav/course-lines";
import { ONLY_DESKTOP } from "./projects";
import { expect, realFrames, test } from "./test";
import { lineSlack, renderedLines, renderedLinesAll } from "./word-wrap";

/** 강의 하나의 강 id */
function lessonIds(courseId: string): string[] {
  const course = COURSE_LINES.find((c) => c.id === courseId);
  if (!course) throw new Error(`없는 강의: ${courseId}`);
  return course.lessons.map((l) => l.id);
}

/** 강의 하나의 강 수(카드 진도 「마친 강/강 수」의 뒤쪽) */
const lessonCount = (courseId: string) => lessonIds(courseId).length;

/**
 * 해법 배우기(/cube/methods)의 해법 카드와 지도(docs/47 16-30). 첫 모습은 해법 카드 세로, 「전체 보기」는 지도,
 * 카드를 누르면 해법 화면. 여러 해법 고르기, 진도 밝기, 같은 단계·「나」 표시 없음, 큰 큐브 「3×3 맞추기」 펼치기,
 * 휴대폰 폭 줄바꿈.
 */

/** 이 기기의 배우기 진행(초보자 아래 두 층까지 끝냄, 노란 십자는 하는 중, 2단계 OLL·CFOP 십자·루 첫 블록 끝냄) */
async function withProgress(page: Page) {
  const done = { passed: [], done: true };
  const progress = {
    lessons: {
      "333-start": done,
      "333-piece-moves": done,
      "333-notation": done,
      "333-safe-turns": done,
      "333-white-cross": done,
      "333-first-corners-up": done,
      "333-second-layer": done,
      "333-ll-cross": { passed: [1], done: false },
      // 2단계 OLL 두 걸음(노란 십자·노란 면, docs/47 16-41)
      "333-2look-cross": done,
      "333-2look-face": done,
      "cfop-cross": done,
      "roux-fb": done,
    },
  };
  await page.addInitScript((value) => {
    localStorage.setItem("cube.learn.v1", value);
  }, JSON.stringify(progress));
}

const cardIds = (page: Page) =>
  page
    .locator("[data-card]")
    .evaluateAll((els) => els.map((el) => el.getAttribute("data-card")));

test("해법 배우기 첫 모습: 해법 카드가 초보자 → 고급 차례로 세로, CFOP 띠는 큰 단계(다 섞임 + 십자·F2L·OLL·PLL)", async ({
  page,
}) => {
  await page.goto("/cube/methods");
  await expect(page.locator('[data-method-cards="3"]')).toBeVisible();
  expect(await cardIds(page)).toEqual([
    "beginner",
    "beginner-twist-first",
    // 지도에서만 접어 두고 카드 목록에는 보통 카드(docs/56 3-1)
    "one-alg",
    "two-look",
    "cfop",
    "roux",
    "zz",
    "petrus",
    // 2026-12-02 COLL 강이 생겨 보통 카드(지도에서는 접어 둔다, docs/47 16-60)
    "zz-coll",
    // 2026-12-03 ZBLL 강이 생겨 보통 카드(지도에서는 접어 둔다, docs/47 16-68)
    "zz-zbll",
    // 2026-12-03 1LLL 강이 생겨 보통 카드(지도에서는 접어 둔다, docs/47 16-73)
    "cfop-1lll",
    // 강의를 이어 2026-12-03부터 카드 목록에 기본으로(지도에서는 접음, docs/47 16-59)
    "corners-first",
  ]);
  // 처음 맞추기(코너 방향 먼저) 카드에는 둘째 이름 「신광사 해법」, CFOP 카드에는 「프리드리히 해법」이 함께 보이고,
  // 다른 카드에는 둘째 이름이 없다(2026-11-27·11-28. 2단계 OLL·PLL은 2026-11-29 사용자 확정으로 둘째 이름 없음)
  await expect(page.locator("[data-card] [data-method-alias]")).toHaveCount(2);
  await expect(page.locator('[data-card="beginner"]')).toContainText(
    "처음 맞추기",
  );
  await expect(
    page.locator('[data-card="beginner-twist-first"] [data-method-alias]'),
  ).toHaveText("신광사 해법");
  await expect(page.locator('[data-card="two-look"]')).toContainText(
    "2단계 OLL·PLL",
  );
  await expect(
    page.locator('[data-card="cfop"] [data-method-alias]'),
  ).toHaveText("프리드리히 해법");
  const cfop = page.locator('[data-card="cfop"]');
  await expect(cfop.locator("[data-strip-node]")).toHaveCount(5);
  await expect(cfop.locator('[data-strip-node="pair-1"]')).toHaveCount(0);
  await expect(cfop.locator("[data-card-total]")).toHaveText(
    "공식 119개 · 평균 55번 돌림",
  );
  expect(
    await cfop
      .locator("[data-strip-node]")
      .evaluateAll((els) =>
        els.map((el) => el.getAttribute("data-strip-node")),
      ),
  ).toEqual(["scrambled", "cross", "f2l", "oll", "solved"]);
  // 2단계 OLL·PLL은 OLL 둘·PLL 둘이 띠에 보인다
  expect(
    await page
      .locator('[data-card="two-look"] [data-strip-name]')
      .allInnerTexts(),
  ).toEqual([
    "다 섞임",
    // 아래 두 층은 CFOP와 같은 십자 → F2L(docs/47 16-86)
    "흰 십자",
    "아래 두 층",
    "노란 십자",
    "노란 면",
    "코너 자리",
    "다 맞음",
  ]);
  // 해법이 아닌 「3×3 십자와 F2L」 강의 카드는 3×3 큰 길 차례대로 2단계 OLL·PLL 카드 바로 앞(docs/47 16-86)
  const allCards = await page
    .locator("[data-card], [data-card-course]")
    .evaluateAll((els) =>
      els.map(
        (el) =>
          el.getAttribute("data-card") ??
          `강의 ${el.getAttribute("data-card-course")}`,
      ),
    );
  expect(allCards.slice(2, 5)).toEqual([
    "one-alg",
    "강의 333-cross-f2l",
    "two-look",
  ]);
  const crossF2l = page.locator('[data-card-course="333-cross-f2l"]');
  await expect(crossF2l).toContainText("3×3 십자와 F2L");
  await expect(crossF2l.locator("[data-card-progress]")).toHaveText(
    `0/${lessonCount("333-cross-f2l")}강`,
  );
  // 시안 고르기 단추·견본 기록은 없다
  await expect(page.getByRole("button", { name: "견본 기록" })).toHaveCount(0);
  // 강의 목록은 따로 없고(2026-11-29 사용자), 진도 숫자는 카드에 값만(마친 강 / 강 수), 지도 자료가 없는 블라인드는
  // 띠 없는 카드로 해법 카드 다음에
  await expect(page.locator("[data-course]")).toHaveCount(0);
  await expect(page.locator("[data-lesson]")).toHaveCount(0);
  // 십자·F2L 강은 3×3 십자와 F2L 강의에 있어 세지 않는다(docs/47 16-86). 같은 강의의 1LLL 강은 1LLL 카드가 센다
  const cfopLessons = lessonIds("cfop").filter(
    (id) => !id.startsWith("cfop-1lll-"),
  );
  await expect(cfop.locator("[data-card-progress]")).toHaveText(
    `0/${cfopLessons.length}강`,
  );
  // 아직 한 강도 열지 않았으면 어느 해법부터 할지 한 줄(2026-12-05 처음 온 사람 점검)
  await expect(page.locator("[data-learn-start]")).toHaveText(
    "큐브를 처음 맞춰 본다면 처음 맞추기부터 해요.",
  );
  const bld = page.locator('[data-card-course="bld-op"]');
  await expect(bld).toContainText("블라인드(올드 포흐만)");
  await expect(bld.locator("[data-card-progress]")).toHaveText(
    `0/${lessonCount("bld-op")}강`,
  );
  await expect(bld.locator("[data-card-strip]")).toHaveCount(0);
  // 3×3 카드에는 접은 해법이 없다(2026-12-03 마지막 접은 해법 CFOP(1LLL)에 강이 생겨 보통 카드, docs/47 16-73).
  // 그래서 카드 목록의 「다른 해법」 단추도 없다
  await expect(page.locator("[data-more-methods]")).toHaveCount(0);
  await expect(page.locator('[data-card="cfop-1lll"]')).toBeVisible();

  // 전체 보기(지도)의 「다른 해법」도 같은 펴고 접는 단추: 펼치면 칩 줄에 접어 둔 해법 칩
  await page.goto("/cube/methods?view=map");
  const mapMore = page.getByRole("button", { name: "다른 해법" });
  await expect(mapMore).toHaveAttribute("aria-expanded", "false");
  const chips = page.locator(
    `[id="${await mapMore.getAttribute("aria-controls")}"]`,
  );
  await expect(chips).toHaveAttribute("data-map-methods", "");
  const before = await chips.locator("button").count();
  // 「공식 하나로 맞추기」는 지도에서는 접어 두고 「다른 해법」을 펼칠 때 칩이 생긴다(카드 목록에는 보통 카드, docs/56 3-1)
  // 「코너 먼저」도 같다(docs/47 16-59)
  await expect(chips.locator('[data-method="one-alg"]')).toHaveCount(0);
  await expect(chips.locator('[data-method="corners-first"]')).toHaveCount(0);
  await mapMore.click();
  await expect(mapMore).toHaveAttribute("aria-expanded", "true");
  await expect
    .poll(() => chips.locator("button").count())
    .toBeGreaterThan(before);
  await expect(chips.locator('[data-method="one-alg"]')).toBeVisible();
  await expect(chips.locator('[data-method="corners-first"]')).toBeVisible();
});

test("해법 카드를 누르면 해법 화면에서 세부 걸음과 그 해법의 강의를 보고, 단원 없는 걸음은 누를 수 없고, ← 해법 목록으로 돌아온다", async ({
  page,
}) => {
  await page.goto("/cube/methods");
  await page.locator('[data-card="cfop"]').click();
  await expect(page).toHaveURL(/\/cube\/methods\/cfop$/);
  const screen = page.locator('[data-method-screen="cfop"]');
  await expect(screen.locator("h2 [data-method-alias]")).toHaveText(
    "프리드리히 해법",
  );
  // 짝 넷을 넣는 F2L은 한 걸음(같은 일을 되풀이하는 걸음은 하나로)
  expect(
    await screen
      .locator("li [data-edge]")
      .evaluateAll((els) => els.map((el) => el.getAttribute("data-edge"))),
  ).toEqual(["cross", "f2l", "oll", "pll"]);
  // 강의에 딸린 것: 먼저 배우면 좋아요, 연습 칩
  await expect(screen.locator("[data-course-requires]")).toHaveAttribute(
    "data-course-requires",
    "333-2look",
  );
  await expect(
    screen.locator(
      '[data-course-practice="cfop"] [data-practice="practice"][href="/cube/train?set=f2l"]',
    ),
  ).toHaveCount(1);
  await screen.locator("[data-method-back]").click();
  await expect(page).toHaveURL(/\/cube\/methods\?n=3$/);
  await expect(page.locator('[data-card="cfop"]')).toBeVisible();
  // 코너 방향 먼저(신광사 해법)의 일곱 걸음은 그 줄의 강으로 간다(docs/47 16-33·16-42). 머리에는 두 이름이 함께 보인다
  await page.goto("/cube/methods/beginner-twist-first");
  await expect(page.locator("[data-method-screen] h2")).toContainText(
    "처음 맞추기(코너 방향 먼저)",
  );
  await expect(
    page.locator("[data-method-screen] h2 [data-method-alias]"),
  ).toHaveText("신광사 해법");
  for (const [edge, lesson] of [
    ["twist-first-cross", "333-tf-cross"],
    ["twist-first-corners", "333-tf-corners"],
    ["twist-first-second", "333-tf-second"],
    ["twist-first-eo", "333-tf-eo"],
    ["twist-first-ep", "333-tf-ep"],
    ["twist-first-place", "333-tf-place"],
  ])
    await expect(
      page.locator(`[data-step-group="${edge}"] [data-lesson]`),
    ).toHaveAttribute("href", `/cube/learn/${lesson}`);
  // 페트루스 F2L 마무리는 그 강으로(2026-12-02), 강이 없는 걸음(ZZ(ZBLL)의 ZBLL)은 누를 강이 없다
  await page.goto("/cube/methods/petrus");
  await expect(
    page.locator('[data-step-group="petrus-f2l"] [data-lesson]'),
  ).toHaveAttribute("href", "/cube/learn/petrus-f2l-finish");
  // 5×5 「3×3 맞추기」도 그 강으로(2026-12-02), 펼치기 단추는 강 이름과 같아도 제 이름을 단다
  await page.goto("/cube/methods/555-reduction");
  await expect(
    page.locator('[data-step-group="555-reduction:333"] [data-lesson]'),
  ).toHaveAttribute("href", "/cube/learn/555-as-333");
  await expect(
    page.locator('[data-step-jump="555-reduction:333"] [data-step-name]'),
  ).toHaveText("3×3 맞추기");
  // ZZ(COLL·EPLL)의 COLL은 첫 강부터 그 강으로(2026-12-02, docs/47 16-60)
  await page.goto("/cube/methods/zz-coll");
  await expect(
    page.locator('[data-step-group="coll"] [data-lesson]').first(),
  ).toHaveAttribute("href", "/cube/learn/zz-coll-intro");
  // ZZ(ZBLL)의 ZBLL도 첫 강 「ZBLL 소개」부터(2026-12-03, docs/47 16-68)
  await page.goto("/cube/methods/zz-zbll");
  await expect(
    page.locator('[data-step-group="zbll"] [data-lesson]').first(),
  ).toHaveAttribute("href", "/cube/learn/zz-zbll-intro");
  // CFOP(1LLL)의 1LLL도 첫 강 「1LLL 소개」부터(2026-12-03, docs/47 16-73)
  await page.goto("/cube/methods/cfop-1lll");
  await expect(
    page.locator('[data-step-group="1lll"] [data-lesson]').first(),
  ).toHaveAttribute("href", "/cube/learn/cfop-1lll-intro");
});

test("해법 화면 꼴: 오른쪽 해보기 자리는 앞 카드·걸음·뒤 카드 모든 강 줄에서 같고, 걸음 이름과 강 이름을 되풀이하지 않으며, 맨 위 띠는 없다", async ({
  page,
}) => {
  await withProgress(page);
  for (const id of [
    "beginner",
    "beginner-twist-first",
    "one-alg",
    "two-look",
    "cfop",
    "zz",
    "roux",
    "petrus",
    "corners-first",
    "222-beginner",
  ]) {
    await page.goto(`/cube/methods/${id}`);
    const screen = page.locator("[data-method-screen]");
    await expect(screen.locator("[data-lesson]").first()).toBeVisible();
    // 오른쪽 자리: 모든 강 줄의 해보기 칸이 같은 오른쪽 끝·같은 폭(해 보기가 없는 강도 빈 칸)
    const boxes = await screen
      .locator("[data-lesson-tries]")
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return [Math.round(r.right), Math.round(r.width)];
        }),
      );
    expect(boxes.length, id).toBe(
      await screen.locator("[data-lesson]").count(),
    );
    expect(
      new Set(boxes.map((b) => b.join(","))).size,
      `${id} 오른쪽 자리`,
    ).toBe(1);
    // 강 번호(마치면 ✓)도 모든 줄에서 같은 왼쪽 자리
    const lefts = await screen
      .locator("[data-lesson] [data-lesson-no]")
      .evaluateAll((els) =>
        els.map((el) => Math.round(el.getBoundingClientRect().left)),
      );
    expect(new Set(lefts).size, `${id} 강 번호 자리`).toBe(1);
    // 강 번호는 겹치지 않는다(다른 강의에서 가져온 강은 번호 없이 빈 동그라미, 2026-11-29 HQ)
    const nos = (
      await screen.locator("[data-lesson] [data-lesson-no]").allInnerTexts()
    ).filter((t) => /^\d+$/.test(t));
    expect(new Set(nos).size, `${id} 강 번호 겹침`).toBe(nos.length);
    // 「X → X」 꼴 걸음 이름이 없고, 걸음 이름은 그 아래 강 이름과 같지 않다
    // 걸음 묶음 안에서만 본다: 강 요약 「둘째 층 엣지 → 엣지 방향」은 「엣지 → 엣지」로 잘못 걸린다(신광사)
    for (const g of await screen.locator("[data-step-group]").all())
      await expect(g).not.toContainText(/(?<!\S)(\S+) → \1(\s|$)/);
    for (const g of await screen.locator("[data-step-group]").all()) {
      const names = await g.locator("[data-step-name]").allInnerTexts();
      const titles = await g
        .locator("[data-lesson] [data-lesson-title]")
        .allInnerTexts();
      for (const n of names) expect(titles, `${id} ${n}`).not.toContain(n);
    }
    // 맨 위 단계 띠는 해법 카드에만(해법 화면은 걸음 줄 그림 하나)
    await expect(screen.locator("[data-card-strip]")).toHaveCount(0);
  }
});

/** 해법 화면의 강 차례: 앞 강, 걸음 묶음마다 [걸음들, 그 아래 강들], 뒤 강 */
async function screenLessons(page: Page) {
  const screen = page.locator("[data-method-screen]");
  const ids = (l: Locator, attr: string) =>
    l.evaluateAll((els, a) => els.map((el) => el.getAttribute(a) ?? ""), attr);
  const groups = screen.locator("[data-step-group]");
  const out: [string, string[]][] = [];
  for (const g of await groups.all())
    out.push([
      (await g.getAttribute("data-step-group")) ?? "",
      await ids(g.locator("[data-lessons-step] [data-lesson]"), "data-lesson"),
    ]);
  return {
    front: await ids(
      screen.locator("[data-lessons-front] [data-lesson]"),
      "data-lesson",
    ),
    groups: out,
    tail: await ids(
      screen.locator("[data-lessons-tail] [data-lesson]"),
      "data-lesson",
    ),
    // 화면 위에서 아래 차례의 강 전체(앞 → 걸음 묶음 → 뒤가 실제로 그 차례로 그려지는지)
    all: await ids(screen.locator("[data-lesson]"), "data-lesson"),
  };
}

test("해법 화면: 걸음 줄마다 바로 아래 그 걸음을 배우는 강, 해법 전체 강은 맨 앞, 「처음부터 끝까지」는 맨 뒤", async ({
  page,
}) => {
  await withProgress(page);
  // 강 하나가 걸음 여럿: CFOP OLL·PLL은 「전체 OLL·PLL로 넓히기」를 나눠 가져 한 묶음, 그 아래 PLL 강들
  await page.goto("/cube/methods/cfop");
  const cfop = await screenLessons(page);
  expect(cfop.front).toEqual(["cfop-overview", "cfop-map"]);
  // 전체 OLL·PLL 첫 강 뒤에 PLL 강 여섯, 그 뒤 OLL 강 아홉(docs/57 2절, 강의 차례대로)
  const pll = [
    "cfop-full",
    "cfop-pll-edges",
    "cfop-pll-corners",
    "cfop-pll-adjacent",
    "cfop-pll-diagonal",
    "cfop-pll-g",
    "cfop-pll-recognize",
    "cfop-oll-ocll",
    "cfop-oll-tscw",
    "cfop-oll-ccp",
    "cfop-oll-ifish",
    "cfop-oll-knight",
    "cfop-oll-l",
    "cfop-oll-bolt",
    "cfop-oll-dot",
    "cfop-oll-recognize",
  ];
  // 십자·F2L 걸음 아래는 3×3 십자와 F2L 강의의 강(docs/47 16-86)
  const crossLessons = [
    "cfop-cross",
    "333-cross-last",
    "333-cross-order",
    "333-cross-eight",
  ];
  // F2L 걸음 아래는 「F2L 짝」과 갈래 강 넷(docs/47 16-87)
  const f2lLessons = [
    "cfop-f2l-pair",
    "333-f2l-side",
    "333-f2l-slot-one",
    "333-f2l-up",
    "333-f2l-slot-both",
  ];
  expect(cfop.groups).toEqual([
    ["cross", crossLessons],
    ["f2l", f2lLessons],
    ["oll pll", pll],
  ]);
  expect(cfop.tail).toEqual(["cfop-finale"]);
  expect(cfop.all).toEqual([
    "cfop-overview",
    "cfop-map",
    ...crossLessons,
    ...f2lLessons,
    ...pll,
    "cfop-finale",
  ]);
  // 강마다 진도: 마친 강은 ✓, 진도 숫자는 머리에도(머리 숫자는 이 강의의 강만이라 가져온 십자 강은 세지 않는다)
  await expect(page.locator('[data-lesson="cfop-cross"]')).toContainText("✓");
  await expect(page.locator('[data-lesson="cfop-f2l-pair"]')).not.toContainText(
    "✓",
  );
  await expect(
    page.locator("[data-method-screen] [data-card-progress]"),
  ).toHaveText(
    `0/${cfop.all.length - crossLessons.length - f2lLessons.length}강`,
  );

  // 걸음 하나에 강 하나, 「안전한 회전」은 흰 십자가 아니라 맨 앞
  await page.goto("/cube/methods/beginner");
  const beginner = await screenLessons(page);
  expect(beginner.front).toEqual(["333-beginner-map", "333-safe-turns"]);
  expect(beginner.groups[0]).toEqual(["cross", ["333-white-cross"]]);
  expect(beginner.groups).toHaveLength(7);
  for (const [, lessons] of beginner.groups) expect(lessons).toHaveLength(1);
  expect(beginner.tail).toEqual(["333-beginner-finale"]);

  // 루: CMLL 둘·LSE 셋도 묶음마다 강 하나
  await page.goto("/cube/methods/roux");
  const roux = await screenLessons(page);
  expect(roux.groups).toEqual([
    ["roux-fb", ["roux-fb"]],
    ["roux-sb", ["roux-sb"]],
    ["roux-co roux-cp", ["roux-cmll"]],
    ["lse-eo lse-ulur lse-ep", ["roux-lse"]],
  ]);
  // 루·ZZ·야우도 「처음부터 끝까지」가 맨 뒤(2026-12-02, docs/47 16-48)
  expect(roux.tail).toEqual(["roux-finale"]);

  // 걸음 하나에 강 여럿: ZZ EO라인 아래 강 차례대로 둘
  await page.goto("/cube/methods/zz");
  const zz = await screenLessons(page);
  expect(zz.groups[0]).toEqual(["eoline", ["zz-eo", "zz-eoline"]]);
  expect(zz.tail).toEqual(["zz-finale"]);
  await page.goto("/cube/methods/444-yau");
  expect((await screenLessons(page)).tail).toEqual(["444-yau-finale"]);

  // 페트루스 F2L 마무리는 걸음 하나에 강 하나(2026-12-02)
  await page.goto("/cube/methods/petrus");
  const petrus = await screenLessons(page);
  expect(petrus.groups).toContainEqual(["petrus-f2l", ["petrus-f2l-finish"]]);
  // 다른 강의처럼 「처음부터 끝까지」가 맨 뒤(2026-12-02, docs/47 16-47)
  expect(petrus.tail).toEqual(["petrus-finale"]);
  // ZZ(COLL·EPLL)의 COLL은 COLL 강 아홉(2026-12-02, docs/47 16-60)
  await page.goto("/cube/methods/zz-coll");
  const coll = await screenLessons(page);
  expect(coll.groups).toContainEqual([
    "coll",
    [
      "zz-coll-intro",
      "zz-coll-s",
      "zz-coll-as",
      "zz-coll-l",
      "zz-coll-t",
      "zz-coll-u",
      "zz-coll-pi",
      "zz-coll-h",
      "zz-coll-recognize",
    ],
  ]);
  // ZZ(ZBLL)의 ZBLL: 「ZBLL 소개」 다음 묶음 강은 모양마다 접고 펴는 소제목 아래(2026-12-03, docs/47 16-68)
  await page.goto("/cube/methods/zz-zbll");
  const zbll = await screenLessons(page);
  expect(zbll.groups).toContainEqual([
    "zbll",
    [
      "zz-zbll-intro",
      "zz-zbll-t2",
      "zz-zbll-t4",
      "zz-zbll-t1",
      "zz-zbll-t3",
      "zz-zbll-t5",
      "zz-zbll-t6",
      "zz-zbll-u4",
      "zz-zbll-u3",
      "zz-zbll-u1",
      "zz-zbll-u2",
      "zz-zbll-u5",
      "zz-zbll-u6",
      "zz-zbll-l5",
      "zz-zbll-l6",
      "zz-zbll-l1",
      "zz-zbll-l2",
      "zz-zbll-l3",
      "zz-zbll-l4",
      "zz-zbll-h1",
      "zz-zbll-h2",
      "zz-zbll-h3",
      "zz-zbll-h4",
      "zz-zbll-p1",
      "zz-zbll-p3",
      "zz-zbll-p2",
      "zz-zbll-p4",
      "zz-zbll-p5",
      "zz-zbll-p6",
      "zz-zbll-s1",
      "zz-zbll-s4",
      "zz-zbll-s2",
      "zz-zbll-s3",
      "zz-zbll-s5",
      "zz-zbll-s6",
      "zz-zbll-a1",
      "zz-zbll-a5",
      "zz-zbll-a2",
      "zz-zbll-a3",
      "zz-zbll-a4",
      "zz-zbll-a6",
      "zz-zbll-recognize",
    ],
  ]);
  const tSection = page.locator('[data-lessons-section="T 모양"]');
  await expect(tSection.locator("summary")).toHaveText("T 모양");
  await expect(tSection.locator('[data-lesson="zz-zbll-t2"]')).toBeHidden();
  await tSection.locator("summary").click();
  await expect(tSection.locator('[data-lesson="zz-zbll-t2"]')).toBeVisible();
  // CFOP(1LLL)의 1LLL: 소개 → OLL 강 50(OLL 강 묶음 소제목) → 한 번에 알아보기(docs/47 16-73)
  await page.goto("/cube/methods/cfop-1lll");
  const lll = await screenLessons(page);
  const lllStep = lll.groups.find(([g]) => g === "1lll")?.[1] ?? [];
  expect(lllStep[0]).toBe("cfop-1lll-intro");
  expect(lllStep[1]).toBe("cfop-1lll-o2");
  expect(lllStep.at(-1)).toBe("cfop-1lll-recognize");
  expect(lllStep).toHaveLength(1 + 50 + 1);
  const dot = page.locator(
    '[data-step-group="1lll"] [data-lessons-section="점"]',
  );
  await expect(dot.locator('[data-lesson="cfop-1lll-o2"]')).toBeHidden();
  await dot.locator("summary").click();
  await expect(dot.locator('[data-lesson="cfop-1lll-o2"]')).toBeVisible();

  // 같은 강의를 쓰는 다른 카드(오르테가)는 그 걸음의 강만, 강의 앞뒤 강은 주인 카드(2×2 처음 맞추기)에
  await page.goto("/cube/methods/ortega");
  const ortega = await screenLessons(page);
  expect(ortega.all).toEqual(["222-ortega"]);
  await expect(page.locator("[data-course-practice]")).toHaveCount(0);
  // 2×2 처음 맞추기 화면에는 오르테가 몫 강이 없다(진도 숫자도 그 화면의 강만)
  await page.goto("/cube/methods/222-beginner");
  const small = await screenLessons(page);
  expect(small.tail).toEqual(["222-beginner-finale"]);
  await expect(page.locator('[data-lesson="222-ortega"]')).toHaveCount(0);
  await expect(
    page.locator("[data-method-screen] [data-card-progress]"),
  ).toHaveText(`0/${small.all.length}강`);
});

test("해법 배우기 첫 화면의 크기 탭마다 카드가 있고, 해법 카드의 주소는 모두 열리며, 강의 카드는 눌러 들어갔다 돌아온다", {
  tag: ONLY_DESKTOP,
}, async ({ page }) => {
  // 화면 크기와 상관없는 확인이라 PC에서만 본다. 카드 누르기는 「해법 카드를 누르면…」이 세 크기에서 본다(두 카드는 같은 꼴).
  // 카드로 연 화면들에 모든 강의의 모든 강이 있는지는 단위 시험 methods-reach.test.tsx가 같은 화면 부품으로 본다.
  // 해법 카드를 눌러 들어갔다 돌아오는 길은 위 「해법 카드를 누르면…」
  const hrefs = new Set<string>();
  await page.goto("/cube/methods");
  const tabs = await page
    .locator("[data-size-tab]")
    .evaluateAll((els) => els.map((el) => el.getAttribute("data-size-tab")));
  for (const tab of tabs) {
    await page.locator(`[data-size-tab="${tab}"]`).click();
    await expect(page.locator(`[data-course-size="${tab}"]`)).toBeVisible();
    expect(
      await page.locator("[data-card], [data-card-course]").count(),
      `${tab} 카드`,
    ).toBeGreaterThan(0);
    for (const href of await page
      .locator("[data-card]")
      .evaluateAll((els) => els.map((el) => (el as HTMLAnchorElement).href)))
      hrefs.add(href);
  }
  expect(hrefs.size).toBeGreaterThan(0);
  for (const href of hrefs)
    expect((await page.request.get(href)).status(), href).toBe(200);
  // 마지막 탭(7×7)의 축소법은 띠 없는 강의 카드라 같은 페이지에서 열린다
  const course = page.locator("[data-card-course]").first();
  await course.click();
  const screen = page.locator("[data-course-screen]");
  await expect(screen.locator("[data-lesson]").first()).toBeVisible();
  await screen.locator("[data-method-back]").click();
  await expect(course).toBeVisible();
});

test("해법 화면 머리: 이름과 둘째 이름은 휴대폰 360·390에서도 한 줄에, 360 아래(이름이 길면 400 아래)에서는 둘째 이름을 숨기고, 화면 밖으로 넘치지 않는다", {
  tag: ONLY_DESKTOP,
}, async ({ page }) => {
  // 이름 아래 줄에 둘째 이름을 두면 휴대폰에서 두 줄이라 어색했다(2026-11-28 사용자). 이름 옆에 작게 둔다. 320px은 CI
  // 리눅스 글꼴에서 여유가 모자라 둘째 이름을 숨긴다(사용자가 정한 차례 ③, docs/47 16-38). 「처음 맞추기(코너 방향
  // 먼저)」처럼 이름이 길면 400px 아래에서 숨긴다(2026-11-29, docs/47 16-39)
  for (const width of [320, 360, 390, 430])
    for (const [id, title, alias, hideBelow] of [
      [
        "beginner-twist-first",
        "처음 맞추기(코너 방향 먼저)",
        "신광사 해법",
        400,
      ],
      ["cfop", "CFOP", "프리드리히 해법", 360],
    ] as const) {
      await page.setViewportSize({ width, height: 700 });
      await page.goto(`/cube/methods/${id}`);
      const head = page.locator("[data-method-screen] h2");
      const shown = head.locator("[data-method-alias]");
      if (width < hideBelow) await expect(shown).toBeHidden();
      else {
        await expect(shown).toBeVisible();
        await expect(shown).toHaveText(alias);
      }
      // 두 칸 사이는 글자가 아니라 간격이라 한 줄 글은 이름과 둘째 이름을 바로 잇는다(숨긴 글은 자리가 없어 그 줄에 붙는다)
      expect(await renderedLines(head), `${width} ${id}`).toEqual([
        `${title}${alias}`,
      ]);
      const box = await head.boundingBox();
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
      // 글꼴이 다른 CI에서도 한 줄이게 머리 줄 폭의 15% 넘게 남긴다(2026-11-28 이동 경로가 맥에서만 한 줄이었다)
      expect(
        await lineSlack(
          head,
          page.locator("[data-method-screen] > div").first(),
        ),
        `${width} ${id} 남는 폭`,
      ).toBeGreaterThan(0.15);
    }
});

test("전체 보기: 지도는 「다 섞임」에서 시작하고, 초보자 길의 꼬리표는 그 단원으로 간다", async ({
  page,
}) => {
  await page.goto("/cube/methods");
  await page.locator("[data-open-map]").click();
  await expect(page).toHaveURL(/view=map/);
  await expect(page.locator('[data-solve-map="map"]')).toBeVisible();
  await expect(page.locator('[data-node="scrambled"]')).toBeVisible();
  await expect(page.locator('[data-edge="first-corners"]')).toHaveAttribute(
    "href",
    "/cube/learn/333-first-corners-up",
  );
  // 코너 방향 먼저 길의 꼬리표도 그 강의 단원으로 간다
  await expect(page.locator('[data-edge="twist-first"]')).toHaveAttribute(
    "href",
    "/cube/learn/333-tf-twist",
  );
  await page.locator("[data-map-close]").click();
  await expect(page.locator('[data-method-cards="3"]')).toBeVisible();
  await expect(page).not.toHaveURL(/view=map/);
});

test("전체 보기: 해법을 여럿 고르면 주소에 담기고 고른 해법의 길만 선이 그려진다", async ({
  page,
}) => {
  await page.goto("/cube/methods?view=map&sel=beginner");
  await expect(page.locator('[data-solve-map="map"]')).toBeVisible();
  await page.locator('[data-method="cfop"]').click();
  await expect(page).toHaveURL(/sel=beginner%2Ccfop/);
  // CFOP F2L은 선 하나(짝마다 나누지 않는다)
  await expect(page.locator('[data-edge-line="f2l"]')).toHaveCount(1);
  await expect(page.locator('[data-edge-line="roux-fb"]')).toHaveCount(0);
  // 두 해법이 함께 지나는 십자 길은 선 둘
  await expect(page.locator('[data-edge-line="cross"]')).toHaveCount(2);
});

test("전체 보기: 고르지 않은 해법의 걸음 꼬리표도 단계 이름·공식 수·평균 수를 고른 길과 같은 모습으로 보인다", async ({
  page,
}) => {
  await page.goto("/cube/methods?view=map&sel=beginner");
  await expect(page.locator('[data-solve-map="map"]')).toBeVisible();
  // CFOP는 고르지 않았지만 F2L 걸음에 이름과 공식 수가 있다
  const f2l = page.locator('[data-edge="f2l"]');
  await expect(f2l).toContainText("F2L");
  // F2L 41가지 모두 강에서 가르친다(docs/47 16-87)
  await expect(f2l).toContainText("공식 41개 · 23수");
  // 해법 칩의 공식 수도 개수로 읽힌다(「공식 87」은 87번 공식처럼 읽힌다)
  await expect(page.locator('[data-method="cfop"]')).toContainText(
    "공식 119개",
  );
  // 고른 길(초보자 흰 십자)과 같은 모습(포커스로 바꾸지 않는다)
  expect(await f2l.getAttribute("class")).toBe(
    await page.locator('[data-edge="cross"]').getAttribute("class"),
  );
  // 해법을 골라도 지점 자리는 그대로(꼬리표 크기를 고른 해법과 상관없이 어림한다)
  const at = () =>
    page
      .locator('[data-node="f2l"]')
      .evaluate(
        (el) =>
          `${(el as HTMLElement).style.left},${(el as HTMLElement).style.top}`,
      );
  const before = await at();
  await page.locator('[data-method="cfop"]').click();
  await expect(page).toHaveURL(/sel=beginner%2Ccfop/);
  expect(await at()).toBe(before);
});

/**
 * 지도 안 상자(지점 그림·이름, 걸음 꼬리표, 패리티 고리 칸) 가운데 주인이 다른 둘이 겹치는 쌍. 같은 지점의 그림·이름끼리는
 * 한 덩이라 보지 않는다
 */
async function overlaps(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector("[data-map-content]");
    if (!root) return ["지도 없음"];
    type Box = { owner: string; what: string; r: DOMRect };
    const boxes: Box[] = [];
    const add = (sel: string, owner: (el: Element) => string) => {
      for (const el of root.querySelectorAll(sel)) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0)
          boxes.push({ owner: owner(el), what: sel, r });
      }
    };
    const nodeOf = (el: Element) =>
      el.closest("[data-node]")?.getAttribute("data-node") ?? "?";
    add("[data-node] [data-node-part]", (el) => `node:${nodeOf(el)}`);
    add("[data-edge]", (el) => `edge:${el.getAttribute("data-edge")}`);
    // 패리티 고리 칸(큰 큐브 지도, 4×4에서 들른 3×3 지도)
    add(
      "[data-parity-loop]",
      (el) => `loop:${el.getAttribute("data-parity-loop")}`,
    );
    const out: string[] = [];
    for (const [i, a] of boxes.entries())
      for (const b of boxes.slice(i + 1)) {
        if (a.owner === b.owner) continue;
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w > 1 && h > 1) out.push(`${a.owner} × ${b.owner}`);
      }
    return out;
  });
}

/** 겹침을 볼 지도: 크기마다 기본·여러 해법, 3×3은 다른 해법 펼침·모든 해법, 큰 큐브 「3×3 맞추기」 펼침과 들르기 */
const OVERLAP_MAPS = [
  [2, ""],
  [2, "sel=222-beginner,222-from333,ortega"],
  [3, "sel=beginner"],
  [3, "sel=beginner,cfop,zz&more=1"],
  [
    3,
    "sel=beginner,beginner-twist-first,one-alg,two-look,cfop,roux,zz,petrus,zz-coll,zz-zbll,cfop-1lll,corners-first&more=1",
  ],
  // 신광사 노선과 나란한 「공식 하나로 맞추기」(같은 지점 사이 길이 둘씩, docs/56 3-1)
  [3, "sel=beginner-twist-first,one-alg&more=1"],
  [3, "sel=cfop&from=4&x=cfop"],
  [4, ""],
  [4, "sel=444-reduction,444-yau"],
  [4, "sel=444-reduction&x=beginner"],
  [5, ""],
] as const;

test("전체 보기: 지점 그림·이름·꼬리표가 서로 겹치지 않는다(전체 보기·확대, 2×2~5×5·여러 해법·다른 해법·펼침, 기록 있음)", async ({
  page,
}) => {
  await withProgress(page);
  for (const [n, q] of OVERLAP_MAPS) {
    await page.addInitScript((size) => {
      localStorage.setItem("cube.size.v1", JSON.stringify({ v: 1, n: size }));
    }, n);
    await page.goto(`/cube/methods?view=map&${q}`);
    await expect(page.locator('[data-solve-map="map"]')).toBeVisible();
    await expect(page.locator("[data-node]").first()).toBeVisible();
    // 한 지도에서 멈추지 않고 모든 지도의 겹침을 한 번에 보인다(soft)
    expect.soft(await overlaps(page), `${n} ${q} 전체 보기`).toEqual([]);
    const zoom = page.locator("[data-map-content]");
    const before = await zoom.getAttribute("data-map-zoom");
    for (let i = 0; i < 3; i++)
      await page.getByRole("button", { name: "크게" }).click();
    await expect(zoom).not.toHaveAttribute("data-map-zoom", before ?? "");
    expect.soft(await overlaps(page), `${n} ${q} 확대`).toEqual([]);
  }
});

/** 지점 이름이 화면에 그려진 글자 크기(px): 글씨 크기 × 지도 배율 */
async function nameFontPx(page: Page, node: string) {
  return page.evaluate((id) => {
    const el = document.querySelector(
      `[data-node="${id}"] [data-node-part="name"]`,
    );
    const zoom = document
      .querySelector("[data-map-content]")
      ?.getAttribute("data-map-zoom");
    if (!el || !zoom) return 0;
    return Number.parseFloat(getComputedStyle(el).fontSize) * Number(zoom);
  }, node);
}

test("전체 보기: 처음 모습은 칸 이름이 11px 이상으로 읽히고 「다 섞임」에서 고른 해법 길이 보이며, 페이지는 스크롤되지 않는다", async ({
  page,
}) => {
  await page.goto("/cube/methods?view=map&sel=beginner");
  const frame = page.locator("[data-map-frame]");
  await expect(frame).toBeVisible();
  await expect(
    page.locator('[data-node="scrambled"] [data-node-part="name"]'),
  ).toBeVisible();
  await expect
    .poll(() => nameFontPx(page, "scrambled"))
    .toBeGreaterThanOrEqual(11);
  // 다 섞임과 그다음 지점(흰 십자)이 틀 안에
  const f = await frame.boundingBox();
  const inFrame = async (id: string) => {
    const b = await page.locator(`[data-node="${id}"]`).boundingBox();
    return (
      !!f &&
      !!b &&
      b.x >= f.x - 1 &&
      b.y >= f.y - 1 &&
      b.x + b.width <= f.x + f.width + 1 &&
      b.y + b.height <= f.y + f.height + 1
    );
  };
  expect([await inFrame("scrambled"), await inFrame("cross")]).toEqual([
    true,
    true,
  ]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight,
    ),
  ).toBeLessThanOrEqual(0);
  // 「처음 자리로」도 같은 처음 모습으로
  const content = page.locator("[data-map-content]");
  const zoom = await content.getAttribute("data-map-zoom");
  await page.getByRole("button", { name: "크게" }).click();
  await expect(content).not.toHaveAttribute("data-map-zoom", zoom ?? "");
  await page.getByRole("button", { name: "처음 자리로" }).click();
  await expect(content).toHaveAttribute("data-map-zoom", zoom ?? "");
  // 해법을 더 골라도 글자가 읽히는 배율 아래로 줄이지 않는다
  await page.locator('[data-method="cfop"]').click();
  await expect(page).toHaveURL(/sel=beginner%2Ccfop/);
  await expect
    .poll(() => nameFontPx(page, "scrambled"))
    .toBeGreaterThanOrEqual(11);
});

/** 지도 보기의 옮긴 자리와 배율(`translate(x, y) scale(k)`) */
async function mapView(page: Page) {
  return page.locator("[data-map-content]").evaluate((el) => {
    const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\(([\d.]+)\)/.exec(
      (el as HTMLElement).style.transform,
    );
    return m ? { x: Number(m[1]), y: Number(m[2]), k: Number(m[3]) } : null;
  });
}

test("전체 보기: 휠·두 손가락 밀기는 지도를 옮기고(Shift는 가로), Ctrl + 휠·오므리기만 확대·축소한다(Figma 방식)", {
  tag: ONLY_DESKTOP,
}, async ({ page }) => {
  // 3×3 다른 해법을 펼쳐 지도가 틀보다 가로·세로로 넓게
  await page.goto("/cube/methods?view=map&sel=beginner&more=1");
  const frame = page.locator("[data-map-frame]");
  await expect(frame).toBeVisible();
  await expect.poll(() => mapView(page)).not.toBeNull();
  // 두 번 키워 지도가 틀보다 넉넉히 넓게(지도 끝에 막히지 않고 옮겨지게)
  const content = page.locator("[data-map-content]");
  for (const zoom of ["1.25", "1.56"]) {
    await page.getByRole("button", { name: "크게" }).click();
    await expect(content).toHaveAttribute("data-map-zoom", zoom);
  }
  const box = await frame.boundingBox();
  if (!box) throw new Error("지도 틀 없음");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const start = await mapView(page);
  if (!start) throw new Error("지도 보기 없음");

  // 그냥 휠(아래로 120): 지도가 위로 120 옮겨지고 배율은 그대로, 페이지는 스크롤되지 않는다
  await page.mouse.wheel(0, 120);
  await expect
    .poll(() => mapView(page))
    .toEqual({ x: start.x, y: start.y - 120, k: start.k });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  // 가로 휠(두 손가락 옆으로 밀기)
  await page.mouse.wheel(80, 0);
  await expect
    .poll(() => mapView(page))
    .toEqual({ x: start.x - 80, y: start.y - 120, k: start.k });

  // Shift + 세로 휠은 가로로
  await page.keyboard.down("Shift");
  await page.mouse.wheel(0, 40);
  await page.keyboard.up("Shift");
  await expect
    .poll(() => mapView(page))
    .toEqual({ x: start.x - 120, y: start.y - 120, k: start.k });

  // Ctrl + 휠(트랙패드 오므리기와 같은 사건): 배율이 바뀐다. 위로 굴리면 커진다
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -20);
  await page.keyboard.up("Control");
  await expect
    .poll(async () => (await mapView(page))?.k)
    .toBeGreaterThan(start.k);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("전체 보기: 미니맵은 왼쪽 단추로 끌면 지도가 따라오고, 오른쪽 단추로 끌면 그대로다", {
  tag: ONLY_DESKTOP,
}, async ({ page }) => {
  await page.goto("/cube/methods?view=map&sel=beginner&more=1");
  await page.getByRole("button", { name: "크게" }).click();
  const content = page.locator("[data-map-content]");
  await expect(content).toHaveAttribute("data-map-zoom", "1.25");
  const mini = await page.locator("[data-map-mini]").boundingBox();
  const frame = await page.locator("[data-map-frame]").boundingBox();
  const start = await mapView(page);
  if (!mini || !frame || !start) throw new Error("지도나 미니맵 없음");
  const drag = async (button: "left" | "right") => {
    await page.mouse.move(mini.x + mini.width / 2, mini.y + mini.height / 2);
    await page.mouse.down({ button });
    await page.mouse.move(
      mini.x + mini.width * 0.8,
      mini.y + mini.height * 0.8,
      {
        steps: 4,
      },
    );
    await page.mouse.up({ button });
  };

  // 오른쪽 단추로 끈 뒤 휠로 40만 내리면 딱 그만큼만 옮겨져 있다
  await drag("right");
  await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2);
  await page.mouse.wheel(0, 40);
  await expect
    .poll(() => mapView(page))
    .toEqual({ x: start.x, y: start.y - 40, k: start.k });

  await drag("left");
  await expect
    .poll(async () => (await mapView(page))?.y)
    .toBeLessThan(start.y - 40);
});

/**
 * 맥 Safari 트랙패드 오므리기처럼 지도 틀 가운데에 제스처 사건(`gesturestart`·`gesturechange`·`gestureend`)을 보낸다.
 * 시험 브라우저(Chrome)는 이 사건을 만들지 않아 같은 이름·값(`scale`, 모인 배율)의 사건을 직접 보낸다.
 * 사건마다 막혔는지(`defaultPrevented`)를 돌려준다
 */
async function sendGesture(page: Page, type: string, scale: number) {
  return page.locator("[data-map-frame]").evaluate(
    (el, [t, s]) => {
      const r = el.getBoundingClientRect();
      const ev = new Event(t as string, { bubbles: true, cancelable: true });
      Object.assign(ev, {
        scale: s,
        clientX: r.left + r.width / 2,
        clientY: r.top + r.height / 2,
      });
      el.dispatchEvent(ev);
      return ev.defaultPrevented;
    },
    [type, scale] as const,
  );
}

test("전체 보기: 맥 Safari 오므리기(제스처 사건)는 페이지 확대를 막고 가리킨 자리를 두고 줌하며, 그동안 오는 Ctrl 휠로 두 번 줌하지 않는다", {
  tag: ONLY_DESKTOP,
}, async ({ page }) => {
  await page.goto("/cube/methods?view=map&sel=beginner&more=1");
  const frame = page.locator("[data-map-frame]");
  await expect(frame).toBeVisible();
  await expect.poll(() => mapView(page)).not.toBeNull();
  const start = await mapView(page);
  if (!start) throw new Error("지도 보기 없음");

  expect(await sendGesture(page, "gesturestart", 1)).toBe(true);
  expect(await sendGesture(page, "gesturechange", 1.2)).toBe(true);
  await expect
    .poll(async () => (await mapView(page))?.k.toFixed(3))
    .toBe((start.k * 1.2).toFixed(3));
  // 같은 오므리기를 Ctrl 휠로도 주는 브라우저: 오므리는 동안 Ctrl 휠은 배율을 바꾸지 않는다
  const box = await frame.boundingBox();
  if (!box) throw new Error("지도 틀 없음");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -20);
  await page.keyboard.up("Control");
  // 모인 배율 1.2 → 1.44: 이번 사건은 1.2배만 더한다
  expect(await sendGesture(page, "gesturechange", 1.44)).toBe(true);
  await expect
    .poll(async () => (await mapView(page))?.k.toFixed(3))
    .toBe((start.k * 1.44).toFixed(3));
  expect(await sendGesture(page, "gestureend", 1.44)).toBe(true);
  // 오므리기가 끝나면 Ctrl 휠은 다시 줌한다
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -20);
  await page.keyboard.up("Control");
  await expect
    .poll(async () => (await mapView(page))?.k ?? 0)
    .toBeGreaterThan(start.k * 1.44 + 0.01);
});

/** 견본 기록: 초보자 흰 십자 강 둘(안전한 회전·흰 십자)의 진도 */
const CROSS_SCENES = {
  없음: null,
  "흰 십자 완료": {
    "333-safe-turns": { passed: [], done: true },
    "333-white-cross": { passed: [], done: true },
  },
  "흰 십자 배우는 중": {
    "333-safe-turns": { passed: [], done: true },
    "333-white-cross": { passed: [1], done: false },
  },
} as const;

/** 초보자 카드 띠: 칸마다 밝기와 그 칸으로 들어오는 화살표 밝기(첫 칸은 화살표 없음) */
const beginnerStrip = (page: Page) =>
  page
    .locator('[data-card="beginner"] [data-card-strip] > li')
    .evaluateAll((lis) =>
      lis.flatMap((li) => {
        const cell = li.querySelector("[data-strip-node]");
        if (!cell) return [];
        const arrow = li.querySelector("[data-step-arrow]");
        return [
          `${arrow ? `${arrow.getAttribute("data-step-arrow")}→` : ""}${cell.getAttribute("data-strip-node")}:${cell.getAttribute("data-strip-lit")}`,
        ];
      }),
    );

for (const [scene, lessons] of Object.entries(CROSS_SCENES)) {
  test(`진도(${scene}): 카드 띠는 다 섞임은 늘 밝고 배우는 중이면 화살표만, 완료면 화살표와 칸이 밝다. 지도는 늘 또렷하고 마친 지점에만 초록 테두리. 글자 표시는 없다`, async ({
    page,
  }) => {
    if (lessons)
      await page.addInitScript((value) => {
        localStorage.setItem("cube.learn.v1", value);
      }, JSON.stringify({ lessons }));
    await page.goto("/cube/methods");
    await expect(page.locator('[data-card="beginner"]')).toBeVisible();
    const cross =
      scene === "흰 십자 완료"
        ? "lit→cross:lit"
        : scene === "흰 십자 배우는 중"
          ? "lit→cross:dim"
          : "dim→cross:dim";
    expect(await beginnerStrip(page)).toEqual([
      "scrambled:lit",
      cross,
      "dim→first-layer:dim",
      "dim→f2l:dim",
      "dim→yellow-cross:dim",
      "dim→yellow-edges:dim",
      "dim→ll-corners-placed:dim",
      "dim→solved:dim",
    ]);
    // 진도는 화면 낭독기용 숨은 글로만
    const name = page.locator(
      '[data-card="beginner"] [data-strip-node="cross"] [data-strip-name]',
    );
    await expect(name).toHaveText(
      scene === "흰 십자 완료"
        ? "흰 십자 완료"
        : scene === "흰 십자 배우는 중"
          ? "흰 십자 배우는 중"
          : "흰 십자",
    );
    await expect(name.locator(".sr-only")).toHaveCount(lessons ? 1 : 0);
    expect(await page.locator("[data-map-cards]").innerText()).not.toContain(
      "✓",
    );
    // 지도: 고른 길의 지점·선은 진도와 상관없이 또렷하고, 진도는 마친 지점의 초록 테두리로만(2026-11-29 사용자)
    await page.goto("/cube/methods?view=map&sel=beginner");
    await expect(page.locator('[data-node="cross"]')).toBeVisible();
    const looks = await mapNodeLooks(page);
    const crossDone = scene === "흰 십자 완료";
    expect([looks.scrambled, looks.cross, looks["first-layer"]]).toEqual([
      "또렷",
      crossDone ? "또렷 · 완료 테두리" : "또렷",
      "또렷",
    ]);
    expect(await mapLineLooks(page, ["cross", "first-corners"])).toEqual([
      "또렷",
      "또렷",
    ]);
    // 마친 지점은 화면 읽기용 이름에도 「완료」
    await expect(page.locator('[data-node="cross"]')).toHaveText(
      crossDone ? /흰 십자\s*완료/ : /^\s*흰 십자\s*$/,
    );
  });
}

/**
 * 지도의 고른 지점마다 보이는 모습: 흐린지(opacity < 1), 진도 테두리(초록 outline)가 있는지, 그 밖의 테두리
 * (예전 여러 해법이 지나는 지점의 흰 `ring`, 퍼짐이 0이 아닌 box-shadow)가 있는지
 */
async function mapNodeLooks(page: Page): Promise<Record<string, string>> {
  return page.locator("[data-node]").evaluateAll((els) =>
    Object.fromEntries(
      els.flatMap((el) => {
        const inner = el.querySelector<HTMLElement>("[data-node-progress]");
        if (!inner) return [];
        const s = getComputedStyle(el);
        const parts = [
          Number(getComputedStyle(inner).opacity) < 1 ? "흐림" : "또렷",
        ];
        const ring = s.outlineStyle !== "none" && s.outlineWidth !== "0px";
        if (ring) parts.push("완료 테두리");
        if (
          /(?:^|\s)-?[\d.]+px -?[\d.]+px [\d.]+px [1-9][\d.]*px/.test(
            s.boxShadow,
          )
        )
          parts.push("다른 테두리");
        // 화면 읽기용 속성과 보이는 테두리는 늘 함께다
        if (ring !== (inner.getAttribute("data-node-progress") === "done"))
          parts.push("속성 어긋남");
        return [[el.getAttribute("data-node") as string, parts.join(" · ")]];
      }),
    ),
  );
}

/** 지도의 고른 걸음 선이 또렷한지(선 굵기 4.5, 투명도 1) */
async function mapLineLooks(page: Page, edges: string[]) {
  return page.evaluate(
    (ids) =>
      ids.map((id) => {
        const line = document.querySelector(`[data-edge-line="${id}"]`);
        if (!line) return "없음";
        const s = getComputedStyle(line);
        return Number(s.strokeOpacity) === 1 && s.strokeWidth === "4.5px"
          ? "또렷"
          : "흐림";
      }),
    edges,
  );
}

test("지도 진도 테두리: 진도 없이 CFOP를 고르면 마디가 모두 또렷하고 테두리가 없다. 진도가 있는 초보자는 마친 지점에만 테두리", async ({
  page,
}) => {
  await page.goto("/cube/methods?view=map&sel=cfop");
  await expect(page.locator('[data-node="f2l"]')).toBeVisible();
  const cfop = await mapNodeLooks(page);
  expect(Object.keys(cfop).sort()).toEqual(
    ["scrambled", "cross", "f2l", "oll", "solved"].sort(),
  );
  expect(new Set(Object.values(cfop))).toEqual(new Set(["또렷"]));

  await withProgress(page);
  await page.goto("/cube/methods?view=map&sel=beginner");
  await expect(page.locator('[data-node="cross"]')).toBeVisible();
  // 노란 십자는 배우는 중이라 테두리 없음, 다 섞임은 진도 표시 없음
  expect(await mapNodeLooks(page)).toEqual({
    scrambled: "또렷",
    cross: "또렷 · 완료 테두리",
    "first-layer": "또렷 · 완료 테두리",
    f2l: "또렷 · 완료 테두리",
    "yellow-cross": "또렷",
    "yellow-edges": "또렷",
    "ll-corners-placed": "또렷",
    solved: "또렷",
  });

  // 초보자·CFOP가 함께 지나도 흰 테두리는 없다(흰색 해법처럼 보였다, 2026-11-29 사용자). 마친 흰 십자만 초록
  await page.goto("/cube/methods?view=map&sel=beginner,cfop");
  await expect(page.locator('[data-node="cross"]')).toBeVisible();
  const both = await mapNodeLooks(page);
  expect([both.scrambled, both.cross, both.solved]).toEqual([
    "또렷",
    "또렷 · 완료 테두리",
    "또렷",
  ]);
  expect(Object.values(both).filter((x) => x.includes("다른 테두리"))).toEqual(
    [],
  );
});

/**
 * 카드·해법 화면·지도 안의 글 조각(화면 읽기용 글 포함) 가운데 같은 단계 표시(「= 초보자」·「초보자와 같음」)나
 * 내 위치 「나」 표시인 것
 */
async function stageOrMeMarks(page: Page, root: string) {
  return page.locator(root).evaluate((el) => {
    const out: string[] = [];
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const t = (n.textContent ?? "").trim();
      // JSX `= {이름}`은 글 조각 「=」와 이름으로 갈린다
      if (t === "나" || t.includes("같음") || /^=(\s|$)/.test(t)) out.push(t);
    }
    return out;
  });
}

test("카드·해법 화면·지도에는 같은 단계 표시와 「나」 표시가 없다(기록 없음·있음)", async ({
  page,
}) => {
  for (const progress of [false, true]) {
    if (progress) await withProgress(page);
    await page.goto("/cube/methods?more=1");
    await expect(page.locator('[data-card="cfop"]')).toBeVisible();
    expect(
      await stageOrMeMarks(page, "[data-map-cards]"),
      `카드 기록 ${progress}`,
    ).toEqual([]);
    await page.goto("/cube/methods/cfop");
    await expect(page.locator('[data-method-screen="cfop"]')).toBeVisible();
    expect(
      await stageOrMeMarks(page, '[data-method-screen="cfop"]'),
      `해법 화면 기록 ${progress}`,
    ).toEqual([]);
    await page.goto("/cube/methods?view=map&sel=beginner,cfop&more=1");
    await expect(page.locator('[data-node="scrambled"]')).toBeVisible();
    expect(
      await stageOrMeMarks(page, '[data-solve-map="map"]'),
      `지도 기록 ${progress}`,
    ).toEqual([]);
  }
});

/**
 * 지도를 끌어 `target`을 지도 틀 안으로 데려온다(사람이 하듯). 지도 틀은 스크롤되지 않는 상자라 Playwright가 화면 밖
 * 요소를 스크롤해 누를 수 없다(예전에는 틀이 스크롤됐다가 되돌려지며 누르기가 가끔 사라졌다, 2026-11-27)
 */
async function dragIntoView(page: Page, target: Locator) {
  const frame = page.locator("[data-map-frame]");
  for (let i = 0; i < 6; i++) {
    const f = await frame.boundingBox();
    const t = await target.boundingBox();
    if (!f || !t) throw new Error("지도 틀이나 대상이 없음");
    if (
      t.x >= f.x &&
      t.y >= f.y &&
      t.x + t.width <= f.x + f.width &&
      t.y + t.height <= f.y + f.height
    )
      return;
    // 한 번에 틀 반만큼까지. 시작 자리는 끄는 방향 반대쪽 4분의 1 자리(오른쪽 위 단추·오른쪽 아래 미니맵을 피한다)
    const lim = (d: number, size: number) =>
      Math.max(-size / 2, Math.min(size / 2, d));
    const dx = lim(f.x + f.width / 2 - (t.x + t.width / 2), f.width);
    const dy = lim(f.y + f.height / 2 - (t.y + t.height / 2), f.height);
    const sx = f.x + f.width * (dx < 0 ? 0.75 : 0.25);
    const sy = f.y + f.height * (dy < 0 ? 0.75 : 0.25);
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move(sx + dx, sy + dy, { steps: 8 });
    await page.mouse.up();
  }
  throw new Error("끌어도 대상이 지도 틀 안으로 오지 않음");
}

test("전체 보기 4×4: 「3×3 맞추기」는 그 자리에서 펼치고, 3×3 지도에 들렀다 「← 4×4」로 펼친 채 돌아온다(크기 단추는 4×4 그대로)", async ({
  page,
}) => {
  await page.goto("/cube/methods");
  await page.locator('[data-size-tab="4"]').click();
  await page.locator("[data-open-map]").click();
  const jump = page.locator('[data-edge="444-reduction:333"]');
  await dragIntoView(page, jump);
  await jump.click();
  const panel = page.locator("[data-finish-panel]");
  await expect(panel).toHaveAttribute("data-finish-panel", "beginner");
  await expect(page).toHaveURL(/x=beginner/);
  // 펼친 칸의 머리 줄(3×3 지도 링크)과 해법 칩은 휴대폰 세로에서도 화면 안에 다 보인다(지도가 펼친 칸에 맞춘다).
  // 비율 0.99: 확대 배율(1.2 등)에서 상자 끝이 소수점만큼 걸쳐 0.9999…가 나온다. 고치기 전에는 0이었다
  const whole = { ratio: 0.99 };
  const hop = panel.locator("[data-finish-hop]");
  const cfop = panel.locator('[data-finish-method="cfop"]');
  await expect(hop).toBeInViewport(whole);
  await expect(cfop).toBeInViewport(whole);
  // 고리는 초보자의 패리티 자리(둘째 층 엣지 뒤, 옆면 맞추기 뒤)에 한국 이름으로
  await expect(panel.locator("[data-parity-loop]")).toHaveText([
    /^토끼이빨OLL 패리티/,
    /^바보토끼이빨PLL 패리티/,
  ]);
  await cfop.click();
  await expect(cfop).toHaveAttribute("aria-pressed", "true");
  await expect(hop).toBeInViewport(whole);
  await hop.click();
  await expect(page).toHaveURL(/[?&]from=4(&|$)/);
  const q = new URL(page.url()).searchParams;
  expect([q.get("view"), q.get("x"), q.get("sel")]).toEqual([
    "map",
    "cfop",
    "cfop",
  ]);
  await expect(
    page.locator('[data-map-sizes] [data-size="4"]'),
  ).toHaveAttribute("aria-pressed", "true");
  await page.locator("[data-map-back]").click();
  await expect(page).not.toHaveURL(/from=/);
  await expect(panel).toHaveAttribute("data-finish-panel", "cfop");
});

/**
 * 화면 밖으로 잘린 요소: 화면 왼쪽·오른쪽을 넘는 요소. 페이지 가로 넘침(문서 scrollWidth)만 보면, 스스로 가로 스크롤인
 * 상자(예전 지도 위 줄의 overflow-x-auto) 안에서 잘린 것은 문서 폭을 늘리지 않아 잡지 못했다(2026-11-26 HQ 검토).
 * 밀어서 볼 수 있는 줄(`scroller`)은 넘침이 있으면 밀 수 있다는 표시(`data-scroll-more`)가 보여야 한다
 */
async function clippedOut(page: Page, root: string, scroller?: string) {
  return page.evaluate(
    ({ root, scroller }) => {
      const out: string[] = [];
      const r = document.querySelector(root);
      if (!r) return ["없음"];
      const vw = window.innerWidth;
      // 뿌리 자신도 본다. 밀 수 있는 줄은 그 상자는 보고(화면 안이어야 한다) 안쪽만 건너뛴다
      for (const el of [
        r as HTMLElement,
        ...r.querySelectorAll<HTMLElement>("*"),
      ]) {
        if (scroller && el.parentElement?.closest(scroller)) continue;
        if (el.closest(".sr-only") || el.classList.contains("sr-only"))
          continue;
        const b = el.getBoundingClientRect();
        if (b.width === 0 || b.height === 0) continue;
        if (b.left < -0.5 || b.right > vw + 0.5)
          out.push(
            `${el.tagName.toLowerCase()} 「${(el.textContent ?? "").slice(0, 12)}」 ${Math.round(b.left)}~${Math.round(b.right)}`,
          );
        // 스스로 잘라 숨기는 상자(넘친 글을 감춤)
        const s = getComputedStyle(el);
        if (
          s.overflowX !== "visible" &&
          el.scrollWidth > el.clientWidth + 1 &&
          !(scroller && el.matches(scroller))
        )
          out.push(
            `${el.tagName.toLowerCase()} 안에서 잘림 「${(el.textContent ?? "").slice(0, 12)}」`,
          );
      }
      if (scroller) {
        const sc = document.querySelector<HTMLElement>(scroller);
        if (
          sc &&
          sc.scrollWidth > sc.clientWidth + 1 &&
          !sc.parentElement?.querySelector('[data-scroll-more="right"]')
        )
          out.push("밀 수 있다는 표시 없음");
      }
      return out;
    },
    { root, scroller },
  );
}

test("휴대폰 폭(320·375·390·430)과 PC에서 카드·지도는 넘치거나 잘리지 않고, 칸 이름은 낱말 중간에서 줄이 바뀌지 않고 두 줄을 넘지 않는다(2×2~5×5)", {
  tag: ONLY_DESKTOP,
}, async ({ page }) => {
  // 화면은 크기마다 한 번만 열고 창 폭을 바꿔 가며 잰다. 바꾼 폭으로 그린 뒤에 재려고 프레임을 기다린다
  const widths = [320, 375, 390, 430, 1280];
  const resize = async (width: number) => {
    await page.setViewportSize({ width, height: 800 });
    await realFrames(page);
  };
  for (const n of [2, 3, 4, 5]) {
    await page.addInitScript((size) => {
      localStorage.setItem("cube.size.v1", JSON.stringify({ v: 1, n: size }));
    }, n);
    await page.goto("/cube/methods?more=1");
    await expect(page.locator(`[data-method-cards="${n}"]`)).toBeVisible();
    for (const w of widths) {
      await resize(w);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
        `${w} ${n}×${n} 카드 가로 넘침`,
      ).toBeLessThanOrEqual(0);
      expect(
        await clippedOut(page, "[data-method-cards]"),
        `${w} ${n}×${n} 카드 잘림`,
      ).toEqual([]);
      const names = await renderedLinesAll(
        page.locator("[data-card] [data-strip-name]"),
      );
      expect(names.length, `${w} ${n}×${n} 칸 이름`).toBeGreaterThan(0);
      const bad: string[] = [];
      for (const { lines, text } of names) {
        const words = text.split(/\s+/).filter(Boolean);
        const lineWords = lines.flatMap((l) => l.split(/\s+/).filter(Boolean));
        if (lines.length > 2 || lineWords.join("|") !== words.join("|"))
          bad.push(lines.join(" / "));
      }
      expect(bad, `${w} ${n}×${n} 칸 글 줄바꿈`).toEqual([]);
    }
  }
  await page.goto("/cube/methods?view=map&sel=beginner");
  await expect(page.locator('[data-solve-map="map"]')).toBeVisible();
  for (const w of widths) {
    await resize(w);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
      `${w} 지도 가로 넘침`,
    ).toBeLessThanOrEqual(0);
    expect(
      await clippedOut(page, "[data-map-bar]", "[data-map-methods]"),
      `${w} 지도 위 줄 잘림`,
    ).toEqual([]);
  }
});

test("전체 보기 3×3: 「마지막 층」 띠는 아래 두 층부터 다 맞음까지를 맨 뒤에 묶고, 위쪽 지점과 루 노선은 띠 밖이며, 옮기고 확대해도 함께 움직인다", async ({
  page,
}) => {
  // 2026-11-29 HQ, docs/47 16-40
  await page.goto("/cube/methods?view=map&sel=beginner,two-look,roux");
  const band = page.locator('[data-map-band="last-layer"]');
  await expect(band).toBeVisible();
  // 이름 하나뿐(덧붙임 문구 없음)
  await expect(band).toHaveText("마지막 층");
  await expect(band.locator("[data-map-band-name]")).toHaveText("마지막 층");
  // 미니맵에도 옅게
  await expect(page.locator("[data-map-mini-band]")).toHaveCount(1);
  // 맨 뒤 층: 지도 층의 첫 자식이라 선(svg)·꼬리표·지점보다 먼저 그려진다
  expect(
    await band.evaluate((el) => el.parentElement?.firstElementChild === el),
  ).toBe(true);

  type R = { x: number; y: number; width: number; height: number };
  const box = async (sel: string) =>
    (await page.locator(sel).boundingBox()) as R;
  const contains = (o: R, i: R) =>
    i.x >= o.x &&
    i.y >= o.y &&
    i.x + i.width <= o.x + o.width &&
    i.y + i.height <= o.y + o.height;
  const apart = (a: R, b: R) =>
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y;
  const IN = ["f2l", "yellow-cross", "oll", "pll-corners", "solved"];
  const OUT = [
    "first-layer",
    "roux-fb",
    "roux-sb",
    "roux-co",
    "cmll",
    "lse-eo",
    "lse-ulur",
  ];
  const check = async (when: string) => {
    const b = await box('[data-map-band="last-layer"]');
    for (const id of IN)
      expect(
        contains(b, await box(`[data-node="${id}"]`)),
        `${when} ${id}`,
      ).toBe(true);
    for (const id of OUT)
      expect(apart(b, await box(`[data-node="${id}"]`)), `${when} ${id}`).toBe(
        true,
      );
    // 「아래 두 층」 위쪽 지점(첫 층)은 띠 위 끝보다 위에 있다
    const first = await box('[data-node="first-layer"]');
    expect(first.y + first.height, when).toBeLessThanOrEqual(b.y);
    return b;
  };
  const start = await check("처음");

  // 확대하면 띠도 같은 배율로 커지고 지점을 그대로 묶는다
  const zoom = page.locator("[data-map-content]");
  const k0 = Number(await zoom.getAttribute("data-map-zoom"));
  await page.getByRole("button", { name: "크게" }).click();
  await expect(zoom).not.toHaveAttribute("data-map-zoom", k0.toFixed(2));
  const k1 = Number(await zoom.getAttribute("data-map-zoom"));
  const zoomed = await check("확대");
  expect(zoomed.width / start.width).toBeCloseTo(k1 / k0, 1);

  // 끌어 옮기면 띠도 지점과 같이 옮겨 간다
  const f2l0 = await box('[data-node="f2l"]');
  const frame = (await box('[data-solve-map="map"]')) as R;
  const sx = frame.x + frame.width / 2;
  const sy = frame.y + frame.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx - 60, sy - 80, { steps: 6 });
  await page.mouse.up();
  const f2l1 = await box('[data-node="f2l"]');
  expect(f2l1.y).toBeLessThan(f2l0.y);
  const moved = await check("옮김");
  expect(moved.x - zoomed.x).toBeCloseTo(f2l1.x - f2l0.x, 0);
  expect(moved.y - zoomed.y).toBeCloseTo(f2l1.y - f2l0.y, 0);
});

test("전체 보기: 큰 큐브 지도(펼친 칸 포함)와 2×2 지도에는 「마지막 층」 띠가 없고, 4×4에서 들른 3×3 지도에는 있다", async ({
  page,
}) => {
  for (const [n, q, count] of [
    [2, "", 0],
    [4, "", 0],
    [4, "&sel=444-reduction&x=beginner", 0],
    [5, "", 0],
    [3, "&sel=cfop&from=4", 1],
  ] as const) {
    await page.addInitScript((size) => {
      localStorage.setItem("cube.size.v1", JSON.stringify({ v: 1, n: size }));
    }, n);
    await page.goto(`/cube/methods?view=map${q}`);
    await expect(page.locator("[data-node]").first()).toBeVisible();
    await expect(page.locator("[data-map-band]"), `${n}${q}`).toHaveCount(
      count,
    );
    await expect(page.locator("[data-map-mini-band]"), `${n}${q}`).toHaveCount(
      count,
    );
  }
});
