
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type ReportTab = "stock" | "purchases" | "sales" | "dispatches" | "movements";
type PeriodType = "monthly" | "quarterly" | "half-yearly" | "yearly" | "custom";

type Product = {
  id: string;
  name: string;
  variant: string;
  colour: string;
  sku: string;
  stock_quantity: number;
  minimum_stock?: number | null;
};

type ProductInfo = {
  name: string;
  variant: string;
  sku: string;
} | null;

type Purchase = {
  id: string;
  order_no: string;
  supplier_name: string;
  order_date: string;
  quantity: number;
  received_quantity: number;
  status: string;
  products: ProductInfo | ProductInfo[];
};

type SalesItem = {
  quantity: number;
  dispatched_quantity: number;
  products: ProductInfo | ProductInfo[];
};

type SalesOrder = {
  id: string;
  order_no: string;
  order_date: string;
  status: string;
  customers: { company_name: string } | null;
  sales_order_items: SalesItem[] | null;
};

type DispatchItem = {
  quantity: number;
  delivered_quantity: number;
  delivery_status: string;
  sales_order_items: {
    products: ProductInfo | ProductInfo[];
  } | null;
};

type Dispatch = {
  id: string;
  dispatch_no: string;
  dispatch_date: string;
  status: string;
  transport_name: string | null;
  tracking_number: string | null;
  sales_orders: { order_no: string } | null;
  dispatch_items: DispatchItem[] | null;
};

type Movement = {
  id: string;
  movement_type: "stock_in" | "stock_out";
  quantity: number;
  previous_stock: number;
  new_stock: number;
  reference: string | null;
  created_at: string;
  products: ProductInfo | ProductInfo[];
};

const inputClass =
  "rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const buttonPrimary =
  "rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50";

const buttonSecondary =
  "rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";

