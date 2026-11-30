// Edit Team page (frontend only).
// Data comes in through props; saving and deleting call the functions you pass in.
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import Button from "../../../../components/ui/Button";
import Dialog from "../../../../components/ui/Dialog";
import { FormAlert, TextAreaField, TextField, inputClass } from "../../../../components/ui/Field";
import Icon from "../../../../components/ui/Icon";
import ImagePicker from "../../../../components/ui/ImagePicker";
import { EmptyState } from "../../../../components/ui/misc";
import { parseIcs } from "../../../../components/team/CalendarUpload";
import { cx } from "../../../../lib/format";

export interface RosterRow {
  id: string; // existing id, or "new-…" for rows added on this page
  name: string;
  number: string;
  position: string;
  role: "player" | "coach";
}

export interface EventRow {
  id: string; // existing id, or "new-…" for rows added on this page
  title: string;
  date: string; // "YYYY-MM-DD"
  startTime: string; // "HH:MM" 24h, "" when allDay
  endTime: string; // "HH:MM" 24h, "" when allDay
  location: string;
  allDay: boolean;
}

export interface EditTeamData {
  id: string;
  name: string;
  description: string;
  photoUrl: string; // "" = no picture
  roster: RosterRow[];
  events: EventRow[];
}

interface EditTeamProps {
  team: EditTeamData;
  /** false shows the "Only coaches can edit this team" screen instead of the form. */
  canEdit: boolean;
  /**
   * Save the whole team. Rows whose id starts with "new-" were added on this page;
   * rows that were in `team` but are missing now were removed.
   * Throw an Error with a message to show it on the page.
   */
  onSave: (team: EditTeamData) => Promise<void>;
  /** Delete the team. Throw an Error with a message to show it on the page. */
  onDeleteTeam: () => Promise<void>;
}

