"use client";

import {
  encodeHeartsRules,
  type HeartsRules,
  WINDOWS_RULE_CODE,
} from "@game/hearts-engine";
import { useEffect, useState } from "react";
import { GameHome } from "@/components/GameHome";
import { HIT_AREA } from "@/components/hit-area";
import { RoomScreen } from "@/components/LazyRoomScreen";
import { Chips } from "@/components/options/Chip";
import { Section, SubScreen } from "@/components/options/SubScreen";
import { ActionButton } from "@/components/panels/common";
import { SuitStylePicker } from "@/components/SuitStylePicker";
import { SuitText } from "@/components/SuitText";
import { SAFE_P4 } from "@/components/safe-area";
import { LessonPlayer } from "@/components/tutorial/LessonPlayer";
import { RichText } from "@/components/tutorial/RichText";
import { TutorialHome } from "@/components/tutorial/TutorialHome";
import { useScreenHistory } from "@/game/screen-history";
import { cn } from "@/lib/cn";
import { useLessonFromUrl } from "@/lib/url-lesson";
import { seedFromUrl } from "@/lib/url-seed";
import { type HostRestore, hostedRoom } from "@/net/host-store";
import { useHeartsTutorialProgress } from "@/tutorial/progress";

import { HEARTS_LEVELS } from "../bots";
import { heartsRoom } from "../online";
import { HEARTS_OPTION_CHOICES } from "../option-choices";
import { endHeartsSession } from "../session";
import { heartsRules, useHeartsSettings } from "../settings";
import { clearHearts, type HeartsSaved, loadHearts, useHearts } from "../store";
import { HEARTS_LESSONS } from "../tutorial";
import { HeartsTable } from "./HeartsTable";
import { heartsTutorial } from "./hearts-tutorial";

type Screen =
  | { kind: "start" }
  | {
      kind: "online";
      room: string | null;
      resume?: { room: string; restore: HostRestore };
    }
  | { kind: "playing" }
  | { kind: "options" }
  | { kind: "rules" }
  | { kind: "tutorial" }
  | { kind: "lesson"; lessonId: string };

const HEARTS_BG =
  "bg-[radial-gradient(ellipse_at_center,#7f1d1d_0%,#3b0a0a_80%)]";
const BG = cn("flex min-h-dvh justify-center p-4", SAFE_P4, HEARTS_BG);

