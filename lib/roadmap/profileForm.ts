import { profileSchema, type Profile } from "./schema";

export type ProfileFormInput = {
  admissionYear: string;
  dayNight: string;
  currentYear: string;
  currentSemester: string;
};

export type ProfileFormField = keyof ProfileFormInput;
export type ProfileFormResult =
  | { ok: true; profile: Profile }
  | { ok: false; errors: Partial<Record<ProfileFormField, string>> };

export function parseProfileForm(input: ProfileFormInput, thisYear: number): ProfileFormResult {
  const errors: Partial<Record<ProfileFormField, string>> = {};
  const admissionYearText = input.admissionYear.trim();
  let admissionYear: number | undefined;

  if (!/^\d{4}$/.test(admissionYearText)) {
    errors.admissionYear = "입학년도를 4자리 숫자로 입력해 주세요";
  } else {
    admissionYear = Number(admissionYearText);
    // 2000은 오타를 거르기 위한 입력 하한이며, 학교 규정이 아닙니다.
    if (admissionYear < 2000 || admissionYear > thisYear) {
      errors.admissionYear = `입학년도를 2000년부터 ${thisYear}년 사이로 입력해 주세요`;
    }
  }

  if (input.dayNight !== "주간" && input.dayNight !== "야간") {
    errors.dayNight = "주간 또는 야간을 선택해 주세요";
  }
  if (!/^[1-4]$/.test(input.currentYear)) errors.currentYear = "지금 학년을 선택해 주세요";
  if (!/^[1-2]$/.test(input.currentSemester)) errors.currentSemester = "지금 학기를 선택해 주세요";

  if (Object.keys(errors).length > 0 || admissionYear === undefined) return { ok: false, errors };
  const parsed = profileSchema.safeParse({
    admissionYear,
    dayNight: input.dayNight,
    currentYear: Number(input.currentYear),
    currentSemester: Number(input.currentSemester),
  });
  if (!parsed.success) return { ok: false, errors: { admissionYear: "입력한 정보를 다시 확인해 주세요" } };
  return { ok: true, profile: parsed.data };
}

export function profileToForm(profile: Profile | null): ProfileFormInput {
  if (!profile) return { admissionYear: "", dayNight: "", currentYear: "", currentSemester: "" };
  return {
    admissionYear: String(profile.admissionYear),
    dayNight: profile.dayNight,
    currentYear: String(profile.currentYear),
    currentSemester: String(profile.currentSemester),
  };
}
