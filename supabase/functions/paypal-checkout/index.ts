import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

type Address = Record<string, unknown>;
type Line = { product_id: string | null; bundle_id: string | null; quantity: number };
type ActionBody = {
  action?: string;
  clientId?: string;
  lines?: Line[];
  address?: Address;
  paypalOrderId?: string;
  internalOrderId?: string;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);

  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return json({ error: "Debes iniciar sesión." }, 401);

  let body: ActionBody;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Solicitud JSON no válida." }, 400);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const publishableKey = readDefaultKey("SUPABASE_PUBLISHABLE_KEYS") || Deno.env.get("SUPABASE_ANON_KEY");
  const secretKey = readDefaultKey("SUPABASE_SECRET_KEYS") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !publishableKey || !secretKey) return json({ error: "Falta configuración segura de Supabase." }, 500);

  const adminDb = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const userDb = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });
  const { data: authData, error: authError } = await adminDb.auth.getUser(authorization.slice("Bearer ".length));
  const user = authData.user;
  if (authError || !user) return json({ error: "Sesión no válida. Inicia sesión de nuevo." }, 401);
  if (!body || !["create", "capture", "cancel"].includes(String(body.action))) {
    return json({ error: "Acción de pago no válida." }, 400);
  }

  try {
    const paypal = getPayPalConfig();
    if (body.action === "create") {
      if (body.clientId !== paypal.clientId) return json({ error: "El Client ID de PayPal no coincide con la configuración del servidor." }, 409);
      if (!Number.isFinite(paypal.dopPerUsd) || paypal.dopPerUsd <= 0) {
        return json({ error: "Configura una tasa DOP por USD válida en los secretos de Supabase." }, 500);
      }
      if (!Array.isArray(body.lines) || body.lines.length < 1 || body.lines.length > 50 || !body.address || typeof body.address !== "object") {
        return json({ error: "El carrito o la dirección no son válidos." }, 400);
      }
      const lines = body.lines.map((line) => ({
        product_id: line?.product_id || null,
        bundle_id: line?.bundle_id || null,
        quantity: Number(line?.quantity),
      }));
      const invalidLine = lines.some((line) =>
        (Boolean(line.product_id) === Boolean(line.bundle_id)) ||
        !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99
      );
      if (invalidLine) return json({ error: "El carrito contiene artículos o cantidades no válidas." }, 400);

      const created = await userDb.rpc("create_order_with_inventory", {
        p_lines: lines,
        p_delivery_address: body.address,
        p_payment_method: "paypal",
      });
      if (created.error || !created.data) throw new Error(created.error?.message || "No se pudo reservar el inventario.");
      const internalOrderId = String(created.data);
      try {
        const { data: orderRow, error: orderError } = await adminDb.from("pedidos")
          .select("id_pedido,usuario_id,total,estado_pedido,metodo_pago,estado_pago")
          .eq("id_pedido", internalOrderId).eq("usuario_id", user.id).maybeSingle();
        const order = pedidoFromDatabase(orderRow);
        if (orderError || !order || order.status !== "pending" || order.payment_method !== "paypal" || order.payment_status !== "pending") {
          throw new Error("No se pudo verificar la orden creada.");
        }

        const localTotal = Number(order.total);
        const usdCents = Math.round((localTotal / paypal.dopPerUsd) * 100);
        if (!Number.isFinite(localTotal) || localTotal <= 0 || usdCents < 1) throw new Error("El total no puede convertirse a USD con la tasa configurada.");
        const amount = (usdCents / 100).toFixed(2);
        const token = await getPayPalAccessToken(paypal);
        const providerOrder = await payPalRequest(paypal, token, "/v2/checkout/orders", {
          method: "POST",
          headers: { "PayPal-Request-Id": `create-${internalOrderId}` },
          body: JSON.stringify({
            intent: "CAPTURE",
            purchase_units: [{
              custom_id: internalOrderId,
              invoice_id: internalOrderId,
              amount: { currency_code: "USD", value: amount },
            }],
          }),
        });
        if (!providerOrder.id) throw new Error("PayPal no devolvió un identificador de orden.");

        const saved = await adminDb.from("pedidos").update({
          id_orden_paypal: providerOrder.id,
          moneda_pago: "USD",
          monto_pago: amount,
          tasa_cambio_pago: paypal.dopPerUsd,
        }).eq("id_pedido", internalOrderId).eq("usuario_id", user.id)
          .eq("estado_pago", "pending").eq("estado_pedido", "pending")
          .select("id_pedido").maybeSingle();
        if (saved.error || !saved.data) throw new Error("No se pudo guardar la referencia de PayPal.");

        return json({
          paypalOrderId: providerOrder.id,
          internalOrderId,
          amount,
          currency: "USD",
          localTotal,
          localCurrency: "DOP",
        });
      } catch (error) {
        await cancelInternalOrder(adminDb, internalOrderId, user.id).catch((cancelError) => {
          console.error("No se pudo liberar la reserva PayPal después de crear el pago:", cancelError);
        });
        throw error;
      }
    }

    const internalOrderId = String(body.internalOrderId || "");
    if (!isUuid(internalOrderId)) return json({ error: "Identificador de pedido no válido." }, 400);
    const { data: orderRow, error: orderError } = await adminDb.from("pedidos")
      .select("id_pedido,usuario_id,total,estado_pedido,metodo_pago,estado_pago,id_orden_paypal,moneda_pago,monto_pago,tasa_cambio_pago,referencia_pago")
      .eq("id_pedido", internalOrderId).eq("usuario_id", user.id).maybeSingle();
    const order = pedidoFromDatabase(orderRow);
    if (orderError || !order || order.payment_method !== "paypal") return json({ error: "No se encontró una orden PayPal de tu cuenta." }, 404);

    if (body.action === "cancel") {
      if (order.payment_status === "confirmed") return json({ error: "El pago ya está confirmado y no se puede cancelar desde el checkout." }, 409);
      if (order.paypal_order_id) {
        const token = await getPayPalAccessToken(paypal);
        const providerOrder = await payPalRequest(paypal, token, `/v2/checkout/orders/${encodeURIComponent(order.paypal_order_id)}`, { method: "GET" });
        if (providerOrder.status === "COMPLETED") return json({ error: "PayPal ya completó este pago; no se liberó el inventario." }, 409);
      }
      const cancelled = await cancelInternalOrder(adminDb, internalOrderId, user.id);
      if (cancelled.error) return json({ error: "No se pudo cancelar la reserva PayPal." }, 409);
      return json({ ok: true });
    }

    const paypalOrderId = String(body.paypalOrderId || "");
    if (!paypalOrderId || paypalOrderId.length > 64 || !/^[A-Z0-9-]+$/i.test(paypalOrderId)) {
      return json({ error: "Identificador PayPal no válido." }, 400);
    }
    if (order.payment_status === "confirmed" && order.paypal_order_id === paypalOrderId && order.payment_reference) {
      return json({
        ok: true,
        orderId: order.id,
        localTotal: Number(order.total),
        paymentAmount: Number(order.payment_amount),
        currency: order.payment_currency,
        captureId: order.payment_reference,
      });
    }
    if (order.status !== "pending" || order.payment_status !== "pending" || order.paypal_order_id !== paypalOrderId) {
      return json({ error: "La orden no está pendiente de pago PayPal." }, 409);
    }

    const numericExpectedAmount = Number(order.payment_amount);
    const expectedAmount = numericExpectedAmount.toFixed(2);
    const expectedRate = Number(order.payment_exchange_rate);
    if (order.payment_currency !== "USD" || !Number.isFinite(numericExpectedAmount) || numericExpectedAmount <= 0 ||
        !Number.isFinite(expectedRate) || expectedRate <= 0) {
      return json({ error: "La orden no tiene una conversión PayPal válida." }, 409);
    }

    const token = await getPayPalAccessToken(paypal);
    const providerUrl = `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`;
    let providerOrder = await payPalRequest(paypal, token, providerUrl, { method: "GET" });
    validateProviderOrder(providerOrder, order.id, expectedAmount);
    if (providerOrder.status === "APPROVED") {
      try {
        providerOrder = await payPalRequest(paypal, token, `${providerUrl}/capture`, {
          method: "POST",
          headers: { "PayPal-Request-Id": `capture-${paypalOrderId}` },
          body: "{}",
        });
      } catch (captureError) {
        // PayPal may have captured the payment before a network error. Read the
        // provider order again; never release stock on an uncertain capture.
        providerOrder = await payPalRequest(paypal, token, providerUrl, { method: "GET" }).catch(() => {
          throw captureError;
        });
      }
    }
    if (providerOrder.status !== "COMPLETED") return json({ error: "PayPal no confirmó el pago." }, 402);
    validateProviderOrder(providerOrder, order.id, expectedAmount);
    const capture = (providerOrder.purchase_units || []).flatMap((unit: any) => unit.payments?.captures || [])
      .find((entry: any) => entry.status === "COMPLETED");
    if (!capture?.id || capture.amount?.currency_code !== "USD" || Number(capture.amount?.value).toFixed(2) !== expectedAmount) {
      return json({ error: "La captura PayPal no coincide con el monto esperado; revisa el pago antes de reintentar." }, 409);
    }

    const confirmed = await adminDb.from("pedidos").update({
      estado_pedido: "confirmed",
      estado_pago: "confirmed",
      referencia_pago: capture.id,
    }).eq("id_pedido", order.id).eq("usuario_id", user.id).eq("id_orden_paypal", paypalOrderId)
      .eq("estado_pedido", "pending").eq("estado_pago", "pending")
      .select("id_pedido").maybeSingle();
    if (confirmed.error || !confirmed.data) {
      const { data: current } = await adminDb.from("pedidos").select("estado_pago,referencia_pago")
        .eq("id_pedido", order.id).eq("usuario_id", user.id).maybeSingle();
      if (current?.estado_pago !== "confirmed" || current.referencia_pago !== capture.id) {
        return json({ error: "PayPal capturó el pago, pero la tienda no pudo actualizar el pedido. No pagues otra vez; contacta a la tienda." }, 503);
      }
    } else {
      const { error: historyError } = await adminDb.from("historial_pedidos").insert({
        id_pedido: order.id,
        usuario_id: user.id,
        tipo_cambio: "paypal_payment_confirmed",
        cambios: { estado_pedido: "confirmed", estado_pago: "confirmed", capture_id: capture.id, amount: expectedAmount, currency: "USD" },
      });
      if (historyError) console.error("No se pudo agregar el historial del pago PayPal:", historyError.message);
    }
    return json({ ok: true, orderId: order.id, localTotal: Number(order.total), paymentAmount: Number(expectedAmount), currency: "USD", captureId: capture.id });
  } catch (error) {
    console.error("Falló una operación de PayPal:", error instanceof Error ? error.message : "error desconocido");
    const message = error instanceof Error ? error.message : "No se pudo completar la operación PayPal.";
    return json({ error: message }, 400);
  }
});