/** 하트(/hearts) */
export function HeartsApp() {
  // 판·방을 떠날 때(나가기 단추든 뒤로가기든) 하는 정리
  function leavePlay() {
    endHeartsSession();
    useHearts.setState({
      seatNames: null,
      audit: null,
      hostLeft: false,
      reconnecting: false,
      offlineSeats: [],
    });
  }
  // 화면마다 브라우저 기록에 남겨 뒤로가기가 바로 전 화면으로 간다(game/screen-history)
  const [screen, setScreen] = useScreenHistory<Screen>(
    { kind: "start" },
    { leavePlay, restorable: ["options", "rules", "tutorial"] },
  );
  const [saved, setSaved] = useState<HeartsSaved | null>(null);
  const ruleCode = useHeartsSettings((s) => s.ruleCode);
  const level = useHeartsSettings((s) => s.level);
  const newGame = useHearts((s) => s.newGame);
  const resume = useHearts((s) => s.resume);
  const learned = useHeartsTutorialProgress((s) => s.completed.length);
  const lessonFromUrl = useLessonFromUrl();

  useEffect(() => {
    if (screen.kind === "start") setSaved(loadHearts());
  }, [screen.kind]);

  useEffect(() => {
    const room = new URLSearchParams(window.location.search).get("room");
    if (room) {
      setScreen({ kind: "online", room });
      return;
    }
    const lessonId = lessonFromUrl(HEARTS_LESSONS);
    if (lessonId) {
      setScreen({ kind: "lesson", lessonId });
      return;
    }
    const hosted = hostedRoom("hearts");
    if (hosted) setScreen({ kind: "online", room: null, resume: hosted });
  }, [setScreen, lessonFromUrl]);

  const backToStart = () => setScreen({ kind: "start" });

  const rules = heartsRules(ruleCode);
  /**
   * 컴퓨터와 새 판(첫 화면 「나홀로 하트」와 판 끝 「다시 하기」). 고른 규칙·단계 그대로.
   * 씨앗은 첫 화면에서만 주소 `?seed=`를 따르고, 「다시 하기」는 새로 뽑는다
   */
  const startSolo = (seed?: number) =>
    newGame({ rules, ...(seed !== undefined ? { seed } : {}) });

  if (screen.kind === "online")
    return (
      <RoomScreen
        game={heartsRoom}
        rules={rules}
        roomFromUrl={screen.room}
        {...(screen.resume ? { resume: screen.resume } : {})}
        onBack={backToStart}
        onPlaying={() => setScreen({ kind: "playing" })}
      />
    );
  if (screen.kind === "playing")
    return <HeartsTable onExit={backToStart} onRestart={() => startSolo()} />;
  if (screen.kind === "options")
    return <HeartsOptions onBack={() => setScreen({ kind: "start" })} />;
  if (screen.kind === "rules")
    return <HeartsRulesScreen onBack={() => setScreen({ kind: "start" })} />;
  if (screen.kind === "tutorial")
    return (
      <TutorialHome
        tutorial={heartsTutorial}
        onBack={backToStart}
        onOpen={(lessonId) => setScreen({ kind: "lesson", lessonId })}
      />
    );
  if (screen.kind === "lesson")
    return (
      <LessonPlayer
        key={screen.lessonId}
        tutorial={heartsTutorial}
        lessonId={screen.lessonId}
        onExit={() => setScreen({ kind: "tutorial" })}
      />
    );

  const levelLabel = HEARTS_LEVELS.find((l) => l.value === level)?.label;
  return (
    <GameHome
      game="hearts"
      background="bg-[radial-gradient(ellipse_at_center,#7f1d1d_0%,#3b0a0a_80%)]"
      primaryClass="border-rose-300 bg-rose-500 text-white hover:bg-rose-400"
      hero={
        <>
          <div className="text-7xl text-red-500 drop-shadow-[0_4px_12px_rgba(0,0,0,0.5)]">
            ♥
          </div>
          <h1 className="mt-1 font-black text-4xl tracking-wide">하트</h1>
        </>
      }
      tagline={
        <SuitText text="하트와 ♠Q를 가져오지 않게 피하고, 벌점이 가장 적은 사람이 이겨요." />
      }
      {...(saved
        ? {
            resume: () => {
              try {
                resume(saved);
                setScreen({ kind: "playing" });
              } catch {
                clearHearts();
                setSaved(null);
              }
            },
          }
        : {})}
      solo={{
        icon: "♥",
        title: "나홀로 하트",
        detail: `컴퓨터 3명과 · ${ruleCode === WINDOWS_RULE_CODE ? "윈도우 하트" : "직접 정한 규칙"} · ${levelLabel ?? ""}`,
        onClick: () => {
          startSolo(seedFromUrl());
          setScreen({ kind: "playing" });
        },
      }}
      together={{
        icon: "👥",
        title: "다함께 하트",
        detail: "링크로 친구를 불러요.",
        onClick: () => setScreen({ kind: "online", room: null }),
      }}
      learn={{
        title: "하트 배우기",
        learned,
        total: HEARTS_LESSONS.length,
        firstHint: `${HEARTS_LESSONS.length}단원과 미션 3개가 있어요.`,
        onClick: () => setScreen({ kind: "tutorial" }),
      }}
      onOptions={() => setScreen({ kind: "options" })}
      aboutLabel="하트는?"
      onAbout={() => setScreen({ kind: "rules" })}
      credit="윈도우에 들어 있던 하트 규칙을 따라 만들었어요."
    />
  );
}

