"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "./Icon";
import { RoleSwitch } from "./RoleSwitch";
import { logout } from "@/lib/actions";

export type NavItem = { href: string; label: string; icon: IconName; badge?: number };
export type NavGroup = { title: string; items: NavItem[] };

const COLLAPSE_KEY = "se_nav_collapsed";
const CLOSED_KEY = "se_nav_closed_groups";

/** Small spinner shown on the link while its page is loading. */
function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="spin" aria-hidden="true" /> : null;
}

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

/** The menu is built on the server from the active role's permissions and the departments' modules. */
export function Sidebar({
  groups,
  userName,
  roleLabel,
  subtitle,
  roles,
  activeRole,
}: {
  groups: NavGroup[];
  userName: string;
  roleLabel: string;
  subtitle: string;
  roles: { id: string; label: string }[];
  activeRole: string;
}) {
  const path = usePathname();
  // Highlight the clicked item right away, before the new page arrives
  const [clicked, setClicked] = useState<string | null>(null);
  useEffect(() => setClicked(null), [path]);
  const current = clicked ?? path;
  // The longest matching link wins, so /settings/roles lights "Roles", not also "Departments"
  const all = groups.flatMap((g) => g.items.map((i) => i.href));
  const match = (href: string) => (href === "/" ? current === "/" : current === href || current.startsWith(href + "/"));
  const best = all.filter(match).sort((a, b) => b.length - a.length)[0];

  // Collapsed (icons only) is remembered on this device
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1"), []);
  const toggle = () =>
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      return !c;
    });

  // Sections open and close like dropdowns (remembered on this device); the one with the current page stays open
  const [closed, setClosed] = useState<string[]>([]);
  useEffect(() => {
    try {
      setClosed(JSON.parse(localStorage.getItem(CLOSED_KEY) ?? "[]"));
    } catch {
      setClosed([]);
    }
  }, []);
  const toggleGroup = (title: string) =>
    setClosed((c) => {
      const next = c.includes(title) ? c.filter((t) => t !== title) : [...c, title];
      localStorage.setItem(CLOSED_KEY, JSON.stringify(next));
      return next;
    });

  const navLink = (it: NavItem) => {
    const on = it.href === best;
    return (
      <Link
        key={it.href}
        href={it.href}
        className={on ? "nav-item on" : "nav-item"}
        aria-current={on ? "page" : undefined}
        title={collapsed ? it.label : undefined}
        onClick={() => setClicked(it.href)}
      >
        <span className="nav-ico">
          <Icon name={it.icon} />
        </span>
        <span className="nav-label">{it.label}</span>
        {!!it.badge && (
          <span className="nav-badge" aria-label={`${it.badge} waiting`}>
            {it.badge > 99 ? "99+" : it.badge}
          </span>
        )}
        <Pending />
      </Link>
    );
  };

  return (
    <nav className={collapsed ? "nav collapsed" : "nav"} aria-label="Main">
      <div className="brand">
        <div className="logo">SE</div>
        <div className="brand-text">
          <div className="brand-name">Staff Evaluate</div>
          <div className="brand-sub">{subtitle}</div>
        </div>
        <button type="button" className="nav-toggle" onClick={toggle} aria-label={collapsed ? "Expand menu" : "Collapse menu"} title={collapsed ? "Expand menu" : "Collapse menu"}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={collapsed ? "M9 6l6 6-6 6" : "M15 6l-6 6 6 6"} />
          </svg>
        </button>
      </div>

      {!collapsed && <RoleSwitch roles={roles} active={activeRole} />}

      <div className="nav-groups">
        {groups.map((g) => {
          const hasCurrent = g.items.some((i) => i.href === best);
          const open = collapsed || hasCurrent || !closed.includes(g.title);
          const badge = g.items.reduce((a, i) => a + (i.badge ?? 0), 0);
          const id = `nav-${g.title.replace(/\W+/g, "-").toLowerCase()}`;
          return (
            <div key={g.title} className={open ? "nav-group open" : "nav-group"}>
              <button
                type="button"
                className="section"
                aria-expanded={open}
                aria-controls={id}
                disabled={collapsed || hasCurrent}
                title={hasCurrent ? "This section has the page you are on" : open ? `Close ${g.title}` : `Open ${g.title}`}
                onClick={() => toggleGroup(g.title)}
              >
                <span className="section-title">{g.title}</span>
                {!open && badge > 0 && <span className="nav-badge sm">{badge}</span>}
                <svg className="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>
              <div id={id} className="nav-group-items" hidden={!open}>
                {g.items.map(navLink)}
              </div>
            </div>
          );
        })}
      </div>

      <div className="me">
        <span className="me-av" aria-hidden="true">
          {initials(userName)}
        </span>
        <div className="me-text">
          <div className="me-name">{userName}</div>
          <div className="me-role">{roleLabel}</div>
        </div>
        <form action={logout}>
          <button type="submit" className="me-out" title="Sign out" aria-label="Sign out">
            <Icon name="logout" />
          </button>
        </form>
      </div>
    </nav>
  );
}
