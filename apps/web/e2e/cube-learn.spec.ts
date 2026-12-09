import {
  goStep,
  goToStep,
  inputReady,
  keysFor,
  no3d,
  PAGES,
  shot,
  useNotationKeys,
} from "./cube";
import { expect, test } from "./test";
import {
  everyPixel,
  middotSplits,
  openBracketSplits,
  overflowingGlue,
} from "./word-wrap";

/**
 * 큐브 배우기의 해 보기·시연(/cube/learn, docs/47 8절). 고르기·조각 찾기 단계는 cube-learn-acts, 훈련·핑거
 * 트릭은 cube-train이 본다(한 파일이 길어 CI 조각에 고르게 나뉘도록 나눴다, 2026-11-04).
 * 「표기」 배치로 친다(R = R, Shift+R = R', 두 번 = R2). 움직임 줄이기라 장면 회전은 바로 끝난다.
 * 3D 그림은 보지 않으므로 끄고(`no3d`) 큐브 그림(SVG)으로 본다. 키 입력은 입력 준비를 기다린다.
 */

test.beforeEach(({ page }) => no3d(page));

// 강·해법 화면 주소(docs/47 16-77): 강마다 `/cube/learn/<id>`, 해법 화면은 `/cube/methods/<id>`. 이미 퍼진 옛 쿼리 주소는
// 새 주소로 넘어가고(뒤로 가기에 옛 주소가 남지 않게 바꿔치기), 진도는 강 id로 그대로 이어진다
test("옛 강·해법 주소는 새 주소로 넘어가고, 강은 이 기기 진도의 쪽부터 연다", async ({
  page,
}, info) => {
  // 3강 「표기 읽기」 둘째 쪽(번호 1)을 마지막으로 본 기기
  await page.addInitScript(() =>
    localStorage.setItem(
      "cube.learn.v1",
      JSON.stringify({
        lessons: { "333-notation": { passed: [], done: false, step: 1 } },
        last: "333-notation",
      }),
    ),
  );
  await page.goto("/cube/learn?lesson=333-notation");
  await expect(page).toHaveURL(/\/cube\/learn\/333-notation$/);
  await expect(page.locator("main")).toHaveAttribute(
    "data-cube-learn",
    "333-notation",
  );
  await expect(page.locator("[data-lesson-title]")).toHaveText("3강 표기 읽기");
  // 마지막으로 본 둘째 쪽부터
  await expect(page.locator("section[data-step]")).toHaveAttribute(
    "data-step",
    "1",
  );
  await shot(page, "learn-old-url", info.project.name);

  // 옛 이름의 강도 지금 강으로
  await page.goto("/cube/learn?lesson=333-yellow-cross");
  await expect(page).toHaveURL(/\/cube\/learn\/333-ll-cross$/);

  // 옛 해법 화면 주소
  await page.goto("/cube/methods?method=cfop");
  await expect(page).toHaveURL(/\/cube\/methods\/cfop$/);
  await expect(page.locator("[data-method-back]")).toBeVisible();
  // 「← 해법 목록」은 해법 배우기 첫 화면의 그 해법 크기 탭으로
  await page.locator("[data-method-back]").click();
  await expect(page).toHaveURL(/\/cube\/methods\?n=3$/);
});

test("강 주소의 HTML에는 스크립트 전에도 강 제목·한 줄 소개·첫 쪽 글이 들어 있다", async ({
  request,
}) => {
  const html = await (await request.get("/cube/learn/333-ll-cross")).text();
  expect(html).toContain(
    "<title>노란 십자 · 3×3 처음 맞추기 해법 · 큐브 맞추기</title>",
  );
  expect(html).toContain('<link rel="canonical"');
  expect(html).toContain("6강 노란 십자");
  expect(html).toContain("아래 두 층이 다 맞았어요.");
});

