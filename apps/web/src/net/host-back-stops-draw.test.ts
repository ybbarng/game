// @vitest-environment node
/** 암호화방: 방장과 다시 이어진 뒤의 진행이 이 기기가 전에 본 것과 다르면, 누구도 짚지 않고 멈춘다(차례에 더미에서 뽑는 게임) */
import { stopsWhenHostDiffers } from "./host-back-suite";

stopsWhenHostDiffers(["나이롱뽕", "원카드"]);
