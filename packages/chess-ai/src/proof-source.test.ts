// 끝내기 증명 기록 둘이 지금 소스로 만든 것인지 본다. 화면은 rook-ending.ts의 방법을 그대로 쓰므로,
// 방법을 고치고 bench를 돌리지 않으면 모든 판에서 통한다는 확인 없이 나간다.
import { expect, it } from "vitest";

import outside from "./outside-pawn-proofs.json";
import { outsideProofSource, rookProofSource } from "./proof-source-suite";
import rook from "./rook-ending-proofs.json";

it("룩 끝내기 기록은 지금 소스로 만든 것이다(다르면 rook-ending.strength.ts를 UPDATE=1로 다시 돌린다)", () => {
  expect(rook.source).toBe(rookProofSource());
});

it("바깥 패스 폰 기록은 지금 소스로 만든 것이다(다르면 outside-pawn.strength.ts를 UPDATE=1로 다시 돌린다)", () => {
  expect(outside.source).toBe(outsideProofSource());
});
