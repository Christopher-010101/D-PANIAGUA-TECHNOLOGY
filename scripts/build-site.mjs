import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.resolve(root, "dist");
if (output !== path.join(root, "dist")) throw new Error("Ruta de salida no válida.");

const siteUrl = readSiteUrl();
const publicPages = [
  "index.html",
  "celulares.html",
  "laptops.html",
  "tablets.html",
  "televisores.html",
  "electrodomesticos.html",
  "accesorios.html",
  "ofertas.html",
  "combos.html",
  "resenas.html",
  "contacto.html",
];
const noIndexPages = new Set(["buscar.html", "carrito.html", "login.html"]);
const descriptions = {
  "index.html": "Explora productos tecnológicos, ofertas y combos en D'Paniagua Technology.",
  "celulares.html": "Explora celulares disponibles en el catálogo de D'Paniagua Technology.",
  "laptops.html": "Consulta laptops y computadoras disponibles en D'Paniagua Technology.",
  "tablets.html": "Explora tablets disponibles en el catálogo de D'Paniagua Technology.",
  "televisores.html": "Consulta televisores disponibles en el catálogo de D'Paniagua Technology.",
  "electrodomesticos.html": "Explora electrodomésticos disponibles en D'Paniagua Technology.",
  "accesorios.html": "Consulta accesorios tecnológicos disponibles en D'Paniagua Technology.",
  "ofertas.html": "Consulta las ofertas y combos publicados en D'Paniagua Technology.",
  "combos.html": "Descubre combos de productos tecnológicos y para el hogar en nuestra tienda.",
  "resenas.html": "Lee y comparte reseñas sobre productos de D'Paniagua Technology.",
  "contacto.html": "Consulta la página de contacto de D'Paniagua Technology.",
};

rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
for (const entry of readdirSync(root, { withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith(".html")) {
    copyHtml(entry.name, path.join(output, entry.name));
  }
}
for (const directory of ["admin", "assets", "css", "js"]) {
  const source = path.join(root, directory);
  if (!existsSync(source)) continue;
  copyDirectory(directory);
}

writeFileSync(path.join(output, "robots.txt"), makeRobots(siteUrl));

if (siteUrl) {
  const entries = publicPages.map((page) => {
    const url = page === "index.html" ? `${siteUrl}/` : `${siteUrl}/${page}`;
    return `  <url><loc>${escapeXml(url)}</loc></url>`;
  });
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    "</urlset>",
    "",
  ].join("\n");
  writeFileSync(path.join(output, "sitemap.xml"), xml);
}

console.log(`Sitio preparado en ${path.relative(root, output)} (${publicPages.length} páginas públicas).`);
if (siteUrl) {
  console.log(`Canonical y sitemap generados para ${siteUrl}.`);
} else {
  console.log("Falta SITE_URL: se omitieron canonical y sitemap hasta elegir el dominio HTTPS final.");
}

function readSiteUrl() {
  const value = String(process.env.SITE_URL || process.env.URL || "").trim();
  if (!value) return "";
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("SITE_URL o URL debe ser una URL HTTPS, por ejemplo https://tu-sitio.netlify.app.");
  }
  if (parsed.protocol !== "https:" || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("SITE_URL o URL debe contener solo el dominio HTTPS, sin ruta, parámetros ni fragmento.");
  }
  return parsed.origin;
}

function copyHtml(relativePath, destination) {
  let html = readFileSync(path.join(root, relativePath), "utf8");
  const pageName = relativePath.replaceAll("\\", "/");
  const publicPath = pageName === "index.html" ? "/" : `/${pageName}`;
  const isPublic = publicPages.includes(pageName);

  if (isPublic && descriptions[pageName]) {
    html = setMeta(html, "description", descriptions[pageName]);
  }
  if (siteUrl) html = setMeta(html, "site-url", siteUrl);
  if (noIndexPages.has(pageName) || pageName.startsWith("admin/")) {
    html = setMeta(html, "robots", "noindex, nofollow");
  }

  if (siteUrl && isPublic) {
    const canonical = `${siteUrl}${publicPath}`;
    const title = getTitle(html);
    const description = getMeta(html, "description") || "";
    html = html.replace(/<link\s+rel=["']canonical["'][^>]*>\s*/i, "");
    html = html.replace(/<\/head>/i, `  <link rel="canonical" href="${escapeAttribute(canonical)}">\n</head>`);
    html = setMeta(html, "og:title", title, "property");
    html = setMeta(html, "og:description", description, "property");
    html = setMeta(html, "og:url", canonical, "property");
    html = setMeta(html, "og:type", "website", "property");
    html = setMeta(html, "og:locale", "es_DO", "property");
  }

  mkdirSync(path.dirname(destination), { recursive: true });
  writeFileSync(destination, html);
}

function copyDirectory(relativePath) {
  const source = path.join(root, relativePath);
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const child = path.join(relativePath, entry.name);
    const destination = path.join(output, child);
    if (entry.isDirectory()) {
      mkdirSync(destination, { recursive: true });
      copyDirectory(child);
    } else if (entry.isFile() && entry.name.endsWith(".html")) {
      copyHtml(child, destination);
    } else if (entry.isFile()) {
      mkdirSync(path.dirname(destination), { recursive: true });
      cpSync(path.join(root, child), destination);
    }
  }
}

function setMeta(html, key, value, attribute = "name") {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tag = new RegExp(`<meta\\s+${attribute}=["']${escapedKey}["'][^>]*>`, "i");
  const replacement = `<meta ${attribute}="${escapeAttribute(key)}" content="${escapeAttribute(value)}">`;
  return tag.test(html) ? html.replace(tag, replacement) : html.replace(/<\/head>/i, `    ${replacement}\n</head>`);
}

function getMeta(html, key) {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = html.match(new RegExp(`<meta\\s+name=["']${escapedKey}["']\\s+content=(["'])(.*?)\\1[^>]*>`, "i"));
  return match ? match[2] : "";
}

function getTitle(html) {
  return (html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "D'Paniagua Technology").trim();
}

function makeRobots(baseUrl) {
  const lines = ["User-agent: *", "Allow: /"];
  if (baseUrl) lines.push(`Sitemap: ${baseUrl}/sitemap.xml`);
  else lines.push("# SITE_URL no está configurado; agrega Sitemap después de elegir el dominio.");
  return `${lines.join("\n")}\n`;
}

function escapeAttribute(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}

function escapeXml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