test(
  "배우기: 첫 해보기 단원에서 힌트를 따라 치면 통과한다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await useNotationKeys(page);
    // 옛 과정 목록 주소는 해법 배우기로 넘어간다(docs/47 16-6·16-26·16-27)
    await page.goto("/cube/learn");
    await expect(page).toHaveURL(/\/cube\/methods$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "해법 배우기",
    );
    await expect(page).toHaveTitle("해법 배우기 · 큐브 맞추기");
    // 기초 단원은 해법 목록에 없다(큐브의 기초 페이지에 있다)
    await expect(page.locator('[data-lesson="333-notation"]')).toHaveCount(0);
    await expect(page.locator("[data-card]").first()).toBeVisible();
    await shot(page, "learn-list", info.project.name);
    // 해법 화면에 강과 연습이 함께(docs/47 16-42)
    await page.locator('[data-card="beginner"]').click();
    await expect(
      page.locator(
        '[data-course-practice="333-beginner"] [data-practice="practice"][href="/cube/train?set=beginner-cross"]',
      ),
    ).toHaveCount(1);

    await page.goto("/cube/basics");
    await page.locator('[data-lesson="333-notation"]').click();
    await expect(page.locator("main")).toHaveAttribute(
      "data-cube-learn",
      "333-notation",
    );
    // 시연 단계 하나 보기
    await goToStep(page, "demo");
    await expect(page.locator("[data-cube-demo]")).toBeVisible();
    await shot(page, "learn-demo", info.project.name);
    await goToStep(page, "try");
    await inputReady(page);

    // 키보드 조작은 데스크톱만
    await page.locator("[data-cube-hint-button]").click();
    const hint = (await page
      .locator("[data-cube-hint]")
      .getAttribute("data-cube-hint")) as string;
    for (const k of keysFor(hint)) await page.keyboard.press(k);
    await expect(page.locator("[data-cube-pass]")).toBeVisible();
    await expect(page.locator("[data-cube-try]")).toHaveAttribute(
      "data-cube-passed",
      "",
    );
    await shot(page, "learn-try-passed", info.project.name);

    // 진도가 이 기기에 남는다(단원 id는 기초로 옮기기 전 그대로)
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("cube.learn.v1") ?? "{}").lessons?.[
            "333-notation"
          ]?.passed?.length,
      ),
    ).toBe(1);
    // 기초 단원의 돌아가기는 큐브의 기초로
    await expect(page.locator("[data-lesson-back]")).toHaveText("큐브의 기초");
    await expect(page.locator("[data-lesson-back]")).toHaveAttribute(
      "href",
      "/cube/basics",
    );
  },
);

/** 「두 손」 배치(기본)의 면 수 → 키캡 글(keys/move-keys.ts `keycapLabel`) */
const TWO_HAND: Record<string, string> = {
  R: "I",
  "R'": "K",
  L: "D",
  "L'": "E",
  U: "J",
  "U'": "F",
  D: "S",
  "D'": "L",
  F: "H",
  "F'": "G",
  B: "W",
  "B'": "O",
};
const twoHandCaps = (move: string) => {
  const base = TWO_HAND[move.replace(/2$/, "")] as string;
  return move.endsWith("2") ? `${base} ${base}` : base;
};

