"use client";

import { useFormStatus } from "react-dom";
import { updateOrderStatus } from "./actions";
import { ORDER_STATUS_LABELS } from "@/lib/order-workflow";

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
  returnPage: number;
  returnFilter: string;
  returnQuery: string;
};

function TransitionButton({ status }: { status: string }) {
  const { pending } = useFormStatus();
  return <button className={status === "cancelled" ? "btn btn-secondary" : "btn btn-primary"} type="submit" disabled={pending}>{pending ? "A actualizar…" : (status === "accepted" ? labels[status] : status === "preparing" ? labels[status] : status === "ready" ? labels[status] : status === "completed" ? labels[status] : status === "cancelled" ? labels[status] : ORDER_STATUS_LABELS[status]) ?? status}</button>;
}

export default function OrderTransitionActions({ orderId, tenantId, allowedStatuses, returnPage, returnFilter, returnQuery }: Props) {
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
          <input type="hidden" name="returnPage" value={returnPage} />
          <input type="hidden" name="returnFilter" value={returnFilter} />
          <input type="hidden" name="returnQuery" value={returnQuery} />
          <input type="hidden" name="nextStatus" value={status} />
          <TransitionButton status={status} />
        </form>
      ))}
    </div>
  );
}