/** 하트 옵션: 컴퓨터 실력과 규칙 */
function HeartsOptions({ onBack }: { onBack: () => void }) {
  const ruleCode = useHeartsSettings((s) => s.ruleCode);
  const setRuleCode = useHeartsSettings((s) => s.setRuleCode);
  const level = useHeartsSettings((s) => s.level);
  const setLevel = useHeartsSettings((s) => s.setLevel);
  const rules = heartsRules(ruleCode);
  const update = (patch: Partial<HeartsRules>) =>
    setRuleCode(encodeHeartsRules({ ...rules, ...patch }));

  return (
    <SubScreen title="하트 옵션" onBack={onBack} bg={HEARTS_BG}>
      <Section title="컴퓨터 실력">
        <Chips value={level} options={HEARTS_LEVELS} onChange={setLevel} />
        <p className="text-xs opacity-60">
          {HEARTS_LEVELS.find((l) => l.value === level)?.description}
        </p>
      </Section>
      <Section title="무늬 표기">
        <SuitStylePicker detail />
      </Section>
      <Section title="규칙">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs opacity-70">{ruleCode}</span>
          {ruleCode !== WINDOWS_RULE_CODE && (
            <button
              type="button"
              onClick={() => setRuleCode(WINDOWS_RULE_CODE)}
              className="rounded bg-white/10 px-2 py-0.5 text-xs"
            >
              윈도우 하트로 되돌리기
            </button>
          )}
        </div>
        <span className="text-xs opacity-70">카드 넘기기</span>
        <Chips
          value={rules.passing}
          options={HEARTS_OPTION_CHOICES.passing}
          onChange={(passing) => update({ passing })}
        />
        <span className="text-xs opacity-70">
          <SuitText text="문 슛(하트 13장과 ♠Q 독차지)" />
        </span>
        <Chips
          value={rules.moon}
          options={HEARTS_OPTION_CHOICES.moon}
          onChange={(moon) => update({ moon })}
        />
        <span className="text-xs opacity-70">
          하트 깨기(하트가 나오기 전에는 선일 때 하트를 못 낸다)
        </span>
        <Chips
          value={rules.heartsBreak}
          options={HEARTS_OPTION_CHOICES.heartsBreak}
          onChange={(heartsBreak) => update({ heartsBreak })}
        />
        <span className="text-xs opacity-70">
          <SuitText text="♠Q가 나와도 하트가 깨져요." />
        </span>
        <Chips
          value={rules.queenBreaksHearts}
          options={HEARTS_OPTION_CHOICES.queenBreaksHearts}
          onChange={(queenBreaksHearts) => update({ queenBreaksHearts })}
        />
        <span className="text-xs opacity-70">
          <SuitText text="첫 턴에 하트·♠Q를 낼 수 있어요." />
        </span>
        <Chips
          value={rules.firstTrickPoints}
          options={HEARTS_OPTION_CHOICES.firstTrickPoints}
          onChange={(firstTrickPoints) => update({ firstTrickPoints })}
        />
        <span className="text-xs opacity-70">
          <SuitText text="◆J를 먹은 사람 −10점" />
        </span>
        <Chips
          value={rules.jackOfDiamonds}
          options={HEARTS_OPTION_CHOICES.jackOfDiamonds}
          onChange={(jackOfDiamonds) => update({ jackOfDiamonds })}
        />
        <span className="text-xs opacity-70">게임이 끝나는 점수</span>
        <Chips
          value={rules.endScore}
          options={HEARTS_OPTION_CHOICES.endScore}
          onChange={(endScore) => update({ endScore })}
        />
      </Section>
    </SubScreen>
  );
}

