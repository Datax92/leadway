"use client";

import { useState, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Menu, X, Home, Briefcase, LogOut, Target, Users, DollarSign,
  Activity, Search, ChevronDown, Wallet, Bell, Mail, Power,
  Settings, ChevronsLeft, ChevronsRight,
  ListChecks, PlusCircle, CheckCircle2, IdCard, SlidersHorizontal,
  Handshake, Receipt, FileBarChart, Users2, Building2, TrendingUp,
  PiggyBank, ReceiptText, Wallet2, Clock, BarChart3, Megaphone
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { NotificationsPanel } from "./NotificationsPanel";
import Link from "next/link";
import { BrandLogo } from "./BrandLogo";
import CursorGrid from "./effects/CursorGrid";

export function GlobalLayout({ children }: { children: React.ReactNode }) {
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [isCollapsed, setCollapsed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const [topbarSearch, setTopbarSearch] = useState("");
  const profileRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const { user, role, logout, getIdToken } = useAuth();
  const router = useRouter();

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  // Close sidebar on route change (skip the no-op set when already closed,
  // so this doesn't fire a synchronous setState on every render pass).
  useEffect(() => {
    setSidebarOpen((open) => (open ? false : open));
  }, [pathname]);

  if (!user) return <>{children}</>;

  const handleLogout = async () => {
    await logout();
    router.replace("/");
  };

  const menuItems = role === "admin"
    ? [
      { title: "Dashboard", icon: Home, path: "/home" },
      {
        title: "Lead Management", icon: Target,
        subItems: [
          // Active / New / Closed are filter chips inside this one workspace now.
          { title: "Leads", path: "/admin/leads", icon: ListChecks },
          { title: "Campaigns", path: "/admin/leads/campaigns", icon: Megaphone }
        ]
      },
      {
        title: "Employee Hub", icon: Users,
        subItems: [
          { title: "Directory", path: "/admin/employees/directory", icon: IdCard },
          { title: "Priority Settings", path: "/admin/employees/priority", icon: SlidersHorizontal }
        ]
      },
      {
        title: "Financials", icon: DollarSign,
        subItems: [
          { title: "Closed Deals", path: "/admin/financials/deals", icon: Handshake },
          { title: "Office Expenses", path: "/admin/financials/expenses", icon: Receipt },
          { title: "Reports", path: "/admin/financials/reports", icon: FileBarChart }
        ]
      },
      {
        title: "Accounts", icon: Wallet,
        subItems: [
          { title: "Committee", path: "/admin/accounts/committee", icon: Users2 },
          { title: "Office Expenses", path: "/admin/accounts/office-expenses", icon: Building2 },
          { title: "Investment", path: "/admin/accounts/investment", icon: TrendingUp },
          { title: "Capital Investments", path: "/admin/accounts/capital-investments", icon: PiggyBank },
          { title: "Receivable", path: "/admin/accounts/receivable", icon: ReceiptText },
          { title: "Income Sheet", path: "/admin/accounts/income-sheet", icon: BarChart3 },
          { title: "Personal Expense", path: "/admin/accounts/personal-expense", icon: Wallet2 }
        ]
      },
      { title: "Search", icon: Search, path: "/admin/search" },
      { title: "Settings", icon: Settings, path: "/admin/settings" }
    ]
    : role === "employee"
      ? [
        { title: "Dashboard", icon: Home, path: "/home" },
        {
          title: "My Workspace", icon: Briefcase,
          subItems: [
            { title: "Active Leads", path: "/employee/workspace/active", icon: ListChecks },
            { title: "Closed Leads", path: "/employee/workspace/closed", icon: CheckCircle2 },
            { title: "Pending Follow-ups", path: "/employee/workspace/pending", icon: Clock }
          ]
        },
        {
          title: "Performance", icon: Activity,
          subItems: [
            { title: "My Stats", path: "/employee/performance/stats", icon: BarChart3 }
          ]
        }
      ]
      : [];

  const userName = user.email?.split('@')[0] || "User";
  const userInitial = userName.charAt(0).toUpperCase();

  return (
    <div className="flex h-screen bg-[#e9f1f0] overflow-hidden text-[#2b3a39]">
      {pathname === "/home" && <CursorGrid />}

      {/* Sidebar overlay (mobile only) */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-xs transition-opacity md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 border-r border-slate-100 bg-white shadow-xl md:shadow-none transform transition-all duration-300 ease-in-out md:relative md:translate-x-0 overflow-y-auto overflow-x-hidden custom-scrollbar flex flex-col justify-between ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"
          } ${isCollapsed ? "md:w-20 w-64" : "w-64"}`}
      >
        <div>
          {/* Logo Area */}
          <div className={`flex h-18 items-center border-b border-slate-100/80 bg-white ${isCollapsed ? "justify-center px-3" : "justify-between px-6"}`}>
            <Link href="/home" className="shrink-0" aria-label="Go to dashboard">
              <BrandLogo compact={isCollapsed} className="scale-95 origin-left" />
            </Link>
            <button onClick={() => setSidebarOpen(false)} className="text-slate-400 hover:text-slate-700 md:hidden p-1">
              <X size={20} />
            </button>
          </div>

          {/* Navigation Items */}
          <nav className="p-4 space-y-1.5">
            {menuItems.map((item, idx) => {
              if (item.path && !item.subItems) {
                const isActive = pathname === item.path;
                return (
                  <Link
                    key={idx}
                    href={item.path}
                    title={isCollapsed ? item.title : undefined}
                    className={`flex items-center rounded-xl text-sm font-medium transition-all ${isCollapsed ? "justify-center px-0 py-2.5" : "justify-between px-3.5 py-2.5"
                      } ${isActive
                        ? "bg-emerald-50 text-emerald-700 font-semibold"
                        : "text-slate-600 hover:text-emerald-600 hover:bg-emerald-50/40"
                      }`}
                  >
                    <div className={`flex items-center ${isCollapsed ? "" : "gap-3"}`}>
                      {item.icon && (
                        <item.icon
                          size={18}
                          className={isActive ? "text-emerald-600" : "text-slate-400 group-hover:text-emerald-600"}
                        />
                      )}
                      {!isCollapsed && <span>{item.title}</span>}
                    </div>
                    {!isCollapsed && isActive && (
                      <span className="w-1.5 h-5 rounded-full bg-emerald-500" />
                    )}
                  </Link>
                );
              } else if (item.subItems) {
                // Most specific match wins. "/admin/leads" is a prefix of
                // "/admin/leads/campaigns", so a plain startsWith would light
                // up both rows at once.
                const matching = item.subItems.filter(
                  (sub) => pathname === sub.path || pathname.startsWith(sub.path + '/')
                );
                const bestPath = matching.reduce(
                  (best, sub) => (sub.path.length > best.length ? sub.path : best),
                  ""
                );
                const hasActiveSubItem = matching.length > 0;
                const isExpanded = !isCollapsed && (expandedCategory === item.title || (expandedCategory === null && hasActiveSubItem));

                return (
                  <div key={idx} className="space-y-1">
                    <button
                      onClick={() => {
                        if (isCollapsed) {
                          setCollapsed(false);
                          setExpandedCategory(item.title);
                          return;
                        }
                        setExpandedCategory(isExpanded ? "" : item.title);
                      }}
                      title={isCollapsed ? item.title : undefined}
                      className={`w-full flex items-center rounded-xl text-sm font-medium transition-all ${isCollapsed ? "justify-center px-0 py-2.5" : "justify-between px-3.5 py-2.5"
                        } ${hasActiveSubItem
                          ? "text-emerald-700 font-semibold bg-emerald-50/50"
                          : "text-slate-600 hover:text-emerald-600 hover:bg-slate-50"
                        }`}
                    >
                      <div className={`flex items-center ${isCollapsed ? "" : "gap-3"}`}>
                        {item.icon && (
                          <item.icon
                            size={18}
                            className={hasActiveSubItem ? "text-emerald-600" : "text-slate-400"}
                          />
                        )}
                        {!isCollapsed && <span>{item.title}</span>}
                      </div>
                      {!isCollapsed && (
                        <ChevronDown
                          size={15}
                          className={`text-slate-400 transition-transform duration-200 ${isExpanded ? "rotate-180 text-emerald-600" : ""}`}
                        />
                      )}
                    </button>

                    {!isCollapsed && (
                      <div
                        className={`grid transition-all duration-200 ease-in-out overflow-hidden ${isExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                          }`}
                      >
                        <div className="min-h-0 flex flex-col space-y-1 ml-6 pl-3 py-1 border-l border-slate-100">
                          {item.subItems.map((sub, subIdx) => {
                            const isSubActive = sub.path === bestPath;
                            return (
                              <Link
                                key={subIdx}
                                href={sub.path}
                                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${isSubActive
                                  ? "text-emerald-700 font-semibold bg-emerald-50"
                                  : "text-slate-500 hover:text-emerald-600 hover:bg-emerald-50/30"
                                  }`}
                              >
                                {sub.icon && (
                                  <sub.icon
                                    size={14}
                                    className={isSubActive ? "text-emerald-600" : "text-slate-400"}
                                  />
                                )}
                                <span>{sub.title}</span>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              }
              return null;
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-slate-100 bg-white space-y-1">
          <button
            onClick={handleLogout}
            title={isCollapsed ? "Sign out" : undefined}
            className={`w-full flex items-center rounded-xl text-xs font-semibold text-rose-500 transition-colors hover:bg-rose-50 ${isCollapsed ? "justify-center px-0 py-2.5" : "gap-3 px-3.5 py-2.5"
              }`}
          >
            <LogOut size={16} />
            {!isCollapsed && "Sign out"}
          </button>

          <button
            onClick={() => setCollapsed((c) => !c)}
            title={isCollapsed ? "Show sidebar" : undefined}
            className={`w-full hidden md:flex items-center rounded-xl text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 ${isCollapsed ? "justify-center px-0 py-2.5" : "gap-3 px-3.5 py-2.5"
              }`}
          >
            {isCollapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
            {!isCollapsed && "Hide"}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Navbar */}
        <header className="relative flex h-18 shrink-0 items-center justify-between border-b border-slate-100/90 bg-white px-6 md:px-8 z-20">
          <div className="flex items-center gap-4 flex-1">
            <button
              onClick={() => setSidebarOpen(true)}
              className="p-2 -ml-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-50 transition-colors md:hidden"
            >
              <Menu size={22} />
            </button>

            {/* Search Bar — jumps to the global lead/customer search (admin only) */}
            {role === "admin" && (
              <form
                className="relative max-w-xs w-full hidden sm:flex items-center"
                onSubmit={(e) => {
                  e.preventDefault();
                  const value = topbarSearch.trim();
                  router.push(value ? `/admin/search?q=${encodeURIComponent(value)}` : "/admin/search");
                }}
              >
                <Search className="pointer-events-none absolute left-3.5 text-slate-400" size={16} />
                <input
                  type="text"
                  value={topbarSearch}
                  onChange={(e) => setTopbarSearch(e.target.value)}
                  placeholder="Search leads or customers..."
                  className="w-full pl-9 pr-4 py-2 text-xs rounded-full border border-slate-200/80 bg-slate-50/50 text-slate-700 placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 transition-all"
                />
              </form>
            )}
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <NotificationsPanel getIdToken={getIdToken} uid={user.uid} role={role ?? undefined} />

            {/* Profile Dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                onClick={() => setProfileOpen(!profileOpen)}
                className="flex items-center gap-2.5 p-1 rounded-full hover:bg-slate-50 transition-colors"
                aria-label="User Profile"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-tr from-[#0b7e5e] to-[#15c58a] text-white font-bold text-xs shadow-sm">
                  {userInitial}
                </div>
                <span className="text-xs font-semibold text-slate-700 hidden sm:inline-block capitalize">
                  {userName}
                </span>
                <ChevronDown size={14} className="text-slate-400 hidden sm:inline-block" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-2xl border border-slate-100 bg-white shadow-xl py-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-4 py-2.5 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-900 truncate">{user.email}</p>
                    <p className="text-[11px] text-slate-400 capitalize">{role}</p>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-4 py-2 text-xs font-medium text-rose-500 hover:bg-rose-50 transition-colors text-left"
                  >
                    <LogOut size={14} />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto relative z-10 p-6 md:p-8 custom-scrollbar">
          <div key={pathname} className="animate-page-transition min-h-full">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}