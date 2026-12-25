"use client";

import {
  type Action,
  type Card,
  type Decision,
  type PlayerView,
  SUITS,
  type Suit,
} from "@game/mighty-engine";
import { useState } from "react";
import { QUIT_TITLE } from "@/game/quit-end";
import type { StartMoney } from "@/game/round-start-money";
import { useCardTheme } from "@/game/settings";
import { shownMoney } from "@/game/shown-money";
import {
  cardLabel,
  goalLabel,
  isRedSuit,
  jokerCallLabel,
  jokerSuitLabel,
  SUIT_NAME,
  slangTerms,
} from "@/game/terms";
import { cn } from "@/lib/cn";
import { ro } from "@/lib/josa";
import { minusOnly, signed } from "@/lib/signed";

import { CardArt } from "../card-art/CardArt";
import { PANEL_BUTTONS, RoundEndButtons } from "../RoundEndButtons";
import { SuitMark, SuitText } from "../SuitText";
import { RichText } from "../tutorial/RichText";

import { ActionButton, CardPicker, Panel, PanelButtons } from "./common";

/** 6·7마: 죽일 카드 지목 */
export function KillPanel({
  decision,
  hand,
  onSubmit,
}: {
  decision: Extract<Decision, { kind: "kill" }>;
  hand: Card[];
  onSubmit: (action: Action) => void;
}) {
  const [card, setCard] = useState<Card | null>(null);
  const tried = new Set([...decision.failed, ...hand]);
  return (
    <Panel title="이번 판에서 뺄 사람을 카드로 지목하세요">
      <p className="panel-aside text-center text-xs opacity-70">
        <RichText text="6·7명 규칙은 한 판에 다섯 명만 하므로, 주공이 카드 한 장을 말해 남는 사람을 빼요. 고른 카드를 가진 사람이 이번 판에서 빠져요. 그 카드가 바닥 카드에 있어 아무도 빠지지 않으면 다시 골라요. 내 손에 있거나 이미 고른 카드는 고를 수 없어요." />
      </p>
      {decision.failed.length > 0 && (
        <p className="text-center text-xs">
          <RichText
            text={`빗나간 카드: ${decision.failed.map(cardLabel).join(", ")}`}
          />
        </p>
      )}
      <CardPicker
        value={card}
        onChange={setCard}
        available={(c) => !tried.has(c)}
        allowJoker
      />
      <div className="flex justify-center">
        <ActionButton
          disabled={card === null}
          onClick={() => card && onSubmit({ type: "kill", card })}
        >
          <SuitText
            text={card ? `${cardLabel(card)} 지목` : "카드를 고르세요."}
          />
        </ActionButton>
      </div>
    </Panel>
  );
}

/** 2마: 보이는 카드와 안 보이는 카드 중 하나 고르기 */
export function PickPanel({
  faceUp,
  onSubmit,
}: {
  faceUp: Card;
  onSubmit: (action: Action) => void;
}) {
  const theme = useCardTheme();
  return (
    <Panel title="한 장을 고르세요">
      <div className="flex justify-center gap-4">
        {(
          [
            [0, faceUp, cardLabel(faceUp)],
            [1, null, "안 보이는 카드"],
          ] as const
        ).map(([index, card, label]) => (
          <button
            data-choice
            key={index}
            type="button"
            onClick={() => onSubmit({ type: "pick", index })}
            className="flex flex-col items-center gap-1"
          >
            <span className="block h-28 w-20 rounded-md shadow-lg transition hover:-translate-y-1">
              <CardArt card={card} theme={theme} />
            </span>
            <span className="text-xs">
              <SuitText text={label} />
            </span>
          </button>
        ))}
      </div>
    </Panel>
  );
}

