
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Employee = {
  id: string;
  full_name: string;
  email: string | null;
  role: "admin" | "employee";
  status: "pending" | "approved" | "rejected";
  created_at: string;
  can_approve_invoices: boolean;
  can_manage_damage_replacement: boolean;
};

type Filter = "all" | "pending" | "approved" | "rejected";

export default function TeamPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [permissionSavingId, setPermissionSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadEmployees = useCallback(async () => {
    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      setError("");

      const { data: currentProfile, error: profileError } = await supabase
        .from("profiles")
        .select("role, status")
        .eq("id", user.id)
        .maybeSingle();

      if (
        profileError ||
        !currentProfile ||
        currentProfile.status !== "approved"
      ) {
        router.replace("/pending");
        return;
      }

      if (currentProfile.role !== "admin") {
        router.replace("/");
        return;
      }

      const { data, error: employeesError } = await supabase
        .from("profiles")
        .select("id, full_name, email, role, status, created_at, can_approve_invoices, can_manage_damage_replacement")
        .order("created_at", { ascending: false });

      if (employeesError) {
        setError(employeesError.message);
      } else {
        setEmployees((data ?? []) as Employee[]);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load employee accounts."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase, router]);

  useEffect(() => {
  const timer = window.setTimeout(() => {
    void loadEmployees();
  }, 0);

  return () => {
    window.clearTimeout(timer);
  };
}, [loadEmployees]);

  async function updateStatus(
    employee: Employee,
    status: "approved" | "rejected"
  ) {
    if (employee.role === "admin") return;

    const action = status === "approved" ? "approve" : "reject";

    if (
      !window.confirm(
        `Are you sure you want to ${action} ${employee.full_name}?`
      )
    ) {
      return;
    }

    setSavingId(employee.id);
    setNotice("");
    setError("");

    try {
      const { error: updateError } = await supabase
        .from("profiles")
        .update({
          status,
          ...(status === "rejected"
            ? {
                can_approve_invoices: false,
                can_manage_damage_replacement: false,
              }
            : {}),
          updated_at: new Date().toISOString(),
        })
        .eq("id", employee.id)
        .eq("role", "employee");

      if (updateError) {
        setError(updateError.message);
        return;
      }

      setNotice(
        `${employee.full_name} has been ${
          status === "approved" ? "approved" : "rejected"
        }.`
      );

      await loadEmployees();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update employee status."
      );
    } finally {
      setSavingId(null);
    }
  }

  async function updateInvoicePermission(
    employee: Employee,
    enabled: boolean
  ) {
    if (employee.role !== "employee" || employee.status !== "approved") return;

    const action = enabled ? "grant" : "remove";
    if (
      !window.confirm(
        `Are you sure you want to ${action} invoice finalization access ${enabled ? "to" : "from"} ${employee.full_name}?`
      )
    ) {
      return;
    }

    setPermissionSavingId(employee.id);
    setNotice("");
    setError("");

    try {
      const { data, error: updateError } = await supabase
        .from("profiles")
        .update({
          can_approve_invoices: enabled,
          updated_at: new Date().toISOString(),
        })
        .eq("id", employee.id)
        .eq("role", "employee")
        .eq("status", "approved")
        .select("id, can_approve_invoices")
        .maybeSingle();

      if (updateError) {
        setError(updateError.message);
        return;
      }

      if (!data) {
        setError(
          "Permission was not updated. Confirm that the employee is still approved and that your Admin access is active."
        );
        return;
      }

      setEmployees((current) =>
        current.map((item) =>
          item.id === employee.id
            ? { ...item, can_approve_invoices: data.can_approve_invoices }
            : item
        )
      );

      setNotice(
        `Invoice finalization access ${enabled ? "granted to" : "removed from"} ${employee.full_name}.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update invoice finalization permission."
      );
    } finally {
      setPermissionSavingId(null);
    }
  }

  async function updateDamageReplacementPermission(
    employee: Employee,
    enabled: boolean
  ) {
    if (employee.role !== "employee" || employee.status !== "approved") return;

    const action = enabled ? "grant" : "remove";

    if (
      !window.confirm(
        `Are you sure you want to ${action} Damage & Replacement management access ${enabled ? "to" : "from"} ${employee.full_name}?`
      )
    ) {
      return;
    }

    setPermissionSavingId(employee.id);
    setNotice("");
    setError("");

    try {
      const { data, error: updateError } = await supabase
        .from("profiles")
        .update({
          can_manage_damage_replacement: enabled,
          updated_at: new Date().toISOString(),
        })
        .eq("id", employee.id)
        .eq("role", "employee")
        .eq("status", "approved")
        .select("id, can_manage_damage_replacement")
        .maybeSingle();

      if (updateError) {
        setError(updateError.message);
        return;
      }

      if (!data) {
        setError(
          "Permission was not updated. Confirm that the employee is still approved and that your Admin access is active."
        );
        return;
      }

      setEmployees((current) =>
        current.map((item) =>
          item.id === employee.id
            ? {
                ...item,
                can_manage_damage_replacement:
                  data.can_manage_damage_replacement,
              }
            : item
        )
      );

      setNotice(
        `Damage & Replacement management access ${enabled ? "granted to" : "removed from"} ${employee.full_name}.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update Damage & Replacement permission."
      );
    } finally {
      setPermissionSavingId(null);
    }
  }

  function refreshEmployees() {
    setLoading(true);
    void loadEmployees();
  }

  const pendingCount = employees.filter(
    (employee) => employee.status === "pending"
  ).length;

  const approvedCount = employees.filter(
    (employee) => employee.status === "approved"
  ).length;

  const rejectedCount = employees.filter(
    (employee) => employee.status === "rejected"
  ).length;

  const filteredEmployees =
    filter === "all"
      ? employees
      : employees.filter((employee) => employee.status === filter);

  function statusStyle(status: Employee["status"]) {
    if (status === "approved") return "bg-green-50 text-green-700";
    if (status === "rejected") return "bg-red-50 text-red-700";
    return "bg-amber-50 text-amber-700";
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 text-slate-800 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-widest text-slate-500">
              FEATHERLITE / MANAGEMENT
            </p>

            <h1 className="mt-2 text-3xl font-bold text-slate-900">
              Team & Access
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Manage employee accounts and access permissions.
            </p>
          </div>

          <button
            onClick={refreshEmployees}
            disabled={loading}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-100 disabled:opacity-50"
          >
            ↻ Refresh
          </button>
        </header>

        {/* Success Message */}
        {notice && (
          <div className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
            {notice}
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Summary Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total Accounts", value: employees.length },
            { label: "Pending Approval", value: pendingCount },
            { label: "Approved", value: approvedCount },
            { label: "Rejected", value: rejectedCount },
          ].map((item) => (
            <article
              key={item.label}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <p className="text-sm text-slate-500">
                {item.label}
              </p>

              <p className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : item.value}
              </p>
            </article>
          ))}
        </section>

        {/* Employee Accounts */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Employee Accounts
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Review registrations and manage account status.
              </p>
            </div>

            <select
              value={filter}
              onChange={(event) =>
                setFilter(event.target.value as Filter)
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-green-600"
            >
              <option value="all">All accounts</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          {loading ? (
            <div className="p-10 text-center text-slate-500">
              Loading employee accounts...
            </div>
          ) : filteredEmployees.length === 0 ? (
            <div className="p-10 text-center text-slate-500">
              No employee accounts found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-275 text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-4">Employee</th>
                    <th className="px-5 py-4">Role</th>
                    <th className="px-5 py-4">Registered</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4">Invoice Finalization</th>
                    <th className="px-5 py-4">Damage & Replacement</th>
                    <th className="px-5 py-4">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredEmployees.map((employee) => (
                    <tr key={employee.id}>
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-800">
                          {employee.full_name}
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          {employee.email || "Email unavailable"}
                        </p>
                      </td>

                      <td className="px-5 py-4 capitalize">
                        {employee.role}
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {new Date(employee.created_at).toLocaleDateString(
                          "en-IN",
                          {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          }
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${statusStyle(
                            employee.status
                          )}`}
                        >
                          {employee.status}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        {employee.role === "admin" ? (
                          <span className="text-xs font-semibold text-green-700">
                            Always allowed
                          </span>
                        ) : employee.status !== "approved" ? (
                          <span className="text-xs text-slate-400">
                            Available after approval
                          </span>
                        ) : (
                          <div className="flex min-w-44 flex-col gap-2">
                            <label className="inline-flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={Boolean(employee.can_approve_invoices)}
                                disabled={permissionSavingId === employee.id || savingId === employee.id}
                                onChange={(event) =>
                                  void updateInvoicePermission(employee, event.target.checked)
                                }
                                className="h-4 w-4 rounded border-slate-300 text-green-600 focus:ring-green-600 disabled:opacity-50"
                              />
                              <span className="text-xs font-semibold text-slate-700">
                                {employee.can_approve_invoices ? "Access enabled" : "Access disabled"}
                              </span>
                            </label>
                            <span className="text-xs text-slate-500">
                              {permissionSavingId === employee.id
                                ? "Updating permission..."
                                : employee.can_approve_invoices
                                  ? "Can finalize invoices"
                                  : "Cannot finalize invoices"}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        {employee.role === "admin" ? (
                          <span className="text-xs font-semibold text-green-700">
                            Always allowed
                          </span>
                        ) : employee.status !== "approved" ? (
                          <span className="text-xs text-slate-400">
                            Available after approval
                          </span>
                        ) : (
                          <div className="flex min-w-52 flex-col gap-2">
                            <label className="inline-flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={Boolean(employee.can_manage_damage_replacement)}
                                disabled={
                                  permissionSavingId === employee.id ||
                                  savingId === employee.id
                                }
                                onChange={(event) =>
                                  void updateDamageReplacementPermission(
                                    employee,
                                    event.target.checked
                                  )
                                }
                                className="h-4 w-4 rounded border-slate-300 text-green-600 focus:ring-green-600 disabled:opacity-50"
                              />
                              <span className="text-xs font-semibold text-slate-700">
                                {employee.can_manage_damage_replacement
                                  ? "Access enabled"
                                  : "Access disabled"}
                              </span>
                            </label>
                            <span className="text-xs text-slate-500">
                              {permissionSavingId === employee.id
                                ? "Updating permission..."
                                : employee.can_manage_damage_replacement
                                  ? "Can edit, delete, approve and manage workflows"
                                  : "View and create only"}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        {employee.role === "admin" ? (
                          <span className="text-xs text-slate-400">
                            Protected account
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {employee.status !== "approved" && (
                              <button
                                disabled={savingId === employee.id}
                                onClick={() =>
                                  updateStatus(employee, "approved")
                                }
                                className="rounded-md bg-green-600 px-3 py-2 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                              >
                                {savingId === employee.id
                                  ? "Saving..."
                                  : "Approve"}
                              </button>
                            )}

                            {employee.status !== "rejected" && (
                              <button
                                disabled={savingId === employee.id}
                                onClick={() =>
                                  updateStatus(employee, "rejected")
                                }
                                className="rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                              >
                                {savingId === employee.id
                                  ? "Saving..."
                                  : "Reject"}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Back to Dashboard */}
        <button
          onClick={() => router.push("/")}
          className="text-sm font-semibold text-slate-600 hover:text-slate-900"
        >
          ← Back to Dashboard
        </button>

      </div>
    </main>
  );
}
