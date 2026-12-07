import { useMemo, useState } from "react";
import type { FormEvent } from "react";

import { Icon } from "../components/Icon";
import { Card, Empty, ErrorNote, Loading, PageHeader } from "../components/ui";
import { api, notifyDataChanged } from "../lib/api";
import { useUser } from "../lib/auth";
import { DAYS, kcal, label, MEAL_EMOJI, parseDate, timeAgo } from "../lib/format";
import { useAction, useQuery } from "../lib/hooks";
import type {
  AdminStats,
  AdminUserRow,
  DayOfWeek,
  MealType,
  WeeklyMenu,
  WeeklyMenuInput,
} from "../lib/types";

/* ---------------- Overview ---------------- */

export function AdminOverview() {
  const user = useUser();
  return (
    <>
      <PageHeader
        title={`Welcome, ${user.preferred_name}`}
        subtitle="How people are using Food Agent right now."
      />
      <OverviewBody />
    </>
  );
}

function OverviewBody() {
  const user = useUser();
  const { data, error, loading } = useQuery<AdminStats>("/admin/stats");

  if (loading && !data) return <Loading />;
  if (error) return <ErrorNote message={error.message} />;
  if (!data) return null;

  const dayName = (iso: string) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

  return (
    <div className="stack">
      <div className="stat-grid">
        <Stat name="Users" value={data.total_users} note={`${data.admin_users} admin · ${data.new_users_7d} new this week`} />
        <Stat name="Active this week" value={data.active_users_7d} note="logged a meal or water" />
        <Stat name="Photo scans" value={data.photo_scans} note={`${data.photo_scans_today} today · ${data.photo_scans_7d} this week`} accent />
        <Stat name="Menu meals logged" value={data.menu_logs} note={`${data.menu_logs_today} today`} />
        <Stat name="Water logged" value={`${data.water_litres} L`} note={`${data.water_logs} entries`} />
        <Stat name="AI suggestions" value={data.suggestions} note={`${data.skipped_meals} meals skipped`} />
      </div>

      <Card title="Last 7 days" action={<span className="muted small">Times in {user.timezone}</span>}>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Day</th>
                <th className="num">Photo scans</th>
                <th className="num">Menu meals</th>
                <th className="num">Water logs</th>
              </tr>
            </thead>
            <tbody>
              {[...data.last_7_days].reverse().map((d, i) => (
                <tr key={d.date}>
                  <td>
                    {dayName(d.date)}
                    {i === 0 && <span className="tag tag-now">Today</span>}
                  </td>
                  <td className="num">{d.photo_scans}</td>
                  <td className="num">{d.menu_logs}</td>
                  <td className="num">{d.water_logs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function Stat({ name, value, note, accent = false }: {
  name: string;
  value: number | string;
  note: string;
  accent?: boolean;
}) {
  return (
    <div className={`metric ${accent ? "stat-accent" : ""}`}>
      <span className="muted small">{name}</span>
      <strong className="metric-value">{value}</strong>
      <span className="muted small">{note}</span>
    </div>
  );
}

/* ---------------- Users ---------------- */

export function AdminUsers() {
  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Everyone using Food Agent, with what they log."
      />
      <UsersBody />
    </>
  );
}

function UsersBody() {
  const user = useUser();
  const { data, error, loading } = useQuery<AdminUserRow[]>("/admin/users");
  const [search, setSearch] = useState("");

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? []).filter(
      (r) => !q || r.email.toLowerCase().includes(q) || r.preferred_name.toLowerCase().includes(q),
    );
  }, [data, search]);

  return (
    <Card
      title={data ? `${data.length} user${data.length === 1 ? "" : "s"}` : "Users"}
      action={
        <input
          className="search-input"
          type="search"
          placeholder="Search name or email"
          aria-label="Search users"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      }
    >
      {loading && !data && <Loading />}
      <ErrorNote message={error?.message} />
      {data && rows.length === 0 && (
        <Empty icon="users">
          <p>No users match “{search}”.</p>
        </Empty>
      )}
      {rows.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Goal · diet</th>
                <th className="num">Photo scans</th>
                <th className="num">Menu meals</th>
                <th className="num">Water</th>
                <th className="num">Suggestions</th>
                <th>Last active</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div className="user-cell">
                      <span className="avatar avatar-sm" aria-hidden>
                        {r.preferred_name.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="user-cell-text">
                        <strong>
                          {r.preferred_name}
                          {r.is_admin && <span className="role-badge">Admin</span>}
                        </strong>
                        <span className="muted small">{r.email}</span>
                      </span>
                    </div>
                  </td>
                  <td className="small">
                    {label(r.goal)}
                    <span className="muted"> · {label(r.diet_preference)}</span>
                  </td>
                  <td className="num">{r.photo_scans}</td>
                  <td className="num">{r.menu_logs}</td>
                  <td className="num">{r.water_logs}</td>
                  <td className="num">{r.suggestions}</td>
                  <td className="small">
                    {r.last_active_at ? timeAgo(r.last_active_at) : <span className="muted">Never</span>}
                  </td>
                  <td className="small muted">
                    {parseDate(r.joined_at).toLocaleDateString("en-IN", {
                      timeZone: user.timezone,
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/* ---------------- Office menu manager ---------------- */

const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

interface ItemDraft {
  name: string;
  quantity_value: string;
  quantity_unit: string;
  approx_calories: string;
  protein_g: string;
  fat_g: string;
}

const EMPTY_ITEM: ItemDraft = {
  name: "",
  quantity_value: "1",
  quantity_unit: "bowl",
  approx_calories: "",
  protein_g: "",
  fat_g: "",
};

interface Draft {
  day_of_week: DayOfWeek;
  meal_type: MealType;
  label: string;
  items: ItemDraft[];
}

/** "1.5 cup" → value "1.5", unit "cup" (the API returns quantity as one string). */
function splitQuantity(quantity: string): { value: string; unit: string } {
  const [value, ...unit] = quantity.split(" ");
  return { value, unit: unit.join(" ") };
}

function toDraft(menu: WeeklyMenu): Draft {
  return {
    day_of_week: menu.day_of_week,
    meal_type: menu.meal_type,
    label: menu.label,
    items: menu.items.map((i) => {
      const q = splitQuantity(i.quantity);
      return {
        name: i.name,
        quantity_value: q.value,
        quantity_unit: q.unit,
        approx_calories: String(i.approx_calories),
        protein_g: i.protein_g === null ? "" : String(i.protein_g),
        fat_g: i.fat_g === null ? "" : String(i.fat_g),
      };
    }),
  };
}

export function AdminMenu() {
  return (
    <>
      <PageHeader
        title="Office menu"
        subtitle="The weekly menu every user sees on their Today page and can log in one tap."
      />
      <MenuManager />
    </>
  );
}

function MenuManager() {
  const { data, error, loading } = useQuery<WeeklyMenu[]>("/menu/weekly");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const remove = useAction(async (menu: WeeklyMenu) => {
    await api(`/menu/weekly/${menu.id}`, { method: "DELETE" });
    notifyDataChanged();
    setNotice(`Removed ${label(menu.day_of_week)} ${menu.meal_type}: ${menu.label}.`);
  });

  const byDay = useMemo(() => {
    const map = new Map<DayOfWeek, WeeklyMenu[]>();
    for (const menu of data ?? []) {
      map.set(menu.day_of_week, [...(map.get(menu.day_of_week) ?? []), menu]);
    }
    for (const list of map.values()) {
      list.sort((a, b) => MEAL_TYPES.indexOf(a.meal_type) - MEAL_TYPES.indexOf(b.meal_type));
    }
    return map;
  }, [data]);

  function startNew(day: DayOfWeek = "monday") {
    setNotice(null);
    setEditingId(null);
    setDraft({ day_of_week: day, meal_type: "lunch", label: "", items: [{ ...EMPTY_ITEM }] });
  }

  function startEdit(menu: WeeklyMenu) {
    setNotice(null);
    setEditingId(menu.id);
    setDraft(toDraft(menu));
  }

  if (draft) {
    return (
      <MenuForm
        initial={draft}
        isEdit={editingId !== null}
        existing={data ?? []}
        onDone={(message) => {
          setDraft(null);
          setEditingId(null);
          if (message) setNotice(message);
        }}
      />
    );
  }

  return (
    <div className="stack">
      <div className="row between wrap gap-sm">
        <p className="muted">
          {data ? `${data.length} meal slots across the week.` : " "} Changes show up for every user
          right away.
        </p>
        <button className="btn btn-primary" onClick={() => startNew()}>
          <Icon name="plus" size={18} /> Add menu item
        </button>
      </div>
      {notice && (
        <p className="note note-success" role="status">
          {notice}
        </p>
      )}
      {loading && !data && <Loading />}
      <ErrorNote message={error?.message ?? remove.error} />

      {data &&
        DAYS.map((day) => {
          const menus = byDay.get(day) ?? [];
          return (
            <Card
              key={day}
              title={label(day)}
              action={
                <button className="btn btn-ghost btn-sm" onClick={() => startNew(day)}>
                  <Icon name="plus" size={16} /> Add
                </button>
              }
            >
              {menus.length === 0 ? (
                <p className="muted small">No meals set for {label(day)}.</p>
              ) : (
                <ul className="admin-menu-list">
                  {menus.map((menu) => (
                    <li key={menu.id}>
                      <span className="meal-row-icon" aria-hidden>
                        {MEAL_EMOJI[menu.meal_type]}
                      </span>
                      <span className="admin-menu-main">
                        <strong>{menu.label}</strong>
                        <span className="muted small">
                          {label(menu.meal_type)} · {menu.items.length} item
                          {menu.items.length === 1 ? "" : "s"} · {kcal(menu.total_calories)}
                        </span>
                        <span className="muted small admin-menu-items">
                          {menu.items.map((i) => `${i.name} (${i.quantity})`).join(", ")}
                        </span>
                      </span>
                      <span className="row gap-xs">
                        <button
                          className="icon-btn"
                          aria-label={`Edit ${menu.label}`}
                          title="Edit"
                          onClick={() => startEdit(menu)}
                        >
                          <Icon name="pencil" size={17} />
                        </button>
                        <ConfirmDelete
                          name={menu.label}
                          busy={remove.busy}
                          onConfirm={() => remove.run(menu)}
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          );
        })}
    </div>
  );
}

/** A delete button that asks "Delete?" inline instead of a browser pop-up. */
function ConfirmDelete({ name, busy, onConfirm }: { name: string; busy: boolean; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <span className="row gap-xs confirm-delete">
        <span className="small">Delete?</span>
        <button className="btn btn-danger btn-sm" disabled={busy} onClick={onConfirm}>
          Delete
        </button>
        <button className="btn btn-ghost btn-sm" onClick={() => setAsking(false)}>
          Keep
        </button>
      </span>
    );
  }
  return (
    <button className="icon-btn icon-btn-danger" aria-label={`Delete ${name}`} title="Delete" onClick={() => setAsking(true)}>
      <Icon name="trash" size={17} />
    </button>
  );
}

function MenuForm({ initial, isEdit, existing, onDone }: {
  initial: Draft;
  isEdit: boolean;
  existing: WeeklyMenu[];
  onDone: (message?: string) => void;
}) {
  const [draft, setDraft] = useState<Draft>(initial);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft({ ...draft, [key]: value });
  const setItem = (index: number, key: keyof ItemDraft, value: string) =>
    set(
      "items",
      draft.items.map((item, i) => (i === index ? { ...item, [key]: value } : item)),
    );

  // PUT upserts by day + meal: picking a slot that is already set replaces it.
  const clash = existing.find(
    (m) =>
      m.day_of_week === draft.day_of_week &&
      m.meal_type === draft.meal_type &&
      !(isEdit && m.day_of_week === initial.day_of_week && m.meal_type === initial.meal_type),
  );
  const total = draft.items.reduce((sum, i) => sum + (Number(i.approx_calories) || 0), 0);

  const save = useAction(async () => {
    const body: WeeklyMenuInput = {
      day_of_week: draft.day_of_week,
      meal_type: draft.meal_type,
      label: draft.label.trim(),
      items: draft.items.map((i) => ({
        name: i.name.trim(),
        quantity_value: Number(i.quantity_value),
        quantity_unit: i.quantity_unit.trim(),
        approx_calories: Number(i.approx_calories),
        protein_g: i.protein_g === "" ? null : Number(i.protein_g),
        fat_g: i.fat_g === "" ? null : Number(i.fat_g),
      })),
    };
    await api("/menu/weekly", { method: "PUT", json: body });
    // Editing moved the slot to another day or meal: remove the old one.
    const moved =
      isEdit &&
      (initial.day_of_week !== draft.day_of_week || initial.meal_type !== draft.meal_type);
    if (moved) {
      const old = existing.find(
        (m) => m.day_of_week === initial.day_of_week && m.meal_type === initial.meal_type,
      );
      if (old) await api(`/menu/weekly/${old.id}`, { method: "DELETE" });
    }
    notifyDataChanged();
    onDone(`Saved ${label(draft.day_of_week)} ${draft.meal_type}: ${body.label}.`);
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    await save.run();
  }

  return (
    <Card title={isEdit ? "Edit menu item" : "Add menu item"} className="profile-card">
      <form className="stack" onSubmit={submit}>
        <fieldset>
          <legend>When</legend>
          <div className="grid-2">
            <label className="field">
              <span>Day</span>
              <select value={draft.day_of_week} onChange={(e) => set("day_of_week", e.target.value as DayOfWeek)}>
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {label(d)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Meal</span>
              <select value={draft.meal_type} onChange={(e) => set("meal_type", e.target.value as MealType)}>
                {MEAL_TYPES.map((m) => (
                  <option key={m} value={m}>
                    {label(m)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="field">
            <span>Menu name (shown to users)</span>
            <input
              required
              maxLength={200}
              placeholder="e.g. Sambar rice with potato fry"
              value={draft.label}
              onChange={(e) => set("label", e.target.value)}
            />
          </label>
          {clash && (
            <p className="note note-warn">
              {label(clash.day_of_week)} {clash.meal_type} already has “{clash.label}”. Saving will
              replace it.
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend>Food items</legend>
          <div className="item-editor">
            <div className="item-editor-head" aria-hidden>
              <span>Food</span>
              <span>Qty</span>
              <span>Unit</span>
              <span>kcal</span>
              <span>Protein g</span>
              <span>Fat g</span>
              <span />
            </div>
            {draft.items.map((item, i) => (
              <div className="item-editor-row" key={i}>
                <input required aria-label="Food name" placeholder="Sambar" value={item.name} onChange={(e) => setItem(i, "name", e.target.value)} />
                <input required aria-label="Quantity" type="number" min="0.01" step="any" value={item.quantity_value} onChange={(e) => setItem(i, "quantity_value", e.target.value)} />
                <input required aria-label="Unit" placeholder="bowl" value={item.quantity_unit} onChange={(e) => setItem(i, "quantity_unit", e.target.value)} />
                <input required aria-label="Calories" type="number" min="0" step="any" placeholder="180" value={item.approx_calories} onChange={(e) => setItem(i, "approx_calories", e.target.value)} />
                <input aria-label="Protein in grams" type="number" min="0" step="any" placeholder="–" value={item.protein_g} onChange={(e) => setItem(i, "protein_g", e.target.value)} />
                <input aria-label="Fat in grams" type="number" min="0" step="any" placeholder="–" value={item.fat_g} onChange={(e) => setItem(i, "fat_g", e.target.value)} />
                <button
                  type="button"
                  className="icon-btn icon-btn-danger"
                  aria-label={`Remove ${item.name || "item"}`}
                  disabled={draft.items.length === 1}
                  onClick={() => set("items", draft.items.filter((_, j) => j !== i))}
                >
                  <Icon name="trash" size={16} />
                </button>
              </div>
            ))}
          </div>
          <div className="row between wrap gap-sm">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => set("items", [...draft.items, { ...EMPTY_ITEM }])}>
              <Icon name="plus" size={16} /> Add food item
            </button>
            <span className="small">
              Total <strong>{kcal(total)}</strong>
            </span>
          </div>
        </fieldset>

        <ErrorNote message={save.error} />
        <div className="save-bar">
          <span className="small muted">Users see this on their Today page and the Office menu.</span>
          <div className="row gap-sm">
            <button type="button" className="btn btn-ghost" disabled={save.busy} onClick={() => onDone()}>
              Cancel
            </button>
            <button className="btn btn-primary" disabled={save.busy}>
              {save.busy ? "Saving…" : isEdit ? "Save changes" : "Add to menu"}
            </button>
          </div>
        </div>
      </form>
    </Card>
  );
}
