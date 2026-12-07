import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";

import { ACTIVITY, ProfileFieldset } from "../components/ProfileForm";
import { Card, ErrorNote, PageHeader } from "../components/ui";
import { api } from "../lib/api";
import { useAuth, useUser } from "../lib/auth";
import { label, money } from "../lib/format";
import { useAction } from "../lib/hooks";
import type { ProfileFields, User } from "../lib/types";

function toFields(user: User): ProfileFields {
  const { id: _id, email: _email, currency: _currency, metrics: _metrics, ...fields } = user;
  return fields;
}

function bmiLabel(bmi: number): string {
  if (bmi < 18.5) return "Underweight";
  if (bmi < 25) return "Healthy range";
  if (bmi < 30) return "Overweight";
  return "Obese range";
}

type MetricKey = "bmi" | "bmr" | "tdee" | "water" | "protein";

/** The five targets shown on the page, as display strings. */
function targets(user: User): Record<MetricKey, { name: string; value?: string; unit: string }> {
  const { bmi, bmr, tdee, daily_water_goal_ml } = user.metrics;
  return {
    bmi: { name: "BMI", value: bmi?.toFixed(1), unit: "" },
    bmr: { name: "BMR", value: bmr ? `${Math.round(bmr)}` : undefined, unit: "kcal" },
    tdee: { name: "Daily calories", value: tdee ? `${Math.round(tdee)}` : undefined, unit: "kcal" },
    water: {
      name: "Water goal",
      value: daily_water_goal_ml ? (daily_water_goal_ml / 1000).toFixed(1) : undefined,
      unit: "L",
    },
    protein: { name: "Protein target", value: `${Math.round(user.weight_kg)}`, unit: "g" },
  };
}

interface Change {
  name: string;
  from: string;
  to: string;
}

interface SaveResult {
  fieldCount: number;
  changes: Change[];
  /** The value each changed target had before saving. */
  previous: Map<MetricKey, string>;
}

const withUnit = (value: string | undefined, unit: string) =>
  value === undefined ? "–" : unit ? `${value} ${unit}` : value;

