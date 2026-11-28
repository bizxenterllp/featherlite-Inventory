
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type InvoiceStatus = "draft" | "finalized" | "cancelled";
type InvoiceType = "tax_invoice" | "proforma";

type Invoice = {
  id: string;
  invoice_no: string | null;
  invoice_type: InvoiceType;
  sales_order_id: string;
  customer_id: string;
  invoice_date: string;
  due_date: string | null;
  status: InvoiceStatus;
  customer_name: string | null;
  customer_gstin: string | null;
  billing_address: string | null;
  billing_city: string | null;
  billing_state: string | null;
  billing_pincode: string | null;
  delivery_address: string | null;
  delivery_city: string | null;
  delivery_state: string | null;
  delivery_pincode: string | null;
  place_of_supply: string | null;
  payment_terms: string | null;
  notes: string | null;
  subtotal: number | null;
  discount_total: number | null;
  taxable_total: number | null;
  cgst_total: number | null;
  sgst_total: number | null;
  igst_total: number | null;
  round_off: number | null;
  grand_total: number | null;
  created_at: string;
};

type InvoiceItem = {
  id: string;
  invoice_id: string;
  product_id: string | null;
  description: string;
  sku: string | null;
  hsn_code: string | null;
  quantity: number;
  unit: string;
  unit_price: number;
  discount_type: string;
  discount_value: number;
  discount_amount: number;
  taxable_value: number;
  gst_rate: number;
  cgst_rate: number;
  cgst_amount: number;
  sgst_rate: number;
  sgst_amount: number;
  igst_rate: number;
  igst_amount: number;
  line_total: number;
};

const money = (value: number | null | undefined) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const dateText = (value: string | null) => {
  if (!value) return "—";
  return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString("en-IN");
};

const statusLabel = (status: string) => {
  if (status === "draft") return "Draft";
  if (status === "finalized") return "Finalized";
  return "Cancelled";
};

