import { describe, expect, it } from "vitest";
import { nextAfterProfile, parseProfileForm, profileToForm } from "@/lib/roadmap/profileForm";
import { profileSchema, type Profile } from "@/lib/roadmap/schema";

const validInput = { admissionYear: "2024", dayNight: "주간", currentYear: "2", currentSemester: "1" };

describe("parseProfileForm", () => {
  it("parses a valid profile and validates it with the schema", () => {
    const result = parseProfileForm(validInput, 2026);
    expect(result).toEqual({ ok: true, profile: { admissionYear: 2024, dayNight: "주간", currentYear: 2, currentSemester: 1 } });
    expect(result.ok && profileSchema.safeParse(result.profile).success).toBe(true);
  });

  it("trims admission year whitespace and accepts both boundaries", () => {
    expect(parseProfileForm({ ...validInput, admissionYear: " 2024 " }, 2026).ok).toBe(true);
    expect(parseProfileForm({ ...validInput, admissionYear: "2000" }, 2026).ok).toBe(true);
    expect(parseProfileForm({ ...validInput, admissionYear: "2026" }, 2026).ok).toBe(true);
  });

  it.each(["", "24", "20245", "２０２４", "2024.5", "1999", "2027"])("rejects invalid admission year %s", (admissionYear) => {
    const result = parseProfileForm({ ...validInput, admissionYear }, 2026);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.admissionYear).toBeTruthy();
  });

  it.each(["", "오후"])("requires a valid day/night selection: %s", (dayNight) => {
    const result = parseProfileForm({ ...validInput, dayNight }, 2026);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.dayNight).toBeTruthy();
  });

  it.each(["0", "5", ""])("rejects invalid year selection %s", (currentYear) => {
    const result = parseProfileForm({ ...validInput, currentYear }, 2026);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.currentYear).toBeTruthy();
  });

  it.each(["3", ""])("rejects invalid semester selection %s", (currentSemester) => {
    const result = parseProfileForm({ ...validInput, currentSemester }, 2026);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.currentSemester).toBeTruthy();
  });

  it("returns errors for every invalid field", () => {
    const result = parseProfileForm({ admissionYear: "x", dayNight: "", currentYear: "5", currentSemester: "3" }, 2026);
    expect(result).toMatchObject({ ok: false, errors: { admissionYear: expect.any(String), dayNight: expect.any(String), currentYear: expect.any(String), currentSemester: expect.any(String) } });
  });
});

describe("profileToForm", () => {
  it("returns empty strings for null", () => {
    expect(profileToForm(null)).toEqual({ admissionYear: "", dayNight: "", currentYear: "", currentSemester: "" });
  });

  it("round trips a profile", () => {
    const profile: Profile = { admissionYear: 2024, dayNight: "야간", currentYear: 3, currentSemester: 2 };
    const form = profileToForm(profile);
    expect(form).toEqual({ admissionYear: "2024", dayNight: "야간", currentYear: "3", currentSemester: "2" });
    expect(parseProfileForm(form, 2026)).toEqual({ ok: true, profile });
  });
});

describe("nextAfterProfile", () => {
  it("로드맵이 없으면 새로 만들기, 하나면 그 로드맵, 여러 개면 목록으로 보낸다", () => {
    expect(nextAfterProfile([])).toEqual({ href: "/plan", label: "새 로드맵 만들기" });
    expect(nextAfterProfile(["FAKE-1"])).toEqual({ href: "/plan/FAKE-1", label: "내 로드맵으로 가기" });
    expect(nextAfterProfile(["FAKE-1", "FAKE-2"])).toEqual({ href: "/plan", label: "내 로드맵 목록 보기" });
  });
});
