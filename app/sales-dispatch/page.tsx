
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
};

type Product = {
  id: string;
  name: string;
  variant: string;
  sku: string;
  stock_quantity: number;
  hsn_code: string | null;
  gst_rate: number;
};

type OrderItem = {
  id: string;
  product_id: string;
  quantity: number;
  dispatched_quantity: number;
  products: Product | Product[] | null;
};

type SalesOrder = {
  id: string;
  order_no: string;
  customer_id: string;
  order_date: string;
  status: string;
  notes: string | null;
  customers: Customer | null;
  sales_order_items: OrderItem[];
};

type DispatchItem = {
  id: string;
  dispatch_id: string;
  sales_order_item_id: string;
  quantity: number;
  delivered_quantity: number;
  delivery_status: string;
  sales_order_items: OrderItem | null;
};

type Dispatch = {
  id: string;
  dispatch_no: string;
  sales_order_id: string;
  dispatch_date: string;
  delivery_address: string;
  transport_name: string | null;
  tracking_number: string | null;
  status: string;
  notes: string | null;
  sales_orders: { order_no: string } | null;
  dispatch_items: DispatchItem[];
};

type Installation = {
  id: string;
  dispatch_item_id: string;
  status: string;
  scheduled_date: string | null;
  completed_at: string | null;
  technician_name: string | null;
  technician_phone: string | null;
  notes: string | null;
  dispatch_items: {
    id: string;
    dispatch_id: string;
    quantity: number;
    delivered_quantity: number;
    sales_order_items: {
      products: Product | Product[] | null;
    } | null;
    dispatches: {
      dispatch_no: string;
    } | null;
  } | null;
};

type OrderLine = {
  product_id: string;
  quantity: number;
  unit_price: number;
  discount_type: "percentage" | "amount";
  discount_value: number;
};

type DispatchLine = {
  sales_order_item_id: string;
  quantity: number;
};

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const primaryButton =
  "rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButton =
  "rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";

function getProduct(value: Product | Product[] | null | undefined) {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function getErrorMessage(error: unknown) {
  const item = error as {
    message?: string;
    details?: string;
    code?: string;
    hint?: string;
  };

  return [
    item?.message || "Something went wrong.",
    item?.details || "",
    item?.code ? `Code: ${item.code}` : "",
    item?.hint || "",
  ]
    .filter(Boolean)
    .join(" | ");
}

function formatDate(value: string | null | undefined) {
  if (!value) return "—";

  const date = new Date(
    value.length === 10 ? `${value}T00:00:00` : value
  );

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function productLabel(value: Product | Product[] | null | undefined) {
  const product = getProduct(value);

  return product
    ? `${product.name} ${product.variant} (${product.sku})`
    : "Product unavailable";
}

function StatusBadge({ value }: { value: string }) {
  const green = ["Delivered", "Completed", "Dispatched", "Received"];
  const red = ["Issue", "Cancelled", "Rejected"];
  const blue = ["Scheduled", "In Progress", "Partially Dispatched"];

  const style = green.includes(value)
    ? "bg-green-50 text-green-700"
    : red.includes(value)
      ? "bg-red-50 text-red-700"
      : blue.includes(value)
        ? "bg-blue-50 text-blue-700"
        : "bg-amber-50 text-amber-700";

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}
    >
      {value}
    </span>
  );
}

