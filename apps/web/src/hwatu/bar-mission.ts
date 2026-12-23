import { useSyncExternalStore } from "react";

import type { MissionProps } from "@/components/tutorial/MissionOverlay";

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
 * 위 막대에 둘 미션. 낮은 가로 화면에서는 판 위에 띠 자리 64px를 비우면 바닥에 카드와 글이 들지 않아, 띠를 위 막대의
 * 판 정보 자리에 둔다. 그 밖의 화면이면 `undefined`이고 띠는 무대 위에 둔다(`HwatuStage`)
 */
export function useBarMission(
  mission: MissionProps | undefined,
): MissionProps | undefined {
  const low = useSyncExternalStore(
    subscribe,
    () => query()?.matches ?? false,
    () => false,
  );
  return low ? mission : undefined;
}
