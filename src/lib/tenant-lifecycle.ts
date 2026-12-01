import { createClient } from "@/lib/supabase/server";

export const OPERATIONAL_TENANT_STATUSES = ["trial", "active"] as const;
const operationalStatuses: ReadonlySet<string> = new Set(OPERATIONAL_TENANT_STATUSES);

export function isTenantOperationalStatus(status: unknown): status is (typeof OPERATIONAL_TENANT_STATUSES)[number] {
  return typeof status === "string" && operationalStatuses.has(status);
}

/** Fail closed: only trial/active tenants may use operational workflows. */
export async function isTenantOperational(tenantId: string): Promise<boolean> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)) return false;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("tenants")
      .select("status")
      .eq("id", tenantId)
      .maybeSingle();

    return !error && !!data && isTenantOperationalStatus(data.status);
  } catch {
    // Network/client failures must never grant operational access.
    return false;
  }
}

export const BILLABLE_TENANT_STATUSES = ["trial", "active", "suspended"] as const;
const billableStatuses: ReadonlySet<string> = new Set(BILLABLE_TENANT_STATUSES);

/** Billing remains available to owners/managers of suspended tenants so they can settle an account. Closed tenants retain history but cannot start new payment flows. */
export function isTenantBillableStatus(status: unknown): status is (typeof BILLABLE_TENANT_STATUSES)[number] {
  return typeof status === "string" && billableStatuses.has(status);
}

export async function isTenantBillable(tenantId: string): Promise<boolean> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)) return false;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("tenants").select("status").eq("id", tenantId).maybeSingle();
    return !error && !!data && isTenantBillableStatus(data.status);
  } catch {
    return false;
  }
}