test("배우기: 「두 손」 배치면 시연·힌트·따라 하기에 그 키를 함께 보인다(R → I)", async ({
  page,
}, info) => {
  // 키 배치를 저장하지 않으면 「두 손」
  await page.goto("/cube/learn/333-notation");
  const desktop = info.project.name === "desktop";
  await goToStep(page, "demo");
  const demo = page.locator("[data-cube-demo]");
  const first = demo.locator("[data-move-chip]").first();
  const firstMove = (await first.getAttribute("data-move-chip")) as string;
  // 시연은 「보기」 먼저: 키캡 없이 보고, 「해 보기」에서 내 키를 보인다
  await expect(page.locator('[data-demo-phase="see"]')).toBeVisible();
  await expect(demo.locator("[data-move-keys]")).toHaveCount(0);
  await expect(page.locator("[data-step-body] [data-move-keys]")).toHaveCount(
    0,
  );
  await shot(page, "learn-keys-demo", info.project.name);
  const toTurn = page.locator("[data-demo-turn]");
  if ((await toTurn.count()) > 0) {
    await toTurn.click();
    await expect(page.locator('[data-demo-phase="do"]')).toBeVisible();
    const caps = page.locator('[data-act="turn"] [data-move-keys]');
    if (desktop)
      await expect(caps.first()).toHaveAttribute(
        "data-move-keys",
        twoHandCaps(firstMove),
      );
    else await expect(caps).toHaveCount(0);
  }

  await goToStep(page, "try");
  await inputReady(page);
  await page.locator("[data-cube-hint-button]").click();
  const hint = page.locator("[data-cube-hint]");
  const move = (await hint.getAttribute("data-cube-hint")) as string;
  if (!desktop) {
    // 휴대폰은 키캡 없이 표기만
    await expect(hint.locator("[data-move-keys]")).toHaveCount(0);
    await shot(page, "learn-keys-hint", info.project.name);
    return;
  }
  const caps = twoHandCaps(move);
  await expect(hint.locator("[data-move-keys]")).toHaveAttribute(
    "data-move-keys",
    caps,
  );
  // 키 그림에서 칠 키가 빛난다
  const code = `Key${caps.split(" ")[0]}`;
  await expect(page.locator(`[data-key="${code}"][data-key-want]`)).toHaveCount(
    1,
  );
  await shot(page, "learn-keys-hint", info.project.name);
  for (const k of caps.split(" ")) await page.keyboard.press(`Key${k}`);
  await expect(page.locator("[data-cube-pass]")).toBeVisible();

  // 따라 하기: 본문 속 수와 칠 수에도 같은 키
  await goToStep(page, "turn");
  await inputReady(page);
  const turn = page.locator('[data-act="turn"] [data-move-keys]');
  await expect(turn).toHaveCount(1);
  const turnCaps = (await turn.getAttribute("data-move-keys")) as string;
  await expect(
    page.locator("[data-step-body] [data-move-keys]").first(),
  ).toBeVisible();
  for (const k of turnCaps.split(" ")) await page.keyboard.press(`Key${k}`);
  await expect(page.locator('[data-act="turn"]')).toHaveAttribute(
    "data-act-passed",
    "",
  );
});

test("배우기 본문: 수 칩 바로 뒤 조사는 칩과 같은 줄에 남는다(「U / 를」로 끊기지 않게)", async ({
  page,
}, info) => {
  // 표기 읽기 강은 시연·따라 하기 본문에 「U를 돌리면」·「L을 쳐 보세요」처럼 칩 뒤 조사가 여럿 있다
  await page.goto("/cube/learn/333-notation");
  const body = page.locator("[data-step-body]");
  const pages = await page.locator(`${PAGES} li`).count();
  let pairs = 0;
  const split: string[] = [];
  for (let at = 0; at < pages; at++) {
    await goStep(page, at);
    // 본문 폭을 바꿔 가며 칩과 뒤 조사 첫 글자가 같은 줄인지 잰다(칩은 한 덩이라 그 사이가 줄바꿈 자리가 되기 쉽다)
    const seen = await body.evaluate((el, step) => {
      const out: string[] = [];
      let n = 0;
      const box = el as HTMLElement;
      for (let w = 200; w <= 420; w += 4) {
        box.style.maxWidth = `${w}px`;
        for (const chip of box.querySelectorAll("[data-move-chip]")) {
          const next = chip.nextSibling;
          if (!next || next.nodeType !== Node.TEXT_NODE) continue;
          if (!/^[가-힣]/.test(next.textContent ?? "")) continue;
          n++;
          const r = document.createRange();
          r.setStart(next, 0);
          r.setEnd(next, 1);
          const ch = r.getBoundingClientRect();
          const c = chip.getBoundingClientRect();
          if (ch.top >= c.bottom || ch.bottom <= c.top)
            out.push(
              `${step + 1}쪽 ${w}px: ${chip.getAttribute("data-move-chip")} / ${next.textContent?.[0]}`,
            );
        }
      }
      box.style.maxWidth = "";
      return { out, n };
    }, at);
    pairs += seen.n;
    split.push(...seen.out);
  }
  expect(pairs, "칩 뒤 조사 자리를 하나도 재지 않았다").toBeGreaterThan(0);
  expect(split).toEqual([]);
  await shot(page, "learn-chip-josa", info.project.name);
});

