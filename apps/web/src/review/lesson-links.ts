/** 화면과 화면을 잇는 단추 하나 */
interface ScreenLink {
  label: string;
  href: string;
}

/** 복기를 가르치는 단원을 마친 화면에서 가는 곳 */
export const REVIEW_PAGE_LINK: ScreenLink = {
  label: "지난 게임 복기",
  href: "/review",
};

/** 복기를 가르치는 단원이 있는 게임. 지난 게임 하나를 연 화면에서 그 단원으로 간다 */
export const REVIEW_LESSON_LINKS: Partial<Record<string, ScreenLink>> = {
  mighty: { label: "복기 배우기", href: "/mighty?lesson=mighty-review" },
  hearts: { label: "복기 배우기", href: "/hearts?lesson=hearts-review" },
  minhwatu: { label: "복기 배우기", href: "/minhwatu?lesson=review" },
};
