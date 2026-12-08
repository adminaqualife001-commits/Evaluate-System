"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/me", label: "My score" },
  { href: "/report", label: "Daily report" },
  { href: "/reference", label: "Document & Video" },
];

/** Daily report shows only when the staff member's department uses daily reports (Setup → Departments). */
export function StaffNav({ showReport = true, showScore = true, showSource = true }: { showReport?: boolean; showScore?: boolean; showSource?: boolean }) {
  const path = usePathname();
  return (
    <nav className="staff-nav" aria-label="Staff">
      {LINKS.filter((l) => (showReport || l.href !== "/report") && (showScore || l.href !== "/me") && (showSource || l.href !== "/reference")).map((l) => (
        <Link key={l.href} href={l.href} className={path.startsWith(l.href) ? "on" : undefined}>
          {l.href === "/reference" && <span className="nav-src">Source ·</span>}
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
