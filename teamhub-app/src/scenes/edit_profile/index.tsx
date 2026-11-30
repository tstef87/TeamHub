// Edit Profile page (frontend only).
// Data comes in through props; saving and deleting call the functions you pass in.
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import Button from "../../components/ui/Button";
import Dialog from "../../components/ui/Dialog";
import { FormAlert, TextField } from "../../components/ui/Field";
import Icon from "../../components/ui/Icon";
import ImagePicker, { PictureFrame } from "../../components/ui/ImagePicker";
import { RoleBadge } from "../../components/ui/misc";
import type { Role } from "../../types";

export interface EditProfileData {
  photoUrl: string; // "" = no picture
  username: string;
  firstName: string;
  lastName: string;
  email: string; // shown read-only
  role: Role; // shown read-only
}

export interface CoachTeam {
  id: string;
  name: string;
  photoUrl: string;
}

interface EditProfileProps {
  profile: EditProfileData;
  /** Teams this user coaches. Only shown when profile.role is "coach". */
  coachTeams?: CoachTeam[];
  /** Save changes. Throw an Error with a message to show it on the page. */
  onSave: (profile: EditProfileData) => Promise<void>;
  /** Delete the account. Throw an Error with a message to show it on the page. */
  onDeleteAccount: () => Promise<void>;
  /** Optional: return false if the username is already taken. */
  isUsernameAvailable?: (username: string) => Promise<boolean>;
}

type Errors = Partial<Record<"username" | "firstName" | "lastName" | "form", string>>;

const USERNAME_RE = /^[a-z0-9._-]{3,20}$/;

export default function EditProfile({ profile, coachTeams = [], onSave, onDeleteAccount, isUsernameAvailable }: EditProfileProps) {
  const navigate = useNavigate();
  const [form, setForm] = useState<EditProfileData>(profile);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const dirty = JSON.stringify(form) !== JSON.stringify(profile);

  const setField = (key: "photoUrl" | "username" | "firstName" | "lastName", value: string) => {
    setForm({ ...form, [key]: value });
    if (key !== "photoUrl" && errors[key]) setErrors({ ...errors, [key]: undefined });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const username = form.username.trim().toLowerCase();
    const next: Errors = {};
    if (!username) next.username = "Username is required.";
    else if (!USERNAME_RE.test(username)) next.username = "Use 3–20 lowercase letters, numbers, dots, dashes or underscores.";
    if (!form.firstName.trim()) next.firstName = "First name is required.";
    if (!form.lastName.trim()) next.lastName = "Last name is required.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      if (isUsernameAvailable && username !== profile.username && !(await isUsernameAvailable(username))) {
        setErrors({ username: "That username is taken. Try another." });
        return;
      }
      await onSave({ ...form, username, firstName: form.firstName.trim(), lastName: form.lastName.trim() });
      navigate("/");
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : "Couldn't save your changes. Please try again." });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteAccount();
      navigate("/Login", { replace: true });
    } catch (err) {
      setConfirmDelete(false);
      setErrors({ form: err instanceof Error ? err.message : "Couldn't delete your account. Please try again." });
    } finally {
      setDeleting(false);
    }
  };

  const cancel = () => (dirty ? setConfirmDiscard(true) : navigate(-1));
  const displayName = `${form.firstName} ${form.lastName}`.trim() || form.username;

  return (
    <form onSubmit={handleSave} noValidate className="mx-auto max-w-2xl pb-24">
      <h1 className="mb-1 text-[28px] font-semibold sm:text-[32px]">Edit profile</h1>
      <p className="mb-8 text-muted">Changes are saved when you select Save changes.</p>

      <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
          <ImagePicker
            url={form.photoUrl}
            name={displayName}
            onChange={(url) => setField("photoUrl", url)}
            buttonLabel="Change profile picture"
            dialogTitle="Change profile picture"
          />
          <div className="grid w-full min-w-0 flex-1 gap-5 sm:grid-cols-2">
            <TextField
              wrapperClassName="sm:col-span-2"
              label="Username"
              value={form.username}
              onChange={(e) => setField("username", e.target.value)}
              error={errors.username}
              hint="Shown to teammates in messages."
              autoComplete="username"
            />
            <TextField label="First name" value={form.firstName} onChange={(e) => setField("firstName", e.target.value)} error={errors.firstName} autoComplete="given-name" />
            <TextField label="Last name" value={form.lastName} onChange={(e) => setField("lastName", e.target.value)} error={errors.lastName} autoComplete="family-name" />
          </div>
        </div>

        <dl className="mt-8 grid gap-4 border-t border-line pt-6 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-muted">SJU email</dt>
            <dd className="font-medium">{form.email}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Account type</dt>
            <dd className="mt-0.5">
              <RoleBadge role={form.role} />
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-[13px] text-muted">
          {form.role === "coach"
            ? "Email and account type can't be changed here."
            : "Email and account type can't be changed here. Coaches: ask a TeamHub admin to upgrade your account."}
        </p>
      </section>

      {form.role === "coach" && (
        <section className="mt-8">
          <h2 className="mb-3 text-xl font-semibold">Teams you coach</h2>
          {coachTeams.length ? (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
              {coachTeams.map((t) => (
                <li key={t.id} className="flex items-center gap-4 px-4 py-3">
                  <PictureFrame url={t.photoUrl} name={t.name} shape="square" size={40} />
                  <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
                  <Link to={`/teams/${t.id}/edit`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-crimson-ink hover:underline">
                    <Icon name="pencil" size={14} /> Edit team
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">You aren't coaching any teams yet.</p>
          )}
        </section>
      )}

      <section className="mt-8 rounded-2xl border border-danger/30 p-6">
        <h2 className="font-sans text-base font-semibold">Delete account</h2>
        <p className="mt-1 text-sm text-muted">
          {form.role === "coach"
            ? "Your account will be removed. Teams you coach stay up, but you'll lose access to edit them."
            : "Your account, follows and messages will be removed. This can't be undone."}
        </p>
        <Button variant="danger" className="mt-4" onClick={() => setConfirmDelete(true)}>
          <Icon name="trash" size={16} /> Delete account
        </Button>
      </section>

      {errors.form && (
        <div className="mt-6">
          <FormAlert>{errors.form}</FormAlert>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-16 z-10 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur lg:bottom-0 lg:left-[260px]">
        <div className="mx-auto flex max-w-2xl items-center justify-end gap-2">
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
        title="Delete your account?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              No, keep my account
            </Button>
            <Button variant="danger" loading={deleting} onClick={handleDelete}>
              Yes, delete account
            </Button>
          </>
        }
      >
        <p className="text-ink/90">
          This permanently deletes <span className="font-semibold">@{profile.username}</span> and signs you out. You can't undo this.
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
            <Button variant="danger" onClick={() => navigate(-1)}>
              Discard changes
            </Button>
          </>
        }
      >
        <p className="text-ink/90">You've made changes that haven't been saved.</p>
      </Dialog>
    </form>
  );
}
