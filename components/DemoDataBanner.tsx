import { getDevUserRole } from "@/lib/db/devAuth";

export default async function DemoDataBanner() {
  if (await getDevUserRole() !== "demo") return null;
  return (
    <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm font-medium text-amber-900">
      예시 데이터로 보는 중
    </div>
  );
}