export default function InvoicesPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [canFinalizeInvoices, setCanFinalizeInvoices] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [editMode, setEditMode] = useState(false);
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [itemEditMode, setItemEditMode] = useState(false);
  const [draftItems, setDraftItems] = useState<InvoiceItem[]>([]);
  const [savingItems, setSavingItems] = useState(false);
  const [editData, setEditData] = useState({
    invoice_date: "",
    due_date: "",
    customer_name: "",
    customer_gstin: "",
    billing_address: "",
    billing_city: "",
    billing_state: "",
    billing_pincode: "",
    delivery_address: "",
    delivery_city: "",
    delivery_state: "",
    delivery_pincode: "",
    place_of_supply: "",
    payment_terms: "",
    notes: "",
  });

  const loadInvoices = useCallback(async () => {
    // Authentication is checked before changing React state. This also keeps
    // the initial useEffect call free of synchronous state updates.
    const { data: authData, error: authError } = await supabase.auth.getUser();

    if (authError || !authData.user) {
      router.push("/login");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role,status,can_approve_invoices")
        .eq("id", authData.user.id)
        .single();

      if (profileError || !profile || profile.status !== "approved") {
        setCanFinalizeInvoices(false);
        router.push("/pending");
        return;
      }

      // Admin can always finalize. Employees need explicit Admin permission.
      setCanFinalizeInvoices(
        profile.role === "admin" ||
          (profile.role === "employee" &&
            profile.can_approve_invoices === true)
      );

      const { data, error: invoiceError } = await supabase
        .from("invoices")
        .select("*")
        .order("created_at", { ascending: false });

      if (invoiceError) {
        setError(invoiceError.message);
        setInvoices([]);
      } else {
        setInvoices((data || []) as Invoice[]);
      }
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load invoices."
      );
      setInvoices([]);
    } finally {
      setLoading(false);
    }
  }, [router, supabase]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadInvoices();
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [loadInvoices]);

  const filteredInvoices = useMemo(() => {
    const term = search.trim().toLowerCase();

    return invoices.filter((invoice) => {
      const matchesSearch =
        !term ||
        (invoice.invoice_no || "").toLowerCase().includes(term) ||
        (invoice.customer_name || "").toLowerCase().includes(term) ||
        invoice.id.toLowerCase().includes(term);

      const matchesStatus =
        statusFilter === "all" || invoice.status === statusFilter;

      const matchesType =
        typeFilter === "all" || invoice.invoice_type === typeFilter;

      return matchesSearch && matchesStatus && matchesType;
    });
  }, [invoices, search, statusFilter, typeFilter]);

  const totals = useMemo(() => {
    return {
      all: invoices.length,
      draft: invoices.filter((item) => item.status === "draft").length,
      finalized: invoices.filter((item) => item.status === "finalized").length,
      value: invoices
        .filter((item) => item.status === "finalized")
        .reduce((sum, item) => sum + Number(item.grand_total || 0), 0),
    };
  }, [invoices]);

  const openInvoice = async (invoice: Invoice) => {
    setSelectedInvoice(invoice);
    setItems([]);
    setEditMode(false);
    setNotice("");
    setError("");
    setDetailsLoading(true);

    const { data, error: itemError } = await supabase
      .from("invoice_items")
      .select("*")
      .eq("invoice_id", invoice.id)
      .order("created_at", { ascending: true });

    if (itemError) {
      setError(itemError.message);
    } else {
      setItems((data || []) as InvoiceItem[]);
      setDraftItems((data || []) as InvoiceItem[]);
      setItemEditMode(false);
    }

    setEditData({
      invoice_date: invoice.invoice_date || "",
      due_date: invoice.due_date || "",
      customer_name: invoice.customer_name || "",
      customer_gstin: invoice.customer_gstin || "",
      billing_address: invoice.billing_address || "",
      billing_city: invoice.billing_city || "",
      billing_state: invoice.billing_state || "",
      billing_pincode: invoice.billing_pincode || "",
      delivery_address: invoice.delivery_address || "",
      delivery_city: invoice.delivery_city || "",
      delivery_state: invoice.delivery_state || "",
      delivery_pincode: invoice.delivery_pincode || "",
      place_of_supply: invoice.place_of_supply || "",
      payment_terms: invoice.payment_terms || "",
      notes: invoice.notes || "",
    });

    setDetailsLoading(false);
  };

  const updateEditField = (field: keyof typeof editData, value: string) => {
    setEditData((previous) => ({ ...previous, [field]: value }));
  };

  const saveDraft = async () => {
    if (!selectedInvoice || selectedInvoice.status !== "draft") return;

    if (!editData.customer_name.trim()) {
      setError("Customer name is required.");
      return;
    }

    if (!editData.place_of_supply.trim()) {
      setError("Place of Supply is required before saving.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      // Save the ordinary invoice header fields first. Place of Supply is
      // deliberately handled by the database RPC below so GST and totals
      // are recalculated together with the Place of Supply change.
      const { data: updatedHeader, error: updateError } = await supabase
        .from("invoices")
        .update({
          invoice_date: editData.invoice_date,
          due_date: editData.due_date || null,
          customer_name: editData.customer_name.trim(),
          customer_gstin: editData.customer_gstin.trim() || null,
          billing_address: editData.billing_address.trim() || null,
          billing_city: editData.billing_city.trim() || null,
          billing_state: editData.billing_state.trim() || null,
          billing_pincode: editData.billing_pincode.trim() || null,
          delivery_address: editData.delivery_address.trim() || null,
          delivery_city: editData.delivery_city.trim() || null,
          delivery_state: editData.delivery_state.trim() || null,
          delivery_pincode: editData.delivery_pincode.trim() || null,
          payment_terms: editData.payment_terms.trim() || null,
          notes: editData.notes.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", selectedInvoice.id)
        .eq("status", "draft")
        .select("id")
        .maybeSingle();

      if (updateError) throw updateError;
      if (!updatedHeader) {
        throw new Error("This invoice is no longer a draft. Refresh and try again.");
      }

      // This secured RPC updates Place of Supply, CGST/SGST/IGST rates and
      // amounts, line totals, invoice totals and round-off in one transaction.
      const { data: taxResult, error: taxError } = await supabase.rpc(
        "update_draft_invoice_place_of_supply",
        {
          p_invoice_id: selectedInvoice.id,
          p_place_of_supply: editData.place_of_supply.trim(),
        }
      );

      if (taxError) throw taxError;
      if (taxResult && taxResult.success === false) {
        throw new Error("GST recalculation could not be completed.");
      }

      // Read back the committed values instead of estimating totals in the UI.
      const [
        { data: refreshedInvoice, error: invoiceRefreshError },
        { data: refreshedItems, error: itemsRefreshError },
      ] = await Promise.all([
        supabase
          .from("invoices")
          .select("*")
          .eq("id", selectedInvoice.id)
          .single(),
        supabase
          .from("invoice_items")
          .select("*")
          .eq("invoice_id", selectedInvoice.id)
          .order("created_at", { ascending: true }),
      ]);

      if (invoiceRefreshError) throw invoiceRefreshError;
      if (itemsRefreshError) throw itemsRefreshError;

      const savedInvoice = refreshedInvoice as Invoice;
      const savedItems = (refreshedItems || []) as InvoiceItem[];

      setSelectedInvoice(savedInvoice);
      setItems(savedItems);
      setDraftItems(savedItems);
      setEditMode(false);
      setNotice(
        `Draft details saved and GST recalculated successfully. ${
          taxResult?.tax_type === "CGST_SGST"
            ? "CGST + SGST applied."
            : taxResult?.tax_type === "IGST"
              ? "IGST applied."
              : ""
        }`
      );
      await loadInvoices();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save draft details and recalculate GST."
      );

      // Refresh the open invoice in case the header save succeeded but the
      // GST RPC or a later refresh failed, so the screen never shows guessed data.
      const [{ data: latestInvoice }, { data: latestItems }] = await Promise.all([
        supabase
          .from("invoices")
          .select("*")
          .eq("id", selectedInvoice.id)
          .single(),
        supabase
          .from("invoice_items")
          .select("*")
          .eq("invoice_id", selectedInvoice.id)
          .order("created_at", { ascending: true }),
      ]);

      if (latestInvoice) setSelectedInvoice(latestInvoice as Invoice);
      if (latestItems) {
        setItems(latestItems as InvoiceItem[]);
        setDraftItems(latestItems as InvoiceItem[]);
      }
      await loadInvoices();
    } finally {
      setSaving(false);
    }
  };

  const finalizeInvoice = async () => {
    if (!selectedInvoice || selectedInvoice.status !== "draft") return;

    // Client-side pre-checks improve feedback. The database RPC remains the
    // authoritative validation and numbering mechanism.
    if (!selectedInvoice.customer_name?.trim()) {
      setError("Customer name is required before finalizing.");
      return;
    }

    if (!selectedInvoice.place_of_supply?.trim()) {
      setError("Place of Supply is required before finalizing.");
      return;
    }

    if (items.length === 0) {
      setError("Add at least one invoice item before finalizing.");
      return;
    }

    const invalidItem = items.find(
      (item) =>
        !Number.isInteger(Number(item.quantity)) ||
        Number(item.quantity) < 1 ||
        !Number.isFinite(Number(item.unit_price)) ||
        Number(item.unit_price) < 0 ||
        !Number.isFinite(Number(item.gst_rate)) ||
        Number(item.gst_rate) < 0
    );

    if (invalidItem) {
      setError(`Please verify quantity, base price and GST for ${invalidItem.description}.`);
      return;
    }

    const confirmed = window.confirm(
      `Finalize this ${selectedInvoice.invoice_type === "tax_invoice" ? "Tax Invoice" : "Proforma Invoice"}? The system will generate its official number and lock this draft against normal editing. This action cannot be undone.`
    );

    if (!confirmed) return;

    setFinalizing(true);
    setError("");
    setNotice("");

    const { data, error: finalizeError } = await supabase.rpc(
      "finalize_invoice",
      { p_invoice_id: selectedInvoice.id }
    );

    if (finalizeError) {
      setError(finalizeError.message);
      setFinalizing(false);
      return;
    }

    const { data: updatedInvoice, error: refreshError } = await supabase
      .from("invoices")
      .select("*")
      .eq("id", selectedInvoice.id)
      .single();

    if (refreshError) {
      setNotice(
        "Invoice finalized successfully. Please refresh the page to see its latest details."
      );
    } else {
      setSelectedInvoice(updatedInvoice as Invoice);
      setNotice(
        `Invoice finalized successfully. Invoice number: ${
          updatedInvoice.invoice_no || data?.invoice_no || "Generated"
        }`
      );
    }

    setEditMode(false);
    await loadInvoices();
    setFinalizing(false);
  };

  const updateDraftItem = (
    itemId: string,
    field: "quantity" | "unit_price" | "discount_type" | "discount_value",
    value: string
  ) => {
    setDraftItems((previous) =>
      previous.map((item) => {
        if (item.id !== itemId) return item;

        if (field === "discount_type") {
          return { ...item, discount_type: value };
        }

        return { ...item, [field]: Number(value) };
      })
    );
  };

  const saveInvoiceItems = async () => {
    if (!selectedInvoice || selectedInvoice.status !== "draft") return;

    setError("");
    setNotice("");

    for (const item of draftItems) {
      if (!Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1) {
        setError(`Enter a valid whole-number quantity for ${item.description}.`);
        return;
      }

      if (!Number.isFinite(Number(item.unit_price)) || Number(item.unit_price) < 0) {
        setError(`Enter a valid base price for ${item.description}.`);
        return;
      }

      if (!Number.isFinite(Number(item.discount_value)) || Number(item.discount_value) < 0) {
        setError(`Enter a valid discount for ${item.description}.`);
        return;
      }

      if (item.discount_type === "percentage" && Number(item.discount_value) > 100) {
        setError(`Discount percentage cannot exceed 100 for ${item.description}.`);
        return;
      }

      if (
        item.discount_type === "amount" &&
        Number(item.discount_value) > Number(item.unit_price)
      ) {
        setError(`Per-unit discount cannot exceed unit price for ${item.description}.`);
        return;
      }
    }

    setSavingItems(true);

    try {
      const { error: rpcError } = await supabase.rpc(
        "update_draft_invoice_items",
        {
          p_invoice_id: selectedInvoice.id,
          p_items: draftItems.map((item) => ({
            id: item.id,
            quantity: Number(item.quantity),
            unit_price: Number(item.unit_price),
            discount_type: item.discount_type,
            discount_value: Number(item.discount_value),
          })),
        }
      );

      if (rpcError) throw rpcError;

      // Read the committed database values so the screen always reflects
      // the same atomic update that was completed by the SQL function.
      const [
        { data: refreshedItems, error: refreshedItemsError },
        { data: refreshedInvoice, error: refreshedInvoiceError },
      ] = await Promise.all([
        supabase
          .from("invoice_items")
          .select("*")
          .eq("invoice_id", selectedInvoice.id)
          .order("created_at", { ascending: true }),
        supabase
          .from("invoices")
          .select("*")
          .eq("id", selectedInvoice.id)
          .single(),
      ]);

      if (refreshedItemsError) throw refreshedItemsError;
      if (refreshedInvoiceError) throw refreshedInvoiceError;

      const savedItems = (refreshedItems || []) as InvoiceItem[];
      setItems(savedItems);
      setDraftItems(savedItems);
      setSelectedInvoice(refreshedInvoice as Invoice);
      setItemEditMode(false);
      setNotice("Invoice items and GST totals updated successfully.");
      await loadInvoices();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save invoice items."
      );
    } finally {
      setSavingItems(false);
    }
  };

  const closeDetails = () => {
    setSelectedInvoice(null);
    setItems([]);
    setEditMode(false);
    setItemEditMode(false);
    setDraftItems([]);
    setNotice("");
    setError("");
  };

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-7">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-blue-700">
              BIZX ENTERPRISES LLP
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              Invoices
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage tax invoices and proforma invoices.
            </p>
          </div>

          <button
            onClick={() => void loadInvoices()}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-100"
          >
            ↻ Refresh
          </button>
        </div>

        {error && !selectedInvoice && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Invoices</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {totals.all}
            </p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Draft Invoices</p>
            <p className="mt-2 text-2xl font-bold text-amber-600">
              {totals.draft}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Finalized Invoices</p>
            <p className="mt-2 text-2xl font-bold text-emerald-600">
              {totals.finalized}
            </p>
          </div>

          <div className="rounded-xl border border-blue-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Finalized Invoice Value</p>
            <p className="mt-2 text-2xl font-bold text-blue-700">
              {money(totals.value)}
            </p>
          </div>
        </div>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 md:flex-row">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search invoice number, customer..."
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-500"
            >
              <option value="all">All Status</option>
              <option value="draft">Draft</option>
              <option value="finalized">Finalized</option>
              <option value="cancelled">Cancelled</option>
            </select>

            <select
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-500"
            >
              <option value="all">All Types</option>
              <option value="tax_invoice">Tax Invoice</option>
              <option value="proforma">Proforma Invoice</option>
            </select>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Loading invoices...
            </div>
          ) : filteredInvoices.length === 0 ? (
            <div className="p-12 text-center">
              <div className="text-4xl">▤</div>
              <h3 className="mt-3 font-semibold text-slate-800">
                No invoices found
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Invoices generated from Sales Orders will appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-212.5 text-left text-sm">
                <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-5 py-4">Invoice Number</th>
                    <th className="px-5 py-4">Customer</th>
                    <th className="px-5 py-4">Type</th>
                    <th className="px-5 py-4">Invoice Date</th>
                    <th className="px-5 py-4 text-right">Amount</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInvoices.map((invoice) => (
                    <tr key={invoice.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4 font-semibold text-slate-800">
                        {invoice.invoice_no || "Not generated"}
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-slate-800">
                          {invoice.customer_name || "Customer"}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {invoice.customer_gstin || "GSTIN not provided"}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {invoice.invoice_type === "tax_invoice"
                          ? "Tax Invoice"
                          : "Proforma"}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {dateText(invoice.invoice_date)}
                      </td>
                      <td className="px-5 py-4 text-right font-semibold text-slate-800">
                        {money(invoice.grand_total)}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                            invoice.status === "draft"
                              ? "bg-amber-100 text-amber-700"
                              : invoice.status === "finalized"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {statusLabel(invoice.status)}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          onClick={() => void openInvoice(invoice)}
                          className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="border-t border-slate-200 px-5 py-3 text-xs text-slate-500">
            Showing {filteredInvoices.length} of {invoices.length} invoices
          </div>
        </section>
      </div>

      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/50 p-3 md:p-8">
          <div className="my-4 w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                  BIZX Enterprises LLP
                </p>
                <h2 className="mt-1 text-xl font-bold text-slate-900">
                  {selectedInvoice.invoice_no || "Draft Invoice"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {selectedInvoice.invoice_type === "tax_invoice"
                    ? "Tax Invoice"
                    : "Proforma Invoice"}{" "}
                  · {statusLabel(selectedInvoice.status)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setShowPrintPreview(true)}
                  disabled={detailsLoading || items.length === 0}
                  className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  Preview / Print
                </button>
                <button
                  onClick={closeDetails}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                >
                  ✕ Close
                </button>
              </div>
            </div>

            <div className="space-y-5 p-5">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              {notice && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
                  {notice}
                </div>
              )}

              {detailsLoading ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Loading invoice details...
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-semibold text-slate-900">
                      Invoice Information
                    </h3>

                    {selectedInvoice.status === "draft" && (
                      <button
                        onClick={() => {
                          setEditMode((previous) => !previous);
                          setError("");
                        }}
                        className="rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50"
                      >
                        {editMode ? "Cancel Editing" : "Edit Draft Details"}
                      </button>
                    )}
                  </div>

                  {editMode ? (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {(
                        [
                          ["customer_name", "Customer Name"],
                          ["customer_gstin", "Customer GSTIN"],
                          ["invoice_date", "Invoice Date"],
                          ["due_date", "Due Date"],
                          ["billing_address", "Billing Address"],
                          ["billing_city", "Billing City"],
                          ["billing_state", "Billing State"],
                          ["billing_pincode", "Billing Pincode"],
                          ["delivery_address", "Delivery Address"],
                          ["delivery_city", "Delivery City"],
                          ["delivery_state", "Delivery State"],
                          ["delivery_pincode", "Delivery Pincode"],
                          ["place_of_supply", "Place of Supply"],
                          ["payment_terms", "Payment Terms"],
                        ] as [keyof typeof editData, string][]
                      ).map(([field, label]) => (
                        <label key={field} className="block">
                          <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                            {label}
                          </span>
                          <input
                            type={
                              field === "invoice_date" || field === "due_date"
                                ? "date"
                                : "text"
                            }
                            value={editData[field]}
                            onChange={(event) =>
                              updateEditField(field, event.target.value)
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                          />
                          {field === "place_of_supply" && (
                            <span className="mt-1 block text-[11px] text-slate-500">
                              Enter the supply state (for example, Bihar). Saving will recalculate CGST/SGST or IGST and update invoice totals.
                            </span>
                          )}
                        </label>
                      ))}

                      <label className="block md:col-span-2">
                        <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                          Notes
                        </span>
                        <textarea
                          rows={3}
                          value={editData.notes}
                          onChange={(event) =>
                            updateEditField("notes", event.target.value)
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        />
                      </label>

                      <div className="flex flex-wrap gap-2 md:col-span-2">
                        <button
                          onClick={() => void saveDraft()}
                          disabled={saving}
                          className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                        >
                          {saving ? "Saving & Recalculating..." : "Save Details & Recalculate GST"}
                        </button>
                        <button
                          onClick={() => setEditMode(false)}
                          className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-3">
                      <Info label="Customer" value={selectedInvoice.customer_name} />
                      <Info label="Customer GSTIN" value={selectedInvoice.customer_gstin} />
                      <Info label="Invoice Date" value={dateText(selectedInvoice.invoice_date)} />
                      <Info label="Due Date" value={dateText(selectedInvoice.due_date)} />
                      <Info label="Place of Supply" value={selectedInvoice.place_of_supply} />
                      <Info label="Payment Terms" value={selectedInvoice.payment_terms} />
                      <Info
                        label="Billing Address"
                        value={[
                          selectedInvoice.billing_address,
                          selectedInvoice.billing_city,
                          selectedInvoice.billing_state,
                          selectedInvoice.billing_pincode,
                        ].filter(Boolean).join(", ")}
                      />
                      <Info
                        label="Delivery Address"
                        value={[
                          selectedInvoice.delivery_address,
                          selectedInvoice.delivery_city,
                          selectedInvoice.delivery_state,
                          selectedInvoice.delivery_pincode,
                        ].filter(Boolean).join(", ")}
                      />
                      <Info label="Notes" value={selectedInvoice.notes} />
                    </div>
                  )}

                  <div>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                      <h3 className="font-semibold text-slate-900">
                        Invoice Items
                      </h3>
                      {selectedInvoice.status === "draft" && (
                        <div className="flex flex-wrap gap-2">
                          {itemEditMode ? (
                            <>
                              <button
                                onClick={() => {
                                  setDraftItems(items);
                                  setItemEditMode(false);
                                  setError("");
                                }}
                                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                              >
                                Cancel
                              </button>
                              <button
                                onClick={() => void saveInvoiceItems()}
                                disabled={savingItems}
                                className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                              >
                                {savingItems ? "Saving Items..." : "Save Items & Recalculate"}
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => {
                                setDraftItems(items);
                                setItemEditMode(true);
                                setError("");
                              }}
                              className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                            >
                              Edit Product Items
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full min-w-190 text-left text-sm">
                        <thead className="bg-slate-100 text-xs text-slate-600">
                          <tr>
                            <th className="px-3 py-3">Product</th>
                            <th className="px-3 py-3">HSN</th>
                            <th className="px-3 py-3 text-right">Qty</th>
                            <th className="px-3 py-3 text-right">Unit Price</th>
                            <th className="px-3 py-3 text-right">Discount</th>
                            <th className="px-3 py-3 text-right">GST</th>
                            <th className="px-3 py-3 text-right">Line Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(itemEditMode ? draftItems : items).map((item) => (
                            <tr key={item.id}>
                              <td className="px-3 py-3">
                                <p className="font-medium text-slate-800">
                                  {item.description}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {item.sku || "—"}
                                </p>
                              </td>
                              <td className="px-3 py-3 text-slate-600">
                                {item.hsn_code || "—"}
                              </td>
                              <td className="px-3 py-3 text-right">
                                {itemEditMode ? (
                                  <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={item.quantity}
                                    onChange={(event) =>
                                      updateDraftItem(item.id, "quantity", event.target.value)
                                    }
                                    className="w-20 rounded-md border border-slate-300 px-2 py-1 text-right"
                                  />
                                ) : item.quantity}
                              </td>
                              <td className="px-3 py-3 text-right">
                                {itemEditMode ? (
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={item.unit_price}
                                    onChange={(event) =>
                                      updateDraftItem(item.id, "unit_price", event.target.value)
                                    }
                                    className="w-28 rounded-md border border-slate-300 px-2 py-1 text-right"
                                  />
                                ) : money(item.unit_price)}
                              </td>
                              <td className="px-3 py-3 text-right">
                                {itemEditMode ? (
                                  <div className="flex min-w-36.25 items-center gap-1">
                                    <select
                                      value={item.discount_type}
                                      onChange={(event) =>
                                        updateDraftItem(item.id, "discount_type", event.target.value)
                                      }
                                      className="w-20 rounded-md border border-slate-300 px-1 py-1 text-xs"
                                    >
                                      <option value="percentage">%</option>
                                      <option value="amount">₹ / unit</option>
                                    </select>
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.01"
                                      value={item.discount_value}
                                      onChange={(event) =>
                                        updateDraftItem(item.id, "discount_value", event.target.value)
                                      }
                                      className="w-20 rounded-md border border-slate-300 px-2 py-1 text-right"
                                    />
                                  </div>
                                ) : money(item.discount_amount)}
                              </td>
                              <td className="px-3 py-3 text-right">
                                {Number(item.gst_rate || 0)}%
                              </td>
                              <td className="px-3 py-3 text-right font-semibold">
                                {money(itemEditMode
                                  ? (() => {
                                      const gross = Number(item.quantity) * Number(item.unit_price);
                                      const discount = item.discount_type === "percentage"
                                        ? gross * Number(item.discount_value) / 100
                                        : Number(item.quantity) * Number(item.discount_value);
                                      const taxable = Math.max(0, gross - discount);
                                      const tax = taxable * (
                                        Number(item.cgst_rate || 0) +
                                        Number(item.sgst_rate || 0) +
                                        Number(item.igst_rate || 0)
                                      ) / 100;
                                      return taxable + tax;
                                    })()
                                  : item.line_total)}
                              </td>
                            </tr>
                          ))}
                          {items.length === 0 && (
                            <tr>
                              <td
                                colSpan={7}
                                className="px-3 py-8 text-center text-slate-500"
                              >
                                No invoice items found.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    <p className="mt-2 text-xs text-slate-500">
                      Base price is GST-exclusive. A fixed discount is applied per unit, matching the Sales Order calculation.
                      GST rates and HSN snapshots remain unchanged when editing an invoice item.
                    </p>
                  </div>

                  <div className="ml-auto max-w-sm space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <Amount label="Subtotal" value={selectedInvoice.subtotal} />
                    <Amount label="Discount" value={selectedInvoice.discount_total} />
                    <Amount label="Taxable Value" value={selectedInvoice.taxable_total} />
                    <Amount label="CGST" value={selectedInvoice.cgst_total} />
                    <Amount label="SGST" value={selectedInvoice.sgst_total} />
                    <Amount label="IGST" value={selectedInvoice.igst_total} />
                    <Amount label="Round Off" value={selectedInvoice.round_off} />
                    <div className="flex justify-between border-t border-slate-300 pt-3 text-base font-bold text-slate-900">
                      <span>Grand Total</span>
                      <span>{money(selectedInvoice.grand_total)}</span>
                    </div>
                  </div>

                  {selectedInvoice.status === "draft" && (
                    <div className="flex flex-col justify-between gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center">
                      <p className="max-w-xl text-xs text-slate-500">
                        Please verify customer details, Place of Supply and
                        invoice items before finalizing. Finalized invoices
                        should not be edited directly.
                      </p>
                      {canFinalizeInvoices ? (
                        <button
                          onClick={() => void finalizeInvoice()}
                          disabled={finalizing || editMode || itemEditMode || items.length === 0}
                          className="rounded-lg bg-emerald-700 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {finalizing ? "Finalizing..." : "✓ Finalize Invoice"}
                        </button>
                      ) : (
                        <p className="rounded-lg bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
                          You do not have permission to finalize invoices. Please contact your Admin.
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {showPrintPreview && selectedInvoice && (
        <div className="fixed inset-0 z-60 overflow-y-auto bg-slate-950/70 p-3 md:p-6">
          <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 print:hidden">
            <p className="text-sm font-semibold text-white">Invoice print preview</p>
            <div className="flex gap-2">
              <button
                onClick={() => window.print()}
                className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
              >
                Print / Save as PDF
              </button>
              <button
                onClick={() => setShowPrintPreview(false)}
                className="rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                Close Preview
              </button>
            </div>
          </div>

          <article
            id="invoice-print-area"
            className="invoice-paper relative mx-auto min-h-[297mm] w-full max-w-[210mm] overflow-hidden bg-white p-[14mm] text-slate-900 shadow-2xl"
          >
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="rotate-[-35deg] select-none text-[76px] font-black tracking-[0.18em] text-slate-100">
                BIZX
              </div>
            </div>

            <div className="relative">
              <div className="flex items-start justify-between gap-5 border-b-4 border-[#17365D] pb-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-[#B99A55] text-xl font-black text-[#17365D]">
                    BIZX
                  </div>
                  <div>
                    <h1 className="text-2xl font-extrabold tracking-wide text-[#17365D]">
                      BIZX ENTERPRISES LLP
                    </h1>
                    <p className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-[#9A7A36]">
                      Furniture · Office Solutions
                    </p>
                    <p className="mt-2 max-w-[105mm] text-[10px] leading-4 text-slate-600">
                      Flat No.: A-101, Raj Kishori Complex, New Colony, Moolchand
                      Path, Near Palika Vinayak Hospital, Kankarbagh, Patna,
                      Bihar - 800020
                    </p>
                    <p className="text-[10px] font-semibold text-slate-700">
                      GSTIN: 10AAWFB7103M1ZD
                    </p>
                  </div>
                </div>

                <div className="min-w-[48mm] text-right">
                  <h2 className="text-xl font-extrabold uppercase text-[#17365D]">
                    {selectedInvoice.invoice_type === "tax_invoice"
                      ? "Tax Invoice"
                      : "Proforma Invoice"}
                  </h2>
                  <p className="mt-2 text-xs text-slate-600">
                    Invoice No.
                  </p>
                  <p className="text-sm font-bold text-[#17365D]">
                    {selectedInvoice.invoice_no || "DRAFT — NOT FINALIZED"}
                  </p>
                  <p className="mt-2 text-xs text-slate-600">
                    Date: {dateText(selectedInvoice.invoice_date)}
                  </p>
                  {selectedInvoice.due_date && (
                    <p className="text-xs text-slate-600">
                      Due: {dateText(selectedInvoice.due_date)}
                    </p>
                  )}
                  <p className="mt-2 inline-block border border-slate-300 px-2 py-1 text-[9px] font-bold uppercase tracking-wide">
                    {statusLabel(selectedInvoice.status)}
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-4">
                <div className="border border-slate-200 p-3">
                  <h3 className="mb-2 border-b border-slate-200 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#17365D]">
                    Bill To
                  </h3>
                  <p className="text-sm font-bold">
                    {selectedInvoice.customer_name || "—"}
                  </p>
                  {selectedInvoice.customer_gstin && (
                    <p className="mt-1 text-[10px]">
                      GSTIN: {selectedInvoice.customer_gstin}
                    </p>
                  )}
                  <p className="mt-1 whitespace-pre-line text-[10px] leading-4">
                    {[
                      selectedInvoice.billing_address,
                      selectedInvoice.billing_city,
                      selectedInvoice.billing_state,
                      selectedInvoice.billing_pincode,
                    ].filter(Boolean).join(", ") || "—"}
                  </p>
                </div>
                <div className="border border-slate-200 p-3">
                  <h3 className="mb-2 border-b border-slate-200 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#17365D]">
                    Ship To
                  </h3>
                  <p className="text-sm font-bold">
                    {selectedInvoice.customer_name || "—"}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-[10px] leading-4">
                    {[
                      selectedInvoice.delivery_address,
                      selectedInvoice.delivery_city,
                      selectedInvoice.delivery_state,
                      selectedInvoice.delivery_pincode,
                    ].filter(Boolean).join(", ") || "Same as billing address"}
                  </p>
                  <p className="mt-2 text-[10px]">
                    Place of Supply: <strong>{selectedInvoice.place_of_supply || "—"}</strong>
                  </p>
                </div>
              </div>

              <div className="mt-5 overflow-hidden border border-slate-300">
                <table className="w-full border-collapse text-left text-[9px]">
                  <thead className="bg-[#5B86AD] text-white">
                    <tr>
                      <th className="px-2 py-2 text-center">#</th>
                      <th className="px-2 py-2">Description</th>
                      <th className="px-2 py-2">HSN</th>
                      <th className="px-2 py-2 text-right">Qty</th>
                      <th className="px-2 py-2 text-right">Rate</th>
                      <th className="px-2 py-2 text-right">Discount</th>
                      <th className="px-2 py-2 text-right">Taxable</th>
                      <th className="px-2 py-2 text-right">GST Breakup</th>
                      <th className="px-2 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, index) => (
                      <tr key={item.id} className="border-t border-slate-200">
                        <td className="px-2 py-2 text-center">{index + 1}</td>
                        <td className="px-2 py-2">
                          <p className="font-semibold">{item.description}</p>
                          {item.sku && <p className="text-[8px] text-slate-500">SKU: {item.sku}</p>}
                        </td>
                        <td className="px-2 py-2">{item.hsn_code || "—"}</td>
                        <td className="px-2 py-2 text-right">{item.quantity} {item.unit || "Nos"}</td>
                        <td className="px-2 py-2 text-right">{money(item.unit_price)}</td>
                        <td className="px-2 py-2 text-right">{money(item.discount_amount)}</td>
                        <td className="px-2 py-2 text-right">{money(item.taxable_value)}</td>
                        <td className="px-2 py-2 text-right">
                          <div className="font-semibold">{Number(item.gst_rate || 0)}%</div>
                          {Number(item.cgst_rate || 0) > 0 && (
                            <div className="text-[8px] text-slate-600">
                              CGST {Number(item.cgst_rate).toFixed(2)}% · {money(item.cgst_amount)}
                            </div>
                          )}
                          {Number(item.sgst_rate || 0) > 0 && (
                            <div className="text-[8px] text-slate-600">
                              SGST {Number(item.sgst_rate).toFixed(2)}% · {money(item.sgst_amount)}
                            </div>
                          )}
                          {Number(item.igst_rate || 0) > 0 && (
                            <div className="text-[8px] text-slate-600">
                              IGST {Number(item.igst_rate).toFixed(2)}% · {money(item.igst_amount)}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right font-semibold">{money(item.line_total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-5 flex justify-end">
                <div className="w-[78mm] space-y-2 text-[10px]">
                  <Amount label="Subtotal" value={selectedInvoice.subtotal} />
                  <Amount label="Discount" value={selectedInvoice.discount_total} />
                  <Amount label="Taxable Value" value={selectedInvoice.taxable_total} />
                  {Number(selectedInvoice.cgst_total || 0) !== 0 && (
                    <Amount label="CGST" value={selectedInvoice.cgst_total} />
                  )}
                  {Number(selectedInvoice.sgst_total || 0) !== 0 && (
                    <Amount label="SGST" value={selectedInvoice.sgst_total} />
                  )}
                  {Number(selectedInvoice.igst_total || 0) !== 0 && (
                    <Amount label="IGST" value={selectedInvoice.igst_total} />
                  )}
                  <Amount label="Round Off" value={selectedInvoice.round_off} />
                  <div className="flex justify-between border-t-2 border-[#17365D] pt-2 text-sm font-extrabold text-[#17365D]">
                    <span>Grand Total</span>
                    <span>{money(selectedInvoice.grand_total)}</span>
                  </div>
                </div>
              </div>

              {selectedInvoice.payment_terms && (
                <div className="mt-5 text-[10px]">
                  <strong>Payment Terms:</strong> {selectedInvoice.payment_terms}
                </div>
              )}
              {selectedInvoice.notes && (
                <div className="mt-2 text-[10px]">
                  <strong>Notes:</strong> {selectedInvoice.notes}
                </div>
              )}

              <div className="mt-8 grid grid-cols-2 gap-8">
                <div className="border-t border-slate-300 pt-2 text-[9px] text-slate-600">
                  Customer Signature
                </div>
                <div className="border-t border-slate-300 pt-2 text-right text-[9px] text-slate-600">
                  For BIZX ENTERPRISES LLP
                  <div className="mt-10 font-semibold">Authorized Signatory</div>
                </div>
              </div>

              <div className="mt-8 border-t-2 border-[#17365D] pt-3 text-center text-[9px] text-slate-500">
                {selectedInvoice.status === "draft"
                  ? "DRAFT — NOT A FINAL TAX INVOICE. This document is for review only."
                  : "This is a computer-generated document. Please verify all details before making payment."}
              </div>
            </div>
          </article>
        </div>
      )}

      <style jsx global>{`
        @page {
          size: A4;
          margin: 0;
        }
        @media print {
          body * {
            visibility: hidden !important;
          }
          #invoice-print-area,
          #invoice-print-area * {
            visibility: visible !important;
          }
          #invoice-print-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 210mm !important;
            min-height: 297mm !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 14mm !important;
            box-shadow: none !important;
            overflow: visible !important;
          }
          .invoice-paper {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>
    </main>
  );
}

function Info({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-1 wrap-break-word text-sm font-medium text-slate-800">
        {value || "—"}
      </p>
    </div>
  );
}

function Amount({
  label,
  value,
}: {
  label: string;
  value: number | null | undefined;
}) {
  return (
    <div className="flex justify-between gap-4 text-sm text-slate-600">
      <span>{label}</span>
      <span className="font-medium text-slate-800">{money(value)}</span>
    </div>
  );
}
