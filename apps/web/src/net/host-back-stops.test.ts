// @vitest-environment node
/** 암호화방: 방장과 다시 이어진 뒤의 진행이 이 기기가 전에 본 것과 다르면, 누구도 짚지 않고 멈춘다 */
import { stopsWhenHostDiffers } from "./host-back-suite";

stopsWhenHostDiffers(["마이티", "하트", "민화투", "고스톱"]);
