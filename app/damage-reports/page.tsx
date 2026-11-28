"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  name: string;
  sku: string;
  variant: string | null;
  colour: string | null;
};

type Profile = {
  id: string;
  role: string;
  status: string;
  can_manage_damage_replacement: boolean;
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
  is_archived: boolean;
  archived_at: string | null;
  archived_by: string | null;
  archive_reason: string | null;
};

type DamageItem = {
  id: string;
  damage_report_id: string;
  damage_title: string;
  damage_description: string;
};

type ReportPhoto = {
  id: string;
  damage_report_id: string;
  damage_report_item_id: string | null;
  photo_url: string;
};

type ReportView = DamageReport & {
  product?: Product;
  items: DamageItem[];
  photos: { id: string; url: string }[];
};

const BUCKET = "damage-report-photos";

function formatDate(value: string) {
  if (!value) return "—";

  // Format the date string directly; avoid creating a Date during rendering.
  const [year, month, day] = value.slice(0, 10).split("-");
  const monthNames = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const monthIndex = Number(month) - 1;

  if (!year || !day || monthIndex < 0 || monthIndex > 11) return value;
  return `${day.padStart(2, "0")} ${monthNames[monthIndex]} ${year}`;
}

function makeReportNumber(dateValue: string) {
  // Use the selected damage date; report numbers are generated on form submission.
  const ymd = dateValue.replaceAll("-", "");
  return `DR-${ymd}-${crypto.randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
}

export default function DamageReportsPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [reports, setReports] = useState<ReportView[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [archiveFilter, setArchiveFilter] = useState("active");
  const [actionId, setActionId] = useState<string | null>(null);
  const [editingReport, setEditingReport] = useState<ReportView | null>(null);
  const [editProductId, setEditProductId] = useState("");
  const [editStage, setEditStage] = useState<"company_to_godown" | "godown_to_customer">("company_to_godown");
  const [editQuantity, setEditQuantity] = useState("1");
  const [editDamageDate, setEditDamageDate] = useState("");
  const [editDescription, setEditDescription] = useState("");

  const [productId, setProductId] = useState("");
  const [stage, setStage] = useState<"company_to_godown" | "godown_to_customer">("company_to_godown");
  const [quantity, setQuantity] = useState("1");
  const [damageDate, setDamageDate] = useState("");
  const [description, setDescription] = useState("");
  const [damageDetails, setDamageDetails] = useState([{ title: "", description: "" }]);
  const [photos, setPhotos] = useState<File[]>([]);

  const canManage =
    profile?.status === "approved" &&
    (profile.role === "admin" ||
      (profile.role === "employee" && profile.can_manage_damage_replacement));

  const loadPage = useCallback(async () => {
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
        .select("id, role, status, can_manage_damage_replacement")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) throw new Error(profileError.message);
      if (!currentProfile || currentProfile.status !== "approved") {
        router.replace("/pending");
        return;
      }

      setProfile(currentProfile as Profile);

      const [productResult, reportResult] = await Promise.all([
        supabase
          .from("products")
          .select("id, name, sku, variant, colour")
          .eq("is_active", true)
          .order("name"),
        supabase
          .from("damage_reports")
          .select(
            "id, report_no, product_id, damage_stage, quantity, description, damage_date, status, reported_by, reviewed_by, reviewed_at, review_note, created_at, is_archived, archived_at, archived_by, archive_reason"
          )
          .order("created_at", { ascending: false }),
      ]);

      if (productResult.error) throw new Error(productResult.error.message);
      if (reportResult.error) throw new Error(reportResult.error.message);

      const productRows = (productResult.data ?? []) as Product[];
      const reportRows = (reportResult.data ?? []) as DamageReport[];
      setProducts(productRows);
      setProductId((current) =>
        productRows.some((item) => item.id === current)
          ? current
          : productRows[0]?.id ?? ""
      );

      const reportIds = reportRows.map((report) => report.id);
      let itemRows: DamageItem[] = [];
      let photoRows: ReportPhoto[] = [];

      if (reportIds.length) {
        const [itemsResult, photosResult] = await Promise.all([
          supabase
            .from("damage_report_items")
            .select("id, damage_report_id, damage_title, damage_description")
            .in("damage_report_id", reportIds),
          supabase
            .from("damage_report_photos")
            .select("id, damage_report_id, damage_report_item_id, photo_url")
            .in("damage_report_id", reportIds),
        ]);

        if (itemsResult.error) throw new Error(itemsResult.error.message);
        if (photosResult.error) throw new Error(photosResult.error.message);
        itemRows = (itemsResult.data ?? []) as DamageItem[];
        photoRows = (photosResult.data ?? []) as ReportPhoto[];
      }

      const signedPhotoRows = await Promise.all(
        photoRows.map(async (photo) => {
          const { data, error: signedError } = await supabase.storage
            .from(BUCKET)
            .createSignedUrl(photo.photo_url, 60 * 30);
          return {
            id: photo.id,
            damage_report_id: photo.damage_report_id,
            url: signedError ? "" : data.signedUrl,
          };
        })
      );

      setReports(
        reportRows.map((report) => ({
          ...report,
          product: productRows.find((product) => product.id === report.product_id),
          items: itemRows.filter((item) => item.damage_report_id === report.id),
          photos: signedPhotoRows.filter(
            (photo) => photo.damage_report_id === report.id && photo.url
          ),
        }))
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load damage reports."
      );
    } finally {
      setLoading(false);
    }
  }, [router, supabase]);

  useEffect(() => {
    // Initialize today's date after hydration to avoid prerender-time Date values.
    const today = new Date();
    const localToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

    const timer = window.setTimeout(() => {
      setDamageDate((current) => current || localToday);
      void loadPage();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadPage]);

  const filteredReports = useMemo(() => {
    const term = search.trim().toLowerCase();
    return reports.filter((report) => {
      const matchesStatus =
        statusFilter === "all" || report.status === statusFilter;
      const matchesArchive =
        archiveFilter === "all" ||
        (archiveFilter === "active" && !report.is_archived) ||
        (archiveFilter === "archived" && report.is_archived);
      const matchesSearch =
        !term ||
        report.report_no.toLowerCase().includes(term) ||
        (report.product?.name ?? "").toLowerCase().includes(term) ||
        (report.product?.sku ?? "").toLowerCase().includes(term) ||
        report.description.toLowerCase().includes(term);
      return matchesStatus && matchesArchive && matchesSearch;
    });
  }, [reports, search, statusFilter, archiveFilter]);

  function updateDamageDetail(
    index: number,
    field: "title" | "description",
    value: string
  ) {
    setDamageDetails((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      )
    );
  }

  async function createReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    const qty = Number(quantity);
    const validDetails = damageDetails.filter(
      (item) => item.title.trim() && item.description.trim()
    );

    if (!productId) {
      setError("Please select a product.");
      return;
    }
    if (!Number.isSafeInteger(qty) || qty <= 0) {
      setError("Quantity must be a positive whole number.");
      return;
    }
    if (!damageDate) {
      setError("Please select the damage date.");
      return;
    }
    if (!description.trim()) {
      setError("Please describe the damage incident.");
      return;
    }
    if (damageDetails.some((item) => (item.title.trim() || item.description.trim()) && (!item.title.trim() || !item.description.trim()))) {
      setError("For each damage detail, enter both a title and description, or leave both blank.");
      return;
    }
    if (photos.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type))) {
      setError("Only JPG, PNG and WEBP photos are allowed.");
      return;
    }
    if (photos.some((file) => file.size > 5 * 1024 * 1024)) {
      setError("Each photo must be 5 MB or smaller.");
      return;
    }

    setSaving(true);

    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) throw new Error("Your session has expired. Please log in again.");

      const reportNo = makeReportNumber(damageDate);
      const { data: report, error: insertError } = await supabase
        .from("damage_reports")
        .insert({
          report_no: reportNo,
          product_id: productId,
          damage_stage: stage,
          quantity: qty,
          description: description.trim(),
          damage_date: damageDate,
          reported_by: authData.user.id,
        })
        .select("id")
        .single();

      if (insertError) throw new Error(insertError.message);

      const reportId = report.id as string;

      if (validDetails.length) {
        const { error: itemError } = await supabase
          .from("damage_report_items")
          .insert(
            validDetails.map((item) => ({
              damage_report_id: reportId,
              damage_title: item.title.trim(),
              damage_description: item.description.trim(),
            }))
          );
        if (itemError) {
          throw new Error(`Report created, but damage details could not be saved: ${itemError.message}`);
        }
      }

      if (photos.length) {
        const photoRecords: {
          damage_report_id: string;
          photo_url: string;
          uploaded_by: string;
        }[] = [];

        for (const file of photos) {
          const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          const path = `${reportId}/${crypto.randomUUID()}-${safeName}`;
          const { error: uploadError } = await supabase.storage
            .from(BUCKET)
            .upload(path, file, { contentType: file.type, upsert: false });

          if (uploadError) {
            throw new Error(`Report saved, but photo upload failed: ${uploadError.message}`);
          }

          photoRecords.push({
            damage_report_id: reportId,
            photo_url: path,
            uploaded_by: authData.user.id,
          });
        }

        const { error: photoInsertError } = await supabase
          .from("damage_report_photos")
          .insert(photoRecords);

        if (photoInsertError) {
          throw new Error(`Report saved, but photo records could not be saved: ${photoInsertError.message}`);
        }
      }

      setMessage(`Damage report ${reportNo} created successfully.`);
      setQuantity("1");
      setDescription("");
      setDamageDetails([{ title: "", description: "" }]);
      setPhotos([]);
      const fileInput = document.getElementById("damage-photos") as HTMLInputElement | null;
      if (fileInput) fileInput.value = "";
      await loadPage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create damage report.");
    } finally {
      setSaving(false);
    }
  }

  function openEdit(report: ReportView) {
    if (!canManage || report.is_archived) return;
    setEditingReport(report);
    setEditProductId(report.product_id);
    setEditStage(report.damage_stage);
    setEditQuantity(String(report.quantity));
    setEditDamageDate(report.damage_date);
    setEditDescription(report.description);
    setError("");
    setMessage("");
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || !editingReport || actionId) return;

    const qty = Number(editQuantity);
    if (!Number.isSafeInteger(qty) || qty <= 0) {
      setError("Quantity must be a positive whole number.");
      return;
    }
    if (!editProductId || !editDamageDate || !editDescription.trim()) {
      setError("Please complete all required edit fields.");
      return;
    }

    setActionId(editingReport.id);
    setError("");
    setMessage("");
    try {
      const { error: editError } = await supabase.rpc("update_damage_report", {
        p_report_id: editingReport.id,
        p_product_id: editProductId,
        p_damage_stage: editStage,
        p_quantity: qty,
        p_damage_date: editDamageDate,
        p_description: editDescription.trim(),
      });
      if (editError) throw new Error(editError.message);

      setEditingReport(null);
      setMessage(`${editingReport.report_no} updated. It is now Pending review.`);
      await loadPage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to edit damage report.");
    } finally {
      setActionId(null);
    }
  }

  async function setReportArchive(report: ReportView, archive: boolean) {
    if (!canManage || actionId) return;
    const reason = archive
      ? window.prompt(`Optional archive reason for ${report.report_no}:`, "")
      : null;
    if (archive && reason === null) return;

    const confirmed = archive
      ? window.confirm(`Archive ${report.report_no}? It will be hidden from the active reports list.`)
      : window.confirm(`Restore ${report.report_no} to the active reports list?`);
    if (!confirmed) return;

    setActionId(report.id);
    setError("");
    setMessage("");
    try {
      const { error: archiveError } = await supabase.rpc("set_damage_report_archive", {
        p_report_id: report.id,
        p_archive: archive,
        p_reason: reason?.trim() || null,
      });
      if (archiveError) throw new Error(archiveError.message);
      setMessage(`${report.report_no} ${archive ? "archived" : "restored"} successfully.`);
      await loadPage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update archive status.");
    } finally {
      setActionId(null);
    }
  }

  async function deleteReport(report: ReportView) {
    if (!canManage || actionId) return;
    const confirmed = window.confirm(
      `Permanently delete ${report.report_no}? This cannot be undone. Reports with photos, replacement requests or stock movements cannot be deleted; archive them instead.`
    );
    if (!confirmed) return;

    setActionId(report.id);
    setError("");
    setMessage("");
    try {
      const { error: deleteError } = await supabase.rpc("delete_damage_report", {
        p_report_id: report.id,
      });
      if (deleteError) throw new Error(deleteError.message);
      setMessage(`${report.report_no} permanently deleted.`);
      await loadPage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete damage report.");
    } finally {
      setActionId(null);
    }
  }

  async function reviewReport(report: ReportView, decision: "approved" | "rejected") {
    if (!canManage || reviewingId) return;

    const note = window.prompt(
      decision === "approved" ? "Optional approval note:" : "Please enter a rejection reason:"
    );
    if (note === null) return;
    if (decision === "rejected" && !note.trim()) {
      setError("A rejection reason is required.");
      return;
    }

    setReviewingId(report.id);
    setError("");
    setMessage("");

    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) throw new Error("Your session has expired. Please log in again.");

      const { error: updateError } = await supabase
        .from("damage_reports")
        .update({
          status: decision,
          reviewed_by: authData.user.id,
          reviewed_at: new Date().toISOString(),
          review_note: note.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", report.id)
        .eq("status", "pending");

      if (updateError) throw new Error(updateError.message);

      setMessage(`${report.report_no} ${decision}.`);
      await loadPage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update report status.");
    } finally {
      setReviewingId(null);
    }
  }

  const pendingCount = reports.filter((report) => report.status === "pending").length;
  const approvedCount = reports.filter((report) => report.status === "approved").length;
  const rejectedCount = reports.filter((report) => report.status === "rejected").length;

  return (
    <main className="min-h-screen bg-slate-50 p-4 text-slate-800 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/" className="text-sm text-blue-700 hover:underline">
              ← Back to Dashboard
            </Link>
            <h1 className="mt-3 text-3xl font-bold">Damage Reports</h1>
            <p className="mt-1 text-sm text-slate-500">
              Record and review damage incidents for FeatherLite products
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadPage()}
            disabled={loading}
            className="rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-60"
          >
            {loading ? "Refreshing..." : "Refresh Reports"}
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
            { label: "Total Reports", value: reports.length },
            { label: "Pending Review", value: pendingCount },
            { label: "Approved", value: approvedCount },
            { label: "Rejected", value: rejectedCount },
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
              <h2 className="text-xl font-semibold">Damage Report Register</h2>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search report, product or SKU..."
                  className="w-full rounded-lg border px-3 py-2 text-sm sm:w-64"
                />
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className="rounded-lg border px-3 py-2 text-sm"
                  aria-label="Filter reports by status"
                >
                  <option value="all">All statuses</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
                <select
                  value={archiveFilter}
                  onChange={(event) => setArchiveFilter(event.target.value)}
                  className="rounded-lg border px-3 py-2 text-sm"
                  aria-label="Filter active or archived reports"
                >
                  <option value="active">Active reports</option>
                  <option value="archived">Archived reports</option>
                  <option value="all">All reports</option>
                </select>
              </div>
            </div>

            {loading ? (
              <p className="p-6 text-center text-sm text-slate-500">Loading damage reports...</p>
            ) : filteredReports.length === 0 ? (
              <p className="rounded-lg bg-slate-50 p-6 text-center text-sm text-slate-500">
                No damage reports found.
              </p>
            ) : (
              <div className="space-y-4">
                {filteredReports.map((report) => (
                  <article key={report.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">{report.report_no}</p>
                        <p className="mt-1 text-sm text-slate-600">
                          {report.product?.name ?? "Unknown product"} · {report.product?.sku ?? "SKU unavailable"}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          report.status === "approved"
                            ? "bg-green-100 text-green-700"
                            : report.status === "rejected"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {report.status.toUpperCase()}
                      </span>
                    </div>
                    {report.is_archived && (
                      <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs text-slate-600">
                        Archived{report.archived_at ? ` on ${formatDate(report.archived_at)}` : ""}
                        {report.archive_reason ? ` · Reason: ${report.archive_reason}` : ""}
                      </div>
                    )}

                    <div className="mt-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-3">
                      <p><span className="text-slate-400">Stage:</span> {report.damage_stage === "company_to_godown" ? "Company → Our Godown" : "Our Godown → Customer"}</p>
                      <p><span className="text-slate-400">Quantity:</span> {report.quantity}</p>
                      <p><span className="text-slate-400">Damage date:</span> {formatDate(report.damage_date)}</p>
                    </div>

                    <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{report.description}</p>

                    {report.items.length > 0 && (
                      <div className="mt-3 space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Damage details</p>
                        {report.items.map((item) => (
                          <div key={item.id} className="rounded-lg bg-slate-50 p-3">
                            <p className="text-sm font-semibold">{item.damage_title}</p>
                            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{item.damage_description}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {report.photos.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {report.photos.map((photo) => (
                          <a
                            key={photo.id}
                            href={photo.url}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg border px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50"
                          >
                            View photo
                          </a>
                        ))}
                      </div>
                    )}

                    {report.review_note && (
                      <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                        <strong>Review note:</strong> {report.review_note}
                      </p>
                    )}

                    {canManage && (
                      <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
                        {!report.is_archived && report.status === "pending" && (
                          <>
                            <button
                              type="button"
                              disabled={reviewingId === report.id || actionId === report.id}
                              onClick={() => void reviewReport(report, "approved")}
                              className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-60"
                            >
                              {reviewingId === report.id ? "Saving..." : "Approve"}
                            </button>
                            <button
                              type="button"
                              disabled={reviewingId === report.id || actionId === report.id}
                              onClick={() => void reviewReport(report, "rejected")}
                              className="rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {!report.is_archived ? (
                          <>
                            <button
                              type="button"
                              disabled={actionId === report.id}
                              onClick={() => openEdit(report)}
                              className="rounded-lg border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-60"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={actionId === report.id}
                              onClick={() => void setReportArchive(report, true)}
                              className="rounded-lg border border-amber-200 px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-60"
                            >
                              {actionId === report.id ? "Working..." : "Archive"}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={actionId === report.id}
                            onClick={() => void setReportArchive(report, false)}
                            className="rounded-lg border border-green-200 px-4 py-2 text-sm font-semibold text-green-700 hover:bg-green-50 disabled:opacity-60"
                          >
                            {actionId === report.id ? "Working..." : "Restore"}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={actionId === report.id}
                          onClick={() => void deleteReport(report)}
                          className="rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={createReport} className="space-y-4 rounded-xl border bg-white p-5 shadow-sm">
            <div>
              <h2 className="text-xl font-semibold">Create Damage Report</h2>
              <p className="mt-1 text-sm text-slate-500">One report represents one product and one incident.</p>
            </div>

            <div>
              <label htmlFor="damage-stage" className="mb-1 block text-sm font-medium">Damage stage</label>
              <select
                id="damage-stage"
                value={stage}
                onChange={(event) => setStage(event.target.value as typeof stage)}
                className="w-full rounded-lg border p-3"
              >
                <option value="company_to_godown">Company → Our Godown</option>
                <option value="godown_to_customer">Our Godown → Customer</option>
              </select>
            </div>

            <div>
              <label htmlFor="damage-product" className="mb-1 block text-sm font-medium">Product / SKU</label>
              <select
                id="damage-product"
                value={productId}
                onChange={(event) => setProductId(event.target.value)}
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

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="damage-quantity" className="mb-1 block text-sm font-medium">Quantity</label>
                <input
                  id="damage-quantity"
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  className="w-full rounded-lg border p-3"
                />
              </div>
              <div>
                <label htmlFor="damage-date" className="mb-1 block text-sm font-medium">Damage date</label>
                <input
                  id="damage-date"
                  type="date"
                  required
                  value={damageDate}
                  onChange={(event) => setDamageDate(event.target.value)}
                  className="w-full rounded-lg border p-3"
                />
              </div>
            </div>

            <div>
              <label htmlFor="damage-description" className="mb-1 block text-sm font-medium">Incident description</label>
              <textarea
                id="damage-description"
                required
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Explain when and how the damage was noticed..."
                className="w-full rounded-lg border p-3"
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm font-medium">Individual damage details (optional)</label>
                <button
                  type="button"
                  onClick={() => setDamageDetails((current) => [...current, { title: "", description: "" }])}
                  className="text-sm font-semibold text-blue-700 hover:underline"
                >
                  + Add detail
                </button>
              </div>
              {damageDetails.map((item, index) => (
                <div key={index} className="space-y-2 rounded-lg border p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">Damage detail {index + 1}</span>
                    {damageDetails.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setDamageDetails((current) => current.filter((_, i) => i !== index))}
                        className="text-xs font-medium text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    value={item.title}
                    onChange={(event) => updateDamageDetail(index, "title", event.target.value)}
                    placeholder="Damage title (e.g. Armrest broken)"
                    className="w-full rounded-lg border p-2.5 text-sm"
                  />
                  <textarea
                    rows={2}
                    value={item.description}
                    onChange={(event) => updateDamageDetail(index, "description", event.target.value)}
                    placeholder="Describe this specific damage..."
                    className="w-full rounded-lg border p-2.5 text-sm"
                  />
                </div>
              ))}
            </div>

            <div>
              <label htmlFor="damage-photos" className="mb-1 block text-sm font-medium">Photos (optional)</label>
              <input
                id="damage-photos"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={(event) => setPhotos(Array.from(event.target.files ?? []))}
                className="w-full rounded-lg border p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2"
              />
              <p className="mt-1 text-xs text-slate-500">JPG, PNG or WEBP · Maximum 5 MB per photo.</p>
              {photos.length > 0 && (
                <p className="mt-1 text-xs text-slate-600">{photos.length} photo(s) selected.</p>
              )}
            </div>

            <button
              type="submit"
              disabled={saving || loading || !products.length}
              className="w-full rounded-lg bg-[#294d2d] px-4 py-3 font-semibold text-white hover:bg-[#203e24] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving report..." : "Submit Damage Report"}
            </button>
            <p className="text-xs text-slate-500">
              New reports are submitted as Pending. Stock quantities are not changed by report submission or approval.
            </p>
          </form>
        </section>

        {editingReport && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
            <form
              onSubmit={saveEdit}
              className="my-8 w-full max-w-2xl space-y-4 rounded-2xl bg-white p-6 shadow-xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold">Edit Damage Report</h2>
                  <p className="mt-1 text-sm text-slate-500">{editingReport.report_no}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingReport(null)}
                  className="rounded-lg border px-3 py-1.5 text-sm hover:bg-slate-50"
                >
                  Close
                </button>
              </div>

              <div>
                <label htmlFor="edit-damage-stage" className="mb-1 block text-sm font-medium">Damage stage</label>
                <select
                  id="edit-damage-stage"
                  value={editStage}
                  onChange={(event) => setEditStage(event.target.value as typeof editStage)}
                  className="w-full rounded-lg border p-3"
                >
                  <option value="company_to_godown">Company → Our Godown</option>
                  <option value="godown_to_customer">Our Godown → Customer</option>
                </select>
              </div>

              <div>
                <label htmlFor="edit-damage-product" className="mb-1 block text-sm font-medium">Product / SKU</label>
                <select
                  id="edit-damage-product"
                  value={editProductId}
                  onChange={(event) => setEditProductId(event.target.value)}
                  required
                  className="w-full rounded-lg border p-3"
                >
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} — {product.sku}
                      {product.variant ? ` · ${product.variant}` : ""}
                      {product.colour ? ` · ${product.colour}` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="edit-damage-quantity" className="mb-1 block text-sm font-medium">Quantity</label>
                  <input
                    id="edit-damage-quantity"
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={editQuantity}
                    onChange={(event) => setEditQuantity(event.target.value)}
                    className="w-full rounded-lg border p-3"
                  />
                </div>
                <div>
                  <label htmlFor="edit-damage-date" className="mb-1 block text-sm font-medium">Damage date</label>
                  <input
                    id="edit-damage-date"
                    type="date"
                    required
                    value={editDamageDate}
                    onChange={(event) => setEditDamageDate(event.target.value)}
                    className="w-full rounded-lg border p-3"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="edit-damage-description" className="mb-1 block text-sm font-medium">Incident description</label>
                <textarea
                  id="edit-damage-description"
                  required
                  rows={4}
                  value={editDescription}
                  onChange={(event) => setEditDescription(event.target.value)}
                  className="w-full rounded-lg border p-3"
                />
              </div>

              <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                Existing individual damage details and photos will be preserved. Saving changes sends this report back to Pending review. Reports linked to stock movements or replacement requests cannot be edited.
              </p>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingReport(null)}
                  className="rounded-lg border px-4 py-2 text-sm font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionId === editingReport.id}
                  className="rounded-lg bg-[#294d2d] px-5 py-2 text-sm font-semibold text-white hover:bg-[#203e24] disabled:opacity-60"
                >
                  {actionId === editingReport.id ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}
