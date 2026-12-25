import { expect, fastForwardUntil, type Page } from "./test";

/**
 * 수 배우기에서 내가 둔 뒤 상대가 받는 동안(`PuzzleScreen`의 `REPLY_MS`)을 실제 시간으로 기다리지 않고, 시계를 감아 다음
 * 상태 글을 본다. 먼저 `holdClock`으로 시계를 멈춰 둔다: 시계가 흐르면 느린 기기에서는 「받는 중」을 보기 전에 지나간다
 */
export async function replied(
  page: Page,
  waiting: "한이 받는 중…" | "백이 받는 중…",
  next: string | RegExp,
): Promise<void> {
  const status = page.getByRole("status");
  await expect(status).toHaveText(waiting);
  await fastForwardUntil(
    page,
    async () => (await status.textContent()) !== waiting,
  );
  await expect(status).toHaveText(next);
}
