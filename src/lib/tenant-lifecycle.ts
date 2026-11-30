import { createClient } from "@/lib/supabase/server";

const operationalStatuses = new Set(["trial", "active"]);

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

    return !error && !!data && operationalStatuses.has(data.status);
  } catch {
    // Network/client failures must never grant operational access.
    return false;
  }
}