const newId = () => `new-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const pad = (n: number) => String(n).padStart(2, "0");

type RowErrors = Record<string, string>; // row id -> message

export default function EditTeam({ team, canEdit, onSave, onDeleteTeam }: EditTeamProps) {
  const navigate = useNavigate();
  const teamId = team.id;
  const original = team;
  const [form, setForm] = useState<EditTeamData>(team);
  const [nameError, setNameError] = useState("");
  const [rosterErrors, setRosterErrors] = useState<RowErrors>({});
  const [eventErrors, setEventErrors] = useState<RowErrors>({});
  const [formError, setFormError] = useState("");
  const [importNote, setImportNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  if (!canEdit)
    return (
      <EmptyState
        icon="shield"
        title="Only coaches can edit this team"
        action={
          <Link to={`/teams/${teamId}`} className="font-semibold text-crimson-ink hover:underline">
            Back to the team page
          </Link>
        }
      >
        If you coach this team, ask a TeamHub admin to give your account coach access.
      </EmptyState>
    );

  const dirty = JSON.stringify(form) !== JSON.stringify(original);
  const patch = (p: Partial<EditTeamData>) => setForm({ ...form, ...p });

  // ----- roster -----
  const updateRoster = (id: string, p: Partial<RosterRow>) => {
    patch({ roster: form.roster.map((r) => (r.id === id ? { ...r, ...p } : r)) });
    if (rosterErrors[id]) setRosterErrors({ ...rosterErrors, [id]: "" });
  };
  const addRosterRow = (role: RosterRow["role"]) =>
    patch({ roster: [...form.roster, { id: newId(), name: "", number: "", position: "", role }] });
  const removeRosterRow = (id: string) => patch({ roster: form.roster.filter((r) => r.id !== id) });

  // ----- events -----
  const updateEvent = (id: string, p: Partial<EventRow>) => {
    patch({ events: form.events.map((ev) => (ev.id === id ? { ...ev, ...p } : ev)) });
    if (eventErrors[id]) setEventErrors({ ...eventErrors, [id]: "" });
  };
  const addEvent = () =>
    patch({
      events: [...form.events, { id: newId(), title: "", date: "", startTime: "", endTime: "", location: "", allDay: false }],
    });
  const removeEvent = (id: string) => patch({ events: form.events.filter((ev) => ev.id !== id) });

  const importIcs = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImportNote("");
    try {
      const parsed = parseIcs(await file.text());
      const rows: EventRow[] = parsed.map((ev) => {
        const s = new Date(ev.start);
        const en = ev.end ? new Date(ev.end) : null;
        const date = ev.allDay
          ? ev.start.slice(0, 10)
          : `${s.getFullYear()}-${pad(s.getMonth() + 1)}-${pad(s.getDate())}`;
        return {
          id: newId(),
          title: ev.title,
          date,
          startTime: ev.allDay ? "" : `${pad(s.getHours())}:${pad(s.getMinutes())}`,
          endTime: ev.allDay || !en ? "" : `${pad(en.getHours())}:${pad(en.getMinutes())}`,
          location: ev.location,
          allDay: ev.allDay,
        };
      });
      const seen = new Set(form.events.map((ev) => `${ev.title}|${ev.date}|${ev.startTime}`));
      const fresh = rows.filter((r) => !seen.has(`${r.title}|${r.date}|${r.startTime}`));
      patch({ events: [...form.events, ...fresh] });
      setImportNote(
        fresh.length
          ? `Added ${fresh.length} ${fresh.length === 1 ? "event" : "events"} from ${file.name}.`
          : `Everything in ${file.name} is already on the schedule.`,
      );
    } catch {
      setImportNote("Couldn't read that file. Make sure it's an .ics calendar export.");
    }
  };

  // ----- save / delete -----
  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError("");
    let ok = true;

    const name = form.name.trim();
    if (!name) {
      setNameError("Team name is required.");
      ok = false;
    } else setNameError("");

    const rErr: RowErrors = {};
    form.roster.forEach((r) => {
      if (!r.name.trim()) rErr[r.id] = "Add a name or remove this row.";
      else if (r.number && !/^\d{1,3}$/.test(r.number.trim())) rErr[r.id] = "Number must be 1–3 digits.";
    });
    setRosterErrors(rErr);

    const eErr: RowErrors = {};
    form.events.forEach((ev) => {
      if (!ev.title.trim()) eErr[ev.id] = "Add a title or remove this event.";
      else if (!ev.date) eErr[ev.id] = "Pick a date.";
      else if (!ev.allDay && !ev.startTime) eErr[ev.id] = "Add a start time, or mark it all day.";
      else if (!ev.allDay && ev.endTime && ev.endTime <= ev.startTime) eErr[ev.id] = "End time must be after the start time.";
    });
    setEventErrors(eErr);

    if (!ok || Object.keys(rErr).length || Object.keys(eErr).length) {
      setFormError("Fix the highlighted fields, then save again.");
      return;
    }

    setSaving(true);
    try {
      await onSave({
        ...form,
        name,
        description: form.description.trim(),
        roster: form.roster.map((r) => ({ ...r, name: r.name.trim(), number: r.number.trim(), position: r.position.trim() })),
        events: [...form.events]
          .map((ev) => ({ ...ev, title: ev.title.trim(), location: ev.location.trim() }))
          .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`)),
      });
      navigate(`/teams/${teamId}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Couldn't save the team. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteTeam();
      navigate("/Teams", { replace: true });
    } catch (err) {
      setConfirmDelete(false);
      setFormError(err instanceof Error ? err.message : "Couldn't delete the team. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  const cancel = () => (dirty ? setConfirmDiscard(true) : navigate(`/teams/${teamId}`));
  const coaches = form.roster.filter((r) => r.role === "coach");
  const players = form.roster.filter((r) => r.role === "player");

  const rosterRow = (r: RosterRow) => (
    <li key={r.id} className="px-4 py-3">
      <div className="grid grid-cols-[4.5rem_1fr_auto] items-start gap-2 sm:grid-cols-[4.5rem_1fr_1fr_8rem_auto]">
        <input
          aria-label="Jersey number"
          placeholder="#"
          inputMode="numeric"
          maxLength={3}
          value={r.number}
          onChange={(e) => updateRoster(r.id, { number: e.target.value })}
          className={cx(inputClass(), "text-center tabular-nums", r.role === "coach" && "invisible")}
          tabIndex={r.role === "coach" ? -1 : undefined}
        />
        <input
          aria-label="Name"
          placeholder="Full name"
          value={r.name}
          onChange={(e) => updateRoster(r.id, { name: e.target.value })}
          className={inputClass(Boolean(rosterErrors[r.id]))}
        />
        <button
          type="button"
          onClick={() => removeRosterRow(r.id)}
          className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger sm:order-last"
          aria-label={`Remove ${r.name || "this person"}`}
        >
          <Icon name="trash" size={18} />
        </button>
        <input
          aria-label="Position"
          placeholder={r.role === "coach" ? "Title, e.g. Assistant coach" : "Position"}
          value={r.position}
          onChange={(e) => updateRoster(r.id, { position: e.target.value })}
          className={cx(inputClass(), "col-span-2 col-start-2 sm:col-span-1 sm:col-start-auto")}
        />
        <select
          aria-label="Role"
          value={r.role}
          onChange={(e) => updateRoster(r.id, { role: e.target.value as RosterRow["role"] })}
          className={cx(inputClass(), "col-span-2 col-start-2 sm:col-span-1 sm:col-start-auto")}
        >
          <option value="player">Player</option>
          <option value="coach">Coach</option>
        </select>
      </div>
      {rosterErrors[r.id] && <p className="mt-1.5 text-[13px] font-medium text-danger sm:pl-[5rem]">{rosterErrors[r.id]}</p>}
    </li>
  );

  return (
    <form onSubmit={handleSave} noValidate className="mx-auto max-w-3xl pb-24">
      <Link to={`/teams/${teamId}`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <Icon name="arrowLeft" size={16} /> Back to team
      </Link>
      <h1 className="mb-1 text-[28px] font-semibold sm:text-[32px]">Edit team</h1>
      <p className="mb-8 text-muted">Changes are saved when you select Save changes.</p>

      {/* Picture, name, description */}
      <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
          <ImagePicker
            url={form.photoUrl}
            name={form.name}
            shape="square"
            onChange={(url) => patch({ photoUrl: url })}
            buttonLabel="Change team picture"
            dialogTitle="Change team picture"
          />
          <div className="flex w-full min-w-0 flex-1 flex-col gap-5">
            <TextField
              label="Team name"
              value={form.name}
              onChange={(e) => {
                patch({ name: e.target.value });
                setNameError("");
              }}
              error={nameError}
              maxLength={60}
            />
            <TextAreaField
              label="Description"
              value={form.description}
              onChange={(e) => patch({ description: e.target.value })}
              maxLength={250}
              rows={3}
              hint={`${form.description.length}/250`}
            />
          </div>
        </div>
      </section>

      {/* Roster */}
      <section className="mt-10" aria-labelledby="roster-h">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="roster-h" className="text-xl font-semibold">
              Roster
            </h2>
            <p className="text-sm text-muted">
              {players.length} {players.length === 1 ? "player" : "players"}, {coaches.length} {coaches.length === 1 ? "coach" : "coaches"}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => addRosterRow("coach")}>
              <Icon name="plus" size={16} /> Add coach
            </Button>
            <Button variant="secondary" size="sm" onClick={() => addRosterRow("player")}>
              <Icon name="plus" size={16} /> Add player
            </Button>
          </div>
        </div>
        {form.roster.length ? (
          <div className="overflow-hidden rounded-xl border border-line bg-surface">
            {coaches.length > 0 && (
              <>
                <p className="border-b border-line bg-surface-sunk px-4 py-2 text-sm font-semibold">Coaches</p>
                <ul className="divide-y divide-line">{coaches.map(rosterRow)}</ul>
              </>
            )}
            {players.length > 0 && (
              <>
                <p className={cx("border-b border-line bg-surface-sunk px-4 py-2 text-sm font-semibold", coaches.length > 0 && "border-t")}>Players</p>
                <ul className="divide-y divide-line">{players.map(rosterRow)}</ul>
              </>
            )}
          </div>
        ) : (
          <EmptyState icon="teams" title="No one on the roster yet">
            Add players and coaches with the buttons above.
          </EmptyState>
        )}
      </section>

      {/* Events */}
      <section className="mt-10" aria-labelledby="events-h">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="events-h" className="text-xl font-semibold">
              Schedule
            </h2>
            <p className="text-sm text-muted">
              {form.events.length} {form.events.length === 1 ? "event" : "events"}
            </p>
          </div>
          <div className="flex gap-2">
            <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm font-semibold hover:border-crimson hover:text-crimson-ink has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-crimson/40">
              <Icon name="upload" size={16} /> Import .ics
              <input type="file" accept=".ics,text/calendar" onChange={importIcs} className="sr-only" />
            </label>
            <Button variant="secondary" size="sm" onClick={addEvent}>
              <Icon name="plus" size={16} /> Add event
            </Button>
          </div>
        </div>
        {importNote && <p className="mb-3 text-sm text-muted" role="status">{importNote}</p>}

        {form.events.length ? (
          <ul className="flex flex-col gap-3">
            {form.events.map((ev) => (
              <li key={ev.id} className={cx("rounded-xl border bg-surface p-4", eventErrors[ev.id] ? "border-danger/50" : "border-line")}>
                <div className="grid gap-3 sm:grid-cols-6">
                  <input
                    aria-label="Event title"
                    placeholder="Event title, e.g. vs. Drexel"
                    value={ev.title}
                    onChange={(e) => updateEvent(ev.id, { title: e.target.value })}
                    className={cx(inputClass(), "sm:col-span-4")}
                  />
                  <input
                    type="date"
                    aria-label="Date"
                    value={ev.date}
                    onChange={(e) => updateEvent(ev.id, { date: e.target.value })}
                    className={cx(inputClass(), "sm:col-span-2")}
                  />
                  <input
                    aria-label="Location"
                    placeholder="Location"
                    value={ev.location}
                    onChange={(e) => updateEvent(ev.id, { location: e.target.value })}
                    className={cx(inputClass(), "sm:col-span-2")}
                  />
                  <input
                    type="time"
                    aria-label="Start time"
                    value={ev.startTime}
                    disabled={ev.allDay}
                    onChange={(e) => updateEvent(ev.id, { startTime: e.target.value })}
                    className={cx(inputClass(), "disabled:opacity-40 sm:col-span-2")}
                  />
                  <input
                    type="time"
                    aria-label="End time"
                    value={ev.endTime}
                    disabled={ev.allDay}
                    onChange={(e) => updateEvent(ev.id, { endTime: e.target.value })}
                    className={cx(inputClass(), "disabled:opacity-40 sm:col-span-2")}
                  />
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={ev.allDay}
                      onChange={(e) => updateEvent(ev.id, { allDay: e.target.checked, ...(e.target.checked ? { startTime: "", endTime: "" } : {}) })}
                      className="size-4 accent-[var(--crimson)]"
                    />
                    All day
                  </label>
                  <button
                    type="button"
                    onClick={() => removeEvent(ev.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-muted hover:bg-danger/10 hover:text-danger"
                  >
                    <Icon name="trash" size={16} /> Remove
                  </button>
                </div>
                {eventErrors[ev.id] && <p className="mt-2 text-[13px] font-medium text-danger">{eventErrors[ev.id]}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon="calendar" title="No events yet">
            Add games and practices one at a time, or import an .ics file from Google Calendar, Outlook, or Apple Calendar.
          </EmptyState>
        )}
      </section>

      {/* Danger zone */}
      <section className="mt-10 rounded-2xl border border-danger/30 p-6">
        <h2 className="font-sans text-base font-semibold">Delete team</h2>
        <p className="mt-1 text-sm text-muted">Removes the team page, its roster, schedule and announcements for everyone. This can't be undone.</p>
        <Button variant="danger" className="mt-4" onClick={() => setConfirmDelete(true)}>
          <Icon name="trash" size={16} /> Delete team
        </Button>
      </section>

      {formError && (
        <div className="mt-6">
          <FormAlert>{formError}</FormAlert>
        </div>
      )}

      {/* Save bar */}
      <div className="fixed inset-x-0 bottom-16 z-10 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur lg:bottom-0 lg:left-[260px]">
        <div className="mx-auto flex max-w-3xl items-center justify-end gap-2">
          {dirty && <span className="mr-auto text-sm text-muted">You have unsaved changes</span>}
          <Button variant="ghost" onClick={cancel}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save changes
          </Button>
        </div>
      </div>

      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this team?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              No, keep team
            </Button>
            <Button variant="danger" loading={deleting} onClick={handleDelete}>
              Yes, delete team
            </Button>
          </>
        }
      >
        <p className="text-ink/90">
          <span className="font-semibold">{original.name}</span> and everything on its page will be deleted for all players and fans.
        </p>
      </Dialog>

      <Dialog
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        title="Discard your changes?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDiscard(false)}>
              Keep editing
            </Button>
            <Button variant="danger" onClick={() => navigate(`/teams/${teamId}`)}>
              Discard changes
            </Button>
          </>
        }
      >
        <p className="text-ink/90">You've made changes to this team that haven't been saved.</p>
      </Dialog>
    </form>
  );
}
