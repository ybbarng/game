// 붕어빵 톡톡 웹판(https://github.com/ybbarng/bungeo-toktok, MIT)을 정해 둔 커밋으로 받아 빌드하고 out/bungeo/ 에 넣는다.
// 빌드한 JS를 이 저장소에 커밋하지 않으려고, 이미지를 만들 때(Dockerfile)와 재현 확인(image.yml reproduce), PR CI(ci.yml bungeo)에서만 돈다.
// 넣은 뒤에는 build-hashes.mjs 를 다시 돌려 화면 코드 해시 목록에도 싣는다(같은 출처에서 돌아 별 따기 자격에 닿는 코드라 함께 확인한다, docs/36 11-8).
//
//   node apps/web/scripts/add-bungeo.mjs [out 폴더]   (기본 apps/web/out)
//
// 하는 일과 고정 커밋(BUNGEO_COMMIT)은 add-bungeo-core.mjs 에 있다. 이 파일은 조건 없이 그것을 부르기만 한다:
// 실행 경로를 견주는 조건을 두면, 경로가 달라질 때 아무것도 안 하고 성공으로 끝나 웹판이 빠진 채 배포될 수 있다.
import { fileURLToPath } from "node:url";
import { addBungeo } from "./add-bungeo-core.mjs";

addBungeo({
  out: process.argv[2] ?? fileURLToPath(new URL("../out", import.meta.url)),
});
