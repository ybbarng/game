"use client";

import { useEffect, useRef, useState } from "react";
import { badukStats, summarizeBaduk } from "@/baduk/kit";
import { BaseballStats } from "@/baseball/components/BaseballStats";
import { baseballStats } from "@/baseball/kit";
import { ChessStats } from "@/chess/components/ChessStats";
import { chessStats } from "@/chess/kit";
import { LiveBox } from "@/components/LiveBox";
import { GalaxyStats } from "@/galaxy/components/GalaxyStats";
import { galaxyStats } from "@/galaxy/kit";
import type { KitStats } from "@/game/kit";
import { mightyStats, summarizeMighty } from "@/game/mighty-stats";
import { useSettings } from "@/game/settings";
import { shownMoney } from "@/game/shown-money";
import { kirudaName } from "@/game/terms";
import { GostopStats } from "@/gostop/components/GostopStats";
import { gostopStats } from "@/gostop/kit";
import { heartsStats, summarizeHearts } from "@/hearts/stats";
import { janggiStats, summarizeJanggi } from "@/janggi/kit";
import { cn } from "@/lib/cn";
import { grouped, minusOnly, signedGrouped } from "@/lib/signed";
import { MinhwatuStats } from "@/minhwatu/components/MinhwatuStats";
import { minhwatuStats } from "@/minhwatu/stats";
import { NyrongppongStats } from "@/nyrongppong/components/NyrongppongStats";
import { nyrongppongStats } from "@/nyrongppong/kit";
import { omokStats, summarizeOmok } from "@/omok/kit";
import { OnecardStats } from "@/onecard/components/OnecardStats";
import { onecardStats } from "@/onecard/kit";
import { listArchives } from "@/review/archive";
import { YutStats } from "@/yut/components/YutStats";
import { yutStats } from "@/yut/kit";

import { AchievementsCard, PeopleCard, recordsOf } from "./game-extras";
import { measured, ownRounds, summarizeOwn } from "./own-play";
import { peopleFromArchives } from "./people";
import { filterBook, PERIOD_LABEL, PERIODS, type Period } from "./period";

import { clearStats, importStats, loadStats, type StatsBook } from "./records";
import {
  Card,
  Counts,
  Moments,
  pct,
  RateBar,
  RateColumns,
  ResultStrip,
  StatTile,
  TrendLine,
} from "./widgets";

type GameTab =
  | "mighty"
  | "hearts"
  | "omok"
  | "janggi"
  | "chess"
  | "baduk"
  | "nyrongppong"
  | "gostop"
  | "minhwatu"
  | "baseball"
  | "yut"
  | "galaxy"
  | "onecard";

const TAB_LABEL: Record<GameTab, string> = {
  omok: "● 오목",
  janggi: "楚 장기",
  baduk: "⚫ 바둑",
  chess: "♞ 체스",
  gostop: "🎴 고스톱",
  minhwatu: "🎴 민화투",
  nyrongppong: "🎴 나이롱뽕",
  mighty: "♠ 마이티",
  hearts: "♥ 하트",
  baseball: "⚾ 숫자야구",
  yut: "🪵 윷놀이",
  galaxy: "✶ 은하 한 바퀴",
  onecard: "🃏 원카드",
};

/** 게임마다 승패 단위와 업적(게임 키트의 `stats`) */
const KIT_STATS: Record<GameTab, KitStats<never, never>> = {
  mighty: mightyStats,
  hearts: heartsStats,
  omok: omokStats,
  janggi: janggiStats,
  chess: chessStats,
  baduk: badukStats,
  nyrongppong: nyrongppongStats,
  gostop: gostopStats,
  minhwatu: minhwatuStats,
  baseball: baseballStats,
  yut: yutStats,
  galaxy: galaxyStats,
  onecard: onecardStats,
};

/** 게임 성적(게임 승률, 게임 1등)도 보이는 탭. 판 기록이 없어도 끝낸 게임이 있으면 그린다 */
const SHOWS_GAMES: ReadonlySet<GameTab> = new Set([
  "mighty",
  "hearts",
  "minhwatu",
  "nyrongppong",
]);

