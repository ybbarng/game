// @vitest-environment node
// 수상전 응용 1~4번을 문제 화면처럼 끝까지 둬 본다(race-apply-play-suite.ts). 무거워서 5~8번은 race-apply-play-b.test.ts가 본다
import { racePlaySuite } from "./race-apply-play-suite";

racePlaySuite(["race-apply-1", "race-apply-2", "race-apply-3", "race-apply-4"]);