function formatDate(value: string | null | undefined) {
  if (!value) return "—";

  const date = new Date(
    value.length === 10 ? `${value}T00:00:00` : value
  );

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getProduct(value: ProductInfo | ProductInfo[] | undefined) {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function productName(value: ProductInfo | ProductInfo[] | undefined) {
  const product = getProduct(value);

  if (!product) return "Product unavailable";

  return `${product.name} - ${product.variant} (${product.sku})`;
}

function escapeCsv(value: unknown) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

function toLocalISO(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function EmptyRow({
  columns,
  message,
}: {
  columns: number;
  message: string;
}) {
  return (
    <tr>
      <td colSpan={columns} className="p-8 text-center text-slate-500">
        {message}
      </td>
    </tr>
  );
}

function getErrorMessage(error: unknown) {
  const item = error as {
    message?: string;
    code?: string;
    details?: string;
    hint?: string;
  };

  return [
    item?.message || "Unknown database error",
    item?.code ? `Code: ${item.code}` : "",
    item?.details || "",
    item?.hint ? `Hint: ${item.hint}` : "",
  ]
    .filter(Boolean)
    .join(" | ");
}

export default function ReportsPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [activeTab, setActiveTab] = useState<ReportTab>("stock");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");

  const [periodType, setPeriodType] = useState<PeriodType>("monthly");
  const [selectedYear, setSelectedYear] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("1");
  const [currentYear, setCurrentYear] = useState(0);
  const [selectedQuarter, setSelectedQuarter] = useState("1");
  const [selectedHalf, setSelectedHalf] = useState("1");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  useEffect(() => {
  const timer = window.setTimeout(() => {
    const now = new Date();

    setCurrentYear(now.getFullYear());
    setSelectedYear(String(now.getFullYear()));
    setSelectedMonth(String(now.getMonth() + 1));
  }, 0);

  return () => window.clearTimeout(timer);
    }, []);

  const [products, setProducts] = useState<Product[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [salesOrders, setSalesOrders] = useState<SalesOrder[]>([]);
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);

  const reportDateRange = useMemo(() => {
  if (!selectedYear) {
    return { from: "", to: "" };
  }

  const year = Number(selectedYear);

    if (periodType === "custom") {
      return { from: fromDate, to: toDate };
    }

    let startMonth = 0;
    let endMonth = 11;

    if (periodType === "monthly") {
      startMonth = Number(selectedMonth) - 1;
      endMonth = startMonth;
    } else if (periodType === "quarterly") {
      startMonth = (Number(selectedQuarter) - 1) * 3;
      endMonth = startMonth + 2;
    } else if (periodType === "half-yearly") {
      startMonth = Number(selectedHalf) === 1 ? 0 : 6;
      endMonth = startMonth + 5;
    }

    return {
      from: toLocalISO(new Date(year, startMonth, 1)),
      to: toLocalISO(new Date(year, endMonth + 1, 0)),
    };
  }, [
    periodType,
    selectedYear,
    selectedMonth,
    selectedQuarter,
    selectedHalf,
    fromDate,
    toDate,
  ]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role,status")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) {
        throw new Error(`Profile query: ${getErrorMessage(profileError)}`);
      }

      if (!profile || profile.status !== "approved") {
        router.replace(
          profile?.status === "rejected" ? "/rejected" : "/pending"
        );
        return;
      }

      // minimum_stock is intentionally not selected here.
      // The database may not have this optional column yet.
      const [
        productsResult,
        purchasesResult,
        salesResult,
        dispatchesResult,
        movementsResult,
      ] = await Promise.all([
        supabase
          .from("products")
          .select("id,name,variant,colour,sku,stock_quantity")
          .order("name"),

        supabase
          .from("purchase_orders")
          .select(
            "id,order_no,supplier_name,order_date,quantity,received_quantity,status,products(name,variant,sku)"
          )
          .order("order_date", { ascending: false }),

        supabase
          .from("sales_orders")
          .select(
            "id,order_no,order_date,status,customers(company_name),sales_order_items(quantity,dispatched_quantity,products(name,variant,sku))"
          )
          .order("order_date", { ascending: false }),

        supabase
          .from("dispatches")
          .select(
            "id,dispatch_no,dispatch_date,status,transport_name,tracking_number,sales_orders(order_no),dispatch_items(quantity,delivered_quantity,delivery_status,sales_order_items(products(name,variant,sku)))"
          )
          .order("dispatch_date", { ascending: false }),

        supabase
          .from("stock_movements")
          .select(
            "id,movement_type,quantity,previous_stock,new_stock,reference,created_at,products(name,variant,sku)"
          )
          .order("created_at", { ascending: false })
          .limit(2000),
      ]);

      const queryErrors: string[] = [];

      if (productsResult.error) {
        queryErrors.push(
          `Products: ${getErrorMessage(productsResult.error)}`
        );
      } else {
        setProducts((productsResult.data ?? []) as Product[]);
      }

      if (purchasesResult.error) {
        queryErrors.push(
          `Purchase Orders: ${getErrorMessage(purchasesResult.error)}`
        );
      } else {
        setPurchases((purchasesResult.data ?? []) as unknown as Purchase[]);
      }

      if (salesResult.error) {
        queryErrors.push(
          `Sales Orders: ${getErrorMessage(salesResult.error)}`
        );
      } else {
        setSalesOrders((salesResult.data ?? []) as unknown as SalesOrder[]);
      }

      if (dispatchesResult.error) {
        queryErrors.push(
          `Dispatches: ${getErrorMessage(dispatchesResult.error)}`
        );
      } else {
        setDispatches((dispatchesResult.data ?? []) as unknown as Dispatch[]);
      }

      if (movementsResult.error) {
        queryErrors.push(
          `Stock Movements: ${getErrorMessage(movementsResult.error)}`
        );
      } else {
        setMovements((movementsResult.data ?? []) as unknown as Movement[]);
      }

      if (queryErrors.length > 0) {
        setError(queryErrors.join("\n\n"));
      }

      setLastUpdated(new Date().toLocaleTimeString("en-IN"));
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : getErrorMessage(err);

      // Use warn instead of console.error to avoid Next.js dev overlay
      // treating a handled database error as a console error.
      console.warn("Reports loading details:", message);
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [router, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadReports();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadReports]);

  const lowStockProducts = useMemo(
    () =>
      products.filter(
        (product) =>
          Number(product.stock_quantity) <=
          Number(product.minimum_stock ?? 8)
      ),
    [products]
  );

  const totalStock = products.reduce(
    (total, product) => total + Number(product.stock_quantity || 0),
    0
  );

  const isWithinRange = useCallback(
  (dateValue: string) => {
    const date = dateValue.slice(0, 10);

    if (reportDateRange.from && date < reportDateRange.from) {
      return false;
    }

    if (reportDateRange.to && date > reportDateRange.to) {
      return false;
    }

    return true;
  },
  [reportDateRange]
);

  const filteredPurchases = useMemo(
  () => purchases.filter((item) => isWithinRange(item.order_date)),
  [purchases, isWithinRange]
);

const filteredSales = useMemo(
  () => salesOrders.filter((item) => isWithinRange(item.order_date)),
  [salesOrders, isWithinRange]
);

const filteredDispatches = useMemo(
  () => dispatches.filter((item) => isWithinRange(item.dispatch_date)),
  [dispatches, isWithinRange]
);

const filteredMovements = useMemo(
  () => movements.filter((item) => isWithinRange(item.created_at)),
  [movements, isWithinRange]
);

  const tabs: { id: ReportTab; label: string }[] = [
    { id: "stock", label: "Stock Report" },
    { id: "purchases", label: "Purchase Report" },
    { id: "sales", label: "Sales Report" },
    { id: "dispatches", label: "Dispatch Report" },
    { id: "movements", label: "Stock Movement" },
  ];

  function resetPeriod() {
    const now = new Date();

    setPeriodType("monthly");
    setSelectedYear(String(now.getFullYear()));
    setSelectedMonth(String(now.getMonth() + 1));
    setSelectedQuarter("1");
    setSelectedHalf("1");
    setFromDate("");
    setToDate("");
  }

  function exportCsv() {
    let headers: string[] = [];
    let rows: unknown[][] = [];
    let filename = "featherlite-report";

    if (activeTab === "stock") {
      headers = [
        "Product",
        "Variant",
        "Colour",
        "SKU",
        "Current Stock",
        "Minimum Stock",
        "Stock Status",
      ];

      rows = products.map((item) => [
        item.name,
        item.variant,
        item.colour,
        item.sku,
        item.stock_quantity,
        item.minimum_stock ?? 8,
        item.stock_quantity <= (item.minimum_stock ?? 8)
          ? "Low Stock"
          : "Available",
      ]);

      filename = "featherlite-stock-report";
    } else if (activeTab === "purchases") {
      headers = [
        "Purchase Order",
        "Supplier",
        "Product",
        "Order Date",
        "Ordered Quantity",
        "Received Quantity",
        "Status",
      ];

      rows = filteredPurchases.map((item) => [
        item.order_no,
        item.supplier_name,
        productName(item.products),
        item.order_date,
        item.quantity,
        item.received_quantity,
        item.status,
      ]);

      filename = "featherlite-purchase-report";
    } else if (activeTab === "sales") {
      headers = [
        "Sales Order",
        "Customer",
        "Order Date",
        "Status",
        "Product",
        "Ordered Quantity",
        "Dispatched Quantity",
      ];

      rows = filteredSales.flatMap((order) =>
        (order.sales_order_items ?? []).map((item) => [
          order.order_no,
          order.customers?.company_name ?? "",
          order.order_date,
          order.status,
          productName(item.products),
          item.quantity,
          item.dispatched_quantity,
        ])
      );

      filename = "featherlite-sales-report";
    } else if (activeTab === "dispatches") {
      headers = [
        "Dispatch Number",
        "Sales Order",
        "Dispatch Date",
        "Dispatch Status",
        "Transport",
        "Tracking Number",
        "Product",
        "Dispatched Quantity",
        "Delivered Quantity",
        "Delivery Status",
      ];

      rows = filteredDispatches.flatMap((dispatch) =>
        (dispatch.dispatch_items ?? []).map((item) => [
          dispatch.dispatch_no,
          dispatch.sales_orders?.order_no ?? "",
          dispatch.dispatch_date,
          dispatch.status,
          dispatch.transport_name ?? "",
          dispatch.tracking_number ?? "",
          productName(item.sales_order_items?.products),
          item.quantity,
          item.delivered_quantity,
          item.delivery_status,
        ])
      );

      filename = "featherlite-dispatch-report";
    } else {
      headers = [
        "Date",
        "Product",
        "Movement Type",
        "Quantity",
        "Previous Stock",
        "New Stock",
        "Reference",
      ];

      rows = filteredMovements.map((item) => [
        item.created_at,
        productName(item.products),
        item.movement_type === "stock_in" ? "Stock In" : "Stock Out",
        item.quantity,
        item.previous_stock,
        item.new_stock,
        item.reference ?? "",
      ]);

      filename = "featherlite-stock-movement-report";
    }

    if (rows.length === 0) {
      window.alert("There are no records to export for this report and period.");
      return;
    }

    const csv = [
      headers.map(escapeCsv).join(","),
      ...rows.map((row) => row.map(escapeCsv).join(",")),
    ].join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `${filename}-${reportDateRange.from || "all"}-to-${reportDateRange.to || "all"}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-7">
      <div className="mx-auto max-w-7xl">
        {/* Page Header */}
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-blue-600">
              FeatherLite / Management
            </p>

            <h1 className="mt-1 text-2xl font-bold text-slate-900 md:text-3xl">
              Reports
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Business, purchase, sales and inventory reports.
            </p>

            {lastUpdated && (
              <p className="mt-2 text-xs text-slate-400">
                Last updated at {lastUpdated}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadReports()}
              disabled={loading}
              className={buttonSecondary}
            >
              {loading ? "Refreshing..." : "↻ Refresh"}
            </button>

            <button
              type="button"
              onClick={exportCsv}
              disabled={loading}
              className={buttonPrimary}
            >
              ↓ Export CSV
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-5 whitespace-pre-wrap rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <strong className="mb-1 block">Reports loading issue</strong>
            {error}
          </div>
        )}

        {/* Summary Cards */}
        <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Product Variants</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {loading ? "—" : products.length}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Units in Stock</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {loading ? "—" : totalStock.toLocaleString("en-IN")}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Purchase Orders</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {loading ? "—" : purchases.length}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Sales Orders</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {loading ? "—" : salesOrders.length}
            </p>
          </div>
        </section>

        {/* Period Filters */}
        <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 font-semibold text-slate-800">
            Report Period
          </h2>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Report Type
              </label>
              <select
                className={inputClass}
                value={periodType}
                onChange={(e) =>
                  setPeriodType(e.target.value as PeriodType)
                }
              >
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="half-yearly">Half-Yearly</option>
                <option value="yearly">Yearly</option>
                <option value="custom">Custom Date Range</option>
              </select>
            </div>

            {periodType !== "custom" && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Year
                </label>
                <select
                  className={inputClass}
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                >
                  {currentYear > 0 &&
                Array.from(
                    { length: 10 },
                    (_, index) => currentYear - index
                ).map((year) => (
                    <option key={year} value={year}>
                    {year}
                    </option>
                ))}
                </select>
              </div>
            )}

            {periodType === "monthly" && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Month
                </label>
                <select
                  className={inputClass}
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                >
                  {[
                    "January",
                    "February",
                    "March",
                    "April",
                    "May",
                    "June",
                    "July",
                    "August",
                    "September",
                    "October",
                    "November",
                    "December",
                  ].map((month, index) => (
                    <option key={month} value={index + 1}>
                      {month}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {periodType === "quarterly" && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Quarter
                </label>
                <select
                  className={inputClass}
                  value={selectedQuarter}
                  onChange={(e) => setSelectedQuarter(e.target.value)}
                >
                  <option value="1">Q1 (Jan - Mar)</option>
                  <option value="2">Q2 (Apr - Jun)</option>
                  <option value="3">Q3 (Jul - Sep)</option>
                  <option value="4">Q4 (Oct - Dec)</option>
                </select>
              </div>
            )}

            {periodType === "half-yearly" && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Half Year
                </label>
                <select
                  className={inputClass}
                  value={selectedHalf}
                  onChange={(e) => setSelectedHalf(e.target.value)}
                >
                  <option value="1">First Half (Jan - Jun)</option>
                  <option value="2">Second Half (Jul - Dec)</option>
                </select>
              </div>
            )}

            {periodType === "custom" && (
              <>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                    From Date
                  </label>
                  <input
                    type="date"
                    className={inputClass}
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                    To Date
                  </label>
                  <input
                    type="date"
                    className={inputClass}
                    value={toDate}
                    min={fromDate || undefined}
                    onChange={(e) => setToDate(e.target.value)}
                  />
                </div>
              </>
            )}

            <button
              type="button"
              className={buttonSecondary}
              onClick={resetPeriod}
            >
              Reset
            </button>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            Selected period: {reportDateRange.from || "All dates"} to{" "}
            {reportDateRange.to || "All dates"}
          </p>
        </section>

        {/* Report Tabs */}
        <div className="mb-5 flex gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
                activeTab === tab.id
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white py-16 text-center">
            <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
            <p className="mt-3 text-sm text-slate-500">
              Loading report data...
            </p>
          </div>
        ) : (
          <>
            {/* STOCK REPORT */}
            {activeTab === "stock" && (
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Stock Report
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Current product-wise stock position.
                    </p>
                  </div>

                  <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                    {lowStockProducts.length} Low Stock
                  </span>
                </div>

                <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Total Variants</p>
                    <p className="mt-1 text-2xl font-bold text-slate-900">
                      {products.length}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Total Units</p>
                    <p className="mt-1 text-2xl font-bold text-slate-900">
                      {totalStock}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Low Stock Variants</p>
                    <p className="mt-1 text-2xl font-bold text-amber-600">
                      {lowStockProducts.length}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-187.5 text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="p-3">Product</th>
                        <th className="p-3">Variant</th>
                        <th className="p-3">Colour</th>
                        <th className="p-3">SKU</th>
                        <th className="p-3">Stock</th>
                        <th className="p-3">Minimum</th>
                        <th className="p-3">Status</th>
                      </tr>
                    </thead>

                    <tbody>
                      {products.map((item) => {
                        const minimum = item.minimum_stock ?? 8;
                        const low = item.stock_quantity <= minimum;

                        return (
                          <tr key={item.id} className="border-t border-slate-100">
                            <td className="p-3 font-semibold text-slate-800">
                              {item.name}
                            </td>
                            <td className="p-3 text-slate-600">{item.variant}</td>
                            <td className="p-3 text-slate-600">{item.colour}</td>
                            <td className="p-3 text-slate-600">{item.sku}</td>
                            <td className="p-3 font-bold text-slate-800">
                              {item.stock_quantity}
                            </td>
                            <td className="p-3 text-slate-600">{minimum}</td>
                            <td className="p-3">
                              <span
                                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                  low
                                    ? "bg-amber-50 text-amber-700"
                                    : "bg-green-50 text-green-700"
                                }`}
                              >
                                {low ? "Low Stock" : "Available"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}

                      {products.length === 0 && (
                        <EmptyRow columns={7} message="No products found." />
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* PURCHASE REPORT */}
            {activeTab === "purchases" && (
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Purchase Report
                </h2>
                <p className="mb-5 mt-1 text-sm text-slate-500">
                  Supplier orders and goods received.
                </p>

                <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Purchase Orders</p>
                    <p className="mt-1 text-2xl font-bold">
                      {filteredPurchases.length}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Ordered Quantity</p>
                    <p className="mt-1 text-2xl font-bold">
                      {filteredPurchases.reduce(
                        (sum, item) => sum + Number(item.quantity || 0),
                        0
                      )}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Received Quantity</p>
                    <p className="mt-1 text-2xl font-bold text-green-700">
                      {filteredPurchases.reduce(
                        (sum, item) => sum + Number(item.received_quantity || 0),
                        0
                      )}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-187.5 text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="p-3">PO Number</th>
                        <th className="p-3">Supplier</th>
                        <th className="p-3">Product</th>
                        <th className="p-3">Date</th>
                        <th className="p-3">Ordered</th>
                        <th className="p-3">Received</th>
                        <th className="p-3">Status</th>
                      </tr>
                    </thead>

                    <tbody>
                      {filteredPurchases.map((item) => (
                        <tr key={item.id} className="border-t border-slate-100">
                          <td className="p-3 font-semibold">{item.order_no}</td>
                          <td className="p-3">{item.supplier_name}</td>
                          <td className="p-3">{productName(item.products)}</td>
                          <td className="p-3">{formatDate(item.order_date)}</td>
                          <td className="p-3">{item.quantity}</td>
                          <td className="p-3">{item.received_quantity}</td>
                          <td className="p-3">{item.status}</td>
                        </tr>
                      ))}

                      {filteredPurchases.length === 0 && (
                        <EmptyRow
                          columns={7}
                          message="No purchase records found for this period."
                        />
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* SALES REPORT */}
            {activeTab === "sales" && (
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Sales Report
                </h2>
                <p className="mb-5 mt-1 text-sm text-slate-500">
                  Customer orders and dispatched quantities.
                </p>

                <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Sales Orders</p>
                    <p className="mt-1 text-2xl font-bold">
                      {filteredSales.length}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Ordered Units</p>
                    <p className="mt-1 text-2xl font-bold">
                      {filteredSales.reduce(
                        (sum, order) =>
                          sum +
                          (order.sales_order_items ?? []).reduce(
                            (n, item) => n + Number(item.quantity || 0),
                            0
                          ),
                        0
                      )}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Dispatched Units</p>
                    <p className="mt-1 text-2xl font-bold text-blue-700">
                      {filteredSales.reduce(
                        (sum, order) =>
                          sum +
                          (order.sales_order_items ?? []).reduce(
                            (n, item) =>
                              n + Number(item.dispatched_quantity || 0),
                            0
                          ),
                        0
                      )}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-212.5 text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="p-3">Order Number</th>
                        <th className="p-3">Customer</th>
                        <th className="p-3">Date</th>
                        <th className="p-3">Product</th>
                        <th className="p-3">Ordered</th>
                        <th className="p-3">Dispatched</th>
                        <th className="p-3">Status</th>
                      </tr>
                    </thead>

                    <tbody>
                      {filteredSales.flatMap((order) =>
                        (order.sales_order_items ?? []).map((item, index) => (
                          <tr
                            key={`${order.id}-${index}`}
                            className="border-t border-slate-100"
                          >
                            <td className="p-3 font-semibold">{order.order_no}</td>
                            <td className="p-3">
                              {order.customers?.company_name ?? "—"}
                            </td>
                            <td className="p-3">{formatDate(order.order_date)}</td>
                            <td className="p-3">{productName(item.products)}</td>
                            <td className="p-3">{item.quantity}</td>
                            <td className="p-3">{item.dispatched_quantity}</td>
                            <td className="p-3">{order.status}</td>
                          </tr>
                        ))
                      )}

                      {filteredSales.length === 0 && (
                        <EmptyRow
                          columns={7}
                          message="No sales orders found for this period."
                        />
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* DISPATCH REPORT */}
            {activeTab === "dispatches" && (
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Dispatch Report
                </h2>
                <p className="mb-5 mt-1 text-sm text-slate-500">
                  Dispatch status and delivery progress.
                </p>

                <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Dispatch Records</p>
                    <p className="mt-1 text-2xl font-bold">
                      {filteredDispatches.length}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Dispatched Units</p>
                    <p className="mt-1 text-2xl font-bold">
                      {filteredDispatches.reduce(
                        (sum, dispatch) =>
                          sum +
                          (dispatch.dispatch_items ?? []).reduce(
                            (n, item) => n + Number(item.quantity || 0),
                            0
                          ),
                        0
                      )}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Delivered Units</p>
                    <p className="mt-1 text-2xl font-bold text-green-700">
                      {filteredDispatches.reduce(
                        (sum, dispatch) =>
                          sum +
                          (dispatch.dispatch_items ?? []).reduce(
                            (n, item) =>
                              n + Number(item.delivered_quantity || 0),
                            0
                          ),
                        0
                      )}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-237.5 text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="p-3">Dispatch No.</th>
                        <th className="p-3">Sales Order</th>
                        <th className="p-3">Date</th>
                        <th className="p-3">Transport</th>
                        <th className="p-3">Product</th>
                        <th className="p-3">Dispatched</th>
                        <th className="p-3">Delivered</th>
                        <th className="p-3">Delivery Status</th>
                      </tr>
                    </thead>

                    <tbody>
                      {filteredDispatches.flatMap((dispatch) =>
                        (dispatch.dispatch_items ?? []).map((item, index) => (
                          <tr
                            key={`${dispatch.id}-${index}`}
                            className="border-t border-slate-100"
                          >
                            <td className="p-3 font-semibold">
                              {dispatch.dispatch_no}
                            </td>
                            <td className="p-3">
                              {dispatch.sales_orders?.order_no ?? "—"}
                            </td>
                            <td className="p-3">
                              {formatDate(dispatch.dispatch_date)}
                            </td>
                            <td className="p-3">
                              {dispatch.transport_name ?? "—"}
                            </td>
                            <td className="p-3">
                              {productName(item.sales_order_items?.products)}
                            </td>
                            <td className="p-3">{item.quantity}</td>
                            <td className="p-3">{item.delivered_quantity}</td>
                            <td className="p-3">{item.delivery_status}</td>
                          </tr>
                        ))
                      )}

                      {filteredDispatches.length === 0 && (
                        <EmptyRow
                          columns={8}
                          message="No dispatch records found for this period."
                        />
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* STOCK MOVEMENT REPORT */}
            {activeTab === "movements" && (
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Stock Movement Report
                </h2>
                <p className="mb-5 mt-1 text-sm text-slate-500">
                  Inventory stock received and dispatched history.
                </p>

                <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Movement Records</p>
                    <p className="mt-1 text-2xl font-bold">
                      {filteredMovements.length}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Stock In Units</p>
                    <p className="mt-1 text-2xl font-bold text-green-700">
                      {filteredMovements
                        .filter((item) => item.movement_type === "stock_in")
                        .reduce((sum, item) => sum + item.quantity, 0)}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Stock Out Units</p>
                    <p className="mt-1 text-2xl font-bold text-blue-700">
                      {filteredMovements
                        .filter((item) => item.movement_type === "stock_out")
                        .reduce((sum, item) => sum + item.quantity, 0)}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-200 text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="p-3">Date</th>
                        <th className="p-3">Product</th>
                        <th className="p-3">Activity</th>
                        <th className="p-3">Quantity</th>
                        <th className="p-3">Previous Stock</th>
                        <th className="p-3">New Stock</th>
                        <th className="p-3">Reference</th>
                      </tr>
                    </thead>

                    <tbody>
                      {filteredMovements.map((item) => {
                        const incoming = item.movement_type === "stock_in";

                        return (
                          <tr key={item.id} className="border-t border-slate-100">
                            <td className="p-3">{formatDate(item.created_at)}</td>
                            <td className="p-3">{productName(item.products)}</td>
                            <td className="p-3">
                              <span
                                className={
                                  incoming
                                    ? "font-semibold text-green-700"
                                    : "font-semibold text-blue-700"
                                }
                              >
                                {incoming ? "Stock In" : "Stock Out"}
                              </span>
                            </td>
                            <td className="p-3 font-semibold">{item.quantity}</td>
                            <td className="p-3">{item.previous_stock}</td>
                            <td className="p-3">{item.new_stock}</td>
                            <td className="p-3">{item.reference ?? "—"}</td>
                          </tr>
                        );
                      })}

                      {filteredMovements.length === 0 && (
                        <EmptyRow
                          columns={7}
                          message="No stock movements found for this period."
                        />
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}

        <footer className="mt-6 flex flex-wrap justify-between gap-2 text-xs text-slate-400">
          <span>© 2026 FeatherLite · Reports</span>
          <span>Data from your FeatherLite workspace</span>
        </footer>
      </div>
    </main>
  );
}
