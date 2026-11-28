"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  name: string;
  sku: string;
  colour: string | null;
  variant: string | null;
};

type DamageReport = {
  id: string;
  report_no: string;
  product_id: string;
  damage_stage: "company_to_godown" | "godown_to_customer";
  quantity: number;
  description: string;
  damage_date: string;
  status: "pending" | "approved" | "rejected";
  reported_by: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
  company_product_action: "returned_to_company" | "kept_at_godown" | null;
  is_archived: boolean;
  archived_at: string | null;
  archived_by: string | null;
  archive_reason: string | null;
  product?: Product;
};

type ReplacementRequest = {
  id: string;
  request_no: string;
  damage_report_id: string;
  replacement_type: "from_company" | "to_customer";
  product_id: string;
  replacement_product_id: string | null;
  quantity: number;
  status: "pending" | "approved" | "rejected" | "in_progress" | "completed" | "cancelled";
  requested_by: string;
  approved_by: string | null;
  approved_at: string | null;
  dispatch_date: string | null;
  received_date: string | null;
  transport_name: string | null;
  vehicle_number: string | null;
  tracking_number: string | null;
  installation_status: string | null;
  notes: string | null;
  created_at: string;
  is_archived: boolean;
  archived_at: string | null;
  archived_by: string | null;
  archive_reason: string | null;
  product?: Product;
  replacementProduct?: Product;
  damageReport?: DamageReport;
};

type StockMovement = {
  id: string;
  movement_type: "damage_in" | "damage_out" | "replacement_in" | "replacement_out" | "damage_repaired";
  quantity: number;
  previous_stock: number;
  new_stock: number;
  reference: string | null;
  created_at: string;
  damage_report_id: string | null;
  replacement_request_id: string | null;
  products:
    | { name: string; sku: string }
    | { name: string; sku: string }[]
    | null;
};

type HistoryFilter = "all" | "damage" | "replacement" | "stock";

function formatDate(value: string | null) {
  if (!value) return "—";
  const datePart = value.slice(0, 10);
  const [year, month, day] = datePart.split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthIndex = Number(month) - 1;
  if (!year || !day || monthIndex < 0 || monthIndex > 11) return value;
  return `${day.padStart(2, "0")} ${months[monthIndex]} ${year}`;
}

function formatDateTime(value: string) {
  if (!value) return "—";
  const datePart = formatDate(value);
  const timePart = value.includes("T") ? value.slice(11, 16) : "";
  return timePart ? `${datePart}, ${timePart}` : datePart;
}

function reportStageLabel(stage: DamageReport["damage_stage"]) {
  return stage === "company_to_godown" ? "Company → Our Godown" : "Our Godown → Customer";
}

function movementLabel(type: StockMovement["movement_type"]) {
  switch (type) {
    case "damage_in":
      return "Damage Marked";
    case "damage_out":
      return "Damaged Stock Returned";
    case "replacement_in":
      return "Replacement Received";
    case "replacement_out":
      return "Replacement Dispatched";
    case "damage_repaired":
      return "Damage Repaired";
  }
}

function movementClass(type: StockMovement["movement_type"]) {
  switch (type) {
    case "damage_in":
      return "bg-amber-100 text-amber-800";
    case "damage_out":
    case "replacement_out":
      return "bg-blue-100 text-blue-700";
    case "replacement_in":
    case "damage_repaired":
      return "bg-green-100 text-green-700";
  }
}

function statusClass(status: string) {
  switch (status) {
    case "approved":
    case "completed":
      return "bg-green-100 text-green-700";
    case "rejected":
    case "cancelled":
      return "bg-red-100 text-red-700";
    case "in_progress":
      return "bg-blue-100 text-blue-700";
    default:
      return "bg-amber-100 text-amber-800";
  }
}

