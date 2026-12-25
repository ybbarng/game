"use client";

import { bestKiruda } from "@game/mighty-ai";
import type { Action, Decision, Kiruda, PlayerView } from "@game/mighty-engine";
import { useState } from "react";

import { goalLabel } from "@/game/terms";

import { GoalText } from "../GoalText";
import { TermQuestion } from "../TermHint";
import { RichText } from "../tutorial/RichText";

import { ActionButton, KirudaPicker, Panel, ScoreStepper } from "./common";

type ElectionDecision = Extract<Decision, { kind: "election" }>;

export function ElectionPanel({
  view,
  decision,
  seatName,
  onSubmit,
}: {
  view: PlayerView;
  decision: ElectionDecision;
  seatName: (seat: number) => string;
  onSubmit: (action: Action) => void;
}) {
  const suggestion = bestKiruda(view.rules, view.hand);
  const hasBid = (k: Kiruda) => decision.bids.some((g) => g.kiruda === k);
  const [kiruda, setKiruda] = useState<Kiruda>(
    hasBid(suggestion.kiruda)
      ? suggestion.kiruda
      : (decision.bids[0]?.kiruda ?? "S"),
  );
  const scores = decision.bids
    .filter((g) => g.kiruda === kiruda)
    .map((g) => g.score);
  const [score, setScore] = useState<number>(scores[0] ?? 0);
  const validScore = scores.includes(score) ? score : (scores[0] ?? 0);

  const current = decision.current;
  const target = Math.floor(suggestion.estimate);
  const reachable = decision.bids.some(
    (g) => g.kiruda === suggestion.kiruda && g.score <= target,
  );
  return (
    <Panel title="공약을 정하세요" term="goal">
      <p className="text-center text-sm opacity-80">
        {current && view.election.bidder !== null ? (
          <>
            지금 최고: {seatName(view.election.bidder)}{" "}
            <GoalText goal={current} playerCount={view.rules.playerCount} />
          </>
        ) : (
          "아직 아무도 출마하지 않았어요."
        )}
      </p>
      {/* 낮은 화면에서 나란히 놓일 때, 폭이 모자라면(320px) 무늬와 수를 두 줄로 나눈다 */}
      <div className="panel-pair flex flex-col flex-wrap gap-3">
        <KirudaPicker
          value={kiruda}
          enabled={hasBid}
          onChange={(k) => {
            setKiruda(k);
            setScore(decision.bids.find((g) => g.kiruda === k)?.score ?? 0);
          }}
        />
        {scores.length > 0 && (
          <ScoreStepper
            value={validScore}
            options={scores}
            onChange={setScore}
          />
        )}
      </div>
      {/* 둘이 하는 판의 패 어림은 이긴 턴 수와 판마다 1.4턴쯤 달라 권하지 않는다(docs/10 11절) */}
      {view.rules.playerCount !== 2 && (
        <p className="panel-aside text-center text-xs opacity-60">
          <RichText
            text={
              reachable
                ? `도움말: 지금 손에 든 카드라면 ${goalLabel(
                    { kiruda: suggestion.kiruda, score: target },
                    view.rules.playerCount,
                  )} 정도까지 노려볼 만해요.`
                : "도움말: 지금 공약보다 높게 부르기엔 손에 든 카드가 약해 보여요. 포기를 고려해 보세요."
            }
          />
        </p>
      )}
      {/* 좁은 휴대폰에서 셋이 한 줄에 안 들어가면 출마만 윗줄에 남는다 */}
      <div className="flex flex-wrap justify-center gap-x-6 gap-y-2">
        <ActionButton
          disabled={scores.length === 0}
          onClick={() =>
            onSubmit({ type: "bid", goal: { kiruda, score: validScore } })
          }
        >
          출마{" "}
          <GoalText
            goal={{ kiruda, score: validScore }}
            playerCount={view.rules.playerCount}
          />
        </ActionButton>
        {(decision.canPass || decision.canDealMiss) && (
          <div className="flex gap-2">
            {decision.canPass && (
              <ActionButton
                variant="secondary"
                onClick={() => onSubmit({ type: "pass" })}
              >
                포기
              </ActionButton>
            )}
            {decision.canDealMiss && (
              <span className="inline-flex items-center">
                <ActionButton
                  variant="danger"
                  onClick={() => onSubmit({ type: "dealMiss" })}
                >
                  딜미스
                </ActionButton>
                <TermQuestion id="dealMiss" />
              </span>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}