/** 하트 규칙 한눈에 */
function HeartsRulesScreen({ onBack }: { onBack: () => void }) {
  const items: [string, string][] = [
    [
      "목표",
      "네 명이 13장씩 받아 겨뤄요. 가져간 하트와 ♠Q가 벌점이고, 누군가 벌점이 옵션에서 정한 점수(기본 100점) 이상이 되면 게임이 끝나요. 그때 벌점이 가장 낮은 사람이 이겨요.",
    ],
    [
      "한 턴",
      "넷이 자리 순서대로 한 장씩 내는 한 바퀴를 턴이라 해요. 그 턴에 맨 처음 카드를 내는 사람을 선이라 해요. 선이 낸 무늬에서 가장 높은 카드를 낸 사람이 턴을 이겨 나온 카드 넉 장을 모두 가져가고, 다음 턴의 선이 돼요. 가져가는 것을 「먹는다」고 해요. 높은 차례는 A, K, Q, J, 10 … 2예요.",
    ],
    ["벌점", "하트 한 장은 1점, ♠Q는 13점이에요. 한 판에 모두 26점이에요."],
    [
      "카드 넘기기",
      "판을 시작하기 전에 고른 카드 3장을 다른 사람에게 넘겨요. 받는 사람은 판마다 왼쪽 → 오른쪽 → 맞은편 → 안 넘김 차례로 바뀌어요.",
    ],
    [
      "시작",
      "♣2를 가진 사람이 첫 턴의 선이 되어 ♣2를 내요. 첫 턴에는 하트와 ♠Q를 낼 수 없어요.",
    ],
    [
      "따라 내기",
      "선이 낸 무늬가 손에 있으면 그 무늬를 내야 해요. 없으면 아무 카드나 낼 수 있고, 이것을 「버린다」고 해요. 버린 카드는 턴을 이기지 못해요. 다른 무늬를 모두 이기는 무늬는 없어요.",
    ],
    [
      "하트 깨기",
      "누군가 하트를 한 장이라도 내기 전에는, 선일 때 하트를 낼 수 없어요. 손에 하트뿐이면 낼 수 있어요. 하트가 처음 나오는 것을 「하트가 깨진다」고 해요.",
    ],
    [
      "문 슛",
      "하트 13장과 ♠Q를 혼자 다 먹으면, 다 먹은 사람은 0점이고 다른 사람이 26점씩 받아요. 옵션에서 다 먹은 사람의 벌점을 26점 빼는 것으로 바꾸거나 끌 수 있어요.",
    ],
    ["◆J", "옵션에서 켜면 ◆J를 먹은 사람은 벌점에서 10점을 빼요."],
    [
      "요령",
      "넘길 때는 높은 카드와 ♠Q·♠A·♠K를 넘겨요. 따라 낼 때는 지금 이기고 있는 카드보다 바로 아래 카드를 내 턴을 피해요. 선이 낸 무늬가 손에 없으면 ♠Q와 높은 하트를 버려요.",
    ],
  ];
  return (
    <main className={BG}>
      <div className="flex w-full max-w-md flex-col gap-4 py-4">
        <div className="flex items-center justify-between">
          <h1 className="font-black text-2xl">하트는?</h1>
          <button
            type="button"
            onClick={onBack}
            className={cn(HIT_AREA, "rounded-lg bg-white/10 px-3 py-1 text-sm")}
          >
            처음으로
          </button>
        </div>
        {/* 낱말 중간에서 줄이 바뀌지 않게(다른 게임 규칙 화면은 SubScreen이 둔다) */}
        <dl className="flex flex-col gap-3 break-keep rounded-3xl border border-white/10 bg-black/40 p-5 text-sm shadow-2xl wrap-anywhere">
          {items.map(([term, meaning]) => (
            <div key={term}>
              <dt className="font-bold text-rose-200">{term}</dt>
              <dd className="leading-relaxed opacity-85">
                <RichText text={meaning} />
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-center text-white/75 text-xs">
          친구와 할 때의 공정성은{" "}
          <a href="/security" className="underline">
            어떻게 지켜지나요?
          </a>
        </p>
        <ActionButton onClick={onBack}>처음으로</ActionButton>
      </div>
    </main>
  );
}
