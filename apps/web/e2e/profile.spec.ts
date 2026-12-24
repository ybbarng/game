import { omokStats } from "../src/omok/kit";
import { achievementsOf } from "../src/stats/achievements";
import { NO_PHONE_LANDSCAPE } from "./projects";
import { expect, type Page, test } from "./test";
import { brokenWords, cutTexts, widenText } from "./word-wrap";

/*
 * 내 기록: 기간 고르기, 같이 한 사람, 업적. 판을 실제로 두지 않고 이 기기 기록(localStorage)을 미리 넣는다.
 * 시계는 고정한다(기간 판단이 실제 날짜에 따라 달라지지 않게).
 */

const NOW = new Date("2026-11-17T06:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

function omokRound(
  i: number,
  outcome: "win" | "loss",
  at: number,
  online: boolean,
) {
  const key = online ? "online:room1" : "solo:9";
  return {
    id: `${key}:${i}`,
    game: "omok",
    at,
    mode: online ? "online" : "solo",
    ...(online ? { with: ["철수"] } : {}),
    data: { stone: "black", outcome, by: "five", moves: 41 },
  };
}

/** 최근 사흘 친구(철수)와 다섯 판을 내리 이기고, 두 달 전 혼자 두 판을 졌다. 장기는 두 달 전 한 판 */
const BOOK = {
  version: 1,
  since: NOW.getTime() - 60 * DAY,
  rounds: [
    omokRound(1, "loss", NOW.getTime() - 60 * DAY, false),
    omokRound(2, "loss", NOW.getTime() - 60 * DAY + 60_000, false),
    ...[1, 2, 3, 4, 5].map((i) =>
      omokRound(i, "win", NOW.getTime() - 3 * DAY + i * 60_000, true),
    ),
    {
      id: "solo:4:1",
      game: "janggi",
      at: NOW.getTime() - 60 * DAY,
      mode: "solo",
      data: { side: "cho", outcome: "win", by: "checkmate", moves: 80 },
    },
  ],
  games: [],
};

async function openProfile(page: Page, game: string, book: unknown = BOOK) {
  await page.clock.install({ time: NOW });
  await page.addInitScript((saved) => {
    localStorage.setItem("mighty-stats", JSON.stringify(saved));
  }, book);
  await page.goto(`/profile?game=${game}`);
}

/** 마이티 판 기록 하나. 조커콜마다 [끌려 나온 조커의 편, 그 턴을 내 편이 먹었나] */
function mightyRound(
  i: number,
  at: number,
  role: "declarer" | "friend" | "opposition",
  calls: ["ruling" | "opposition" | null, boolean][],
) {
  return {
    id: `solo:3:${i}`,
    game: "mighty",
    at,
    mode: "solo",
    data: {
      players: 5,
      role,
      won: true,
      goal: { kiruda: "S", score: 14 },
      friend: "card",
      multipliers: [],
      rulingPoints: 15,
      money: 2,
      moneyAfter: 2 * i,
      bid: role === "declarer" ? 14 : null,
      tricks: 3,
      points: 5,
      mighty: false,
      joker: false,
      jokerCall: calls.length > 0,
      calls: calls.map(([fromSide, won], k) => ({
        trick: k + 2,
        from: fromSide === null ? null : 2,
        fromSide,
        won,
        points: 1,
      })),
      killed: false,
      killer: false,
    },
  };
}

/**
 * 최근 이틀: 야당으로 여당 조커를 끌어내 먹음(효과), 주공으로 조커가 안 나옴(효과 없음).
 * 두 달 전: 프렌드로 야당 조커를 끌어내 먹음(효과), 같은 편 조커를 끌어냄(효과 없음).
 */
const MIGHTY_BOOK = {
  version: 1,
  since: NOW.getTime() - 60 * DAY,
  rounds: [
    mightyRound(1, NOW.getTime() - 60 * DAY, "friend", [["opposition", true]]),
    mightyRound(2, NOW.getTime() - 60 * DAY + 60_000, "opposition", [
      ["opposition", true],
    ]),
    mightyRound(3, NOW.getTime() - 2 * DAY, "opposition", [["ruling", true]]),
    mightyRound(4, NOW.getTime() - DAY, "declarer", [[null, false]]),
  ],
  games: [],
};

test(
  "내 기록 마이티: 조커콜 수 옆에 효과 있는 조커콜 수가 보이고, 기간을 따른다",
  { tag: NO_PHONE_LANDSCAPE },
  async ({ page }, info) => {
    await openProfile(page, "mighty", MIGHTY_BOOK);
    // 「숫자로 보기」의 조커콜 칸: 값 4, 곁글 「효과 2」
    const callCount = page.locator("dt:text-is('조커콜') + dd");
    await expect(callCount).toHaveText("4효과 2");
    await page.screenshot({
      path: info.outputPath("profile-mighty-joker-call.png"),
      fullPage: true,
    });

    const period = page.getByRole("group", { name: "기간" });
    await period.getByRole("button", { name: "최근 7일" }).click();
    await expect(callCount).toHaveText("2효과 1");
  },
);

test(
  "내 기록 마이티: 가장 좁은 휴대폰에서도 이름과 큰 돈이 잘리거나 낱말 중간에 갈리지 않는다",
  { tag: "@only-phone-portrait" },
  async ({ page }, info) => {
    await page.setViewportSize({ width: 320, height: 640 });
    // 판마다 돈 345: 화면에는 한 판 최고 네 자리, 번 돈 다섯 자리로 보인다.
    // 조커콜은 판마다 서른 번, 그 가운데 스물다섯 번이 효과 있다
    await openProfile(page, "mighty", {
      ...MIGHTY_BOOK,
      rounds: MIGHTY_BOOK.rounds.map((r) => ({
        ...r,
        data: {
          ...r.data,
          money: 345,
          calls: Array.from({ length: 30 }, (_, k) => ({
            trick: 2,
            from: 2,
            fromSide: r.data.role === "opposition" ? "ruling" : "opposition",
            won: k < 25,
            points: 1,
          })),
        },
      })),
    });
    const main = page.locator("main");
    await expect(page.locator("dt:text-is('조커콜') + dd")).toHaveText(
      "120효과 100",
    );
    await expect(main).toContainText("+13,800");
    await expect(main).toContainText("한 판 최고 +3,450");
    // 휴대폰마다 한글 너비가 달라 넓은 글꼴로 잰다
    await widenText(main);
    await page.screenshot({
      path: info.outputPath("profile-mighty-320.png"),
      fullPage: true,
    });
    expect(await cutTexts(main)).toEqual([]);
    const words = await brokenWords(main.locator("*:not(:has(*), svg, svg *)"));
    expect(words.checked).toBeGreaterThan(50);
    expect(words.broken).toEqual([]);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
  },
);

test(
  "내 기록: 기간을 고르면 그 기간 판만 세고, 같이 한 사람과 업적이 보인다",
  { tag: NO_PHONE_LANDSCAPE },
  async ({ page }, info) => {
    await openProfile(page, "omok");
    const period = page.getByRole("group", { name: "기간" });
    await expect(period.getByRole("button", { name: "전체" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByText("5승 2패 0무")).toBeVisible();

    // 업적은 기간과 상관없이 모든 기록으로: 첫 승·3연승·5연승·친구와 첫 승
    const total = achievementsOf(omokStats, { rounds: [], games: [] }).length;
    const earned = page.getByRole("heading", { name: `업적 4/${total}` });
    await expect(earned).toBeVisible();
    await expect(page.locator("[data-achievement]")).toHaveCount(total);
    for (const id of ["first-win", "streak-3", "streak-5", "online-win"])
      await expect(page.locator(`[data-achievement="${id}"]`)).toHaveAttribute(
        "data-earned",
        "true",
      );
    await expect(
      page.locator('[data-achievement="streak-10"]'),
    ).toHaveAttribute("data-earned", "false");

    const people = page.getByRole("list", { name: "같이 한 사람" });
    await expect(people.getByRole("listitem")).toHaveCount(1);
    await expect(people).toContainText("철수");
    await expect(people).toContainText("5판 · 5승 0패");
    await expect(people).toContainText("100%");

    await period.getByRole("button", { name: "최근 7일" }).click();
    await expect(
      period.getByRole("button", { name: "최근 7일" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("5승 0패 0무")).toBeVisible();
    await expect(earned).toBeVisible();
    await page.screenshot({
      path: info.outputPath("profile-week.png"),
      fullPage: true,
    });

    // 장기는 두 달 전 기록뿐이라 최근 7일에는 비어 있다. 업적은 그대로 보인다.
    await page.getByRole("tab", { name: "楚 장기" }).click();
    await expect(page.getByText("이 기간에는 기록이 없어요.")).toBeVisible();
    await expect(
      page.locator('[data-achievement="checkmate"]'),
    ).toHaveAttribute("data-earned", "true");
    await expect(page.getByRole("list", { name: "같이 한 사람" })).toHaveCount(
      0,
    );
    await period.getByRole("button", { name: "전체" }).click();
    await expect(page.getByText("1승 0패")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
  },
);
