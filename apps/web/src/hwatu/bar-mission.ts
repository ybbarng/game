import { useSyncExternalStore } from "react";

import {
  type MissionProps,
  useMissionStrip,
} from "@/components/tutorial/MissionOverlay";

/** 화면이 낮은 가로 화면인가(`lowLandscape`와 같은 기준). 미션 띠 자리는 무대 크기를 재기 전에 정한다 */
const LOW_QUERY = "(min-aspect-ratio: 1/1) and (max-height: 600px)";

const query = () =>
  typeof window === "undefined" ? undefined : window.matchMedia?.(LOW_QUERY);

function subscribe(changed: () => void): () => void {
  const q = query();
  q?.addEventListener("change", changed);
  return () => q?.removeEventListener("change", changed);
}

/**
 * 미션 띠를 둘 자리. 낮은 가로 화면에서는 판 위에 띠 자리 64px를 비우면 바닥에 카드와 글이 들지 않아, 띠를 위 막대의 판 정보
 * 자리에 둔다(`bar`, `HwatuHud`). 그 밖의 화면은 무대 위에 둔다(`above`, `HwatuStage`). 화면을 돌리면 띠가 자리를 옮겨 새로
 * 만들어지므로, 펼친 힌트와 접은 결과 창은 여기서 갖는다
 */
export function useBarMission(mission: MissionProps | undefined): {
  bar?: MissionProps;
  above?: MissionProps;
} {
  const strip = useMissionStrip();
  const low = useSyncExternalStore(
    subscribe,
    () => query()?.matches ?? false,
    () => false,
  );
  if (!mission) return {};
  const kept = { ...mission, strip };
  return low ? { bar: kept } : { above: kept };
}
