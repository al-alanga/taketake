"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/admin", label: "Visão geral", mark: "⌂" },
  { href: "/admin/estabelecimentos", label: "Estabelecimentos", mark: "01" },
  { href: "/admin/planos", label: "Planos", mark: "02" },
  { href: "/admin/subscricoes", label: "Subscrições", mark: "03" },
  { href: "/admin/billing", label: "Pagamentos", mark: "04" },
  { href: "/admin/auditoria", label: "Auditoria", mark: "05" },
];

export default function PlatformAdminModuleNav() {
  const pathname = usePathname();
  return <nav className="platform-admin-module-nav" aria-label="Navegação do Super Admin">
    <span className="platform-admin-module-nav-label">SUPER ADMIN</span>
    {links.map((item) => <Link key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined} className={pathname === item.href ? "is-active" : undefined}><span>{item.mark}</span>{item.label}</Link>)}
  </nav>;
}
