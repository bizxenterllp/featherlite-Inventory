
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type StockItem = {
  id: string;
  sku: string;
  name: string;
  colour: string;
  stock: number;
};

type Movement = {
  id: string;
  date: string;
  sku: string;
  name: string;
  type: "Stock In" | "Stock Out";
  quantity: number;
  note: string;
  previousStock: number;
  newStock: number;
};

type ProductRow = {
  id: string;
  sku: string;
  name: string;
  colour: string;
  stock_quantity: number;
};

type MovementRow = {
  id: string;
  movement_type: "stock_in" | "stock_out";
  quantity: number;
  previous_stock: number;
  new_stock: number;
  reference: string | null;
  created_at: string;
  products:
    | { name: string; sku: string; colour: string }
    | { name: string; sku: string; colour: string }[]
    | null;
};

export default function InventoryPage() {
  const supabase = createClient();
  const router = useRouter();

  const [items, setItems] = useState<StockItem[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [search, setSearch] = useState("");
  const [type, setType] = useState<"Stock In" | "Stock Out">("Stock In");
  const [sku, setSku] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadInventory = useCallback(async () => {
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

      const [productsResult, movementsResult] = await Promise.all([
        supabase
          .from("products")
          .select("id, sku, name, colour, stock_quantity")
          .order("name", { ascending: true }),

        supabase
          .from("stock_movements")
          .select(
            "id, movement_type, quantity, previous_stock, new_stock, reference, created_at, products(name, sku, colour)"
          )
          .order("created_at", { ascending: false })
          .limit(100),
      ]);

      if (productsResult.error) {
        throw new Error(productsResult.error.message);
      }

      if (movementsResult.error) {
        throw new Error(movementsResult.error.message);
      }

      const productRows = (productsResult.data ?? []) as ProductRow[];

      const stockItems: StockItem[] = productRows.map((product) => ({
        id: product.id,
        sku: product.sku,
        name: product.name,
        colour: product.colour,
        stock: Number(product.stock_quantity ?? 0),
      }));

      const movementRows = (movementsResult.data ?? []) as unknown as MovementRow[];

      const history: Movement[] = movementRows.map((movement) => {
        const relatedProduct = Array.isArray(movement.products)
          ? movement.products[0]
          : movement.products;

        return {
          id: movement.id,
          date: new Date(movement.created_at).toLocaleString("en-IN"),
          sku: relatedProduct?.sku ?? "—",
          name: relatedProduct?.name ?? "Deleted product",
          type:
            movement.movement_type === "stock_in"
              ? "Stock In"
              : "Stock Out",
          quantity: Number(movement.quantity),
          note: movement.reference || "—",
          previousStock: Number(movement.previous_stock),
          newStock: Number(movement.new_stock),
        };
      });

      setItems(stockItems);
      setMovements(history);

      setSku((currentSku) => {
        if (stockItems.some((item) => item.id === currentSku)) {
          return currentSku;
        }
        return stockItems[0]?.id ?? "";
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load inventory data."
      );
    } finally {
      setLoading(false);
    }
  }, [router, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadInventory();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadInventory]);

  const selectedItem = items.find((item) => item.id === sku);

  const filteredItems = useMemo(() => {
    const q = search.toLowerCase().trim();

    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.colour.toLowerCase().includes(q)
    );
  }, [items, search]);

  const totalStock = items.reduce((sum, item) => sum + item.stock, 0);

  const lowStock = items.filter(
    (item) => item.stock > 0 && item.stock <= 5
  ).length;

  const outOfStock = items.filter((item) => item.stock === 0).length;

  async function recordMovement(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    setError("");

    const qty = Number(quantity);

    if (!selectedItem) {
      setError("Please select a product.");
      return;
    }

    if (!Number.isSafeInteger(qty) || qty <= 0) {
      setError("Please enter a valid positive whole-number quantity.");
      return;
    }

    if (type === "Stock Out" && qty > selectedItem.stock) {
      setError("Not enough stock available for dispatch.");
      return;
    }

    setSaving(true);

    try {
      const { error: movementError } = await supabase.rpc(
        "record_stock_movement",
        {
          p_product_id: selectedItem.id,
          p_movement_type: type === "Stock In" ? "stock_in" : "stock_out",
          p_quantity: qty,
          p_note: note.trim() || null,
        }
      );

      if (movementError) {
        throw new Error(movementError.message);
      }

      setMessage(
        `${type} recorded successfully: ${qty} × ${selectedItem.name}`
      );

      setQuantity("1");
      setNote("");

      await loadInventory();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to record stock movement."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 text-slate-800 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/" className="text-sm text-blue-700 hover:underline">
              ← Back to Dashboard
            </Link>

            <h1 className="mt-3 text-3xl font-bold">
              Inventory Management
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              FeatherLite warehouse stock overview and movement records
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadInventory()}
            disabled={loading}
            className="rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Refreshing..." : "Refresh Stock"}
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

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Product Varieties", value: items.length },
            { label: "Total Units in Stock", value: totalStock },
            { label: "Low Stock (1–5)", value: lowStock },
            { label: "Out of Stock", value: outOfStock },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-xl border bg-white p-5 shadow-sm"
            >
              <p className="text-sm text-slate-500">{card.label}</p>
              <p className="mt-2 text-3xl font-bold">
                {loading ? "—" : card.value}
              </p>
            </div>
          ))}
        </section>

        <section className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Current Stock</h2>

              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, SKU, colour..."
                className="w-full rounded-lg border px-3 py-2 text-sm sm:w-64"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-145 text-left text-sm">
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    <th className="p-3">SKU</th>
                    <th className="p-3">Product</th>
                    <th className="p-3">Colour</th>
                    <th className="p-3">In Stock</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="p-6 text-center text-slate-500"
                      >
                        Loading inventory...
                      </td>
                    </tr>
                  ) : (
                    <>
                      {filteredItems.map((item) => (
                        <tr key={item.id} className="border-b last:border-0">
                          <td className="p-3 font-medium">{item.sku}</td>
                          <td className="p-3">{item.name}</td>
                          <td className="p-3">{item.colour}</td>
                          <td className="p-3 font-semibold">{item.stock}</td>
                          <td className="p-3">
                            <span
                              className={`rounded-full px-2 py-1 text-xs font-semibold ${
                                item.stock === 0
                                  ? "bg-red-100 text-red-700"
                                  : item.stock <= 5
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-green-100 text-green-700"
                              }`}
                            >
                              {item.stock === 0
                                ? "Out of Stock"
                                : item.stock <= 5
                                  ? "Low Stock"
                                  : "Available"}
                            </span>
                          </td>
                        </tr>
                      ))}

                      {filteredItems.length === 0 && (
                        <tr>
                          <td
                            colSpan={5}
                            className="p-6 text-center text-slate-500"
                          >
                            {items.length === 0
                              ? "No products found. Add products from Products & Varieties first."
                              : "No matching products found."}
                          </td>
                        </tr>
                      )}
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <form
            onSubmit={recordMovement}
            className="space-y-4 rounded-xl border bg-white p-5 shadow-sm"
          >
            <h2 className="text-xl font-semibold">
              Record Stock Movement
            </h2>

            <div>
              <label className="mb-1 block text-sm font-medium">
                Movement Type
              </label>

              <select
                value={type}
                onChange={(e) =>
                  setType(e.target.value as "Stock In" | "Stock Out")
                }
                className="w-full rounded-lg border p-3"
              >
                <option value="Stock In">Stock In — Goods Received</option>
                <option value="Stock Out">Stock Out — Goods Dispatched</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">
                Product / SKU
              </label>

              <select
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                required
                disabled={items.length === 0 || loading}
                className="w-full rounded-lg border p-3 disabled:bg-slate-100"
              >
                {items.length === 0 && (
                  <option value="">No products available</option>
                )}

                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} — {item.sku}
                  </option>
                ))}
              </select>

              {selectedItem && (
                <p className="mt-1 text-xs text-slate-500">
                  Current available stock: {selectedItem.stock}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">
                Quantity
              </label>

              <input
                type="number"
                min="1"
                step="1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border p-3"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">
                Reference / Notes (optional)
              </label>

              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Supplier, challan, customer..."
                className="w-full rounded-lg border p-3"
              />
            </div>

            <button
              type="submit"
              disabled={saving || loading || items.length === 0}
              className={`w-full rounded-lg px-4 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 ${
                type === "Stock In"
                  ? "bg-green-700 hover:bg-green-800"
                  : "bg-blue-700 hover:bg-blue-800"
              }`}
            >
              {saving
                ? "Saving..."
                : type === "Stock In"
                  ? "Receive Goods"
                  : "Dispatch Goods"}
            </button>
          </form>
        </section>

        <section className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">
              Stock Movement History
            </h2>

            <span className="text-xs text-slate-500">
              Latest 100 movements
            </span>
          </div>

          {loading ? (
            <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-500">
              Loading movement history...
            </p>
          ) : movements.length === 0 ? (
            <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-500">
              No movements yet. Record a stock receipt or dispatch above to
              see it here.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-150 text-left text-sm">
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    <th className="p-3">Date / Time</th>
                    <th className="p-3">Product</th>
                    <th className="p-3">SKU</th>
                    <th className="p-3">Movement</th>
                    <th className="p-3">Quantity</th>
                    <th className="p-3">Stock After</th>
                    <th className="p-3">Reference / Notes</th>
                  </tr>
                </thead>

                <tbody>
                  {movements.map((movement) => (
                    <tr key={movement.id} className="border-b last:border-0">
                      <td className="whitespace-nowrap p-3">
                        {movement.date}
                      </td>
                      <td className="p-3">{movement.name}</td>
                      <td className="p-3">{movement.sku}</td>
                      <td className="p-3">
                        <span
                          className={`rounded-full px-2 py-1 text-xs font-semibold ${
                            movement.type === "Stock In"
                              ? "bg-green-100 text-green-700"
                              : "bg-blue-100 text-blue-700"
                          }`}
                        >
                          {movement.type}
                        </span>
                      </td>
                      <td className="p-3 font-semibold">
                        {movement.quantity}
                      </td>
                      <td className="p-3">
                        {movement.previousStock} → {movement.newStock}
                      </td>
                      <td className="p-3">{movement.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
