const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const projectRoot = path.resolve(__dirname, "..");

function makeDatabase(product) {
  return {
    from(table) {
      assert.equal(table, "vista_productos_catalogo");
      const filters = [];
      let queryError = null;
      const query = {
        select() { return this; },
        eq(column, value) {
          filters.push([column, value]);
          if (column === "esta_publicado" && !product.esta_publicado) queryError = "not-published";
          if (column === "estado_producto" && product.estado_producto !== value) queryError = "wrong-state";
          return this;
        },
        not(column, operator, value) { return this; },
        order() { return this; },
        limit() { return this; },
        then(resolve, reject) {
          const asksForLegacyStatus = filters.some(([column]) => column === "status");
          const result = asksForLegacyStatus
            ? { data: null, error: { code: "42703", message: "column does not exist" } }
            : { data: queryError ? [] : [product], error: null };
          return Promise.resolve(result).then(resolve, reject);
        }
      };
      return query;
    }
  };
}

async function renderProducts(scriptName, hostId, overrides = {}) {
  const product = {
    id_producto: "product-1", nombre_producto: "Producto publicado", nombre_marca: "Marca",
    nombre_categoria: "Celulares", id_categoria: "category-1", precio: 100, precio_referencia: null,
    existencia_actual: 2, imagen_principal: "https://example.com/product.jpg", imagenes_adicionales: [],
    caracteristicas: [], descripcion: "Producto de prueba", etiqueta_oferta: null,
    esta_publicado: true, estado_producto: "active", ...overrides
  };
  const host = { innerHTML: "" };
  const document = {
    body: { dataset: { category: "celulares" } },
    querySelector(selector) { return selector === hostId ? host : null; }
  };
  const window = {
    DP: {
      db: makeDatabase(product), demoProducts: [],
      productFromDatabase(row) { return { id: row.id_producto, name: row.nombre_producto, category_slug: "celulares", is_published: row.esta_publicado, status: row.estado_producto }; },
      productCard(item) { return `<article>${item.name}</article>`; }
    }
  };
  const source = fs.readFileSync(path.join(projectRoot, "js", scriptName), "utf8");
  vm.runInNewContext(source, { window, document, location: { search: "" }, URLSearchParams });
  await new Promise((resolve) => setImmediate(resolve));
  return host.innerHTML;
}

test("category listings load published products from the Spanish catalog view", async () => {
  const html = await renderProducts("productos.js", "#productGrid");
  assert.match(html, /Producto publicado/);
  assert.doesNotMatch(html, /No se pudieron cargar los productos/);
});

test("the home page maps published products from the Spanish catalog view", async () => {
  const html = await renderProducts("inicio.js", "#featuredProducts");
  assert.match(html, /Producto publicado/);
  assert.doesNotMatch(html, /No se pudieron cargar los productos/);
});

test("inactive products are excluded by the Spanish catalog query", async () => {
  const html = await renderProducts("productos.js", "#productGrid", { estado_producto: "inactive" });
  assert.doesNotMatch(html, /Producto publicado/);
  assert.match(html, /No encontramos productos/);
});
