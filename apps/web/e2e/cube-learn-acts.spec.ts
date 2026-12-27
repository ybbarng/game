import {
  goStep,
  goToStep,
  inputReady,
  no3d,
  PAGES,
  shot,
  useNotationKeys,
} from "./cube";
import { expect, test } from "./test";
import { lineSlack, renderedLines } from "./word-wrap";

/**
 * 큐브 배우기의 상호작용 단계(조각 찾기·고르기 문제·글자 표, /cube/learn, docs/47 8절).
 * 3D 그림은 보지 않으므로 끄고(`no3d`) 큐브 그림(SVG)의 칸(`data-sticker-cell`)을 누른다.
 */

test.beforeEach(({ page }) => no3d(page));

test("배우기: 흰 십자 단원은 조각 찾기와 고르기 문제로 시작한다", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/333-white-cross");
  const section = page.locator("[data-step-kind]");
  await expect(section).toHaveAttribute("data-step-kind", "find");
  // 글 단계에도 큐브 그림이 있다(3D 첫 그림 대신 준비 표시 또는 큐브 그림 대체를 기다린다)
  await expect(page.locator("[data-cube-still]")).toHaveCount(1);
  await shot(page, "learn-white-cross-find", info.project.name);

  // 조각 찾기: F2로 내려간 흰-초록 엣지 블럭. 틀린 칸(앞 센터)은 부드럽게 다시
  const find = page.locator('[data-act="find"]');
  const next = page.locator("[data-step-next]");
  await expect(next).toHaveText("건너뛰기 →");
  await page.locator('[data-sticker-cell="22"]').click();
  await expect(find).not.toHaveAttribute("data-act-passed", "");
  await expect(find.getByRole("status")).toContainText("다시 찾아보세요");
  // 앞면 아랫줄 가운데 = 흰-초록 엣지의 초록 칸
  await page.locator('[data-sticker-cell="25"]').click();
  await expect(find).toHaveAttribute("data-act-passed", "");
  await expect(next).toHaveText("다음 →");

  // 고르기 문제: 틀리면 다시, 맞히면 통과
  await next.click();
  await expect(section).toHaveAttribute("data-step-kind", "quiz");
  const quiz = page.locator('[data-act="quiz"]');
  await page.locator("[data-learn-quiz] [data-choice='0']").click();
  await expect(quiz).not.toHaveAttribute("data-act-passed", "");
  await page.locator("[data-learn-quiz] [data-choice='1']").click();
  await expect(quiz).toHaveAttribute("data-act-passed", "");
  await shot(page, "learn-white-cross-quiz", info.project.name);
});

test("배우기: 루 첫 블록은 조각 찾기, ZZ 엣지 방향은 고르기 문제로 시작한다", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/roux-fb");
  const section = page.locator("[data-step-kind]");
  await expect(section).toHaveAttribute("data-step-kind", "find");
  await expect(page.locator("[data-cube-still]")).toHaveCount(1);
  // 시연이 z2 y로 만드는 초록 블록의 흰-초록 엣지 블럭: 섞기 21 뒤 앞-오른쪽 자리, 흰 칸은 앞면 가운데 줄 오른쪽(23),
  // 초록 칸은 오른쪽 면 가운데 줄 왼쪽(12). 앞 센터(22)와 예전 답이던 흰-빨강 엣지(16)는 틀림
  const find = page.locator('[data-act="find"]');
  await page.locator('[data-sticker-cell="22"]').click();
  await expect(find).not.toHaveAttribute("data-act-passed", "");
  await page.locator('[data-sticker-cell="16"]').click();
  await expect(find).not.toHaveAttribute("data-act-passed", "");
  await page.locator('[data-sticker-cell="23"]').click();
  await expect(find).toHaveAttribute("data-act-passed", "");
  await shot(page, "learn-roux-fb-find", info.project.name);

  // ZZ 엣지 방향: 셋째 단계 「위-왼쪽 엣지는 좋은 엣지일까요?」
  await page.goto("/cube/learn/zz-eo");
  const next = page.locator("[data-step-next]");
  await expect(section).toHaveAttribute("data-step-kind", "quiz");
  await next.click();
  await expect(section).toHaveAttribute("data-step-kind", "demo");
  await next.click();
  await expect(section).toHaveAttribute("data-step-kind", "quiz");
  const quiz = page.locator('[data-act="quiz"]');
  await expect(quiz).toContainText("위-왼쪽 엣지");
  await page.locator("[data-learn-quiz] [data-choice='1']").click();
  await expect(quiz).not.toHaveAttribute("data-act-passed", "");
  await page.locator("[data-learn-quiz] [data-choice='0']").click();
  await expect(quiz).toHaveAttribute("data-act-passed", "");
  await shot(page, "learn-zz-eo-quiz", info.project.name);
});