export function Profile() {
  const user = useUser();
  const { setUser, logout } = useAuth();
  const [form, setForm] = useState<ProfileFields>(() => toFields(user));
  const [result, setResult] = useState<SaveResult | null>(null);
  const [editing, setEditing] = useState(false);

  const original = toFields(user);
  const changedKeys = Object.keys(form).filter(
    (key) =>
      JSON.stringify(form[key as keyof ProfileFields]) !==
      JSON.stringify(original[key as keyof ProfileFields]),
  );
  const dirty = changedKeys.length > 0;

  // The confirmation and the card highlights fade after a few seconds.
  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => setResult(null), 6000);
    return () => window.clearTimeout(timer);
  }, [result]);

  const save = useAction(async () => {
    // Only send what changed, so the backend only recomputes what it must.
    const changes = Object.fromEntries(
      changedKeys.map((key) => [key, form[key as keyof ProfileFields]]),
    );
    const before = targets(user);
    const updated = await api<User>("/users/me", { method: "PATCH", json: changes });
    const after = targets(updated);

    const diff: Change[] = [];
    const previous = new Map<MetricKey, string>();
    for (const key of Object.keys(after) as MetricKey[]) {
      if (before[key].value !== after[key].value) {
        const from = withUnit(before[key].value, before[key].unit);
        previous.set(key, from);
        diff.push({ name: after[key].name, from, to: withUnit(after[key].value, after[key].unit) });
      }
    }
    setUser(updated);
    setForm(toFields(updated));
    setResult({ fieldCount: changedKeys.length, changes: diff, previous });
    setEditing(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  function startEdit() {
    setForm(toFields(user));
    save.setError(null);
    setResult(null);
    setEditing(true);
  }

  function cancelEdit() {
    setForm(toFields(user));
    save.setError(null);
    setEditing(false);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!dirty) return;
    setResult(null);
    await save.run();
  }

  const shown = targets(user);
  const hints: Record<MetricKey, string | undefined> = {
    bmi: user.metrics.bmi ? bmiLabel(user.metrics.bmi) : undefined,
    bmr: "kcal at rest",
    tdee: "kcal with activity",
    water: "per day",
    protein: "1 g per kg",
  };

  return (
    <>
      {result && (
        <div className="save-toast" role="status" aria-live="polite">
          <span className="save-toast-check" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </span>
          <div className="save-toast-body">
            <strong>Profile saved</strong>
            {result.changes.length > 0 ? (
              <>
                <span className="muted small">Your targets have been recalculated.</span>
                <dl className="save-changes">
                  {result.changes.map((c) => (
                    <div key={c.name}>
                      <dt>{c.name}</dt>
                      <dd>
                        <span className="muted">{c.from}</span>
                        <span aria-label="changed to"> → </span>
                        <strong>{c.to}</strong>
                      </dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : (
              <span className="muted small">
                {result.fieldCount} detail{result.fieldCount > 1 ? "s" : ""} updated. Your targets stay the
                same.
              </span>
            )}
          </div>
          <button className="save-toast-close" aria-label="Dismiss" onClick={() => setResult(null)}>
            ×
          </button>
        </div>
      )}

      <PageHeader
        title="Profile"
        subtitle={
          user.is_admin
            ? "Your admin account."
            : "Your details, and the daily targets worked out from them."
        }
        action={
          <button className="btn btn-ghost" onClick={() => logout()}>
            Log out
          </button>
        }
      />

      {editing ? (
        <Card title="Edit details" className="profile-card">
          <form className="stack" onSubmit={submit}>
            <ProfileFieldset value={form} onChange={setForm} accountOnly={user.is_admin} />
            <ErrorNote message={save.error} />
            <div className={`save-bar ${dirty ? "save-bar-dirty" : ""}`}>
              <span className="small">
                {save.busy ? (
                  "Saving your changes…"
                ) : dirty ? (
                  <>
                    <span className="save-dot" aria-hidden /> You have unsaved changes
                  </>
                ) : (
                  <span className="muted">No changes yet</span>
                )}
              </span>
              <div className="row gap-sm">
                <button type="button" className="btn btn-ghost" disabled={save.busy} onClick={cancelEdit}>
                  Cancel
                </button>
                <button className="btn btn-primary" disabled={!dirty || save.busy}>
                  {save.busy ? "Saving…" : "Save changes"}
                </button>
              </div>
            </div>
          </form>
        </Card>
      ) : (
        <ProfileCard user={user} onEdit={startEdit} />
      )}

      {!user.is_admin && <h2 className="section-title">Your daily targets</h2>}
      {!user.is_admin && (
      <div className="metric-grid">
        {(Object.keys(shown) as MetricKey[]).map((key) => (
          <div key={key} className={`metric ${result?.previous.has(key) ? "metric-updated" : ""}`}>
            <span className="metric-name">
              <span className="muted small">{shown[key].name}</span>
              {result?.previous.has(key) && (
                <span className="metric-check" aria-label="Updated">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </span>
              )}
            </span>
            <strong className="metric-value">
              {shown[key].value ?? "–"}
              {shown[key].value && shown[key].unit && key !== "bmr" && key !== "tdee" && (
                <span className="metric-unit"> {shown[key].unit}</span>
              )}
            </strong>
            {result?.previous.has(key) ? (
              <span className="metric-was small">was {result.previous.get(key)}</span>
            ) : (
              hints[key] && <span className="muted small">{hints[key]}</span>
            )}
          </div>
        ))}
      </div>
      )}

    </>
  );
}

/** Read-only profile card: a framed portrait on the left; name, headline and a
 *  label / value list on the right. Shown until the user clicks Edit. */
function ProfileCard({ user, onEdit }: { user: User; onEdit: () => void }) {
  const activity = ACTIVITY.find((a) => a.value === user.activity_level);
  const budget =
    user.daily_budget === null && user.monthly_budget === null
      ? null
      : [
          user.daily_budget !== null && `${money(user.daily_budget, user.currency)} a day`,
          user.monthly_budget !== null && `${money(user.monthly_budget, user.currency)} a month`,
        ]
          .filter(Boolean)
          .join(" · ");

  return (
    <section className="profile-sheet" aria-label="Profile">
      <div className="profile-photo" aria-hidden>
        <span>{user.preferred_name.slice(0, 1).toUpperCase()}</span>
      </div>

      <div className="profile-info">
        <div className="profile-info-head">
          <div>
            <h2 className="profile-name">{user.preferred_name}</h2>
            <p className="profile-headline">
              {user.is_admin
                ? "Administrator"
                : `${label(user.goal)} · ${label(user.diet_preference)} diet`}
            </p>
            <p className="profile-meta">
              <span>{user.timezone}</span>
              <span className="profile-meta-divider" aria-hidden />
              <span>{user.is_admin ? "Food Agent admin" : `${label(user.activity_level)} activity`}</span>
            </p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onEdit}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
            </svg>
            Edit
          </button>
        </div>

        <dl className="profile-facts">
          <Fact name="Email" value={<a href={`mailto:${user.email}`} className="link">{user.email}</a>} />
          {user.is_admin && <Fact name="Role" value="Admin" />}
          <Fact name="Age" value={`${user.age} years`} />
          <Fact name="Gender" value={label(user.gender)} />
          {!user.is_admin && (
            <>
              <Fact name="Height" value={`${user.height_cm} cm`} />
              <Fact name="Weight" value={`${user.weight_kg} kg`} />
              <Fact name="Goal" value={label(user.goal)} />
              <Fact name="Diet" value={label(user.diet_preference)} />
              <Fact
                name="Activity"
                value={
                  <>
                    {label(user.activity_level)}
                    {activity && <span className="muted"> · {activity.hint}</span>}
                  </>
                }
              />
              <Fact
                name="Health"
                value={
                  user.medical_conditions.length > 0 ? (
                    user.medical_conditions.join(", ")
                  ) : (
                    <span className="muted">No conditions added</span>
                  )
                }
              />
              <Fact name="Food budget" value={budget ?? <span className="muted">Not set</span>} />
            </>
          )}
          {user.is_admin && <Fact name="Timezone" value={user.timezone} />}
        </dl>
      </div>
    </section>
  );
}

function Fact({ name, value }: { name: string; value: ReactNode }) {
  return (
    <div className="profile-fact">
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>
  );
}
