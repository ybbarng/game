import { createRng } from "@game/core";

import type { GameKit } from "../src/game/kit";
import { mightyKit } from "../src/game/mighty-kit";
import { gostopKit } from "../src/gostop/kit";
import { heartsKit } from "../src/hearts/kit";
import { minhwatuKit } from "../src/minhwatu/kit";
import { nyrongppongKit } from "../src/nyrongppong/kit";
import { prepareFast } from "./fast";
import { quitFromSettings } from "./solo-quit";
import { expect, type Page, test } from "./test";

/*
 * 카드 게임을 중간에 끝냈을 때(설정 「그만하기」)의 끝 화면. 이긴 사람이 없는데 「나 승리」·「이겼어요!」가 뜨거나 상대 차례
 * 글과 빈 화면에 머물지 않는지 본다. 판을 화면에서 끝까지 두지 않고, 컴퓨터끼리 둔 기록을 이어하기 저장본에 넣어 연다
 */

/** 게임마다 다른 상태에서 이 시험이 보는 칸 */
interface Peek {
  phase: string;
  roundNumber: number;
  /** 지난 판 결과로 내(0번)가 이겼나 */
  iWon: boolean;
  /** 지금까지 내 합계(고스톱 둘째 판 장면을 고를 때만 본다) */
  myTotal?: number | undefined;
  /** 내 차례에 판에 놓여 있는 이번 트릭의 카드(하트·마이티) */
  played?: string[];
}

type AnyKit = GameKit<unknown, unknown, unknown, unknown, unknown, unknown>;

interface Case {
  game: string;
  start: RegExp;
  kit: AnyKit;
  peek(view: unknown): Peek;
}

const least = (scores: readonly number[]) => scores[0] === Math.min(...scores);

const playedIn = (trick: { plays: readonly { card: string }[] } | null) =>
  trick?.plays.map((p) => p.card) ?? [];

const GAMES: Case[] = [
  {
    game: "gostop",
    start: /나홀로 고스톱/,
    kit: gostopKit as unknown as AnyKit,
    peek: (view) => {
      const v = view as ReturnType<typeof gostopKit.viewOf>;
      return { ...v, iWon: v.result?.winner === 0, myTotal: v.scores[0] };
    },
  },
  {
    game: "minhwatu",
    start: /나홀로 민화투/,
    kit: minhwatuKit as unknown as AnyKit,
    peek: (view) => {
      const v = view as ReturnType<typeof minhwatuKit.viewOf>;
      return { ...v, iWon: v.result?.winners.includes(0) ?? false };
    },
  },
  {
    game: "nyrongppong",
    start: /나홀로 나이롱뽕/,
    kit: nyrongppongKit as unknown as AnyKit,
    peek: (view) => {
      const v = view as ReturnType<typeof nyrongppongKit.viewOf>;
      return { ...v, iWon: v.result ? least(v.result.scores) : false };
    },
  },
  {
    game: "hearts",
    start: /나홀로 하트/,
    kit: heartsKit as unknown as AnyKit,
    peek: (view) => {
      const v = view as ReturnType<typeof heartsKit.viewOf>;
      return {
        ...v,
        iWon: v.roundPoints !== null && least(v.scores),
        played: v.turn === 0 ? playedIn(v.trick) : [],
      };
    },
  },
  {
    game: "mighty",
    start: /나홀로 마이티/,
    kit: mightyKit as unknown as AnyKit,
    peek: (view) => {
      const v = view as ReturnType<typeof mightyKit.viewOf>;
      const ruling = v.declarer === 0 || v.friend === 0;
      return {
        ...v,
        iWon: v.result?.rulingWon === ruling,
        played: v.turn === 0 ? playedIn(v.trick) : [],
      };
    },
  },
];

/** 입문 컴퓨터끼리 두어 `done`이 되는 가장 이른 씨앗과 그때까지의 기록 */
function playUntil(
  { kit, peek }: Case,
  rules: unknown,
  done: (p: Peek) => boolean,
): { seed: number; log: unknown[] } {
  const bot = kit.botFor?.(0);
  if (!bot) throw new Error("컴퓨터가 없는 게임");
  for (let seed = 1; seed <= 200; seed++) {
    let { state } = kit.createMatch(rules, seed);
    const rng = createRng(seed);
    const log: unknown[] = [];
    // 판이 끝난 뒤에는 둘째 판을 볼 때만 이어 간다. 셋째 판까지는 가지 않는다
    while (peek(kit.viewOf(state, 0)).roundNumber < 3) {
      if (done(peek(kit.viewOf(state, 0)))) return { seed, log };
      const seat = kit.pendingSeats(state)[0];
      if (seat === undefined) break;
      const action = bot.decide(kit.viewOf(state, seat), rng);
      const next = kit.step(state, seat, action);
      if (!next.ok) throw new Error(next.error);
      log.push({ seat, action });
      state = next.state;
    }
  }
  throw new Error("맞는 판을 찾지 못했다");
}