test("배우기 본문: 가운뎃점과 여는 괄호는 앞 글자·칩과 같은 줄에 남는다(「오른쪽 / ·왼쪽」, 「R / ·L」, 「x / (큐브」로 끊기지 않게)", async ({
  page,
}, info) => {
  // 4×4를 3×3처럼 강 본문에 「Rw·Lw」·「오른쪽·왼쪽」·「R·L」처럼 칩과 한글 사이 「·」와, 「x(큐브」·「요(3×3에서는」처럼
  // 낱말 바로 뒤 여는 괄호가 여럿 있다
  await page.goto("/cube/learn/444-as-333");
  const body = page.locator("[data-step-body]");
  const pages = await page.locator(`${PAGES} li`).count();
  const widths = everyPixel(200, 420);
  const checked = { dot: 0, open: 0 };
  const split: string[] = [];
  for (let at = 0; at < pages; at++) {
    await goStep(page, at);
    const dot = await middotSplits(body, widths);
    const open = await openBracketSplits(body, widths);
    checked.dot += dot.checked;
    checked.open += open.checked;
    split.push(...[...dot.split, ...open.split].map((s) => `${at + 1}쪽 ${s}`));
  }
  expect(checked.dot, "「·」 자리를 하나도 재지 않았다").toBeGreaterThan(0);
  expect(checked.open, "여는 괄호 자리를 하나도 재지 않았다").toBeGreaterThan(
    0,
  );
  expect(split).toEqual([]);
  await body.evaluate((el) => {
    (el as HTMLElement).style.maxWidth = "220px";
  });
  await shot(page, "learn-middot", info.project.name);
});

test("배우기 본문: 줄바꿈 없는 묶음은 좁은 본문에서도 넘치지 않는다(긴 괄호 낱말은 닫는 괄호와 조사만 묶는다)", async ({
  page,
}) => {
  // ZZ 엣지 방향 강 5쪽 「자리(앞-오른쪽·앞-왼쪽·위-앞·아래-앞)에」(24자)를 통째로 묶어 본문 200px에서 261px로 넘쳤다
  await page.goto("/cube/learn/zz-eo");
  const body = page.locator("[data-step-body]");
  const pages = await page.locator(`${PAGES} li`).count();
  let checked = 0;
  const over: string[] = [];
  for (let at = 0; at < pages; at++) {
    await goStep(page, at);
    // 상한 12자는 한글 12자(240px)가 휴대폰 글 상자(약 300px)에 들어가게 정한 것이라 240px부터 잰다. 더 좁으면 상한 안의
    // 묶음도 넘친다(CI 리눅스 글꼴에서 키캡을 단 「R·U·L·D만」이 200px 본문에 202px)
    const seen = await overflowingGlue(body, everyPixel(240, 300));
    checked += seen.checked;
    over.push(...seen.over.map((s) => `${at + 1}쪽 ${s}`));
  }
  expect(checked, "묶음을 하나도 재지 않았다").toBeGreaterThan(0);
  expect(over).toEqual([]);
});

test("배우기: 크기별 해법 목록과 ZZ 엣지 방향 해 보기", async ({
  page,
}, info) => {
  await useNotationKeys(page);
  await page.goto("/cube/methods");
  const size3 = page.locator('[data-course-size="3"]');
  await expect(size3.locator('[data-card="roux"]')).toBeVisible();
  await expect(size3.locator('[data-card="zz"]')).toBeVisible();
  // 크기 탭: 4×4를 고르면 4×4 해법만
  await page.locator('[data-size-tab="4"]').click();
  await expect(
    page.locator('[data-course-size="4"] [data-card="444-yau"]'),
  ).toBeVisible();
  await expect(page.locator('[data-course-size="3"]')).toHaveCount(0);
  await page.locator('[data-size-tab="3"]').click();

  // ZZ 해법 화면의 EO라인 걸음 아래 엣지 방향 강으로
  await page.locator('[data-card="zz"]').click();
  await page
    .locator('[data-step-group="eoline"] [data-lesson="zz-eo"]')
    .click();
  await goToStep(page, "try");
  await inputReady(page);
  await shot(page, "learn-zz-eo", info.project.name);
});

