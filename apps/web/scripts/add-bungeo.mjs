// 붕어빵 톡톡 웹판 결과물(apps/web/vendor/bungeo/site/, 그 저장소를 받을 권한이 있는 기기에서 vendor-bungeo.mjs 로 빌드해 커밋해 둔 것)을 out/bungeo/ 에 복사한다.
// 이미지를 만들 때(Dockerfile)와 재현 확인(image.yml reproduce), PR CI(ci.yml bungeo)에서 돈다. 받거나 빌드하지 않는다.
// 넣은 뒤에는 build-hashes.mjs 를 다시 돌려 화면 코드 해시 목록에도 싣는다(같은 출처에서 돌아 별 따기 자격에 닿는 코드라 함께 확인한다, docs/36 11-8).
//
//   node apps/web/scripts/add-bungeo.mjs [out 폴더]   (기본 apps/web/out)
//
// 하는 일은 add-bungeo-core.mjs 에 있다. 이 파일은 조건 없이 그것을 부르기만 한다:
// 실행 경로를 견주는 조건을 두면, 경로가 달라질 때 아무것도 안 하고 성공으로 끝나 웹판이 빠진 채 배포될 수 있다.
import { fileURLToPath } from "node:url";
import { addBungeo } from "./add-bungeo-core.mjs";

addBungeo({
  out: process.argv[2] ?? fileURLToPath(new URL("../out", import.meta.url)),
});