/** 이 탭에 보일 기록이 있나. 그만둔 게임은 성적에 들지 않아 세지 않는다 */
function hasRecords({ rounds, games }: StatsBook, tab: GameTab): boolean {
  if (rounds.some((r) => r.game === tab)) return true;
  return (
    SHOWS_GAMES.has(tab) &&
    games.some(
      (g) => g.game === tab && !(g.data as { retired: boolean }).retired,
    )
  );
}

/** 열 판마다 한 단계 오른다 */
const ROUNDS_PER_LEVEL = 10;

const RANKS = ["1등", "2등", "3등", "4등"];

const ROLE_NAME = { declarer: "주공", friend: "프렌드", opposition: "야당" };

/**
 * 내 기록: 이 기기에 쌓인 판·게임 기록으로 승률과 여러 지표를 보여 준다(오버워치 개인 프로필처럼).
 * 기록은 서버 없이 이 브라우저에만 있으므로 내보내기·가져오기로 옮기거나 남겨 둔다
 */
export function ProfilePage() {
  const name = useSettings((s) => s.playerName);
  const [book, setBook] = useState<StatsBook | null>(null);
  const [tab, setTab] = useState<GameTab>("mighty");
  const [period, setPeriod] = useState<Period>("all");
  /** 기간을 거를 때 쓰는 지금(기록을 읽을 때 한 번 정한다) */
  const [now, setNow] = useState(() => new Date(0));
  /** 옛 친구와 하기 기록의 같이 한 사람(복기 기록의 자리 이름에서) */
  const [archivePeople, setArchivePeople] = useState<
    ReadonlyMap<string, readonly string[]>
  >(new Map());
  const botNames = useSettings((s) => s.botNames);
  const [confirmClear, setConfirmClear] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** 들어온 게임의 처음 화면. 게임 목록에서 왔으면 목록 */
  const [back, setBack] = useState("/");
  const file = useRef<HTMLInputElement>(null);

  // 저장소는 브라우저에만 있으므로 그린 뒤에 읽는다.
  useEffect(() => {
    setBook(loadStats());
    setNow(new Date());
    // 게임에서 들어왔으면 그 게임 기록부터 보이고 그 게임으로 돌아간다.
    const game = new URLSearchParams(window.location.search).get("game");
    if (
      game === "mighty" ||
      game === "hearts" ||
      game === "omok" ||
      game === "janggi" ||
      game === "chess" ||
      game === "baduk" ||
      game === "nyrongppong" ||
      game === "gostop" ||
      game === "minhwatu" ||
      game === "baseball" ||
      game === "yut" ||
      game === "galaxy" ||
      game === "onecard"
    ) {
      setBack(`/${game}`);
      setTab(game);
    }
  }, []);
  useEffect(() => {
    let live = true;
    void listArchives().then((archives) => {
      if (live) setArchivePeople(peopleFromArchives(archives, botNames));
    });
    return () => {
      live = false;
    };
  }, [botNames]);
  if (!book) return <main className="min-h-dvh bg-slate-950" />;

  const shown = filterBook(book, period, now);
  const spec = KIT_STATS[tab];
  const hasAny = hasRecords(book, tab);
  const hasShown = hasRecords(shown, tab);

  const total = ownRounds(book.rounds).length;
  const level = Math.floor(total / ROUNDS_PER_LEVEL) + 1;
  const progress = (total % ROUNDS_PER_LEVEL) / ROUNDS_PER_LEVEL;

  const exportBook = () => {
    const blob = new Blob([JSON.stringify(book)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `game-stats-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const importBook = async (f: File) => {
    const known = importStats(await f.text()) !== null;
    const next = loadStats();
    setNotice(
      known
        ? `가져왔어요. 이제 ${ownRounds(next.rounds).length}판이 있어요.`
        : "기록 파일이 아니에요.",
    );
    setBook(next);
  };

  return (
    <main className="wrap-anywhere min-h-dvh break-keep bg-slate-950 px-4 py-6 text-white">
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <header className="flex flex-col gap-4 rounded-3xl bg-[linear-gradient(135deg,#14532d_0%,#0f172a_70%)] p-5 shadow-2xl">
          <div className="flex items-center justify-between gap-3">
            <a
              href={back}
              className="rounded-lg bg-white/10 px-3 py-1 text-sm hover:bg-white/15"
            >
              ← 처음으로
            </a>
            <a
              href="/review"
              className="rounded-lg bg-white/10 px-3 py-1 text-sm hover:bg-white/15"
            >
              지난 게임 복기 →
            </a>
            <span className="hidden text-white/75 text-xs sm:inline">
              {book.rounds.length > 0
                ? `${new Date(book.since).toLocaleDateString("ko-KR")}부터`
                : ""}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex size-20 shrink-0 flex-col items-center justify-center rounded-2xl border-2 border-amber-300/70 bg-black/40">
              <span className="text-[10px] text-amber-200/80">레벨</span>
              <span className="font-black text-3xl text-amber-200">
                {level}
              </span>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <h1 className="font-black text-2xl">
                {name || "이름 없는 플레이어"}
              </h1>
              <div className="text-sm text-white/70">
                {total}판 · 게임 {book.games.length}번
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-amber-300"
                  style={{ width: `${progress * 100}%` }}
                />
              </div>
              <div className="text-white/75 text-xs">
                다음 레벨까지 {ROUNDS_PER_LEVEL - (total % ROUNDS_PER_LEVEL)}판
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5" role="tablist">
            {(
              [
                "omok",
                "janggi",
                "baduk",
                "chess",
                "mighty",
                "hearts",
                "gostop",
                "minhwatu",
                "nyrongppong",
                "onecard",
                "baseball",
                "yut",
                "galaxy",
              ] as const
            ).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={cn(
                  "rounded-full px-4 py-1.5 font-semibold text-sm",
                  tab === t ? "bg-white text-black" : "bg-white/10",
                )}
              >
                {TAB_LABEL[t]}
              </button>
            ))}
          </div>
          <fieldset className="flex flex-wrap gap-1.5" aria-label="기간">
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={period === p}
                onClick={() => setPeriod(p)}
                className={cn(
                  "rounded-lg px-3 py-1 text-xs",
                  period === p
                    ? "bg-amber-200 font-semibold text-black"
                    : "bg-black/30 text-white/80 hover:bg-black/40",
                )}
              >
                {PERIOD_LABEL[p]}
              </button>
            ))}
          </fieldset>
        </header>

        {hasAny && !hasShown ? (
          <p className="rounded-3xl border border-white/10 bg-black/35 p-4 text-sm text-white/70">
            이 기간에는 기록이 없어요.
          </p>
        ) : tab === "mighty" ? (
          <MightyStats book={shown} />
        ) : tab === "hearts" ? (
          <HeartsStats book={shown} />
        ) : tab === "janggi" ? (
          <JanggiStats book={shown} />
        ) : tab === "baduk" ? (
          <BadukStats book={shown} />
        ) : tab === "chess" ? (
          <ChessStats book={shown} />
        ) : tab === "gostop" ? (
          <GostopStats book={shown} />
        ) : tab === "minhwatu" ? (
          <MinhwatuStats book={shown} />
        ) : tab === "nyrongppong" ? (
          <NyrongppongStats book={shown} />
        ) : tab === "baseball" ? (
          <BaseballStats book={shown} />
        ) : tab === "yut" ? (
          <YutStats book={shown} />
        ) : tab === "galaxy" ? (
          <GalaxyStats book={shown} />
        ) : tab === "onecard" ? (
          <OnecardStats book={shown} />
        ) : (
          <OmokStats book={shown} />
        )}

        {hasShown && (
          <PeopleCard
            spec={spec}
            records={recordsOf(shown, tab)}
            fallback={archivePeople}
          />
        )}
        {hasAny && (
          <AchievementsCard spec={spec} records={recordsOf(book, tab)} />
        )}

        <Card title="기록 관리">
          <p className="text-sm text-white/60">
            기록은 이 브라우저에만 있어요. 브라우저 데이터를 지우면 함께
            사라지니, 가끔 내보내 두세요.
          </p>
          <div className="flex flex-wrap gap-2 text-sm">
            <button
              type="button"
              onClick={exportBook}
              className="rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/15"
            >
              내보내기
            </button>
            <button
              type="button"
              onClick={() => file.current?.click()}
              className="rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/15"
            >
              가져오기
            </button>
            <input
              ref={file}
              type="file"
              accept="application/json,.json"
              className="hidden"
              aria-label="기록 파일"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importBook(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => {
                if (!confirmClear) {
                  setConfirmClear(true);
                  return;
                }
                clearStats();
                setBook(loadStats());
                setConfirmClear(false);
                setNotice("기록을 지웠어요.");
              }}
              className={cn(
                "rounded-lg px-3 py-1.5",
                confirmClear ? "bg-rose-600" : "bg-white/10 hover:bg-white/15",
              )}
            >
              {confirmClear ? "정말 모두 지울까요?" : "기록 지우기"}
            </button>
          </div>
          <LiveBox className="text-sm text-white/80">{notice}</LiveBox>
        </Card>
      </div>
    </main>
  );
}

function Empty() {
  return <Card title="아직 기록이 없어요" />;
}

function MightyStats({ book }: { book: StatsBook }) {
  const s = summarizeOwn(summarizeMighty, book, [
    "rounds",
    "overall",
    "byRole",
    "byGoal",
    "byKiruda",
    "byPlayers",
    "bestStreak",
    "streak",
    "recent",
    "money",
    "bestRound",
    "worstRound",
    "moneyLine",
  ]);
  if (s.rounds === 0 && s.games === 0) return <Empty />;
  const c = s.counts;
  const { declarer, friend, opposition } = s.byRole;
  const out = s.rounds - s.overall.n;
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile
          label="판 승률"
          value={pct(s.overall.won, s.overall.n)}
          sub={`${s.overall.won}승 ${s.overall.n - s.overall.won}패`}
        />
        <StatTile
          label="주공 성공률"
          value={pct(s.byRole.declarer.won, s.byRole.declarer.n)}
          sub={`공약 ${s.byRole.declarer.n}번`}
        />
        <StatTile
          label="번 돈"
          value={measured(s, signedGrouped(shownMoney(s.money)))}
          sub={`한 판 최고 ${measured(s, signedGrouped(shownMoney(s.bestRound)))}`}
        />
        <StatTile
          label="게임 1등"
          value={pct(s.firsts.won, s.firsts.n)}
          sub={`${s.firsts.won}/${s.firsts.n}게임`}
        />
      </div>

      <Card title="숫자로 보기">
        <Counts
          items={[
            { label: "총 판", value: s.rounds },
            { label: "이긴 판", value: s.overall.won },
            { label: "진 판", value: s.overall.n - s.overall.won },
            ...(out > 0 ? [{ label: "죽어서 빠진 판", value: out }] : []),
            { label: "주공", value: declarer.n, sub: `성공 ${declarer.won}` },
            { label: "프렌드", value: friend.n, sub: `승 ${friend.won}` },
            { label: "야당", value: opposition.n, sub: `승 ${opposition.won}` },
            { label: "출마한 판", value: c.bids },
            { label: "먹은 턴", value: c.tricks },
            { label: "딴 점수 카드", value: c.points },
            { label: "조커 낸 판", value: c.jokerPlays },
            {
              label: "조커콜",
              value: c.jokerCalls,
              sub: `효과 ${c.jokerCallEffective}`,
            },
            { label: "조커콜로 조커 끌어냄", value: c.jokerCallHits },
            { label: "조커콜 턴 먹음", value: c.jokerCallWins },
          ]}
        />
      </Card>

      <Card title="역할별 승률">
        {(["declarer", "friend", "opposition"] as const).map((role) => (
          <RateBar
            key={role}
            label={ROLE_NAME[role]}
            won={s.byRole[role].won}
            n={s.byRole[role].n}
          />
        ))}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card title="공약별 성공률(주공)">
          {s.byGoal.length > 0 ? (
            <RateColumns
              items={s.byGoal.map((g) => ({
                label: g.tricks ? `${g.score}턴` : `${g.score}`,
                won: g.rate.won,
                n: g.rate.n,
              }))}
            />
          ) : (
            <p className="text-sm text-white/50">아직 공약을 걸지 않았어요.</p>
          )}
        </Card>
        <Card title="기루다별 성공률(주공)">
          {s.byKiruda.length > 0 ? (
            s.byKiruda.map((k) => (
              <RateBar
                key={k.kiruda}
                label={kirudaName(k.kiruda)}
                won={k.rate.won}
                n={k.rate.n}
              />
            ))
          ) : (
            <p className="text-sm text-white/50">아직 공약을 걸지 않았어요.</p>
          )}
        </Card>
      </div>

      <Card title="번 돈 흐름(최근 100판)">
        <TrendLine
          values={s.moneyLine.map(shownMoney)}
          unit=""
          label="쌓인 돈"
        />
        <p className="text-white/75 text-xs">
          가장 크게 잃은 판{" "}
          {measured(s, signedGrouped(shownMoney(s.worstRound)))} · 가장 긴 연승{" "}
          {s.bestStreak}판 ·{" "}
          {s.streak >= 0 ? `지금 ${s.streak}연승` : `지금 ${-s.streak}연패`}
        </p>
      </Card>

      <Card title={`최근 ${s.recent.length}판`}>
        <ResultStrip
          title="최근 판 결과"
          results={s.recent.map((r) => ({
            won: r.won,
            title: ROLE_NAME[r.role],
          }))}
        />
      </Card>

      <Card title="명장면">
        <Moments
          items={[
            { icon: "🏃", label: "런으로 이김", count: s.moments.run },
            { icon: "↩️", label: "백런으로 이김", count: s.moments.reverseRun },
            {
              icon: "🙅",
              label: "노프렌드 성공",
              count: s.moments.noFriendWin,
            },
            {
              icon: "🚫",
              label: "노기루다 성공",
              count: s.moments.noKirudaWin,
            },
            { icon: "👑", label: "마이티 낸 판", count: s.moments.mighty },
            { icon: "🃏", label: "조커콜 한 판", count: s.moments.jokerCall },
            { icon: "🗡️", label: "죽인 판", count: s.moments.killer },
            { icon: "💀", label: "죽은 판", count: s.moments.killed },
          ]}
        />
      </Card>

      {s.byPlayers.length > 1 && (
        <Card title="몇 마별 승률">
          {s.byPlayers.map((p) => (
            <RateBar
              key={p.players}
              label={`${p.players}마`}
              won={p.rate.won}
              n={p.rate.n}
            />
          ))}
        </Card>
      )}
    </>
  );
}

function HeartsStats({ book }: { book: StatsBook }) {
  // 하트는 게임으로 승패를 세어 판에는 승패 칸이 없다
  const s = summarizeHearts(ownRounds(book.rounds), book.games);
  if (s.rounds === 0 && s.games === 0) return <Empty />;
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile
          label="게임 승률"
          value={pct(s.wins, s.games)}
          sub={`${s.wins}/${s.games}게임`}
        />
        <StatTile
          label="판 평균 점수"
          value={measured(s, minusOnly(s.average))}
        />
        <StatTile
          label="0점 판"
          value={pct(s.clean, s.rounds)}
          sub={`${s.clean}/${s.rounds}판`}
        />
        <StatTile
          label="가장 좋은 게임"
          value={s.bestGame === null ? "—" : grouped(s.bestGame)}
        />
      </div>
      <Card title="숫자로 보기">
        <Counts
          items={[
            { label: "총 판", value: s.rounds },
            { label: "끝낸 게임", value: s.games },
            { label: "이긴 게임", value: s.wins },
            { label: "받은 점수", value: s.points },
            { label: "먹은 턴", value: s.tricks },
            { label: "0점 판", value: s.clean },
            { label: "♠Q 먹은 판", value: s.queen },
            { label: "문 슛 성공", value: s.moonMe },
            { label: "문 슛 당함", value: s.moonOther },
          ]}
        />
      </Card>
      <Card title="게임 순위">
        {s.ranks.map((count, i) => (
          <RateBar key={RANKS[i]} label={RANKS[i]} won={count} n={s.games} />
        ))}
      </Card>
      <Card title={`최근 ${s.recent.length}판에 받은 점수`}>
        <TrendLine values={s.recent} unit="점" label="판마다 받은 점수" />
      </Card>
      <Card title="명장면">
        <Moments
          items={[
            { icon: "🌙", label: "문 슛 성공", count: s.moonMe },
            { icon: "🌑", label: "문 슛 당함", count: s.moonOther },
            { icon: "👸", label: "♠Q 먹은 판", count: s.queen },
            { icon: "🧼", label: "0점 판", count: s.clean },
          ]}
        />
      </Card>
    </>
  );
}

function OmokStats({ book }: { book: StatsBook }) {
  const s = summarizeOwn(summarizeOmok, book, [
    "rounds",
    "wins",
    "losses",
    "draws",
    "black",
    "white",
    "recent",
  ]);
  if (s.rounds === 0) return <Empty />;
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile
          label="판 승률"
          value={pct(s.wins, s.rounds)}
          sub={`${s.wins}승 ${s.losses}패 ${s.draws}무`}
        />
        <StatTile
          label="평균 수"
          value={measured(s.own, s.averageMoves.toFixed(0))}
        />
        <StatTile label="가장 빠른 승리" value={s.fastestWin ?? "—"} />
        <StatTile
          label="다섯으로 이김"
          value={s.byFive}
          sub={`기권승 ${s.byResign}판`}
        />
      </div>
      <Card title="돌 색별 승률">
        <RateBar label="● 흑(먼저)" won={s.black.won} n={s.black.n} />
        <RateBar label="○ 백" won={s.white.won} n={s.white.n} />
      </Card>
      <Card title={`최근 ${s.recent.length}판`}>
        <ResultStrip
          title="최근 판 결과"
          results={s.recent.filter((r) => r !== 0).map((r) => ({ won: r > 0 }))}
        />
      </Card>
    </>
  );
}

function BadukStats({ book }: { book: StatsBook }) {
  const s = summarizeOwn(summarizeBaduk, book, [
    "rounds",
    "wins",
    "losses",
    "black",
    "white",
    "recent",
  ]);
  if (s.rounds === 0) return <Empty />;
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile
          label="판 승률"
          value={pct(s.wins, s.rounds)}
          sub={`${s.wins}승 ${s.losses}패`}
        />
        <StatTile
          label="평균 수"
          value={measured(s.own, s.averageMoves.toFixed(0))}
        />
        <StatTile
          label="세어서 이김"
          value={s.byScore}
          sub={s.byScore > 0 && `평균 ${s.averageMargin.toFixed(1)}점 차`}
        />
        <StatTile label="기권승" value={s.byResign} />
      </div>
      <Card title="돌 색별 승률">
        <RateBar label="흑(먼저)" won={s.black.won} n={s.black.n} />
        <RateBar label="백" won={s.white.won} n={s.white.n} />
      </Card>
      <Card title={`최근 ${s.recent.length}판`}>
        <ResultStrip
          title="최근 판 결과"
          results={s.recent.map((r) => ({ won: r > 0 }))}
        />
      </Card>
    </>
  );
}

function JanggiStats({ book }: { book: StatsBook }) {
  const s = summarizeOwn(summarizeJanggi, book, [
    "rounds",
    "wins",
    "losses",
    "cho",
    "han",
    "recent",
  ]);
  if (s.rounds === 0) return <Empty />;
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile
          label="판 승률"
          value={pct(s.wins, s.rounds)}
          sub={`${s.wins}승 ${s.losses}패`}
        />
        <StatTile
          label="평균 수"
          value={measured(s.own, s.averageMoves.toFixed(0))}
        />
        <StatTile
          label="외통으로 이김"
          value={s.byCheckmate}
          sub={`점수승 ${s.byScore}판`}
        />
        <StatTile label="기권승" value={s.byResign} />
      </div>
      <Card title="편별 승률">
        <RateBar label="초(먼저)" won={s.cho.won} n={s.cho.n} />
        <RateBar label="한" won={s.han.won} n={s.han.n} />
      </Card>
      <Card title={`최근 ${s.recent.length}판`}>
        <ResultStrip
          title="최근 판 결과"
          results={s.recent.map((r) => ({ won: r > 0 }))}
        />
      </Card>
    </>
  );
}
