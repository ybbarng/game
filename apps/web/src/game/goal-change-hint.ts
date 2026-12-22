import type { Goal } from "@game/mighty-engine";

import { ro } from "@/lib/josa";

/**
 * 당선된 뒤 공약을 바꿀 때 보이는 안내. 고를 수 있는 공약(`decision.goals`)에서 읽어, 규칙(+2·+1, 노기루다 1 적게)과
 * 가장 높은 공약 근처에서 덜 올려도 되는 것까지 단추와 같게 말한다.
 */
export function goalChangeHint(elected: Goal, goals: readonly Goal[]): string {
  const max = Math.max(...goals.map((g) => g.score));
  if (elected.score === max)
    return `가장 높은 ${max} 공약이라 숫자는 그대로 두고 기루다만 바꿀 수 있어요.`;
  const others = goals.filter((g) => g.kiruda !== elected.kiruda);
  const lowest = (list: readonly Goal[]) =>
    Math.min(...list.map((g) => g.score));
  const suit = lowest(others.filter((g) => g.kiruda !== "NT"));
  const noKiruda = lowest(others.filter((g) => g.kiruda === "NT"));
  return [
    `기루다를 바꾸려면 공약을 ${suit === max ? ro(`${max}`) : `${suit} 이상으로`} 올려야 해요.`,
    ...(noKiruda < suit
      ? [`노기루다로는 ${noKiruda}부터 바꿀 수 있어요.`]
      : []),
    "같은 기루다면 그대로 두거나 올릴 수 있어요.",
  ].join(" ");
}