function readDefaultKey(variable: string): string {
  const raw = Deno.env.get(variable);
  if (!raw) return "";
  try {
    const value = JSON.parse(raw);
    return typeof value?.default === "string" ? value.default : "";
  } catch {
    return "";
  }
}

function getPayPalConfig() {
  const clientId = Deno.env.get("PAYPAL_CLIENT_ID") || "";
  const clientSecret = Deno.env.get("PAYPAL_CLIENT_SECRET") || "";
  const rawRate = Deno.env.get("PAYPAL_DOP_PER_USD") || "";
  const dopPerUsd = Number(rawRate);
  const environment = (Deno.env.get("PAYPAL_ENVIRONMENT") || "sandbox").toLowerCase();
  if (!clientId || !clientSecret) throw new Error("PayPal todavía no está configurado en Supabase.");
  if (!(["sandbox", "live"].includes(environment))) throw new Error("PAYPAL_ENVIRONMENT debe ser sandbox o live.");
  return {
    clientId,
    clientSecret,
    dopPerUsd,
    baseUrl: environment === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com",
  };
}

async function getPayPalAccessToken(config: ReturnType<typeof getPayPalConfig>): Promise<string> {
  const credentials = btoa(`${config.clientId}:${config.clientSecret}`);
  const response = await fetch(`${config.baseUrl}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${credentials}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.access_token !== "string") throw new Error("PayPal no autorizó las credenciales del servidor.");
  return data.access_token;
}

async function payPalRequest(config: ReturnType<typeof getPayPalConfig>, token: string, route: string, options: RequestInit) {
  const response = await fetch(`${config.baseUrl}${route}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("PayPal API respondió con error:", response.status, data.name || "sin código");
    throw new Error(response.status === 422 ? "PayPal rechazó o ya procesó esta operación." : "PayPal no pudo completar la solicitud.");
  }
  return data;
}

function validateProviderOrder(providerOrder: any, internalOrderId: string, expectedAmount: string) {
  const purchase = (providerOrder.purchase_units || []).find((unit: any) => unit.custom_id === internalOrderId);
  if (!purchase || purchase.amount?.currency_code !== "USD" || Number(purchase.amount?.value).toFixed(2) !== expectedAmount) {
    throw new Error("La orden de PayPal no coincide con el pedido de la tienda.");
  }
}

async function cancelInternalOrder(adminDb: ReturnType<typeof createClient>, orderId: string, userId: string) {
  return await adminDb.rpc("cancel_pending_paypal_order", { p_order_id: orderId, p_user_id: userId });
}

function pedidoFromDatabase(row: any) {
  if (!row) return null;
  return {
    ...row,
    id: row.id_pedido,
    user_id: row.usuario_id,
    status: row.estado_pedido,
    payment_method: row.metodo_pago,
    payment_status: row.estado_pago,
    paypal_order_id: row.id_orden_paypal,
    payment_currency: row.moneda_pago,
    payment_amount: row.monto_pago,
    payment_exchange_rate: row.tasa_cambio_pago,
    payment_reference: row.referencia_pago,
  };
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
