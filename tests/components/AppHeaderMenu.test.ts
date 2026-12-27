import { describe, expect, it } from "vitest";
import { currentMenuHref } from "@/components/AppHeaderMenu";

describe("공통 메뉴의 현재 단계", () => {
  it.each([
    ["/find", "/find"],
    ["/find/", "/find"],
    ["/roadmaps", "/find"],
    ["/roadmaps/FAKE-PUBLIC", "/find"],
    ["/tracks/FAKE-T01", "/find"],
    ["/plan", "/plan"],
    ["/plan/FAKE-ROADMAP", "/plan"],
    ["/plan/FAKE-ROADMAP/check", "/plan"],
    ["/guard", "/guard"],
  ])("%s는 %s 메뉴에 속한다", (pathname, expected) => {
    expect(currentMenuHref(pathname)).toBe(expected);
  });

  it.each(["/", "/me", "/admin", "/admin/plan", "/finder", "/planning", "/guarded", "/roadmapstore", "/tracksuit"])("%s를 잘못된 단계로 표시하지 않는다", (pathname) => {
    expect(currentMenuHref(pathname)).toBeNull();
  });
});
