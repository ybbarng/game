import { cn } from "@/lib/cn";
import type { EndVoteState } from "@/net/fair-bar";

import { endVoteLabel } from "./fair-texts";
import { NOTICE_BUTTON, NOTICE_BUTTONS } from "./notice-size";

/**
 * 끝내기 투표: 더 기다리기 / 끝내기(암호화방 카드 게임 공통). 연결된 사람의 과반이 끝내기를 고르면(방장은 혼자서도) 끝난다.
 * 고른 뒤에도 단추를 두어 표를 바꿀 수 있다
 */
export function EndVote({
  vote,
  mySeat,
  onVote,
  host,
}: {
  vote: EndVoteState;
  mySeat: number;
  onVote: (end: boolean) => void;
  host: boolean;
}) {
  const mine = vote.votes.find((v) => v.seat === mySeat)?.end;
  const ends = vote.votes.filter(
    (v) => v.end && vote.voters.includes(v.seat),
  ).length;
  const need = Math.floor(vote.voters.length / 2) + 1;
  return (
    <span className="flex w-full flex-wrap items-center justify-center gap-[inherit] short-landscape:w-auto short-landscape:shrink-0 short-landscape:flex-nowrap">
      <span
        className="text-[12px] opacity-80 max-[359px]:text-[11px] short-landscape:max-[799px]:text-[11px]"
        data-testid="end-vote-count"
      >
        {/* 글 하나로 두어야 수가 바뀔 때 숫자만 읽지 않는다 */}
        {`끝내기 ${ends}/${need}표`}
      </span>
      <span className={NOTICE_BUTTONS}>
        <button
          type="button"
          aria-pressed={mine === false}
          onClick={() => onVote(false)}
          className={cn(
            NOTICE_BUTTON,
            mine === false ? "bg-emerald-500" : "bg-white/15",
          )}
        >
          더 기다리기
        </button>
        <button
          type="button"
          aria-pressed={mine === true}
          onClick={() => onVote(true)}
          className={cn(
            NOTICE_BUTTON,
            mine === true ? "bg-rose-500 ring-2 ring-white" : "bg-rose-500/70",
          )}
        >
          {endVoteLabel(host)}
        </button>
      </span>
    </span>
  );
}
