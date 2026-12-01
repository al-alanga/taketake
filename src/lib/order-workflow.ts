/** Canonical order workflow rules shared by server actions and operations views. */
export const ORDER_TRANSITIONS: Readonly<Record<string, readonly string[]>> = {
  received: ["accepted", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["completed", "cancelled"],
};

export const KITCHEN_ACTIVE_STATUSES = ["accepted", "preparing", "ready"] as const;
export const KITCHEN_TARGET_STATUSES = ["preparing", "ready"] as const;

export function canTransitionOrder(currentStatus: string, nextStatus: string): boolean {
  return ORDER_TRANSITIONS[currentStatus]?.includes(nextStatus) ?? false;
}

export function canKitchenTransition(nextStatus: string): boolean {
  return (KITCHEN_TARGET_STATUSES as readonly string[]).includes(nextStatus);
}
