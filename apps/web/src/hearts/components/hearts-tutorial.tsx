import { heartsBeginnerBot } from "@game/hearts-ai";
import {
  type Action,
  createHeartsScenario,
  type GameEvent,
  type PlayerView,
} from "@game/hearts-engine";

import type { Card } from "@game/mighty-engine";

import { CardArt } from "@/components/card-art/CardArt";
import type { TutorialKit } from "@/components/tutorial/kit";
import { LocalMatch } from "@/game/local-match";
import { browserPace } from "@/game/pace";
import { useCardTheme } from "@/game/settings";
import { useFairBar } from "@/net/fair-bar";
import { useHeartsTutorialProgress } from "@/tutorial/progress";

import { heartsKit } from "../kit";
import { type ScoreBoard, type ScoreRow, signedPoints } from "../score-quiz";
import { useHearts } from "../store";
import { sortHearts } from "../terms";
import {
  HEARTS_LESSONS,
  HEARTS_TUTORIAL_RULES,
  type HeartsScenario,
} from "../tutorial";
import { SEAT_NAMES } from "../tutorial-tricks";
import { HeartsTable } from "./HeartsTable";

const NAMES = [...SEAT_NAMES];

function SceneCard({ card }: { card: Card }) {
  const theme = useCardTheme();
  return (
    <div className="aspect-[5/7] w-11 drop-shadow-md">
      <CardArt card={card} theme={theme} />
    </div>
  );
}

/** 점수 표의 칸. 네 사람 모두 비어 있는 칸은 그리지 않는다 */
const BOARD_COLUMNS: {
  title: string;
  cell: (row: ScoreRow) => string | undefined;
}[] = [
  { title: "먹은 하트", cell: ({ taken }) => taken && `${taken.hearts}장` },
  {
    title: "먹은 스페이드\u00a0Q",
    cell: ({ taken }) => taken && (taken.queen ? "1장" : "0장"),
  },
  {
    title: "먹은 다이아몬드\u00a0J",
    cell: ({ taken }) =>
      taken?.jack === undefined ? undefined : taken.jack ? "1장" : "0장",
  },
  {
    title: "지난 판까지",
    cell: ({ before }) => (before === undefined ? undefined : `${before}점`),
  },
  {
    title: "이 판 점수",
    cell: ({ points }) =>
      points === undefined
        ? undefined
        : points === null
          ? "?"
          : signedPoints(points),
  },
  {
    title: "이 판까지 점수",
    cell: ({ after }) => (after === undefined ? undefined : `${after}점`),
  },
];

/** 점수 문제의 표: 줄은 네 사람 */
function ScoreBoardView({ board }: { board: ScoreBoard }) {
  const columns = BOARD_COLUMNS.filter((c) =>
    board.some((row) => c.cell(row) !== undefined),
  );
  return (
    <div
      data-scene
      className="mx-auto w-full max-w-sm rounded-2xl bg-black/25 p-3"
    >
      <table className="w-full break-keep text-center text-sm text-white tabular-nums">
        <thead>
          <tr className="text-white/70 text-xs">
            <td />
            {columns.map((c) => (
              <th key={c.title} scope="col" className="px-1 pb-2 font-normal">
                {c.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {board.map((row, seat) => (
            <tr key={NAMES[seat]} className="border-white/10 border-t">
              <th
                scope="row"
                className="whitespace-nowrap py-1.5 pr-1 text-left font-normal"
              >
                {NAMES[seat]}
              </th>
              {columns.map((c) => (
                <td key={c.title}>{c.cell(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 퀴즈 그림: 점수 표, 또는 선부터 낸 카드(낸 사람 이름 아래)와 내 차례면 내 손패. 누를 수 없다 */
function HeartsSceneView({ scenario }: { scenario: HeartsScenario }) {
  return scenario.board ? (
    <ScoreBoardView board={scenario.board} />
  ) : (
    <TrickSceneView scenario={scenario} />
  );
}

function TrickSceneView({ scenario }: { scenario: HeartsScenario }) {
  const leader = scenario.leader ?? 0;
  const plays = scenario.trick ?? [];
  const mine = scenario.hands[0] ?? [];
  return (
    <div
      data-scene
      className="mx-auto flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl bg-black/25 p-3"
    >
      {plays.length > 0 && (
        <ol className="flex flex-wrap justify-center gap-2">
          {plays.map((card, i) => {
            const seat = (leader + i) % NAMES.length;
            return (
              <li
                key={card}
                data-scene-play={seat}
                className="flex flex-col items-center gap-1 text-white/80 text-xs"
              >
                <SceneCard card={card} />
                <span>
                  {NAMES[seat]}
                  {i === 0 && " (선)"}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {mine.length > 0 && (
        <>
          <div className="flex flex-wrap justify-center gap-1">
            {sortHearts(mine).map((card) => (
              <SceneCard key={card} card={card} />
            ))}
          </div>
          <span className="text-white/60 text-xs">내 손패 {mine.length}장</span>
        </>
      )}
    </div>
  );
}

/** 하트 배우기. 미션 상대는 입문 컴퓨터다 */
export const heartsTutorial: TutorialKit<
  PlayerView,
  GameEvent,
  HeartsScenario,
  Action
> = {
  title: "하트 배우기",
  background: "bg-[radial-gradient(ellipse_at_center,#7f1d1d_0%,#3b0a0a_80%)]",
  lessons: HEARTS_LESSONS,
  progress: useHeartsTutorialProgress,
  glossary: false,
  Scene: HeartsSceneView,
  startMission(scenario) {
    const seed = Math.floor(Math.random() * 2 ** 31);
    const match = new LocalMatch({
      kit: heartsKit,
      rules: HEARTS_TUTORIAL_RULES,
      seed,
      bot: heartsBeginnerBot,
      pace: browserPace,
      ...(scenario
        ? {
            initialState: createHeartsScenario({
              rules: HEARTS_TUTORIAL_RULES,
              ...scenario,
            }),
          }
        : {}),
    });
    useHearts.getState().attachOnline(match, NAMES);
    useFairBar.getState().reset();
  },
  subscribe: (listener) =>
    useHearts.subscribe((state, prev) => {
      if (state.seq !== prev.seq && state.view)
        listener(state.view, state.events);
    }),
  endMission: () => useHearts.getState().leave(),
  Table: ({ onExit, ...props }) => (
    <HeartsTable
      {...props}
      onExit={() => {
        useHearts.getState().leave();
        onExit();
      }}
    />
  ),
};