test(
  "배우기: 야우 흰 십자 셋을 나눈 단계(쥐기 문제 → 줄 문제 → 2U' 한 수)",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await page.goto("/cube/learn/yau-cross3");
    const quiz = page.locator('[data-act="quiz"]');
    await goStep(page, 3);
    await expect(page.locator("[data-step-body]")).toContainText(
      "넣을 자리를 앞으로",
    );
    await page.locator("[data-learn-quiz] [data-choice='2']").click();
    await expect(quiz).toHaveAttribute("data-act-passed", "");
    await goStep(page, 4);
    await expect(page.locator("[data-step-body]")).toContainText("위 자리");
    await page.locator("[data-learn-quiz] [data-choice='1']").click();
    await expect(quiz).toHaveAttribute("data-act-passed", "");
    await goToStep(page, "turn");
    await inputReady(page);
    // 2U'는 기본 「두 손」 배치에서 키 표시가 「키 없음」이라 표기 단추 줄로 친다
    const buttons = page.locator("[data-cube-buttons]");
    await buttons.getByRole("switch", { name: "' 반대" }).click();
    await buttons.getByRole("button", { name: "2U'", exact: true }).click();
    await expect(page.locator('[data-act="turn"]')).toHaveAttribute(
      "data-act-passed",
      "",
    );
    await shot(page, "learn-yau-cross-turn", info.project.name);
  },
);

test("배우기: 야우 엣지 묶기 시연", async ({ page }, info) => {
  await page.goto("/cube/learn/yau-edges");
  await goToStep(page, "demo");
  await expect(page.locator("[data-cube-demo]")).toBeVisible();
  await shot(page, "learn-yau-demo", info.project.name);
});

test(
  "배우기: 야우 3×3처럼 끝내기의 PLL 패리티 문제 → 시연",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await page.goto("/cube/learn/yau-finish");
    await goStep(page, 2);
    await expect(page.locator("[data-step-body]")).toContainText("PLL 패리티");
    await page.locator("[data-learn-quiz] [data-choice='0']").click();
    await expect(page.locator('[data-act="quiz"]')).toHaveAttribute(
      "data-act-passed",
      "",
    );
    await goStep(page, 3);
    await expect(page.locator("[data-cube-demo]")).toBeVisible();
    await shot(page, "learn-yau-pll-parity", info.project.name);
  },
);

test(
  "배우기: 루 해 보기(가운데 층 M)",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await useNotationKeys(page);
    await page.goto("/cube/learn/roux-intro");
    await expect(page.locator("main")).toHaveAttribute(
      "data-cube-learn",
      "roux-intro",
    );
    await goToStep(page, "try");
    await inputReady(page);

    // 키보드 조작은 데스크톱만
    // 힌트는 한 수씩 보여 준다(M' U2 M, 세 수)
    for (let i = 0; i < 3; i++) {
      await page.locator("[data-cube-hint-button]").click();
      const hint = page.locator("[data-cube-hint]");
      await expect(hint).toHaveCount(1);
      for (const k of keysFor(
        (await hint.getAttribute("data-cube-hint")) ?? "",
      ))
        await page.keyboard.press(k);
    }
    await expect(page.locator("[data-cube-pass]")).toBeVisible();
    await shot(page, "learn-roux-passed", info.project.name);
  },
);

