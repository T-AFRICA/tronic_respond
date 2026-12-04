import { requirePermission } from "@/lib/auth/session";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { isInternalStaffEmail } from "@/lib/auth/username";
import Link from "next/link";
import { createStaff, setStaffActive, updateStaff } from "./actions";

export const metadata = { title: "Staff Management" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  name: "Enter the staff member's full name.",
  username:
    "Username must be 3–30 characters: lowercase letters, numbers, dot, dash or underscore.",
  username_taken: "That username is already in use.",
  email: "That email address doesn't look right.",
  email_taken: "A staff account with that email already exists.",
  too_short: "The password must be at least 10 characters.",
  mismatch: "The two password fields don't match.",
  role: "You can't assign or change that role.",
  self: "You can't disable your own account.",
  not_found: "That staff member no longer exists.",
};

const INPUT =
  "w-full rounded-[7px] border border-neutral-border bg-white px-3 py-2 text-sm";
const LABEL = "block text-[12.5px] text-[var(--ink-muted)] mb-1";

export default async function StaffPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    created?: string;
    enabled?: string;
    disabled?: string;
    updated?: string;
    edit?: string;
  }>;
}) {
  const profile = await requirePermission("staff.manage");
  const sp = await searchParams;
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();

  const [{ data: staff }, { data: roles }, { data: authList }] = await Promise.all([
    supabase.from("profiles").select("*, roles(key, name)").order("full_name"),
    supabase.from("roles").select("key, name").order("id"),
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);

  const usernameOf = new Map(
    (authList?.users ?? []).map((u) => [
      u.id,
      String(u.user_metadata?.username ?? ""),
    ]),
  );
  const assignableRoles = (roles ?? []).filter(
    (r) => r.key !== "super_admin" || profile.role_key === "super_admin",
  );

  const roleOf = (s: { roles: unknown }) =>
    (Array.isArray(s.roles) ? s.roles[0] : s.roles) as
      | { key: string; name: string }
      | null;
  const canEdit = (s: { roles: unknown }) =>
    roleOf(s)?.key !== "super_admin" || profile.role_key === "super_admin";
  const editing = (staff ?? []).find((s) => s.id === sp.edit && canEdit(s));
  const editingSelf = editing?.id === profile.id;

  return (
    <div className="space-y-5 max-w-5xl">
      <div>
        <h1 className="display text-2xl font-black">Staff Management</h1>
        <p className="text-sm text-charcoal-light mt-1">
          Add staff logins and choose what each person can do. Staff sign in
          with their username (or email) and the password you set here.
        </p>
      </div>

      {sp.created && (
        <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded px-3 py-2">
          Staff account <strong>{sp.created}</strong> created. Share the
          username and password privately; they can change the password in
          Settings after signing in.
        </p>
      )}
      {sp.enabled && (
        <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded px-3 py-2">
          {sp.enabled} can sign in again.
        </p>
      )}
      {sp.disabled && (
        <p className="text-sm text-charcoal bg-neutral-bg border border-neutral-border rounded px-3 py-2">
          {sp.disabled} is disabled and can no longer sign in.
        </p>
      )}
      {sp.updated && (
        <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded px-3 py-2">
          Changes to <strong>{sp.updated}</strong> saved.
        </p>
      )}
      {sp.error && (
        <p className="text-sm text-tronic-red bg-tronic-red-soft border border-tronic-red/20 rounded px-3 py-2">
          {ERRORS[sp.error] ?? sp.error}
        </p>
      )}

      {/* ---------- Edit staff ---------- */}
      {editing && (
        <div
          id="edit"
          className="bg-white border-2 border-tronic-red/40 rounded-lg p-5 scroll-mt-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[15px] font-bold">
                Edit {editing.full_name}
                {editingSelf && (
                  <span className="text-[var(--ink-faint)] font-normal"> (you)</span>
                )}
              </p>
              <p className="text-[12.5px] text-[var(--ink-muted)] mt-0.5 mb-4">
                Leave the password fields empty to keep the current password.
              </p>
            </div>
            <Link
              href="/dashboard/staff"
              className="text-[12.5px] text-charcoal-light hover:text-charcoal"
            >
              Cancel
            </Link>
          </div>

          <form action={updateStaff} className="space-y-3" autoComplete="off">
            <input type="hidden" name="staff_id" value={editing.id} />
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className={LABEL} htmlFor="e_full_name">
                  Full name
                </label>
                <input
                  id="e_full_name"
                  name="full_name"
                  required
                  maxLength={120}
                  defaultValue={editing.full_name ?? ""}
                  className={INPUT}
                />
              </div>
              <div>
                <label className={LABEL} htmlFor="e_username">
                  Username
                </label>
                <input
                  id="e_username"
                  name="username"
                  required
                  minLength={3}
                  maxLength={30}
                  pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,29}"
                  defaultValue={usernameOf.get(editing.id) ?? ""}
                  placeholder="e.g. shabbir"
                  autoCapitalize="none"
                  spellCheck={false}
                  className={INPUT}
                />
              </div>
              <div>
                <label className={LABEL} htmlFor="e_email">
                  Email <span className="text-[var(--ink-faint)]">(optional)</span>
                </label>
                <input
                  id="e_email"
                  name="email"
                  type="email"
                  maxLength={160}
                  defaultValue={isInternalStaffEmail(editing.email) ? "" : editing.email ?? ""}
                  className={INPUT}
                />
              </div>
              <div>
                <label className={LABEL} htmlFor="e_phone">
                  Phone <span className="text-[var(--ink-faint)]">(optional)</span>
                </label>
                <input
                  id="e_phone"
                  name="phone"
                  inputMode="tel"
                  maxLength={20}
                  defaultValue={editing.phone ?? ""}
                  className={INPUT}
                />
              </div>
              <div>
                <label className={LABEL} htmlFor="e_role">
                  Role
                </label>
                {editingSelf ? (
                  <>
                    <input type="hidden" name="role" value={roleOf(editing)?.key ?? ""} />
                    <input
                      id="e_role"
                      value={roleOf(editing)?.name ?? "—"}
                      disabled
                      className={`${INPUT} bg-neutral-bg text-charcoal-light`}
                    />
                    <p className="text-[11.5px] text-[var(--ink-faint)] mt-1">
                      You can&apos;t change your own role.
                    </p>
                  </>
                ) : (
                  <select
                    id="e_role"
                    name="role"
                    required
                    defaultValue={roleOf(editing)?.key ?? "sales_staff"}
                    className={INPUT}
                  >
                    {assignableRoles.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="hidden sm:block" />
              <div>
                <label className={LABEL} htmlFor="e_password">
                  New password <span className="text-[var(--ink-faint)]">(optional)</span>
                </label>
                <PasswordInput
                  id="e_password"
                  name="password"
                  minLength={10}
                  autoComplete="new-password"
                  className={INPUT}
                />
              </div>
              <div>
                <label className={LABEL} htmlFor="e_confirm_password">
                  Confirm new password
                </label>
                <PasswordInput
                  id="e_confirm_password"
                  name="confirm_password"
                  minLength={10}
                  autoComplete="new-password"
                  className={INPUT}
                />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button className="text-sm bg-tronic-red hover:bg-tronic-red-dark text-white font-semibold rounded px-4 py-2">
                Save changes
              </button>
              <Link
                href="/dashboard/staff"
                className="text-sm text-charcoal-light hover:text-charcoal"
              >
                Cancel
              </Link>
            </div>
          </form>
        </div>
      )}

      {/* ---------- Add staff ---------- */}
      <div className="bg-white border border-neutral-border rounded-lg p-5">
        <p className="text-[15px] font-bold">Add staff</p>
        <p className="text-[12.5px] text-[var(--ink-muted)] mt-0.5 mb-4">
          The account works immediately — no email confirmation needed.
        </p>

        <form action={createStaff} className="space-y-3" autoComplete="off">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className={LABEL} htmlFor="full_name">
                Full name
              </label>
              <input id="full_name" name="full_name" required maxLength={120} className={INPUT} />
            </div>
            <div>
              <label className={LABEL} htmlFor="username">
                Username
              </label>
              <input
                id="username"
                name="username"
                required
                minLength={3}
                maxLength={30}
                pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,29}"
                placeholder="e.g. sameer"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className={INPUT}
              />
            </div>
            <div>
              <label className={LABEL} htmlFor="email">
                Email <span className="text-[var(--ink-faint)]">(optional)</span>
              </label>
              <input id="email" name="email" type="email" maxLength={160} autoComplete="off" className={INPUT} />
            </div>
            <div>
              <label className={LABEL} htmlFor="phone">
                Phone <span className="text-[var(--ink-faint)]">(optional)</span>
              </label>
              <input id="phone" name="phone" inputMode="tel" maxLength={20} className={INPUT} />
            </div>
            <div>
              <label className={LABEL} htmlFor="role">
                Role
              </label>
              <select id="role" name="role" required defaultValue="sales_staff" className={INPUT}>
                {assignableRoles.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="hidden sm:block" />
            <div>
              <label className={LABEL} htmlFor="password">
                Password
              </label>
              <PasswordInput
                id="password"
                name="password"
                required
                minLength={10}
                autoComplete="new-password"
                className={INPUT}
              />
            </div>
            <div>
              <label className={LABEL} htmlFor="confirm_password">
                Confirm password
              </label>
              <PasswordInput
                id="confirm_password"
                name="confirm_password"
                required
                minLength={10}
                autoComplete="new-password"
                className={INPUT}
              />
            </div>
          </div>
          <p className="text-[12px] text-[var(--ink-faint)]">
            At least 10 characters. To change a password later, click Edit next to
            the person in the list below.
          </p>
          <button className="text-sm bg-tronic-red hover:bg-tronic-red-dark text-white font-semibold rounded px-4 py-2">
            Add staff
          </button>
        </form>
      </div>

      {/* ---------- Staff list ---------- */}
      <div className="border border-neutral-border rounded-lg overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Username</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {(staff ?? []).length === 0 && (
              <tr>
                <td colSpan={6} className="text-center text-charcoal-light py-8">
                  No staff yet. Add the first staff member above.
                </td>
              </tr>
            )}
            {(staff ?? []).map((s) => {
              const role = Array.isArray(s.roles) ? s.roles[0] : s.roles;
              const isSelf = s.id === profile.id;
              const locked =
                role?.key === "super_admin" && profile.role_key !== "super_admin";
              return (
                <tr key={s.id}>
                  <td className="font-medium">
                    {s.full_name}
                    {isSelf && (
                      <span className="text-[var(--ink-faint)] font-normal"> (you)</span>
                    )}
                  </td>
                  <td>{usernameOf.get(s.id) || "—"}</td>
                  <td>{isInternalStaffEmail(s.email) ? "—" : s.email}</td>
                  <td>{role?.name ?? "—"}</td>
                  <td>
                    <span
                      className={`text-[11px] border rounded-full px-2 py-0.5 ${
                        s.is_active
                          ? "bg-green-50 text-green-700 border-green-200"
                          : "bg-neutral-bg text-charcoal-light border-neutral-border"
                      }`}
                    >
                      {s.is_active ? "Active" : "Disabled"}
                    </span>
                  </td>
                  <td className="text-right">
                    <div className="flex items-center justify-end gap-2">
                    {!locked && (
                      <Link
                        href={`/dashboard/staff?edit=${s.id}#edit`}
                        className="text-[12.5px] font-semibold rounded px-2.5 py-1 border border-neutral-border text-charcoal hover:border-charcoal-light"
                      >
                        Edit
                      </Link>
                    )}
                    {!isSelf && !locked && (
                      <form action={setStaffActive}>
                        <input type="hidden" name="staff_id" value={s.id} />
                        <input type="hidden" name="active" value={s.is_active ? "0" : "1"} />
                        <button
                          className={`text-[12.5px] font-semibold rounded px-2.5 py-1 border ${
                            s.is_active
                              ? "border-neutral-border text-charcoal hover:border-tronic-red hover:text-tronic-red"
                              : "border-green-200 text-green-700 hover:bg-green-50"
                          }`}
                        >
                          {s.is_active ? "Disable" : "Enable"}
                        </button>
                      </form>
                    )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
