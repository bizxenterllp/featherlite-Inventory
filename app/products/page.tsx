
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  category: string;
  name: string;
  variant: string;
  colour: string;
  sku: string;
  purchased_quantity: number;
  sold_quantity: number;
  stock_quantity: number;
  created_at: string;
  updated_at: string;
  is_active: boolean;
  hsn_code: string | null;
  gst_rate: number;
};

type ProductFormData = {
  name: string;
  variant: string;
  category: string;
  colour: string;
  sku: string;
  openingStock: number;
  hsnCode: string;
  gstRate: number;
};

const categories = [
  "All categories",
  "Office Chair",
  "Visitor Chair",
  "Visitor / Training Chair",
  "Student Chair",
  "Tandem Seating",
  "Table / Ancillary",
];

const colours = [
  "All colours",
  "Black",
  "Grey",
  "Orange",
  "Brown",
  "Dark Grey",
  "Not specified",
];

const stockOptions = [
  "All stock",
  "In stock",
  "Low stock",
  "Out of stock",
];

const emptyForm: ProductFormData = {
  name: "",
  variant: "",
  category: "Office Chair",
  colour: "Black",
  sku: "",
  openingStock: 0,
  hsnCode: "",
  gstRate: 18,
};

const chairImportData = [
  { name: "EHE2-AB-HAM-SD-L (Pinnacle)", variant: "HB", category: "Office Chair", colour: "Brown", opening_stock: 1 },
  { name: "V Smart", variant: "4 Leg", category: "Office Chair", colour: "Black", opening_stock: 6 },
  { name: "R Smart", variant: "Revolving", category: "Office Chair", colour: "Black", opening_stock: 14 },
  { name: "Optima", variant: "MB Chrome", category: "Office Chair", colour: "Black", opening_stock: 9 },
  { name: "R-Student Chair", variant: "Metal", category: "Student Chair", colour: "Black", opening_stock: 4 },
  { name: "Indigo", variant: "MB", category: "Office Chair", colour: "Black", opening_stock: 1 },
  { name: "Helix", variant: "HB", category: "Office Chair", colour: "Grey", opening_stock: 21 },
  { name: "Pulse", variant: "MB", category: "Office Chair", colour: "Dark Grey", opening_stock: 11 },
  { name: "Pulse", variant: "HB", category: "Office Chair", colour: "Dark Grey", opening_stock: 4 },
  { name: "V-Forum", variant: "SB 4 Leg Wheels", category: "Visitor / Training Chair", colour: "Black", opening_stock: 10 },
  { name: "Tycoon Leather Chair", variant: "HB Revolving", category: "Office Chair", colour: "Brown", opening_stock: 9 },
  { name: "CS-6031E Leather Chair", variant: "HB Revolving", category: "Office Chair", colour: "Black", opening_stock: 10 },
  { name: "Pixel Leather Chair", variant: "MB", category: "Office Chair", colour: "Not specified", opening_stock: 2 },
  { name: "Pixel Leather Chair", variant: "HB", category: "Office Chair", colour: "Not specified", opening_stock: 1 },
  { name: "Contact Project", variant: "LB 32 Leg Ports", category: "Office Chair", colour: "Not specified", opening_stock: 32 },
  { name: "EHE2-AG-HAM-SD-L", variant: "Executive Chair", category: "Office Chair", colour: "Grey", opening_stock: 1 },
  { name: "Alpha", variant: "MB", category: "Office Chair", colour: "Black", opening_stock: 45 },
  { name: "Alpha", variant: "MB", category: "Office Chair", colour: "Grey", opening_stock: 26 },
  { name: "V-Alpha", variant: "SB", category: "Visitor / Training Chair", colour: "Black", opening_stock: 10 },
  { name: "V-Alpha", variant: "SB", category: "Visitor / Training Chair", colour: "Grey", opening_stock: 10 },
  { name: "Amaze", variant: "MB", category: "Office Chair", colour: "Grey", opening_stock: 31 },
  { name: "R-Amaze", variant: "MB", category: "Office Chair", colour: "Black", opening_stock: 66 },
  { name: "Amaze", variant: "HB", category: "Office Chair", colour: "Grey", opening_stock: 7 },
  { name: "Astro", variant: "MB", category: "Office Chair", colour: "Black", opening_stock: 24 },
  { name: "Astro", variant: "HB", category: "Office Chair", colour: "Black", opening_stock: 7 },
  { name: "AllWork", variant: "MB", category: "Office Chair", colour: "Black", opening_stock: 25 },
  { name: "R-Anatom", variant: "MB", category: "Office Chair", colour: "Black", opening_stock: 30 },
  { name: "R-Anatom", variant: "HB", category: "Office Chair", colour: "Black", opening_stock: 9 },
  { name: "R-Comet", variant: "MB Adjustable", category: "Office Chair", colour: "Black", opening_stock: 39 },
  { name: "R-Comet", variant: "MB Fixed", category: "Office Chair", colour: "Black", opening_stock: 40 },
  { name: "R-Comet", variant: "HB Adjustable", category: "Office Chair", colour: "Black", opening_stock: 4 },
];

