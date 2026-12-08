"use client";

import { useEffect, useState } from "react";
import { GameHome } from "@/components/GameHome";
import { RoomScreen } from "@/components/LazyRoomScreen";
import { Chip } from "@/components/options/Chip";
import { Section, SubScreen } from "@/components/options/SubScreen";
import { LessonPlayer } from "@/components/tutorial/LessonPlayer";
import { RichText } from "@/components/tutorial/RichText";
import { TutorialHome } from "@/components/tutorial/TutorialHome";
import { useScreenHistory } from "@/game/screen-history";
import { soloStarter } from "@/game/solo-start";
import { HwatuCardView } from "@/hwatu/components/HwatuCard";
import { seedFromUrl } from "@/lib/url-seed";
import { type HostRestore, hostedRoom } from "@/net/host-store";

import { gostopRoom } from "../online";
import { useGostopTutorialProgress } from "../progress";
import { GOSTOP_RULE_ITEMS } from "../rules-screen";
import { endGostopSession } from "../session";
import {
  GOSTOP_LEVELS,
  type GostopLevel,
  GUKJIN_INFO,
  gostopRulesOf,
  PLAYER_OPTIONS,
  ROUND_OPTIONS,
  useGostopSettings,
} from "../settings";
import { clearGostop, type GostopSaved, loadGostop, useGostop } from "../store";
import { GOSTOP_LESSONS } from "../tutorial";
import { GostopTable } from "./GostopTable";
import { gostopTutorial } from "./gostop-tutorial";

/** 고스톱 화면들의 배경(초록 담요) */
const BG = "bg-[radial-gradient(ellipse_at_center,#166534_0%,#0a3622_80%)]";

/** 고스톱 옵션: 인원·판 수·국진·컴퓨터. 다함께 고스톱도 여기서 고른 규칙을 쓴다 */
function GostopOptions({ onBack }: { onBack: () => void }) {
  const s = useGostopSettings();
  const gukjin = GUKJIN_INFO.find((g) => g.value === s.gukjin);
  const level = GOSTOP_LEVELS.find((l) => l.value === s.level);
  return (
    <SubScreen title="고스톱 옵션" onBack={onBack} bg={BG}>
      <Section title="인원">
        <div className="flex flex-wrap gap-1.5">
          {PLAYER_OPTIONS.map((p) => (
            <Chip
              key={p.value}
              active={s.players === p.value}
              onClick={() => s.set({ players: p.value })}
            >
              {p.label}
            </Chip>
          ))}
        </div>
      </Section>
      <Section title="판 수">
        <div className="flex flex-wrap gap-1.5">
          {ROUND_OPTIONS.map((r) => (
            <Chip
              key={r}
              active={s.rounds === r}
              onClick={() => s.set({ rounds: r })}
            >
              {r}판
            </Chip>
          ))}
        </div>
      </Section>
      <Section title="국진(9월 열끗)">
        <div className="flex flex-wrap gap-1.5">
          {GUKJIN_INFO.map((g) => (
            <Chip
              key={g.value}
              active={s.gukjin === g.value}
              onClick={() => s.set({ gukjin: g.value })}
            >
              {g.label}
            </Chip>
          ))}
        </div>
        <p className="text-xs opacity-60">{gukjin?.description}</p>
      </Section>
      <Section title="컴퓨터 실력">
        <div className="flex flex-wrap gap-1.5">
          {GOSTOP_LEVELS.map((l) => (
            <Chip
              key={l.value}
              active={s.level === l.value}
              onClick={() => s.set({ level: l.value as GostopLevel })}
            >
              {l.label}
            </Chip>
          ))}
        </div>
        <p className="text-xs opacity-60">{level?.description}</p>
      </Section>
    </SubScreen>
  );
}

/** 고스톱 규칙 한눈에 */
function GostopRulesScreen({ onBack }: { onBack: () => void }) {
  return (
    <SubScreen title="고스톱은?" onBack={onBack} bg={BG}>
      <dl className="flex flex-col gap-3 text-sm">
        {GOSTOP_RULE_ITEMS.map(([term, meaning]) => (
          <div key={term}>
            <dt className="font-bold text-amber-200">{term}</dt>
            <dd className="leading-relaxed opacity-85">
              <RichText text={meaning} />
            </dd>
          </div>
        ))}
      </dl>
    </SubScreen>
  );
}