/** 지금 저장된 대국을 `scene`이 돌려준 씨앗·기록으로 바꾸고 이어서 연다 */
async function resumeWith(
  page: Page,
  game: string,
  scene: (rules: unknown) => { seed?: number; log: unknown[] },
) {
  const key = `${game}-save`;
  const saved = JSON.parse(
    (await page.evaluate((k) => localStorage.getItem(k), key)) as string,
  );
  // 떠 있는 판이 컴퓨터 차례마다 저장하므로, 새로 뜨는 페이지가 읽기 직전에 한 번 넣는다
  await page.addInitScript(
    ([k, v]) => {
      if (sessionStorage.getItem("scene-set")) return;
      sessionStorage.setItem("scene-set", "1");
      localStorage.setItem(k, v);
    },
    [key, JSON.stringify({ ...saved, ...scene(saved.rules) })] as const,
  );
  await page.reload();
  await page.getByRole("button", { name: /하던 게임 이어하기/ }).click();
}

/** `done`이 되는 곳까지 둔 대국을 이어서 연다 */
const resumeAt = (page: Page, c: Case, done: (p: Peek) => boolean) =>
  resumeWith(page, c.game, (rules) => playUntil(c, rules, done));

/** 끝 화면: 중간에 끝냈다는 글과 판 끝 단추가 있고 이기고 졌다는 글이 없다 */
async function expectQuitScreen(page: Page) {
  await expect(page.getByText(/^게임을 중간에 끝냈어요\.?$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "다시 하기" })).toBeVisible();
  await expect(page.getByRole("button", { name: "처음으로" })).toBeVisible();
  await expect(
    page.getByText(/승리|패배|이겼어요|나가리$|차례…|판 1등!/),
  ).toHaveCount(0);
  await expect(page.locator("[data-outcome]")).toHaveCount(0);
}

/** 끝 화면과 함께, 내 기록에 이기지 않은 「그만둔 게임」으로 남았는지 본다 */
async function expectQuit(page: Page, game: string) {
  await expectQuitScreen(page);
  const games = await page.evaluate(
    (id) =>
      (
        JSON.parse(localStorage.getItem("mighty-stats") ?? "{}").games as {
          game: string;
          data: { retired?: boolean; won?: boolean };
        }[]
      )
        .filter((g) => g.game === id)
        .map((g) => ({ retired: g.data.retired, won: g.data.won ?? false })),
    game,
  );
  expect(games.at(-1)).toEqual({ retired: true, won: false });
}

/** 작은 휴대폰의 세로·가로 */
const SMALL = [
  { width: 320, height: 568 },
  { width: 740, height: 360 },
];

/** 작은 휴대폰에서도 판 끝 단추가 결과 상자를 굴리지 않고 위아래 끝까지 다 보인다 */
async function expectButtonsInView(page: Page, names: string[], shot: string) {
  for (const size of SMALL) {
    await page.setViewportSize(size);
    // 크기가 바뀌면 다음 그리기에서 배치를 다시 하고, 판을 잠깐 가렸다 다시 보인다(`useRelayoutFade`)
    await expect
      .poll(
        () =>
          page.evaluate(async (wanted) => {
            for (let i = 0; i < 2; i++)
              await new Promise((done) => requestAnimationFrame(done));
            const shown = (e: Element | null): boolean =>
              e === null ||
              (getComputedStyle(e).opacity === "1" && shown(e.parentElement));
            const seen = [...document.querySelectorAll("button, a")].filter(
              (e) => {
                if (!shown(e)) return false;
                const r = e.getBoundingClientRect();
                return [r.top + 1, r.bottom - 1].every((y) => {
                  const hit = document.elementFromPoint(r.x + r.width / 2, y);
                  return hit !== null && e.contains(hit);
                });
              },
            );
            return wanted.filter(
              (name) => !seen.some((e) => e.textContent?.trim() === name),
            );
          }, names),
        { message: `${size.width}×${size.height}에서 가려진 단추` },
      )
      .toEqual([]);
    await page.screenshot({
      path: test.info().outputPath(`${shot}-${size.width}.png`),
    });
  }
}

const END_BUTTONS = ["다시 하기", "처음으로", "게임 목록"];

