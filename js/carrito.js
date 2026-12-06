(() => {
  const storageKey = "dp_cart";
  const paypalOrderStorageKey = "dp_paypal_pending_order";
  const money = (n) => new Intl.NumberFormat("es-DO", { style: "currency", currency: "DOP", maximumFractionDigits: 0 }).format(Number(n) || 0);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const keyOf = (item) => item.cart_key || ((item.kind === "bundle" ? "bundle:" : "product:") + item.id);
  const get = () => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || "[]").map((item) => Object.assign({}, item, {
        kind: item.kind === "bundle" ? "bundle" : "product",
        cart_key: keyOf(item),
        quantity: Math.max(1, Number(item.quantity) || 1)
      }));
    } catch (_) { return []; }
  };
  const save = (cart) => { localStorage.setItem(storageKey, JSON.stringify(cart)); window.DP.updateCount && window.DP.updateCount(); };
  const add = (product) => {
    const kind = product.kind === "bundle" ? "bundle" : "product";
    const item = Object.assign({}, product, { kind, cart_key: (kind === "bundle" ? "bundle:" : "product:") + product.id });
    const cart = get(), found = cart.find((x) => x.cart_key === item.cart_key);
    const max = Number(item.available_stock == null ? item.stock : item.available_stock);
    if (Number.isFinite(max) && max <= 0) return window.DP.toast("Este artículo está agotado.");
    if (found) {
      if (Number.isFinite(max) && found.quantity >= max) return window.DP.toast("No hay más unidades disponibles.");
      found.quantity += 1;
    } else {
      item.quantity = 1;
      cart.push(item);
    }
    save(cart); window.DP.toast("Producto agregado al carrito."); render();
  };
  const remove = (key) => { save(get().filter((x) => x.cart_key !== key)); render(); };
  const change = (key, quantity) => {
    const cart = get(), item = cart.find((x) => x.cart_key === key);
    if (item) {
      const max = Number(item.available_stock == null ? item.stock : item.available_stock);
      if (Number.isFinite(max) && max > 0) item.quantity = Math.min(max, Math.max(1, Number(quantity) || 1));
      else item.quantity = Math.max(1, Number(quantity) || 1);
    }
    save(cart); render();
  };
  const listPrice = (item) => Math.max(Number(item.price) || 0, Number(item.compare_at_price) || 0);
  let activePayPalInternalOrderId = null;
  let activePayPalOrderId = null;
  let paypalSdkPromise = null;
  let paypalCaptureStarted = false;
  const totals = (cart) => {
    const subtotal = cart.reduce((sum, item) => sum + listPrice(item) * item.quantity, 0);
    const total = cart.reduce((sum, item) => sum + (Number(item.price) || 0) * item.quantity, 0);
    return { subtotal, total, discount: Math.max(0, subtotal - total), shipping: 0 };
  };
  function render() {
    const host = document.querySelector("#cartItems");
    if (!host) return;
    const cart = get(), totalsNow = totals(cart);
    host.innerHTML = cart.length ? cart.map((item) => {
      const image = item.image || item.image_url || "assets/img/accesorios.svg";
      const stock = Number(item.available_stock == null ? item.stock : item.available_stock);
      const saving = item.compare_at_price > item.price
        ? `<span class="small muted">Ahorro: ${money(item.compare_at_price - item.price)} c/u</span>`
        : "";
      const cannotAddMore = Number.isFinite(stock) && item.quantity >= stock;

      return `
        <article class="cart-line panel">
          <img src="${esc(image)}" alt="">
          <div class="cart-line-main">
            <strong>${esc(item.name)}</strong>
            <span class="small">${item.kind === "bundle" ? "Combo · " : ""}${money(item.price)} c/u</span>
            ${saving}
            <div class="cart-quantity">
              <button type="button" class="btn-outline btn-small" data-minus="${esc(item.cart_key)}" aria-label="Restar">−</button>
              <strong>${item.quantity}</strong>
              <button type="button" class="btn-outline btn-small" data-plus="${esc(item.cart_key)}" aria-label="Sumar" ${cannotAddMore ? "disabled" : ""}>＋</button>
              <button type="button" class="btn-outline btn-small danger" data-remove="${esc(item.cart_key)}">Quitar</button>
            </div>
          </div>
          <strong class="cart-line-total">${money(item.price * item.quantity)}</strong>
        </article>
      `;
    }).join("") : '<div class="empty">Tu carrito está vacío.</div>';
    const units = cart.reduce((sum, item) => sum + item.quantity, 0);
    const set = (id, value) => { const node = document.getElementById(id); if (node) node.textContent = value; };
    set("cartUnits", units); set("cartSubtotal", money(totalsNow.subtotal)); set("cartDiscount", "−" + money(totalsNow.discount));
    set("shippingCost", money(totalsNow.shipping)); set("cartTotal", money(totalsNow.total));
    host.querySelectorAll("[data-minus]").forEach((b) => b.onclick = () => change(b.dataset.minus, (cart.find((x) => x.cart_key === b.dataset.minus).quantity || 1) - 1));
    host.querySelectorAll("[data-plus]").forEach((b) => b.onclick = () => change(b.dataset.plus, (cart.find((x) => x.cart_key === b.dataset.plus).quantity || 0) + 1));
    host.querySelectorAll("[data-remove]").forEach((b) => b.onclick = () => remove(b.dataset.remove));
  }
  window.DP = window.DP || {};
  Object.assign(window.DP, { addToCart: add, renderCart: render, money });
  document.addEventListener("DOMContentLoaded", () => {
    render();
    const form = document.querySelector("#deliveryForm");
    const dialog = document.querySelector("#orderReview");
    const closeDialog = async () => {
      if (!await cancelActivePayPalOrder()) return;
      if (dialog) dialog.close();
    };
    dialog && dialog.querySelectorAll("[data-close-review]").forEach((b) => b.addEventListener("click", closeDialog));
    dialog && dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      closeDialog();
    });
    document.querySelector("#checkoutBtn")?.addEventListener("click", () => review(form, dialog));
    document.querySelector("#confirmOrderBtn")?.addEventListener("click", () => checkout(form, dialog));
    prefillAddress(form);
  });
  async function prefillAddress(form) {
    if (!form || !window.DP.db) return;
    const { data: { user } = {} } = await window.DP.db.auth.getUser();
    if (!user) return;
    const profile = await window.DP.db.from("usuarios").select("telefono").eq("id_usuario", user.id).maybeSingle();
    if (!form.elements.full_name.value) form.elements.full_name.value = user.user_metadata && user.user_metadata.full_name || "";
    if (!form.elements.phone.value) form.elements.phone.value = profile.data && profile.data.telefono || user.phone || "";
    if (!form.elements.email.value) form.elements.email.value = user.email || "";
  }
  function addressFrom(form) {
    const fd = new FormData(form), values = {};
    const addressFields = {
      full_name: "nombre_completo", phone: "telefono", email: "correo", province: "provincia",
      municipality: "municipio", sector: "sector", street: "calle", house_number: "numero_casa",
      reference: "referencia", instructions: "instrucciones"
    };
    Object.entries(addressFields).forEach(([formKey, databaseKey]) => {
      values[databaseKey] = String(fd.get(formKey) || "").trim();
    });
    return values;
  }
  async function review(form, dialog) {
    let cart = get();
    if (!cart.length) return window.DP.toast("Agrega productos antes de continuar.");
    if (!form.reportValidity()) return;
    try {
      cart = await refreshPricesAndStock(cart);
      save(cart);
    } catch (error) {
      return window.DP.toast("Revisa el carrito: " + error.message);
    }
    const method = document.querySelector('input[name="paymentMethod"]:checked')?.value || "cash_on_delivery";
    const address = addressFrom(form), amount = totals(cart);
    const labels = { cash_on_delivery: "Pago contra entrega", paypal: "PayPal", card: "Tarjeta", whatsapp: "Coordinar por WhatsApp" };
    const body = document.querySelector("#orderReviewBody");
    const lineItems = cart.map((item) => `
      <div class="admin-list-row">
        <span>${esc(item.name)} × ${item.quantity}${item.kind === "bundle" ? " (combo)" : ""}</span>
        <strong>${money(item.price * item.quantity)}</strong>
      </div>
    `).join("");
    const paymentMessage = method === "cash_on_delivery"
      ? "El pedido se registrará con pago pendiente. El pago se confirmará solo después de validarlo al entregar."
      : method === "whatsapp"
        ? "WhatsApp sirve para coordinar y no crea un pedido en la tienda."
        : method === "paypal"
          ? "La tienda muestra los precios en RD$. PayPal cobrará en USD; el monto convertido aparecerá antes de autorizar el pago."
          : "El pago con tarjeta todavía no está habilitado; no se realizará ningún cobro ni se registrará un pedido.";

    body.innerHTML = `
      <section class="review-order-items">
        <h3>Productos</h3>
        ${lineItems}
      </section>
      <section class="review-order-total">
        <div><span>Subtotal</span><strong>${money(amount.subtotal)}</strong></div>
        <div><span>Descuentos</span><strong>−${money(amount.discount)}</strong></div>
        <div><span>Envío</span><strong>${money(amount.shipping)}</strong></div>
        <div class="checkout-grand"><span>Total a pagar</span><strong>${money(amount.total)}</strong></div>
      </section>
      <section class="review-order-address">
        <h3>Dirección de entrega</h3>
        <p>
          ${esc(address.nombre_completo)} · ${esc(address.telefono)}<br>
          ${esc(address.correo)}<br>
          ${esc(address.calle)} ${esc(address.numero_casa)}, ${esc(address.sector)},
          ${esc(address.municipio)}, ${esc(address.provincia)}<br>
          Referencia: ${esc(address.referencia)}
          ${address.instrucciones ? `<br>Instrucciones: ${esc(address.instrucciones)}` : ""}
        </p>
      </section>
      <p><strong>Método:</strong> ${esc(labels[method] || method)}</p>
      <p class="small muted">${paymentMessage}</p>
    `;
    const confirmButton = document.querySelector("#confirmOrderBtn");
    const paypalContainer = document.querySelector("#paypalButtonContainer");
    if (paypalContainer) paypalContainer.classList.toggle("hidden", method !== "paypal");
    if (confirmButton) confirmButton.classList.toggle("hidden", method === "paypal");
    if (confirmButton) confirmButton.textContent = method === "cash_on_delivery" ? "Confirmar pedido contra entrega" : method === "whatsapp" ? "Abrir WhatsApp para coordinar" : "Cerrar revisión";
    confirmButton.dataset.method = method;
    dialog.showModal();
    if (method === "paypal") renderPayPalButtons(form);
  }
  async function refreshPricesAndStock(cart) {
    const db = window.DP.db;
    if (!db) return cart;
    const productIds = cart.filter((item) => item.kind !== "bundle").map((item) => item.id);
    const bundleIds = cart.filter((item) => item.kind === "bundle").map((item) => item.id);
    const [productResult, bundleResult] = await Promise.all([
      productIds.length ? db.from("vista_productos_catalogo").select("*").in("id_producto", productIds) : Promise.resolve({ data: [], error: null }),
      bundleIds.length ? db.from("vista_paquetes_catalogo").select("*").in("id_paquete", bundleIds) : Promise.resolve({ data: [], error: null })
    ]);
    if (productResult.error || bundleResult.error) throw new Error("No se pudo actualizar precio y existencias desde Supabase.");
    const products = new Map((productResult.data || []).map((row) => {
      const product = window.DP.productFromDatabase(row);
      return [product.id, product];
    }));
    const bundles = new Map((bundleResult.data || []).map((row) => [row.id_paquete, {
      id: row.id_paquete, name: row.nombre_paquete, description: row.descripcion, price: Number(row.precio),
      image_url: row.imagen_principal, starts_at: row.fecha_inicio, ends_at: row.fecha_fin,
      status: row.estado_paquete, available: Number(row.unidades_disponibles)
    }]));
    const detailsResult = bundleIds.length
      ? await db.from("detalle_paquetes").select("id_paquete,id_producto,cantidad").in("id_paquete", bundleIds)
      : { data: [], error: null };
    if (detailsResult.error) throw detailsResult.error;
    const componentIds = [...new Set((detailsResult.data || []).map((row) => row.id_producto))];
    const componentResult = componentIds.length
      ? await db.from("vista_productos_catalogo").select("*").in("id_producto", componentIds)
      : { data: [], error: null };
    if (componentResult.error) throw componentResult.error;
    const components = new Map((componentResult.data || []).map((row) => {
      const product = window.DP.productFromDatabase(row);
      return [product.id, product];
    }));
    const detailsByBundle = new Map();
    for (const row of detailsResult.data || []) {
      if (!detailsByBundle.has(row.id_paquete)) detailsByBundle.set(row.id_paquete, []);
      detailsByBundle.get(row.id_paquete).push({ quantity: Number(row.cantidad), products: components.get(row.id_producto) });
    }
    for (const [id, bundle] of bundles) bundle.bundle_items = detailsByBundle.get(id) || [];
    const updated = cart.map((item) => {
      if (item.kind !== "bundle") {
        const product = products.get(item.id);
      if (!product || !product.is_published || product.status !== "active") throw new Error('El producto "' + item.name + '" ya no está disponible.');
        if (Number(product.stock) < item.quantity) throw new Error('Quedan ' + product.stock + ' unidad(es) de "' + product.name + '". Ajusta la cantidad.');
        return Object.assign({}, item, { name: product.name, price: Number(product.price), compare_at_price: Number(product.compare_at_price) || null, stock: Number(product.stock), available_stock: Number(product.stock), image: product.image_url || item.image });
      }
      const bundle = bundles.get(item.id);
      if (!bundle || bundle.status !== "disponible" || (bundle.starts_at && new Date(bundle.starts_at).getTime() > Date.now()) || (bundle.ends_at && new Date(bundle.ends_at).getTime() <= Date.now())) {
        throw new Error('El combo "' + item.name + '" ya no está publicado.');
      }
      const entries = bundle.bundle_items || [];
      const available = entries.length ? Math.min(...entries.map((entry) => {
        const product = entry.products;
        return product && product.is_published && product.status === "active" ? Math.floor(Number(product.stock) / Number(entry.quantity)) : 0;
      })) : 0;
      if (available < item.quantity) throw new Error('El combo "' + bundle.name + '" no tiene suficientes existencias.');
      const original = entries.reduce((sum, entry) => sum + Number(entry.products && (entry.products.compare_at_price || entry.products.price) || 0) * Number(entry.quantity), 0);
      return Object.assign({}, item, { name: bundle.name, price: Number(bundle.price), compare_at_price: original, stock: available, available_stock: available, image: bundle.image_url || item.image });
    });
    return updated;
  }
  async function checkout(form, dialog) {
    const method = document.querySelector("#confirmOrderBtn").dataset.method;
    if (method === "paypal") return window.DP.toast("Completa el pago desde el botón de PayPal.");
    if (method === "whatsapp") {
      const config = window.DP_PAYMENT_CONFIG || {};
      const cart = get(), address = addressFrom(form), amount = totals(cart);
      const lines = cart.map((x) => x.name + " x" + x.quantity + " — " + money(x.price * x.quantity)).join("\n");
      const message = "Hola, deseo coordinar una compra con D'Paniagua Technology.\n" + lines + "\nTotal de artículos: " + money(amount.total) + "\nEntrega: " +
        address.calle + " " + address.numero_casa + ", " + address.sector + ", " + address.municipio + ", " + address.provincia + "\n" + address.telefono + " · " + address.nombre_completo;
      window.open("https://wa.me/" + (config.whatsappNumber || "18296726146") + "?text=" + encodeURIComponent(message), "_blank", "noopener");
      dialog.close();
      return;
    }
    if (method !== "cash_on_delivery") {
      dialog.close();
      return window.DP.toast("Este método no está conectado a una pasarela real. No se realizó ningún pago ni se creó pedido.");
    }
    const db = window.DP.db;
    if (!db) return window.DP.toast("Conecta Supabase para registrar el pedido.");
    const auth = await db.auth.getUser(), user = auth.data && auth.data.user;
    if (auth.error || !user) { location.href = "login.html?next=carrito.html"; return; }
    const cart = get(), address = addressFrom(form);
    const lines = cart.map((item) => ({
      product_id: item.kind === "bundle" ? null : item.id,
      bundle_id: item.kind === "bundle" ? item.id : null,
      quantity: Number(item.quantity)
    }));
    const button = document.querySelector("#confirmOrderBtn"), oldText = button.textContent;
    button.disabled = true; button.textContent = "Validando existencias…";
    try {
      const result = await db.rpc("create_order_with_inventory", {
        p_lines: lines,
        p_delivery_address: address,
        p_payment_method: method
      });
      if (result.error) throw result.error;
      const orderId = result.data;
      const saved = await db.from("pedidos").select("total,estado_pago,estado_pedido").eq("id_pedido", orderId).single();
      if (saved.error) throw saved.error;
      localStorage.removeItem(storageKey); render(); window.DP.updateCount && window.DP.updateCount();
      dialog.close();
      const success = document.querySelector("#checkoutResult");
      success.classList.remove("hidden"); success.classList.add("success");
      success.innerHTML = "Pedido <strong>#" + esc(String(orderId).slice(0, 8)) + "</strong> registrado por " + money(saved.data.total) + ". Estado del pedido: <strong>Pendiente</strong>. Pago: <strong>Pendiente de validación</strong>.";
      button.disabled = true; button.textContent = "Pedido registrado";
    } catch (error) {
      window.DP.toast("No se pudo crear el pedido: " + error.message);
      button.disabled = false; button.textContent = oldText;
    }
  }

  async function renderPayPalButtons(form) {
    const config = window.DP_PAYMENT_CONFIG || {};
    const container = document.querySelector("#paypalButtons");
    const status = document.querySelector("#paypalCheckoutStatus");
    if (!container || !status) return;
    container.innerHTML = "";
    status.textContent = "";
    if (!config.paypalClientId) {
      status.textContent = "PayPal está pendiente de configuración. La tienda no ha recibido credenciales todavía.";
      return;
    }
    try {
      await loadPayPalSdk(config.paypalClientId);
      if (!window.DP.db) throw new Error("Conecta Supabase para usar PayPal.");
      window.paypal.Buttons({
        style: { layout: "vertical", shape: "rect", label: "paypal" },
        createOrder: async () => {
          if (!form.reportValidity()) throw new Error("Completa primero la dirección de entrega.");
          if (activePayPalInternalOrderId && activePayPalOrderId) return activePayPalOrderId;
          const auth = await window.DP.db.auth.getUser();
          if (auth.error || !auth.data?.user) {
            location.href = "login.html?next=carrito.html";
            throw new Error("Inicia sesión para pagar con PayPal.");
          }
          const lines = get().map((item) => ({
            product_id: item.kind === "bundle" ? null : item.id,
            bundle_id: item.kind === "bundle" ? item.id : null,
            quantity: Number(item.quantity),
          }));
          const result = await invokePayPal("create", {
            clientId: config.paypalClientId,
            lines,
            address: addressFrom(form),
          });
          activePayPalInternalOrderId = result.internalOrderId;
          activePayPalOrderId = result.paypalOrderId;
          paypalCaptureStarted = false;
          sessionStorage.setItem(paypalOrderStorageKey, JSON.stringify({
            internalOrderId: activePayPalInternalOrderId,
            paypalOrderId: activePayPalOrderId,
          }));
          status.textContent = `PayPal cobrará $${Number(result.amount).toFixed(2)} USD. Total del pedido: ${money(result.localTotal)}.`;
          return result.paypalOrderId;
        },
        onApprove: async (data) => {
          paypalCaptureStarted = true;
          status.textContent = "Confirmando el pago con PayPal…";
          try {
            const result = await invokePayPal("capture", {
              internalOrderId: activePayPalInternalOrderId,
              paypalOrderId: data.orderID,
            });
            finishPayPalOrder(result);
          } catch (error) {
            status.textContent = "No pudimos confirmar el resultado. No vuelvas a pagar; revisa el pedido o contacta a la tienda.";
            window.DP.toast(error.message || "PayPal no pudo confirmar el pago.");
          }
        },
        onCancel: async () => {
          await cancelActivePayPalOrder();
          status.textContent = "Pago cancelado. No se confirmó ningún pedido.";
        },
        onError: async (error) => {
          if (!paypalCaptureStarted) await cancelActivePayPalOrder();
          status.textContent = "PayPal no pudo completar el pago. Revisa la configuración o inténtalo más tarde.";
          console.error("PayPal checkout error:", error);
          window.DP.toast("No se pudo completar el pago con PayPal.");
        },
      }).render(container).catch((error) => {
        status.textContent = "No se pudo iniciar PayPal. Revisa el Client ID o inténtalo más tarde.";
        console.error("PayPal button render error:", error);
      });
    } catch (error) {
      status.textContent = error.message || "No se pudo cargar PayPal. Inténtalo de nuevo más tarde.";
    }
  }

  function loadPayPalSdk(clientId) {
    if (window.paypal && typeof window.paypal.Buttons === "function") return Promise.resolve();
    if (paypalSdkPromise) return paypalSdkPromise;
    paypalSdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const url = new URL("https://www.paypal.com/sdk/js");
      url.searchParams.set("client-id", clientId);
      url.searchParams.set("currency", "USD");
      url.searchParams.set("intent", "capture");
      url.searchParams.set("components", "buttons");
      script.src = url.toString();
      script.async = true;
      script.onload = () => window.paypal?.Buttons ? resolve() : reject(new Error("PayPal no pudo iniciar."));
      script.onerror = () => reject(new Error("No se pudo cargar el SDK de PayPal."));
      document.head.appendChild(script);
    });
    return paypalSdkPromise;
  }

  async function invokePayPal(action, values) {
    const result = await window.DP.db.functions.invoke("paypal-checkout", { body: { action, ...values } });
    if (result.error) {
      let message = result.data && result.data.error;
      if (!message && result.error.context && typeof result.error.context.clone === "function") {
        try {
          const body = await result.error.context.clone().json();
          message = body && body.error;
        } catch (_) {}
      }
      throw new Error(message || result.error.message || "No se pudo conectar con PayPal.");
    }
    if (result.data && result.data.error) throw new Error(result.data.error);
    return result.data || {};
  }

  function readActivePayPalOrder() {
    if (activePayPalInternalOrderId && activePayPalOrderId) {
      return { internalOrderId: activePayPalInternalOrderId, paypalOrderId: activePayPalOrderId };
    }
    try {
      const stored = JSON.parse(sessionStorage.getItem(paypalOrderStorageKey) || "null");
      if (stored?.internalOrderId && stored?.paypalOrderId) {
        activePayPalInternalOrderId = stored.internalOrderId;
        activePayPalOrderId = stored.paypalOrderId;
        return stored;
      }
    } catch (_) {}
    return null;
  }

  async function cancelActivePayPalOrder() {
    const active = readActivePayPalOrder();
    if (!active || paypalCaptureStarted || !window.DP.db) return true;
    try {
      await invokePayPal("cancel", { internalOrderId: active.internalOrderId });
      activePayPalInternalOrderId = null;
      activePayPalOrderId = null;
      sessionStorage.removeItem(paypalOrderStorageKey);
      return true;
    } catch (error) {
      window.DP.toast(error.message || "No se pudo cancelar la reserva del pedido.");
      return false;
    }
  }

  function finishPayPalOrder(result) {
    localStorage.removeItem(storageKey);
    render();
    window.DP.updateCount && window.DP.updateCount();
    const dialog = document.querySelector("#orderReview");
    if (dialog?.open) dialog.close();
    const success = document.querySelector("#checkoutResult");
    success.classList.remove("hidden");
    success.classList.add("success");
    success.textContent = `Pago PayPal confirmado. Pedido #${String(result.orderId).slice(0, 8)} por ${money(result.localTotal)}; cobro de $${Number(result.paymentAmount).toFixed(2)} USD.`;
    activePayPalInternalOrderId = null;
    activePayPalOrderId = null;
    paypalCaptureStarted = false;
    sessionStorage.removeItem(paypalOrderStorageKey);
  }
})();
