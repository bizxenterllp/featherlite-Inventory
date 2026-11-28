
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Tab = "orders" | "dispatch" | "delivery" | "installation";

type Customer = {
  id: string;
  customer_no: string;
  company_name: string;
  contact_person: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
};

type Product = {
  id: string;
  name: string;
  variant: string;
  colour: string;
  sku: string;
  stock_quantity: number;
};

type OrderItem = {
  id: string;
  sales_order_id: string;
  product_id: string;
  quantity: number;
  dispatched_quantity: number;
  products: Product | null;
};

type SalesOrder = {
  id: string;
  order_no: string;
  customer_id: string;
  order_date: string;
  status: string;
  notes: string | null;
  customers: { company_name: string } | null;
  sales_order_items: OrderItem[];
};

type InstallationUpdate = {
  id: string;
  status: string;
  scheduled_date: string | null;
  completed_at: string | null;
  technician_name: string | null;
  technician_phone: string | null;
  notes: string | null;
};

type DispatchItem = {
  id: string;
  dispatch_id: string;
  sales_order_item_id: string;
  quantity: number;
  delivered_quantity: number;
  delivery_status: string;
  sales_order_items: OrderItem | null;
  installation_updates: InstallationUpdate[] | InstallationUpdate | null;
};

type Dispatch = {
  id: string;
  dispatch_no: string;
  sales_order_id: string;
  dispatch_date: string;
  delivery_address: string | null;
  transport_name: string | null;
  tracking_number: string | null;
  status: string;
  notes: string | null;
  sales_orders: { order_no: string } | null;
  dispatch_items: DispatchItem[];
};

type OrderDraftItem = {
  product_id: string;
  quantity: number;
};

type DispatchDraftItem = {
  sales_order_item_id: string;
  quantity: number;
};

const supabase = createClient();

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const buttonPrimary =
  "rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50";

const buttonSecondary =
  "rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50";

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  return new Date(value + (value.length === 10 ? "T00:00:00" : "")).toLocaleDateString(
    "en-IN",
    { day: "2-digit", month: "short", year: "numeric" }
  );
}

