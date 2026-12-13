// @vitest-environment node
// 기본 전술 넷(포크·핀·스큐어·발견 공격). 증명 방법은 tactics-suite.ts
import { tacticSuite } from "./tactics-suite";

tacticSuite(["fork", "pin", "skewer", "discovered"], false, true);
