"use client";

import {
  LayoutDashboard,
  ListOrdered,
  Menu,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";

export type NavView = "overview" | "ledger" | "customers" | "security";

interface AppSidebarProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  heldCount: number;
  creditCount: number;
  customerCount: number;
  hasGemini: boolean;
  hasPaystack: boolean;
  mobileOpen: boolean;
  onToggleMobile: (open: boolean) => void;
}

export function AppSidebar({
  activeView,
  onSelectView,
  heldCount,
  creditCount,
  customerCount,
  hasGemini,
  hasPaystack,
  mobileOpen,
  onToggleMobile,
}: AppSidebarProps) {
  const navItems: Array<{
    id: NavView;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
    urgent?: boolean;
  }> = [
    {
      id: "overview",
      label: "Desk",
      icon: LayoutDashboard,
    },
    {
      id: "ledger",
      label: "Ledger",
      icon: ListOrdered,
      count: heldCount + creditCount > 0 ? heldCount + creditCount : undefined,
      urgent: heldCount > 0,
    },
    {
      id: "customers",
      label: "Customers",
      icon: Users,
      count: customerCount,
    },
    {
      id: "security",
      label: "Dispatch Gate",
      icon: ShieldCheck,
      count: heldCount > 0 ? heldCount : undefined,
      urgent: heldCount > 0,
    },
  ];

  function handleSelect(view: NavView) {
    onSelectView(view);
    onToggleMobile(false);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-surface border-r border-line px-4 py-6">
      <div className="space-y-8">
        {/* Wordmark */}
        <div className="flex items-center justify-between gap-2 px-2">
          <div className="flex items-center gap-3 min-w-0">
            <div
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-[6px] bg-surface-ink text-on-ink font-display text-lg font-bold border-b-2 border-accent"
            >
              P
            </div>
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-ink truncate leading-tight">
                PadiBooks
              </p>
              <p className="text-xs text-ink-muted truncate">
                Lagos Wholesale NGN
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleMobile(false)}
            className="lg:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[6px] text-ink-muted hover:bg-surface-muted hover:text-ink"
            aria-label="Close navigation menu"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation without uppercase eyebrows */}
        <nav aria-label="Workspace navigation">
          <ul className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    aria-current={active ? "page" : undefined}
                    className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-[6px] px-3 py-2 text-sm ${
                      active
                        ? "bg-surface-muted text-ink font-semibold"
                        : "text-ink-muted hover:bg-bg hover:text-ink"
                    }`}
                  >
                    <span className="flex items-center gap-3 truncate">
                      <Icon
                        className={`size-4 shrink-0 ${
                          active ? "text-ink" : "text-ink-muted"
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.count !== undefined && (
                      <span
                        className={`rounded-[4px] px-2 py-0.5 text-xs font-semibold tabular-nums ${
                          item.urgent
                            ? "bg-danger-soft text-danger"
                            : "bg-bg text-ink-muted"
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      {/* Engine Status */}
      <dl className="rounded-[8px] bg-bg p-4 space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-ink-muted">Signature gate</dt>
          <dd className="font-semibold text-accent">HMAC-SHA512</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-ink-muted">Voice parser</dt>
          <dd className="font-semibold text-ink">
            {hasGemini ? "Gemini 3 Flash" : "Pidgin rules"}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-ink-muted">Paystack mode</dt>
          <dd className="font-semibold text-ink">
            {hasPaystack ? "Live test" : "Signed demo"}
          </dd>
        </div>
      </dl>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[236px] shrink-0 h-dvh sticky top-0">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="w-72 max-w-[84vw] h-dvh">{sidebarContent}</div>
          <button
            type="button"
            onClick={() => onToggleMobile(false)}
            className="flex-1 bg-surface-ink/40"
            aria-label="Dismiss navigation overlay"
          />
        </div>
      )}
    </>
  );
}

export function MobileNavTrigger({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="lg:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[6px] border border-line-strong bg-surface text-ink hover:bg-surface-muted"
      aria-label="Open navigation menu"
    >
      <Menu className="size-5" aria-hidden="true" />
    </button>
  );
}
