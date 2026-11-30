"use client";

import { updateOrderStatus } from "./actions";

const labels: Record<string, string> = {
  accepted: "Aceitar",
  preparing: "Iniciar preparação",
  ready: "Marcar como pronta",
  completed: "Concluir",
  cancelled: "Cancelar",
};

type Props = {
  orderId: string;
  tenantId: string;
  allowedStatuses: string[];
};

export default function OrderTransitionActions({ orderId, tenantId, allowedStatuses }: Props) {
  return (
    <div className="operations-actions">
      {allowedStatuses.map((status) => (
        <form
          action={updateOrderStatus}
          key={status}
          onSubmit={(event) => {
            if (status === "cancelled" && !window.confirm("Tem a certeza de que pretende cancelar esta encomenda? Esta acção altera o estado do pedido.")) {
              event.preventDefault();
            }
          }}
        >
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="tenantId" value={tenantId} />
          <input type="hidden" name="nextStatus" value={status} />
          <button className={status === "cancelled" ? "btn btn-secondary" : "btn btn-primary"} type="submit">
            {labels[status] ?? status}
          </button>
        </form>
      ))}
    </div>
  );
}