test(
  "배우기: 흰 십자 경우별 해 보기(흰색이 옆, 옆으로 옮겨 세우고 올린 뒤 되돌리기)",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await useNotationKeys(page);
    await page.goto("/cube/learn/333-white-cross");
    // 8번: 빨강 센터 밑에서 흰색이 옆을 보는 엣지를 빨강 센터를 앞으로 돌려 쥐고(y) 옆으로 옮겨(D) 세우고(R)
    // 올리고(F') 되돌린다(R')
    await goStep(page, 8);
    const section = page.locator("[data-step-kind]");
    await expect(section).toHaveAttribute("data-step-kind", "try");
    await expect(section).toContainText("빨강 센터를 앞으로");
    await inputReady(page);
    await shot(page, "learn-cross-case", info.project.name);

    // 키보드 조작은 데스크톱만
    // 힌트는 한 수씩 보여 준다(y D R F' R')
    for (const want of ["y", "D", "R", "F'", "R'"]) {
      await page.locator("[data-cube-hint-button]").click();
      const hint = page.locator("[data-cube-hint]");
      await expect(hint).toHaveAttribute("data-cube-hint", want);
      for (const k of keysFor(want)) await page.keyboard.press(k);
    }
    await expect(page.locator("[data-cube-try]")).toHaveAttribute(
      "data-cube-passed",
      "",
    );
  },
);

test("배우기: 안전한 회전(반대 면은 십자 그대로, 맞춘 면은 어긋남)", async ({
  page,
}, info) => {
  await useNotationKeys(page);
  await page.goto("/cube/learn/333-safe-turns");
  const section = page.locator("[data-step-kind]");
  const turn = page.locator('[data-act="turn"]');
  const desktop = info.project.name === "desktop";
  // 0번: 반대 면(아랫면) 돌리기
  await expect(section).toHaveAttribute("data-step-kind", "turn");
  await expect(section).toContainText("「반대 면」");
  await inputReady(page);
  await shot(page, "learn-safe-turn", info.project.name);
  // 이름(안전한 회전·위험한 회전)은 직접 돌려 본 뒤에 알린다
  if (desktop) {
    for (const k of keysFor("D")) await page.keyboard.press(k);
    await expect(turn).toHaveAttribute("data-act-passed", "");
    await expect(turn).toContainText("「안전한 회전」");
  }
  // 1번: 맞춘 면 돌리기
  await goStep(page, 1);
  await expect(section).toContainText("맞춘 면을 돌려");
  await inputReady(page);
  if (desktop) {
    for (const k of keysFor("U")) await page.keyboard.press(k);
    await expect(turn).toHaveAttribute("data-act-passed", "");
    await expect(turn).toContainText("「위험한 회전」");
  }
  await shot(page, "learn-danger-turn", info.project.name);
  // 2번: 되돌리기(목표 판정)
  await goStep(page, 2);
  await expect(section).toHaveAttribute("data-step-kind", "try");
  await inputReady(page);
  if (desktop) {
    for (const k of keysFor("U'")) await page.keyboard.press(k);
    await expect(page.locator("[data-cube-try]")).toHaveAttribute(
      "data-cube-passed",
      "",
    );
  }
  await shot(page, "learn-safe-undo", info.project.name);
  // 3번: 옆면(앞면)을 돌렸다 되돌리기
  await goStep(page, 3);
  await expect(section).toHaveAttribute("data-step-kind", "turn");
  await inputReady(page);
  if (desktop) {
    for (const k of keysFor("F F'")) await page.keyboard.press(k);
    await expect(turn).toHaveAttribute("data-act-passed", "");
    await expect(turn).toContainText("흐트러뜨렸다가 되돌리는");
  }
  // 4번: 고르기
  await goStep(page, 4);
  const quiz = page.locator('[data-act="quiz"]');
  await page.locator("[data-learn-quiz] [data-choice='0']").click();
  await expect(quiz).not.toHaveAttribute("data-act-passed", "");
  await page.locator("[data-learn-quiz] [data-choice='1']").click();
  await expect(quiz).toHaveAttribute("data-act-passed", "");
  await shot(page, "learn-safe-quiz", info.project.name);
});
