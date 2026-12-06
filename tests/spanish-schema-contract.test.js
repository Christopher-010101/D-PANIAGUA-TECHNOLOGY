const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const migration = fs.readFileSync(path.join(__dirname, "..", "database", "migracion_esquema_espanol.sql"), "utf8");
const normalized = migration.toLowerCase();
const contactPage = fs.readFileSync(path.join(__dirname, "..", "contacto.html"), "utf8");

test("the Spanish schema migration is a one-time transaction with a preflight", () => {
  assert.match(normalized, /\nbegin;\s/);
  assert.match(normalized.trimEnd(), /commit;$/);
  assert.match(normalized, /no vuelvas a ejecutar este archivo/i);
  assert.match(normalized, /to_regclass\('public\.profiles'\)/);
});

test("roles and Spanish business tables are created", () => {
  for (const table of ["roles", "marcas", "mensajes_contacto", "historial_inventario", "detalle_pedido_componentes"]) {
    assert.match(normalized, new RegExp(`create table public\\.${table}\\b`), `missing ${table}`);
  }
  for (const [oldName, newName] of [["profiles", "usuarios"], ["categories", "categorias"], ["products", "productos"], ["orders", "pedidos"], ["order_items", "detalle_pedidos"], ["reviews", "resenas"], ["bundles", "paquetes"], ["bundle_items", "detalle_paquetes"]]) {
    assert.match(normalized, new RegExp(`alter table public\\.${oldName} rename to ${newName}\\b`), `missing rename ${oldName}`);
  }
  assert.match(normalized, /nombre_rol in \('administrador','empleado','cliente'\)/);
});

test("the migration removes product stock and category slug in favor of ledger and references", () => {
  assert.match(normalized, /alter table public\.productos drop column stock/);
  assert.match(normalized, /alter table public\.categorias drop column slug/);
  assert.match(normalized, /create table public\.historial_inventario/);
  assert.match(normalized, /existencia_anterior integer not null/);
  assert.match(normalized, /existencia_resultante integer not null/);
  assert.match(normalized, /motivo_movimiento text not null/);
});

test("contact and review records do not keep duplicate user identity fields", () => {
  const contactStart = normalized.indexOf("create table public.mensajes_contacto (");
  const contactEnd = normalized.indexOf("\n);", contactStart);
  const contactTable = normalized.slice(contactStart, contactEnd);
  assert.match(contactTable, /usuario_id uuid not null/);
  assert.match(contactTable, /descripcion text not null/);
  assert.doesNotMatch(contactTable, /correo|nombre|telefono|asunto/);
  assert.match(normalized, /alter table public\.resenas drop column display_name/);
});

test("the contact form contains only name, email, and message fields", () => {
  const form = contactPage.match(/<form id="contactForm"[\s\S]*?<\/form>/)?.[0] || "";
  const fields = [...form.matchAll(/<(?:input|textarea)\b[^>]*name="([^"]+)"/gi)].map((match) => match[1]);
  assert.deepEqual(fields, ["nombre", "correo", "descripcion"]);
  assert.match(form, /id="contactName"[^>]*readonly/i);
  assert.match(form, /id="contactEmail"[^>]*type="email"[^>]*readonly/i);
  assert.doesNotMatch(form, /name="(?:phone|subject|telefono|asunto)"/i);
});

test("packages have no stock field and use one Spanish availability state", () => {
  assert.match(normalized, /alter table public\.paquetes drop column stock/);
  assert.match(normalized, /alter table public\.bundles rename to paquetes/);
  assert.match(normalized, /add constraint paquetes_estado_check check\(estado_paquete in \('disponible','no_disponible','descontinuado'\)\)/);
  assert.match(normalized, /create or replace view public\.vista_paquetes_catalogo/);
});
