import { DUE_WINDOW_LABELS } from "@/lib/report/dueWindow";
import type { ActionItem } from "@/lib/report/schema";

interface ActionItemRowProps {
  actionItem: ActionItem;
  done: boolean;
  onToggle: (actionItemId: string) => void;
}

/**
 * UX-SPEC §7 — "[action] ⏱ [due-window label]". No owner, no absolute date,
 * no empty-state dashes: `dueWindow` is always one of the four labelled
 * chips. Native `<input type="checkbox">` + `<label>` (§6 keyboard rules).
 */
export function ActionItemRow({ actionItem, done, onToggle }: ActionItemRowProps) {
  const inputId = `action-item-${actionItem.id}`;
  return (
    <li className={`action-item-row${done ? " action-item-row--done" : ""}`}>
      <input
        id={inputId}
        type="checkbox"
        checked={done}
        onChange={() => onToggle(actionItem.id)}
        className="action-item-row__checkbox"
      />
      <label htmlFor={inputId} className="action-item-row__label">
        <span className="action-item-row__description">{actionItem.description}</span>
        <span className="action-item-row__due">
          ⏱ {DUE_WINDOW_LABELS[actionItem.dueWindow]}
        </span>
      </label>
    </li>
  );
}
