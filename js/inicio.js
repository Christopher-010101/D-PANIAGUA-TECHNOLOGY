(async () => {
  const host = document.querySelector("#featuredProducts");
  if (!host) return;

  let products = window.DP.demoProducts || [];
  if (window.DP.db) {
    const { data, error } = await window.DP.db
      .from("vista_productos_catalogo")
      .select("*")
      .eq("esta_publicado", true)
      .eq("estado_producto", "active")
      .limit(8);

    if (error) {
      host.innerHTML = '<div class="notice">No se pudieron cargar los productos desde Supabase.</div>';
      return;
    }

    products = (data || []).map(window.DP.productFromDatabase);
  }

  host.innerHTML = products.length
    ? products.slice(0, 8).map((product) => window.DP.productCard(product)).join("")
    : '<div class="empty">Todavía no hay productos publicados.</div>';
})();
