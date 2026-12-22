// @vitest-environment node
import { describe, it } from "vitest";
import {
  HOST_RELOAD_TITLE,
  hostReloadCase,
} from "./fair-room-host-reload-case";

describe("멘탈 포커 온라인 대전: 방장 새로고침", () => {
  // 새로고침 뒤 다음 판(새로 섞기)까지 이어 가는지는 가장 가벼운 3마 두 판으로 본다. 섞기 증명은 덱 장수만큼 무거운데
  // 3마는 33장이라 53장인 5마·6마·2마보다 가볍고, 방장이 열쇠를 맡는 컴퓨터 자리도 하나 있다(2마에는 없다).
  // 53장 덱·프렌드·죽이기·다시 나누기는 6마 한 판이 본다(fair-room-host-reload-six.test.ts, 오래 걸려 파일을 나눠 동시에 돈다)
  it(`3마(두 판): ${HOST_RELOAD_TITLE}`, () =>
    hostReloadCase("standard3", 1, [6, 20], 2));
});
