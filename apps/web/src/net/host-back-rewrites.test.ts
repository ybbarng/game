// @vitest-environment node
/** 암호화방: 한 연결에서 한 말끼리 어긋난 방장은 짚는다 */
import {
  namesHostThatRewrites,
  stopsUnnamedAfterRelink,
} from "./host-back-suite";

namesHostThatRewrites([
  "마이티",
  "하트",
  "민화투",
  "고스톱",
  "나이롱뽕",
  "원카드",
]);

stopsUnnamedAfterRelink();
