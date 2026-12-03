// 노드에서 사이트 TS 모듈을 바로 불러오는 고리(생성 스크립트용). 확장자 없는 상대 경로와 `@/` 별칭을 잇는다.
// 쓰는 법: node --experimental-transform-types --import ./scripts/ts-hook.mjs scripts/<스크립트>.mjs
import { register } from "node:module";

register("./ts-resolve.mjs", import.meta.url);
