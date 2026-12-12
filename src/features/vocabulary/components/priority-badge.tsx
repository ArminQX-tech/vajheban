import { priorities, type Priority } from "../vocabulary";

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span className={`priority-badge priority-${priority}`}>
      <span className="priority-dot" />
      <span lang="fa" dir="rtl">
        {priorities.find((p) => p.value === priority)?.label}
      </span>
    </span>
  );
}