// Convert Supabase and JavaScript errors into readable text.
function getErrorMessage(err: unknown): string {
  if (typeof err === "string") return err;

  if (err instanceof Error) {
    return err.message || "Unknown JavaScript error";
  }

  if (err && typeof err === "object") {
    const value = err as Record<string, unknown>;

    const fields = [
      ["Message", value.message],
      ["Code", value.code],
      ["Details", value.details],
      ["Hint", value.hint],
      ["Status", value.status],
      ["Status text", value.statusText],
    ];

    const parts = fields
      .filter(
        ([, fieldValue]) =>
          fieldValue !== undefined &&
          fieldValue !== null &&
          String(fieldValue).trim() !== ""
      )
      .map(([label, fieldValue]) => `${label}: ${String(fieldValue)}`);

    if (parts.length > 0) return parts.join("\n");

    try {
      return JSON.stringify(value, Object.getOwnPropertyNames(value), 2);
    } catch {
      return String(err);
    }
  }

  return "Unknown error. Please check the browser console.";
}

export default function ProductsPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [products, setProducts] = useState<Product[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All categories");
  const [colour, setColour] = useState("All colours");
  const [stockFilter, setStockFilter] = useState("All stock");
  const [activeFilter, setActiveFilter] = useState("Active products");

  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<Product | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [formData, setFormData] = useState<ProductFormData>(emptyForm);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadProducts = useCallback(async () => {
    try {
      setError("");

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, status")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) throw profileError;

      setIsAdmin(
        profile?.role === "admin" && profile?.status === "approved"
      );

      const { data, error: productsError } = await supabase
        .from("products")
        .select("*")
        .order("created_at", { ascending: false });

      if (productsError) throw productsError;

      const records = (data ?? []) as Product[];
      setProducts(records);

      setSelected((current) =>
        current
          ? records.find((product) => product.id === current.id) ?? null
          : null
      );
    } catch (err) {
      console.error("Products loading error:", err);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [supabase, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProducts();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadProducts]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    return products.filter((product) => {
      const matchesSearch =
        !term ||
        [
          product.name,
          product.variant,
          product.colour,
          product.sku,
          product.category,
        ].some((value) => value.toLowerCase().includes(term));

      const matchesCategory =
        category === "All categories" ||
        product.category === category;

      const matchesColour =
        colour === "All colours" || product.colour === colour;

      const matchesActive =
        activeFilter === "All products" ||
        (activeFilter === "Active products" &&
          product.is_active !== false) ||
        (activeFilter === "Inactive products" &&
          product.is_active === false);

      const matchesStock =
        stockFilter === "All stock" ||
        (stockFilter === "In stock" && product.stock_quantity > 8) ||
        (stockFilter === "Low stock" &&
          product.stock_quantity > 0 &&
          product.stock_quantity <= 8) ||
        (stockFilter === "Out of stock" &&
          product.stock_quantity === 0);

      return (
        matchesSearch &&
        matchesCategory &&
        matchesColour &&
        matchesStock &&
        matchesActive
      );
    });
  }, [products, search, category, colour, stockFilter, activeFilter]);

  const activeProducts = products.filter(
    (product) => product.is_active !== false
  );

  const totalUnits = activeProducts.reduce(
    (sum, product) => sum + product.stock_quantity,
    0
  );

  const totalPurchased = activeProducts.reduce(
    (sum, product) => sum + product.purchased_quantity,
    0
  );

  const totalSold = activeProducts.reduce(
    (sum, product) => sum + product.sold_quantity,
    0
  );

  const lowStockCount = activeProducts.filter(
    (product) =>
      product.stock_quantity > 0 && product.stock_quantity <= 8
  ).length;

  function openAddForm() {
    setEditing(null);
    setFormData(emptyForm);
    setError("");
    setMessage("");
    setShowForm(true);
  }

  function openEditForm(product: Product) {
    setEditing(product);
    setFormData({
      name: product.name,
      variant: product.variant,
      category: product.category,
      colour: product.colour,
      sku: product.sku,
      openingStock: product.stock_quantity,
      hsnCode: product.hsn_code ?? "",
      gstRate: Number(product.gst_rate ?? 0),
    });
    setError("");
    setMessage("");
    setSelected(null);
    setShowForm(true);
  }

  async function saveProduct(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const name = formData.name.trim();
    const variant = formData.variant.trim();
    const sku = formData.sku.trim().toUpperCase();

    const openingStock = Math.max(
      0,
      Math.floor(Number(formData.openingStock) || 0)
    );
    const gstRate = Number(formData.gstRate);

    if (!Number.isFinite(gstRate) || gstRate < 0 || gstRate > 100) {
      setError("GST rate must be a number between 0 and 100.");
      return;
    }

    if (!name || !variant) {
      setError("Please enter product name and variant.");
      return;
    }

    if (editing && !sku) {
      setError("Please enter a unique SKU.");
      return;
    }

    if (
      editing &&
      products.some(
        (product) =>
          product.id !== editing.id &&
          product.sku.toLowerCase() === sku.toLowerCase()
      )
    ) {
      setError("This SKU already exists. Please enter a unique SKU.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      if (editing) {
        const { error: updateError } = await supabase
          .from("products")
          .update({
            name,
            variant,
            category: formData.category,
            colour: formData.colour,
            sku,
            ...(isAdmin
              ? {
                  hsn_code: formData.hsnCode.trim() || null,
                  gst_rate: gstRate,
                }
              : {}),
            updated_at: new Date().toISOString(),
          })
          .eq("id", editing.id);

        if (updateError) throw updateError;

        setMessage(`${name} was updated successfully.`);
        setShowForm(false);
        setEditing(null);
        await loadProducts();
      } else {
        const { data, error: insertError } = await supabase.rpc(
          "create_product_with_opening_stock",
          {
            p_name: name,
            p_variant: variant,
            p_category: formData.category,
            p_colour: formData.colour,
            p_opening_stock: openingStock,
            p_stock_date: new Date().toISOString().slice(0, 10),
          }
        );

        if (insertError) throw insertError;

        if (data?.success === false) {
          throw new Error(data?.message || "Product creation failed.");
        }

        const generatedSku = data?.sku ? String(data.sku) : "";

        if (isAdmin && generatedSku) {
          const { error: gstUpdateError } = await supabase
            .from("products")
            .update({
              hsn_code: formData.hsnCode.trim() || null,
              gst_rate: gstRate,
              updated_at: new Date().toISOString(),
            })
            .eq("sku", generatedSku);

          if (gstUpdateError) throw gstUpdateError;
        }

        setMessage(
          `${name} was added successfully. Generated SKU: ${
            generatedSku || "created automatically"
          }.${isAdmin ? ` GST rate: ${gstRate}%.` : " An Admin can configure its GST rate."}`
        );

        setShowForm(false);
        setFormData(emptyForm);
        setSearch("");
        setCategory("All categories");
        setColour("All colours");
        setStockFilter("All stock");
        setActiveFilter("Active products");

        await loadProducts();
      }
    } catch (err) {
      console.error("Save product error:", err);
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  // Import all confirmed opening-stock records.
  async function importOpeningStock() {
    if (products.length > 0) {
      setError(
        "Bulk import is intended for an empty catalogue. Existing products were found. No import was started."
      );
      return;
    }

    const confirmed = window.confirm(
      `Import all ${chairImportData.length} confirmed chair variants with opening stock dated 05 November 2026?`
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      console.log("Starting chair catalogue import.");
      console.log("Number of records:", chairImportData.length);

      const result = await supabase.rpc(
        "bulk_create_chair_products",
        {
          p_products: chairImportData,
          p_stock_date: "2026-11-05",
        }
      );

      // Log individual response properties.
      console.log("Import response data:", result.data);
      console.log("Import response error:", result.error);

      if (result.error) {
        const dbError = result.error;

        const diagnostic = [
          `Message: ${dbError.message || "Not provided"}`,
          `Code: ${dbError.code || "Not provided"}`,
          `Details: ${dbError.details || "Not provided"}`,
          `Hint: ${dbError.hint || "Not provided"}`,
        ].join("\n");

        console.error("SUPABASE IMPORT ERROR:\n" + diagnostic);

        setError("Import failed:\n" + diagnostic);
        return;
      }

      console.log(
        "Import returned data:",
        JSON.stringify(result.data, null, 2)
      );

      if (
        result.data &&
        typeof result.data === "object" &&
        "success" in result.data &&
        result.data.success === false
      ) {
        const returnedError = JSON.stringify(result.data, null, 2);
        setError("Database reported an unsuccessful import:\n" + returnedError);
        return;
      }

      const importedCount = Number(
        result.data?.imported_count ??
          result.data?.count ??
          chairImportData.length
      );

      setMessage(
        `Successfully imported ${importedCount} chair variants. SKUs were generated automatically and opening stock was recorded on 05 November 2026.`
      );

      await loadProducts();
    } catch (err: unknown) {
      console.error("Chair catalogue import error:", err);
      console.error("Import error message:", getErrorMessage(err));

      setError("Import failed:\n" + getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function deleteProduct(product: Product) {
    const confirmed = window.confirm(
      `Delete ${product.name} (${product.sku}) permanently if it has no transaction history? Products with linked history will be deactivated instead.`
    );

    if (!confirmed) return;

    setDeleting(true);
    setError("");
    setMessage("");

    try {
      const referenceChecks = await Promise.all([
        supabase
          .from("stock_movements")
          .select("id")
          .eq("product_id", product.id)
          .limit(1),

        supabase
          .from("purchase_orders")
          .select("id")
          .eq("product_id", product.id)
          .limit(1),

        supabase
          .from("sales_order_items")
          .select("id")
          .eq("product_id", product.id)
          .limit(1),
      ]);

      const failedCheck = referenceChecks.find(
        (result) => result.error
      );

      if (failedCheck?.error) throw failedCheck.error;

      const hasHistory = referenceChecks.some(
        (result) => (result.data?.length ?? 0) > 0
      );

      if (hasHistory) {
        const { error: deactivateError } = await supabase
          .from("products")
          .update({
            is_active: false,
            updated_at: new Date().toISOString(),
          })
          .eq("id", product.id);

        if (deactivateError) throw deactivateError;

        setMessage(
          `${product.name} has transaction history, so it was deactivated instead of deleted.`
        );
      } else {
        const { error: deleteError } = await supabase
          .from("products")
          .delete()
          .eq("id", product.id);

        if (deleteError) throw deleteError;

        setMessage(`${product.name} was deleted successfully.`);
      }

      setSelected(null);
      await loadProducts();
    } catch (err) {
      console.error("Delete product error:", err);
      setError(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  async function toggleProductActive(product: Product) {
    const nextActive = product.is_active === false;

    const confirmed = window.confirm(
      nextActive
        ? `Reactivate ${product.name}?`
        : `Deactivate ${product.name}? It will be hidden from the active catalogue but its history will remain.`
    );

    if (!confirmed) return;

    setDeleting(true);
    setError("");
    setMessage("");

    try {
      const { error: updateError } = await supabase
        .from("products")
        .update({
          is_active: nextActive,
          updated_at: new Date().toISOString(),
        })
        .eq("id", product.id);

      if (updateError) throw updateError;

      setMessage(
        `${product.name} was ${
          nextActive ? "reactivated" : "deactivated"
        } successfully.`
      );

      setSelected(null);
      await loadProducts();
    } catch (err) {
      console.error("Product status update error:", err);
      setError(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  function getStatus(stock: number) {
    if (stock === 0) return "Out of stock";
    if (stock <= 8) return "Low stock";
    return "In stock";
  }

  function getStatusClass(stock: number) {
    if (stock === 0) return "out";
    if (stock <= 8) return "low";
    return "in";
  }

  return (
    <main className="catalogue-page">
      <header className="catalogue-topbar">
        <div className="catalogue-brand">
          <div className="catalogue-logo">F</div>
          <div>
            <strong>featherlite</strong>
            <span>INVENTORY WORKSPACE</span>
          </div>
        </div>

        <Link className="back-dashboard" href="/">
          ← Dashboard
        </Link>
      </header>

      <div className="catalogue-content">
        <div className="catalogue-breadcrumb">
          WORKSPACE <span>/</span> PRODUCTS
        </div>

        <div className="catalogue-heading">
          <div>
            <div className="catalogue-eyebrow">
              PRODUCT MANAGEMENT
            </div>
            <h1>Products &amp; varieties</h1>
            <p>
              Manage your furniture catalogue, variants, SKUs and stock in
              one place.
            </p>
          </div>

          <div className="catalogue-heading-actions">
            <button
              type="button"
              className="catalogue-secondary"
              onClick={importOpeningStock}
              disabled={saving || loading || products.length > 0}
              title={
                products.length > 0
                  ? "Bulk import is available only when the catalogue is empty."
                  : "Import the confirmed 31 chair variants and opening stock."
              }
            >
              {saving ? "Importing..." : "Import 31 Chairs"}
            </button>

            <button
              type="button"
              className="catalogue-primary"
              onClick={openAddForm}
            >
              ＋ Add product
            </button>
          </div>
        </div>

        {message && (
          <div className="catalogue-message" role="status">
            {message}
            <button
              onClick={() => setMessage("")}
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        )}

        {error && (
          <div className="catalogue-message" role="alert">
            <pre style={{ whiteSpace: "pre-wrap", margin: 0 }}>
              {error}
            </pre>
            <button
              onClick={() => setError("")}
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        )}

        <section className="catalogue-stats">
          <article>
            <span>PRODUCT VARIANTS</span>
            <strong>{loading ? "—" : activeProducts.length}</strong>
            <small>Individual SKU records</small>
          </article>

          <article>
            <span>UNITS IN STOCK</span>
            <strong>
              {loading ? "—" : totalUnits.toLocaleString("en-IN")}
            </strong>
            <small>Current recorded stock</small>
          </article>

          <article>
            <span>TOTAL PURCHASED</span>
            <strong>
              {loading ? "—" : totalPurchased.toLocaleString("en-IN")}
            </strong>
            <small>Units recorded as purchased</small>
          </article>

          <article>
            <span>TOTAL SOLD</span>
            <strong>
              {loading ? "—" : totalSold.toLocaleString("en-IN")}
            </strong>
            <small>Units recorded as sold</small>
          </article>
        </section>

        <section className="catalogue-toolbar">
          <label className="catalogue-search">
            <span>⌕</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search product, variant or SKU..."
            />
          </label>

          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            aria-label="Filter category"
          >
            {categories.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>

          <select
            value={colour}
            onChange={(event) => setColour(event.target.value)}
            aria-label="Filter colour"
          >
            {colours.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>

          <select
            value={activeFilter}
            onChange={(event) => setActiveFilter(event.target.value)}
            aria-label="Filter product status"
          >
            <option>Active products</option>
            <option>Inactive products</option>
            <option>All products</option>
          </select>

          <select
            value={stockFilter}
            onChange={(event) => setStockFilter(event.target.value)}
            aria-label="Filter stock"
          >
            {stockOptions.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </section>

        <div className="catalogue-table-heading">
          <div>
            <h2>Furniture catalogue</h2>
            <p>
              Showing {filtered.length} of {products.length} total SKU
              variants
            </p>
          </div>

          <button
            type="button"
            className="details-button"
            onClick={() => {
              setLoading(true);
              void loadProducts();
            }}
            disabled={loading}
          >
            ↻ Refresh
          </button>
        </div>

        <section className="catalogue-table-wrap">
          <table className="catalogue-table">
            <thead>
              <tr>
                <th>PRODUCT / SKU</th>
                <th>CATEGORY</th>
                <th>VARIANT</th>
                <th>COLOUR</th>
                <th>PURCHASED</th>
                <th>SOLD</th>
                <th>IN STOCK</th>
                <th>STATUS</th>
                <th></th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="catalogue-empty">
                    Loading products...
                  </td>
                </tr>
              ) : (
                filtered.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <div className="catalogue-product-cell">
                        <div className="catalogue-chair-placeholder">
                          F
                        </div>
                        <div>
                          <strong>{product.name}</strong>
                          <span>{product.sku}</span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className="category-chip">
                        {product.category}
                      </span>
                    </td>

                    <td className="variant-cell">{product.variant}</td>

                    <td>
                      <span className="colour-cell">
                        <i
                          className={`colour-dot ${product.colour.toLowerCase()}`}
                        />
                        {product.colour}
                      </span>
                    </td>

                    <td>{product.purchased_quantity}</td>
                    <td>{product.sold_quantity}</td>

                    <td>
                      <strong
                        className={
                          product.stock_quantity <= 8
                            ? "stock-warning"
                            : "stock-normal"
                        }
                      >
                        {product.stock_quantity}
                      </strong>
                    </td>

                    <td>
                      <span
                        className={`catalogue-status ${
                          product.is_active === false
                            ? "out"
                            : getStatusClass(product.stock_quantity)
                        }`}
                      >
                        {product.is_active === false
                          ? "Inactive"
                          : getStatus(product.stock_quantity)}
                      </span>
                    </td>

                    <td>
                      <button
                        className="details-button"
                        onClick={() => setSelected(product)}
                        aria-label={`View ${product.name} details`}
                      >
                        •••
                      </button>
                    </td>
                  </tr>
                ))
              )}

              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="catalogue-empty">
                    {products.length === 0
                      ? "No products added yet. Use Import 31 Chairs to load the confirmed opening-stock list, or click Add product."
                      : "No matching products. Try changing your filters."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        <footer className="catalogue-footer">
          <span>Featherlite · Internal inventory system</span>
          <span>{lowStockCount} low-stock variants</span>
        </footer>
      </div>

      {/* Add / Edit Product Modal */}
      {showForm && (
        <div
          className="catalogue-modal-backdrop"
          onClick={() => {
            if (!saving) setShowForm(false);
          }}
        >
          <form
            className="catalogue-modal"
            onSubmit={saveProduct}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-heading">
              <div>
                <span>CATALOGUE MANAGEMENT</span>
                <h2>
                  {editing ? "Edit product variant" : "Add product variant"}
                </h2>
                <p>
                  {editing
                    ? "Update the product details."
                    : "Create a new product and its unique SKU."}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label="Close"
                disabled={saving}
              >
                ×
              </button>
            </div>

            <label>
              Product name
              <input
                name="name"
                value={formData.name}
                onChange={(event) =>
                  setFormData({ ...formData, name: event.target.value })
                }
                placeholder="e.g. V Smart"
                required
              />
            </label>

            <label>
              Variant / type
              <input
                name="variant"
                value={formData.variant}
                onChange={(event) =>
                  setFormData({ ...formData, variant: event.target.value })
                }
                placeholder="e.g. High Back (HB)"
                required
              />
            </label>

            <label>
              Category
              <select
                name="category"
                value={formData.category}
                onChange={(event) =>
                  setFormData({ ...formData, category: event.target.value })
                }
              >
                {categories.slice(1).map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>

            <div className="modal-two-fields">
              <label>
                Colour
                <select
                  name="colour"
                  value={formData.colour}
                  onChange={(event) =>
                    setFormData({ ...formData, colour: event.target.value })
                  }
                >
                  <option>Black</option>
                  <option>Grey</option>
                  <option>Orange</option>
                  <option>Brown</option>
                  <option>Dark Grey</option>
                  <option>Not specified</option>
                </select>
              </label>

              {!editing && (
                <label>
                  Opening stock
                  <input
                    name="openingStock"
                    type="number"
                    min="0"
                    step="1"
                    value={formData.openingStock}
                    onChange={(event) =>
                      setFormData({
                        ...formData,
                        openingStock: Math.max(
                          0,
                          Number(event.target.value) || 0
                        ),
                      })
                    }
                  />
                </label>
              )}
            </div>

            <div className="modal-two-fields">
              <label>
                HSN code
                <input
                  name="hsnCode"
                  value={formData.hsnCode}
                  onChange={(event) =>
                    setFormData({ ...formData, hsnCode: event.target.value })
                  }
                  placeholder="Enter verified HSN code"
                  disabled={!isAdmin}
                />
              </label>

              <label>
                GST rate (%)
                <input
                  name="gstRate"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={formData.gstRate}
                  onChange={(event) =>
                    setFormData({
                      ...formData,
                      gstRate: Number(event.target.value),
                    })
                  }
                  disabled={!isAdmin}
                  required
                />
              </label>
            </div>

            {!isAdmin && (
              <div className="modal-note">
                GST rate and HSN code can only be changed by an approved Admin.
                Current product GST: {editing ? `${Number(editing.gst_rate ?? 0).toFixed(2)}%` : "Not configured"}.
              </div>
            )}

            {editing ? (
              <label>
                Unique SKU
                <input
                  name="sku"
                  value={formData.sku}
                  onChange={(event) =>
                    setFormData({
                      ...formData,
                      sku: event.target.value.toUpperCase(),
                    })
                  }
                  placeholder="Enter unique SKU"
                  required
                />
              </label>
            ) : (
              <div className="modal-note">
                SKU will be generated automatically in the format
                FL-CHR-0001. You can edit it later from the Edit Product
                screen.
              </div>
            )}

            {error && (
              <div className="catalogue-message" role="alert">
                <pre style={{ whiteSpace: "pre-wrap", margin: 0 }}>
                  {error}
                </pre>
              </div>
            )}

            <div className="modal-note">
              {editing
                ? "Stock quantities will be managed through inventory and purchase/sales workflows."
                : "Opening stock is recorded as a stock-in movement. A unique SKU is generated automatically; purchased and sold quantities start at zero."}
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="catalogue-secondary"
                onClick={() => setShowForm(false)}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="catalogue-primary"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : editing
                    ? "Save changes"
                    : "Add variant"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Product Details Modal */}
      {selected && (
        <div
          className="catalogue-modal-backdrop"
          onClick={() => setSelected(null)}
        >
          <section
            className="catalogue-modal detail-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-heading">
              <div>
                <span>PRODUCT DETAILS</span>
                <h2>{selected.name}</h2>
                <p>{selected.sku}</p>
              </div>

              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className="detail-hero">
              <div className="detail-chair">F</div>
              <div>
                <h3>{selected.variant}</h3>
                <p>
                  {selected.category} · {selected.colour} ·{" "}
                  {selected.is_active === false ? "Inactive" : "Active"}
                </p>
                <span
                  className={`catalogue-status ${getStatusClass(
                    selected.stock_quantity
                  )}`}
                >
                  {getStatus(selected.stock_quantity)}
                </span>
              </div>
            </div>

            <div className="detail-metrics">
              <div>
                <span>Purchased</span>
                <strong>{selected.purchased_quantity}</strong>
              </div>
              <div>
                <span>Sold</span>
                <strong>{selected.sold_quantity}</strong>
              </div>
              <div>
                <span>In stock</span>
                <strong>{selected.stock_quantity}</strong>
              </div>
            </div>

            <div className="detail-metrics">
              <div>
                <span>GST RATE</span>
                <strong>{Number(selected.gst_rate ?? 0).toFixed(2)}%</strong>
              </div>
              <div>
                <span>HSN CODE</span>
                <strong>{selected.hsn_code || "Not set"}</strong>
              </div>
            </div>

            <div className="modal-note">
              Product information is stored in the FeatherLite database.
              Purchase and sales movement history will be connected in their
              respective modules.
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="catalogue-secondary"
                onClick={() => toggleProductActive(selected)}
                disabled={deleting}
              >
                {deleting
                  ? "Updating..."
                  : selected.is_active === false
                    ? "Reactivate"
                    : "Deactivate"}
              </button>

              <button
                type="button"
                className="catalogue-secondary"
                onClick={() => deleteProduct(selected)}
                disabled={deleting}
              >
                {deleting ? "Processing..." : "Delete"}
              </button>

              <button
                type="button"
                className="catalogue-secondary"
                onClick={() => openEditForm(selected)}
              >
                Edit
              </button>

              <button
                type="button"
                className="catalogue-primary"
                onClick={() => setSelected(null)}
              >
                Done
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
