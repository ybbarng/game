import type { MarkArt, PictureMark } from "./mark";

/**
 * 무늬 「화살표」(docs/55 6-4 시안 가운데 추천안): 면마다 센터 칸 하나에만 위를 가리키는 화살표. 센터 블럭 말고는
 * 민무늬라 일반 큐브와 같아 보이고, 센터 블럭이 돌아간 것만 보인다.
 *
 * 화살표는 짙은 몸에 옅은 테를 둘러 흰 면·파란 면 어디서나 보이게 했다.
 */
const ARROW: MarkArt = {
  key: "arrow",
  paths: [
    {
      d: "M0.5 0.13 L0.8 0.45 L0.61 0.45 L0.61 0.86 L0.39 0.86 L0.39 0.45 L0.2 0.45 Z",
      fill: "rgba(18,18,20,0.86)",
      stroke: "rgba(255,255,255,0.7)",
      strokeWidth: 0.035,
    },
  ],
};

export const arrowMark: PictureMark = {
  id: "arrow",
  artFor: (s) => (s.kind === "center" ? ARROW : null),
};
