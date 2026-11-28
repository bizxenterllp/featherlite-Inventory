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
  quantity: number;
  damage_stage: "company_to_godown" | "godown_to_customer";
  status: "pending" | "approved" | "rejected";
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
  damageReport?: DamageReport;
  product?: Product;
  replacementProduct?: Product;
};

type Profile = {
  id: string;
  role: string;
  status: string;
  can_manage_damage_replacement: boolean;
};

function makeRequestNumber() {
  const now = new Date();
  const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  return `RR-${date}-${crypto.randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
}

function formatDate(value: string | null) {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const index = Number(month) - 1;
  return index >= 0 && index < 12 ? `${day} ${months[index]} ${year}` : value;
}

function statusClass(status: ReplacementRequest["status"]) {
  switch ( status) {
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

export default function ReplacementRequestsPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [damageReports, setDamageReports] = useState<DamageReport[]>([]);
  const [requests, setRequests] = useState<ReplacementRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [recordFilter, setRecordFilter] = useState<"active" | "archived" | "all">("active");
  const [editingRequest, setEditingRequest] = useState<ReplacementRequest | null>(null);
  const [editType, setEditType] = useState<"from_company" | "to_customer">("from_company");
  const [editProductId, setEditProductId] = useState("");
  const [editQuantity, setEditQuantity] = useState("1");
  const [editNotes, setEditNotes] = useState("");

  const [damageReportId, setDamageReportId] = useState("");
  const [replacementType, setReplacementType] = useState<"from_company" | "to_customer">("from_company");
  const [replacementProductId, setReplacementProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [notes, setNotes] = useState("");

  const canManage =
    profile?.status === "approved" &&
    (profile.role === "admin" ||
      (profile.role === "employee" && profile.can_manage_damage_replacement));

  const selectedReport = damageReports.find((report) => report.id === damageReportId);
  const selectedProduct = products.find((product) => product.id === replacementProductId);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const { data: currentProfile, error: profileError } = await supabase
        .from("profiles")
        .select("id, role, status, can_manage_damage_replacement")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) throw new Error(profileError.message);
      if (!currentProfile || currentProfile.status !== "approved") {
        router.replace("/pending");
        return;
      }
      setProfile(currentProfile as Profile);

      const [productsResult, reportsResult, requestsResult] = await Promise.all([
        supabase
          .from("products")
          .select("id, name, sku, colour, variant")
          .eq("is_active", true)
          .order("name"),
        supabase
          .from("damage_reports")
          .select("id, report_no, product_id, quantity, damage_stage, status")
          .eq("status", "approved")
          .eq("is_archived", false)
          .order("created_at", { ascending: false }),
        supabase
          .from("replacement_requests")
          .select("id, request_no, damage_report_id, replacement_type, product_id, replacement_product_id, quantity, status, requested_by, approved_by, approved_at, dispatch_date, received_date, transport_name, vehicle_number, tracking_number, installation_status, notes, created_at, is_archived, archived_at, archived_by, archive_reason")
          .order("created_at", { ascending: false }),
      ]);

      if (productsResult.error) throw new Error(productsResult.error.message);
      if (reportsResult.error) throw new Error(reportsResult.error.message);
      if (requestsResult.error) throw new Error(requestsResult.error.message);

      const productRows = (productsResult.data ?? []) as Product[];
      const reportRows = (reportsResult.data ?? []) as DamageReport[];
      const requestRows = (requestsResult.data ?? []) as ReplacementRequest[];

      setProducts(productRows);
      setDamageReports(reportRows.map((report) => ({
        ...report,
        product: productRows.find((product) => product.id === report.product_id),
      })));

      setDamageReportId((current) =>
        reportRows.some((report) => report.id === current) ? current : reportRows[0]?.id ?? ""
      );
      setReplacementProductId((current) =>
        productRows.some((product) => product.id === current) ? current : productRows[0]?.id ?? ""
      );

      setRequests(requestRows.map((request) => ({
        ...request,
        damageReport: reportRows.find((report) => report.id === request.damage_report_id),
        product: productRows.find((product) => product.id === request.product_id),
        replacementProduct: productRows.find((product) => product.id === request.replacement_product_id),
      })));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load replacement requests.");
    } finally {
      setLoading(false);
    }
  }, [router, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadPage(), 0);
    return () => window.clearTimeout(timer);
  }, [loadPage]);

  const filteredRequests = useMemo(() => {
    const term = search.trim().toLowerCase();
    return requests.filter((request) => {
      const matchesStatus = statusFilter === "all" || request.status === statusFilter;
      const matchesArchive = recordFilter === "all" || (recordFilter === "archived" ? request.is_archived : !request.is_archived);
      const matchesSearch =
        !term ||
        request.request_no.toLowerCase().includes(term) ||
        (request.damageReport?.report_no ?? "").toLowerCase().includes(term) ||
        (request.product?.name ?? "").toLowerCase().includes(term) ||
        (request.product?.sku ?? "").toLowerCase().includes(term);
      return matchesStatus && matchesArchive && matchesSearch;
    });
  }, [requests, search, statusFilter, recordFilter]);

  async function createRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    const qty = Number(quantity);
    if (!selectedReport) {
      setError("Please select an approved Damage Report.");
      return;
    }
    if (!selectedProduct) {
      setError("Please select a replacement product.");
      return;
    }
    if (!Number.isSafeInteger(qty) || qty <= 0) {
      setError("Quantity must be a positive whole number.");
      return;
    }
    if (qty > selectedReport.quantity) {
      setError(`Quantity cannot exceed the linked Damage Report quantity (${selectedReport.quantity}).`);
      return;
    }

    setSaving(true);
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error("Your session has expired. Please log in again.");

      const requestNo = makeRequestNumber();
      const { error: insertError } = await supabase.from("replacement_requests").insert({
        request_no: requestNo,
        damage_report_id: selectedReport.id,
        replacement_type: replacementType,
        product_id: selectedReport.product_id,
        replacement_product_id: selectedProduct.id,
        quantity: qty,
        requested_by: user.id,
        notes: notes.trim() || null,
      });

      if (insertError) throw new Error(insertError.message);

      setMessage(`Replacement request ${requestNo} created successfully.`);
      setQuantity("1");
      setNotes("");
      await loadPage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create replacement request.");
    } finally {
      setSaving(false);
    }
  }

  async function updateRequest(
    request: ReplacementRequest,
    values: Record<string, string | null>
  ) {
    if (!canManage || workingId) return;
    setWorkingId(request.id);
    setError("");
    setMessage("");

    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error("Your session has expired. Please log in again.");

      const { error: updateError } = await supabase
        .from("replacement_requests")
        .update({ ...values, updated_at: new Date().toISOString() })
        .eq("id", request.id);

      if (updateError) throw new Error(updateError.message);
      setMessage(`${request.request_no} updated successfully.`);
      await loadPage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update request.");
    } finally {
      setWorkingId(null);
    }
  }

  async function reviewRequest(request: ReplacementRequest, decision: "approved" | "rejected") {
    if (!canManage) return;
    const note = window.prompt(
      decision === "approved" ? "Optional approval note:" : "Please enter a rejection reason:",
      request.notes ?? ""
    );
    if (note === null) return;
    if (decision === "rejected" && !note.trim()) {
      setError("A rejection reason is required.");
      return;
    }

    setWorkingId(request.id);
    setError("");
    setMessage("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error("Your session has expired. Please log in again.");

      const { error: updateError } = await supabase
        .from("replacement_requests")
        .update({
          status: decision,
          approved_by: user.id,
          approved_at: new Date().toISOString(),
          notes: note.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", request.id)
        .eq("status", "pending");

      if (updateError) throw new Error(updateError.message);
      setMessage(`${request.request_no} ${decision}.`);
      await loadPage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to review replacement request.");
    } finally {
      setWorkingId(null);
    }
  }

  async function completeReplacement(request: ReplacementRequest) {
    if (!canManage || workingId) return;
    const confirmed = window.confirm(
      request.replacement_type === "from_company"
        ? `Confirm receipt of ${request.quantity} replacement unit(s)? This will increase normal inventory stock.`
        : `Confirm dispatch of ${request.quantity} replacement unit(s) to the customer? This will reduce normal inventory stock.`
    );
    if (!confirmed) return;

    setWorkingId(request.id);
    setError("");
    setMessage("");
    try {
      const operation = request.replacement_type === "from_company"
        ? "replacement_received"
        : "replacement_dispatched";
      const adjustmentKey = `${request.id}:${operation}:${request.quantity}`;

      const { error: rpcError } = await supabase.rpc("process_damage_replacement_stock", {
        p_operation: operation,
        p_quantity: request.quantity,
        p_adjustment_key: adjustmentKey,
        p_damage_report_id: null,
        p_replacement_request_id: request.id,
      });

      if (rpcError) throw new Error(rpcError.message);
      setMessage(
        request.replacement_type === "from_company"
          ? `${request.request_no}: replacement received and added to normal stock.`
          : `${request.request_no}: replacement dispatched and deducted from normal stock.`
      );
      await loadPage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to process replacement stock.");
    } finally {
      setWorkingId(null);
    }
  }

  async function editLogistics(request: ReplacementRequest) {
    if (!canManage || workingId) return;
    const transportName = window.prompt("Transport name:", request.transport_name ?? "");
    if (transportName === null) return;
    const vehicleNumber = window.prompt("Vehicle number:", request.vehicle_number ?? "");
    if (vehicleNumber === null) return;
    const trackingNumber = window.prompt("Tracking number:", request.tracking_number ?? "");
    if (trackingNumber === null) return;
    const installationStatus = window.prompt("Installation status (if applicable):", request.installation_status ?? "");
    if (installationStatus === null) return;

    await updateRequest(request, {
      transport_name: transportName.trim() || null,
      vehicle_number: vehicleNumber.trim() || null,
      tracking_number: trackingNumber.trim() || null,
      installation_status: installationStatus.trim() || null,
    });
  }

  function openEditRequest(request: ReplacementRequest) {
    if (!canManage || request.is_archived || workingId) return;
    setEditingRequest(request);
    setEditType(request.replacement_type);
    setEditProductId(request.replacement_product_id ?? products[0]?.id ?? "");
    setEditQuantity(String(request.quantity));
    setEditNotes(request.notes ?? "");
    setError("");
    setMessage("");
  }

  async function saveEditedRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingRequest || !canManage || workingId) return;

    const qty = Number(editQuantity);
    if (!Number.isSafeInteger(qty) || qty <= 0) {
      setError("Quantity must be a positive whole number.");
      return;
    }
    if (qty > (editingRequest.damageReport?.quantity ?? 0)) {
      setError(`Quantity cannot exceed the linked Damage Report quantity (${editingRequest.damageReport?.quantity ?? 0}).`);
      return;
    }
    if (!editProductId) {
      setError("Please select a replacement product.");
      return;
    }

    setWorkingId(editingRequest.id);
    setError("");
    setMessage("");
    try {
      const { error: rpcError } = await supabase.rpc("update_replacement_request", {
        p_request_id: editingRequest.id,
        p_replacement_type: editType,
        p_replacement_product_id: editProductId,
        p_quantity: qty,
        p_notes: editNotes.trim() || null,
      });
      if (rpcError) throw new Error(rpcError.message);
      setMessage(`${editingRequest.request_no} updated. Its approval status has been reset to Pending.`);
      setEditingRequest(null);
      await loadPage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to edit replacement request.");
    } finally {
      setWorkingId(null);
    }
  }

  async function archiveRequest(request: ReplacementRequest) {
    if (!canManage || workingId || request.is_archived) return;
    const reason = window.prompt("Optional archive reason:", request.archive_reason ?? "");
    if (reason === null) return;
    if (!window.confirm(`Archive ${request.request_no}? It will be hidden from the Active list but retained in History.`)) return;

    setWorkingId(request.id);
    setError("");
    setMessage("");
    try {
      const { error: rpcError } = await supabase.rpc("set_replacement_request_archive", {
        p_request_id: request.id,
        p_archive: true,
        p_reason: reason.trim() || null,
      });
      if (rpcError) throw new Error(rpcError.message);
      setMessage(`${request.request_no} archived successfully.`);
      await loadPage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to archive request.");
    } finally {
      setWorkingId(null);
    }
  }

  async function restoreRequest(request: ReplacementRequest) {
    if (!canManage || workingId || !request.is_archived) return;
    if (!window.confirm(`Restore ${request.request_no} to the Active list?`)) return;

    setWorkingId(request.id);
    setError("");
    setMessage("");
    try {
      const { error: rpcError } = await supabase.rpc("set_replacement_request_archive", {
        p_request_id: request.id,
        p_archive: false,
        p_reason: null,
      });
      if (rpcError) throw new Error(rpcError.message);
      setMessage(`${request.request_no} restored successfully.`);
      await loadPage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to restore request.");
    } finally {
      setWorkingId(null);
    }
  }

  async function permanentlyDeleteRequest(request: ReplacementRequest) {
    if (!canManage || workingId) return;
    if (!window.confirm(`Permanently delete ${request.request_no}? This cannot be undone. Requests with stock movement history or operational statuses cannot be deleted.`)) return;

    setWorkingId(request.id);
    setError("");
    setMessage("");
    try {
      const { error: rpcError } = await supabase.rpc("delete_replacement_request", {
        p_request_id: request.id,
      });
      if (rpcError) throw new Error(rpcError.message);
      setMessage(`${request.request_no} permanently deleted.`);
      await loadPage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete replacement request.");
    } finally {
      setWorkingId(null);
    }
  }

  const pendingCount = requests.filter((request) => request.status === "pending").length;
  const activeCount = requests.filter((request) => request.status === "approved" || request.status === "in_progress").length;
  const completedCount = requests.filter((request) => request.status === "completed").length;

  return (
    <main className="min-h-screen bg-slate-50 p-4 text-slate-800 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/" className="text-sm text-blue-700 hover:underline">
              ← Back to Dashboard
            </Link>
            <h1 className="mt-3 text-3xl font-bold">Replacement Requests</h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage company replacement receipts and customer replacement deliveries
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadPage()}
            disabled={loading}
            className="rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-60"
          >
            {loading ? "Refreshing..." : "Refresh Requests"}
          </button>
        </header>

        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}
        {message && (
          <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
            {message}
          </div>
        )}

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total Requests", value: requests.length },
            { label: "Pending Review", value: pendingCount },
            { label: "Active", value: activeCount },
            { label: "Completed", value: completedCount },
          ].map((card) => (
            <div key={card.label} className="rounded-xl border bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">{card.label}</p>
              <p className="mt-2 text-3xl font-bold">{loading ? "—" : card.value}</p>
            </div>
          ))}
        </section>

        <section className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Replacement Request Register</h2>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search request, report, product or SKU..."
                  className="w-full rounded-lg border px-3 py-2 text-sm sm:w-64"
                />
                <select
                  value={recordFilter}
                  onChange={(event) => setRecordFilter(event.target.value as typeof recordFilter)}
                  className="rounded-lg border px-3 py-2 text-sm"
                  aria-label="Filter active or archived requests"
                >
                  <option value="active">Active records</option>
                  <option value="archived">Archived records</option>
                  <option value="all">All records</option>
                </select>
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className="rounded-lg border px-3 py-2 text-sm"
                  aria-label="Filter requests by status"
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
            </div>

            {loading ? (
              <p className="p-6 text-center text-sm text-slate-500">Loading replacement requests...</p>
            ) : filteredRequests.length === 0 ? (
              <p className="rounded-lg bg-slate-50 p-6 text-center text-sm text-slate-500">
                No replacement requests found.
              </p>
            ) : (
              <div className="space-y-4">
                {filteredRequests.map((request) => (
                  <article key={request.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">{request.request_no}</p>
                        <p className="mt-1 text-sm text-slate-600">
                          Damage Report: {request.damageReport?.report_no ?? request.damage_report_id}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {request.is_archived && (
                          <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700">ARCHIVED</span>
                        )}
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusClass(request.status)}`}>
                          {request.status.replaceAll("_", " ").toUpperCase()}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
                      <p><span className="text-slate-400">Type:</span> {request.replacement_type === "from_company" ? "From Company" : "To Customer"}</p>
                      <p><span className="text-slate-400">Quantity:</span> {request.quantity}</p>
                      <p><span className="text-slate-400">Original product:</span> {request.product?.name ?? "Unknown"} ({request.product?.sku ?? "—"})</p>
                      <p><span className="text-slate-400">Replacement product:</span> {request.replacementProduct?.name ?? "Unknown"} ({request.replacementProduct?.sku ?? "—"})</p>
                      <p><span className="text-slate-400">Created:</span> {formatDate(request.created_at)}</p>
                      <p><span className="text-slate-400">Received / Dispatch:</span> {formatDate(request.received_date ?? request.dispatch_date)}</p>
                    </div>

                    {(request.transport_name || request.vehicle_number || request.tracking_number || request.installation_status) && (
                      <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                        {request.transport_name && <p>Transport: {request.transport_name}</p>}
                        {request.vehicle_number && <p>Vehicle: {request.vehicle_number}</p>}
                        {request.tracking_number && <p>Tracking: {request.tracking_number}</p>}
                        {request.installation_status && <p>Installation: {request.installation_status}</p>}
                      </div>
                    )}
                    {request.notes && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">Notes: {request.notes}</p>}

                    {request.is_archived && request.archive_reason && (
                      <p className="mt-3 text-xs text-slate-500">Archive reason: {request.archive_reason}</p>
                    )}

                    {canManage && (
                      <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
                        {!request.is_archived && (<>
                        {request.status === "pending" && (
                          <>
                            <button
                              type="button"
                              disabled={workingId === request.id}
                              onClick={() => void reviewRequest(request, "approved")}
                              className="rounded-lg bg-green-700 px-3 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-60"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={workingId === request.id}
                              onClick={() => void reviewRequest(request, "rejected")}
                              className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {request.status === "approved" && (
                          <button
                            type="button"
                            disabled={workingId === request.id}
                            onClick={() => void updateRequest(request, { status: "in_progress" })}
                            className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                          >
                            Start Processing
                          </button>
                        )}
                        {(request.status === "approved" || request.status === "in_progress") && (
                          <>
                            <button
                              type="button"
                              disabled={workingId === request.id}
                              onClick={() => void editLogistics(request)}
                              className="rounded-lg border px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60"
                            >
                              Update Logistics
                            </button>
                            <button
                              type="button"
                              disabled={workingId === request.id}
                              onClick={() => void completeReplacement(request)}
                              className="rounded-lg bg-[#294d2d] px-3 py-2 text-sm font-semibold text-white hover:bg-[#203e24] disabled:opacity-60"
                            >
                              {request.replacement_type === "from_company" ? "Confirm Goods Received" : "Confirm Customer Dispatch"}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={workingId === request.id}
                          onClick={() => openEditRequest(request)}
                          className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-60"
                        >
                          Edit Request
                        </button>
                        <button
                          type="button"
                          disabled={workingId === request.id}
                          onClick={() => void archiveRequest(request)}
                          className="rounded-lg border px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60"
                        >
                          Archive
                        </button>
                        {(["pending", "rejected", "cancelled"] as ReplacementRequest["status"][]).includes(request.status) && (
                          <button
                            type="button"
                            disabled={workingId === request.id}
                            onClick={() => void permanentlyDeleteRequest(request)}
                            className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                          >
                            Delete Permanently
                          </button>
                        )}
                        </>)}
                        {request.is_archived && (
                          <>
                            <button
                              type="button"
                              disabled={workingId === request.id}
                              onClick={() => void restoreRequest(request)}
                              className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                            >
                              Restore
                            </button>
                            {(["pending", "rejected", "cancelled"] as ReplacementRequest["status"][]).includes(request.status) && (
                              <button
                                type="button"
                                disabled={workingId === request.id}
                                onClick={() => void permanentlyDeleteRequest(request)}
                                className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                              >
                                Delete Permanently
                              </button>
                            )}
                          </>
                        )}
                        {workingId === request.id && (
                          <span className="self-center text-xs text-slate-500">Saving...</span>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={createRequest} className="space-y-4 rounded-xl border bg-white p-5 shadow-sm">
            <div>
              <h2 className="text-xl font-semibold">Create Replacement Request</h2>
              <p className="mt-1 text-sm text-slate-500">
                Every request must be linked to an approved Damage Report.
              </p>
            </div>

            <div>
              <label htmlFor="replacement-type" className="mb-1 block text-sm font-medium">Replacement type</label>
              <select
                id="replacement-type"
                value={replacementType}
                onChange={(event) => setReplacementType(event.target.value as typeof replacementType)}
                className="w-full rounded-lg border p-3"
              >
                <option value="from_company">From Company — Receive replacement</option>
                <option value="to_customer">To Customer — Deliver replacement</option>
              </select>
            </div>

            <div>
              <label htmlFor="damage-report" className="mb-1 block text-sm font-medium">Approved Damage Report</label>
              <select
                id="damage-report"
                value={damageReportId}
                onChange={(event) => setDamageReportId(event.target.value)}
                required
                disabled={!damageReports.length || loading}
                className="w-full rounded-lg border p-3 disabled:bg-slate-100"
              >
                {damageReports.length === 0 && <option value="">No approved Damage Reports available</option>}
                {damageReports.map((report) => (
                  <option key={report.id} value={report.id}>
                    {report.report_no} — {report.product?.name ?? "Product"} ({report.quantity} units)
                  </option>
                ))}
              </select>
              {selectedReport && (
                <p className="mt-1 text-xs text-slate-500">
                  Original product: {selectedReport.product?.name ?? "Unknown"} · Maximum report quantity: {selectedReport.quantity}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="replacement-product" className="mb-1 block text-sm font-medium">Replacement product</label>
              <select
                id="replacement-product"
                value={replacementProductId}
                onChange={(event) => setReplacementProductId(event.target.value)}
                required
                disabled={!products.length || loading}
                className="w-full rounded-lg border p-3 disabled:bg-slate-100"
              >
                {products.length === 0 && <option value="">No active products available</option>}
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} — {product.sku}
                    {product.variant ? ` · ${product.variant}` : ""}
                    {product.colour ? ` · ${product.colour}` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="replacement-quantity" className="mb-1 block text-sm font-medium">Quantity</label>
              <input
                id="replacement-quantity"
                type="number"
                min="1"
                step="1"
                max={selectedReport?.quantity ?? undefined}
                required
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                className="w-full rounded-lg border p-3"
              />
            </div>

            <div>
              <label htmlFor="replacement-notes" className="mb-1 block text-sm font-medium">Notes (optional)</label>
              <textarea
                id="replacement-notes"
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Add reason or additional instructions..."
                className="w-full rounded-lg border p-3"
              />
            </div>

            <button
              type="submit"
              disabled={saving || loading || !damageReports.length || !products.length}
              className="w-full rounded-lg bg-[#294d2d] px-4 py-3 font-semibold text-white hover:bg-[#203e24] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving request..." : "Submit Replacement Request"}
            </button>
            <p className="text-xs text-slate-500">
              Creating a request does not change stock. Stock changes only when an authorized user confirms receipt or customer dispatch.
            </p>
          </form>
        </section>

        {editingRequest && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="edit-replacement-title">
            <form onSubmit={saveEditedRequest} className="w-full max-w-xl space-y-4 rounded-2xl bg-white p-6 shadow-xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="edit-replacement-title" className="text-xl font-bold">Edit Replacement Request</h2>
                  <p className="mt-1 text-sm text-slate-500">{editingRequest.request_no} · linked Damage Report: {editingRequest.damageReport?.report_no ?? "—"}</p>
                </div>
                <button type="button" onClick={() => setEditingRequest(null)} className="rounded-lg border px-3 py-1 text-sm hover:bg-slate-50">Close</button>
              </div>

              <div>
                <label htmlFor="edit-replacement-type" className="mb-1 block text-sm font-medium">Replacement type</label>
                <select id="edit-replacement-type" value={editType} onChange={(event) => setEditType(event.target.value as typeof editType)} className="w-full rounded-lg border p-3">
                  <option value="from_company">From Company — Receive replacement</option>
                  <option value="to_customer">To Customer — Deliver replacement</option>
                </select>
              </div>

              <div>
                <label htmlFor="edit-replacement-product" className="mb-1 block text-sm font-medium">Replacement product</label>
                <select id="edit-replacement-product" value={editProductId} onChange={(event) => setEditProductId(event.target.value)} required className="w-full rounded-lg border p-3">
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>{product.name} — {product.sku}{product.variant ? ` · ${product.variant}` : ""}{product.colour ? ` · ${product.colour}` : ""}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit-replacement-quantity" className="mb-1 block text-sm font-medium">Quantity (maximum {editingRequest.damageReport?.quantity ?? 0})</label>
                <input id="edit-replacement-quantity" type="number" min="1" step="1" max={editingRequest.damageReport?.quantity ?? undefined} value={editQuantity} onChange={(event) => setEditQuantity(event.target.value)} required className="w-full rounded-lg border p-3" />
              </div>

              <div>
                <label htmlFor="edit-replacement-notes" className="mb-1 block text-sm font-medium">Notes</label>
                <textarea id="edit-replacement-notes" rows={3} value={editNotes} onChange={(event) => setEditNotes(event.target.value)} className="w-full rounded-lg border p-3" />
              </div>

              <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Saving changes resets the request to Pending and clears previous approval and logistics details. Requests with stock movement history cannot be edited.</p>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingRequest(null)} className="rounded-lg border px-4 py-2 text-sm font-semibold hover:bg-slate-50">Cancel</button>
                <button type="submit" disabled={workingId === editingRequest.id || !products.length} className="rounded-lg bg-[#294d2d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#203e24] disabled:opacity-60">{workingId === editingRequest.id ? "Saving..." : "Save Changes"}</button>
              </div>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}