/** 고스톱 첫 화면. 모든 게임이 같은 모양(GameHome)을 쓴다 */
function GostopHome({
  onStart,
  onOnline,
  onLearn,
  onOptions,
  onRules,
}: {
  onStart: (saved?: GostopSaved) => void;
  onOnline: () => void;
  onLearn: () => void;
  onOptions: () => void;
  onRules: () => void;
}) {
  const s = useGostopSettings();
  const learned = useGostopTutorialProgress((p) => p.completed.length);
  const [saved, setSaved] = useState<GostopSaved | null>(null);
  useEffect(() => setSaved(loadGostop()), []);
  const level = GOSTOP_LEVELS.find((l) => l.value === s.level)?.label;
  const mode = s.players === 2 ? "맞고" : "셋이서";

  return (
    <GameHome
      game="gostop"
      theme="gostop"
      background={BG}
      primaryClass="border-amber-300 bg-amber-300 text-black hover:bg-amber-200"
      hero={
        <>
          <div className="flex justify-center" aria-hidden="true">
            {["01g", "08g", "12g"].map((id, i) => (
              <span
                key={id}
                className="-mx-1"
                style={{ transform: `rotate(${(i - 1) * 12}deg)` }}
              >
                <HwatuCardView id={id} width={58} />
              </span>
            ))}
          </div>
          <h1 className="mt-2 font-black text-4xl tracking-wide">고스톱</h1>
        </>
      }
      tagline="같은 달끼리 짝 맞추고, 점수가 나면 고? 스톱?"
      {...(saved
        ? {
            resume: () => {
              try {
                onStart(saved);
              } catch {
                clearGostop();
                setSaved(null);
              }
            },
          }
        : {})}
      solo={{
        icon: "🎴",
        title: "나홀로 고스톱",
        detail: [`컴퓨터와 ${mode}`, `${s.rounds}판`, level]
          .filter(Boolean)
          .join(" · "),
        onClick: () => onStart(),
      }}
      together={{
        icon: "👥",
        title: "다함께 고스톱",
        detail: "링크로 친구를 불러요.",
        onClick: onOnline,
      }}
      learn={{
        title: "고스톱 배우기",
        learned,
        total: GOSTOP_LESSONS.length,
        firstHint: `짝 맞추기부터 ${GOSTOP_LESSONS.length}단원이 있어요.`,
        onClick: onLearn,
      }}
      onOptions={onOptions}
      aboutLabel="고스톱은?"
      onAbout={onRules}
    />
  );
}

type Screen =
  | { kind: "start" }
  | {
      kind: "online";
      /** 초대 링크로 들어왔으면 방 코드, 방장이면 null */
      room: string | null;
      /** 방장이 새로고침했으면 이 탭이 연 방과 남긴 것 */
      resume?: { room: string; restore: HostRestore };
    }
  | { kind: "playing" }
  | { kind: "options" }
  | { kind: "rules" }
  | { kind: "tutorial" }
  | { kind: "lesson"; lessonId: string };

/** 고스톱(/gostop): 첫 화면, 옵션, 규칙, 배우기, 다함께 고스톱 방, 대국 화면 */
export function GostopApp() {
  // 판·방을 떠날 때(나가기 단추든 뒤로가기든) 하는 정리
  function leavePlay() {
    endGostopSession();
    useGostop.getState().leave();
  }
  // 화면마다 브라우저 기록에 남겨 뒤로가기가 바로 전 화면으로 간다(game/screen-history)
  const [screen, setScreen] = useScreenHistory<Screen>(
    { kind: "start" },
    { leavePlay, restorable: ["options", "rules", "tutorial"] },
  );
  const view = useGostop((s) => s.view);
  const players = useGostopSettings((s) => s.players);
  const rounds = useGostopSettings((s) => s.rounds);
  const gukjin = useGostopSettings((s) => s.gukjin);

  // 다 끝난 게임은 이어하기에 남기지 않는다(튜토리얼 미션은 이어하기 저장과 상관없다).
  useEffect(() => {
    if (view?.phase === "gameOver" && !useGostop.getState().practice)
      clearGostop();
  }, [view?.phase]);

  // 초대 링크로 왔으면 그 방으로, 방장이 새로고침했으면 연 방을 다시 연다.
  useEffect(() => {
    const room = new URLSearchParams(window.location.search).get("room");
    if (room) {
      setScreen({ kind: "online", room });
      return;
    }
    const hosted = hostedRoom("gostop");
    if (hosted) setScreen({ kind: "online", room: null, resume: hosted });
  }, [setScreen]);

  const backToStart = () => setScreen({ kind: "start" });
  /**
   * 컴퓨터와 새 판(첫 화면 「시작」과 판 끝 「다시 하기」). 고른 설정 그대로.
   * 씨앗은 첫 화면에서만 주소 `?seed=`를 따르고, 「다시 하기」는 새로 뽑는다
   */
  const startSolo = soloStarter(useGostop, useGostopSettings, (s) => ({
    rules: gostopRulesOf(s),
  }));

  if (screen.kind === "online")
    return (
      <RoomScreen
        game={gostopRoom}
        rules={gostopRulesOf({ players, rounds, gukjin })}
        roomFromUrl={screen.room}
        {...(screen.resume ? { resume: screen.resume } : {})}
        onBack={backToStart}
        onPlaying={() => setScreen({ kind: "playing" })}
      />
    );
  if (screen.kind === "playing")
    return <GostopTable onExit={backToStart} onRestart={() => startSolo()} />;
  if (screen.kind === "tutorial")
    return (
      <TutorialHome
        tutorial={gostopTutorial}
        onBack={backToStart}
        onOpen={(lessonId) => setScreen({ kind: "lesson", lessonId })}
      />
    );
  if (screen.kind === "lesson")
    return (
      <LessonPlayer
        key={screen.lessonId}
        tutorial={gostopTutorial}
        lessonId={screen.lessonId}
        onExit={() => setScreen({ kind: "tutorial" })}
      />
    );
  if (screen.kind === "options")
    return <GostopOptions onBack={() => setScreen({ kind: "start" })} />;
  if (screen.kind === "rules")
    return <GostopRulesScreen onBack={() => setScreen({ kind: "start" })} />;
  return (
    <GostopHome
      onOnline={() => setScreen({ kind: "online", room: null })}
      onLearn={() => setScreen({ kind: "tutorial" })}
      onOptions={() => setScreen({ kind: "options" })}
      onRules={() => setScreen({ kind: "rules" })}
      onStart={(saved) => {
        if (saved) useGostop.getState().resume(saved);
        else startSolo(seedFromUrl());
        setScreen({ kind: "playing" });
      }}
    />
  );
}
