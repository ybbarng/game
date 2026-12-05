import { ro } from "@/lib/josa";

/**
 * 첫 화면 장식 큐브 꼬리표의 보이는 글: 섞기를 마치고 멈춘 동안의 해법 이름만으로는 무슨 표시인지 몰랐다(2026-12-05 처음
 * 온 사람 점검, 「처음 맞추기 해법」). 해법 이름 하나뿐인 꼬리표는 「처음 맞추기 해법으로 맞추는 중」으로 보인다. 꼬리표 자료
 * (`loop.ts`)는 Cubie 홈 시연과 같이 쓰므로 그대로 두고 웹 화면(`CubeHero`)에서만 바꾼다
 */
export function heroCaption(label: string): string {
  return /해법$/.test(label) && !label.includes("·")
    ? `${ro(label)} 맞추는 중`
    : label;
}
