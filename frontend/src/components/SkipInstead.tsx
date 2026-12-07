import { useState } from "react";

import { api, notifyDataChanged } from "../lib/api";
import { label } from "../lib/format";
import { useAction } from "../lib/hooks";
import type { MealType } from "../lib/types";
import { ErrorNote } from "./ui";

/** "Didn't eat it?" for a logged breakfast/lunch/dinner: removes the meal from
 *  history and marks it skipped (asks to confirm first). */
export function SkipInstead({
  mealId,
  mealType,
  compact = false,
  onDone,
}: {
  mealId: number;
  mealType: MealType;
  /** Small inline link for tight rows. */
  compact?: boolean;
  onDone?: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const change = useAction(async () => {
    await api(`/meals/${mealId}/change-to-skipped`, { method: "POST" });
    onDone?.();
    notifyDataChanged();
  });

  if (mealType === "snack") return null;

  if (!confirming) {
    return (
      <button
        className={compact ? "link small link-btn" : "btn btn-ghost btn-sm"}
        onClick={() => setConfirming(true)}
      >
        {compact ? "Skip instead" : "Didn't eat it? Change to skipped"}
      </button>
    );
  }
  return (
    <span className="skip-confirm">
      <span className="small">
        Remove this {label(mealType).toLowerCase()} and mark it skipped?
      </span>
      <span className="row gap-sm">
        <button className="btn btn-primary btn-sm" disabled={change.busy} onClick={() => change.run()}>
          Yes, skipped
        </button>
        <button className="btn btn-ghost btn-sm" onClick={() => setConfirming(false)}>
          Cancel
        </button>
      </span>
      <ErrorNote message={change.error} />
    </span>
  );
}