/** 선으로 조커를 낼 때 무늬 고르기, 조커콜 카드를 낼 때 선언 여부 */
export function LeadChoicePanel({
  card,
  kind,
  kiruda,
  onChoose,
  onCancel,
}: {
  card: Card;
  kind: "jokerSuit" | "jokerCall";
  kiruda: Suit | "NT";
  onChoose: (choice: { jokerSuit?: Suit; jokerCall?: boolean }) => void;
  onCancel: () => void;
}) {
  return (
    <Panel
      title={
        kind === "jokerSuit" ? (
          "조커로 부를 무늬를 고르세요."
        ) : (
          <SuitText text={`${ro(cardLabel(card))} 조커콜을 할까요?`} />
        )
      }
    >
      {kind === "jokerSuit" ? (
        <div className="flex justify-center gap-2">
          {SUITS.map((s) => (
            <button
              data-choice
              key={s}
              type="button"
              title={SUIT_NAME[s]}
              onClick={() => onChoose({ jokerSuit: s })}
              className={cn(
                "h-12 w-12 rounded-xl border bg-white text-2xl",
                isRedSuit(s) ? "text-red-600" : "text-black",
                s === kiruda
                  ? "border-amber-400 ring-2 ring-amber-400"
                  : "border-transparent",
              )}
            >
              <SuitMark suit={s} />
              {slangTerms() && (
                <span className="block font-semibold text-[10px] leading-none">
                  {jokerSuitLabel(s)}
                </span>
              )}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex justify-center gap-2">
          <ActionButton onClick={() => onChoose({ jokerCall: true })}>
            {jokerCallLabel()}
          </ActionButton>
          <ActionButton
            variant="secondary"
            onClick={() => onChoose({ jokerCall: false })}
          >
            {slangTerms() ? "쪼콜 아님" : "그냥 내기"}
          </ActionButton>
        </div>
      )}
      <button
        type="button"
        className="text-xs underline opacity-70"
        onClick={onCancel}
      >
        취소
      </button>
    </Panel>
  );
}

const MULTIPLIER_LABEL = {
  run: "런",
  reverseRun: "백런",
  noKiruda: "노기루다",
  noFriend: "노프렌드",
} as const;

/** 여당(주공·프렌드)은 금색, 야당은 하늘색 표시 */
function SideTag({ ruling }: { ruling: boolean }) {
  return (
    <span
      className={cn(
        "rounded px-1 font-semibold text-[10px]",
        ruling ? "bg-amber-400 text-amber-950" : "bg-sky-300/80 text-sky-950",
      )}
    >
      {ruling ? "여당" : "야당"}
    </span>
  );
}

export function RoundResultPanel({
  view,
  startMoney,
  seatName,
  onSubmit,
  onHome,
  onRestart,
}: {
  view: PlayerView;
  startMoney: StartMoney;
  seatName: (seat: number) => string;
  onSubmit: (action: Action) => void;
  /** 게임 첫 화면으로 */
  onHome: () => void;
  /** 혼자 하기: 같은 설정으로 새 판. 온라인·다시 보기는 없다 */
  onRestart: (() => void) | undefined;
}) {
  const result = view.result;
  // 판 점수 없이 끝났다: 끊긴 사람을 더 기다리지 않고 중간에 끝냈다(멘탈 포커 온라인).
  if (view.phase === "gameOver" && (!result || !view.goal))
    return (
      <Panel title={QUIT_TITLE}>
        <p className="text-center text-sm">이번 판은 점수를 매기지 않았어요.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <RoundEndButtons
            onRestart={onRestart}
            onHome={onHome}
            {...PANEL_BUTTONS}
          />
        </div>
      </Panel>
    );
  if (!result || !view.goal) return null;
  const bankrupt = view.order.some((s) => (view.money[s] ?? 0) <= 0);
  const ruling = view.seat === view.declarer || view.seat === view.friend;
  const won = ruling === result.rulingWon;
  const gameOver = view.phase === "gameOver";
  const myMoney = view.money[view.seat] ?? 0;
  const rank =
    view.order.filter((s) => (view.money[s] ?? 0) > myMoney).length + 1;
  const isRuling = (seat: number) =>
    seat === view.declarer || seat === view.friend;
  // 둘이 하면 점수 카드가 아니라 이긴 턴을 센다(엔진 `history.scored`·`rulingPoints`)
  const two = view.rules.playerCount === 2;
  /** 선을 잡은 턴의 비율. 엔진 값은 턴마다 10이라 10턴인 판에서만 그대로 %다 */
  const leadShare = (seat: number) =>
    Math.round(
      ((view.history?.share[seat] ?? 0) * 10) / Math.max(1, view.tricks.length),
    );
  // 우리 편 줄은 굵게, 배경을 살짝 밝게
  const teamRow = (seat: number) =>
    cn(isRuling(seat) === ruling && "bg-white/10 font-bold");
  return (
    <Panel
      title={
        <>
          <span>
            {gameOver && !bankrupt ? QUIT_TITLE : won ? "승리!" : "패배"}
          </span>
          {gameOver && ` · ${view.order.length}명 중 ${rank}등`}
        </>
      }
    >
      {bankrupt && (
        <p className="panel-aside text-center text-sm">
          돈이 0이 된 사람이 생겨 게임이 끝났어요.
        </p>
      )}
      {/* 낮은 패널에서는 공약·점수 셈·분석을 한 줄에 잇고, 넘치면 줄을 바꾼다. 보통 모양에서는 분석이 표 아래에 온다 */}
      <div className="contents [@container_panel_(max-height:300px)]:flex [@container_panel_(max-height:300px)]:flex-wrap [@container_panel_(max-height:300px)]:justify-center [@container_panel_(max-height:300px)]:gap-x-3">
        <p className="text-center text-sm [@container_panel_(max-height:300px)]:text-xs">
          <RichText
            text={`${seatName(view.declarer ?? 0)}의 공약 ${goalLabel(view.goal, view.rules.playerCount)} — 여당 ${result.rulingPoints}${two ? "턴" : "장"} ${result.rulingWon ? "달성" : "실패"}`}
          />
        </p>
        <p className="text-center text-xs opacity-70">
          <RichText
            text={`기본 ${result.staticRun ? "20(런)" : Math.max(0, result.base)}${result.multipliers.map((m) => ` × 2(${MULTIPLIER_LABEL[m]})`).join("")} = 한 사람당 ${result.moved}`}
          />
        </p>
        {view.history && (
          // 펴면 표가 한 줄을 다 쓴다
          <details className="order-1 text-xs open:w-full">
            <summary className="cursor-pointer text-center opacity-70">
              이번 판 분석
            </summary>
            <table className="wrap-normal mx-auto mt-2 tabular-nums">
              <thead className="opacity-60">
                <tr>
                  <th />
                  <th className="pr-3 text-left">이름</th>
                  <th className="px-1">{two ? "이긴 턴" : "득점"}</th>
                  {!two && (
                    <>
                      <th
                        className="px-1"
                        title="같은 편이 이긴 턴에 점수 카드를 낸 수"
                      >
                        도움
                      </th>
                      <th
                        className="px-1"
                        title="상대 편이 이긴 턴에 점수 카드를 낸 수"
                      >
                        실점
                      </th>
                    </>
                  )}
                  <th className="px-1" title="선을 잡은 턴의 비율">
                    점유율
                  </th>
                </tr>
              </thead>
              <tbody>
                {view.players.map((seat) => (
                  <tr key={seat} className={teamRow(seat)}>
                    <td className="py-0.5 pr-2 pl-1">
                      <SideTag ruling={isRuling(seat)} />
                    </td>
                    <td className="wrap-anywhere min-w-12 pr-3">
                      {seatName(seat)}
                    </td>
                    <td className="px-1 text-center">
                      {view.history?.scored[seat] ?? 0}
                    </td>
                    {!two && (
                      <>
                        <td className="px-1 text-center">
                          {view.history?.assist[seat] ?? 0}
                        </td>
                        <td className="px-1 text-center">
                          {view.history?.lost[seat] ?? 0}
                        </td>
                      </>
                    )}
                    <td className="px-1 text-center">{leadShare(seat)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </div>
      {/* 점수판처럼 수 칸은 빈칸에서만 줄을 바꾸고, 좁으면 이름만 줄을 바꾼다 */}
      <table
        className={cn(
          "wrap-normal mx-auto text-sm tabular-nums",
          // 여섯 명부터는 낮은 패널에 다 들게 글자도 줄인다
          view.order.length > 5 &&
            "[@container_panel_(max-height:300px)]:text-xs",
        )}
      >
        <tbody>
          {view.order.map((seat) => {
            const before = startMoney[seat] ?? view.money[seat] ?? 0;
            const after = view.money[seat] ?? 0;
            const delta = after - before;
            return (
              <tr key={seat} className={teamRow(seat)}>
                <td className="py-0.5 pr-2 pl-1 [@container_panel_(max-height:300px)]:py-0">
                  <SideTag ruling={isRuling(seat)} />
                </td>
                <td className="wrap-anywhere min-w-12 pr-3">
                  {seatName(seat)}
                  {seat === view.declarer && " (주공)"}
                  {seat === view.friend && " (프렌드)"}
                  {after <= 0 && " (파산)"}
                </td>
                <td className="pr-3 text-right">
                  {minusOnly(shownMoney(after), 0)}
                </td>
                <td
                  className={cn(
                    "text-right",
                    delta > 0
                      ? "text-emerald-300"
                      : delta < 0
                        ? "text-red-300"
                        : "opacity-50",
                  )}
                >
                  {/* 판 앞의 돈을 모르면 0으로 적지 않고 비운다 */}
                  {startMoney[seat] !== undefined &&
                    signed(shownMoney(delta), 0)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {gameOver ? (
        <PanelButtons>
          <RoundEndButtons
            onRestart={onRestart}
            onHome={onHome}
            {...PANEL_BUTTONS}
          />
        </PanelButtons>
      ) : (
        view.decision?.kind === "continue" && (
          <PanelButtons>
            <ActionButton onClick={() => onSubmit({ type: "continue" })}>
              다음 판
            </ActionButton>
          </PanelButtons>
        )
      )}
    </Panel>
  );
}
