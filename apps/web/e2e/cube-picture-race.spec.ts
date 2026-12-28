import {
  firstBotPlanned,
  installClock,
  no3d,
  presetCurrentSize,
  shot,
} from "./cube";
import { ONLY_DESKTOP } from "./projects";
import { expect, fastForwardUntil, speedUpAnimations, test } from "./test";

/**
 * 그림 큐브 대결(docs/47 16-67): 방 설정 「종류」 칩, 그림 판의 화살표(내 큐브·상대 작은 큐브·다시 보기), 컴퓨터가 센터까지
 * 맞춰 끝냄. 3D 그림은 끄고 무늬는 3D를 못 그릴 때의 큐브 그림(`data-picture-mark`)으로 본다. 컴퓨터 시간은 시계를 감아
 * 기다린다(`fastForwardUntil`). 컴퓨터와 대결은 섞기 씨앗을 정한다(`SEED`).
 */

/**
 * 컴퓨터가 마지막 층을 맞춘 뒤 센터 방향을 따로 맞추는 섞기. 무작위로 섞으면 드물게 한 수에 함께 맞아 구간 표에 「윗층」(`ll`)
 * 칸이 없다. 이 성질은 단위 시험 vs-seed.test.ts가 본다(바꾸면 함께 바꾼다)
 */
const SEED = "picture-1";

const SCRAMBLE_TIMEOUT = 60_000;
const ARROW = 'svg[data-picture-mark="arrow"]';

