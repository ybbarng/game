// @vitest-environment node
// 수상전 응용 5~8번을 문제 화면처럼 끝까지 둬 본다(race-apply-play-suite.ts). 1~4번은 race-apply-play-a.test.ts가 본다
import { racePlaySuite } from "./race-apply-play-suite";

racePlaySuite(["race-apply-5", "race-apply-6", "race-apply-7", "race-apply-8"]);
