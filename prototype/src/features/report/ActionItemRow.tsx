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
 *
 * The checkbox's own hit area is expanded via an empty wrapping `<label>`
 * with padding (UX-SPEC §6 — "checkboxes get an expanded invisible hit-area
 * via padding, not just the visual 16px box"), not just the text-label
 * association — a native checkbox's own clickable region does not grow from
 * padding on the `<input>` itself in most browsers, but a `<label>` wrapping
 * it reliably forwards a click anywhere inside it to the control.
 */
export function ActionItemRow({ actionItem, done, onToggle }: ActionItemRowProps) {
  const inputId = `action-item-${actionItem.id}`;
  return (
    <li className={`action-item-row${done ? " action-item-row--done" : ""}`}>
      <label htmlFor={inputId} className="action-item-row__checkbox-hit-area">
        <input
          id={inputId}
          type="checkbox"
          checked={done}
          onChange={() => onToggle(actionItem.id)}
          className="action-item-row__checkbox"
        />
      </label>
      <label htmlFor={inputId} className="action-item-row__label">
        <span className="action-item-row__description">{actionItem.description}</span>
        <span className="action-item-row__due">
          ⏱ {DUE_WINDOW_LABELS[actionItem.dueWindow]}
        </span>
      </label>
    </li>
  );
}