test.describe("그림 큐브 대결", { tag: ONLY_DESKTOP }, () => {
  test("컴퓨터와 대결: 종류 「그림」을 고르면 모든 큐브에 화살표, 컴퓨터가 센터까지 맞춰 끝나고 다시 보기에도 화살표", async ({
    page,
  }, info) => {
    await no3d(page);
    await presetCurrentSize(page, 3);
    await page.addInitScript((s) => {
      const w = window as unknown as Record<string, unknown>;
      w.__cubeTestHooks = true;
      w.__cubeVsSeed = s;
    }, SEED);
    await installClock(page);
    await page.goto("/cube/vs");
    await speedUpAnimations(page);
    const kind = page.locator("[data-cube-kind]");
    await expect(kind).toHaveAttribute("data-value", "normal");
    await kind.locator('[data-kind-option="picture"]').click();
    await expect(kind).toHaveAttribute("data-value", "picture");
    // 그림 판은 핸디캡 「목표」를 쓰지 않는다
    await expect(page.locator("[data-cube-vs-goal]")).toHaveCount(0);
    await page.getByRole("button", { name: "초고수", exact: true }).click();
    await shot(page, "picture-vs-setup", info.project.name);
    await page.locator("[data-cube-vs-start]").click();

    await expect(page.locator("[data-cube-race-phase]")).toHaveAttribute(
      "data-cube-race-phase",
      "inspect",
      { timeout: SCRAMBLE_TIMEOUT },
    );
    // 내 큐브와 상대 작은 큐브 모두 센터에 화살표
    await expect(
      page.locator(`[data-cube-stage] ${ARROW}`).first(),
    ).toBeVisible();
    await expect(
      page.locator(`[data-cube-peer="bot1"] ${ARROW}`).first(),
    ).toBeVisible();
    await firstBotPlanned(page);
    await shot(page, "picture-vs-race", info.project.name);

    // 초고수 컴퓨터가 센터까지 맞춘다. 결과 상자는 그때 생기니 그 전에 속성을 읽어 기다리지 않는다. 느린 기기는 감을
    // 때마다 한 수만 두므로, 잰 것 가운데 가장 긴 풀이(큐브 돌리기를 빼고 116수, docs/47 16-67)도 제한 시간(3×3 5분)
    // 전에 끝나게 조금씩 감는다. 못 맞추고 판이 끝나도 멈춰, 컴퓨터의 상태로 까닭이 드러나게 한다
    const bot = page.locator('[data-cube-peer="bot1"]');
    const botDone = page.locator(
      '[data-cube-peer="bot1"][data-cube-peer-status="done"]',
    );
    const final = page.locator('[data-cube-result="final"]');
    await fastForwardUntil(
      page,
      async () => (await botDone.or(final).count()) > 0,
      { step: 1_000, timeout: 90_000 },
    );
    await expect(bot).toHaveAttribute("data-cube-peer-status", "done");
    // 나는 두지 않으니 제한 시간까지 감으면 판이 끝난다
    await fastForwardUntil(page, async () => (await final.count()) > 0, {
      step: 5_000,
      timeout: 90_000,
    });
    await expect(page.locator('[data-cube-rank="bot1"]')).toContainText(
      "컴퓨터 계획 확인",
    );
    await expect(
      page.locator(`[data-cube-peer="bot1"] ${ARROW}`).first(),
    ).toBeVisible();
    // 머리 줄에 종류(친구와 대결과 같은 꼴)
    await expect(page.locator("[data-cube-vs-head]")).toHaveText("그림 큐브");
    // 구간 표 마지막 칸은 「센터 방향」, 컴퓨터 칸에 시각이 있다
    const splits = page.locator("[data-cube-race-splits]");
    await expect(splits).toHaveAttribute(
      "data-cube-race-splits",
      / ll center-orient$/,
    );
    await expect(splits.locator("th").last()).toHaveText("센터 방향");
    await expect(
      splits.locator('[data-cube-race-split-row="bot1"] td').last(),
    ).toHaveText(/\d\.\d\d/);
    // 지금 단계 칩은 이름이 잘리지 않는다(자리가 모자라면 앞 칩이 숨는다)
    const current = page.locator('[data-cube-peer="bot1"] li[data-current]');
    await expect(current).toContainText("센터 방향");
    expect(
      await current.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await shot(page, "picture-vs-result", info.project.name);
    await page.locator("[data-cube-replay]").click();
    await expect(
      page.locator(`[data-cube-replay-view] ${ARROW}`).first(),
    ).toBeVisible();
    await shot(page, "picture-vs-replay", info.project.name);
  });

  /**
   * 여러 탭 온라인 대결(같은 브라우저 탭끼리 `?net=local`). 기존 대결 화면 시험처럼 `CUBE_MULTI=1`일 때만.
   * 방장이 종류 「그림」을 고르면 손님 대기실에도 그림으로 보이고, 손님·컴퓨터와 한 판을 열면 두 탭 모두 화살표를 그리며,
   * 컴퓨터가 맞추면 결과 상자에서도 컴퓨터 자리에 화살표가 남는다.
   */
  test("온라인 대결: 방장이 그림을 고르고 손님·컴퓨터와 한 판", async ({
    context,
  }, info) => {
    test.skip(!process.env.CUBE_MULTI, "여러 탭 시험은 CUBE_MULTI=1일 때만");
    await no3d(context);
    await presetCurrentSize(context, 3);
    const host = await context.newPage();
    await host.goto("/cube/online?net=local");
    await host.locator("[data-cube-enter]").click();
    const link = await host.locator("input[readonly]").inputValue();
    const guest = await context.newPage();
    await guest.goto(link);
    await guest.locator("[data-cube-enter]").click();
    await expect(host.locator("[data-cube-players] li")).toHaveCount(2);

    await host.locator('[data-cube-kind] [data-kind-option="picture"]').click();
    await expect(guest.locator("[data-cube-kind]")).toHaveAttribute(
      "data-value",
      "picture",
    );
    // 손님은 고를 수 없다
    await expect(
      guest.locator('[data-cube-kind] [data-kind-option="normal"]'),
    ).toBeDisabled();
    // 초고수(그림 3×3 계획 13~18초, docs/47 16-67)
    const pro = await host
      .locator('[data-cube-bot-level] option[value$=":pro"]')
      .getAttribute("value");
    await host.locator("[data-cube-bot-level]").selectOption(pro ?? "");
    await host.getByRole("button", { name: "컴퓨터 더하기" }).click();
    await expect(guest.locator("[data-cube-players] li")).toHaveCount(3);
    await shot(host, "picture-online-lobby", info.project.name);
    await host.locator("[data-cube-start]").click();
    for (const p of [host, guest]) {
      await expect(p.locator("[data-cube-race-phase]")).toHaveAttribute(
        "data-cube-race-phase",
        "inspect",
        { timeout: SCRAMBLE_TIMEOUT },
      );
      await expect(
        p.locator(`[data-cube-stage] ${ARROW}`).first(),
      ).toBeVisible();
      await expect(
        p.locator(`[data-cube-peer="bot1"] ${ARROW}`).first(),
      ).toBeVisible();
    }
    await shot(guest, "picture-online-race", info.project.name);
    // 초고수 컴퓨터가 맞추면 결과 상자가 뜬다(살펴보기 15초 + 센터까지 약 15~20초)
    for (const p of [host, guest])
      await expect(
        p.locator('[data-cube-peer="bot1"][data-cube-peer-status="done"]'),
      ).toBeAttached({ timeout: 90_000 });
    await expect(guest.locator("[data-cube-result]")).toBeVisible();
    await expect(
      guest.locator(`[data-cube-peer="bot1"] ${ARROW}`).first(),
    ).toBeVisible();
    const chip = guest.locator('[data-cube-peer="bot1"] li[data-current]');
    await expect(chip).toContainText("센터 방향");
    expect(await chip.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    await shot(guest, "picture-online-result", info.project.name);
  });
});
