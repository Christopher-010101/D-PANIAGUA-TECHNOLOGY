(() => {
  const db = window.DP && window.DP.db;
  const $ = (selector, root) => (root || document).querySelector(selector);
  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
  const money = (value) => window.DP.money(Number(value) || 0);
  const toast = (message) => window.DP.toast(message);
  const statuses = { pending: "Pendiente", confirmed: "Confirmado", processing: "Preparando", shipped: "En camino", completed: "Entregado", cancelled: "Cancelado" };
  const payStatuses = { pending: "Pendiente", confirmed: "Confirmado", rejected: "Rechazado", refunded: "Reembolsado" };
  const methods = { cash_on_delivery: "Contra entrega", paypal: "PayPal", card: "Tarjeta", whatsapp: "WhatsApp" };
  function calculateOfferPricing(baseValue, discountValue) {
    const baseText = String(baseValue == null ? "" : baseValue).trim();
    const discountText = String(discountValue == null ? "" : discountValue).trim();
    const basePrice = Number(baseText);
    const discountPercent = discountText ? Number(discountText) : 0;
    if (!baseText || !Number.isFinite(basePrice) || basePrice < 0) {
      throw new RangeError("El precio base debe ser un número igual o mayor que cero.");
    }
    if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
      throw new RangeError("El descuento debe estar entre 0% y 100%.");
    }

    const baseCents = Math.round(basePrice * 100);
    const priceCents = Math.round(baseCents * (100 - discountPercent) / 100);
    const hasOffer = discountPercent > 0 && baseCents > 0 && priceCents < baseCents;
    return {
      price: priceCents / 100,
      compare_at_price: hasOffer ? baseCents / 100 : null,
      discount_percent: discountPercent,
      savings: hasOffer ? (baseCents - priceCents) / 100 : 0
    };
  }
  function getOfferFormValues(product) {
    const price = Number(product && product.price);
    const compareAtPrice = Number(product && product.compare_at_price);
    const hasOffer = Number.isFinite(compareAtPrice) && compareAtPrice > price;
    const basePrice = hasOffer ? compareAtPrice : price;
    const discountPercent = hasOffer && basePrice > 0
      ? Number(((basePrice - price) / basePrice * 100).toFixed(12))
      : 0;
    return { basePrice, discountPercent };
  }
  if (window.DP) window.DP.calculateOfferPricing = calculateOfferPricing;
  if (window.DP) window.DP.getOfferFormValues = getOfferFormValues;
  async function getEdgeFunctionErrorMessage(result) {
    const response = result && result.error && result.error.context;
    if (response && typeof response.clone === "function") {
      try {
        const body = await response.clone().json();
        const message = body && (body.error || body.message);
        if (typeof message === "string" && message.trim()) return message.trim();
      } catch (_) {}
      try {
        const text = await response.clone().text();
        if (text.trim()) return text.trim();
      } catch (_) {}
    }
    const backendMessage = result && result.data && result.data.error;
    if (typeof backendMessage === "string" && backendMessage.trim()) return backendMessage.trim();
    const fallback = result && result.error && result.error.message;
    const status = response && response.status;
    return status ? "HTTP " + status + ": " + (fallback || "La función respondió con un error.") : fallback || "La función respondió con un error.";
  }
  if (window.DP) window.DP.getEdgeFunctionErrorMessage = getEdgeFunctionErrorMessage;
  const statusBadge = (value, map) => '<span class="status-badge status-' + esc(value) + '">' + esc(map[value] || value || "—") + '</span>';
  const dateText = (value) => value ? new Date(value).toLocaleString("es-DO", { dateStyle: "medium", timeStyle: "short" }) : "—";
  const dateKey = (date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  async function allRows(build) {
    const rows = [];
    for (let start = 0; start < 100000; start += 1000) {
      const result = await build().range(start, start + 999);
      if (result.error) throw result.error;
      rows.push.apply(rows, result.data || []);
      if (!result.data || result.data.length < 1000) break;
    }
    return rows;
  }
  const productFromDb = (row) => window.DP.productFromDatabase(row);
  const addressFromDb = (value) => {
    const address = value || {};
    return {
      full_name: address.nombre_completo ?? address.full_name ?? "", phone: address.telefono ?? address.phone ?? "",
      email: address.correo ?? address.email ?? "", province: address.provincia ?? address.province ?? "",
      municipality: address.municipio ?? address.municipality ?? "", sector: address.sector ?? "",
      street: address.calle ?? address.street ?? "", house_number: address.numero_casa ?? address.house_number ?? "",
      reference: address.referencia ?? address.reference ?? "", instructions: address.instrucciones ?? address.instructions ?? "",
    };
  };
  const orderFromDb = (row) => ({ ...row, id: row.id_pedido, user_id: row.usuario_id, status: row.estado_pedido, payment_status: row.estado_pago, payment_method: row.metodo_pago, delivery_address: addressFromDb(row.direccion_entrega), inventory_released: row.inventario_repuesto, created_at: row.fecha_creacion });

  async function boot() {
    const notice = $("#adminNotice");
    if (!db) { if (notice) notice.textContent = "Conecta Supabase para acceder al panel."; return; }
    const auth = await db.auth.getUser();
    const user = auth.data && auth.data.user;
    if (auth.error || !user) { location.href = "../login.html?next=" + encodeURIComponent(location.pathname.replace(/^\//, "")); return; }
    const profileResult = await db.from("usuarios").select("id_rol,esta_activo").eq("id_usuario", user.id).single();
    let roleName = "";
    if (profileResult.data?.id_rol) {
      const roleResult = await db.from("roles").select("nombre_rol").eq("id_rol", profileResult.data.id_rol).single();
      roleName = roleResult.data?.nombre_rol || "";
    }
    if (profileResult.error || !profileResult.data || !["administrador", "empleado"].includes(roleName) || profileResult.data.esta_activo === false) {
      if (notice) notice.textContent = "Acceso denegado: se requiere una cuenta administradora activa.";
      return;
    }
    document.querySelectorAll("[data-admin-content]").forEach((node) => node.classList.remove("hidden"));
    if (notice) notice.classList.add("hidden");
    const page = document.body.dataset.adminPage;
    if (roleName === "empleado" && ["users"].includes(page)) {
      if (notice) { notice.classList.remove("hidden"); notice.textContent = "Esta sección requiere un rol de administrador."; }
      document.querySelectorAll("[data-admin-content]").forEach((node) => node.classList.add("hidden"));
      return;
    }
    const tasks = { dashboard: dashboardPage, products: productsPage, orders: ordersPage, users: usersPage, reviews: reviewsPage, bundles: bundlesPage, messages: messagesPage };
    if (tasks[page]) await tasks[page]();
  }

  async function dashboardPage() {
    const [orderRows, productRows, profileRows, bundleRows, reviews, detailRows, inventory, history] = await Promise.all([
      allRows(() => db.from("pedidos").select("id_pedido,usuario_id,total,estado_pedido,estado_pago,fecha_creacion").order("fecha_creacion", { ascending: false })),
      allRows(() => db.from("vista_productos_catalogo").select("*").order("fecha_creacion", { ascending: false })),
      allRows(() => db.from("usuarios").select("id_usuario,fecha_creacion").order("fecha_creacion", { ascending: false })),
      allRows(() => db.from("vista_paquetes_catalogo").select("id_paquete,estado_paquete")),
      db.from("resenas").select("id_resena", { count: "exact", head: true }),
      allRows(() => db.from("detalle_pedidos").select("id_pedido,id_producto,id_paquete,cantidad")),
      allRows(() => db.from("historial_inventario").select("id_movimiento,id_producto,existencia_anterior,existencia_resultante,fecha_movimiento,productos(nombre_producto)").order("fecha_movimiento", { ascending: false }).limit(6)),
      allRows(() => db.from("historial_pedidos").select("id_historial_pedido,id_pedido,tipo_cambio,fecha_cambio").order("fecha_cambio", { ascending: false }).limit(6))
    ]);
    if (reviews.error) throw reviews.error;
    const orders = orderRows.map(orderFromDb), products = productRows.map(productFromDb), profiles = profileRows;
    const bundles = bundleRows, activityOrders = orders.slice(0, 6), activityProducts = products.slice(0, 6), activityProfiles = profiles.slice(0, 6);
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startPreviousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const paid = orders.filter((o) => o.payment_status === "confirmed" && o.status !== "cancelled");
    const sum = (rows) => rows.reduce((n, o) => n + Number(o.total || 0), 0);
    $("#stat-sales").textContent = money(sum(paid));
    $("#stat-today").textContent = money(sum(paid.filter((o) => new Date(o.created_at) >= startToday)));
    $("#stat-month").textContent = money(sum(paid.filter((o) => new Date(o.created_at) >= startMonth)));
    $("#stat-orders").textContent = orders.length;
    $("#stat-pending").textContent = orders.filter((o) => o.status === "pending").length;
    $("#stat-completed").textContent = orders.filter((o) => o.status === "completed").length;
    $("#stat-products").textContent = products.length;
    $("#stat-low-stock").textContent = products.filter((p) => p.stock > 0 && p.stock <= 5).length;
    $("#stat-out-stock").textContent = products.filter((p) => p.stock <= 0).length;
    $("#stat-users").textContent = profiles.length;
    $("#stat-bundles").textContent = bundles.filter((b) => b.estado_paquete === "disponible").length;
    $("#stat-reviews").textContent = reviews.count == null ? "—" : reviews.count;
    const currentIncome = sum(paid.filter((o) => new Date(o.created_at) >= startMonth));
    const previousIncome = sum(paid.filter((o) => {
      const date = new Date(o.created_at);
      return date >= startPreviousMonth && date < startMonth;
    }));
    $("#incomeComparison").textContent = previousIncome
      ? "Mes actual: " + money(currentIncome) + " · " + ((currentIncome - previousIncome) / previousIncome >= 0 ? "+" : "") +
        (((currentIncome - previousIncome) / previousIncome) * 100).toFixed(1) + "% frente al mes anterior (" + money(previousIncome) + ")."
      : "Mes actual: " + money(currentIncome) + " · no hay ingresos confirmados el mes anterior para comparar.";

    const daily = [];
    for (let i = 6; i >= 0; i--) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = dateKey(day);
      daily.push({ label: day.toLocaleDateString("es-DO", { weekday: "short" }), value: sum(paid.filter((o) => dateKey(new Date(o.created_at)) === key)) });
    }
    renderBars($("#dailyChart"), daily);
    const monthly = [];
    for (let i = 5; i >= 0; i--) {
      const month = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthly.push({
        label: month.toLocaleDateString("es-DO", { month: "short" }),
        value: sum(paid.filter((o) => { const d = new Date(o.created_at); return d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth(); }))
      });
    }
    renderBars($("#monthlyChart"), monthly);

    const [namedProducts, namedBundles] = await Promise.all([
      allRows(() => db.from("vista_productos_catalogo").select("id_producto,nombre_producto,nombre_categoria")),
      allRows(() => db.from("vista_paquetes_catalogo").select("id_paquete,nombre_paquete,nombre_categoria"))
    ]);
    const productNames = new Map(namedProducts.map((p) => [p.id_producto, { name: p.nombre_producto, category: p.nombre_categoria }]));
    const bundleNames = new Map(namedBundles.map((b) => [b.id_paquete, { name: b.nombre_paquete, category: b.nombre_categoria }]));
    const orderById = new Map(orders.map((o) => [o.id, o]));
    const sold = new Map();
    const categorySales = new Map();
    detailRows.filter((it) => { const order = orderById.get(it.id_pedido); return order && order.status !== "cancelled" && order.payment_status === "confirmed"; }).forEach((it) => {
      const product = productNames.get(it.id_producto), bundle = bundleNames.get(it.id_paquete);
      const name = product?.name || bundle?.name || "Artículo";
      sold.set(name, (sold.get(name) || 0) + Number(it.quantity || 0));
      const category = product?.category || bundle?.category || "Sin categoría";
      categorySales.set(category, (categorySales.get(category) || 0) + Number(it.quantity || 0));
    });
    const top = Array.from(sold.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
    $("#topProducts").innerHTML = top.length ? top.map((x) => '<div class="admin-list-row"><span>' + esc(x[0]) + '</span><strong>' + x[1] + ' vendido(s)</strong></div>').join("") : '<p class="muted">Aún no hay ventas confirmadas.</p>';
    const topCategories = Array.from(categorySales.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
    $("#topCategories").innerHTML = topCategories.length ? topCategories.map((x) => '<div class="admin-list-row"><span>' + esc(x[0]) + '</span><strong>' + x[1] + ' unidad(es)</strong></div>').join("") : '<p class="muted">Aún no hay ventas confirmadas.</p>';

    const events = [];
    activityOrders.forEach((x) => events.push({ at: x.created_at, text: "Pedido " + x.id.slice(0, 8) + " · " + (statuses[x.status] || x.status) }));
    activityProfiles.forEach((x) => events.push({ at: x.fecha_creacion, text: "Nueva cuenta registrada" }));
    activityProducts.forEach((x) => events.push({ at: x.created_at, text: "Producto agregado · " + x.name }));
    inventory.forEach((x) => events.push({ at: x.fecha_movimiento, text: "Inventario · " + (x.productos && x.productos.nombre_producto || "Producto") + " (" + x.existencia_anterior + " → " + x.existencia_resultante + ")" }));
    history.forEach((x) => events.push({ at: x.fecha_cambio, text: "Cambio administrativo · pedido " + x.id_pedido.slice(0, 8) }));
    events.sort((a, b) => new Date(b.at) - new Date(a.at));
    $("#recentActivity").innerHTML = events.length ? events.slice(0, 12).map((x) => '<div class="admin-list-row"><span>' + esc(x.text) + '</span><time>' + esc(dateText(x.at)) + '</time></div>').join("") : '<p class="muted">No hay actividad registrada.</p>';
  }

  function renderBars(host, points) {
    const max = Math.max(1, ...points.map((x) => x.value));
    host.innerHTML = points.map((x) => '<div class="chart-bar-wrap"><div class="chart-bar-value">' + esc(money(x.value)) + '</div><div class="chart-bar" style="height:' + (x.value ? Math.max(7, x.value / max * 100) : 2) + '%" title="' + esc(money(x.value)) + '"></div><span>' + esc(x.label) + '</span></div>').join("");
  }

  async function productsPage() {
    const host = $("#adminTable"), categorySelect = $("#productCategory"), editForm = $("#productEditForm"), dialog = $("#productEditor");
    const inventoryDialog = $("#inventoryEditor"), inventoryForm = $("#inventoryForm");
    const brandSelects = Array.from(document.querySelectorAll("[data-brand-select]"));
    const categoryResult = await db.from("categorias").select("id_categoria,nombre_categoria").order("nombre_categoria");
    if (categoryResult.error) throw categoryResult.error;
    const categories = (categoryResult.data || []).map((c) => ({ id: c.id_categoria, name: c.nombre_categoria }));
    const categoryOptions = '<option value="">Selecciona categoría</option>' + categories.map((c) => '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>').join("");
    categorySelect.innerHTML = categoryOptions;
    editForm.elements.category_id.innerHTML = categoryOptions;
    let brands = [];
    async function loadBrands() {
      const result = await db.from("marcas").select("id_marca,nombre_marca").order("nombre_marca");
      if (result.error) throw result.error;
      brands = (result.data || []).map((b) => ({ id: b.id_marca, name: b.nombre_marca }));
      const options = '<option value="">Sin marca</option>' + brands.map((b) => '<option value="' + esc(b.id) + '">' + esc(b.name) + '</option>').join("") + '<option value="__new">＋ Añadir marca…</option>';
      brandSelects.forEach((select) => { const selected = select.value; select.innerHTML = options; select.value = selected; });
    }
    await loadBrands();
    brandSelects.forEach((select) => select.addEventListener("change", async () => {
      if (select.value !== "__new") return;
      const name = prompt("Nombre de la nueva marca:");
      if (!name || !name.trim()) { select.value = ""; return; }
      const created = await db.from("marcas").insert({ nombre_marca: name.trim() }).select("id_marca").single();
      if (created.error) { select.value = ""; toast("No se pudo crear la marca: " + created.error.message); return; }
      await loadBrands(); select.value = created.data.id_marca;
    }));
    const create = $("#productCreate");
    function updateOfferPreview(form) {
      const preview = form.querySelector("[data-offer-preview]");
      if (!preview) return;
      try {
        const offer = calculateOfferPricing(form.elements.base_price.value, form.elements.discount_percent.value);
        preview.textContent = offer.discount_percent > 0 && offer.compare_at_price !== null
          ? "Precio de oferta: " + money(offer.price) + " · Precio base: " + money(offer.compare_at_price) + " · Ahorras " + money(offer.savings) + " (" + offer.discount_percent + "%)"
          : "Precio final: " + money(offer.price) + " · Sin descuento";
      } catch (error) {
        preview.textContent = error.message;
      }
    }
    [create, editForm].forEach((form) => {
      form.elements.base_price.addEventListener("input", () => updateOfferPreview(form));
      form.elements.discount_percent.addEventListener("input", () => updateOfferPreview(form));
      updateOfferPreview(form);
    });
    async function load() {
      const productRows = await allRows(() => db.from("vista_productos_catalogo").select("*").order("fecha_creacion", { ascending: false }));
      const products = productRows.map(productFromDb);
      const query = ($("#productSearch").value || "").trim().toLowerCase();
      const shown = products.filter((p) => (p.name + " " + (p.brand || "")).toLowerCase().includes(query));
      host.innerHTML = shown.length ? '<div class="table-wrap"><table class="admin-table"><thead><tr><th>Producto</th><th>Categoría</th><th>Precio</th><th>Inventario</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>' + shown.map((p) => {
        const category = categories.find((c) => c.id === p.category_id);
        const stockStatus = p.stock === 0
          ? '<span class="status-badge status-cancelled">Agotado</span>'
          : p.stock <= 5
            ? '<span class="status-badge status-pending">Bajo</span>'
            : "";
        const publicationStatus = statusBadge(
          p.status || (p.is_published ? "active" : "inactive"),
          { active: p.is_published ? "Publicado" : "No publicado", inactive: "Inactivo", archived: "Archivado" }
        );

        return `
          <tr>
            <td>
              <div class="table-product">
                <img src="${esc(p.image_url || "")}" alt="">
                <span>
                  <strong>${esc(p.name)}</strong>
                  <small>${esc(p.brand || "Sin marca")}</small>
                </span>
              </div>
            </td>
            <td>${esc(category && category.name || "—")}</td>
            <td>
              ${money(p.price)}
              ${p.compare_at_price ? `<small class="muted table-sub">${money(p.compare_at_price)}</small>` : ""}
            </td>
            <td>${p.stock} ${stockStatus}</td>
            <td>${publicationStatus}</td>
            <td>
              <div class="table-actions">
                <button class="btn-outline btn-small" data-edit="${esc(p.id)}">Editar</button>
                <button class="btn-outline btn-small" data-inventory="${esc(p.id)}">Inventario</button>
                <button class="btn-outline btn-small danger" data-delete="${esc(p.id)}">Eliminar</button>
              </div>
            </td>
          </tr>
        `;
      }).join("") + '</tbody></table></div>' : '<div class="empty">No hay productos que coincidan con la búsqueda.</div>';
      host.querySelectorAll("[data-edit]").forEach((button) => button.addEventListener("click", () => {
        const p = products.find((x) => x.id === button.dataset.edit);
        editForm.reset();
        editForm.elements.id.value = p.id;
        ["name", "brand_id", "category_id", "image_url", "offer_label", "description", "status"].forEach((key) => { editForm.elements[key].value = p[key] == null ? "" : p[key]; });
        const offerFields = getOfferFormValues(p);
        editForm.elements.base_price.value = offerFields.basePrice;
        editForm.elements.discount_percent.value = offerFields.discountPercent;
        editForm.elements.features_text.value = (p.features || []).join("\n");
        editForm.elements.is_published.checked = !!p.is_published;
        updateOfferPreview(editForm);
        dialog.showModal();
      }));
      host.querySelectorAll("[data-delete]").forEach((button) => button.addEventListener("click", async () => {
        const p = products.find((x) => x.id === button.dataset.delete);
        if (!confirm('¿Eliminar "' + p.name + '"? Si ya aparece en pedidos, la base de datos lo conservará para proteger el historial.')) return;
        const result = await db.from("productos").delete().eq("id_producto", p.id);
        if (result.error) { toast("No se pudo eliminar: " + result.error.message); return; }
        toast("Producto eliminado."); await load();
      }));
      host.querySelectorAll("[data-inventory]").forEach((button) => button.addEventListener("click", () => {
        const product = products.find((item) => item.id === button.dataset.inventory);
        if (!product) return;
        inventoryForm.reset();
        inventoryForm.elements.product_id.value = product.id;
        $("#inventoryProductName").textContent = product.name;
        $("#inventoryCurrent").textContent = String(product.stock);
        inventoryDialog.showModal();
      }));
    }
    const productPayload = (form) => {
      const fd = new FormData(form);
      const offer = calculateOfferPricing(fd.get("base_price"), fd.get("discount_percent"));
      const url = String(fd.get("image_url") || "").trim();
      try { if (new URL(url).protocol !== "https:") throw new Error(); } catch (_) { throw new Error("Usa una URL segura de imagen que comience por https://."); }
      const payload = {
        nombre_producto: String(fd.get("name") || "").trim(), id_marca: String(fd.get("brand_id") || "") || null,
        id_categoria: String(fd.get("category_id") || ""), precio: offer.price,
        precio_referencia: offer.compare_at_price, imagen_principal: url, etiqueta_oferta: String(fd.get("offer_label") || "").trim() || null,
        descripcion: String(fd.get("description") || "").trim(),
        caracteristicas: String(fd.get("features_text") || "").split(/\n|,/).map((x) => x.trim()).filter(Boolean),
        estado_producto: String(fd.get("status") || "active"), esta_publicado: fd.get("is_published") === "on"
      };
      if (!payload.nombre_producto || !payload.id_categoria || !payload.descripcion || !Number.isFinite(payload.precio) || payload.precio < 0 ||
        (payload.precio_referencia != null && payload.precio_referencia < payload.precio)) {
        throw new Error("Revisa nombre, categoría, descripción y precios.");
      }
      return payload;
    };
    create.addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        const button = create.querySelector('[type="submit"]'); button.disabled = true;
        const result = await db.from("productos").insert(productPayload(create));
        button.disabled = false;
        if (result.error) throw result.error;
        create.reset(); create.elements.is_published.checked = true; create.elements.status.value = "active"; updateOfferPreview(create);
        toast("Producto creado con existencia inicial en cero. Registra entradas desde Inventario."); await load();
      } catch (error) { toast("No se pudo guardar: " + error.message); }
    });
    editForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        const payload = productPayload(editForm), id = editForm.elements.id.value;
        const result = await db.from("productos").update(Object.assign(payload, { fecha_actualizacion: new Date().toISOString() })).eq("id_producto", id);
        if (result.error) throw result.error;
        dialog.close(); toast("Producto actualizado."); await load();
      } catch (error) { toast("No se pudo guardar: " + error.message); }
    });
    dialog.querySelectorAll("[data-close-dialog]").forEach((button) => button.addEventListener("click", () => dialog.close()));
    inventoryDialog.querySelectorAll("[data-close-inventory]").forEach((button) => button.addEventListener("click", () => inventoryDialog.close()));
    inventoryForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = inventoryForm.querySelector('[type="submit"]');
      button.disabled = true;
      const result = await db.rpc("registrar_movimiento_inventario", {
        p_id_producto: inventoryForm.elements.product_id.value,
        p_tipo_movimiento: inventoryForm.elements.tipo_movimiento.value,
        p_cantidad: Number(inventoryForm.elements.cantidad.value),
        p_motivo_movimiento: inventoryForm.elements.motivo_movimiento.value.trim(),
      });
      button.disabled = false;
      if (result.error) { toast("No se pudo registrar el movimiento: " + result.error.message); return; }
      inventoryDialog.close();
      toast("Movimiento guardado. Existencia actual: " + result.data + ".");
      await load();
    });
    $("#productSearch").addEventListener("input", load);
    await load();
  }

  async function ordersPage() {
    const host = $("#adminTable"), dialog = $("#orderEditor");
    let orders = [], items = [], selectable = [];
    async function load() {
      const [orderRows, detailRows] = await Promise.all([
        allRows(() => db.from("pedidos").select("*").order("fecha_creacion", { ascending: false })),
        allRows(() => db.from("detalle_pedidos").select("id_detalle_pedido,id_pedido,id_producto,id_paquete,cantidad,precio_unitario"))
      ]);
      orders = orderRows.map(orderFromDb);
      const [productNames, bundleNames] = await Promise.all([
        allRows(() => db.from("vista_productos_catalogo").select("id_producto,nombre_producto")),
        allRows(() => db.from("vista_paquetes_catalogo").select("id_paquete,nombre_paquete"))
      ]);
      const namesByProduct = new Map(productNames.map((p) => [p.id_producto, p.nombre_producto]));
      const namesByBundle = new Map(bundleNames.map((b) => [b.id_paquete, b.nombre_paquete]));
      items = detailRows.map((row) => ({
        id: row.id_detalle_pedido, order_id: row.id_pedido, product_id: row.id_producto, bundle_id: row.id_paquete,
        quantity: row.cantidad, unit_price: row.precio_unitario,
        products: row.id_producto ? { name: namesByProduct.get(row.id_producto) } : null,
        bundles: row.id_paquete ? { name: namesByBundle.get(row.id_paquete) } : null,
      }));
      const userResult = await db.functions.invoke("admin-users", { body: { action: "list" } });
      const users = userResult.error ? [] : (userResult.data && userResult.data.users || []);
      const userMap = new Map(users.map((u) => [u.id, u]));
      const productResult = await allRows(() => db.from("vista_productos_catalogo").select("*").order("nombre_producto"));
      const bundleResult = await allRows(() => db.from("vista_paquetes_catalogo").select("*").order("nombre_paquete"));
      selectable = productResult.map(productFromDb).filter((p) => p.is_published && p.status === "active").map((p) => ({ key: "p:" + p.id, label: p.name, price: p.price }))
        .concat(bundleResult.filter((b) => b.estado_paquete === "disponible").map((b) => ({ key: "b:" + b.id_paquete, label: b.nombre_paquete + " (combo)", price: b.precio })));
      render(userMap);
    }
    function render(userMap) {
      const search = ($("#orderSearch").value || "").trim().toLowerCase();
      const state = $("#orderStatusFilter").value, paymentState = $("#paymentStatusFilter").value;
      const from = $("#orderFrom").value ? new Date($("#orderFrom").value + "T00:00:00").getTime() : -Infinity;
      const to = $("#orderTo").value ? new Date($("#orderTo").value + "T23:59:59").getTime() : Infinity;
      const shown = orders.filter((o) => {
        const user = userMap.get(o.user_id) || {};
        const address = o.delivery_address || {};
        const query = [o.id, address.full_name, address.phone, user.full_name, user.phone, user.email].join(" ").toLowerCase();
        const time = new Date(o.created_at).getTime();
        return (!search || query.includes(search)) && (!state || o.status === state) && (!paymentState || o.payment_status === paymentState) && time >= from && time <= to;
      });
      host.innerHTML = shown.length ? `
        <div class="table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Pedido / fecha</th>
                <th>Cliente / teléfono</th>
                <th>Productos</th>
                <th>Dirección de entrega</th>
                <th>Total</th>
                <th>Pago</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${shown.map((o) => {
        const u = userMap.get(o.user_id) || {};
        const address = o.delivery_address || {};
        const lines = items.filter((x) => x.order_id === o.id);
        const purchasedItems = lines.map((item) => {
          const name = item.products?.name || item.bundles?.name || "Artículo";
          return `${esc(name)} × ${item.quantity}`;
        }).join("<br>");
        const deliveryAddress = [
          address.street,
          address.house_number,
          address.sector,
          address.municipality,
          address.province
        ].filter(Boolean).join(", ");

        return `
          <tr>
            <td>
              <strong>#${esc(o.id.slice(0, 8))}</strong>
              <small class="table-sub">${esc(dateText(o.created_at))}</small>
            </td>
            <td>
              ${esc(address.full_name || u.full_name || "Cliente")}
              <small class="table-sub">${esc(address.phone || u.phone || u.email || "Sin teléfono")}</small>
            </td>
            <td>${purchasedItems}</td>
            <td>
              ${esc(deliveryAddress || "Sin dirección")}
              ${address.reference ? `<small class="table-sub">Ref.: ${esc(address.reference)}</small>` : ""}
            </td>
            <td>${money(o.total)}</td>
            <td>
              ${statusBadge(o.payment_status || "pending", payStatuses)}
              <small class="table-sub">${esc(methods[o.payment_method] || "—")}</small>
            </td>
            <td>${statusBadge(o.status, statuses)}</td>
            <td>
              <div class="table-actions">
                <button class="btn-outline btn-small" data-order="${esc(o.id)}">Ver / editar</button>
                <button class="btn-outline btn-small danger" data-delete-order="${esc(o.id)}" ${["pending", "cancelled"].includes(o.status) && !["confirmed", "refunded"].includes(o.payment_status) ? "" : 'disabled title="Solo se pueden eliminar pedidos pendientes o cancelados sin pago confirmado ni reembolsado."'}>Eliminar</button>
              </div>
            </td>
          </tr>
        `;
              }).join("")}
            </tbody>
          </table>
        </div>
      ` : '<div class="empty">No hay pedidos para esos filtros.</div>';
      host.querySelectorAll("[data-order]").forEach((button) => button.addEventListener("click", () => openOrder(orders.find((o) => o.id === button.dataset.order))));
      host.querySelectorAll("[data-delete-order]").forEach((button) => button.addEventListener("click", async () => {
        const order = orders.find((o) => o.id === button.dataset.deleteOrder);
        if (!order || !["pending", "cancelled"].includes(order.status) || ["confirmed", "refunded"].includes(order.payment_status)) return;
        if (!confirm("¿Eliminar el pedido #" + order.id.slice(0, 8) + "? Se eliminarán sus artículos y su historial. Si aún tenía inventario reservado, se devolverá. Esta acción no se puede deshacer.")) return;
        button.disabled = true;
        const deleted = await db.rpc("admin_delete_order", { p_order_id: order.id });
        if (deleted.error) {
          button.disabled = false;
          toast("No se pudo eliminar el pedido: " + deleted.error.message);
          return;
        }
        toast("Pedido eliminado y existencias devueltas si correspondía.");
        await load();
      }));
    }
    async function openOrder(order) {
      const currentItems = items.filter((x) => x.order_id === order.id);
      const address = order.delivery_address || {};
      const itemControls = currentItems.map((it) => {
        const key = it.product_id ? "p:" + it.product_id : "b:" + it.bundle_id;
        return itemRow(key, it.quantity, order.status === "pending" && !order.inventory_released);
      }).join("");
      const canEditItems = order.status === "pending" && !order.inventory_released;
      dialog.innerHTML = `
        <form id="orderEditForm">
          <div class="admin-dialog-head">
            <div>
              <span class="eyebrow">Pedido #${esc(order.id.slice(0, 8))}</span>
              <h2>Detalle del pedido</h2>
            </div>
            <button type="button" class="icon-btn" data-close>×</button>
          </div>
          <p class="muted">Creado ${esc(dateText(order.created_at))} · Total actual ${money(order.total)}</p>
          <div class="admin-form-grid">
            ${selectField("Estado del pedido", "status", Object.entries(statuses), order.status)}
            ${selectField("Estado del pago", "payment_status", Object.entries(payStatuses), order.payment_status || "pending")}
            ${selectField("Método de pago", "payment_method", Object.entries(methods), order.payment_method || "cash_on_delivery")}
            <label class="field">
              <span>Nombre completo</span>
              <input name="full_name" required value="${esc(address.full_name || "")}">
            </label>
            <label class="field">
              <span>Teléfono</span>
              <input name="phone" required value="${esc(address.phone || "")}">
            </label>
            <label class="field">
              <span>Correo</span>
              <input name="email" type="email" required value="${esc(address.email || "")}">
            </label>
            <label class="field">
              <span>Provincia</span>
              <input name="province" required value="${esc(address.province || "")}">
            </label>
            <label class="field">
              <span>Municipio</span>
              <input name="municipality" required value="${esc(address.municipality || "")}">
            </label>
            <label class="field">
              <span>Sector</span>
              <input name="sector" required value="${esc(address.sector || "")}">
            </label>
            <label class="field">
              <span>Calle</span>
              <input name="street" required value="${esc(address.street || "")}">
            </label>
            <label class="field">
              <span>Casa / apartamento</span>
              <input name="house_number" required value="${esc(address.house_number || "")}">
            </label>
            <label class="field">
              <span>Referencia</span>
              <input name="reference" required value="${esc(address.reference || "")}">
            </label>
            <label class="field field-wide">
              <span>Instrucciones</span>
              <textarea name="instructions" rows="2">${esc(address.instructions || "")}</textarea>
            </label>
            <div class="field field-wide">
              <div class="admin-section-head">
                <span class="field-label">Productos y cantidades</span>
                <button type="button" class="btn-outline btn-small" id="addOrderLine" ${canEditItems ? "" : "disabled"}>
                  ＋ Añadir
                </button>
              </div>
              <div id="orderLines">${itemControls}</div>
              <p class="small muted">Solo se pueden cambiar mientras el pedido está pendiente y mantiene el inventario reservado.</p>
            </div>
            <div class="field field-wide">
              <h3>Historial de cambios</h3>
              <div id="orderHistory" class="admin-list">Cargando historial…</div>
            </div>
            <div class="field-wide dialog-actions">
              <button type="button" class="btn-outline" data-close>Volver</button>
              <button type="submit" class="primary">Guardar cambios</button>
            </div>
          </div>
        </form>
      `;
      dialog.showModal();
      dialog.querySelectorAll("[data-close]").forEach((b) => b.onclick = () => dialog.close());
      const lines = $("#orderLines", dialog);
      const changed = () => { lines.dataset.changed = "true"; };
      lines.querySelectorAll("select,input").forEach((n) => n.addEventListener("change", changed));
      $("#addOrderLine", dialog).addEventListener("click", () => { lines.insertAdjacentHTML("beforeend", itemRow("", 1, true)); lines.lastElementChild.querySelectorAll("select,input,button").forEach((n) => n.addEventListener(n.tagName === "BUTTON" ? "click" : "change", n.tagName === "BUTTON" ? () => { n.closest(".order-line-row").remove(); changed(); } : changed)); changed(); });
      lines.querySelectorAll("[data-remove-line]").forEach((b) => b.addEventListener("click", () => { b.closest(".order-line-row").remove(); changed(); }));
      const history = await db.from("historial_pedidos").select("tipo_cambio,cambios,fecha_cambio,usuario_id").eq("id_pedido", order.id).order("fecha_cambio", { ascending: false });
      $("#orderHistory", dialog).innerHTML = history.error ? '<span class="muted">No se pudo consultar el historial.</span>' :
        (history.data || []).length ? history.data.map((h) => {
          return '<div class="admin-list-row"><span>' + esc(h.tipo_cambio.replace("_", " ")) + ' · ' + esc(h.usuario_id ? h.usuario_id.slice(0, 8) : "Sistema") + '<small class="table-sub">' + esc(JSON.stringify(h.cambios)) + '</small></span><time>' + esc(dateText(h.fecha_cambio)) + '</time></div>';
        }).join("") : '<span class="muted">Sin cambios registrados.</span>';
      $("#orderEditForm", dialog).addEventListener("submit", async (event) => {
        event.preventDefault();
        const form = event.currentTarget, fd = new FormData(form), addressFields = {
          full_name: "nombre_completo", phone: "telefono", email: "correo", province: "provincia", municipality: "municipio",
          sector: "sector", street: "calle", house_number: "numero_casa", reference: "referencia", instructions: "instrucciones"
        };
        const addressValue = {}; Object.entries(addressFields).forEach(([formKey, dbKey]) => { addressValue[dbKey] = String(fd.get(formKey) || "").trim(); });
        if (Object.values(addressValue).slice(0, 9).some((value) => !value)) { toast("Completa todos los campos obligatorios de la dirección."); return; }
        const args = { p_order_id: order.id, p_status: fd.get("status"), p_delivery_address: addressValue, p_payment_method: fd.get("payment_method"), p_payment_status: fd.get("payment_status"), p_items: null };
        if (lines.dataset.changed === "true") {
          args.p_items = Array.from(lines.querySelectorAll(".order-line-row")).map((row) => {
            const value = row.querySelector("[data-line-product]").value.split(":");
            return { product_id: value[0] === "p" ? value[1] : null, bundle_id: value[0] === "b" ? value[1] : null, quantity: Number(row.querySelector("[data-line-quantity]").value) };
          });
          if (!args.p_items.length || args.p_items.some((x) => (!x.product_id && !x.bundle_id) || !Number.isInteger(x.quantity) || x.quantity < 1)) { toast("Revisa productos y cantidades del pedido."); return; }
        }
        if (args.p_status === "cancelled" && !confirm("¿Cancelar el pedido? El inventario reservado se devolverá una sola vez.")) return;
        const button = form.querySelector('[type="submit"]'); button.disabled = true;
        const result = await db.rpc("admin_update_order", args); button.disabled = false;
        if (result.error) { toast("No se guardaron los cambios: " + result.error.message); return; }
        dialog.close(); toast("Pedido actualizado y cambio registrado."); await load();
      });
    }
    function selectField(label, name, options, selected) {
      return '<label class="field"><span>' + esc(label) + '</span><select name="' + name + '">' + options.map((o) => '<option value="' + esc(o[0]) + '" ' + (o[0] === selected ? "selected" : "") + '>' + esc(o[1]) + '</option>').join("") + '</select></label>';
    }
    function itemRow(key, quantity, enabled) {
      return '<div class="order-line-row"><select data-line-product ' + (enabled ? "" : "disabled") + '><option value="">Selecciona artículo</option>' + selectable.map((x) => '<option value="' + esc(x.key) + '" ' + (x.key === key ? "selected" : "") + '>' + esc(x.label) + ' · ' + money(x.price) + '</option>').join("") + '</select><input data-line-quantity type="number" min="1" step="1" value="' + Number(quantity || 1) + '" ' + (enabled ? "" : "disabled") + '><button type="button" class="btn-outline btn-small danger" data-remove-line ' + (enabled ? "" : "disabled") + '>Quitar</button></div>';
    }
    ["orderSearch", "orderFrom", "orderTo", "orderStatusFilter", "paymentStatusFilter"].forEach((id) => $("#" + id).addEventListener(id === "orderSearch" ? "input" : "change", () => load().catch((e) => toast("No se pudo actualizar la tabla: " + e.message))));
    await load();
  }

  async function usersPage() {
    const host = $("#adminTable"), dialog = $("#userEditor");
    const result = await db.functions.invoke("admin-users", { body: { action: "list" } });
    if (result.error || !result.data || result.data.error) {
      const errorMessage = await getEdgeFunctionErrorMessage(result);
      host.innerHTML = '<div class="notice">No se pudieron cargar las cuentas de Auth. Respuesta de <code>admin-users</code>: ' + esc(errorMessage) + '</div>';
      return;
    }
    const users = result.data.users || [];
    function render() {
      const q = ($("#userSearch").value || "").trim().toLowerCase(), role = $("#userRoleFilter").value, active = $("#userStateFilter").value;
      const shown = users.filter((u) => (!q || [u.full_name, u.email, u.phone].join(" ").toLowerCase().includes(q)) && (!role || u.role === role) && (!active || String(u.is_active) === active));
      host.innerHTML = shown.length ? `
        <div class="table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Teléfono</th>
                <th>Registro</th>
                <th>Pedidos</th>
                <th>Compras confirmadas</th>
                <th>Estado / rol</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${shown.map((user) => `
                <tr>
                  <td>
                    <strong>${esc(user.full_name || "Sin nombre")}</strong>
                    <small class="table-sub">${esc(user.email)}</small>
                  </td>
                  <td>${esc(user.phone || "—")}</td>
                  <td>${esc(dateText(user.created_at))}</td>
                  <td>${Number(user.order_count || 0)}</td>
                  <td>${money(user.purchase_total)}</td>
                  <td>
                    ${statusBadge(user.is_active ? "active" : "inactive", { active: "Activo", inactive: "Desactivado" })}
                    <small class="table-sub">${user.role === "administrador" ? "Administrador" : user.role === "empleado" ? "Empleado" : "Cliente"}</small>
                  </td>
                  <td><button class="btn-outline btn-small" data-user="${esc(user.id)}">Ver / editar</button></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      ` : '<div class="empty">No hay usuarios para esos filtros.</div>';
      host.querySelectorAll("[data-user]").forEach((b) => b.onclick = () => editUser(users.find((u) => u.id === b.dataset.user)));
    }
    function editUser(user) {
      dialog.innerHTML = `
        <form id="userEditForm">
          <div class="admin-dialog-head">
            <div>
              <span class="eyebrow">Cuenta</span>
              <h2>Editar usuario</h2>
            </div>
            <button type="button" class="icon-btn" data-close>×</button>
          </div>
          <p class="muted">${esc(user.email)}</p>
          <div class="admin-form-grid">
            <label class="field field-wide">
              <span>Nombre completo</span>
              <input name="full_name" required maxlength="120" value="${esc(user.full_name)}">
            </label>
            <label class="field">
              <span>Teléfono</span>
              <input name="phone" maxlength="40" value="${esc(user.phone)}">
            </label>
            <label class="field">
              <span>Rol</span>
              <select name="role">
                <option value="cliente" ${user.role === "cliente" ? "selected" : ""}>Cliente</option>
                <option value="empleado" ${user.role === "empleado" ? "selected" : ""}>Empleado</option>
                <option value="administrador" ${user.role === "administrador" ? "selected" : ""}>Administrador</option>
              </select>
            </label>
            <label class="check-field">
              <input type="checkbox" name="is_active" ${user.is_active ? "checked" : ""}>
              Cuenta activa
            </label>
            <p class="field-wide small muted">Las contraseñas nunca se leen ni se modifican desde este panel.</p>
            <div class="field-wide dialog-actions">
              <button type="button" class="btn-outline" data-close>Cancelar</button>
              <button type="submit" class="primary">Guardar</button>
            </div>
          </div>
        </form>
      `;
      dialog.showModal();
      dialog.querySelectorAll("[data-close]").forEach((b) => b.onclick = () => dialog.close());
      const historySection = document.createElement("section");
      historySection.className = "field-wide";
      historySection.innerHTML = '<h3>Historial de compras</h3><div id="userOrders" class="admin-list">Cargando pedidos…</div>';
      $("#userEditForm", dialog).querySelector(".admin-form-grid").append(historySection);
      db.from("pedidos").select("id_pedido,fecha_creacion,total,estado_pedido,estado_pago").eq("usuario_id", user.id).order("fecha_creacion", { ascending: false }).then((orderResult) => {
        const list = $("#userOrders", dialog);
        if (orderResult.error) { list.textContent = "No se pudo consultar el historial de compras."; return; }
        list.innerHTML = (orderResult.data || []).length ? orderResult.data.map((order) => `
          <div class="admin-list-row">
            <span>
              Pedido #${esc(order.id_pedido.slice(0, 8))} · ${esc(statuses[order.estado_pedido] || order.estado_pedido)}
              <small class="table-sub">Pago: ${esc(payStatuses[order.estado_pago] || "Pendiente")}</small>
            </span>
            <time>${esc(dateText(order.fecha_creacion))}<br>${esc(money(order.total))}</time>
          </div>
        `).join("") : '<span class="muted">Este usuario aún no tiene pedidos.</span>';
      });
      $("#userEditForm", dialog).onsubmit = async (event) => {
        event.preventDefault();
        const fd = new FormData(event.currentTarget);
        const updated = await db.functions.invoke("admin-users", { body: { action: "update", userId: user.id, fullName: fd.get("full_name"), phone: fd.get("phone"), role: fd.get("role"), isActive: fd.get("is_active") === "on" } });
        if (updated.error || updated.data && updated.data.error) { toast("No se pudo actualizar: " + (updated.data && updated.data.error || updated.error && updated.error.message)); return; }
        toast("Usuario actualizado."); dialog.close(); location.reload();
      };
    }
    ["userSearch", "userRoleFilter", "userStateFilter"].forEach((id) => $("#" + id).addEventListener(id === "userSearch" ? "input" : "change", render));
    await render();
  }

  async function bundlesPage() {
    const form = $("#bundleForm"), host = $("#adminTable"), itemHost = $("#bundleItemsEditor");
    const categoryResult = await db.from("categorias").select("id_categoria,nombre_categoria").order("nombre_categoria");
    if (categoryResult.error) throw categoryResult.error;
    form.elements.category_id.innerHTML = '<option value="">Selecciona categoría</option>' + (categoryResult.data || []).map((item) =>
      '<option value="' + esc(item.id_categoria) + '">' + esc(item.nombre_categoria) + '</option>').join("");
    const productRows = await allRows(() => db.from("vista_productos_catalogo").select("*").order("nombre_producto"));
    const allProducts = productRows.map(productFromDb);
    const products = allProducts.filter((item) => item.is_published && item.status === "active");
    let bundles = [];
    function itemEditorRow(productId, quantity) {
      const options = products.map((product) =>
        '<option value="' + esc(product.id) + '" ' + (product.id === productId ? "selected" : "") + '>' +
        esc(product.name) + ' · ' + money(product.price) + ' · existencia ' + product.stock + '</option>'
      ).join("");
      return '<div class="bundle-item-row"><select data-bundle-product required><option value="">Producto</option>' + options +
        '</select><input data-bundle-quantity type="number" min="1" step="1" value="' + Number(quantity || 1) +
        '" required><button type="button" class="btn-outline btn-small danger" data-remove-bundle-item>Quitar</button></div>';
    }
    function addItem(productId, quantity) {
      itemHost.insertAdjacentHTML("beforeend", itemEditorRow(productId || "", quantity || 1));
      itemHost.lastElementChild.querySelector("[data-remove-bundle-item]").onclick = (event) => event.currentTarget.closest(".bundle-item-row").remove();
    }
    function resetForm() {
      form.reset(); form.elements.id.value = ""; form.elements.status.value = "no_disponible";
      itemHost.innerHTML = ""; $("#bundleFormTitle").textContent = "Crear combo"; addItem();
    }
    async function load() {
      const [packageRows, detailRows] = await Promise.all([
        allRows(() => db.from("vista_paquetes_catalogo").select("*").order("fecha_creacion", { ascending: false })),
        allRows(() => db.from("detalle_paquetes").select("id_paquete,id_producto,cantidad"))
      ]);
      const productsById = new Map(allProducts.map((product) => [product.id, product]));
      const details = new Map();
      detailRows.forEach((item) => {
        if (!details.has(item.id_paquete)) details.set(item.id_paquete, []);
        details.get(item.id_paquete).push({
          product_id: item.id_producto, quantity: Number(item.cantidad), products: productsById.get(item.id_producto) || null
        });
      });
      bundles = packageRows.map((item) => ({
        id: item.id_paquete, name: item.nombre_paquete, description: item.descripcion, category: item.nombre_categoria,
        category_id: item.id_categoria, price: Number(item.precio), image_url: item.imagen_principal,
        starts_at: item.fecha_inicio, ends_at: item.fecha_fin, status: item.estado_paquete,
        available: Number(item.unidades_disponibles), bundle_items: details.get(item.id_paquete) || []
      }));
      const query = ($("#bundleSearch").value || "").trim().toLowerCase();
      const shown = bundles.filter((bundle) => bundle.name.toLowerCase().includes(query));
      host.innerHTML = shown.length ? '<div class="table-wrap"><table class="admin-table"><thead><tr><th>Combo</th><th>Incluye</th><th>Precio original</th><th>Precio combo</th><th>Ahorro</th><th>Disponibilidad</th><th></th></tr></thead><tbody>' +
        shown.map((bundle) => {
          const original = bundle.bundle_items.reduce((sum, item) => sum +
            Number(item.products && (item.products.compare_at_price || item.products.price) || 0) * item.quantity, 0);
          const saving = Math.max(0, original - bundle.price);
          const included = bundle.bundle_items.map((item) => esc(item.products?.name || "Producto") + " × " + item.quantity).join("<br>");
          const state = bundle.status === "disponible" && bundle.available > 0 ? "Disponible" :
            bundle.status === "descontinuado" ? "Descontinuado" : "No disponible";
          return '<tr><td><strong>' + esc(bundle.name) + '</strong><small class="table-sub">' + esc(bundle.category) +
            '</small></td><td>' + included + '</td><td>' + money(original) + '</td><td>' + money(bundle.price) +
            '</td><td>' + money(saving) + (original > 0 ? '<small class="table-sub">' + Math.round(saving / original * 100) + '%</small>' : '') +
            '</td><td>' + bundle.available + ' · ' + state + '</td><td><div class="table-actions">' +
            '<button class="btn-outline btn-small" data-edit-bundle="' + esc(bundle.id) + '">Editar</button>' +
            '<button class="btn-outline btn-small danger" data-delete-bundle="' + esc(bundle.id) + '">Eliminar</button></div></td></tr>';
        }).join("") + '</tbody></table></div>' : '<div class="empty">No hay paquetes guardados.</div>';
      host.querySelectorAll("[data-edit-bundle]").forEach((button) => button.onclick = () => {
        const bundle = bundles.find((item) => item.id === button.dataset.editBundle);
        form.reset(); form.elements.id.value = bundle.id;
        form.elements.name.value = bundle.name; form.elements.category_id.value = bundle.category_id;
        form.elements.description.value = bundle.description || ""; form.elements.price.value = bundle.price;
        form.elements.image_url.value = bundle.image_url || ""; form.elements.status.value = bundle.status;
        form.elements.starts_at.value = bundle.starts_at ? new Date(bundle.starts_at).toISOString().slice(0, 16) : "";
        form.elements.ends_at.value = bundle.ends_at ? new Date(bundle.ends_at).toISOString().slice(0, 16) : "";
        itemHost.innerHTML = ""; bundle.bundle_items.forEach((item) => addItem(item.product_id, item.quantity));
        $("#bundleFormTitle").textContent = "Editar combo"; form.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      host.querySelectorAll("[data-delete-bundle]").forEach((button) => button.onclick = async () => {
        const bundle = bundles.find((item) => item.id === button.dataset.deleteBundle);
        if (!confirm('¿Eliminar "' + bundle.name + '"? Si aparece en pedidos, márcalo como descontinuado para conservar el historial.')) return;
        const deleted = await db.rpc("admin_delete_bundle", { p_bundle_id: bundle.id });
        if (deleted.error) { toast("No se pudo eliminar: " + deleted.error.message); return; }
        toast("Paquete eliminado."); await load();
      });
    }
    $("#addBundleItem").onclick = () => addItem();
    $("#resetBundleForm").onclick = resetForm;
    $("#bundleSearch").addEventListener("input", () => load().catch((error) => toast(error.message)));
    form.onsubmit = async (event) => {
      event.preventDefault();
      const fd = new FormData(form), price = Number(fd.get("price"));
      const items = Array.from(itemHost.querySelectorAll(".bundle-item-row")).map((row) => ({
        id_producto: row.querySelector("[data-bundle-product]").value,
        cantidad: Number(row.querySelector("[data-bundle-quantity]").value)
      }));
      if (!items.length || items.some((item) => !item.id_producto || !Number.isInteger(item.cantidad) || item.cantidad < 1) ||
        new Set(items.map((item) => item.id_producto)).size !== items.length) {
        toast("Agrega productos válidos sin repetirlos."); return;
      }
      if (!Number.isFinite(price) || price < 0) { toast("Revisa el precio."); return; }
      const image = String(fd.get("image_url") || "").trim();
      if (image) { try { if (new URL(image).protocol !== "https:") throw new Error(); } catch (_) { toast("La imagen debe ser una URL HTTPS."); return; } }
      const payload = {
        id_paquete: String(fd.get("id") || "") || null, nombre_paquete: String(fd.get("name") || "").trim(),
        id_categoria: String(fd.get("category_id") || ""), descripcion: String(fd.get("description") || "").trim(),
        precio: price, imagen_principal: image || null,
        fecha_inicio: fd.get("starts_at") ? new Date(fd.get("starts_at")).toISOString() : null,
        fecha_fin: fd.get("ends_at") ? new Date(fd.get("ends_at")).toISOString() : null,
        estado_paquete: String(fd.get("status") || "no_disponible")
      };
      if (payload.fecha_fin && payload.fecha_inicio && new Date(payload.fecha_fin) <= new Date(payload.fecha_inicio)) {
        toast("La fecha final debe ser posterior a la inicial."); return;
      }
      const saved = await db.rpc("admin_save_bundle", { p_bundle: payload, p_items: items });
      if (saved.error) { toast("No se pudo guardar el paquete: " + saved.error.message); return; }
      toast("Paquete guardado. La disponibilidad depende de los productos incluidos."); resetForm(); await load();
    };
    $("#bundleSearch").value = ""; resetForm(); await load();
  }

  async function messagesPage() {
    const host = $("#adminTable");
    async function load() {
      const result = await db.functions.invoke("admin-users", { body: { action: "list_contact_messages" } });
      if (result.error || result.data?.error) {
        host.innerHTML = '<div class="notice">No se pudieron cargar los mensajes: ' + esc(await getEdgeFunctionErrorMessage(result)) + '</div>';
        return;
      }
      const messages = result.data?.messages || [];
      host.innerHTML = messages.length ? '<div class="table-wrap"><table class="admin-table"><thead><tr><th>Remitente</th><th>Mensaje</th><th>Estado</th><th>Enviado</th><th>Respuesta</th><th></th></tr></thead><tbody>' +
        messages.map((message) => {
          const next = message.estado_mensaje === "nuevo" ? "leido" : message.estado_mensaje === "leido" ? "resuelto" : "nuevo";
          const label = next === "leido" ? "Marcar leído" : next === "resuelto" ? "Resolver" : "Reabrir";
          const state = message.estado_mensaje === "resuelto" ? "Resuelto" : message.estado_mensaje === "leido" ? "Leído" : "Nuevo";
          return '<tr><td><strong>' + esc(message.nombre_autor) + '</strong><small class="table-sub">' + esc(message.correo_autor) + '</small></td><td>' + esc(message.descripcion) +
            '</td><td>' + state + '</td><td>' + esc(dateText(message.fecha_envio)) + '</td><td>' + esc(dateText(message.fecha_respuesta)) + '</td><td><button class="btn-outline btn-small" data-message="' + esc(message.id_mensaje) + '" data-state="' + next + '">' + label + '</button></td></tr>';
        }).join("") + '</tbody></table></div>' : '<div class="empty">No hay mensajes recibidos.</div>';
      host.querySelectorAll("[data-message]").forEach((button) => button.addEventListener("click", async () => {
        button.disabled = true;
        const saved = await db.functions.invoke("admin-users", { body: { action: "set_contact_message_state", messageId: button.dataset.message, status: button.dataset.state } });
        if (saved.error || saved.data?.error) { button.disabled = false; toast("No se pudo actualizar el mensaje: " + (saved.data?.error || await getEdgeFunctionErrorMessage(saved))); return; }
        toast("Estado del mensaje actualizado."); await load();
      }));
    }
    await load();
  }

  async function reviewsPage() {
    const host = $("#adminTable");
    async function load() {
      const result = await db.rpc("listar_resenas_administracion");
      if (result.error) throw result.error;
      host.innerHTML = (result.data || []).length ? `
        <div class="table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Autor</th>
                <th>Producto</th>
                <th>Calificación</th>
                <th>Opinión</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${(result.data || []).map((review) => `
                <tr>
                  <td>${esc(review.nombre_autor)}</td>
                  <td>${esc(review.nombre_producto || "Reseña general")}</td>
                  <td>${review.calificacion}/5</td>
                  <td>${esc(review.comentario)}</td>
                  <td>${review.esta_visible ? "Visible" : "Pendiente"}</td>
                  <td>
                    <div class="table-actions">
                      <button class="btn-outline btn-small" data-review="${esc(review.id_resena)}" data-visible="${review.esta_visible}">
                        ${review.esta_visible ? "Ocultar" : "Publicar"}
                      </button>
                      <button class="btn-outline btn-small danger" data-review-delete="${esc(review.id_resena)}">
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      ` : '<div class="empty">No hay reseñas.</div>';
      host.querySelectorAll("[data-review]").forEach((b) => b.onclick = async () => {
        const saved = await db.from("resenas").update({ esta_visible: b.dataset.visible !== "true" }).eq("id_resena", b.dataset.review);
        if (saved.error) { toast("No se pudo actualizar: " + saved.error.message); return; }
        toast("Estado de la reseña actualizado."); await load();
      });
      host.querySelectorAll("[data-review-delete]").forEach((b) => b.onclick = async () => {
        if (!confirm("¿Eliminar esta reseña?")) return;
        const deleted = await db.from("resenas").delete().eq("id_resena", b.dataset.reviewDelete);
        if (deleted.error) { toast("No se pudo eliminar: " + deleted.error.message); return; }
        toast("Reseña eliminada."); await load();
      });
    }
    await load();
  }

  boot().catch((error) => {
    const notice = $("#adminNotice");
    if (notice) { notice.classList.remove("hidden"); notice.textContent = "No se pudo cargar el panel: " + (error && error.message || "error desconocido"); }
    console.error("Error en administración:", error);
  });
})();
