/**
 * 암호화방 알림 상자의 글자와 여백. 좁은 휴대폰과 눕힌 휴대폰에서는 낸 카드와 바닥 패까지 내려오지 않게 작게 쓴다
 * (docs/05 3.1절). 눕히면 글 옆에 단추를 나란히 둔다
 */
export const NOTICE_BOX = [
  "wrap-anywhere flex flex-wrap items-center justify-center gap-2 break-keep bg-black px-3 py-2 text-center text-sm",
  "max-[379px]:gap-1 max-[379px]:px-2 max-[379px]:py-1 max-[379px]:text-xs",
  "max-[359px]:text-[11px] max-[359px]:leading-[13px]",
  "max-[379px]:[@media(max-height:600px)]:text-[11px] max-[379px]:[@media(max-height:600px)]:leading-[13px]",
  // 주소 막대가 보이는 휴대폰처럼 낮은 세로 화면
  "min-[380px]:max-[429px]:[@media(max-height:700px)]:gap-1 min-[380px]:max-[429px]:[@media(max-height:700px)]:px-2",
  "min-[380px]:max-[429px]:[@media(max-height:700px)]:py-1 min-[380px]:max-[429px]:[@media(max-height:700px)]:text-xs",
  "short-landscape:flex-nowrap short-landscape:py-1 short-landscape:text-xs",
  "short-landscape:max-[799px]:py-0.5 short-landscape:max-[799px]:text-[11px] short-landscape:max-[799px]:leading-[13px]",
].join(" ");

/** 나란한 두 단추를 담는 칸. 잘못 누르지 않게 사이를 띄운다 */
export const NOTICE_BUTTONS = "flex shrink-0 items-center gap-2";

/** 그 상자 안의 단추. 글이 작아져도 누를 자리는 남긴다 */
export const NOTICE_BUTTON = [
  "shrink-0 whitespace-nowrap rounded-lg px-3 py-1 font-semibold",
  "max-[359px]:px-2 max-[359px]:py-1.5",
  "short-landscape:max-[799px]:px-2 short-landscape:max-[799px]:py-1.5",
].join(" ");
