"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  USERNAME_PATTERN,
  internalStaffEmail,
  normalizeUsername,
} from "@/lib/auth/username";

const MIN_PASSWORD_LENGTH = 10;

function back(qs: string): never {
  redirect(`/dashboard/staff?${qs}`);
}

/**
 * Create a staff login: Supabase Auth user (pre-confirmed, password set by
 * the admin) + profiles row with the chosen role. Username is required;
 * email is optional. The password is never logged.
 */
export async function createStaff(formData: FormData) {
  const actor = await requirePermission("staff.manage");

  const fullName = String(formData.get("full_name") ?? "").trim();
  const username = normalizeUsername(String(formData.get("username") ?? ""));
  const emailInput = String(formData.get("email") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim();
  const roleKey = String(formData.get("role") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm_password") ?? "");

  if (fullName.length < 2) back("error=name");
  if (!USERNAME_PATTERN.test(username)) back("error=username");
  if (emailInput && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput)) back("error=email");
  if (password.length < MIN_PASSWORD_LENGTH) back("error=too_short");
  if (password !== confirm) back("error=mismatch");
  // Only a Super Admin can create another Super Admin.
  if (roleKey === "super_admin" && actor.role_key !== "super_admin") back("error=role");

  const admin = createSupabaseAdminClient();

  const { data: role } = await admin
    .from("roles")
    .select("id")
    .eq("key", roleKey)
    .single();
  if (!role) back("error=role");

  // Username must be unique across staff (stored in auth user metadata).
  const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const email = emailInput || internalStaffEmail(username);
  const clash = (list?.users ?? []).find(
    (u) =>
      String(u.user_metadata?.username ?? "").toLowerCase() === username ||
      (u.email ?? "").toLowerCase() === email,
  );
  if (clash) {
    back(
      String(clash.user_metadata?.username ?? "").toLowerCase() === username
        ? "error=username_taken"
        : "error=email_taken",
    );
  }

  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username, full_name: fullName },
  });
  if (authError || !created?.user) {
    back(`error=${encodeURIComponent(authError?.message ?? "create_failed")}`);
  }

  const { error: profileError } = await admin.from("profiles").insert({
    id: created.user.id,
    full_name: fullName,
    email,
    phone: phone || null,
    role_id: role.id,
    country_id: actor.country_id,
    is_active: true,
  });
  if (profileError) {
    // Don't leave a login without a profile behind.
    await admin.auth.admin.deleteUser(created.user.id);
    back(`error=${encodeURIComponent(profileError.message)}`);
  }

  await admin.from("audit_logs").insert({
    actor_id: actor.id,
    action: "staff.created",
    entity_type: "profile",
    entity_id: created.user.id,
    after: { username, email, role: roleKey },
  });

  revalidatePath("/dashboard/staff");
  back(`created=${encodeURIComponent(username)}`);
}

/** Disable or re-enable a staff login. Disabled staff cannot sign in. */
export async function setStaffActive(formData: FormData) {
  const actor = await requirePermission("staff.manage");
  const targetId = String(formData.get("staff_id") ?? "");
  const active = String(formData.get("active") ?? "") === "1";

  if (!targetId) back("error=not_found");
  if (targetId === actor.id) back("error=self");

  const admin = createSupabaseAdminClient();
  const { data: target } = await admin
    .from("profiles")
    .select("id, full_name, roles(key)")
    .eq("id", targetId)
    .single();
  if (!target) back("error=not_found");
  const targetRole = Array.isArray(target.roles) ? target.roles[0] : target.roles;
  if (targetRole?.key === "super_admin" && actor.role_key !== "super_admin") {
    back("error=role");
  }

  await admin.from("profiles").update({ is_active: active }).eq("id", targetId);
  // Also block the auth account so an existing session can't refresh.
  await admin.auth.admin.updateUserById(targetId, {
    ban_duration: active ? "none" : "876000h",
  });

  await admin.from("audit_logs").insert({
    actor_id: actor.id,
    action: active ? "staff.enabled" : "staff.disabled",
    entity_type: "profile",
    entity_id: targetId,
  });

  revalidatePath("/dashboard/staff");
  back(`${active ? "enabled" : "disabled"}=${encodeURIComponent(target.full_name)}`);
}
