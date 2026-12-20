import {
  canToggleCompleted,
  type ChecklistGroup,
  type RoadmapItem,
  type TermStatus,
} from "@/lib/roadmap";

function detail(item: RoadmapItem) {
  if (item.kind === "course") return `${item.credits}학점`;
  if (item.kind === "otherCourse") return `기타 과목 · ${item.credits}학점`;
  if (item.kind === "external") return item.category;
  return null;
}

interface Props {
  group: ChecklistGroup;
  status: TermStatus;
  onToggle: (id: string, checked: boolean) => void;
}

export default function ChecklistSection({ group, status, onToggle }: Props) {
  const hasDisabled = group.items.some((item) => !canToggleCompleted(item, status));

  return (
    <section className="mt-7">
      <h2 className="text-lg font-semibold text-emerald-950">
        {group.label} {group.items.length}개
      </h2>
      <ul className="mt-2 divide-y divide-slate-200 rounded-xl border border-slate-200">
        {group.items.map((item) => {
          const disabled = !canToggleCompleted(item, status);
          const description = detail(item);
          return (
            <li key={item.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 px-4 py-3 has-disabled:cursor-default has-disabled:text-slate-600">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
                  checked={item.completed}
                  disabled={disabled}
                  onChange={(event) => onToggle(item.id, event.target.checked)}
                />
                <span className="min-w-0 flex-1 wrap-anywhere">
                  {item.kind === "course" ? item.courseName : item.name}
                </span>
                {description && (
                  <span className="max-w-1/2 text-right text-sm wrap-anywhere text-slate-600">
                    {description}
                  </span>
                )}
              </label>
            </li>
          );
        })}
      </ul>
      {hasDisabled && (
        <p className="mt-2 text-sm text-slate-600">
          앞 학기 항목은 그 학기가 되면 체크할 수 있어요
        </p>
      )}
    </section>
  );
}
