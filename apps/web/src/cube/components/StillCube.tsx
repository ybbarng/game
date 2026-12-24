"use client";

import type { StickerMask } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";
import { type StickerMarks, stickersFromState } from "../bridge";
import { stickerAtHit } from "../learn/interact";
import { usePictureOnView } from "../picture/context";
import type { BackView, CubeSettings } from "../settings";
import { type CubeView, loadCubeView } from "../view";
import { CubePosterPair } from "./CubePosterPair";
import { StageBox, useBackView } from "./StageBox";
import { ViewHome } from "./ViewHome";

/** 정지한 큐브(돌리지 않음). 끌면 보는 각만 바뀌고, `onSticker`가 있으면 누른 스티커를 알린다 */
export function StillCube({
  n,
  state,
  mask,
  settings,
  onSticker,
  marks,
  fallback,
  hint = true,
  mirrorMinWidth,
  backView,
  onBackView,
}: {
  /** 실제로 보이는 뒷면 보기(좁은 자리·3D를 못 그리는 기기는 끔)가 정해지거나 바뀔 때. 거울을 말하는 글을 맞춘다 */
  onBackView?: ((mode: BackView) => void) | undefined;
  /** 뒷면 보기. 없으면 설정 「거울 / 끔」대로(배우기는 `lessonBackView`를 넘긴다) */
  backView?: BackView | undefined;
  n: number;
  state: PuzzleState;
  mask: StickerMask | null;
  settings: CubeSettings;
  onSticker?: (sticker: number) => void;
  /** 스티커 표시(스티커 정체마다): 고른 조각·맞음·틀림을 3D 고리와 큐브 그림 테두리로 */
  marks?: StickerMarks | null;
  /** 3D를 못 그릴 때 대신 보일 것. 없으면 비스듬한 큐브 그림 둘(앞쪽 셋·뒤쪽 셋, 스티커를 누를 수 있다) */
  fallback?: ReactNode;
  /** 스티커를 눌러 답하는 큐브(`onSticker`) 아래 「스티커를 눌러요」 안내. 끌어 둘러보기는 알리지 않는다(동작 힌트 금지, 2026-11-27) */
  hint?: boolean;
  /** 거울 판을 보일 가장 좁은 자리. 보기만 하는 작은 큐브(모양 만들기 목표)는 `MIRROR_VIEW_MIN_WIDTH` */
  mirrorMinWidth?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<CubeView | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const live = useRef({ state, mask, onSticker, marks });
  live.current = { state, mask, onSticker, marks };
  const back = useBackView(
    backView ?? settings.backView,
    !failed,
    mirrorMinWidth,
  );
  const mirror = back.mode === "mirror";
  useEffect(() => {
    if (ready) viewRef.current?.setMirror(mirror);
  }, [mirror, ready]);
  useEffect(() => {
    onBackView?.(back.mode);
  }, [back.mode, onBackView]);
  usePictureOnView(viewRef, ready);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    setReady(false);
    const ro = new ResizeObserver(() =>
      viewRef.current?.resize(canvas.clientWidth, canvas.clientHeight),
    );
    void loadCubeView()
      .then(({ CubeView }) => {
        if (disposed) return;
        const view = CubeView.create(canvas, {
          onLost: () => setFailed(true),
          n,
          quality: settings.quality,
          colors: settings.colors,
          stickerless: settings.stickerless,
          hidden: settings.hidden,
          onTap: (hit) => {
            const i = stickerAtHit(n, hit.center, hit.normal);
            if (i !== null) live.current.onSticker?.(i);
          },
        });
        view.setStickers(
          stickersFromState(
            n,
            live.current.state,
            live.current.mask,
            live.current.marks,
          ),
        );
        viewRef.current = view;
        ro.observe(canvas);
        setReady(true);
      })
      .catch(() => setFailed(true));
    return () => {
      disposed = true;
      ro.disconnect();
      viewRef.current?.dispose();
      viewRef.current = null;
    };
  }, [
    n,
    settings.quality,
    settings.colors,
    settings.stickerless,
    settings.hidden,
  ]);

  useEffect(() => {
    viewRef.current?.setStickers(stickersFromState(n, state, mask, marks));
  }, [n, state, mask, marks]);

  const posters = (
    <CubePosterPair
      n={n}
      state={state}
      mask={mask}
      marks={marks}
      settings={settings}
      onSticker={onSticker}
      className="w-full max-w-sm"
    />
  );
  return (
    <div className="flex w-full flex-col items-center gap-2" data-cube-still>
      {failed ? (
        (fallback ?? (
          <div
            data-cube-no3d
            className="flex w-full max-w-[360px] items-center justify-center p-2"
          >
            {posters}
          </div>
        ))
      ) : (
        <StageBox
          boxRef={back.ref}
          // 뒤쪽 스티커도 고를 수 있게 거울 판까지 들인다
          maxWidth={mirror ? 440 : 360}
          stage={
            <div className="relative aspect-square w-full">
              <canvas
                ref={canvasRef}
                data-cube-canvas
                data-cube-ready={ready ? "" : undefined}
                className={cn(
                  "h-full w-full touch-none",
                  onSticker
                    ? "cursor-pointer"
                    : "cursor-grab active:cursor-grabbing",
                )}
              />
              <ViewHome viewRef={viewRef} ready={ready} />
            </div>
          }
        />
      )}
      {hint && onSticker && !(failed && fallback) && (
        <p className="text-white/50 text-xs">
          {failed
            ? "두 그림에서 스티커를 눌러요."
            : back.mode === "mirror"
              ? "큐브나 거울에서 스티커를 눌러요."
              : "큐브에서 스티커를 눌러요."}
        </p>
      )}
    </div>
  );
}