for (const c of GAMES) {
  const open = async (page: Page) => {
    await prepareFast(page);
    await page.goto(`/${c.game}?seed=7`);
    await page.getByRole("button", { name: c.start }).click();
    await expect(
      page.getByRole("button", { name: "설정", exact: true }),
    ).toBeVisible();
  };

  test(
    `${c.game}: 첫 판 도중에 그만두면 중간에 끝냈다고 알리고 판 끝 단추를 보인다`,
    { tag: "@only-phone-portrait" },
    async ({ page }, info) => {
      await open(page);
      await quitFromSettings(page);
      await expectQuit(page, c.game);
      await page.screenshot({ path: info.outputPath(`${c.game}-first.png`) });
    },
  );

  test(
    `${c.game}: 이긴 판이 끝난 화면에서 그만두면 게임을 이긴 것으로 보이지 않는다`,
    { tag: "@only-phone-portrait" },
    async ({ page }, info) => {
      await open(page);
      await resumeAt(page, c, (p) => p.phase === "roundEnd" && p.iWon);
      await expect(page.getByRole("button", { name: "다음 판" })).toBeVisible();
      await quitFromSettings(page);
      await expectQuit(page, c.game);
      await page.screenshot({ path: info.outputPath(`${c.game}-end.png`) });
    },
  );

  test(`${c.game}: 작은 휴대폰에서도 「다음 판」과 그만둔 뒤 끝 단추가 굴리지 않고 다 보인다`, {
    tag: "@only-phone-portrait",
  }, async ({ page }) => {
    await open(page);
    await resumeAt(page, c, (p) => p.phase === "roundEnd" && p.iWon);
    await expect(page.getByRole("button", { name: "다음 판" })).toBeVisible();
    await expectButtonsInView(page, ["다음 판"], `${c.game}-round`);
    await quitFromSettings(page);
    await expectQuitScreen(page);
    await expectButtonsInView(page, END_BUTTONS, `${c.game}-quit`);
  });

  if (c.game === "hearts" || c.game === "mighty")
    test(
      `${c.game}: 다른 사람이 낸 카드가 판에 놓인 채 그만두어도 판 끝 단추를 보인다`,
      { tag: "@only-phone-portrait" },
      async ({ page }, info) => {
        await open(page);
        let played: string[] = [];
        await resumeAt(page, c, (p) => {
          played = p.played ?? [];
          return played.length > 0;
        });
        for (const card of played)
          await expect(page.locator(`[data-card="${card}"]`)).toBeVisible();
        await quitFromSettings(page);
        await expectQuit(page, c.game);
        await page.screenshot({ path: info.outputPath(`${c.game}-trick.png`) });
        await expectButtonsInView(page, END_BUTTONS, `${c.game}-trick`);
      },
    );
}

test(
  "gostop: 둘째 판 도중에 그만두면 첫 판까지의 합계를 보인다",
  { tag: "@only-phone-portrait" },
  async ({ page }, info) => {
    const c = GAMES[0] as Case;
    await prepareFast(page);
    await page.goto("/gostop?seed=7");
    await page.getByRole("button", { name: c.start }).click();
    // 첫 판이 나가리면 합계가 모두 0이라 앞 판 합계를 보이는지 알 수 없다
    await resumeAt(
      page,
      c,
      (p) => p.phase === "play" && p.roundNumber === 2 && p.myTotal !== 0,
    );
    await expect(page.locator("main header")).toContainText("2/3판");
    await quitFromSettings(page);
    await expectQuit(page, "gostop");
    const cells = await page
      .getByRole("table", { name: "합계" })
      .locator("tbody td:last-child")
      .allInnerTexts();
    const totals = cells.map((t) => Number.parseInt(t, 10));
    // 점수는 주고받아 더하면 0이다
    expect(totals[0]).not.toBe(0);
    expect(totals.reduce((a, b) => a + b, 0)).toBe(0);
    await page.screenshot({ path: info.outputPath("gostop-second.png") });
  },
);

test(
  "onecard: 온라인 방 끝내기로 끝난 게임은 카드가 적어도 이긴 것으로 보이지 않는다",
  { tag: "@only-phone-portrait" },
  async ({ page }, info) => {
    await prepareFast(page);
    await page.goto("/onecard?seed=7");
    await page.getByRole("button", { name: /나홀로 원카드/ }).click();
    await expect(page.locator("[data-seat]").first()).toBeVisible();
    // 혼자 하기에는 기권만 있어, 방 끝내기가 기록에 남기는 행동을 넣어 연다. 모두 카드 수가 같아 내가 1등으로 매겨진다
    await resumeWith(page, "onecard", () => ({
      log: [{ seat: 0, action: { type: "retire" } }],
    }));
    await expectQuitScreen(page);
    await page.screenshot({ path: info.outputPath("onecard-end.png") });
    await expectButtonsInView(page, END_BUTTONS, "onecard-quit");
  },
);
