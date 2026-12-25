import { HIT_AREA } from "@/components/hit-area";
import { cn } from "@/lib/cn";

/** 방장이 친구를 방에서 내보내는 단추. 대기실과 결과 화면이 같은 것을 쓴다 */
export function KickButton({
  name,
  onClick,
}: {
  name: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${name} 내보내기`}
      onClick={onClick}
      className={cn(
        HIT_AREA,
        "rounded bg-white/10 px-1.5 py-0.5 hover:bg-red-500/60",
      )}
    >
      내보내기
    </button>
  );
}