function getInstallation(item: DispatchItem): InstallationUpdate | null {
  const value = item.installation_updates;
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function getProductLabel(product: Product | null | undefined) {
  if (!product) return "Product unavailable";
  return `${product.name} — ${product.variant} (${product.sku})`;
}

export default function SalesPage() {
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<Tab>("orders");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);

  // Sales order form
  const [customerId, setCustomerId] = useState("");
  const [orderDate, setOrderDate] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [orderItems, setOrderItems] = useState<OrderDraftItem[]>([
    { product_id: "", quantity: 1 },
  ]);

  // Dispatch form
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [dispatchDate, setDispatchDate] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [transportName, setTransportName] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [dispatchNotes, setDispatchNotes] = useState("");
  const [dispatchItems, setDispatchItems] = useState<DispatchDraftItem[]>([]);

  // Delivery form
  const [deliveryQuantities, setDeliveryQuantities] = useState<
    Record<string, number>
  >({});

  // Installation form
  const [installationForms, setInstallationForms] = useState<
    Record<
      string,
      {
        status: string;
        scheduled_date: string;
        technician_name: string;
        technician_phone: string;
        notes: string;
      }
    >
  >({});

  const loadData = useCallback(async () => {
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

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role,status")
        .eq("id", user.id)
        .single();

      if (profileError || !profile || profile.status !== "approved") {
        router.replace("/pending");
        return;
      }

      const [
        customersResult,
        productsResult,
        ordersResult,
        dispatchesResult,
      ] = await Promise.all([
        supabase
          .from("customers")
          .select(
            "id,customer_no,company_name,contact_person,phone,address,city,state,pincode"
          )
          .order("company_name"),
        supabase
          .from("products")
          .select("id,name,variant,colour,sku,stock_quantity")
          .order("name"),
        supabase
          .from("sales_orders")
          .select(
            "id,order_no,customer_id,order_date,status,notes,customers(company_name),sales_order_items(id,sales_order_id,product_id,quantity,dispatched_quantity,products(id,name,variant,colour,sku,stock_quantity))"
          )
          .order("created_at", { ascending: false }),
        supabase
          .from("dispatches")
          .select(
            "id,dispatch_no,sales_order_id,dispatch_date,delivery_address,transport_name,tracking_number,status,notes,sales_orders(order_no),dispatch_items(id,dispatch_id,sales_order_item_id,quantity,delivered_quantity,delivery_status,sales_order_items(id,sales_order_id,product_id,quantity,dispatched_quantity,products(id,name,variant,colour,sku,stock_quantity)),installation_updates(id,status,scheduled_date,completed_at,technician_name,technician_phone,notes))"
          )
          .order("created_at", { ascending: false }),
      ]);

      if (customersResult.error) throw customersResult.error;
      if (productsResult.error) throw productsResult.error;
      if (ordersResult.error) throw ordersResult.error;
      if (dispatchesResult.error) throw dispatchesResult.error;

      setCustomers((customersResult.data ?? []) as unknown as Customer[]);
      setProducts((productsResult.data ?? []) as unknown as Product[]);
      setOrders((ordersResult.data ?? []) as unknown as SalesOrder[]);
      setDispatches((dispatchesResult.data ?? []) as unknown as Dispatch[]);
    } catch (err) {
      console.error("Sales page loading error:", err);
      setError(
        err instanceof Error ? err.message : "Unable to load sales information."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);

    return () => clearTimeout(timer);
  }, [loadData]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const today = new Date().toLocaleDateString("en-CA");
      setOrderDate(today);
      setDispatchDate(today);
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  const selectedOrder = useMemo(
    () => orders.find((order) => order.id === selectedOrderId) ?? null,
    [orders, selectedOrderId]
  );

  const dispatchableItems = useMemo(() => {
    if (!selectedOrder) return [];

    return selectedOrder.sales_order_items
      .map((item) => ({
        ...item,
        remaining: item.quantity - item.dispatched_quantity,
      }))
      .filter((item) => item.remaining > 0);
  }, [selectedOrder]);

  const pendingDispatches = dispatches.filter(
    (dispatch) => dispatch.status !== "Delivered"
  );

  const allDispatchItems = dispatches.flatMap((dispatch) =>
  dispatch.dispatch_items.map((item) => ({ item, dispatch }))
  );

  const pendingInstallations = allDispatchItems.filter(({ item }) => {
    const installation = getInstallation(item);
    return (
      installation &&
      installation.status !== "Completed" &&
      installation.status !== "Not Required"
    );
  });

  function updateOrderItem(
    index: number,
    field: keyof OrderDraftItem,
    value: string | number
  ) {
    setOrderItems((current) =>
      current.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    );
  }

  function addOrderItem() {
    setOrderItems((current) => [
      ...current,
      { product_id: "", quantity: 1 },
    ]);
  }

  function removeOrderItem(index: number) {
    setOrderItems((current) =>
      current.length === 1
        ? current
        : current.filter((_, i) => i !== index)
    );
  }

  async function createSalesOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setError("");

    if (!customerId) {
      setError("Please select a customer.");
      return;
    }

    const validItems = orderItems.filter(
      (item) => item.product_id && Number(item.quantity) > 0
    );

    if (validItems.length === 0) {
      setError("Please add at least one product with a valid quantity.");
      return;
    }

    const duplicateProducts = new Set<string>();
    for (const item of validItems) {
      if (duplicateProducts.has(item.product_id)) {
        setError("A product is added more than once. Please combine its quantity.");
        return;
      }
      duplicateProducts.add(item.product_id);
    }

    setSaving(true);

    try {
      const { data, error: rpcError } = await supabase.rpc(
        "create_sales_order",
        {
          p_customer_id: customerId,
          p_order_date: orderDate,
          p_notes: orderNotes.trim() || null,
          p_items: validItems.map((item) => ({
            product_id: item.product_id,
            quantity: Number(item.quantity),
          })),
        }
      );

      if (rpcError) throw rpcError;
      if (data?.success === false) {
        throw new Error(data.message || "Sales order could not be created.");
      }

      setNotice(`Sales order ${data?.order_no ?? ""} created successfully.`);
      setCustomerId("");
      setOrderNotes("");
      setOrderItems([{ product_id: "", quantity: 1 }]);
      await loadData();
    } catch (err) {
      console.error("Create sales order error:", err);
      setError(err instanceof Error ? err.message : "Could not create sales order.");
    } finally {
      setSaving(false);
    }
  }

  function chooseOrderForDispatch(orderId: string) {
    setSelectedOrderId(orderId);
    setDispatchItems([]);
    setDeliveryAddress("");
    setDispatchNotes("");

    const order = orders.find((item) => item.id === orderId);
    if (order) {
      const customer = customers.find((item) => item.id === order.customer_id);
      const address = customer
        ? [
            customer.address,
            customer.city,
            customer.state,
            customer.pincode,
          ]
            .filter(Boolean)
            .join(", ")
        : "";
      setDeliveryAddress(address);
    }
  }

  function updateDispatchQuantity(
    salesOrderItemId: string,
    quantity: number
  ) {
    setDispatchItems((current) => {
      const existing = current.find(
        (item) => item.sales_order_item_id === salesOrderItemId
      );

      if (existing) {
        return current.map((item) =>
          item.sales_order_item_id === salesOrderItemId
            ? { ...item, quantity }
            : item
        );
      }

      return [
        ...current,
        { sales_order_item_id: salesOrderItemId, quantity },
      ];
    });
  }

  async function createDispatch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setError("");

    if (!selectedOrderId) {
      setError("Please select a sales order.");
      return;
    }

    const validItems = dispatchItems.filter((item) => item.quantity > 0);

    if (validItems.length === 0) {
      setError("Enter a dispatch quantity for at least one order item.");
      return;
    }

    for (const item of validItems) {
      const orderItem = dispatchableItems.find(
        (row) => row.id === item.sales_order_item_id
      );

      if (!orderItem || item.quantity > orderItem.remaining) {
        setError("Dispatch quantity cannot exceed the remaining order quantity.");
        return;
      }

      if (item.quantity > (orderItem.products?.stock_quantity ?? 0)) {
        setError(
          `Insufficient stock for ${getProductLabel(orderItem.products)}.`
        );
        return;
      }
    }

    setSaving(true);

    try {
      const { data, error: rpcError } = await supabase.rpc(
        "create_sales_dispatch",
        {
          p_sales_order_id: selectedOrderId,
          p_dispatch_date: dispatchDate,
          p_delivery_address: deliveryAddress.trim() || null,
          p_transport_name: transportName.trim() || null,
          p_tracking_number: trackingNumber.trim() || null,
          p_notes: dispatchNotes.trim() || null,
          p_items: validItems.map((item) => ({
            sales_order_item_id: item.sales_order_item_id,
            quantity: Number(item.quantity),
          })),
        }
      );

      if (rpcError) throw rpcError;
      if (data?.success === false) {
        throw new Error(data.message || "Dispatch could not be created.");
      }

      setNotice(`Dispatch ${data?.dispatch_no ?? ""} created successfully. Stock has been updated.`);
      setSelectedOrderId("");
      setDispatchItems([]);
      setTransportName("");
      setTrackingNumber("");
      setDispatchNotes("");
      await loadData();
    } catch (err) {
      console.error("Create dispatch error:", err);
      setError(err instanceof Error ? err.message : "Could not create dispatch.");
    } finally {
      setSaving(false);
    }
  }

  async function updateDelivery(
    dispatchItemId: string,
    currentDelivered: number,
    dispatchQuantity: number
  ) {
    setNotice("");
    setError("");

    const additionalQuantity = Number(deliveryQuantities[dispatchItemId] ?? 0);

    if (!Number.isInteger(additionalQuantity) || additionalQuantity <= 0) {
      setError("Enter a valid delivered quantity greater than zero.");
      return;
    }

    if (currentDelivered + additionalQuantity > dispatchQuantity) {
      setError("Delivered quantity cannot exceed the dispatch quantity.");
      return;
    }

    setSaving(true);

    try {
      const { error: rpcError } = await supabase.rpc(
        "record_delivery_update",
        {
          p_dispatch_item_id: dispatchItemId,
          p_delivered_quantity: additionalQuantity,
        }
      );

      if (rpcError) throw rpcError;

      setNotice("Delivery quantity updated successfully.");
      setDeliveryQuantities((current) => ({
        ...current,
        [dispatchItemId]: 0,
      }));
      await loadData();
    } catch (err) {
      console.error("Delivery update error:", err);
      setError(err instanceof Error ? err.message : "Could not update delivery.");
    } finally {
      setSaving(false);
    }
  }

  function updateInstallationForm(
    dispatchItemId: string,
    field: string,
    value: string
  ) {
    setInstallationForms((current) => ({
      ...current,
      [dispatchItemId]: {
        status: current[dispatchItemId]?.status ?? "Pending",
        scheduled_date: current[dispatchItemId]?.scheduled_date ?? "",
        technician_name: current[dispatchItemId]?.technician_name ?? "",
        technician_phone: current[dispatchItemId]?.technician_phone ?? "",
        notes: current[dispatchItemId]?.notes ?? "",
        [field]: value,
      },
    }));
  }

  async function saveInstallation(dispatchItem: DispatchItem) {
    setNotice("");
    setError("");

    const existing = getInstallation(dispatchItem);
    const form = installationForms[dispatchItem.id] ?? {
      status: existing?.status ?? "Pending",
      scheduled_date: existing?.scheduled_date ?? "",
      technician_name: existing?.technician_name ?? "",
      technician_phone: existing?.technician_phone ?? "",
      notes: existing?.notes ?? "",
    };

    setSaving(true);

    try {
      const { error: rpcError } = await supabase.rpc("update_installation", {
        p_dispatch_item_id: dispatchItem.id,
        p_status: form.status,
        p_scheduled_date: form.scheduled_date || null,
        p_technician_name: form.technician_name.trim() || null,
        p_technician_phone: form.technician_phone.trim() || null,
        p_notes: form.notes.trim() || null,
      });

      if (rpcError) throw rpcError;

      setNotice("Installation details updated successfully.");
      await loadData();
    } catch (err) {
      console.error("Installation update error:", err);
      setError(
        err instanceof Error ? err.message : "Could not update installation."
      );
    } finally {
      setSaving(false);
    }
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: "orders", label: "Sales Orders" },
    { id: "dispatch", label: "Dispatch Management" },
    { id: "delivery", label: "Delivery Tracking" },
    { id: "installation", label: "Installation Tracking" },
  ];

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
          <p className="mt-3 text-sm text-slate-500">Loading Sales & Dispatch...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-7">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-blue-600">FeatherLite / Operations</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 md:text-3xl">
              Sales & Dispatch
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage customer orders, dispatches, deliveries and installations.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadData()}
            className={buttonSecondary}
          >
            Refresh data
          </button>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Sales Orders</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">{orders.length}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Pending Dispatches</p>
            <p className="mt-2 text-3xl font-bold text-amber-600">
              {pendingDispatches.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Dispatches</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {dispatches.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Pending Installations</p>
            <p className="mt-2 text-3xl font-bold text-blue-600">
              {pendingInstallations.length}
            </p>
          </div>
        </div>

        {notice && (
          <div className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {notice}
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mb-6 flex gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setNotice("");
                setError("");
              }}
              className={`whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
                activeTab === tab.id
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "orders" && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
              <h2 className="text-lg font-bold text-slate-900">Create Sales Order</h2>
              <p className="mb-5 mt-1 text-sm text-slate-500">
                Select a customer and add the required products.
              </p>

              <form onSubmit={createSalesOrder} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Customer *
                  </label>
                  <select
                    className={inputClass}
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    required
                  >
                    <option value="">Select customer</option>
                    {customers.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.company_name} ({customer.customer_no})
                      </option>
                    ))}
                  </select>
                  {customers.length === 0 && (
                    <p className="mt-1 text-xs text-amber-600">
                      No customers found. Add customers from the Customers section first.
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Order Date *
                  </label>
                  <input
                    type="date"
                    className={inputClass}
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-sm font-medium text-slate-700">
                      Products *
                    </label>
                    <button
                      type="button"
                      onClick={addOrderItem}
                      className="text-sm font-semibold text-blue-600 hover:text-blue-700"
                    >
                      + Add product
                    </button>
                  </div>

                  <div className="space-y-3">
                    {orderItems.map((item, index) => (
                      <div
                        key={index}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3"
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-500">
                            Product {index + 1}
                          </span>
                          {orderItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeOrderItem(index)}
                              className="text-xs font-semibold text-red-600"
                            >
                              Remove
                            </button>
                          )}
                        </div>

                        <select
                          className={inputClass}
                          value={item.product_id}
                          onChange={(e) =>
                            updateOrderItem(index, "product_id", e.target.value)
                          }
                          required
                        >
                          <option value="">Select product / variant</option>
                          {products.map((product) => (
                            <option key={product.id} value={product.id}>
                              {getProductLabel(product)} — Stock: {product.stock_quantity}
                            </option>
                          ))}
                        </select>

                        <div className="mt-2">
                          <label className="mb-1 block text-xs text-slate-500">
                            Order quantity
                          </label>
                          <input
                            type="number"
                            min="1"
                            step="1"
                            className={inputClass}
                            value={item.quantity}
                            onChange={(e) =>
                              updateOrderItem(
                                index,
                                "quantity",
                                Number(e.target.value)
                              )
                            }
                            required
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Order Notes
                  </label>
                  <textarea
                    className={inputClass}
                    rows={3}
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder="Additional order instructions..."
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving || customers.length === 0 || products.length === 0}
                  className={`${buttonPrimary} w-full`}
                >
                  {saving ? "Creating order..." : "Create Sales Order"}
                </button>
              </form>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-3">
              <h2 className="text-lg font-bold text-slate-900">Sales Order List</h2>
              <p className="mb-4 mt-1 text-sm text-slate-500">
                All customer orders recorded in the system.
              </p>

              {orders.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500">
                  No sales orders found. Create your first order.
                </div>
              ) : (
                <div className="space-y-3">
                  {orders.map((order) => (
                    <div
                      key={order.id}
                      className="rounded-lg border border-slate-200 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-bold text-slate-900">{order.order_no}</p>
                          <p className="mt-1 text-sm text-slate-600">
                            {order.customers?.company_name ?? "Customer"}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Order date: {formatDate(order.order_date)}
                          </p>
                        </div>
                        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                          {order.status}
                        </span>
                      </div>

                      <div className="mt-3 border-t border-slate-100 pt-3">
                        {order.sales_order_items.map((item) => (
                          <div
                            key={item.id}
                            className="flex flex-wrap justify-between gap-2 py-1.5 text-sm"
                          >
                            <span className="text-slate-700">
                              {getProductLabel(item.products)}
                            </span>
                            <span className="text-slate-600">
                              Ordered: {item.quantity} · Dispatched: {item.dispatched_quantity}
                            </span>
                          </div>
                        ))}
                      </div>

                      {order.notes && (
                        <p className="mt-2 text-xs text-slate-500">
                          Notes: {order.notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === "dispatch" && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
              <h2 className="text-lg font-bold text-slate-900">Create Dispatch</h2>
              <p className="mb-5 mt-1 text-sm text-slate-500">
                Dispatch all or part of an existing sales order.
              </p>

              <form onSubmit={createDispatch} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Sales Order *
                  </label>
                  <select
                    className={inputClass}
                    value={selectedOrderId}
                    onChange={(e) => chooseOrderForDispatch(e.target.value)}
                    required
                  >
                    <option value="">Select sales order</option>
                    {orders
                      .filter((order) =>
                        order.sales_order_items.some(
                          (item) => item.quantity > item.dispatched_quantity
                        )
                      )
                      .map((order) => (
                        <option key={order.id} value={order.id}>
                          {order.order_no} — {order.customers?.company_name ?? "Customer"}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Dispatch Date *
                  </label>
                  <input
                    type="date"
                    className={inputClass}
                    value={dispatchDate}
                    onChange={(e) => setDispatchDate(e.target.value)}
                    required
                  />
                </div>

                {selectedOrder && (
                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-slate-700">
                      Select quantities to dispatch
                    </p>

                    {dispatchableItems.length === 0 ? (
                      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-700">
                        No remaining quantity available for dispatch.
                      </p>
                    ) : (
                      dispatchableItems.map((item) => {
                        const selectedQuantity =
                          dispatchItems.find(
                            (row) => row.sales_order_item_id === item.id
                          )?.quantity ?? 0;

                        return (
                          <div
                            key={item.id}
                            className="rounded-lg border border-slate-200 bg-slate-50 p-3"
                          >
                            <p className="text-sm font-semibold text-slate-800">
                              {getProductLabel(item.products)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              Ordered: {item.quantity} · Already dispatched:{" "}
                              {item.dispatched_quantity} · Remaining: {item.remaining}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              Available stock: {item.products?.stock_quantity ?? 0}
                            </p>
                            <label className="mb-1 mt-2 block text-xs text-slate-500">
                              Quantity for this dispatch
                            </label>
                            <input
                              type="number"
                              min="0"
                              max={Math.min(
                                item.remaining,
                                item.products?.stock_quantity ?? 0
                              )}
                              className={inputClass}
                              value={selectedQuantity}
                              onChange={(e) =>
                                updateDispatchQuantity(
                                  item.id,
                                  Number(e.target.value)
                                )
                              }
                            />
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Delivery Address
                  </label>
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Delivery address..."
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Transport Name
                  </label>
                  <input
                    className={inputClass}
                    value={transportName}
                    onChange={(e) => setTransportName(e.target.value)}
                    placeholder="Transport company / vehicle"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Tracking Number
                  </label>
                  <input
                    className={inputClass}
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    placeholder="Tracking / LR number"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Dispatch Notes
                  </label>
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={dispatchNotes}
                    onChange={(e) => setDispatchNotes(e.target.value)}
                    placeholder="Additional dispatch instructions..."
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving || !selectedOrderId || dispatchableItems.length === 0}
                  className={`${buttonPrimary} w-full`}
                >
                  {saving ? "Creating dispatch..." : "Create Dispatch"}
                </button>
              </form>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-3">
              <h2 className="text-lg font-bold text-slate-900">Dispatch History</h2>
              <p className="mb-4 mt-1 text-sm text-slate-500">
                Dispatch records and transport details.
              </p>

              {dispatches.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500">
                  No dispatch records found.
                </div>
              ) : (
                <div className="space-y-3">
                  {dispatches.map((dispatch) => (
                    <div
                      key={dispatch.id}
                      className="rounded-lg border border-slate-200 p-4"
                    >
                      <div className="flex flex-wrap justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900">
                            {dispatch.dispatch_no}
                          </p>
                          <p className="mt-1 text-sm text-slate-600">
                            Order: {dispatch.sales_orders?.order_no ?? "—"}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Dispatch date: {formatDate(dispatch.dispatch_date)}
                          </p>
                        </div>
                        <span className="h-fit rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                          {dispatch.status}
                        </span>
                      </div>

                      <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm text-slate-600">
                        <p>Transport: {dispatch.transport_name || "—"}</p>
                        <p>Tracking: {dispatch.tracking_number || "—"}</p>
                        <p>Address: {dispatch.delivery_address || "—"}</p>
                      </div>

                      <div className="mt-3 border-t border-slate-100 pt-3">
                        {dispatch.dispatch_items.map((item) => (
                          <div key={item.id} className="py-1.5 text-sm">
                            <p className="font-medium text-slate-800">
                              {getProductLabel(item.sales_order_items?.products)}
                            </p>
                            <p className="text-xs text-slate-500">
                              Dispatched: {item.quantity} · Delivered: {item.delivered_quantity}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === "delivery" && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">Delivery Tracking</h2>
            <p className="mb-5 mt-1 text-sm text-slate-500">
              Update the additional quantity delivered for each dispatch item.
            </p>

            {allDispatchItems.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500">
                No dispatch items are available for delivery tracking.
              </div>
            ) : (
              <div className="space-y-4">
                {allDispatchItems.map(({ item, dispatch }) => {
                  const remaining = item.quantity - item.delivered_quantity;

                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 p-4"
                    >
                      <div className="flex flex-wrap justify-between gap-3">
                        <div>
                          <p className="font-bold text-slate-900">
                            {dispatch.dispatch_no}
                          </p>
                          <p className="mt-1 text-sm text-slate-600">
                            Order: {dispatch.sales_orders?.order_no ?? "—"}
                          </p>
                          <p className="mt-2 text-sm font-medium text-slate-800">
                            {getProductLabel(item.sales_order_items?.products)}
                          </p>
                        </div>
                        <span className="h-fit rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                          {item.delivery_status}
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-lg bg-slate-50 p-3">
                          <p className="text-xs text-slate-500">Dispatch quantity</p>
                          <p className="mt-1 text-xl font-bold text-slate-900">
                            {item.quantity}
                          </p>
                        </div>
                        <div className="rounded-lg bg-slate-50 p-3">
                          <p className="text-xs text-slate-500">Delivered quantity</p>
                          <p className="mt-1 text-xl font-bold text-green-600">
                            {item.delivered_quantity}
                          </p>
                        </div>
                        <div className="rounded-lg bg-slate-50 p-3">
                          <p className="text-xs text-slate-500">Remaining quantity</p>
                          <p className="mt-1 text-xl font-bold text-amber-600">
                            {remaining}
                          </p>
                        </div>
                      </div>

                      {remaining > 0 && (
                        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                          <input
                            type="number"
                            min="1"
                            max={remaining}
                            className={`${inputClass} sm:max-w-52`}
                            placeholder="Additional delivered qty"
                            value={deliveryQuantities[item.id] ?? ""}
                            onChange={(e) =>
                              setDeliveryQuantities((current) => ({
                                ...current,
                                [item.id]: Number(e.target.value),
                              }))
                            }
                          />
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              void updateDelivery(
                                item.id,
                                item.delivered_quantity,
                                item.quantity
                              )
                            }
                            className={buttonPrimary}
                          >
                            {saving ? "Updating..." : "Update Delivery"}
                          </button>
                        </div>
                      )}

                      {remaining === 0 && (
                        <p className="mt-3 text-sm font-medium text-green-700">
                          All dispatched quantity has been delivered.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeTab === "installation" && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">Installation Tracking</h2>
            <p className="mb-5 mt-1 text-sm text-slate-500">
              Manage installation schedule, technician details and completion status.
            </p>

            {allDispatchItems.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500">
                Create a dispatch first to manage its installation.
              </div>
            ) : (
              <div className="space-y-4">
                {allDispatchItems.map(({ item, dispatch }) => {
                  const existing = getInstallation(item);
                  const form = installationForms[item.id] ?? {
                    status: existing?.status ?? "Pending",
                    scheduled_date: existing?.scheduled_date ?? "",
                    technician_name: existing?.technician_name ?? "",
                    technician_phone: existing?.technician_phone ?? "",
                    notes: existing?.notes ?? "",
                  };

                  const fullyDelivered =
                    item.delivered_quantity >= item.quantity;

                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 p-4"
                    >
                      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-bold text-slate-900">
                            {dispatch.dispatch_no}
                          </p>
                          <p className="mt-1 text-sm text-slate-600">
                            Order: {dispatch.sales_orders?.order_no ?? "—"}
                          </p>
                          <p className="mt-2 text-sm font-medium text-slate-800">
                            {getProductLabel(item.sales_order_items?.products)}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Delivered: {item.delivered_quantity} / {item.quantity}
                          </p>
                        </div>
                        <span className="h-fit rounded-full bg-purple-50 px-3 py-1 text-xs font-semibold text-purple-700">
                          {existing?.status ?? "Pending"}
                        </span>
                      </div>

                      {!fullyDelivered && (
                        <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
                          This item is not fully delivered yet. You can schedule installation,
                          but In Progress, Completed and Issue statuses require full delivery.
                        </p>
                      )}

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-slate-600">
                            Installation Status
                          </label>
                          <select
                            className={inputClass}
                            value={form.status}
                            onChange={(e) =>
                              updateInstallationForm(item.id, "status", e.target.value)
                            }
                          >
                            {[
                              "Pending",
                              "Scheduled",
                              "In Progress",
                              "Completed",
                              "Issue",
                              "Not Required",
                            ].map((status) => (
                              <option key={status} value={status}>
                                {status}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-slate-600">
                            Installation Date
                          </label>
                          <input
                            type="date"
                            className={inputClass}
                            value={form.scheduled_date}
                            onChange={(e) =>
                              updateInstallationForm(
                                item.id,
                                "scheduled_date",
                                e.target.value
                              )
                            }
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-slate-600">
                            Technician Name
                          </label>
                          <input
                            className={inputClass}
                            value={form.technician_name}
                            onChange={(e) =>
                              updateInstallationForm(
                                item.id,
                                "technician_name",
                                e.target.value
                              )
                            }
                            placeholder="Technician name"
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-slate-600">
                            Technician Phone
                          </label>
                          <input
                            type="tel"
                            className={inputClass}
                            value={form.technician_phone}
                            onChange={(e) =>
                              updateInstallationForm(
                                item.id,
                                "technician_phone",
                                e.target.value
                              )
                            }
                            placeholder="Technician contact number"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="mb-1.5 block text-xs font-medium text-slate-600">
                            Installation Remarks
                          </label>
                          <textarea
                            className={inputClass}
                            rows={2}
                            value={form.notes}
                            onChange={(e) =>
                              updateInstallationForm(item.id, "notes", e.target.value)
                            }
                            placeholder="Remarks, issues or instructions..."
                          />
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        {existing?.completed_at && (
                          <p className="text-xs text-green-700">
                            Completed on: {formatDate(existing.completed_at)}
                          </p>
                        )}
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void saveInstallation(item)}
                          className={buttonPrimary}
                        >
                          {saving ? "Saving..." : "Save Installation Update"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
