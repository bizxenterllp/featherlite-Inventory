
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  name: string;
  variant: string;
  colour: string;
  sku: string;
  stock_quantity: number;
  minimum_stock: number;
};

type MovementProduct = {
  name: string;
  sku: string;
  variant: string;
  colour: string;
};

type Movement = {
  id: string;
  product_id: string;
  movement_type: "stock_in" | "stock_out";
  quantity: number;
  previous_stock: number;
  new_stock: number;
  reference: string | null;
  created_at: string;
  products: MovementProduct[] | null;
};

type Dispatch = {
  id: string;
  dispatch_no: string;
  status: string;
  dispatch_date: string;
};

type ChartItem = {
  label: string;
  incoming: number;
  outgoing: number;
};

type NavigationItem = {
  name: string;
  icon: string;
  group: string;
  children?: { name: string; path: string }[];
};

const navigation: NavigationItem[] = [
  { name: "Dashboard", icon: "▦", group: "WORKSPACE" },
  { name: "Products", icon: "▣", group: "WORKSPACE" },
  { name: "Inventory", icon: "▤", group: "WORKSPACE" },
  { name: "Purchases", icon: "↓", group: "OPERATIONS" },
  { name: "Sales & Dispatch", icon: "↗", group: "OPERATIONS" },
  { name: "Suppliers", icon: "♙", group: "OPERATIONS" },
  { name: "Customers", icon: "♧", group: "OPERATIONS" },
  { name: "Reports", icon: "▥", group: "MANAGEMENT" },
  { name: "Invoices", icon: "▧", group: "MANAGEMENT" },
  { name: "Team & Access", icon: "♧", group: "MANAGEMENT" },
  {
    name: "Damage & Replacement",
    icon: "⚠",
    group: "MANAGEMENT",
    children: [
      { name: "Damage Reports", path: "/damage-reports" },
      { name: "Replacement Requests", path: "/replacement-requests" },
      { name: "Damage & Replacement History", path: "/damage-replacement-history" },
    ],
  },
];

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getChartData(
  movements: Movement[],
  period: string,
  currentDate: Date | null
): ChartItem[] {
  if (!currentDate) return [];

  const now = new Date(currentDate);
  const start = new Date(currentDate);

  if (period === "This week") {
    const day = start.getDay();
    start.setDate(start.getDate() - (day === 0 ? 6 : day - 1));
  } else if (period === "This month") {
    start.setDate(1);
  } else {
    start.setDate(start.getDate() - 29);
  }

  start.setHours(0, 0, 0, 0);

  const buckets: ChartItem[] = [];

  if (period === "This week") {
    for (let i = 0; i < 7; i++) {
      const date = new Date(start);
      date.setDate(start.getDate() + i);

      buckets.push({
        label: date.toLocaleDateString("en-IN", {
          weekday: "short",
        }),
        incoming: 0,
        outgoing: 0,
      });
    }
  } else if (period === "This month") {
    const totalWeeks = Math.ceil(now.getDate() / 7);

    for (let i = 0; i < totalWeeks; i++) {
      buckets.push({
        label: `W${i + 1}`,
        incoming: 0,
        outgoing: 0,
      });
    }
  } else {
    for (let i = 0; i < 30; i++) {
      const date = new Date(start);
      date.setDate(start.getDate() + i);

      buckets.push({
        label: date.getDate().toString(),
        incoming: 0,
        outgoing: 0,
      });
    }
  }

  movements.forEach((movement) => {
    const date = new Date(movement.created_at);

    if (date < start || date > now) return;

    let index = 0;

    if (period === "This week") {
      index = Math.floor(
        (date.getTime() - start.getTime()) / 86400000
      );
    } else if (period === "This month") {
      index = Math.floor((date.getDate() - 1) / 7);
    } else {
      index = Math.floor(
        (date.getTime() - start.getTime()) / 86400000
      );
    }

    if (!buckets[index]) return;

    if (movement.movement_type === "stock_in") {
      buckets[index].incoming += movement.quantity;
    } else {
      buckets[index].outgoing += movement.quantity;
    }
  });

  return buckets;
}

