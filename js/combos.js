(() => {
  const host = document.querySelector("#bundleGrid");
  if (!host) return;

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[character]));

  const db = window.DP?.db;
  if (!db) {
    host.innerHTML = '<div class="empty">Los combos publicados aparecerán aquí cuando Supabase esté conectado.</div>';
    return;
  }

  (async () => {
    const result = await db.from("vista_paquetes_catalogo").select("*")
      .eq("estado_paquete", "disponible").order("fecha_creacion", { ascending: false });

    if (result.error) {
      host.innerHTML = '<div class="notice">No se pudieron cargar los combos. Ejecuta la migración de combos y revisa las políticas RLS.</div>';
      return;
    }

    const bundles = result.data || [];
    const bundleIds = bundles.map((row) => row.id_paquete);
    const detailResult = bundleIds.length
      ? await db.from("detalle_paquetes").select("id_paquete,id_producto,cantidad").in("id_paquete", bundleIds)
      : { data: [], error: null };
    if (detailResult.error) throw detailResult.error;
    const productIds = [...new Set((detailResult.data || []).map((row) => row.id_producto))];
    const productResult = productIds.length
      ? await db.from("vista_productos_catalogo").select("*").in("id_producto", productIds)
      : { data: [], error: null };
    if (productResult.error) throw productResult.error;
    const productsById = new Map((productResult.data || []).map((row) => {
      const product = window.DP.productFromDatabase(row);
      return [product.id, product];
    }));
    const detailsByBundle = new Map();
    for (const row of detailResult.data || []) {
      const detail = { quantity: Number(row.cantidad), products: productsById.get(row.id_producto) };
      if (!detailsByBundle.has(row.id_paquete)) detailsByBundle.set(row.id_paquete, []);
      detailsByBundle.get(row.id_paquete).push(detail);
    }
    const now = Date.now();
    const combos = bundles.map((row) => {
      const bundle = {
        id: row.id_paquete, name: row.nombre_paquete, description: row.descripcion,
        category: row.nombre_categoria, image_url: row.imagen_principal, price: Number(row.precio),
        starts_at: row.fecha_inicio, ends_at: row.fecha_fin,
        bundle_items: detailsByBundle.get(row.id_paquete) || []
      };
      const entries = bundle.bundle_items;
      const available = entries.length ? Math.min(...entries.map((entry) => {
        const product = entry.products;
        return product?.is_published && product.status === "active"
          ? Math.floor(Number(product.stock) / entry.quantity) : 0;
      })) : 0;
      const original = entries.reduce((sum, entry) => {
        const product = entry.products;
        return sum + Number(product?.compare_at_price || product?.price || 0) * entry.quantity;
      }, 0);
      return { ...bundle, available, original, saving: Math.max(0, original - bundle.price) };
    }).filter((bundle) => {
      const started = !bundle.starts_at || new Date(bundle.starts_at).getTime() <= now;
      const notExpired = !bundle.ends_at || new Date(bundle.ends_at).getTime() > now;
      return bundle.available > 0 && started && notExpired;
    });

    if (!combos.length) {
      host.innerHTML = '<div class="empty">No hay combos activos con inventario disponible en este momento.</div>';
      return;
    }

    host.innerHTML = combos.map((bundle) => {
      const firstProduct = bundle.bundle_items[0]?.products;
      const image = bundle.image_url || firstProduct?.image_url || "assets/img/ofertas.svg";
      const products = bundle.bundle_items.map((entry) => {
        return `<li>${esc(entry.products?.name || "Producto")} × ${Number(entry.quantity)}</li>`;
      }).join("");

      return `
        <article class="product-card bundle-card">
          <img
            src="${esc(image)}"
            alt="${esc(bundle.name)}"
            loading="lazy"
            onerror="this.onerror=null;this.src='assets/img/ofertas.svg'"
          >
          <span class="tag">Combo · ahorra ${esc(window.DP.money(bundle.saving))}</span>
          <div class="product-info">
            <span class="product-brand">${esc(bundle.category)}</span>
            <h3>${esc(bundle.name)}</h3>
            <p class="small">${esc(bundle.description || "Paquete especial de productos.")}</p>
            <div class="bundle-prices">
              <strong class="price">${esc(window.DP.money(bundle.price))}</strong>
              ${bundle.original > bundle.price
                ? `<s class="old-price">${esc(window.DP.money(bundle.original))}</s>`
                : ""}
            </div>
            <details class="bundle-details">
              <summary>Ver detalles</summary>
              <ul>${products}</ul>
              <p class="small">Disponibles: ${bundle.available} combo(s)</p>
              ${bundle.ends_at
                ? `<p class="small">Oferta hasta ${esc(new Date(bundle.ends_at).toLocaleDateString("es-DO"))}</p>`
                : ""}
            </details>
            <button class="primary btn-small" data-combo-add="${esc(bundle.id)}">
              Agregar combo al carrito
            </button>
          </div>
        </article>
      `;
    }).join("");

    host.querySelectorAll("[data-combo-add]").forEach((button) => {
      button.addEventListener("click", () => {
        const bundle = combos.find((item) => item.id === button.dataset.comboAdd);
        if (!bundle) return;

        window.DP.addToCart({
          id: bundle.id,
          kind: "bundle",
          name: bundle.name,
          price: Number(bundle.price),
          compare_at_price: bundle.original,
          image: bundle.image_url || "assets/img/ofertas.svg",
          available_stock: bundle.available,
          stock: bundle.available,
          description: bundle.description
        });
      });
    });
  })().catch((error) => {
    host.innerHTML = `<div class="notice">No se pudieron cargar los combos: ${esc(error.message)}</div>`;
  });
})();
