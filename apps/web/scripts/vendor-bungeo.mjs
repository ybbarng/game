// 붕어빵 톡톡 웹판(ybbarng/bungeo-toktok, 비공개)을 정한 커밋으로 받아 빌드하고, 결과물을 apps/web/vendor/bungeo/ 에 통째로 바꿔 넣는다.
// 그 저장소를 받을 권한이 있는 기기에서 손으로 돌리고, 바뀐 결과물 폴더를 PR로 올린다(deploy/README.md 「붕어빵 톡톡 웹판」).
//
//   node apps/web/scripts/vendor-bungeo.mjs <커밋 40자>
//
// 하는 일은 vendor-bungeo-core.mjs 에 있다. 이 파일은 조건 없이 그것을 부르기만 한다(add-bungeo.mjs 와 같은 까닭).
import { vendorBungeo } from "./vendor-bungeo-core.mjs";

vendorBungeo({ commit: process.argv[2] });