export default function DashboardPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [activePage, setActivePage] = useState("Dashboard");
  const [showDamageMenu, setShowDamageMenu] = useState(false);
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState("This month");
  const [notice, setNotice] = useState("");
  const [showProfile, setShowProfile] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const [userName, setUserName] = useState("Loading...");
  const [userEmail, setUserEmail] = useState("");
  const [userRole, setUserRole] = useState("");

  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);

  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState("");

  const [currentDate, setCurrentDate] = useState<Date | null>(null);

  const loadProfile = useCallback(async () => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      router.replace("/login");
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("full_name, role, status")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile || profile.status !== "approved") {
      router.replace(
        profile?.status === "rejected" ? "/rejected" : "/pending"
      );
      return;
    }

    setUserEmail(user.email ?? "");
    setUserName(profile.full_name || user.email || "Employee");
    setUserRole(
      profile.role === "admin" ? "Administrator" : "Employee"
    );
  }, [router, supabase]);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setNotice("");

    const [
      productsResult,
      movementsResult,
      dispatchesResult,
    ] = await Promise.all([
      supabase
        .from("products")
        .select(
          "id, name, variant, colour, sku, stock_quantity, minimum_stock"
        )
        .order("name"),

      supabase
        .from("stock_movements")
        .select(
          "id, product_id, movement_type, quantity, previous_stock, new_stock, reference, created_at, products(name, sku, variant, colour)"
        )
        .order("created_at", { ascending: false })
        .limit(500),

      supabase
        .from("dispatches")
        .select("id, dispatch_no, status, dispatch_date")
        .order("created_at", { ascending: false }),
    ]);

    if (productsResult.error) {
      setNotice(
        "Products could not be loaded: " +
          productsResult.error.message
      );
    } else {
      setProducts((productsResult.data ?? []) as Product[]);
    }

    if (movementsResult.error) {
      setNotice(
        "Stock movements could not be loaded: " +
          movementsResult.error.message
      );
    } else {
      setMovements((movementsResult.data ?? []) as Movement[]);
    }

    if (dispatchesResult.error) {
      setNotice(
        "Dispatch information could not be loaded: " +
          dispatchesResult.error.message
      );
    } else {
      setDispatches((dispatchesResult.data ?? []) as Dispatch[]);
    }

    setCurrentDate(new Date());
    setLastUpdated(new Date().toLocaleTimeString("en-IN"));
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProfile();
      void loadDashboardData();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadProfile, loadDashboardData]);

  useEffect(() => {
    const channel = supabase
      .channel("featherlite-dashboard-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        () => void loadDashboardData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "stock_movements" },
        () => void loadDashboardData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "dispatches" },
        () => void loadDashboardData()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, loadDashboardData]);

  // Dashboard calculations.
  const totalVariants = products.length;

  const totalStock = products.reduce(
    (total, product) =>
      total + Number(product.stock_quantity || 0),
    0
  );

  const lowStockProducts = products.filter(
    (product) =>
      Number(product.stock_quantity) <=
      Number(product.minimum_stock ?? 8)
  );

  const pendingDispatches = dispatches.filter(
    (dispatch) => dispatch.status !== "Delivered"
  );

  const notificationCount =
    lowStockProducts.length + pendingDispatches.length;

  const recentNotifications = movements.slice(0, 3);

  const chartData = useMemo(
    () => getChartData(movements, period, currentDate),
    [movements, period, currentDate]
  );

  const chartMaximum = Math.max(
    1,
    ...chartData.map((item) =>
      Math.max(item.incoming, item.outgoing)
    )
  );

  const filteredMovements = useMemo(() => {
    const term = search.toLowerCase().trim();

    if (!term) return movements.slice(0, 10);

    return movements
      .filter((item) => {
        const product = item.products?.[0];

        return [
          product?.name ?? "",
          product?.sku ?? "",
          product?.variant ?? "",
          product?.colour ?? "",
          item.reference ?? "",
          item.movement_type,
        ].some((value) => value.toLowerCase().includes(term));
      })
      .slice(0, 20);
  }, [movements, search]);

  function navigate(name: string) {
    setActivePage(name);
    setNotice("");
    setShowProfile(false);
    setShowNotifications(false);


    const routes: Record<string, string> = {
      Dashboard: "/",
      Products: "/products",
      Inventory: "/inventory",
      Purchases: "/purchases",
      "Sales & Dispatch": "/sales-dispatch",
      Suppliers: "/suppliers",
      Customers: "/customers",
      Reports: "/reports",
      Invoices: "/invoices",
      "Team & Access": "/team",
      "Damage Reports": "/damage-reports",
      "Replacement Requests": "/replacement-requests",
      "Damage & Replacement History": "/damage-replacement-history",
    };

    const route = routes[name];
    

    if (route) {
      router.push(route);
      return;
    }

    setNotice(
      `${name} page is being connected. Please use the available modules for now.`
    );
  }

  function quickAction(action: string) {
    const routes: Record<string, string> = {
      "Add product": "/products",
      "Record purchase": "/purchases",
      "Create customer": "/customers",
      "Stock adjustment": "/inventory",
    };

    const route = routes[action];

    if (route) {
      router.push(route);
    } else {
      setNotice(
        "This action will be available when its module is connected."
      );
    }
  }

  async function handleLogout() {
    setShowProfile(false);

    const { error } = await supabase.auth.signOut();

    if (error) {
      setNotice("Logout failed. Please try again.");
      return;
    }

    router.replace("/login");
    router.refresh();
  }

  const userInitials =
    userName === "Loading..."
      ? "FL"
      : userName
          .split(" ")
          .filter(Boolean)
          .map((part) => part[0])
          .join("")
          .slice(0, 2)
          .toUpperCase();

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="side-brand">
          <div className="side-logo">
            <Image
              src="/images/bizx-logo.png"
              alt="BIZX Logo"
              width={58}
              height={58}
              priority
            />
          </div>
          <div>
            <div className="side-brand-name">BIZX</div>
            <div className="side-brand-sub">Enterprise LLP</div>
          </div>
        </div>

        <div className="workspace-switcher">
          <div className="workspace-icon">FL</div>
          <div className="workspace-copy">
            <strong>Featherlite</strong>
            <span>Product Management</span>
          </div>
          <span className="workspace-chevron">⌄</span>
        </div>

        <nav className="side-nav" aria-label="Main navigation">
          {["WORKSPACE", "OPERATIONS", "MANAGEMENT"].map((group) => (
            <div className="nav-group" key={group}>
              <div className="nav-label">{group}</div>

              {navigation
                .filter((item) => item.group === group)
                .map((item) => {
                  const hasChildren = Boolean(item.children);
                  const isDamageSection = item.name === "Damage & Replacement";
                  const isItemActive =
                    activePage === item.name ||
                    (hasChildren &&
                      item.children?.some((child) => child.name === activePage));

                  return (
                    <div key={item.name}>
                      <button
                        type="button"
                        onClick={() => {
                          if (isDamageSection) {
                            setShowDamageMenu((value) => !value);
                            setShowProfile(false);
                            setShowNotifications(false);
                            return;
                          }
                          navigate(item.name);
                        }}
                        className={`nav-item ${isItemActive ? "active" : ""}`}
                        aria-expanded={isDamageSection ? showDamageMenu : undefined}
                      >
                        <span className="nav-icon">{item.icon}</span>
                        <span>{item.name}</span>
                        {hasChildren && (
                          <span className="ml-auto text-xs">
                            {showDamageMenu ? "⌃" : "⌄"}
                          </span>
                        )}
                      </button>

                      {hasChildren && showDamageMenu && (
                        <div className="ml-8 mt-1 space-y-1 border-l border-gray-200 pl-3">
                          {item.children?.map((child) => (
                            <button
                              type="button"
                              key={child.name}
                              onClick={() => navigate(child.name)}
                              className={`block w-full rounded-lg px-3 py-2 text-left text-sm transition ${
                                activePage === child.name
                                  ? "bg-green-50 font-semibold text-green-800"
                                  : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                              }`}
                            >
                              {child.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-symbol">?</div>
            <strong>Need a hand?</strong>
            <p>Get help with your workspace.</p>
            <button
              type="button"
              onClick={() => setShowHelp(true)}
            >
              Visit help centre ↗
            </button>
          </div>

          <div className="sidebar-user">
            <div className="avatar">{userInitials}</div>
            <div className="sidebar-user-copy">
              <strong>{userName}</strong>
              <span>{userRole}</span>
            </div>
          </div>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>Workspace</span>
            <span className="crumb-slash">/</span>
            <strong>Dashboard</strong>
          </div>

          <div className="topbar-actions">
            <label className="global-search">
              <span>⌕</span>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU or product..."
                aria-label="Search stock movements"
              />
            </label>

            {/* Notification button and dropdown panel */}
            <div className="relative">
              <button
                type="button"
                className="notification-button"
                aria-label="Open notifications"
                aria-expanded={showNotifications}
                onClick={() =>
                  setShowNotifications((value) => !value)
                }
              >
                ♧
                {notificationCount > 0 && <i />}
              </button>

              {showNotifications && (
                <div
                  className="absolute right-0 top-14 z-50 w-90 max-w-[90vw] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
                  role="region"
                  aria-label="Notifications"
                >
                  {/* Notification header */}
                  <div className="flex items-center justify-between border-b border-gray-100 px-4 py-4">
                    <div>
                      <h3 className="font-bold text-gray-900">
                        Notifications
                      </h3>
                      <p className="mt-1 text-xs text-gray-500">
                        Latest workspace updates
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600">
                        {notificationCount} alerts
                      </span>

                      <button
                        type="button"
                        onClick={() => setShowNotifications(false)}
                        className="rounded-lg px-2 py-1 text-xl text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                        aria-label="Close notifications"
                      >
                        ×
                      </button>
                    </div>
                  </div>

                  <div className="max-h-105 overflow-y-auto">
                    {loading ? (
                      <p className="p-6 text-center text-sm text-gray-500">
                        Loading notifications...
                      </p>
                    ) : (
                      <>
                        {/* Low stock alerts */}
                        {lowStockProducts.length > 0 && (
                          <div className="border-b border-gray-100 p-4">
                            <div className="mb-3 flex items-center gap-2">
                              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                                ⚠
                              </span>
                              <div>
                                <strong className="text-sm text-gray-900">
                                  Low Stock Alerts
                                </strong>
                                <p className="text-xs text-gray-500">
                                  {lowStockProducts.length} products need attention
                                </p>
                              </div>
                            </div>

                            <div className="space-y-2">
                              {lowStockProducts.slice(0, 5).map((product) => (
                                <div
                                  key={product.id}
                                  className="rounded-lg bg-amber-50/70 p-3"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <strong className="text-sm text-gray-800">
                                      {product.name}
                                    </strong>
                                    <span className="shrink-0 text-xs font-bold text-amber-700">
                                      {product.stock_quantity} units
                                    </span>
                                  </div>

                                  <p className="mt-1 text-xs text-gray-500">
                                    SKU: {product.sku} · Minimum: {product.minimum_stock}
                                  </p>
                                </div>
                              ))}

                              {lowStockProducts.length > 5 && (
                                <p className="text-xs text-gray-500">
                                  +{lowStockProducts.length - 5} more products
                                </p>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Pending dispatches */}
                        {pendingDispatches.length > 0 && (
                          <div className="border-b border-gray-100 p-4">
                            <div className="mb-3 flex items-center gap-2">
                              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                                ↗
                              </span>
                              <div>
                                <strong className="text-sm text-gray-900">
                                  Pending Dispatches
                                </strong>
                                <p className="text-xs text-gray-500">
                                  {pendingDispatches.length} dispatches not delivered
                                </p>
                              </div>
                            </div>

                            <div className="space-y-2">
                              {pendingDispatches.slice(0, 5).map((dispatch) => (
                                <div
                                  key={dispatch.id}
                                  className="rounded-lg bg-blue-50/70 p-3"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <strong className="text-sm text-gray-800">
                                      {dispatch.dispatch_no}
                                    </strong>
                                    <span className="rounded-full bg-blue-100 px-2 py-1 text-xs font-semibold text-blue-700">
                                      {dispatch.status}
                                    </span>
                                  </div>

                                  <p className="mt-1 text-xs text-gray-500">
                                    Dispatch date: {formatDate(dispatch.dispatch_date)}
                                  </p>
                                </div>
                              ))}

                              {pendingDispatches.length > 5 && (
                                <p className="text-xs text-gray-500">
                                  +{pendingDispatches.length - 5} more dispatches
                                </p>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Recent stock movements */}
                        {recentNotifications.length > 0 && (
                          <div className="p-4">
                            <div className="mb-3 flex items-center gap-2">
                              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-50 text-green-700">
                                ↻
                              </span>
                              <div>
                                <strong className="text-sm text-gray-900">
                                  Recent Stock Updates
                                </strong>
                                <p className="text-xs text-gray-500">
                                  Latest inventory movements
                                </p>
                              </div>
                            </div>

                            <div className="space-y-2">
                              {recentNotifications.map((movement) => {
                                const product = movement.products?.[0];
                                const incoming =
                                  movement.movement_type === "stock_in";

                                return (
                                  <div
                                    key={movement.id}
                                    className="rounded-lg bg-gray-50 p-3"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <strong className="text-sm text-gray-800">
                                        {product?.name ?? "Unknown product"}
                                      </strong>

                                      <span
                                        className={`text-xs font-bold ${
                                          incoming
                                            ? "text-green-700"
                                            : "text-blue-700"
                                        }`}
                                      >
                                        {incoming ? "+" : "-"}
                                        {movement.quantity} units
                                      </span>
                                    </div>

                                    <p className="mt-1 text-xs text-gray-500">
                                      {incoming ? "Stock received" : "Stock dispatched"}
                                      {" · "}
                                      {formatDate(movement.created_at)}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Empty state */}
                        {notificationCount === 0 &&
                          recentNotifications.length === 0 && (
                            <div className="px-5 py-10 text-center">
                              <div className="text-3xl text-green-600">
                                ✓
                              </div>
                              <strong className="mt-3 block text-sm text-gray-800">
                                All caught up!
                              </strong>
                              <p className="mt-1 text-xs text-gray-500">
                                No stock alerts or pending dispatches.
                              </p>
                            </div>
                          )}
                      </>
                    )}
                  </div>

                  {/* Notification footer */}
                  <div className="border-t border-gray-100 bg-gray-50 px-4 py-3">
                    <p className="text-center text-xs text-gray-500">
                      Featherlite Workspace · Live database updates
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Profile menu */}
            <div className="relative">
              <button
                type="button"
                className="top-avatar"
                aria-label="Open profile menu"
                aria-expanded={showProfile}
                onClick={() => setShowProfile((value) => !value)}
              >
                {userInitials}
              </button>

              {showProfile && (
                <>
                  <button
                    type="button"
                    aria-label="Close profile menu"
                    className="fixed inset-0 z-40 cursor-default"
                    onClick={() => setShowProfile(false)}
                  />

                  <div className="absolute right-0 top-12 z-50 w-72 rounded-xl border border-gray-200 bg-white p-4 shadow-xl">
                    <div className="flex items-center gap-3 border-b border-gray-100 pb-4">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#dce9d4] font-bold text-[#294d2d]">
                        {userInitials}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-gray-800">
                          {userName}
                        </p>
                        <p className="break-all text-xs text-gray-500">
                          {userEmail}
                        </p>
                      </div>
                    </div>

                    <div className="py-3">
                      <p className="text-xs text-gray-500">
                        Account role
                      </p>
                      <p className="mt-1 text-sm font-semibold text-green-700">
                        {userRole}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full rounded-lg border border-red-100 px-3 py-2.5 text-left text-sm font-semibold text-red-600 transition hover:bg-red-50"
                    >
                      ↪ Logout
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div>
              <div className="date-eyebrow">
                {currentDate
                  ? currentDate
                      .toLocaleDateString("en-IN", {
                        weekday: "long",
                        day: "2-digit",
                        month: "long",
                        year: "numeric",
                      })
                      .toUpperCase()
                  : "LOADING DATE..."}
              </div>

              <h1>
                Good day, {userRole || "Employee"} <span>✳</span>
              </h1>

              <p>
                Here’s what’s happening with your inventory today.
              </p>

              <p className="text-xs text-gray-500">
                {lastUpdated
                  ? `Last updated at ${lastUpdated}`
                  : "Loading dashboard data..."}
              </p>
            </div>

            <div className="heading-actions">
              <select
                aria-label="Dashboard reporting period"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              >
                <option>This month</option>
                <option>This week</option>
                <option>Last 30 days</option>
              </select>

              <button
                type="button"
                className="primary-button"
                onClick={() => void loadDashboardData()}
                disabled={loading}
              >
                ↻ {loading ? "Refreshing..." : "Refresh data"}
              </button>
            </div>
          </div>

          {notice && (
            <div className="notice-banner" role="status">
              <span>ⓘ &nbsp;{notice}</span>
              <button
                type="button"
                onClick={() => setNotice("")}
                aria-label="Dismiss message"
              >
                ×
              </button>
            </div>
          )}

          <div className="section-caption">BUSINESS OVERVIEW</div>

          <section className="stats-grid">
            <button
              type="button"
              className="stat-card text-left"
              onClick={() => router.push("/products")}
            >
              <div className="stat-top">
                <span>Total product variants</span>
                <span className="stat-icon blue">▣</span>
              </div>
              <div className="stat-value">
                {loading ? "—" : totalVariants.toLocaleString("en-IN")}
              </div>
              <div className="stat-foot">
                <span className="positive">Product catalogue</span>
                <span>View products →</span>
              </div>
              <div className="mini-bars">
                <i /><i /><i /><i /><i /><i />
                <i /><i /><i /><i /><i /><i />
              </div>
            </button>

            <button
              type="button"
              className="stat-card text-left"
              onClick={() => router.push("/inventory")}
            >
              <div className="stat-top">
                <span>Units in stock</span>
                <span className="stat-icon green">▤</span>
              </div>
              <div className="stat-value">
                {loading ? "—" : totalStock.toLocaleString("en-IN")}
              </div>
              <div className="stat-foot">
                <span className="positive">Available units</span>
                <span>View inventory →</span>
              </div>
              <div className="mini-bars green-bars">
                <i /><i /><i /><i /><i /><i />
                <i /><i /><i /><i /><i /><i />
              </div>
            </button>

            <button
              type="button"
              className="stat-card text-left"
              onClick={() => router.push("/inventory")}
            >
              <div className="stat-top">
                <span>Low stock alerts</span>
                <span className="stat-icon amber">⚠</span>
              </div>
              <div className="stat-value">
                {loading
                  ? "—"
                  : lowStockProducts.length.toString().padStart(2, "0")}
              </div>
              <div className="stat-foot">
                <span className="warning-text">At or below minimum</span>
                <span>Review stock →</span>
              </div>
              <div className="mini-bars amber-bars">
                <i /><i /><i /><i /><i /><i />
                <i /><i /><i /><i /><i /><i />
              </div>
            </button>

            <button
              type="button"
              className="stat-card text-left"
              onClick={() =>
                setNotice(
                  pendingDispatches.length
                    ? `There are ${pendingDispatches.length} dispatches not yet delivered. The dispatch management page is being connected.`
                    : "There are no pending dispatches."
                )
              }
            >
              <div className="stat-top">
                <span>Pending dispatches</span>
                <span className="stat-icon purple">↗</span>
              </div>
              <div className="stat-value">
                {loading ? "—" : pendingDispatches.length}
              </div>
              <div className="stat-foot">
                <span className="neutral-text">Not yet delivered</span>
                <span>Dispatch status</span>
              </div>
              <div className="mini-bars purple-bars">
                <i /><i /><i /><i /><i /><i />
                <i /><i /><i /><i /><i /><i />
              </div>
            </button>
          </section>

          <section className="middle-grid">
            <article className="panel-card stock-chart-card">
              <div className="panel-heading">
                <div>
                  <h2>Stock movement</h2>
                  <p>Actual stock received and dispatched</p>
                </div>
                <span className="subtle-pill">Live database data</span>
              </div>

              <div className="chart-legend">
                <span>
                  <i className="legend-dot incoming" />
                  Stock received
                </span>
                <span>
                  <i className="legend-dot outgoing" />
                  Stock dispatched
                </span>
              </div>

              <div className="chart">
                <div className="chart-y-labels">
                  <span>{Math.ceil(chartMaximum)}</span>
                  <span>{Math.ceil(chartMaximum * 0.66)}</span>
                  <span>{Math.ceil(chartMaximum * 0.33)}</span>
                  <span>0</span>
                </div>

                <div className="chart-plot">
                  {[300, 200, 100, 0].map((value) => (
                    <div className="chart-gridline" key={value}>
                      <span />
                    </div>
                  ))}

                  <div className="bar-groups">
                    {chartData.map((item, index) => (
                      <div
                        className="bar-group"
                        key={`${item.label}-${index}`}
                      >
                        <div className="bar-pair">
                          <div
                            className="chart-bar incoming-bar"
                            title={`Received: ${item.incoming}`}
                            style={{
                              height: `${
                                item.incoming === 0
                                  ? 0
                                  : Math.max(
                                      1,
                                      (item.incoming / chartMaximum) * 100
                                    )
                              }%`,
                            }}
                          />
                          <div
                            className="chart-bar outgoing-bar"
                            title={`Dispatched: ${item.outgoing}`}
                            style={{
                              height: `${
                                item.outgoing === 0
                                  ? 0
                                  : Math.max(
                                      1,
                                      (item.outgoing / chartMaximum) * 100
                                    )
                              }%`,
                            }}
                          />
                        </div>
                        <span>{item.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {currentDate && chartData.length > 0 && movements.length === 0 && (
                <p className="mt-3 text-center text-sm text-gray-500">
                  No stock movement records found for this period.
                </p>
              )}
            </article>

            <article className="panel-card quick-actions-card">
              <div className="panel-heading">
                <div>
                  <h2>Quick actions</h2>
                  <p>Common tasks, one click away</p>
                </div>
              </div>

              <div className="quick-action-list">
                <button
                  type="button"
                  onClick={() => quickAction("Add product")}
                >
                  <span className="action-icon action-blue">＋</span>
                  <span>
                    <strong>Add product</strong>
                    <small>Create a product or variant</small>
                  </span>
                  <b>→</b>
                </button>

                <button
                  type="button"
                  onClick={() => quickAction("Record purchase")}
                >
                  <span className="action-icon action-green">↓</span>
                  <span>
                    <strong>Record purchase</strong>
                    <small>Create a purchase order</small>
                  </span>
                  <b>→</b>
                </button>

                <button
                  type="button"
                  onClick={() => quickAction("Create customer")}
                >
                  <span className="action-icon action-purple">♙</span>
                  <span>
                    <strong>Add customer</strong>
                    <small>Register a new customer</small>
                  </span>
                  <b>→</b>
                </button>

                <button
                  type="button"
                  onClick={() => quickAction("Stock adjustment")}
                >
                  <span className="action-icon action-amber">±</span>
                  <span>
                    <strong>Stock movement</strong>
                    <small>Record stock in or stock out</small>
                  </span>
                  <b>→</b>
                </button>
              </div>
            </article>
          </section>

          <section className="bottom-grid">
            <article className="panel-card movements-card">
              <div className="panel-heading">
                <div>
                  <h2>Recent stock movements</h2>
                  <p>Latest inventory activity across your workspace</p>
                </div>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => router.push("/inventory")}
                >
                  View inventory →
                </button>
              </div>

              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>PRODUCT / SKU</th>
                      <th>ACTIVITY</th>
                      <th>DATE</th>
                      <th>QUANTITY</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredMovements.map((item) => {
                      const incoming =
                        item.movement_type === "stock_in";
                      const product = item.products?.[0];

                      return (
                        <tr key={item.id}>
                          <td>
                            <strong>
                              {product?.name ?? "Unknown product"}
                            </strong>
                            <span className="table-sub">
                              {product?.sku ?? "SKU unavailable"}
                              {" · "}
                              {product?.variant ?? ""}
                              {" · "}
                              {product?.colour ?? ""}
                            </span>
                          </td>
                          <td>
                            {incoming
                              ? "Stock received"
                              : "Stock dispatched"}
                          </td>
                          <td>{formatDate(item.created_at)}</td>
                          <td>
                            <strong
                              className={
                                incoming
                                  ? "qty-positive"
                                  : "qty-negative"
                              }
                            >
                              {incoming ? "+" : "-"}
                              {item.quantity}
                            </strong>
                          </td>
                          <td>
                            <span
                              className={`status-pill ${
                                incoming
                                  ? "status-green"
                                  : "status-blue"
                              }`}
                            >
                              {incoming ? "Stock In" : "Stock Out"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredMovements.length === 0 && (
                      <tr>
                        <td colSpan={5} className="empty-row">
                          {loading
                            ? "Loading stock movements..."
                            : "No stock movements found."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </article>

            <article className="panel-card low-stock-card">
              <div className="panel-heading">
                <div>
                  <h2>Low stock alerts</h2>
                  <p>Products at or below minimum stock</p>
                </div>
                <span className="alert-count">
                  {lowStockProducts.length}
                </span>
              </div>

              <div className="low-stock-list">
                {lowStockProducts.slice(0, 8).map((item) => (
                  <div className="low-stock-item" key={item.id}>
                    <div className="product-placeholder">F</div>

                    <div className="low-product-info">
                      <strong>{item.name}</strong>
                      <span>
                        {item.sku} · {item.variant} · {item.colour}
                      </span>
                      <div className="stock-progress">
                        <i
                          style={{
                            width: `${Math.min(
                              100,
                              (item.stock_quantity /
                                Math.max(1, item.minimum_stock)) *
                                100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div
                      className={`stock-number ${
                        item.stock_quantity === 0
                          ? "out-number"
                          : ""
                      }`}
                    >
                      <strong>{item.stock_quantity}</strong>
                      <span>
                        {item.stock_quantity === 0
                          ? "Out of stock"
                          : `Min. ${item.minimum_stock}`}
                      </span>
                    </div>
                  </div>
                ))}

                {lowStockProducts.length === 0 && (
                  <p className="p-4 text-center text-sm text-gray-500">
                    {loading
                      ? "Checking stock levels..."
                      : "No low-stock products. All products are above their minimum level."}
                  </p>
                )}
              </div>

              <button
                type="button"
                className="low-stock-footer"
                onClick={() => router.push("/inventory")}
              >
                Review all stock alerts →
              </button>
            </article>
          </section>

          <footer className="dashboard-footer">
            <span>© 2026 Featherlite · Inventory Workspace</span>
            <span><i /> Inventory Workspace</span>
          </footer>
        </div>
      </section>

      {showHelp && (
        <div className="fixed inset-0 z-100 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">
                Featherlite Help Centre
              </h2>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="rounded-lg px-3 py-1 text-xl text-gray-500 hover:bg-gray-100"
                aria-label="Close help centre"
              >
                ×
              </button>
            </div>

            <p className="mt-2 text-sm text-gray-600">
              Quick guidance for using your inventory workspace.
            </p>

            <div className="mt-5 space-y-3">
              {[
                ["Products", "Create and manage furniture products, variants and SKUs."],
                ["Inventory", "Check available stock and record stock in or stock out."],
                ["Purchases", "Create supplier purchase orders and receive goods."],
                ["Suppliers", "Add and manage supplier information."],
                ["Customers", "Maintain customer contact and address details."],
                ["Invoices", "Create, review and finalize GST Tax Invoices and Proforma Invoices."],
                ["Team & Access", "Manage employee accounts and approval status."],
              ].map(([title, description]) => (
                <div
                  key={title}
                  className="rounded-xl border border-gray-100 p-3"
                >
                  <strong className="text-sm text-gray-900">
                    {title}
                  </strong>
                  <p className="mt-1 text-sm text-gray-600">
                    {description}
                  </p>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowHelp(false);
                router.push("/inventory");
              }}
              className="mt-5 w-full rounded-xl bg-[#294d2d] px-4 py-3 font-semibold text-white hover:bg-[#203e24]"
            >
              Open Inventory
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
