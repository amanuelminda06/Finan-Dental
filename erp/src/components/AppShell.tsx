'use client';

import { TenantLink as Link } from '@/components/tenant-navigation';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { signOut } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import type { Role } from '@prisma/client';
import SiteLogo from '@/components/SiteLogo';
import LocaleSwitcher from '@/components/LocaleSwitcher';
import GlobalSearch from '@/components/GlobalSearch';
import NavModule from '@/components/NavModule';
import { NAV_MODULES, type NavModule as NavModuleDef } from '@/modules/nav';

type Props = {
  user: { name: string; email: string; role: Role };
  loginUrl: string;
  /** Messages due now or overdue → shown as a badge on /messages. */
  messageCount?: number;
  trialBanner?: boolean;
  trialBannerText?: string;
  /** Tenant-owned identity passed down from the server layout. */
  shortName?: string;
  logoUrl?: string | null;
  children: React.ReactNode;
};

export default function AppShell({
  user,
  loginUrl,
  messageCount = 0,
  trialBanner = false,
  trialBannerText = 'Trial / Demo data',
  shortName = 'Clinic',
  logoUrl = null,
  children,
}: Props) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
        setMenuOpen(false);
        setSearchOpen(false);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const modules = NAV_MODULES.map((module) => ({
    ...module,
    items: module.items
      .filter((item) => item.roles.includes(user.role))
      .map((item) => (item.href === '/messages' ? { ...item, badge: messageCount } : item)),
  })).filter((module) => module.items.length > 0);

  return (
    <Shell
      user={user}
      loginUrl={loginUrl}
      trialBanner={trialBanner}
      trialBannerText={trialBannerText}
      shortName={shortName}
      logoUrl={logoUrl}
      modules={modules}
      drawerOpen={drawerOpen}
      setDrawerOpen={setDrawerOpen}
      menuOpen={menuOpen}
      setMenuOpen={setMenuOpen}
      searchOpen={searchOpen}
      setSearchOpen={setSearchOpen}
      pathname={pathname}
    >
      {children}
    </Shell>
  );
}

