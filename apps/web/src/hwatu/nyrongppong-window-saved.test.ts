// @vitest-environment node
/** 다시 열린 응답 창이 지나간 것을 참가자의 탭에 바로 남긴다 */
import { expect, it } from "vitest";

import { calledThenBack } from "./nyrongppong-window-fixture";

it("창이 지나간 화면을 받자마자 새로고침해도, 다르게 골랐다는 표시가 남는다", async () => {
  // 씨앗 `w17`의 이 창 다음은 다른 사람 차례다. 방장은 컴퓨터가 카드를 내기 전으로 돌아온다
  const { now, play, reload } = await calledThenBack("w17", 3, 7, { kept: 5 });
  const { guest } = now;
  const { fairStore } = guest as unknown as { fairStore: { save(): void } };
  // 그 화면을 다 받은 바로 뒤에 탭이 닫힌다
  guest.match?.subscribe(() => {
    queueMicrotask(() => {
      if (guest.match?.withdrew) fairStore.save = () => {};
    });
  });
  await play(() => guest.match?.withdrew === true);
  await reload();
  expect(now.guest.match?.withdrew).toBe(true);
});
