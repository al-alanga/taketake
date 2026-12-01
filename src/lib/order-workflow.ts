/** Canonical order workflow rules shared by server actions and operations views. */
export const ORDER_TRANSITIONS: Readonly<Record<string, readonly string[]>> = {
  received: ["accepted", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["completed", "cancelled"],
};

export const ORDER_STATUS_LABELS: Readonly<Record<string, string>> = {
  received: "Recebida",
  accepted: "Aceite",
  preparing: "Em preparação",
  ready: "Pronta",
  completed: "Concluída",
  cancelled: "Cancelada",
};

export const KITCHEN_ACTIVE_STATUSES = ["accepted", "preparing", "ready"] as const;
export const KITCHEN_TARGET_STATUSES = ["preparing", "ready"] as const;
export const KITCHEN_ACTIONS: Readonly<Record<string, { nextStatus: "preparing" | "ready"; label: string }>> = {
  accepted: { nextStatus: "preparing", label: "Iniciar preparação" },
  preparing: { nextStatus: "ready", label: "Marcar pronta" },
};

export function canTransitionOrder(currentStatus: string, nextStatus: string): boolean {
  return ORDER_TRANSITIONS[currentStatus]?.includes(nextStatus) ?? false;
}

export function canKitchenTransition(nextStatus: string): boolean {
  return (KITCHEN_TARGET_STATUSES as readonly string[]).includes(nextStatus);
}