type ShellProps = Props & {
  modules: NavModuleDef[];
  trialBanner: boolean;
  drawerOpen: boolean;
  setDrawerOpen: (fn: (open: boolean) => boolean) => void;
  menuOpen: boolean;
  setMenuOpen: (fn: (open: boolean) => boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (fn: (open: boolean) => boolean) => void;
  pathname: string;
};

function Shell({
  user,
  loginUrl,
  modules,
  trialBanner,
  trialBannerText,
  shortName,
  logoUrl,
  drawerOpen,
  setDrawerOpen,
  menuOpen,
  setMenuOpen,
  searchOpen,
  setSearchOpen,
  pathname,
  children,
}: ShellProps) {
  const tn = useTranslations('nav');
  const tc = useTranslations('common');
  const canSearch = user.role !== 'STAFF';

  const linkClass =
    'block rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600';

  return (
    <div className="min-h-screen">
      {trialBanner ? (
        <div
          role="status"
          className="bg-amber-100 px-4 py-1 text-center text-xs font-semibold text-slate-900"
        >
          {trialBannerText}
        </div>
      ) : null}
      <header className="sticky top-0 z-30 border-b border-accent/30 border-t-4 border-t-brand-500 bg-white">
        <div className="flex h-14 items-center gap-2 px-3 sm:gap-3 sm:px-4">
          <button
            type="button"
            className="btn-secondary md:hidden"
            aria-expanded={drawerOpen}
            aria-label={tn('menu')}
            onClick={() => {
              setSearchOpen(() => false);
              setDrawerOpen((open) => !open);
            }}
          >
            ☰
          </button>

          <Link
            href="/dashboard"
            className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-900"
          >
            <SiteLogo
              height={56}
              heightClassName="h-9 w-9 sm:h-12 sm:w-12"
              className="rounded-md"
              src={logoUrl}
              alt={shortName}
              label={shortName}
            />
          </Link>

          {canSearch ? (
            <div className="ml-2 hidden sm:block">
              <GlobalSearch />
            </div>
          ) : null}

          <div className="ml-auto flex items-center gap-1.5 sm:gap-3">
            {canSearch ? (
              <button
                type="button"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 sm:hidden"
                aria-expanded={searchOpen}
                aria-label={tc('search')}
                onClick={() => {
                  setDrawerOpen(() => false);
                  setMenuOpen(() => false);
                  setSearchOpen((open) => !open);
                }}
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
                  <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="2" />
                  <path
                    d="m16 16 4 4"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            ) : null}
            <LocaleSwitcher />

            <div className="relative">
              <button
                type="button"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-1.5 text-left hover:bg-slate-50"
              >
                <span className="hidden text-xs leading-tight sm:block">
                  <span className="block font-medium text-slate-800">{user.name}</span>
                  <span className="block text-slate-400">
                    {tc(
                      user.role === 'OWNER'
                        ? 'roleOwner'
                        : user.role === 'RECEPTION'
                          ? 'roleReception'
                          : 'roleStaff',
                    )}
                  </span>
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-600">
                  {(user.name || '?').slice(0, 1).toUpperCase()}
                </span>
              </button>

              {menuOpen ? (
                <div className="absolute right-0 top-full mt-1 w-52 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                  <div className="border-b border-slate-100 px-3 py-2">
                    <div className="truncate text-xs font-medium text-slate-800">{user.email}</div>
                  </div>
                  <Link
                    href="/change-password"
                    onClick={() => setMenuOpen(() => false)}
                    className="block px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    {tc('changePassword')}
                  </Link>
                  <button
                    type="button"
                    className="block w-full px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"
                    onClick={() => void signOut({ redirectTo: loginUrl })}
                  >
                    {tc('signOut')}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
        {canSearch && searchOpen ? (
          <div className="border-t border-slate-200 bg-white px-3 py-2 sm:hidden">
            <GlobalSearch className="relative w-full" />
          </div>
        ) : null}
      </header>

      <div className="mx-auto flex w-full max-w-7xl">
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-56 shrink-0 flex-col gap-1 overflow-y-auto border-r border-slate-200 p-3 md:flex">
          {modules.map((module) => (
            <NavModule
              key={module.key}
              module={module}
              pathname={pathname}
              className={linkClass}
              onNavigate={() => {
                setDrawerOpen(() => false);
                setMenuOpen(() => false);
              }}
            />
          ))}
        </aside>

        <main className="min-w-0 flex-1 px-3 py-5 sm:px-4 sm:py-6 md:px-6">{children}</main>
      </div>

      {drawerOpen ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            aria-label={tc('close')}
            className="absolute inset-0 bg-slate-900/40"
            onClick={() => setDrawerOpen(() => false)}
          />
          <nav className="absolute left-0 top-0 flex h-full w-[min(18rem,85vw)] flex-col overflow-y-auto bg-white p-3 pb-8 shadow-xl">
            <div className="mb-3 flex items-center justify-between gap-2 px-2">
              <span className="min-w-0 truncate text-sm font-semibold">{shortName}</span>
              <button
                type="button"
                className="btn-secondary shrink-0"
                onClick={() => setDrawerOpen(() => false)}
              >
                {tc('close')}
              </button>
            </div>
            <div className="flex flex-col gap-1">
              {modules.map((module) => (
                <NavModule
                  key={module.key}
                  module={module}
                  pathname={pathname}
                  className={linkClass}
                  onNavigate={() => {
                    setDrawerOpen(() => false);
                    setMenuOpen(() => false);
                    setSearchOpen(() => false);
                  }}
                />
              ))}
            </div>
            <button
              type="button"
              className="mt-4 block w-full rounded-md px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50"
              onClick={() => void signOut({ redirectTo: loginUrl })}
            >
              {tc('signOut')}
            </button>
          </nav>
        </div>
      ) : null}
    </div>
  );
}