test("배우기: 2단계 OLL·PLL 걸음마다의 강은 첫머리에 그 걸음의 모든 모양을 평면도와 공식으로 보이고, 모양마다 시연(덩어리)과 해 보기가 있다", async ({
  page,
}, info) => {
  for (const [lesson, sheet, count, title] of [
    // 1강 처음 맞추기 해법에서 무엇이 바뀌나, 2강 전체 흐름 다음
    ["333-2look-cross", "ll-2look-oll-edges", 3, "3강 노란 십자(OLL 첫 걸음)"],
    ["333-2look-face", "ll-2look-oll-corners", 7, "4강 노란 면(OLL 둘째 걸음)"],
    [
      "333-2look-corners",
      "ll-2look-pll-corners",
      2,
      "5강 코너 자리(PLL 첫 걸음)",
    ],
    [
      "333-2look-edges",
      "ll-2look-pll-edges",
      4,
      "6강 엣지 자리(PLL 둘째 걸음)",
    ],
  ] as const) {
    await page.goto(`/cube/learn/${lesson}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    // 첫 쪽에 열람 표가 있다(맥락 + 모든 모양, docs/47 16-41·16-69)
    const box = page.locator(`[data-sheet="${sheet}"]`);
    // 모양마다 평면도가 있고, 모양마다 공식(수 표기)이 곁에 있다
    const cases = box.locator("li[data-sheet-case]");
    await expect(cases.locator("[data-alg-picture]")).toHaveCount(count);
    await expect(
      cases.filter({ has: page.locator("[data-sheet-alg]") }),
    ).toHaveCount(count);
    // 그 걸음을 건너뛰는 모양 칸은 하나(공식 없음)
    await expect(box.locator("li[data-sheet-done]")).toHaveCount(1);
    await expect(
      box.locator("li[data-sheet-done] [data-sheet-alg]"),
    ).toHaveCount(0);
    await shot(page, `learn-${sheet}`, info.project.name);
  }
  // 노란 면 첫 모양(수네): 시연은 공식 덩어리를 나란히 보인다
  await page.goto("/cube/learn/333-2look-face");
  await goStep(page, 2);
  const chunks = page.locator("[data-alg-chunks] [data-alg-chunk]");
  await expect(chunks).toHaveCount(3);
  await expect(chunks.first()).toHaveAttribute("data-alg-chunk", "R U R'");
  await shot(page, "learn-2look-face-sune", info.project.name);
});

test("배우기: 2단계 OLL·PLL 첫 강은 모양 16가지 평면도와 처음 맞추기 해법 견주기 표를 보인다", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/333-2look-intro");
  await goStep(page, 2);
  const cases = page.locator('[data-sheet="2look-cases"]');
  await expect(cases.locator("[data-sheet-group]")).toHaveCount(4);
  await expect(
    cases.locator("[data-sheet-case] [data-alg-picture]"),
  ).toHaveCount(16);
  await shot(page, "learn-2look-cases", info.project.name);

  await goStep(page, 3);
  const compare = page.locator('[data-sheet="ll-compare"]');
  await expect(compare.locator("tbody tr")).toHaveCount(6);
  // 숫자 자체는 단위 시험 ll-compare.test.ts가 다시 잰다
  await expect(compare.locator('[data-compare="돌린 수(평균)"]')).toContainText(
    /\d+수/,
  );
  await shot(page, "learn-2look-compare", info.project.name);
});

test("배우기: F2L 짝 문제, 과정 끝 「다음에 할 것」, 블라인드 글자 표", async ({
  page,
}, info) => {
  // 해법 화면: 먼저 배울 강의가 보인다(잠그지 않음). 처음 맞추기 → 3×3 십자와 F2L → 2단계 OLL·PLL → CFOP(docs/47
  // 16-25·16-42·16-86)
  await page.goto("/cube/methods/cfop");
  await expect(
    page.locator('[data-method-screen="cfop"] [data-course-requires]'),
  ).toHaveAttribute("data-course-requires", "333-2look");
  await page.goto("/cube/methods/two-look");
  await expect(
    page.locator('[data-method-screen="two-look"] [data-course-requires]'),
  ).toHaveAttribute("data-course-requires", "333-cross-f2l");
  await page.goto("/cube/methods?m=333-cross-f2l");
  await expect(
    page.locator('[data-course-screen="333-cross-f2l"] [data-course-requires]'),
  ).toHaveAttribute("data-course-requires", "333-beginner");
  // 처음 맞추기 해법 화면과 흰 십자 강으로 바로 온 사람에게 큐브의 기초로 가는 길(2026-12-05 처음 온 사람 점검)
  await page.goto("/cube/methods?method=beginner");
  await expect(
    page.locator('[data-method-screen="beginner"] [data-course-requires]'),
  ).toHaveAttribute("data-course-requires", "cube-basics");
  await page.goto("/cube/learn?lesson=333-white-cross");
  const before = page.locator("header [data-course-requires]");
  await expect(before).toHaveAttribute("data-course-requires", "cube-basics");
  await expect(before.getByRole("link", { name: "큐브의 기초" })).toBeVisible();

  // F2L 진짜 짝 문제
  await page.goto("/cube/learn/cfop-f2l-pair");
  await goStep(page, 1);
  const quiz = page.locator('[data-act="quiz"]');
  await expect(quiz.locator("[data-cube-still]")).toBeVisible();
  await page.locator("[data-learn-quiz] [data-choice='1']").click();
  await expect(quiz).not.toHaveAttribute("data-act-passed", "");
  await page.locator("[data-learn-quiz] [data-choice='0']").click();
  await expect(quiz).toHaveAttribute("data-act-passed", "");
  await shot(page, "learn-f2l-pair-quiz", info.project.name);

  // 과정 끝: CFOP 마무리 단원의 마지막 단계
  await page.goto("/cube/learn/cfop-finale");
  const steps = page.locator(`${PAGES} button`);
  await goStep(page, (await steps.count()) - 1);
  const next = page.locator('[data-course-next="cfop"]');
  await expect(next).toBeVisible();
  await expect(next.locator('[data-next-course="roux"]')).toBeVisible();
  await expect(next.locator('[data-next-drill="f2l"]')).toHaveAttribute(
    "href",
    "/cube/train?set=f2l",
  );
  await expect(next.locator("[data-next-timer]")).toBeVisible();
  await shot(page, "learn-course-next", info.project.name);

  // 블라인드: 글자마다 준비 수 표
  await page.goto("/cube/learn/bld-edges");
  const sheet = page.locator('[data-sheet="bld-edges"]');
  await expect(sheet.locator('[data-sheet-letter="J"]')).toContainText("d2");
  await expect(sheet.locator("[data-sheet-letter]")).toHaveCount(22);
});

test("배우기: 큐브와 만나기는 환영 → 스티커와 조각 → 센터 여섯 세기 → 표준 색 배치 → 분해·조립", async ({
  page,
}, info) => {
  await page.goto("/cube/basics");
  // 큐브의 기초 첫 단원(docs/47 16-27)
  await expect(page.locator("[data-lesson]").first()).toHaveAttribute(
    "data-lesson",
    "333-start",
  );

  await page.goto("/cube/learn/333-start");
  const section = page.locator("[data-step-kind]");
  // 환영: 「따라오세요」를 누르면 다음 단계
  await expect(section).toHaveAttribute("data-step-kind", "welcome");
  await page.locator("[data-welcome-start]").click();
  await expect(section).toHaveAttribute("data-step-kind", "parts");
  // 스티커로 보기 → 스티커를 누르면 그 조각이 들린다 → 조각으로 보기
  const parts = page.locator('[data-act="parts"]');
  await page.locator('[data-sticker-cell="7"]').click();
  // 블럭 종류 이름은 다음 쪽에서 알린다: 스티커 수와 색으로(2026-12-05 처음 온 사람 점검)
  await expect(parts.getByRole("status")).toContainText(
    "스티커 2장이 붙은 흰-초록 조각",
  );
  // 흰-초록 엣지의 다른 칸(앞면 윗줄 가운데, 19)도 함께 표시된다
  await expect(page.locator('[data-sticker-cell="19"]')).toHaveAttribute(
    "data-sticker-mark",
    "pick",
  );
  await parts.locator('[data-parts-to="piece"]').click();
  await expect(parts).toHaveAttribute("data-act-passed", "");

  await goStep(page, 2);
  await expect(section).toHaveAttribute("data-step-kind", "find");
  const find = page.locator('[data-act="find"]');
  const count = find.locator("[data-find-count]");
  await expect(count).toHaveAttribute("data-find-count", "0/6");
  // 엣지 칸(위 앞 가운데)은 틀림: 세지 않고 빨강으로 알린다
  await page.locator('[data-sticker-cell="7"]').click();
  // 엣지·코너 블럭의 뜻은 6쪽에서 알린다: 종류 이름 대신 스티커 수로(2026-12-05 처음 온 사람 점검)
  await expect(find.getByRole("status")).toHaveText(
    "그건 센터 블럭이 아니에요. 스티커가 2장인 조각이에요. 다시 찾아보세요.",
  );
  await expect(count).toHaveAttribute("data-find-count", "0/6");
  // 센터 블럭 하나를 고르면 색이 드러나고 표시가 붙는다. 다시 누르면 풀린다
  const top = page.locator('[data-sticker-cell="4"]');
  await expect(top).toHaveAttribute("data-sticker-hidden", "");
  await top.click();
  await expect(count).toHaveAttribute("data-find-count", "1/6");
  await expect(top).not.toHaveAttribute("data-sticker-hidden", "");
  await expect(top).toHaveAttribute("data-sticker-mark", "pick");
  await top.click();
  await expect(count).toHaveAttribute("data-find-count", "0/6");
  for (const cell of [4, 13, 22, 31, 40, 49])
    await page.locator(`[data-sticker-cell="${cell}"]`).click();
  await expect(count).toHaveAttribute("data-find-count", "6/6");
  await expect(find).toHaveAttribute("data-act-passed", "");
  await expect(top).toHaveAttribute("data-sticker-mark", "right");
  await shot(page, "learn-pieces-count", info.project.name);
  // 마친 쪽을 다시 열면 다 찾은 모습 그대로(2026-12-05 처음 온 사람 점검: 「0 / 6」부터 다시 시작했다)
  await goStep(page, 3);
  await goStep(page, 2);
  await expect(count).toHaveAttribute("data-find-count", "6/6");
  await expect(find).toHaveAttribute("data-act-passed", "");

  // 표준 색 배치: 까만 큐브에서 흰색 맞은편 노란색 센터 찾기(위 센터는 틀림, 아래 센터 31이 맞음)
  await goStep(page, 3);
  await expect(section).toHaveAttribute("data-step-kind", "find");
  await expect(page.locator("[data-step-body]")).toContainText(
    "색 자리가 정해져",
  );
  await page.locator('[data-sticker-cell="4"]').click();
  await expect(find).not.toHaveAttribute("data-act-passed", "");
  await page.locator('[data-sticker-cell="31"]').click();
  await expect(find).toHaveAttribute("data-act-passed", "");
  await shot(page, "learn-color-scheme-find", info.project.name);
  // 흰색 위·초록색 앞이면 뒤는? 앞 쪽의 맞은편 짝으로 푼다. 주황색은 틀림(무엇을 떠올릴지 알린다), 파란색이 맞음
  await goStep(page, 4);
  // 위(흰색, 칸 4)·앞(초록색, 칸 22) 센터 블럭만 보이고, 오른쪽(칸 13)은 가려 있다
  await expect(
    page.locator("[data-sticker]:not([data-sticker-hidden])"),
  ).toHaveCount(2);
  for (const cell of [4, 22])
    await expect(page.locator(`[data-sticker="${cell}"]`)).not.toHaveAttribute(
      "data-sticker-hidden",
      "",
    );
  await expect(page.locator('[data-sticker="13"]')).toHaveAttribute(
    "data-sticker-hidden",
    "",
  );
  const pick = page.locator('[data-act="quiz"]');
  await page.locator("[data-learn-quiz] [data-choice='1']").click();
  await expect(pick).not.toHaveAttribute("data-act-passed", "");
  await expect(pick).toContainText("초록색의 맞은편");
  await page.locator("[data-learn-quiz] [data-choice='2']").click();
  await expect(pick).toHaveAttribute("data-act-passed", "");
  await expect(pick).toContainText("빨간색이 오른쪽");
  await shot(page, "learn-color-scheme-quiz", info.project.name);

  // 분해·조립: 분해 → 축 → 센터(흰·초록은 먼저) → 엣지 둘 → 나머지 → 코너 하나 → 나머지
  await goStep(page, 5);
  const build = page.locator('[data-act="build"]');
  await build.locator("[data-build-start]").click();
  await expect(build).toHaveAttribute("data-build-phase", "core");
  await build.locator("[data-build-next]").click();
  const built = build.locator("[data-build-count]");
  await expect(built).toHaveAttribute("data-build-count", "2/6");
  const say = build.locator("[data-build-say]");
  // 노랑을 오른쪽에: 흰색 맞은편에 와야 한다
  await expect(build.locator("[data-build-pairs]")).toBeVisible();
  await page.locator('[data-sticker-cell="13"]').click();
  await expect(say).toHaveText("노란색은 흰색 맞은편에 위치해요.");
  await page.locator('[data-sticker-cell="31"]').click();
  await expect(built).toHaveAttribute("data-build-count", "3/6");
  // 빨강을 왼쪽에: 맞출 수 없는 큐브(거울)
  await page.locator('[data-sticker-cell="40"]').click();
  await expect(say).toContainText("맞출 수 없는 큐브");
  for (const cell of [13, 49, 40])
    await page.locator(`[data-sticker-cell="${cell}"]`).click();
  await expect(build).toHaveAttribute("data-build-phase", "edges");
  // 흰-초록(위 앞 가운데 7), 흰-빨강(위 오른쪽 가운데 5)
  for (const cell of [7, 5])
    await page.locator(`[data-sticker-cell="${cell}"]`).click();
  await build.locator("[data-build-fill]").click();
  await expect(build).toHaveAttribute("data-build-phase", "corners");
  await page.locator('[data-sticker-cell="8"]').click();
  await build.locator("[data-build-fill]").click();
  await expect(build).toHaveAttribute("data-act-passed", "");
  await expect(
    page.locator("[data-sticker-cell][data-sticker-hidden]"),
  ).toHaveCount(0);
});

test("배우기: 조각의 움직임은 센터 → 엣지 → 코너, 자리와 방향을 손으로 가른다", async ({
  page,
}, info) => {
  // 옛 주소의 옛 id(333-pieces)도 새 강 주소로 넘어가 새 단원으로 연다
  await page.goto("/cube/learn?lesson=333-pieces");
  await expect(page).toHaveURL(/\/cube\/learn\/333-piece-moves$/);
  await expect(page.locator("[data-cube-learn]")).toHaveAttribute(
    "data-cube-learn",
    "333-piece-moves",
  );
  const section = page.locator("[data-step-kind]");
  const find = page.locator('[data-act="find"]');

  // 따라가기 확인 1: F R 뒤 흰-초록 엣지 블럭은 위-오른쪽(윗면 칸 5). 원래 자리(칸 7)는 틀림
  await goStep(page, 4);
  await page.locator('[data-sticker-cell="7"]').click();
  await expect(find).not.toHaveAttribute("data-act-passed", "");
  await page.locator('[data-sticker-cell="5"]').click();
  await expect(find).toHaveAttribute("data-act-passed", "");
  // 따라가기 확인 2: R U2 뒤 흰-초록-빨강 코너 블럭은 위-앞-왼쪽(윗면 칸 6)
  await goStep(page, 5);
  await page.locator('[data-sticker-cell="8"]').click();
  await expect(find).not.toHaveAttribute("data-act-passed", "");
  const corner = page.locator('[data-sticker-cell="6"]');
  await expect(corner).toHaveAttribute("data-sticker-hidden", "");
  await corner.click();
  await expect(find).toHaveAttribute("data-act-passed", "");
  // 찾은 코너 블럭은 가리기가 풀려 색이 드러난다(3D도 같은 마스크를 쓴다)
  await expect(corner).not.toHaveAttribute("data-sticker-hidden", "");
  await shot(page, "learn-pieces-track", info.project.name);

  // U 한 번: 흰 면은 그대로인데 자리가 틀림. 윗면을 세 번 더 돌려(= U') 되돌린다
  await goStep(page, 7);
  await expect(section).toHaveAttribute("data-step-kind", "try");
  await expect(page.locator("[data-step-body]")).toContainText(
    "흰 면은 그대로 다 흰색",
  );
  await inputReady(page);
  await shot(page, "learn-pieces-u-once", info.project.name);
  // 표기는 3강에서 배운다: 힌트는 표기(U′) 대신 말로(2026-12-05 처음 온 사람 점검)
  await page.locator("[data-cube-hint-button]").click();
  await expect(page.locator("[data-cube-hint-words]")).toHaveText(
    "앞면 윗줄이 오른쪽으로 가게 윗면을 한 번 돌려요.",
  );
  const buttons = page.locator("[data-cube-buttons] button");
  for (let i = 0; i < 3; i++)
    await buttons.filter({ hasText: /^윗면$/ }).click();
  await expect(page.locator("[data-cube-try]")).toHaveAttribute(
    "data-cube-passed",
    "",
  );

  // 제자리가 아닌 엣지 블럭 세기: 뒤(칸 1)는 제자리, 앞·왼쪽·오른쪽(칸 7·3·5)이 틀린 자리
  await goStep(page, 8);
  const count = find.locator("[data-find-count]");
  await expect(count).toHaveAttribute("data-find-count", "0/3");
  await page.locator('[data-sticker-cell="1"]').click();
  await expect(find.getByRole("status")).toContainText("제자리예요");
  await expect(count).toHaveAttribute("data-find-count", "0/3");
  for (const cell of [7, 3, 5])
    await page.locator(`[data-sticker-cell="${cell}"]`).click();
  await expect(count).toHaveAttribute("data-find-count", "3/3");
  await expect(find).toHaveAttribute("data-act-passed", "");
  await shot(page, "learn-pieces-misplaced", info.project.name);

  // 평가: 한 면을 맞춘 상태는? (가) 흰 면만 흰색 / (나) 흰 블럭이 제자리
  await goStep(page, 9);
  const quiz = page.locator('[data-act="quiz"]');
  await expect(quiz.locator("[data-quiz-picture]")).toHaveCount(2);
  await page.locator("[data-learn-quiz] [data-choice='0']").click();
  await expect(quiz).not.toHaveAttribute("data-act-passed", "");
  await page.locator("[data-learn-quiz] [data-choice='1']").click();
  await expect(quiz).toHaveAttribute("data-act-passed", "");
  // 「바르게」(방향)는 다음 쪽에서 배운다: 흰색이 위를 보게(2026-12-05 처음 보는 독자 검토)
  await expect(quiz).toContainText("제자리에 흰색이 위를 보게");

  // 자리 × 방향 정리
  await goStep(page, 12);
  await expect(page.locator("[data-step-body]")).toContainText(
    "자리와 방향이 둘 다",
  );
  await page.locator("[data-learn-quiz] [data-choice='2']").click();
  await expect(quiz).toHaveAttribute("data-act-passed", "");
  await shot(page, "learn-pieces-place-turn", info.project.name);

  // 해 보기는 엣지 → 코너
  await goStep(page, 13);
  await expect(page.locator("[data-step-body]")).toContainText(
    "흰-초록 엣지 블럭만",
  );
});

test("배우기: 놀이판에서 모든 키로 돌려 보고, 다른 조각을 골라 따라간다", async ({
  page,
}, info) => {
  await useNotationKeys(page);
  await page.goto("/cube/learn/333-piece-moves");
  await goToStep(page, "play");
  const play = page.locator('[data-act="play"]');
  await inputReady(page);
  // 센터만 색: 큐브 그림에서 보이는 칸은 여섯
  const shown = page.locator("[data-sticker-cell]:not([data-sticker-hidden])");
  await expect(shown).toHaveCount(6);
  if (info.project.name === "desktop") {
    // 큐브 전체 돌리기(x)는 세지 않는다. 면·가운데 층·넓게 돌리기는 센다
    await page.keyboard.press("KeyX");
    await expect(play).toHaveAttribute("data-play-turns", "0");
    for (const k of ["KeyR", "Shift+KeyU", "KeyM", "Alt+KeyF"])
      await page.keyboard.press(k);
    await expect(play).toHaveAttribute("data-play-turns", "4");
    // 되돌리기(Backspace)도 한 수
    await page.keyboard.press("Backspace");
  } else {
    // 휴대폰: 표기를 배우기 전 강이라 단추 줄은 면 이름 여섯(가운데 층·큐브 돌리기 단추 없음, 2026-12-05 점검)
    const buttons = page.locator("[data-cube-buttons] button");
    await expect(buttons.filter({ hasText: /^M$|^x$/ })).toHaveCount(0);
    for (const b of ["오른쪽 면", "윗면", "앞면", "왼쪽 면", "아랫면"])
      await buttons.filter({ hasText: new RegExp(`^${b}$`) }).click();
  }
  await expect(play).toHaveAttribute("data-play-turns", "5");
  await expect(play).toHaveAttribute("data-act-passed", "");
  // 센터는 그대로 보인다
  await expect(shown).toHaveCount(6);
  // 다른 조각 보기: 코너 하나만 색(칸 셋)
  await play.locator('[data-play-choose="코너"]').click();
  await expect(shown).toHaveCount(3);
  // 처음으로
  await play.locator("[data-play-reset]").click();
  await expect(page.locator('[data-sticker-cell="8"]')).not.toHaveAttribute(
    "data-sticker-hidden",
    "",
  );
  await shot(page, "learn-pieces-play", info.project.name);
});

test("배우기: 놀이판 「모두 보기」는 켜고 끄는 스위치라 누를 때마다 켬·끔이 바뀐다", async ({
  page,
}, info) => {
  await useNotationKeys(page);
  await page.goto("/cube/learn/333-piece-moves");
  await goToStep(page, "play");
  const play = page.locator('[data-act="play"]');
  await inputReady(page);
  const shown = page.locator("[data-sticker-cell]:not([data-sticker-hidden])");
  const hidden = page.locator("[data-sticker-cell][data-sticker-hidden]");
  // 한 번 누르는 「처음으로」는 단추, 「모두 보기」는 스위치
  await expect(play.getByRole("button", { name: "처음으로" })).toHaveCount(1);
  await expect(play.getByRole("button", { name: "모두 보기" })).toHaveCount(0);
  const all = play.getByRole("switch", { name: "모두 보기" });
  await expect(all).toHaveAttribute("aria-checked", "false");
  await expect(shown).toHaveCount(6);
  await shot(page, "learn-play-all-off", info.project.name);

  await all.click();
  await expect(all).toHaveAttribute("aria-checked", "true");
  await expect(hidden).toHaveCount(0);
  await shot(page, "learn-play-all-on", info.project.name);

  await all.click();
  await expect(all).toHaveAttribute("aria-checked", "false");
  await expect(shown).toHaveCount(6);

  if (info.project.name === "desktop") {
    // 키보드: 초점을 두고 Space·Enter로 켜고 끈다. 큐브는 돌지 않는다
    await all.focus();
    await page.keyboard.press("Space");
    await expect(all).toHaveAttribute("aria-checked", "true");
    await expect(all).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(all).toHaveAttribute("aria-checked", "false");
    await expect(play).toHaveAttribute("data-play-turns", "0");
  }
});

test("배우기: 첫 층 코너는 세 색 센터로 넣을 칸을 고른다", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/333-first-corners-up");
  // 1번: 흰-초록-빨강이 들어갈 칸(흰 면 위, 위-앞-오른쪽) 누르기
  await goStep(page, 1);
  const find = page.locator('[data-act="find"]');
  // 앞면 왼쪽 위(18)는 위-앞-왼쪽 칸이라 틀림
  await page.locator('[data-sticker-cell="18"]').click();
  await expect(find.getByRole("status")).toContainText("센터 사이");
  // 앞면 오른쪽 위(20) = 위-앞-오른쪽 칸
  await page.locator('[data-sticker-cell="20"]').click();
  await expect(find).toHaveAttribute("data-act-passed", "");
  await shot(page, "learn-corner-slot", info.project.name);
});

test("배우기: 3×3을 아는 사람의 2×2는 코너만 보이는 3×3을 곁에 둔다", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/222-from333-corners");
  await expect(page.locator("[data-step-beside='3']")).toBeVisible();
  const quiz = page.locator('[data-act="quiz"]');
  await page.locator("[data-learn-quiz] [data-choice='0']").click();
  await expect(quiz).toHaveAttribute("data-act-passed", "");
  await shot(page, "learn-222-from333", info.project.name);
});

test("강 화면: 이동 경로는 해법 배우기 › 공식 해법 이름 두 칸이고(별칭 없음) 휴대폰에서도 한 줄이다", async ({
  page,
}) => {
  // 해법마다 강의가 하나라 강의 칸은 두지 않는다(같은 것을 두 번 말했다, 2026-11-28 사용자, docs/47 16-31). 해법 칸이
  // 돌아가는 길이다. 해법은 공식 이름 「○○ 해법」으로 부르고 별칭은 넣지 않는다(별칭은 해법 카드·해법 화면 머리에만)
  for (const [lesson, label, href] of [
    ["cfop-full", "CFOP 해법", "/cube/methods/cfop"],
    ["333-white-cross", "3×3 처음 맞추기 해법", "/cube/methods/beginner"],
    [
      // 첫 강 「3×3에서 2×2로」는 큐브의 기초로 옮겼다(docs/47 16-35)
      "222-from333-first-layer-up",
      "2×2(3×3을 아는 사람) 해법",
      "/cube/methods/222-from333",
    ],
    [
      "333-tf-twist",
      "처음 맞추기(코너 방향 먼저) 해법",
      "/cube/methods/beginner-twist-first",
    ],
    ["333-2look-intro", "2단계 OLL·PLL 해법", "/cube/methods/two-look"],
    ["bld-edges", "블라인드(올드 포흐만) 해법", "/cube/methods?m=bld-op"],
  ] as const) {
    await page.goto(`/cube/learn/${lesson}`);
    const crumbs = page.getByRole("navigation", { name: "이동 경로" });
    await expect(crumbs.locator("a")).toHaveText(["해법 배우기", label]);
    await expect(crumbs.locator("[data-lesson-method]")).toHaveAttribute(
      "href",
      href,
    );
    await expect(crumbs.locator("[data-lesson-back]")).toHaveText(label);
    await expect(crumbs).not.toContainText(/신광사|프리드리히/);
  }
  // 강 제목은 「n강 이름」(블라인드 강의는 블라인드란 → 지도 → 글자 붙이기 → 엣지 보내기)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "4강 엣지 보내기",
  );
  // 해법 카드가 없는 강의(3×3 십자와 F2L, docs/47 16-86)는 해법 칸 대신 「<강의 이름> 강의」 칸이 돌아가는 길
  await page.goto("/cube/learn/cfop-f2l-pair");
  const crossCrumbs = page.getByRole("navigation", { name: "이동 경로" });
  await expect(crossCrumbs.locator("a")).toHaveText([
    "해법 배우기",
    "3×3 십자와 F2L 강의",
  ]);
  await expect(crossCrumbs.locator("[data-lesson-back]")).toHaveAttribute(
    "href",
    "/cube/methods?m=333-cross-f2l",
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "5강 F2L 짝",
  );
  // 휴대폰 320·390에서 이동 경로는 한 줄(가장 긴 「처음 맞추기(코너 방향 먼저) 해법」). 글꼴이 다른 CI에서도 한 줄이게 폭의
  // 15% 넘게 남아야 한다(별칭을 넣었을 때는 맥에서만 한 줄이고 CI에서 두 줄이었다, 2026-11-28)
  for (const width of [320, 390])
    for (const lesson of ["333-tf-twist", "cfop-full"]) {
      await page.setViewportSize({ width, height: 700 });
      await page.goto(`/cube/learn/${lesson}`);
      const crumbs = page.getByRole("navigation", { name: "이동 경로" });
      await expect(crumbs.locator("[data-lesson-method]")).toBeVisible();
      expect(await renderedLines(crumbs), `${width} ${lesson}`).toHaveLength(1);
      expect(
        await lineSlack(crumbs, crumbs),
        `${width} ${lesson} 남는 폭`,
      ).toBeGreaterThan(0.15);
    }
});

test("강 화면 쪽 칸: 번호·종류·지금 쪽·마친 쪽을 칸 이름과 지금 쪽 줄로 읽는다", async ({
  page,
}) => {
  // 첫 쪽을 마치고 마지막 쪽을 보던 기기
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(
      "cube.learn.v1",
      JSON.stringify({
        lessons: {
          "cfop-f2l-pair": { passed: [], done: false, acted: [0], step: 10 },
        },
      }),
    );
  });
  await page.goto("/cube/learn/cfop-f2l-pair");
  const pages = page.getByRole("navigation", { name: "쪽" });
  // 「F2L 짝」은 기본 넣기 넷·자리 올렸다 내리기·다른 자리·다섯 갈래 표까지 열한 쪽(갈래 강 넷이 뒤를 잇는다, docs/47 16-87)
  await expect(pages.locator("[data-page-now]")).toHaveText(
    "11쪽 / 11쪽 · 문제",
  );
  await expect(pages.getByRole("button")).toHaveCount(11);
  await expect(pages.getByRole("button").first()).toHaveAccessibleName(
    "1쪽 찾아보기, 마침",
  );
  await expect(pages.getByRole("button").nth(1)).toHaveAccessibleName(
    "2쪽 문제",
  );
  await expect(pages.getByRole("button").last()).toHaveAccessibleName(
    "11쪽 문제, 지금 쪽",
  );
  await expect(pages.getByRole("button").last()).toHaveAttribute(
    "aria-current",
    "step",
  );
  // 아이콘 뜻을 따로 적은 줄은 없다(칸 자체가 말한다)
  await expect(page.locator("[data-step-legend]")).toHaveCount(0);
  await pages.getByRole("button", { name: "4쪽 따라 하기" }).click();
  await expect(pages.locator("[data-page-now]")).toHaveText(
    "4쪽 / 11쪽 · 따라 하기",
  );
});

test("F2L 갈래 강: 첫 쪽 표가 그 갈래 경우를 모두 보이고, 시연은 덩어리째, 강 끝은 그 갈래 연습과 다 익혔는지 확인으로 잇는다", async ({
  page,
}, info) => {
  // docs/47 16-87: 「F2L 짝」 뒤 갈래 강 넷이 41가지를 모두 가르친다
  await page.goto("/cube/learn/cfop-f2l-pair");
  // 자리 올렸다 내리기(9쪽) → 다른 자리(10쪽) → 다섯 갈래 표(11쪽)
  await goStep(page, 8);
  await shot(page, "learn-f2l-pair-trigger", info.project.name);
  await goStep(page, 9);
  await shot(page, "learn-f2l-pair-other-slot", info.project.name);
  await goStep(page, 10);
  await expect(
    page.locator('[data-sheet="beginner-f2l-look"] [data-sheet-case]'),
  ).toHaveCount(41);
  await shot(page, "learn-f2l-look", info.project.name);

  await page.goto("/cube/learn/333-f2l-side");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "6강 흰색이 옆인 코너 블럭",
  );
  await expect(
    page.locator('[data-sheet="beginner-f2l-side"] [data-sheet-case]'),
  ).toHaveCount(12);
  await shot(page, "learn-f2l-side-sheet", info.project.name);
  // 첫 시연: 모양 만들기 덩어리와 넣기 덩어리
  await goStep(page, 1);
  await expect(page.locator("[data-alg-chunk]")).toHaveCount(2);
  await expect(page.locator("[data-alg-chunk]").first()).toHaveAttribute(
    "data-alg-chunk",
    "U' R U R'",
  );
  await shot(page, "learn-f2l-side-demo", info.project.name);
  // 좌우를 뒤바꾼 해 보기
  await goStep(page, 2);
  await expect(page.locator("[data-step-kind]")).toHaveAttribute(
    "data-step-kind",
    "try",
  );
  await shot(page, "learn-f2l-side-try", info.project.name);

  // 자리에 박힌 블럭 하나: 맞바꾼 짝이 없는 시연 뒤 같은 모양 해 보기(맞바꾸면 어느 모양인지 이름을 댄다)
  await page.goto("/cube/learn/333-f2l-slot-one");
  await goStep(page, 6);
  await expect(page.locator("[data-step-kind]")).toHaveAttribute(
    "data-step-kind",
    "try",
  );
  await shot(page, "learn-f2l-slot-one-same-try", info.project.name);

  // 흰색이 위인 코너 블럭: 옆에 붙은 엣지 블럭은 옆면 스티커 색으로 가른다(첫 시연은 다름, 넷째 시연은 같음)
  await page.goto("/cube/learn/333-f2l-up");
  await shot(page, "learn-f2l-up-sheet", info.project.name);
  await goStep(page, 1);
  await expect(page.locator("main")).toContainText("색이 달라요");
  await shot(page, "learn-f2l-up-demo-differ", info.project.name);
  await goStep(page, 7);
  await expect(page.locator("main")).toContainText("색이 같아요");
  await shot(page, "learn-f2l-up-demo-same", info.project.name);

  // 마지막 갈래 강의 마지막 쪽: 갈래 연습과 다 익혔는지 확인
  await page.goto("/cube/learn/333-f2l-slot-both");
  const steps = page.locator(`${PAGES} button`);
  await goStep(page, (await steps.count()) - 1);
  await expect(page.locator("[data-lesson-drill]")).toHaveAttribute(
    "href",
    "/cube/train?set=f2l&group=f2l-slot-both",
  );
  await expect(
    page.locator('[data-lesson-check="f2l-slot-both"]'),
  ).toHaveAttribute(
    "href",
    "/cube/train?set=f2l&group=f2l-slot-both&mode=check",
  );
  await shot(page, "learn-f2l-slot-both-end", info.project.name);

  // 다 익혔는지 확인은 그 갈래 다섯만 낸다
  await page.goto("/cube/train?set=f2l&group=f2l-slot-both&mode=check");
  const check = page.locator("[data-check-set]");
  await expect(check).toHaveAttribute("data-check-set", "f2l");
  await expect(check).toHaveAttribute("data-check-scope", "5");
  await expect(page.locator("[data-check-label]")).toHaveText(
    "자리에 박힌 두 블럭",
  );
});

test("강은 아무 곳이나 자유롭게: 처음 온 기기에서 마지막 강의 마지막 쪽을 바로 연다", async ({
  page,
}) => {
  // 해법 배우기의 강 목록은 모두 링크(잠긴 칸 없음)
  await page.goto("/cube/methods?m=bld-op");
  const lessons = page.locator('[data-course-screen="bld-op"] [data-lesson]');
  await expect(lessons.first()).toBeVisible();
  for (const a of await lessons.all()) {
    await expect(a).toHaveAttribute("href", /^\/cube\/learn\//);
    await expect(a).not.toHaveAttribute("aria-disabled", /.*/);
  }
  // 진도가 없어도 마지막 강을 열고, 마지막 쪽으로 바로 간다
  await lessons.last().click();
  await expect(page.locator("main")).toHaveAttribute(
    "data-cube-learn",
    "bld-parity",
  );
  const buttons = page.locator(`${PAGES} button`);
  await expect(buttons.and(page.locator(":disabled"))).toHaveCount(0);
  const count = await buttons.count();
  await goStep(page, count - 1);
  // 마지막 쪽에서 「강 끝내기」가 눌리고 다음 강의 추천은 막지 않는다
  await page.locator("[data-lesson-done]").click();
  await expect(page.locator("[data-lesson-done]")).toHaveText("끝낸 강 ✓");
});

test("강 안 작은 그림(경우 표·단계 띠)은 큐브 하나 + 거울 판이고, 해 보기 「거울」 스위치를 끄면 그림 둘로 돌아간다", async ({
  page,
}) => {
  // 흰 엣지 블럭 여섯 모양: 비스듬한 큐브에 거울 판. 「아래 층, 흰색이 아래」의 흰 칸은 아래 판에 보인다
  await page.goto("/cube/learn/333-white-cross");
  const sheet = page.locator('[data-sheet="beginner-cross-look"]');
  await goStep(page, 2);
  await expect(sheet.locator("[data-cube-poster-mirror]")).toHaveCount(6);
  await expect(
    sheet.locator(
      '[data-sheet-case="down"] [data-mirror-face="-y"][data-poster-mirror="0"]',
    ),
  ).toHaveCount(1);
  // 단계 띠: 칸마다 큐브 하나(뒤쪽 그림 없이)
  await page.goto("/cube/learn/333-beginner-map");
  await goToStep(page, "quiz");
  const strip = page.locator("[data-stage-strip]");
  await expect(strip.locator('[data-cube-posters="mirror"]')).toHaveCount(7);
  await expect(strip.locator("[data-cube-poster]")).toHaveCount(7);

  // 해 보기 큐브 곁 「거울」 스위치를 끈 저장값(`backViewShown`)이면 강의 그림도 거울을 떼고 그림 둘로.
  // 이 시험은 3D를 꺼서 스위치가 보이지 않으니 저장값을 바로 쓴다(스위치는 cube-solo가 본다)
  await page.evaluate(() =>
    localStorage.setItem(
      "cube.settings.v1",
      JSON.stringify({ version: 1, backViewShown: false }),
    ),
  );
  await page.goto("/cube/learn/333-white-cross");
  await goStep(page, 2);
  await expect(sheet.locator("[data-cube-poster]")).toHaveCount(6);
  await expect(sheet.locator("[data-cube-poster-mirror]")).toHaveCount(0);
  await page.goto("/cube/learn/333-beginner-map");
  await goToStep(page, "quiz");
  await expect(strip.locator("[data-cube-poster]")).toHaveCount(14);
});

test("휴대폰 강 화면: 쪽 넘기는 줄은 화면 아래에 붙고, 쪽 칸·단계 칩·이동 경로·단추는 누르는 자리 44px 이상, 큐브 양옆에 화면을 넘길 여백", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  // 2026-12-05 처음 온 사람 점검: 「다음」이 첫 화면 아래(y≈1150)였고, 쪽 칸 26×28·칩 24×23·경로 링크 16px였다
  await page.goto("/cube/learn?lesson=333-white-cross");
  const viewport = page.viewportSize() as { width: number; height: number };
  const next = page.locator("[data-step-next]");
  const nb = (await next.boundingBox()) as { y: number; height: number };
  expect(nb.y + nb.height).toBeLessThanOrEqual(viewport.height);
  expect(nb.height).toBeGreaterThanOrEqual(44);
  const tall = async (sel: string) => {
    await expect(page.locator(sel)).not.toHaveCount(0);
    return page
      .locator(sel)
      .evaluateAll((els) =>
        els.map((el) => Math.round(el.getBoundingClientRect().height)),
      );
  };
  for (const h of await tall("[data-lesson-pages] li button"))
    expect(h).toBeGreaterThanOrEqual(44);
  for (const h of await tall("[data-stage] > a > span"))
    expect(h).toBeGreaterThanOrEqual(44);
  // 이동 경로 링크는 보이는 줄 높이는 그대로, 위아래 안쪽 여백으로 누르는 자리만 넓힌다
  for (const h of await tall("[data-lesson-crumbs] a"))
    expect(h).toBeGreaterThanOrEqual(44);
  // 마지막 쪽은 끝내기·다음 강 단추가 여럿이라 붙이지 않는다
  await goStep(page, 23);
  await expect(page.locator("[data-lesson-nav]")).not.toHaveCSS(
    "position",
    "sticky",
  );
  // 큐브 양옆 16px는 화면을 넘길 수 있는 자리(큐브가 받는 밀기 밖). 돌리는 큐브(놀이판)로 본다
  await page.goto("/cube/learn?lesson=333-piece-moves");
  const stage = page.locator("[data-act='play'] [data-stage-box]");
  await expect(stage).toHaveCSS("padding-left", "16px");
  // 큐브를 화면에 들이면 아래에 붙은 쪽 넘김 줄 위에 놓인다(줄 밑에 가려지면 손가락 끌기가 줄에 떨어졌다, #549)
  await stage.scrollIntoViewIfNeeded();
  const sb = (await stage.boundingBox()) as { y: number; height: number };
  const navBox = (await page.locator("[data-lesson-nav]").boundingBox()) as {
    y: number;
  };
  expect(sb.y + sb.height).toBeLessThanOrEqual(navBox.y);
});

test("실물 큐브로 따라 하기: 해 보기 쪽에 접어 둔 「내 큐브로 같은 상황 만들기」, 표기를 배우기 전 강은 말로", async ({
  page,
}) => {
  // 2026-12-05 처음 온 사람 점검: 시연·해 보기의 상황을 실물 큐브로 만들 길이 없었다
  await page.goto("/cube/learn/333-piece-moves");
  await goToStep(page, "try");
  const real = page.locator("[data-real-setup]");
  await expect(real).toHaveAttribute("data-real-setup", "words");
  // 처음에는 접혀 있다
  await expect(real.locator("[data-real-setup-moves]")).toBeHidden();
  await real.locator("summary").click();
  await expect(real.locator("[data-real-setup-moves]")).toHaveText(
    "앞면 윗줄이 왼쪽으로 가게 윗면을 한 번 돌려요.",
  );
  // 표기를 배운 뒤(3강)는 공식으로
  await page.goto("/cube/learn/333-notation");
  await goToStep(page, "try");
  await expect(real).toHaveAttribute("data-real-setup", "moves");
  await real.locator("summary").click();
  await expect(real.locator("[data-real-setup-moves]")).toHaveText("R");
  // 보기만 하는 쪽(문제)에는 없다
  await goToStep(page, "quiz");
  await expect(real).toHaveCount(0);
});
