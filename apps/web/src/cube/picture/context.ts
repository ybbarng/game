"use client";

import { createContext, type RefObject, useContext, useEffect } from "react";

import type { PictureMark } from "./mark";

/**
 * 3D 장면에 이 화면의 무늬를 건다(장면이 준비된 뒤, 무늬가 바뀔 때마다). 장면을 만드는 부품마다 한 줄로 부른다
 */
export function usePictureOnView(
  view: RefObject<{ setPicture(mark: PictureMark | null): void } | null>,
  ready: boolean,
): PictureMark | null {
  const picture = usePictureMark();
  useEffect(() => {
    if (ready) view.current?.setPicture(picture);
  }, [view, ready, picture]);
  return picture;
}

/**
 * 이 화면의 큐브를 그림 큐브로 그릴 때의 무늬(없으면 일반 큐브). 그림 큐브를 보이는 화면(혼자 맞추기의 그림 종류,
 * 「센터 방향 맞추기」 강)이 감싸고, 큐브를 그리는 부품(3D 장면·큐브 그림)이 읽는다.
 */
export const PictureMarkContext = createContext<PictureMark | null>(null);

export function usePictureMark(): PictureMark | null {
  return useContext(PictureMarkContext);
}
