"use client";

import { useFormStatus } from "react-dom";

type Props = { value: "preparing" | "ready"; children: string };

export default function KitchenTransitionButton({ value, children }: Props) {
  const { pending } = useFormStatus();
  return (
    <button className="btn btn-primary" name="nextStatus" value={value} disabled={pending}>
      {pending ? "A actualizar…" : children}
    </button>
  );
}
