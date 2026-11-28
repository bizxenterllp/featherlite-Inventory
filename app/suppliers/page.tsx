
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

type Supplier = {
  id: string;
  company_name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
  purchase_count: number;
};

type SupplierForm = {
  company_name: string;
  contact_person: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
};

const emptyForm: SupplierForm = {
  company_name: "",
  contact_person: "",
  phone: "",
  email: "",
  address: "",
  notes: "",
};

export default function SuppliersPage() {
  const router = useRouter();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [form, setForm] = useState<SupplierForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadSuppliers = useCallback(async () => {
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

      const [suppliersResult, purchasesResult] = await Promise.all([
        supabase
          .from("suppliers")
          .select(
            "id, company_name, contact_person, phone, email, address, notes, created_at"
          )
          .order("company_name", { ascending: true }),

        supabase
          .from("purchase_orders")
          .select("supplier_name"),
      ]);

      if (suppliersResult.error) {
        throw new Error(suppliersResult.error.message);
      }

      if (purchasesResult.error) {
        throw new Error(purchasesResult.error.message);
      }

      const purchaseRows = purchasesResult.data ?? [];

      const purchaseCounts = new Map<string, number>();

      purchaseRows.forEach((purchase) => {
        const key = (purchase.supplier_name ?? "").trim().toLowerCase();

        if (key) {
          purchaseCounts.set(key, (purchaseCounts.get(key) ?? 0) + 1);
        }
      });

      const supplierList: Supplier[] = (suppliersResult.data ?? []).map(
        (supplier) => ({
          ...supplier,
          purchase_count:
            purchaseCounts.get(supplier.company_name.trim().toLowerCase()) ??
            0,
        })
      );

      setSuppliers(supplierList);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load suppliers."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadSuppliers();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadSuppliers]);

  function openAddForm() {
    setForm(emptyForm);
    setEditingId(null);
    setMessage("");
    setError("");
    setShowForm(true);
  }

  function openEditForm(supplier: Supplier) {
    setForm({
      company_name: supplier.company_name,
      contact_person: supplier.contact_person ?? "",
      phone: supplier.phone ?? "",
      email: supplier.email ?? "",
      address: supplier.address ?? "",
      notes: supplier.notes ?? "",
    });

    setEditingId(supplier.id);
    setMessage("");
    setError("");
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  async function saveSupplier(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    setError("");

    if (!form.company_name.trim()) {
      setError("Please enter the supplier company name.");
      return;
    }

    setSaving(true);

    const supplierData = {
      company_name: form.company_name.trim(),
      contact_person: form.contact_person.trim() || null,
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      notes: form.notes.trim() || null,
      updated_at: new Date().toISOString(),
    };

    try {
      if (editingId) {
        const { error: updateError } = await supabase
          .from("suppliers")
          .update(supplierData)
          .eq("id", editingId);

        if (updateError) {
          throw new Error(updateError.message);
        }

        setMessage("Supplier details updated successfully.");
      } else {
        const { error: insertError } = await supabase
          .from("suppliers")
          .insert(supplierData);

        if (insertError) {
          throw new Error(insertError.message);
        }

        setMessage("Supplier added successfully.");
      }

      closeForm();
      await loadSuppliers();
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : "Unable to save supplier.";

      if (
        errorMessage.toLowerCase().includes("duplicate") ||
        errorMessage.includes("suppliers_company_name_unique_idx")
      ) {
        setError("A supplier with this company name already exists.");
      } else {
        setError(errorMessage);
      }
    } finally {
      setSaving(false);
    }
  }

  async function deleteSupplier(supplier: Supplier) {
    setMessage("");
    setError("");

    if (supplier.purchase_count > 0) {
      setError(
        "This supplier has existing purchase orders and cannot be deleted."
      );
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to delete ${supplier.company_name}?`
    );

    if (!confirmed) return;

    setDeletingId(supplier.id);

    try {
      const { error: deleteError } = await supabase
        .from("suppliers")
        .delete()
        .eq("id", supplier.id);

      if (deleteError) {
        throw new Error(deleteError.message);
      }

      setMessage("Supplier deleted successfully.");
      await loadSuppliers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete supplier."
      );
    } finally {
      setDeletingId(null);
    }
  }

  const filteredSuppliers = useMemo(() => {
    const q = search.toLowerCase().trim();

    return suppliers.filter((supplier) =>
      [
        supplier.company_name,
        supplier.contact_person ?? "",
        supplier.phone ?? "",
        supplier.email ?? "",
        supplier.address ?? "",
      ].some((value) => value.toLowerCase().includes(q))
    );
  }, [suppliers, search]);

  const totalOrders = suppliers.reduce(
    (sum, supplier) => sum + supplier.purchase_count,
    0
  );

  return (
    <main className="min-h-screen bg-slate-50 p-4 text-slate-800 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/" className="text-sm text-blue-700 hover:underline">
              ← Back to Dashboard
            </Link>

            <h1 className="mt-3 text-3xl font-bold">Supplier Management</h1>

            <p className="mt-1 text-sm text-slate-500">
              Manage supplier details and purchase relationships
            </p>
          </div>

          <button
            type="button"
            onClick={openAddForm}
            className="rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-800"
          >
            + Add Supplier
          </button>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {message && (
          <div
            role="status"
            className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700"
          >
            {message}
          </div>
        )}

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Suppliers</p>
            <p className="mt-2 text-3xl font-bold">
              {loading ? "—" : suppliers.length}
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Purchase Orders Linked by Name
            </p>
            <p className="mt-2 text-3xl font-bold">
              {loading ? "—" : totalOrders}
            </p>
          </div>
        </section>

        {showForm && (
          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">
                {editingId ? "Edit Supplier" : "Add New Supplier"}
              </h2>

              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                className="rounded-lg border px-3 py-2 text-sm hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            <form onSubmit={saveSupplier} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Company Name *
                  </label>
                  <input
                    required
                    value={form.company_name}
                    onChange={(e) =>
                      setForm({ ...form, company_name: e.target.value })
                    }
                    placeholder="Enter company name"
                    className="w-full rounded-lg border p-3"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Contact Person
                  </label>
                  <input
                    value={form.contact_person}
                    onChange={(e) =>
                      setForm({ ...form, contact_person: e.target.value })
                    }
                    placeholder="Enter contact person"
                    className="w-full rounded-lg border p-3"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) =>
                      setForm({ ...form, phone: e.target.value })
                    }
                    placeholder="Enter mobile number"
                    className="w-full rounded-lg border p-3"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) =>
                      setForm({ ...form, email: e.target.value })
                    }
                    placeholder="supplier@example.com"
                    className="w-full rounded-lg border p-3"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">
                  Address
                </label>
                <textarea
                  rows={2}
                  value={form.address}
                  onChange={(e) =>
                    setForm({ ...form, address: e.target.value })
                  }
                  placeholder="Enter supplier address"
                  className="w-full rounded-lg border p-3"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) =>
                    setForm({ ...form, notes: e.target.value })
                  }
                  placeholder="Additional supplier information"
                  className="w-full rounded-lg border p-3"
                />
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Update Supplier"
                      : "Save Supplier"}
                </button>

                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="rounded-lg border px-5 py-3 font-medium hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">Supplier Directory</h2>

            <button
              type="button"
              onClick={() => void loadSuppliers()}
              disabled={loading}
              className="rounded-lg border px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-60"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, contact, mobile or email..."
            className="mb-4 w-full rounded-lg border px-3 py-3 text-sm"
          />

          <div className="overflow-x-auto">
            <table className="w-full min-w-212.5 text-left text-sm">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="p-3">Company Name</th>
                  <th className="p-3">Contact Person</th>
                  <th className="p-3">Mobile</th>
                  <th className="p-3">Email</th>
                  <th className="p-3">Purchase Orders</th>
                  <th className="p-3">Address</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="p-6 text-center text-slate-500"
                    >
                      Loading suppliers...
                    </td>
                  </tr>
                ) : (
                  <>
                    {filteredSuppliers.map((supplier) => (
                      <tr key={supplier.id} className="border-b last:border-0">
                        <td className="p-3 font-semibold">
                          {supplier.company_name}
                        </td>

                        <td className="p-3">
                          {supplier.contact_person || "—"}
                        </td>

                        <td className="whitespace-nowrap p-3">
                          {supplier.phone || "—"}
                        </td>

                        <td className="p-3">{supplier.email || "—"}</td>

                        <td className="p-3">
                          <span className="rounded-full bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700">
                            {supplier.purchase_count}
                          </span>
                        </td>

                        <td className="max-w-52 p-3">
                          {supplier.address || "—"}
                        </td>

                        <td className="p-3">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => openEditForm(supplier)}
                              className="rounded-lg border px-3 py-2 text-xs font-semibold hover:bg-slate-50"
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() => void deleteSupplier(supplier)}
                              disabled={
                                deletingId === supplier.id ||
                                supplier.purchase_count > 0
                              }
                              title={
                                supplier.purchase_count > 0
                                  ? "Supplier has purchase orders and cannot be deleted."
                                  : "Delete supplier"
                              }
                              className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {deletingId === supplier.id
                                ? "Deleting..."
                                : "Delete"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}

                    {filteredSuppliers.length === 0 && (
                      <tr>
                        <td
                          colSpan={7}
                          className="p-6 text-center text-slate-500"
                        >
                          {suppliers.length === 0
                            ? "No suppliers added yet. Click Add Supplier to get started."
                            : "No matching suppliers found."}
                        </td>
                      </tr>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            Suppliers linked to existing purchase orders cannot be deleted.
            You can still edit their details.
          </p>
        </section>
      </div>
    </main>
  );
}