export default function SalesDispatchPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [activeTab, setActiveTab] = useState<Tab>("orders");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [installations, setInstallations] = useState<Installation[]>([]);

  const [orderCustomer, setOrderCustomer] = useState("");
  const [orderDate, setOrderDate] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [invoiceType, setInvoiceType] = useState<"tax_invoice" | "proforma">(
    "tax_invoice"
  );

  const [orderLines, setOrderLines] = useState<OrderLine[]>([
    {
      product_id: "",
      quantity: 1,
      unit_price: 0,
      discount_type: "percentage",
      discount_value: 0,
    },
  ]);

  const [selectedOrder, setSelectedOrder] = useState("");
  const [dispatchDate, setDispatchDate] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [transportName, setTransportName] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [dispatchNotes, setDispatchNotes] = useState("");
  const [dispatchLines, setDispatchLines] = useState<DispatchLine[]>([]);

  const [deliveryItem, setDeliveryItem] = useState("");
  const [deliveryQuantity, setDeliveryQuantity] = useState(1);

  const [installationItem, setInstallationItem] = useState("");
  const [installationStatus, setInstallationStatus] = useState("Pending");
  const [installationDate, setInstallationDate] = useState("");
  const [technicianName, setTechnicianName] = useState("");
  const [technicianPhone, setTechnicianPhone] = useState("");
  const [installationNotes, setInstallationNotes] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const today = new Date().toLocaleDateString("en-CA");
      setOrderDate(today);
      setDispatchDate(today);
      setInstallationDate(today);
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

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
        .maybeSingle();

      if (profileError) {
        throw new Error(`Profile: ${getErrorMessage(profileError)}`);
      }

      if (!profile || profile.status !== "approved") {
        router.replace(
          profile?.status === "rejected" ? "/rejected" : "/pending"
        );
        return;
      }

      setIsAdmin(profile.role === "admin");

      const results = await Promise.all([
        supabase
          .from("customers")
          .select("id,customer_no,company_name,contact_person,phone")
          .order("company_name"),

        supabase
          .from("products")
          .select("id,name,variant,sku,stock_quantity,hsn_code,gst_rate")
          .order("name"),

        supabase
          .from("sales_orders")
          .select(
            "id,order_no,customer_id,order_date,status,notes,customers(id,customer_no,company_name,contact_person,phone),sales_order_items(id,product_id,quantity,dispatched_quantity,products(id,name,variant,sku,stock_quantity))"
          )
          .order("created_at", { ascending: false }),

        supabase
          .from("dispatches")
          .select(
            "id,dispatch_no,sales_order_id,dispatch_date,delivery_address,transport_name,tracking_number,status,notes,sales_orders(order_no),dispatch_items(id,dispatch_id,sales_order_item_id,quantity,delivered_quantity,delivery_status,sales_order_items(id,product_id,quantity,dispatched_quantity,products(id,name,variant,sku,stock_quantity)))"
          )
          .order("dispatch_date", { ascending: false }),

        supabase
          .from("installation_updates")
          .select(
            "id,dispatch_item_id,status,scheduled_date,completed_at,technician_name,technician_phone,notes,dispatch_items(id,dispatch_id,quantity,delivered_quantity,sales_order_items(products(id,name,variant,sku,stock_quantity)),dispatches(dispatch_no))"
          )
          .order("created_at", { ascending: false }),
      ]);

      const [
        customersResult,
        productsResult,
        ordersResult,
        dispatchesResult,
        installationsResult,
      ] = results;

      const queryErrors: string[] = [];

      if (customersResult.error) {
        queryErrors.push(
          `Customers: ${getErrorMessage(customersResult.error)}`
        );
      } else {
        setCustomers((customersResult.data ?? []) as Customer[]);
      }

      if (productsResult.error) {
        queryErrors.push(
          `Products: ${getErrorMessage(productsResult.error)}`
        );
      } else {
        setProducts((productsResult.data ?? []) as Product[]);
      }

      if (ordersResult.error) {
        queryErrors.push(
          `Sales Orders: ${getErrorMessage(ordersResult.error)}`
        );
      } else {
        setOrders((ordersResult.data ?? []) as unknown as SalesOrder[]);
      }

      if (dispatchesResult.error) {
        queryErrors.push(
          `Dispatches: ${getErrorMessage(dispatchesResult.error)}`
        );
      } else {
        setDispatches((dispatchesResult.data ?? []) as unknown as Dispatch[]);
      }

      if (installationsResult.error) {
        queryErrors.push(
          `Installation Updates: ${getErrorMessage(installationsResult.error)}`
        );
      } else {
        setInstallations(
          (installationsResult.data ?? []) as unknown as Installation[]
        );
      }

      if (queryErrors.length) {
        setError(queryErrors.join("\n\n"));
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [router, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadData]);

  const selectedOrderData = useMemo(
    () => orders.find((order) => order.id === selectedOrder) ?? null,
    [orders, selectedOrder]
  );

  const pendingOrderItems = useMemo(() => {
    if (!selectedOrderData) return [];

    return selectedOrderData.sales_order_items.filter(
      (item) => item.quantity > item.dispatched_quantity
    );
  }, [selectedOrderData]);

  // SALES ORDER PRODUCT LINE FUNCTIONS

  function updateOrderLine(
    index: number,
    field: keyof OrderLine,
    value: string
  ) {
    setOrderLines((old) =>
      old.map((line, i) => {
        if (i !== index) return line;

        if (field === "product_id") {
          return {
            ...line,
            product_id: value,
          };
        }

        if (field === "discount_type") {
          return {
            ...line,
            discount_type: value as "percentage" | "amount",
          };
        }

        return {
          ...line,
          [field]: Number(value),
        };
      })
    );
  }

  function addOrderLine() {
    setOrderLines((old) => [
      ...old,
      {
        product_id: "",
        quantity: 1,
        unit_price: 0,
        discount_type: "percentage",
        discount_value: 0,
      },
    ]);
  }

  function removeOrderLine(index: number) {
    setOrderLines((old) => old.filter((_, i) => i !== index));
  }

  function calculateOrderLine(line: OrderLine) {
    const subtotal = line.quantity * line.unit_price;

    const discount =
      line.discount_type === "percentage"
        ? (subtotal * line.discount_value) / 100
        : line.quantity * line.discount_value;

    return {
      subtotal,
      discount,
      taxableValue: Math.max(0, subtotal - discount),
    };
  }

  // DISPATCH FUNCTIONS

  function updateDispatchLine(itemId: string, quantity: number) {
    setDispatchLines((old) =>
      old.map((line) =>
        line.sales_order_item_id === itemId
          ? { ...line, quantity }
          : line
      )
    );
  }

  function prepareDispatch(orderId: string) {
    const order = orders.find((item) => item.id === orderId);

    if (!order) return;

    setSelectedOrder(orderId);

    setDispatchLines(
      order.sales_order_items
        .filter((item) => item.quantity > item.dispatched_quantity)
        .map((item) => ({
          sales_order_item_id: item.id,
          quantity: item.quantity - item.dispatched_quantity,
        }))
    );

    setError("");
    setSuccess("");
    setActiveTab("dispatch");
  }

  // CREATE SALES ORDER

  async function createOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!orderCustomer) {
      setError("Please select a customer.");
      return;
    }

    const validLines = orderLines.filter(
      (line) => line.product_id && line.quantity > 0
    );

    if (validLines.length === 0) {
      setError("Please add at least one valid product.");
      return;
    }

    const duplicateProducts = new Set<string>();

    for (const line of validLines) {
      if (duplicateProducts.has(line.product_id)) {
        setError("A product is repeated. Please combine its quantity.");
        return;
      }

      duplicateProducts.add(line.product_id);

      if (!Number.isFinite(line.unit_price) || line.unit_price < 0) {
        setError("Please enter a valid selling price.");
        return;
      }

      if (
        !Number.isFinite(line.discount_value) ||
        line.discount_value < 0
      ) {
        setError("Please enter a valid discount.");
        return;
      }

      if (
        line.discount_type === "percentage" &&
        line.discount_value > 100
      ) {
        setError("Discount percentage cannot exceed 100.");
        return;
      }

      if (
        line.discount_type === "amount" &&
        line.discount_value > line.unit_price
      ) {
        setError("Per-unit discount cannot exceed selling price.");
        return;
      }
    }

    setSaving(true);

    try {
      const { data, error: rpcError } = await supabase.rpc(
        "create_sales_order",
        {
          p_customer_id: orderCustomer,
          p_order_date: orderDate,
          p_notes: orderNotes,
          p_items: validLines.map((line) => ({
            product_id: line.product_id,
            quantity: line.quantity,
            unit_price: line.unit_price,
            discount_type: line.discount_type,
            discount_value: line.discount_value,
          })),
        }
      );

      if (rpcError) throw rpcError;

      // The sales order is now saved. Resolve its ID before creating the draft invoice.
      const returnedOrder =
        Array.isArray(data) ? data[0] : data;

      let createdOrderId =
        typeof returnedOrder === "string"
          ? returnedOrder
          : returnedOrder?.id ??
            returnedOrder?.sales_order_id ??
            returnedOrder?.order_id ??
            null;

      let createdOrderNo =
        typeof returnedOrder === "object" && returnedOrder !== null
          ? returnedOrder.order_no ?? returnedOrder.sales_order_no ?? null
          : null;

      if (!createdOrderId && createdOrderNo) {
        const { data: orderRecord, error: lookupError } = await supabase
          .from("sales_orders")
          .select("id,order_no")
          .eq("order_no", createdOrderNo)
          .eq("customer_id", orderCustomer)
          .maybeSingle();

        if (lookupError) {
          setSuccess(
            `Sales order ${createdOrderNo} was created successfully.`
          );
          setError(
            `The sales order is saved, but its ID could not be retrieved for invoice creation: ${getErrorMessage(lookupError)}. Do not create the order again.`
          );
        setOrderCustomer("");
        setOrderNotes("");
        setOrderLines([
          {
            product_id: "",
            quantity: 1,
            unit_price: 0,
            discount_type: "percentage",
            discount_value: 0,
          },
        ]);
          await loadData();
          setActiveTab("orders");
          return;
        }

        createdOrderId = orderRecord?.id ?? null;
        createdOrderNo = orderRecord?.order_no ?? createdOrderNo;
      }

      if (!createdOrderId) {
        setSuccess("Sales order created successfully.");
        setError(
          "The sales order is saved, but the create_sales_order RPC did not return its ID. Draft invoice was not created. Do not submit this order again; please share the RPC response so we can connect the existing order."
        );
        setOrderCustomer("");
        setOrderNotes("");
        setOrderLines([
          {
            product_id: "",
            quantity: 1,
            unit_price: 0,
            discount_type: "percentage",
            discount_value: 0,
          },
        ]);
        await loadData();
        setActiveTab("orders");
        return;
      }

      const { data: invoiceData, error: invoiceError } = await supabase.rpc(
        "create_draft_invoice",
        {
          p_sales_order_id: createdOrderId,
          p_invoice_type: invoiceType,
        }
      );

      if (invoiceError) {
        setSuccess(
          `Sales order ${createdOrderNo ?? "created"} successfully.`
        );
        setError(
          `The sales order is saved, but draft invoice creation failed: ${getErrorMessage(invoiceError)}. Do not create the sales order again. We can retry invoice creation for this existing order.`
        );

        setOrderCustomer("");
        setOrderNotes("");
        setOrderLines([
          {
            product_id: "",
            quantity: 1,
            unit_price: 0,
            discount_type: "percentage",
            discount_value: 0,
          },
        ]);

        await loadData();
        setActiveTab("orders");
        return;
      }

      const invoiceRecord = Array.isArray(invoiceData)
        ? invoiceData[0]
        : invoiceData;
      const invoiceId =
        typeof invoiceRecord === "object" && invoiceRecord !== null
          ? invoiceRecord.id ?? invoiceRecord.invoice_id ?? null
          : null;

      setSuccess(
        `Sales order ${createdOrderNo ?? "created"} and ${
          invoiceType === "tax_invoice" ? "GST Tax Invoice" : "Proforma Invoice"
        } draft created successfully${invoiceId ? ` (Draft ID: ${invoiceId})` : ""}.`
      );

      setOrderCustomer("");
      setOrderNotes("");
      setOrderLines([
        {
          product_id: "",
          quantity: 1,
          unit_price: 0,
          discount_type: "percentage",
          discount_value: 0,
        },
      ]);
      setInvoiceType("tax_invoice");

      await loadData();
      setActiveTab("orders");
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  // DELETE SALES ORDER (ADMIN ONLY)

  async function deleteSalesOrder(order: SalesOrder) {
    if (!isAdmin || deletingOrderId || saving) return;

    const confirmed = window.confirm(
      `Are you sure you want to delete Sales Order ${order.order_no}?\\n\\n` +
      "Its linked Draft Invoice will also be deleted. Orders with finalized invoices, correction requests, or dispatch records cannot be deleted. This action cannot be undone."
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setDeletingOrderId(order.id);

    try {
      const { data, error: rpcError } = await supabase.rpc(
        "delete_sales_order",
        { p_sales_order_id: order.id }
      );

      if (rpcError) throw rpcError;

      const result = Array.isArray(data) ? data[0] : data;
      setSuccess(
        result?.message ||
          `Sales Order ${order.order_no} and its eligible Draft Invoice were deleted successfully.`
      );

      await loadData();
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setDeletingOrderId(null);
    }
  }

  // CREATE DISPATCH

  async function createDispatch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!selectedOrder) {
      setError("Please select a sales order.");
      return;
    }

    if (!deliveryAddress.trim()) {
      setError("Delivery address is required.");
      return;
    }

    const validLines = dispatchLines.filter(
      (line) => line.quantity > 0
    );

    if (validLines.length === 0) {
      setError("Please enter a dispatch quantity.");
      return;
    }

    for (const line of validLines) {
      const orderItem = selectedOrderData?.sales_order_items.find(
        (item) => item.id === line.sales_order_item_id
      );

      if (!orderItem) {
        setError("An order item could not be found.");
        return;
      }

      const remaining =
        orderItem.quantity - orderItem.dispatched_quantity;

      const product = getProduct(orderItem.products);

      if (line.quantity > remaining) {
        setError(
          `Dispatch quantity cannot exceed remaining order quantity for ${product?.name ?? "product"}.`
        );
        return;
      }

      if (line.quantity > Number(product?.stock_quantity ?? 0)) {
        setError(
          `Insufficient stock for ${product?.name ?? "product"}.`
        );
        return;
      }
    }

    setSaving(true);

    try {
      const { data, error: rpcError } = await supabase.rpc(
        "create_sales_dispatch",
        {
          p_sales_order_id: selectedOrder,
          p_dispatch_date: dispatchDate,
          p_delivery_address: deliveryAddress,
          p_transport_name: transportName,
          p_tracking_number: trackingNumber,
          p_notes: dispatchNotes,
          p_items: validLines.map((line) => ({
            sales_order_item_id: line.sales_order_item_id,
            quantity: line.quantity,
          })),
        }
      );

      if (rpcError) throw rpcError;

      setSuccess(
        `Dispatch ${data?.dispatch_no ?? "created"} successfully. Stock has been updated.`
      );

      setDeliveryAddress("");
      setTransportName("");
      setTrackingNumber("");
      setDispatchNotes("");
      setSelectedOrder("");
      setDispatchLines([]);

      await loadData();
      setActiveTab("delivery");
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  // UPDATE DELIVERY

  async function updateDelivery(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!deliveryItem || deliveryQuantity < 1) {
      setError(
        "Select a dispatch item and enter a valid delivered quantity."
      );
      return;
    }

    const item = dispatches
      .flatMap((dispatch) => dispatch.dispatch_items)
      .find((entry) => entry.id === deliveryItem);

    if (!item) {
      setError("Dispatch item not found.");
      return;
    }

    if (
      item.delivered_quantity + deliveryQuantity >
      item.quantity
    ) {
      setError(
        "Delivered quantity cannot exceed dispatched quantity."
      );
      return;
    }

    setSaving(true);

    try {
      const { error: rpcError } = await supabase.rpc(
        "record_delivery_update",
        {
          p_dispatch_item_id: deliveryItem,
          p_delivered_quantity: deliveryQuantity,
        }
      );

      if (rpcError) throw rpcError;

      setSuccess("Delivery progress updated successfully.");
      setDeliveryQuantity(1);
      await loadData();
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  // UPDATE INSTALLATION

  async function updateInstallation(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!installationItem) {
      setError("Please select a dispatch item.");
      return;
    }

    if (
      ["In Progress", "Completed", "Issue"].includes(
        installationStatus
      )
    ) {
      const item = installations.find(
        (entry) => entry.dispatch_item_id === installationItem
      );

      if (
        item?.dispatch_items &&
        item.dispatch_items.delivered_quantity <
          item.dispatch_items.quantity
      ) {
        setError(
          "Installation can start or be completed only after full delivery."
        );
        return;
      }
    }

    setSaving(true);

    try {
      const { error: rpcError } = await supabase.rpc(
        "update_installation",
        {
          p_dispatch_item_id: installationItem,
          p_status: installationStatus,
          p_scheduled_date: installationDate || null,
          p_technician_name: technicianName,
          p_technician_phone: technicianPhone,
          p_notes: installationNotes,
        }
      );

      if (rpcError) throw rpcError;

      setSuccess("Installation information updated successfully.");
      setTechnicianName("");
      setTechnicianPhone("");
      setInstallationNotes("");
      await loadData();
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const allDispatchItems = useMemo(
    () => dispatches.flatMap((dispatch) => dispatch.dispatch_items),
    [dispatches]
  );

  const pendingDeliveries = allDispatchItems.filter(
    (item) => item.delivered_quantity < item.quantity
  );

  const completedDeliveries = allDispatchItems.filter(
    (item) => item.delivered_quantity >= item.quantity
  );

  const openOrders = orders.filter(
    (order) =>
      order.status !== "Dispatched" &&
      order.status !== "Cancelled"
  );

  const tabs: { id: Tab; label: string }[] = [
    { id: "orders", label: "Sales Orders" },
    { id: "dispatch", label: "Dispatch Management" },
    { id: "delivery", label: "Delivery Tracking" },
    { id: "installation", label: "Installation Update" },
  ];

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-7">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-blue-600">
              FeatherLite / Operations
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 md:text-3xl">
              Sales & Dispatch
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage customer orders, dispatches, delivery and installation.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className={secondaryButton}
          >
            {loading ? "Refreshing..." : "↻ Refresh"}
          </button>
        </div>

        {error && (
          <div className="mb-4 whitespace-pre-wrap rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <strong className="mb-1 block">Error</strong>
            {error}
          </div>
        )}

        {success && (
          <div className="mb-4 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
            {success}
          </div>
        )}

        <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">Total Sales Orders</p>
            <p className="mt-2 text-3xl font-bold">{orders.length}</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">Open Orders</p>
            <p className="mt-2 text-3xl font-bold">{openOrders.length}</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">Pending Deliveries</p>
            <p className="mt-2 text-3xl font-bold text-amber-600">
              {pendingDeliveries.length}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">Completed Deliveries</p>
            <p className="mt-2 text-3xl font-bold text-green-700">
              {completedDeliveries.length}
            </p>
          </div>
        </section>

        <div className="mb-5 flex gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white p-2">
          {tabs.map((tab) => (
            <button
              type="button"
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setError("");
                setSuccess("");
              }}
              className={`whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-semibold ${
                activeTab === tab.id
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white py-16 text-center text-slate-500">
            Loading sales and dispatch data...
          </div>
        ) : (
          <>
            {/* SALES ORDERS */}

            {activeTab === "orders" && (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-[0.9fr_1.1fr]">
                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="mb-4 text-lg font-bold">
                    Create Sales Order
                  </h2>

                  <form onSubmit={createOrder} className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Customer
                      </label>

                      <select
                        className={inputClass}
                        value={orderCustomer}
                        onChange={(e) =>
                          setOrderCustomer(e.target.value)
                        }
                        required
                      >
                        <option value="">Select customer</option>

                        {customers.map((customer) => (
                          <option
                            key={customer.id}
                            value={customer.id}
                          >
                            {customer.company_name} ({customer.customer_no})
                          </option>
                        ))}
                      </select>

                      {customers.length === 0 && (
                        <p className="mt-1 text-xs text-amber-600">
                          Add a customer in Customers before creating an order.
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Order Date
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
                      <label className="mb-1.5 block text-sm font-medium">
                        Invoice Type
                      </label>

                      <select
                        className={inputClass}
                        value={invoiceType}
                        onChange={(e) =>
                          setInvoiceType(
                            e.target.value as "tax_invoice" | "proforma"
                          )
                        }
                      >
                        <option value="tax_invoice">GST Tax Invoice</option>
                        <option value="proforma">Proforma Invoice</option>
                      </select>

                      <p className="mt-1 text-xs text-slate-500">
                        A draft invoice of this type will be created automatically
                        after the sales order is saved.
                      </p>
                    </div>

                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <label className="text-sm font-medium">
                          Products
                        </label>

                        <button
                          type="button"
                          onClick={addOrderLine}
                          className="text-sm font-semibold text-blue-600"
                        >
                          + Add Product
                        </button>
                      </div>

                      <div className="space-y-3">
                        {orderLines.map((line, index) => {
                          const selectedProduct = products.find(
                            (product) =>
                              product.id === line.product_id
                          );

                          const calculation =
                            calculateOrderLine(line);

                          return (
                            <div
                              key={index}
                              className="rounded-lg border border-slate-200 p-3"
                            >
                              <div className="flex gap-2">
                                <select
                                  className={inputClass}
                                  value={line.product_id}
                                  onChange={(e) =>
                                    updateOrderLine(
                                      index,
                                      "product_id",
                                      e.target.value
                                    )
                                  }
                                  required
                                >
                                  <option value="">Select product</option>

                                  {products.map((product) => (
                                    <option
                                      key={product.id}
                                      value={product.id}
                                    >
                                      {product.name} {product.variant} · {product.sku}
                                    </option>
                                  ))}
                                </select>

                                {orderLines.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      removeOrderLine(index)
                                    }
                                    className="rounded-lg border border-red-200 px-3 text-red-600"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>

                              {selectedProduct && (
                                <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm">
                                  <div className="grid grid-cols-2 gap-3">
                                    <div>
                                      <p className="text-xs text-slate-500">
                                        SKU
                                      </p>
                                      <p className="font-medium">
                                        {selectedProduct.sku}
                                      </p>
                                    </div>

                                    <div>
                                      <p className="text-xs text-slate-500">
                                        HSN Code
                                      </p>
                                      <p className="font-medium">
                                        {selectedProduct.hsn_code || "Not configured"}
                                      </p>
                                    </div>

                                    <div>
                                      <p className="text-xs text-slate-500">
                                        GST Rate
                                      </p>
                                      <p className="font-semibold text-blue-700">
                                        {Number(selectedProduct.gst_rate)}%
                                      </p>
                                    </div>

                                    <div>
                                      <p className="text-xs text-slate-500">
                                        Available Stock
                                      </p>
                                      <p className="font-medium">
                                        {selectedProduct.stock_quantity}
                                      </p>
                                    </div>
                                  </div>
                                </div>
                              )}

                              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                  <label className="mb-1 block text-xs text-slate-500">
                                    Order Quantity
                                  </label>

                                  <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    className={inputClass}
                                    value={line.quantity}
                                    onChange={(e) =>
                                      updateOrderLine(
                                        index,
                                        "quantity",
                                        e.target.value
                                      )
                                    }
                                    required
                                  />
                                </div>

                                <div>
                                  <label className="mb-1 block text-xs text-slate-500">
                                    Selling Price (₹ per unit)
                                  </label>

                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className={inputClass}
                                    value={line.unit_price}
                                    onChange={(e) =>
                                      updateOrderLine(
                                        index,
                                        "unit_price",
                                        e.target.value
                                      )
                                    }
                                    required
                                  />
                                </div>

                                <div>
                                  <label className="mb-1 block text-xs text-slate-500">
                                    Discount Type
                                  </label>

                                  <select
                                    className={inputClass}
                                    value={line.discount_type}
                                    onChange={(e) =>
                                      updateOrderLine(
                                        index,
                                        "discount_type",
                                        e.target.value
                                      )
                                    }
                                  >
                                    <option value="percentage">
                                      Percentage (%)
                                    </option>
                                    <option value="amount">
                                      Fixed Amount (₹ per unit)
                                    </option>
                                  </select>
                                </div>

                                <div>
                                  <label className="mb-1 block text-xs text-slate-500">
                                    Discount Value
                                  </label>

                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className={inputClass}
                                    value={line.discount_value}
                                    onChange={(e) =>
                                      updateOrderLine(
                                        index,
                                        "discount_value",
                                        e.target.value
                                      )
                                    }
                                  />
                                </div>
                              </div>

                              <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-sm">
                                <div className="flex justify-between">
                                  <span className="text-slate-500">
                                    Subtotal
                                  </span>
                                  <span>
                                    ₹{calculation.subtotal.toFixed(2)}
                                  </span>
                                </div>

                                <div className="mt-1 flex justify-between">
                                  <span className="text-slate-500">
                                    Discount
                                  </span>
                                  <span className="text-red-600">
                                    - ₹{calculation.discount.toFixed(2)}
                                  </span>
                                </div>

                                <div className="mt-2 flex justify-between border-t pt-2 font-bold">
                                  <span>Taxable Value</span>
                                  <span>
                                    ₹{calculation.taxableValue.toFixed(2)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Notes
                      </label>

                      <textarea
                        className={inputClass}
                        rows={3}
                        value={orderNotes}
                        onChange={(e) => setOrderNotes(e.target.value)}
                        placeholder="Optional order notes"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={
                        saving ||
                        customers.length === 0 ||
                        products.length === 0
                      }
                      className={`${primaryButton} w-full`}
                    >
                      {saving ? "Creating..." : "Create Sales Order"}
                    </button>
                  </form>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="mb-4 text-lg font-bold">
                    Sales Orders
                  </h2>

                  <div className="space-y-3">
                    {orders.map((order) => (
                      <div
                        key={order.id}
                        className="rounded-lg border border-slate-200 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-slate-900">
                              {order.order_no}
                            </p>

                            <p className="mt-1 text-sm text-slate-600">
                              {order.customers?.company_name ??
                                "Customer unavailable"}
                            </p>

                            <p className="mt-1 text-xs text-slate-400">
                              {formatDate(order.order_date)}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <StatusBadge value={order.status} />
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => void deleteSalesOrder(order)}
                                disabled={deletingOrderId !== null || saving}
                                className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {deletingOrderId === order.id ? "Deleting..." : "Delete"}
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 space-y-2">
                          {order.sales_order_items.map((item) => (
                            <div
                              key={item.id}
                              className="flex justify-between gap-3 text-sm"
                            >
                              <span className="text-slate-600">
                                {productLabel(item.products)}
                              </span>

                              <span className="shrink-0 font-semibold">
                                {item.dispatched_quantity}/{item.quantity}
                              </span>
                            </div>
                          ))}
                        </div>

                        {order.status !== "Dispatched" &&
                          order.status !== "Cancelled" &&
                          order.sales_order_items.some(
                            (item) =>
                              item.quantity > item.dispatched_quantity
                          ) && (
                            <button
                              type="button"
                              onClick={() => prepareDispatch(order.id)}
                              className="mt-4 text-sm font-semibold text-blue-600 hover:text-blue-800"
                            >
                              Create Dispatch →
                            </button>
                          )}
                      </div>
                    ))}

                    {orders.length === 0 && (
                      <p className="py-10 text-center text-sm text-slate-500">
                        No sales orders found.
                      </p>
                    )}
                  </div>
                </section>
              </div>
            )}

            {/* DISPATCH MANAGEMENT */}

            {activeTab === "dispatch" && (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-[0.9fr_1.1fr]">
                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="mb-4 text-lg font-bold">
                    Create Dispatch
                  </h2>

                  <form onSubmit={createDispatch} className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Sales Order
                      </label>

                      <select
                        className={inputClass}
                        value={selectedOrder}
                        onChange={(e) => {
                          setSelectedOrder(e.target.value);

                          const order = orders.find(
                            (item) => item.id === e.target.value
                          );

                          setDispatchLines(
                            (order?.sales_order_items ?? [])
                              .filter(
                                (item) =>
                                  item.quantity > item.dispatched_quantity
                              )
                              .map((item) => ({
                                sales_order_item_id: item.id,
                                quantity:
                                  item.quantity - item.dispatched_quantity,
                              }))
                          );
                        }}
                        required
                      >
                        <option value="">Select sales order</option>

                        {openOrders.map((order) => (
                          <option key={order.id} value={order.id}>
                            {order.order_no} ·{" "}
                            {order.customers?.company_name ?? "Customer"}
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedOrderData && (
                      <div className="space-y-3">
                        <p className="text-sm font-semibold text-slate-700">
                          Items available for dispatch
                        </p>

                        {pendingOrderItems.map((item) => {
                          const product = getProduct(item.products);

                          const line = dispatchLines.find(
                            (entry) =>
                              entry.sales_order_item_id === item.id
                          );

                          return (
                            <div
                              key={item.id}
                              className="rounded-lg border border-slate-200 p-3"
                            >
                              <p className="text-sm font-medium">
                                {productLabel(item.products)}
                              </p>

                              <p className="mt-1 text-xs text-slate-500">
                                Remaining:{" "}
                                {item.quantity - item.dispatched_quantity}
                                {" · "}Available stock:{" "}
                                {product?.stock_quantity ?? 0}
                              </p>

                              <input
                                type="number"
                                min="0"
                                max={Math.min(
                                  item.quantity - item.dispatched_quantity,
                                  Number(product?.stock_quantity ?? 0)
                                )}
                                className={`${inputClass} mt-2`}
                                value={line?.quantity ?? 0}
                                onChange={(e) =>
                                  updateDispatchLine(
                                    item.id,
                                    Number(e.target.value)
                                  )
                                }
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Dispatch Date
                      </label>

                      <input
                        type="date"
                        className={inputClass}
                        value={dispatchDate}
                        onChange={(e) =>
                          setDispatchDate(e.target.value)
                        }
                        required
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Delivery Address
                      </label>

                      <textarea
                        className={inputClass}
                        rows={2}
                        value={deliveryAddress}
                        onChange={(e) =>
                          setDeliveryAddress(e.target.value)
                        }
                        required
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Transport Name
                      </label>

                      <input
                        className={inputClass}
                        value={transportName}
                        onChange={(e) =>
                          setTransportName(e.target.value)
                        }
                        placeholder="Transport company"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Tracking Number
                      </label>

                      <input
                        className={inputClass}
                        value={trackingNumber}
                        onChange={(e) =>
                          setTrackingNumber(e.target.value)
                        }
                        placeholder="Optional tracking number"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Notes
                      </label>

                      <textarea
                        className={inputClass}
                        rows={2}
                        value={dispatchNotes}
                        onChange={(e) =>
                          setDispatchNotes(e.target.value)
                        }
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={
                        saving ||
                        !selectedOrderData ||
                        dispatchLines.every((line) => line.quantity <= 0)
                      }
                      className={`${primaryButton} w-full`}
                    >
                      {saving
                        ? "Creating Dispatch..."
                        : "Create Dispatch & Deduct Stock"}
                    </button>
                  </form>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="mb-4 text-lg font-bold">
                    Dispatch Records
                  </h2>

                  <div className="space-y-3">
                    {dispatches.map((dispatch) => (
                      <div
                        key={dispatch.id}
                        className="rounded-lg border border-slate-200 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-bold">
                              {dispatch.dispatch_no}
                            </p>

                            <p className="mt-1 text-sm text-slate-600">
                              Order:{" "}
                              {dispatch.sales_orders?.order_no ?? "—"}
                            </p>

                            <p className="mt-1 text-xs text-slate-400">
                              {formatDate(dispatch.dispatch_date)}
                            </p>
                          </div>

                          <StatusBadge value={dispatch.status} />
                        </div>

                        <p className="mt-3 text-sm text-slate-600">
                          {dispatch.delivery_address}
                        </p>

                        {dispatch.tracking_number && (
                          <p className="mt-1 text-xs text-slate-500">
                            Tracking: {dispatch.tracking_number}
                          </p>
                        )}

                        <p className="mt-2 text-xs text-slate-500">
                          {dispatch.dispatch_items.length} product line(s)
                        </p>
                      </div>
                    ))}

                    {dispatches.length === 0 && (
                      <p className="py-10 text-center text-sm text-slate-500">
                        No dispatch records found.
                      </p>
                    )}
                  </div>
                </section>
              </div>
            )}

            {/* DELIVERY TRACKING */}

            {activeTab === "delivery" && (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-[0.8fr_1.2fr]">
                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="mb-4 text-lg font-bold">
                    Update Delivery
                  </h2>

                  <form onSubmit={updateDelivery} className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Dispatch Item
                      </label>

                      <select
                        className={inputClass}
                        value={deliveryItem}
                        onChange={(e) =>
                          setDeliveryItem(e.target.value)
                        }
                        required
                      >
                        <option value="">Select dispatch item</option>

                        {allDispatchItems
                          .filter(
                            (item) =>
                              item.delivered_quantity < item.quantity
                          )
                          .map((item) => {
                            const dispatch = dispatches.find(
                              (entry) => entry.id === item.dispatch_id
                            );

                            return (
                              <option key={item.id} value={item.id}>
                                {dispatch?.dispatch_no} ·{" "}
                                {productLabel(
                                  item.sales_order_items?.products
                                )}
                                {" · "}Remaining{" "}
                                {item.quantity - item.delivered_quantity}
                              </option>
                            );
                          })}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Additional Delivered Quantity
                      </label>

                      <input
                        type="number"
                        min="1"
                        className={inputClass}
                        value={deliveryQuantity}
                        onChange={(e) =>
                          setDeliveryQuantity(Number(e.target.value))
                        }
                        required
                      />

                      <p className="mt-1 text-xs text-slate-500">
                        Enter the additional quantity delivered in this update.
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={
                        saving || pendingDeliveries.length === 0
                      }
                      className={`${primaryButton} w-full`}
                    >
                      {saving ? "Updating..." : "Update Delivery"}
                    </button>
                  </form>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="mb-4 text-lg font-bold">
                    Delivery Progress
                  </h2>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-162.5 text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="p-3">Dispatch</th>
                          <th className="p-3">Product</th>
                          <th className="p-3">Dispatched</th>
                          <th className="p-3">Delivered</th>
                          <th className="p-3">Status</th>
                        </tr>
                      </thead>

                      <tbody>
                        {dispatches.flatMap((dispatch) =>
                          dispatch.dispatch_items.map((item) => (
                            <tr
                              key={item.id}
                              className="border-t border-slate-100"
                            >
                              <td className="p-3 font-semibold">
                                {dispatch.dispatch_no}
                              </td>

                              <td className="p-3">
                                {productLabel(
                                  item.sales_order_items?.products
                                )}
                              </td>

                              <td className="p-3">{item.quantity}</td>
                              <td className="p-3">
                                {item.delivered_quantity}
                              </td>

                              <td className="p-3">
                                <StatusBadge
                                  value={item.delivery_status}
                                />
                              </td>
                            </tr>
                          ))
                        )}

                        {allDispatchItems.length === 0 && (
                          <tr>
                            <td
                              colSpan={5}
                              className="p-8 text-center text-slate-500"
                            >
                              No delivery records found.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}

            {/* INSTALLATION UPDATES */}

            {activeTab === "installation" && (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-[0.8fr_1.2fr]">
                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="mb-4 text-lg font-bold">
                    Installation Update
                  </h2>

                  <form
                    onSubmit={updateInstallation}
                    className="space-y-4"
                  >
                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Dispatch Item
                      </label>

                      <select
                        className={inputClass}
                        value={installationItem}
                        onChange={(e) => {
                          setInstallationItem(e.target.value);

                          const item = installations.find(
                            (entry) =>
                              entry.dispatch_item_id === e.target.value
                          );

                          if (item) {
                            setInstallationStatus(item.status);
                            setTechnicianName(
                              item.technician_name ?? ""
                            );
                            setTechnicianPhone(
                              item.technician_phone ?? ""
                            );
                            setInstallationNotes(item.notes ?? "");
                            setInstallationDate(
                              item.scheduled_date ?? ""
                            );
                          }
                        }}
                        required
                      >
                        <option value="">Select dispatch item</option>

                        {installations.map((item) => (
                          <option
                            key={item.dispatch_item_id}
                            value={item.dispatch_item_id}
                          >
                            {item.dispatch_items?.dispatches?.dispatch_no ??
                              "Dispatch"}
                            {" · "}
                            {productLabel(
                              item.dispatch_items?.sales_order_items?.products
                            )}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Installation Status
                      </label>

                      <select
                        className={inputClass}
                        value={installationStatus}
                        onChange={(e) =>
                          setInstallationStatus(e.target.value)
                        }
                      >
                        <option value="Pending">Pending</option>
                        <option value="Scheduled">Scheduled</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                        <option value="Issue">Issue</option>
                        <option value="Not Required">Not Required</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Installation Date
                      </label>

                      <input
                        type="date"
                        className={inputClass}
                        value={installationDate}
                        onChange={(e) =>
                          setInstallationDate(e.target.value)
                        }
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Technician Name
                      </label>

                      <input
                        className={inputClass}
                        value={technicianName}
                        onChange={(e) =>
                          setTechnicianName(e.target.value)
                        }
                        placeholder="Technician name"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Technician Phone
                      </label>

                      <input
                        className={inputClass}
                        value={technicianPhone}
                        onChange={(e) =>
                          setTechnicianPhone(e.target.value)
                        }
                        placeholder="Technician contact number"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Remarks
                      </label>

                      <textarea
                        className={inputClass}
                        rows={3}
                        value={installationNotes}
                        onChange={(e) =>
                          setInstallationNotes(e.target.value)
                        }
                        placeholder="Installation remarks or issue details"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={
                        saving || installations.length === 0
                      }
                      className={`${primaryButton} w-full`}
                    >
                      {saving
                        ? "Saving..."
                        : "Save Installation Update"}
                    </button>
                  </form>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="mb-4 text-lg font-bold">
                    Installation Records
                  </h2>

                  <div className="space-y-3">
                    {installations.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-lg border border-slate-200 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold">
                              {item.dispatch_items?.dispatches?.dispatch_no ??
                                "Dispatch"}
                            </p>

                            <p className="mt-1 text-sm text-slate-600">
                              {productLabel(
                                item.dispatch_items?.sales_order_items?.products
                              )}
                            </p>
                          </div>

                          <StatusBadge value={item.status} />
                        </div>

                        <div className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                          <p className="text-slate-500">
                            Date: {formatDate(item.scheduled_date)}
                          </p>

                          <p className="text-slate-500">
                            Technician: {item.technician_name || "Not assigned"}
                          </p>

                          <p className="text-slate-500">
                            Phone: {item.technician_phone || "—"}
                          </p>

                          <p className="text-slate-500">
                            Remarks: {item.notes || "—"}
                          </p>
                        </div>
                      </div>
                    ))}

                    {installations.length === 0 && (
                      <p className="py-10 text-center text-sm text-slate-500">
                        No installation records found.
                      </p>
                    )}
                  </div>
                </section>
              </div>
            )}
          </>
        )}

        <footer className="mt-6 text-xs text-slate-400">
          © 2026 FeatherLite · Sales & Dispatch Management
        </footer>
      </div>
    </main>
  );
}