export default function DamageReplacementHistoryPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [reports, setReports] = useState<DamageReport[]>([]);
  const [requests, setRequests] = useState<ReplacementRequest[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [reportStatus, setReportStatus] = useState("all");
  const [requestStatus, setRequestStatus] = useState("all");

  const loadHistory = useCallback(async () => {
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

      const { data: currentProfile, error: profileError } = await supabase
        .from("profiles")
        .select("id, role, status")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) throw new Error(profileError.message);
      if (!currentProfile || currentProfile.status !== "approved") {
        router.replace("/pending");
        return;
      }
      const [productsResult, reportsResult, requestsResult, movementsResult] =
        await Promise.all([
          supabase
            .from("products")
            .select("id, name, sku, colour, variant")
            .order("name"),
          supabase
            .from("damage_reports")
            .select("id, report_no, product_id, damage_stage, quantity, description, damage_date, status, reported_by, reviewed_by, reviewed_at, review_note, created_at, company_product_action, is_archived, archived_at, archived_by, archive_reason")
            .order("created_at", { ascending: false }),
          supabase
            .from("replacement_requests")
            .select("id, request_no, damage_report_id, replacement_type, product_id, replacement_product_id, quantity, status, requested_by, approved_by, approved_at, dispatch_date, received_date, transport_name, vehicle_number, tracking_number, installation_status, notes, created_at, is_archived, archived_at, archived_by, archive_reason")
            .order("created_at", { ascending: false }),
          supabase
            .from("stock_movements")
            .select("id, movement_type, quantity, previous_stock, new_stock, reference, created_at, damage_report_id, replacement_request_id, products(name, sku)")
            .in("movement_type", ["damage_in", "damage_out", "replacement_in", "replacement_out", "damage_repaired"])
            .order("created_at", { ascending: false })
            .limit(500),
        ]);

      if (productsResult.error) throw new Error(productsResult.error.message);
      if (reportsResult.error) throw new Error(reportsResult.error.message);
      if (requestsResult.error) throw new Error(requestsResult.error.message);
      if (movementsResult.error) throw new Error(movementsResult.error.message);

      const productRows = (productsResult.data ?? []) as Product[];
      const reportRows = (reportsResult.data ?? []) as DamageReport[];
      const requestRows = (requestsResult.data ?? []) as ReplacementRequest[];
      const movementRows = (movementsResult.data ?? []) as unknown as StockMovement[];

      const enrichedReports = reportRows.map((report) => ({
        ...report,
        product: productRows.find((product) => product.id === report.product_id),
      }));

      const enrichedRequests = requestRows.map((request) => ({
        ...request,
        product: productRows.find((product) => product.id === request.product_id),
        replacementProduct: productRows.find((product) => product.id === request.replacement_product_id),
        damageReport: enrichedReports.find((report) => report.id === request.damage_report_id),
      }));

      setReports(enrichedReports);
      setRequests(enrichedRequests);
      setMovements(movementRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load Damage & Replacement history.");
    } finally {
      setLoading(false);
    }
  }, [router, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadHistory(), 0);
    return () => window.clearTimeout(timer);
  }, [loadHistory]);

  const filteredReports = useMemo(() => {
    const term = search.trim().toLowerCase();
    return reports.filter((report) => {
      const matchesStatus = reportStatus === "all" || report.status === reportStatus;
      const matchesSearch =
        !term ||
        report.report_no.toLowerCase().includes(term) ||
        (report.product?.name ?? "").toLowerCase().includes(term) ||
        (report.product?.sku ?? "").toLowerCase().includes(term) ||
        report.description.toLowerCase().includes(term) ||
        (report.archive_reason ?? "").toLowerCase().includes(term);
      return matchesStatus && matchesSearch;
    });
  }, [reports, reportStatus, search]);

  const filteredRequests = useMemo(() => {
    const term = search.trim().toLowerCase();
    return requests.filter((request) => {
      const matchesStatus = requestStatus === "all" || request.status === requestStatus;
      const matchesSearch =
        !term ||
        request.request_no.toLowerCase().includes(term) ||
        (request.damageReport?.report_no ?? "").toLowerCase().includes(term) ||
        (request.product?.name ?? "").toLowerCase().includes(term) ||
        (request.product?.sku ?? "").toLowerCase().includes(term) ||
        (request.replacementProduct?.name ?? "").toLowerCase().includes(term) ||
        (request.archive_reason ?? "").toLowerCase().includes(term);
      return matchesStatus && matchesSearch;
    });
  }, [requests, requestStatus, search]);

  const filteredMovements = useMemo(() => {
    const term = search.trim().toLowerCase();
    return movements.filter((movement) => {
      const relatedProduct = Array.isArray(movement.products) ? movement.products[0] : movement.products;
      return (
        !term ||
        (relatedProduct?.name ?? "").toLowerCase().includes(term) ||
        (relatedProduct?.sku ?? "").toLowerCase().includes(term) ||
        (movement.reference ?? "").toLowerCase().includes(term) ||
        (movement.damage_report_id ?? "").toLowerCase().includes(term) ||
        (movement.replacement_request_id ?? "").toLowerCase().includes(term) ||
        movementLabel(movement.movement_type).toLowerCase().includes(term)
      );
    });
  }, [movements, search]);

  const totalDamagedUnits = reports
    .filter((report) => report.status === "approved")
    .reduce((sum, report) => sum + Number(report.quantity), 0);
  const totalReplacementUnits = requests
    .filter((request) => request.status === "completed")
    .reduce((sum, request) => sum + Number(request.quantity), 0);
  const pendingReports = reports.filter((report) => report.status === "pending").length;
  const pendingRequests = requests.filter((request) => request.status === "pending").length;

  return (
    <main className="min-h-screen bg-slate-50 p-4 text-slate-800 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/" className="text-sm text-blue-700 hover:underline">
              ← Back to Dashboard
            </Link>
            <h1 className="mt-3 text-3xl font-bold">Damage & Replacement History</h1>
            <p className="mt-1 text-sm text-slate-500">
              Read-only register of damage incidents, replacement requests and related stock movements
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadHistory()}
            disabled={loading}
            className="rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-60"
          >
            {loading ? "Refreshing..." : "Refresh History"}
          </button>
        </header>

        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Damage Reports", value: reports.length },
            { label: "Approved Damaged Units (Reported)", value: totalDamagedUnits },
            { label: "Replacement Requests", value: requests.length },
            { label: "Completed Replacement Units", value: totalReplacementUnits },
          ].map((card) => (
            <div key={card.label} className="rounded-xl border bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">{card.label}</p>
              <p className="mt-2 text-3xl font-bold">{loading ? "—" : card.value}</p>
            </div>
          ))}
        </section>

        <section className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">History Filters</h2>
              <p className="mt-1 text-sm text-slate-500">
                Search applies across the visible history sections.
              </p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search report, request, product or SKU..."
                className="w-full rounded-lg border px-3 py-2 text-sm sm:w-80"
              />
              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value as HistoryFilter)}
                className="rounded-lg border px-3 py-2 text-sm"
                aria-label="Filter history type"
              >
                <option value="all">All history</option>
                <option value="damage">Damage reports</option>
                <option value="replacement">Replacement requests</option>
                <option value="stock">Stock movements</option>
              </select>
            </div>
          </div>
        </section>

        {(filter === "all" || filter === "damage") && (
          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Damage Reports History</h2>
              <select
                value={reportStatus}
                onChange={(event) => setReportStatus(event.target.value)}
                className="rounded-lg border px-3 py-2 text-sm"
                aria-label="Filter damage reports by status"
              >
                <option value="all">All statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
            {loading ? (
              <p className="p-5 text-center text-sm text-slate-500">Loading damage report history...</p>
            ) : filteredReports.length === 0 ? (
              <p className="rounded-lg bg-slate-50 p-5 text-center text-sm text-slate-500">No damage reports found.</p>
            ) : (
              <div className="space-y-3">
                {filteredReports.map((report) => (
                  <article key={report.id} className="rounded-xl border p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">{report.report_no}</p>
                        <p className="mt-1 text-sm text-slate-600">
                          {report.product?.name ?? "Unknown product"} · {report.product?.sku ?? "SKU unavailable"}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusClass(report.status)}`}>
                          {report.status.toUpperCase()}
                        </span>
                        {report.is_archived && (
                          <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700">
                            ARCHIVED
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-3">
                      <p><span className="text-slate-400">Stage:</span> {reportStageLabel(report.damage_stage)}</p>
                      <p><span className="text-slate-400">Quantity:</span> {report.quantity}</p>
                      <p><span className="text-slate-400">Damage date:</span> {formatDate(report.damage_date)}</p>
                      <p><span className="text-slate-400">Created:</span> {formatDateTime(report.created_at)}</p>
                      <p><span className="text-slate-400">Company action:</span> {report.company_product_action === "returned_to_company" ? "Returned to company" : report.company_product_action === "kept_at_godown" ? "Kept at godown" : "—"}</p>
                      <p><span className="text-slate-400">Reviewed:</span> {report.reviewed_at ? formatDateTime(report.reviewed_at) : "—"}</p>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{report.description}</p>
                    {report.review_note && (
                      <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                        <strong>Review note:</strong> {report.review_note}
                      </p>
                    )}
                    {report.is_archived && (
                      <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                        <strong>Archived:</strong> {formatDateTime(report.archived_at ?? "")}
                        {report.archive_reason && (
                          <p className="mt-1"><strong>Reason:</strong> {report.archive_reason}</p>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
            <p className="mt-3 text-xs text-slate-500">{pendingReports} report(s) currently pending review.</p>
          </section>
        )}

        {(filter === "all" || filter === "replacement") && (
          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Replacement Requests History</h2>
              <select
                value={requestStatus}
                onChange={(event) => setRequestStatus(event.target.value)}
                className="rounded-lg border px-3 py-2 text-sm"
                aria-label="Filter replacement requests by status"
              >
                <option value="all">All statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            {loading ? (
              <p className="p-5 text-center text-sm text-slate-500">Loading replacement request history...</p>
            ) : filteredRequests.length === 0 ? (
              <p className="rounded-lg bg-slate-50 p-5 text-center text-sm text-slate-500">No replacement requests found.</p>
            ) : (
              <div className="space-y-3">
                {filteredRequests.map((request) => (
                  <article key={request.id} className="rounded-xl border p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">{request.request_no}</p>
                        <p className="mt-1 text-sm text-slate-600">
                          Linked Damage Report: {request.damageReport?.report_no ?? request.damage_report_id}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusClass(request.status)}`}>
                          {request.status.replaceAll("_", " ").toUpperCase()}
                        </span>
                        {request.is_archived && (
                          <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700">
                            ARCHIVED
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-2 lg:grid-cols-3">
                      <p><span className="text-slate-400">Type:</span> {request.replacement_type === "from_company" ? "From Company" : "To Customer"}</p>
                      <p><span className="text-slate-400">Quantity:</span> {request.quantity}</p>
                      <p><span className="text-slate-400">Original product:</span> {request.product?.name ?? "Unknown"} ({request.product?.sku ?? "—"})</p>
                      <p><span className="text-slate-400">Replacement product:</span> {request.replacementProduct?.name ?? "Unknown"} ({request.replacementProduct?.sku ?? "—"})</p>
                      <p><span className="text-slate-400">Created:</span> {formatDateTime(request.created_at)}</p>
                      <p><span className="text-slate-400">Received / Dispatch:</span> {formatDate(request.received_date ?? request.dispatch_date)}</p>
                      <p><span className="text-slate-400">Transport:</span> {request.transport_name || "—"}</p>
                      <p><span className="text-slate-400">Vehicle:</span> {request.vehicle_number || "—"}</p>
                      <p><span className="text-slate-400">Tracking:</span> {request.tracking_number || "—"}</p>
                    </div>
                    {request.installation_status && (
                      <p className="mt-2 text-sm text-slate-600">Installation: {request.installation_status}</p>
                    )}
                    {request.notes && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">Notes: {request.notes}</p>}
                    {request.is_archived && (
                      <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                        <strong>Archived:</strong> {formatDateTime(request.archived_at ?? "")}
                        {request.archive_reason && (
                          <p className="mt-1"><strong>Reason:</strong> {request.archive_reason}</p>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
            <p className="mt-3 text-xs text-slate-500">{pendingRequests} request(s) currently pending review.</p>
          </section>
        )}

        {(filter === "all" || filter === "stock") && (
          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Damage & Replacement Stock Movements</h2>
              <span className="text-xs text-slate-500">Latest 500 movements</span>
            </div>
            {loading ? (
              <p className="p-5 text-center text-sm text-slate-500">Loading stock movement history...</p>
            ) : filteredMovements.length === 0 ? (
              <p className="rounded-lg bg-slate-50 p-5 text-center text-sm text-slate-500">No related stock movements found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-225 text-left text-sm">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="p-3">Date / Time</th>
                      <th className="p-3">Product</th>
                      <th className="p-3">SKU</th>
                      <th className="p-3">Movement</th>
                      <th className="p-3">Quantity</th>
                      <th className="p-3">Stock Change</th>
                      <th className="p-3">Linked Record</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMovements.map((movement) => {
                      const relatedProduct = Array.isArray(movement.products) ? movement.products[0] : movement.products;
                      const linkedRecord = movement.replacement_request_id
                        ? requests.find((request) => request.id === movement.replacement_request_id)?.request_no ?? movement.replacement_request_id
                        : movement.damage_report_id
                          ? reports.find((report) => report.id === movement.damage_report_id)?.report_no ?? movement.damage_report_id
                          : movement.reference ?? "—";
                      return (
                        <tr key={movement.id} className="border-b last:border-0">
                          <td className="whitespace-nowrap p-3">{formatDateTime(movement.created_at)}</td>
                          <td className="p-3">{relatedProduct?.name ?? "Unknown product"}</td>
                          <td className="p-3">{relatedProduct?.sku ?? "—"}</td>
                          <td className="p-3">
                            <span className={`rounded-full px-2 py-1 text-xs font-semibold ${movementClass(movement.movement_type)}`}>
                              {movementLabel(movement.movement_type)}
                            </span>
                          </td>
                          <td className="p-3 font-semibold">{movement.quantity}</td>
                          <td className="whitespace-nowrap p-3">{movement.previous_stock} → {movement.new_stock}</td>
                          <td className="p-3">{linkedRecord}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        <p className="text-xs text-slate-500">
          This page is read-only. It does not approve requests, edit records or change inventory quantities.
        </p>
      </div>
    </main>
  );
}
