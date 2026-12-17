"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  ShieldCheck,
  Ticket,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-context";
import ThemeToggle from "@/components/theme-toggle";
import WeatherWidget from "@/components/weather-widget";
import { initials } from "@/lib/format";

export default function SiteHeader() {
  const pathname = usePathname();
  const { user, openAuth, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
    setUserMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen && !userMenuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen, userMenuOpen]);

  const navItems = [
    { href: "/", label: "Discover", active: pathname === "/" || pathname.startsWith("/events/") },
    { href: "/tickets", label: "Tickets", active: pathname.startsWith("/tickets") },
    ...(user ? [{ href: "/saved", label: "Saved", active: pathname.startsWith("/saved") }] : []),
    { href: "/organize", label: "Organize", active: pathname.startsWith("/organize") },
    ...(user?.role === "admin"
      ? [{ href: "/admin", label: "Admin", active: pathname.startsWith("/admin") }]
      : []),
  ];

  function closeMenus() {
    setMobileOpen(false);
    setUserMenuOpen(false);
  }

  async function handleSignOut() {
    closeMenus();
    await signOut();
  }

  function openAuthFromMobile(mode: "signin" | "signup") {
    closeMenus();
    openAuth(mode);
  }

  return (
    <header className="site-header">
      <div className="container header-inner">
        <WeatherWidget />
        <Link href="/" className="brand" aria-label="Entry home" onClick={closeMenus}>
          entry<span className="brand-dot">.</span>
        </Link>

        <nav className="desktop-nav" aria-label="Main navigation">
          {navItems.map((item) => (
            <Link key={item.href} href={item.href} className={`nav-link ${item.active ? "active" : ""}`}>
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          <ThemeToggle />
          {user ? (
            <>
              <Link href="/organize/new" className="btn btn-primary btn-sm header-create">
                <Plus size={16} />
                Create event
              </Link>
              <div className="user-menu-wrap">
                <button
                  type="button"
                  className="avatar-btn"
                  aria-label="Account menu"
                  aria-haspopup="menu"
                  aria-expanded={userMenuOpen}
                  onClick={() => setUserMenuOpen((open) => !open)}
                >
                  <span>{initials(user.name)}</span>
                  <ChevronDown size={14} className={userMenuOpen ? "chevron-up" : ""} />
                </button>
                {userMenuOpen ? (
                  <div className="user-menu" role="menu">
                    <div className="user-menu-head">
                      <span className="avatar avatar-lg">{initials(user.name)}</span>
                      <div>
                        <strong>{user.name}</strong>
                        <span>{user.email}</span>
                      </div>
                    </div>
                    <div className="user-menu-links">
                      <Link href="/tickets" role="menuitem" onClick={closeMenus}>
                        <Ticket size={16} /> My tickets
                      </Link>
                      <Link href="/organize" role="menuitem" onClick={closeMenus}>
                        <LayoutDashboard size={16} /> Organizer studio
                      </Link>
                      <Link href="/organize/new" role="menuitem" onClick={closeMenus}>
                        <Plus size={16} /> Create event
                      </Link>
                      <Link href="/organize/settings" role="menuitem" onClick={closeMenus}>
                        <Settings size={16} /> Organizer settings
                      </Link>
                      {user.role === "admin" ? (
                        <Link href="/admin" role="menuitem" onClick={closeMenus}>
                          <ShieldCheck size={16} /> Admin desk
                        </Link>
                      ) : null}
                    </div>
                    <button type="button" className="user-menu-signout" role="menuitem" onClick={handleSignOut}>
                      <LogOut size={16} /> Sign out
                    </button>
                  </div>
                ) : null}
              </div>
            </>
          ) : (
            <>
              <button type="button" className="signin-link" onClick={() => openAuth("signin")}>
                Sign in
              </button>
              <Link href="/organize" className="btn btn-primary btn-sm header-create">
                Start an event
              </Link>
            </>
          )}

          <button
            type="button"
            className="mobile-menu-btn"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            onClick={() => {
              setMobileOpen((open) => !open);
              setUserMenuOpen(false);
            }}
          >
            {mobileOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </div>

      {mobileOpen || userMenuOpen ? (
        <div
          className="nav-backdrop"
          onClick={closeMenus}
          onMouseDown={closeMenus}
          aria-hidden="true"
        />
      ) : null}

      {mobileOpen ? (
        <div className="mobile-panel" role="dialog" aria-label="Menu">
          <nav className="mobile-nav" aria-label="Mobile navigation">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`mobile-nav-link ${item.active ? "active" : ""}`}
                onClick={closeMenus}
              >
                {item.label}
                {item.active ? <span className="nav-dot" /> : null}
              </Link>
            ))}
          </nav>
          <div className="mobile-panel-actions">
            {user ? (
              <>
                <Link href="/organize/new" className="btn btn-primary btn-block" onClick={closeMenus}>
                  <Plus size={17} /> Create event
                </Link>
                <Link href="/organize/settings" className="btn btn-secondary btn-block" onClick={closeMenus}>
                  <Settings size={16} /> Organizer settings
                </Link>
                <div className="mobile-account">
                  <span className="avatar avatar-lg">{initials(user.name)}</span>
                  <div>
                    <strong>{user.name}</strong>
                    <span>{user.email}</span>
                  </div>
                </div>
                <button type="button" className="btn btn-secondary btn-block" onClick={handleSignOut}>
                  <LogOut size={16} /> Sign out
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn btn-primary btn-block" onClick={() => openAuthFromMobile("signin")}>
                  <Ticket size={17} /> Sign in
                </button>
                <button type="button" className="btn btn-secondary btn-block" onClick={() => openAuthFromMobile("signup")}>
                  <Compass size={17} /> Create an account
                </button>
                <p className="mobile-demo-note">Just looking? Use the demo account from the sign-in window.</p>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
