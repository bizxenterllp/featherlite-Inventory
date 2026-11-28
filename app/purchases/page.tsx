
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

type Product = {
  id: string;
  name: string;
  sku: string;
  colour: string;
};

type Supplier = {
  id: string;
  company_name: string;
  contact_person: string | null;
  phone: string | null;
};

type Purchase = {
  id: string;
  orderNo: string;
  supplier: string;
  product: string;
  sku: string;
  productId: string;
  quantity: number;
  receivedQuantity: number;
  remainingQuantity: number;
  date: string;
  status: "Ordered" | "Partially Received" | "Received";
};

type PurchaseRow = {
  id: string;
  order_no: string;
  supplier_name: string;
  product_id: string;
  quantity: number;
  received_quantity: number;
  order_date: string;
  status: "Ordered" | "Partially Received" | "Received";
  products:
    | { name: string; sku: string }
    | { name: string; sku: string }[]
    | null;
};

export default function PurchasesPage() {
  const router = useRouter();

  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  const [supplierId, setSupplierId] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("10");
  const [date, setDate] = useState("");

  const [receivingOrderId, setReceivingOrderId] = useState<string | null>(null);
  const [receiveQuantity, setReceiveQuantity] = useState("1");
  const [receiveNote, setReceiveNote] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [receiving, setReceiving] = useState(false);

  const loadPurchases = useCallback(async () => {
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

      const [productsResult, suppliersResult, purchasesResult] =
        await Promise.all([
          supabase
            .from("products")
            .select("id, name, sku, colour")
            .order("name", { ascending: true }),

          supabase
            .from("suppliers")
            .select("id, company_name, contact_person, phone")
            .order("company_name", { ascending: true }),

          supabase
            .from("purchase_orders")
            .select(
              "id, order_no, supplier_name, product_id, quantity, received_quantity, order_date, status, products(name, sku)"
            )
            .order("created_at", { ascending: false }),
        ]);

      if (productsResult.error) {
        throw new Error(productsResult.error.message);
      }

      if (suppliersResult.error) {
        throw new Error(suppliersResult.error.message);
      }

      if (purchasesResult.error) {
        throw new Error(purchasesResult.error.message);
      }

      const supplierList = (suppliersResult.data ?? []) as Supplier[];
      setSuppliers(supplierList);

      setSupplierId((current) => {
        if (supplierList.some((item) => item.id === current)) {
          return current;
        }
        return supplierList[0]?.id ?? "";
      });

      const productList = (productsResult.data ?? []) as Product[];
      setProducts(productList);

      setProductId((current) => {
        if (productList.some((item) => item.id === current)) {
          return current;
        }
        return productList[0]?.id ?? "";
      });

      const rows = (purchasesResult.data ?? []) as unknown as PurchaseRow[];

      const purchaseList: Purchase[] = rows.map((row) => {
        const relatedProduct = Array.isArray(row.products)
          ? row.products[0]
          : row.products;

        return {
          id: row.id,
          orderNo: row.order_no,
          supplier: row.supplier_name,
          product: relatedProduct?.name ?? "Product unavailable",
          sku: relatedProduct?.sku ?? "—",
          productId: row.product_id,
          quantity: Number(row.quantity),
          receivedQuantity: Number(row.received_quantity),
          remainingQuantity:
            Number(row.quantity) - Number(row.received_quantity),
          date: row.order_date,
          status: row.status,
        };
      });

      setPurchases(purchaseList);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load purchase orders."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const today = new Date();

      const localDate = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0"),
      ].join("-");

      setDate(localDate);
      void loadPurchases();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadPurchases]);

  async function addPurchase(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    setError("");

    const qty = Number(quantity);

    if (!supplierId) {
      setError("Please select a supplier. Add a supplier first if the list is empty.");
      return;
    }

    if (!productId) {
      setError("Please select a product.");
      return;
    }

    if (!Number.isSafeInteger(qty) || qty <= 0) {
      setError("Please enter a valid positive whole-number quantity.");
      return;
    }

    if (!date) {
      setError("Please select an order date.");
      return;
    }

    setSaving(true);

    try {
      const { data, error: createError } = await supabase.rpc(
        "create_purchase_order",
        {
          p_supplier_id: supplierId,
          p_product_id: productId,
          p_quantity: qty,
          p_order_date: date,
        }
      );

      if (createError) {
        throw new Error(createError.message);
      }

      const result = data as { order_no?: string };

      setMessage(
        `Purchase order ${result?.order_no ?? ""} created successfully.`
      );

      setQuantity("10");

      await loadPurchases();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create purchase order."
      );
    } finally {
      setSaving(false);
    }
  }

  function openReceivingForm(purchase: Purchase) {
    setMessage("");
    setError("");
    setReceivingOrderId(purchase.id);
    setReceiveQuantity(String(purchase.remainingQuantity));
    setReceiveNote("");
  }

  async function receiveGoods(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    setError("");

    const purchase = purchases.find(
      (item) => item.id === receivingOrderId
    );

    if (!purchase) {
      setError("Please select a valid purchase order.");
      return;
    }

    const qty = Number(receiveQuantity);

    if (!Number.isSafeInteger(qty) || qty <= 0) {
      setError("Please enter a valid positive whole-number quantity.");
      return;
    }

    if (qty > purchase.remainingQuantity) {
      setError(
        `Only ${purchase.remainingQuantity} units are remaining to receive.`
      );
      return;
    }

    setReceiving(true);

    try {
      const { data, error: receiveError } = await supabase.rpc(
        "receive_purchase_goods",
        {
          p_purchase_id: purchase.id,
          p_receive_quantity: qty,
          p_note: receiveNote.trim() || null,
        }
      );

      if (receiveError) {
        throw new Error(receiveError.message);
      }

      const result = data as {
        order_no?: string;
        remaining_quantity?: number;
        status?: string;
      };

      setMessage(
        `${qty} units received for ${result?.order_no ?? purchase.orderNo}. ${
          result?.remaining_quantity === 0
            ? "Order fully received."
            : `${result?.remaining_quantity ?? 0} units still pending.`
        }`
      );

      setReceivingOrderId(null);
      setReceiveQuantity("1");
      setReceiveNote("");

      await loadPurchases();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to receive purchase goods."
      );
    } finally {
      setReceiving(false);
    }
  }

  const orderedCount = purchases.filter(
    (purchase) => purchase.status === "Ordered"
  ).length;

  const partialCount = purchases.filter(
    (purchase) => purchase.status === "Partially Received"
  ).length;

  const receivedCount = purchases.filter(
    (purchase) => purchase.status === "Received"
  ).length;

  const totalUnits = purchases.reduce(
    (total, purchase) => total + purchase.quantity,
    0
  );

  const totalReceived = purchases.reduce(
    (total, purchase) => total + purchase.receivedQuantity,
    0
  );

  const filteredPurchases = useMemo(() => {
    const q = search.toLowerCase().trim();

    return purchases.filter((purchase) => {
      const matchesSearch =
        purchase.orderNo.toLowerCase().includes(q) ||
        purchase.supplier.toLowerCase().includes(q) ||
        purchase.product.toLowerCase().includes(q) ||
        purchase.sku.toLowerCase().includes(q);

      const matchesStatus =
        statusFilter === "All" || purchase.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [purchases, search, statusFilter]);

  return (
    <main className="min-h-screen bg-slate-50 p-4 text-slate-800 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/" className="text-sm text-blue-700 hover:underline">
              ← Back to Dashboard
            </Link>

            <h1 className="mt-3 text-3xl font-bold">
              Purchase Management
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Manage supplier orders and goods receiving
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadPurchases()}
            disabled={loading}
            className="rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-60"
          >
            {loading ? "Refreshing..." : "Refresh Orders"}
          </button>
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

        {/* Summary Cards */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Purchase Orders</p>
            <p className="mt-2 text-3xl font-bold">
              {loading ? "—" : purchases.length}
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Awaiting Receipt</p>
            <p className="mt-2 text-3xl font-bold">
              {loading ? "—" : orderedCount}
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Partially Received</p>
            <p className="mt-2 text-3xl font-bold">
              {loading ? "—" : partialCount}
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Received Orders</p>
            <p className="mt-2 text-3xl font-bold">
              {loading ? "—" : receivedCount}
            </p>
          </div>
        </section>

        {/* Main Content */}
        <section className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">

          {/* Purchase Orders Table */}
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Purchase Orders</h2>

              <button
                type="button"
                onClick={() => void loadPurchases()}
                className="text-sm font-medium text-blue-700 hover:underline"
              >
                Refresh
              </button>
            </div>

            {/* Search and Filter */}
            <div className="mb-4 flex flex-col gap-3 sm:flex-row">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search PO, supplier, product, SKU..."
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border px-3 py-2 text-sm sm:w-48"
              >
                <option value="All">All Statuses</option>
                <option value="Ordered">Ordered</option>
                <option value="Partially Received">Partially Received</option>
                <option value="Received">Received</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-212.5 text-left text-sm">
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    <th className="p-3">Order No.</th>
                    <th className="p-3">Supplier</th>
                    <th className="p-3">Product</th>
                    <th className="p-3">Qty</th>
                    <th className="p-3">Received</th>
                    <th className="p-3">Order Date</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Action</th>
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="p-6 text-center text-slate-500"
                      >
                        Loading purchase orders...
                      </td>
                    </tr>
                  ) : (
                    <>
                      {filteredPurchases.map((purchase) => (
                        <>
                          <tr
                            key={purchase.id}
                            className="border-b last:border-0"
                          >
                            <td className="p-3 font-medium">
                              {purchase.orderNo}
                            </td>

                            <td className="p-3">{purchase.supplier}</td>

                            <td className="p-3">
                              <div>{purchase.product}</div>
                              <div className="text-xs text-slate-500">
                                {purchase.sku}
                              </div>
                            </td>

                            <td className="p-3">{purchase.quantity}</td>

                            <td className="p-3">
                              {purchase.receivedQuantity} / {purchase.quantity}
                            </td>

                            <td className="whitespace-nowrap p-3">
                              {purchase.date}
                            </td>

                            <td className="p-3">
                              <span
                                className={`whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${
                                  purchase.status === "Received"
                                    ? "bg-green-100 text-green-700"
                                    : purchase.status === "Partially Received"
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-blue-100 text-blue-700"
                                }`}
                              >
                                {purchase.status}
                              </span>
                            </td>

                            <td className="p-3">
                              {purchase.remainingQuantity > 0 && (
                                <button
                                  type="button"
                                  onClick={() => openReceivingForm(purchase)}
                                  className="whitespace-nowrap rounded-lg bg-green-700 px-3 py-2 text-xs font-semibold text-white hover:bg-green-800"
                                >
                                  Receive Goods
                                </button>
                              )}

                              {purchase.status === "Received" && (
                                <span className="text-xs font-medium text-green-700">
                                  Completed
                                </span>
                              )}
                            </td>
                          </tr>

                          {receivingOrderId === purchase.id && (
                            <tr key={`${purchase.id}-receive`}>
                              <td colSpan={8} className="bg-slate-50 p-4">
                                <form
                                  onSubmit={receiveGoods}
                                  className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
                                >
                                  <div className="sm:col-span-2">
                                    <p className="font-semibold">
                                      Receive goods — {purchase.orderNo}
                                    </p>
                                    <p className="mt-1 text-xs text-slate-500">
                                      Remaining quantity:{" "}
                                      {purchase.remainingQuantity}
                                    </p>
                                  </div>

                                  <div>
                                    <label className="mb-1 block text-xs font-medium">
                                      Quantity to Receive
                                    </label>
                                    <input
                                      type="number"
                                      min="1"
                                      max={purchase.remainingQuantity}
                                      step="1"
                                      required
                                      value={receiveQuantity}
                                      onChange={(e) =>
                                        setReceiveQuantity(e.target.value)
                                      }
                                      className="w-full rounded-lg border bg-white p-2 text-sm"
                                    />
                                  </div>

                                  <div>
                                    <label className="mb-1 block text-xs font-medium">
                                      Receiving Note (optional)
                                    </label>
                                    <input
                                      value={receiveNote}
                                      onChange={(e) =>
                                        setReceiveNote(e.target.value)
                                      }
                                      placeholder="Challan / delivery note"
                                      className="w-full rounded-lg border bg-white p-2 text-sm"
                                    />
                                  </div>

                                  <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-4">
                                    <button
                                      type="submit"
                                      disabled={receiving}
                                      className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-60"
                                    >
                                      {receiving
                                        ? "Saving..."
                                        : "Confirm Receiving"}
                                    </button>

                                    <button
                                      type="button"
                                      disabled={receiving}
                                      onClick={() => setReceivingOrderId(null)}
                                      className="rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </form>
                              </td>
                            </tr>
                          )}
                        </>
                      ))}

                      {filteredPurchases.length === 0 && (
                        <tr>
                          <td
                            colSpan={8}
                            className="p-6 text-center text-slate-500"
                          >
                            {purchases.length === 0
                              ? "No purchase orders found. Create your first order."
                              : "No matching purchase orders found."}
                          </td>
                        </tr>
                      )}
                    </>
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm text-slate-500">
              <p>Total units ordered: {loading ? "—" : totalUnits}</p>
              <p>Total units received: {loading ? "—" : totalReceived}</p>
            </div>
          </div>

          {/* Create Purchase Order Form */}
          <form
            onSubmit={addPurchase}
            className="space-y-4 rounded-xl border bg-white p-5 shadow-sm"
          >
            <h2 className="text-xl font-semibold">
              Create Purchase Order
            </h2>

            {/* Supplier Dropdown */}
            <div>
              <label className="mb-1 block text-sm font-medium">
                Supplier Name
              </label>

              <select
                required
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                disabled={suppliers.length === 0 || loading}
                className="w-full rounded-lg border p-3 disabled:bg-slate-100"
              >
                <option value="">
                  {suppliers.length === 0
                    ? "No suppliers available"
                    : "Select a supplier"}
                </option>

                {suppliers.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.company_name}
                    {item.contact_person
                      ? ` — ${item.contact_person}`
                      : ""}
                  </option>
                ))}
              </select>

              {suppliers.length === 0 && !loading && (
                <p className="mt-1 text-xs text-amber-700">
                  Add a supplier in the Suppliers page before creating a
                  purchase order.
                </p>
              )}
            </div>

            {/* Product Dropdown */}
            <div>
              <label className="mb-1 block text-sm font-medium">
                Product
              </label>

              <select
                required
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                disabled={products.length === 0 || loading}
                className="w-full rounded-lg border p-3 disabled:bg-slate-100"
              >
                {products.length === 0 && (
                  <option value="">No products available</option>
                )}

                {products.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} — {item.sku}
                  </option>
                ))}
              </select>

              {products.length === 0 && !loading && (
                <p className="mt-1 text-xs text-amber-700">
                  Add products in Products & Varieties before creating a
                  purchase order.
                </p>
              )}
            </div>

            {/* Quantity */}
            <div>
              <label className="mb-1 block text-sm font-medium">
                Quantity
              </label>

              <input
                required
                type="number"
                min="1"
                step="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border p-3"
              />
            </div>

            {/* Order Date */}
            <div>
              <label className="mb-1 block text-sm font-medium">
                Order Date
              </label>

              <input
                required
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border p-3"
              />
            </div>

            <button
              type="submit"
              disabled={
                saving ||
                loading ||
                products.length === 0 ||
                suppliers.length === 0
              }
              className="w-full rounded-lg bg-blue-700 px-4 py-3 font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Creating..." : "Create Purchase Order"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
