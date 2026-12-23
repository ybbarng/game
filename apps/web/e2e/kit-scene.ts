import { createRng } from "@game/core";

import type { GameKit } from "../src/game/kit";
import type { Page } from "./test";

/*
 * 게임 키트(`GameKit`)로 만드는 장면. 입문 컴퓨터끼리 둔 기록을 이어하기 저장본에 넣어 연다. 화면에서 판을 끝까지 두지 않는다
 */

export type AnyKit = GameKit<
  unknown,
  unknown,
  unknown,
  unknown,
  unknown,
  unknown
>;

/** 입문 컴퓨터끼리 두어 0번 자리에서 본 판이 `done`이 되는 가장 이른 씨앗과 그때까지의 기록 */
export function playUntil(
  kit: AnyKit,
  rules: unknown,
  done: (view: unknown) => boolean,
  /** 이 판까지 왔으면 그 씨앗은 그만 본다 */
  tooFar: (view: unknown) => boolean = () => false,
): { seed: number; log: unknown[] } {
  const bot = kit.botFor?.(0);
  if (!bot) throw new Error("컴퓨터가 없는 게임");
  for (let seed = 1; seed <= 200; seed++) {
    let { state } = kit.createMatch(rules, seed);
    const rng = createRng(seed);
    const log: unknown[] = [];
    while (!tooFar(kit.viewOf(state, 0))) {
      if (done(kit.viewOf(state, 0))) return { seed, log };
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
export async function resumeWith(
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
