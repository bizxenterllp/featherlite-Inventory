
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

type Customer = {
  id: string;
  customer_no: string | null;
  company_name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  notes: string | null;
  created_at: string;
};

type CustomerForm = {
  company_name: string;
  contact_person: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  notes: string;
};

const emptyForm: CustomerForm = {
  company_name: "",
  contact_person: "",
  phone: "",
  email: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
  notes: "",
};

export default function CustomersPage() {
  const router = useRouter();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [form, setForm] = useState<CustomerForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedCustomer, setSelectedCustomer] =
    useState<Customer | null>(null);

  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const loadCustomers = useCallback(async () => {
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

      const { data, error: queryError } = await supabase
        .from("customers")
        .select("*")
        .order("created_at", { ascending: false });

      if (queryError) {
        throw new Error(queryError.message);
      }

      setCustomers((data ?? []) as Customer[]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load customers."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCustomers();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadCustomers]);

  function openAddForm() {
    setForm(emptyForm);
    setEditingId(null);
    setSelectedCustomer(null);
    setMessage("");
    setError("");
    setShowForm(true);
  }

  function openEditForm(customer: Customer) {
    setForm({
      company_name: customer.company_name ?? "",
      contact_person: customer.contact_person ?? "",
      phone: customer.phone ?? "",
      email: customer.email ?? "",
      address: customer.address ?? "",
      city: customer.city ?? "",
      state: customer.state ?? "",
      pincode: customer.pincode ?? "",
      notes: customer.notes ?? "",
    });

    setEditingId(customer.id);
    setSelectedCustomer(null);
    setMessage("");
    setError("");
    setShowForm(true);
  }

  function updateField(
    field: keyof CustomerForm,
    value: string
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function saveCustomer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setMessage("");
    setError("");

    if (!form.company_name.trim()) {
      setError("Company name is required.");
      return;
    }

    if (form.email.trim()) {
      const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        form.email.trim()
      );

      if (!emailValid) {
        setError("Please enter a valid email address.");
        return;
      }
    }

    if (form.phone.trim() && !/^[0-9+\-\s()]{7,20}$/.test(form.phone.trim())) {
      setError("Please enter a valid phone number.");
      return;
    }

    setSaving(true);

    try {
      if (editingId) {
        const { error: updateError } = await supabase
          .from("customers")
          .update({
            company_name: form.company_name.trim(),
            contact_person: form.contact_person.trim() || null,
            phone: form.phone.trim() || null,
            email: form.email.trim() || null,
            address: form.address.trim() || null,
            city: form.city.trim() || null,
            state: form.state.trim() || null,
            pincode: form.pincode.trim() || null,
            notes: form.notes.trim() || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingId);

        if (updateError) {
          throw new Error(updateError.message);
        }

        setMessage("Customer updated successfully.");
      } else {
        const { data, error: createError } = await supabase.rpc(
          "create_customer",
          {
            p_company_name: form.company_name.trim(),
            p_contact_person: form.contact_person.trim(),
            p_phone: form.phone.trim(),
            p_email: form.email.trim(),
            p_address: form.address.trim(),
            p_city: form.city.trim(),
            p_state: form.state.trim(),
            p_pincode: form.pincode.trim(),
            p_notes: form.notes.trim(),
          }
        );

        if (createError) {
          throw new Error(createError.message);
        }

        const result = data as { customer_no?: string };

        setMessage(
          `Customer ${result?.customer_no ?? ""} added successfully.`
        );
      }

      setForm(emptyForm);
      setEditingId(null);
      setShowForm(false);

      await loadCustomers();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save customer."
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteCustomer(customer: Customer) {
    const confirmed = window.confirm(
      `Are you sure you want to delete ${customer.company_name}?`
    );

    if (!confirmed) return;

    setDeletingId(customer.id);
    setMessage("");
    setError("");

    try {
      const { count, error: orderError } = await supabase
        .from("sales_orders")
        .select("id", { count: "exact", head: true })
        .eq("customer_id", customer.id);

      if (orderError) {
        throw new Error(orderError.message);
      }

      if ((count ?? 0) > 0) {
        throw new Error(
          "This customer has sales orders and cannot be deleted. You can keep the customer record for order history."
        );
      }

      const { error: deleteError } = await supabase
        .from("customers")
        .delete()
        .eq("id", customer.id);

      if (deleteError) {
        throw new Error(deleteError.message);
      }

      setMessage("Customer deleted successfully.");

      if (selectedCustomer?.id === customer.id) {
        setSelectedCustomer(null);
      }

      await loadCustomers();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to delete customer."
      );
    } finally {
      setDeletingId(null);
    }
  }

  const filteredCustomers = useMemo(() => {
    const query = search.toLowerCase().trim();

    return customers.filter((customer) => {
      return (
        customer.company_name.toLowerCase().includes(query) ||
        (customer.customer_no ?? "").toLowerCase().includes(query) ||
        (customer.contact_person ?? "").toLowerCase().includes(query) ||
        (customer.phone ?? "").toLowerCase().includes(query) ||
        (customer.email ?? "").toLowerCase().includes(query) ||
        (customer.city ?? "").toLowerCase().includes(query)
      );
    });
  }, [customers, search]);

  return (
    <main className="min-h-screen bg-slate-50 p-4 text-slate-800 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/"
              className="text-sm text-blue-700 hover:underline"
            >
              ← Back to Dashboard
            </Link>

            <h1 className="mt-3 text-3xl font-bold">
              Customer Management
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Manage your customers and company information
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadCustomers()}
              disabled={loading}
              className="rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-60"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>

            <button
              type="button"
              onClick={openAddForm}
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              + Add Customer
            </button>
          </div>
        </header>

        {/* Messages */}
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

        {/* Summary */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Customers</p>
            <p className="mt-2 text-3xl font-bold">
              {loading ? "—" : customers.length}
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Customers With Contact</p>
            <p className="mt-2 text-3xl font-bold">
              {loading
                ? "—"
                : customers.filter((item) => item.phone || item.email).length}
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Cities Covered</p>
            <p className="mt-2 text-3xl font-bold">
              {loading
                ? "—"
                : new Set(
                    customers
                      .map((item) => item.city?.trim().toLowerCase())
                      .filter(Boolean)
                  ).size}
            </p>
          </div>
        </section>

        {/* Customer Form */}
        {showForm && (
          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">
                  {editingId ? "Edit Customer" : "Add New Customer"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Enter the customer or company details below.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                  setForm(emptyForm);
                  setError("");
                }}
                disabled={saving}
                className="rounded-lg border px-3 py-2 text-sm hover:bg-slate-100"
              >
                Close
              </button>
            </div>

            <form onSubmit={saveCustomer} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Company / Customer Name *
                  </label>
                  <input
                    required
                    value={form.company_name}
                    onChange={(e) =>
                      updateField("company_name", e.target.value)
                    }
                    placeholder="Enter company name"
                    className="w-full rounded-lg border p-3 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Contact Person
                  </label>
                  <input
                    value={form.contact_person}
                    onChange={(e) =>
                      updateField("contact_person", e.target.value)
                    }
                    placeholder="Contact person name"
                    className="w-full rounded-lg border p-3 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Phone Number
                  </label>
                  <input
                    value={form.phone}
                    onChange={(e) =>
                      updateField("phone", e.target.value)
                    }
                    placeholder="Enter phone number"
                    className="w-full rounded-lg border p-3 text-sm"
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
                      updateField("email", e.target.value)
                    }
                    placeholder="Enter email address"
                    className="w-full rounded-lg border p-3 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium">
                    City
                  </label>
                  <input
                    value={form.city}
                    onChange={(e) =>
                      updateField("city", e.target.value)
                    }
                    placeholder="Enter city"
                    className="w-full rounded-lg border p-3 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium">
                    State
                  </label>
                  <input
                    value={form.state}
                    onChange={(e) =>
                      updateField("state", e.target.value)
                    }
                    placeholder="Enter state"
                    className="w-full rounded-lg border p-3 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium">
                    PIN Code
                  </label>
                  <input
                    value={form.pincode}
                    onChange={(e) =>
                      updateField("pincode", e.target.value)
                    }
                    placeholder="Enter PIN code"
                    maxLength={10}
                    className="w-full rounded-lg border p-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">
                  Full Address
                </label>
                <textarea
                  value={form.address}
                  onChange={(e) =>
                    updateField("address", e.target.value)
                  }
                  rows={2}
                  placeholder="Enter complete address"
                  className="w-full rounded-lg border p-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">
                  Additional Notes
                </label>
                <textarea
                  value={form.notes}
                  onChange={(e) =>
                    updateField("notes", e.target.value)
                  }
                  rows={2}
                  placeholder="Any additional customer information"
                  className="w-full rounded-lg border p-3 text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Update Customer"
                      : "Save Customer"}
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setShowForm(false);
                    setEditingId(null);
                    setForm(emptyForm);
                  }}
                  className="rounded-lg border px-5 py-3 text-sm font-medium hover:bg-slate-100"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Customer Details */}
        {selectedCustomer && (
          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Customer Details
                </p>
                <h2 className="mt-1 text-xl font-bold">
                  {selectedCustomer.company_name}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {selectedCustomer.customer_no ?? "Customer ID unavailable"}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="rounded-lg border px-3 py-2 text-sm hover:bg-slate-100"
              >
                Close Details
              </button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">Contact Person</p>
                <p className="mt-1 text-sm font-medium">
                  {selectedCustomer.contact_person || "—"}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Phone</p>
                <p className="mt-1 text-sm font-medium">
                  {selectedCustomer.phone || "—"}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Email</p>
                <p className="mt-1 text-sm font-medium">
                  {selectedCustomer.email || "—"}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">City</p>
                <p className="mt-1 text-sm font-medium">
                  {selectedCustomer.city || "—"}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">State</p>
                <p className="mt-1 text-sm font-medium">
                  {selectedCustomer.state || "—"}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">PIN Code</p>
                <p className="mt-1 text-sm font-medium">
                  {selectedCustomer.pincode || "—"}
                </p>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <p className="text-xs text-slate-500">Full Address</p>
                <p className="mt-1 text-sm font-medium">
                  {selectedCustomer.address || "—"}
                </p>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <p className="text-xs text-slate-500">Notes</p>
                <p className="mt-1 text-sm font-medium">
                  {selectedCustomer.notes || "—"}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Customer List */}
        <section className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">
              Customer Directory
            </h2>

            <span className="text-sm text-slate-500">
              {loading ? "Loading..." : `${filteredCustomers.length} customers`}
            </span>
          </div>

          <div className="mb-4">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by company, customer ID, contact, phone or city..."
              className="w-full rounded-lg border px-3 py-3 text-sm"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-200 text-left text-sm">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="p-3">Customer ID</th>
                  <th className="p-3">Company / Customer</th>
                  <th className="p-3">Contact Person</th>
                  <th className="p-3">Phone</th>
                  <th className="p-3">City</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="p-6 text-center text-slate-500"
                    >
                      Loading customers...
                    </td>
                  </tr>
                ) : (
                  <>
                    {filteredCustomers.map((customer) => (
                      <tr
                        key={customer.id}
                        className="border-b last:border-0 hover:bg-slate-50"
                      >
                        <td className="whitespace-nowrap p-3 font-medium">
                          {customer.customer_no || "—"}
                        </td>

                        <td className="p-3 font-medium">
                          {customer.company_name}
                        </td>

                        <td className="p-3">
                          {customer.contact_person || "—"}
                        </td>

                        <td className="whitespace-nowrap p-3">
                          {customer.phone || "—"}
                        </td>

                        <td className="p-3">
                          {customer.city || "—"}
                        </td>

                        <td className="p-3">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedCustomer(customer)
                              }
                              className="rounded-md border px-2 py-1 text-xs font-medium hover:bg-slate-100"
                            >
                              View
                            </button>

                            <button
                              type="button"
                              onClick={() => openEditForm(customer)}
                              className="rounded-md bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              disabled={deletingId === customer.id}
                              onClick={() => void deleteCustomer(customer)}
                              className="rounded-md bg-red-50 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
                            >
                              {deletingId === customer.id
                                ? "Deleting..."
                                : "Delete"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}

                    {filteredCustomers.length === 0 && (
                      <tr>
                        <td
                          colSpan={6}
                          className="p-6 text-center text-slate-500"
                        >
                          {customers.length === 0
                            ? "No customers added yet. Add your first customer."
                            : "No matching customers found."}
                        </td>
                      </tr>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
