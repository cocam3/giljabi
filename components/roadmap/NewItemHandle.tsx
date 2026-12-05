"use client";

import { useDraggable } from "@dnd-kit/core";
import type { NewItemDragData } from "@/lib/roadmap/panel";

export default function NewItemHandle({ id, data, label }: { id: string; data: NewItemDragData; label: string }) {
  const { setNodeRef, listeners } = useDraggable({ id, data });
  return <span ref={setNodeRef} {...listeners} aria-hidden="true" title="끌어서 넣기" data-label={label} className="hidden size-6 shrink-0 touch-none cursor-grab items-center justify-center rounded text-slate-500 hover:bg-slate-100 lg:flex">
    <svg aria-hidden="true" viewBox="0 0 12 18" className="size-3" fill="currentColor"><circle cx="3" cy="3" r="1.5"/><circle cx="9" cy="3" r="1.5"/><circle cx="3" cy="9" r="1.5"/><circle cx="9" cy="9" r="1.5"/><circle cx="3" cy="15" r="1.5"/><circle cx="9" cy="15" r="1.5"/></svg>
    <span className="sr-only">{label}</span>
  </span>;
}
