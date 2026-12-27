// @vitest-environment jsdom
import { ManualClock } from "@game/fair-play/clock";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { ANSWER_AFTER_MS, Prompt } from "./Prompt";

afterEach(cleanup);

/** 손패와, 그 위에 막 뜬 물음 창 */
function open() {
  const clock = new ManualClock();
  const answer = vi.fn();
  render(
    <>
      <button type="button">손패</button>
      <Prompt label="고 또는 스톱" top={0} height={300} clock={clock}>
        <button type="button" onClick={answer}>
          고
        </button>
      </Prompt>
    </>,
  );
  return {
    answer,
    wait: (ms: number) => act(() => clock.advance(ms)),
    dialog: screen.getByRole("dialog"),
    go: screen.getByRole("button", { name: "고" }),
    hand: screen.getByRole("button", { name: "손패" }),
  };
}

/** 손가락·마우스를 답 단추에서 뗐을 때의 클릭(누른 횟수 1) */
const click = (go: Element) => fireEvent.click(go, { detail: 1 });

it("창이 뜨자마자 누르면 답이 되지 않고, 다 나타난 뒤에 누르면 답이 된다", () => {
  const { answer, wait, dialog, go } = open();
  wait(ANSWER_AFTER_MS - 1);
  expect(dialog.className).toContain("pointer-events-none");
  fireEvent.pointerDown(go);
  click(go);
  expect(answer).not.toHaveBeenCalled();

  wait(1);
  expect(dialog.className).not.toContain("pointer-events-none");
  fireEvent.pointerDown(go);
  click(go);
  expect(answer).toHaveBeenCalledTimes(1);
});

it("답을 받기 전에 누르기 시작했으면, 받을 때가 된 뒤에 떼도 답이 되지 않는다", () => {
  const { answer, wait, go } = open();
  fireEvent.pointerDown(go);
  wait(ANSWER_AFTER_MS);
  click(go);
  expect(answer).not.toHaveBeenCalled();
});

it("창 밖 손패에서 누르기 시작했으면 답 단추에서 떼도 답이 되지 않는다", () => {
  const { answer, wait, go, hand } = open();
  wait(ANSWER_AFTER_MS);
  fireEvent.pointerDown(hand);
  click(go);
  expect(answer).not.toHaveBeenCalled();
});

it("키보드와 화면 읽기 도구의 누름은 바로 답이 된다", () => {
  const { answer, go } = open();
  fireEvent.click(go, { detail: 0 });
  expect(answer).toHaveBeenCalledTimes(1);
});
