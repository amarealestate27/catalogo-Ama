
const cfg = window.AMA_CONFIG || {};

const hasConfig =
  cfg.SUPABASE_URL &&
  !cfg.SUPABASE_URL.includes("TU-PROYECTO") &&
  cfg.SUPABASE_ANON_KEY &&
  !cfg.SUPABASE_ANON_KEY.includes("TU_CLAVE");

const db = hasConfig
  ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
  : null;

const $ = id => document.getElementById(id);

const amenitiesList = [
  "Pet friendly",
  "Jacuzzi",
  "Alberca",
  "Rooftop",
  "Gym",
  "Coworking",
  "Lavandería"
];

let properties = [];
let showRented = false;
let isAdmin = false;
let activeAmenities = new Set();

$("year").textContent = new Date().getFullYear();

$("generalWhatsApp").href =
  `https://wa.me/${cfg.WHATSAPP || ""}?text=${encodeURIComponent(
    "Hola AMA Real Estate, estoy buscando una propiedad en renta."
  )}`;

$("amenityFilters").innerHTML = amenitiesList
  .map(a => `<button class="amenity" data-a="${a}">${a}</button>`)
  .join("");

$("amenityFilters").addEventListener("click", e => {
  const b = e.target.closest("[data-a]");
  if (!b) return;

  const a = b.dataset.a;

  activeAmenities.has(a)
    ? activeAmenities.delete(a)
    : activeAmenities.add(a);

  b.classList.toggle("active");
  render();
});

function money(n) {
  return Number(n || 0).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0
  });
}

function esc(s = "") {
  return String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function imageUrl(url) {
  if (!url) return "";

  const m = url.match(/drive\.google\.com\/file\/d\/([^/]+)/);

  return m
    ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w1000`
    : url;
}

async function load() {
  if (!db) {
    $("cards").innerHTML =
      '<div class="empty">Falta conectar Supabase. Revisá la configuración.</div>';

    $("resultsCount").textContent = "Configuración pendiente";
    return;
  }

  const { data, error } = await db
    .from("properties")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    $("cards").innerHTML =
      `<div class="empty">No se pudieron cargar las propiedades: ${esc(error.message)}</div>`;
    return;
  }

  properties = data || [];
  render();
}

function render() {
  const term = $("search").value.toLowerCase();
  const zone = $("zone").value.toLowerCase();
  const bedrooms = $("bedroomsFilter").value;
  const kind = $("kind").value;
  const max = Number($("maxPrice").value || Infinity);
  const pet = $("petFriendly").value;

  const norm = s => String(s || "").trim().toLowerCase();

  let list = properties.filter(p =>
    (showRented
      ? p.status === "rented"
      : p.status === "available") &&

    (!zone || norm(p.zone).includes(zone)) &&

    (!p.category || p.category === "largo" || p.category === "vacacional") &&

    (!bedrooms || p.bedrooms === bedrooms) &&
    (!kind || p.kind === kind) &&
    Number(p.price) <= max &&

    (!pet || (p.amenities || []).some(a => norm(a) === "pet friendly")) &&

    (!term || [
      p.name,
      p.zone,
      p.city,
      p.description,
      (p.amenities || []).join(" ")
    ].join(" ").toLowerCase().includes(term)) &&

    [...activeAmenities].every(a =>
      (p.amenities || []).includes(a)
    )
  );

  const order = {
    "Estudio": 0,
    "1 recámara": 1,
    "2 recámaras": 2,
    "3 recámaras": 3,
    "4 recámaras": 4
  };

  list.sort((a, b) =>
    (order[a.bedrooms] ?? 99) - (order[b.bedrooms] ?? 99) ||
    Number(a.price) - Number(b.price)
  );

  $("resultsCount").textContent =
    `${list.length} ${list.length === 1 ? "propiedad" : "propiedades"}`;

  $("viewMode").textContent =
    showRented ? "Propiedades rentadas" : "Disponibles";

  $("cards").innerHTML = list.length
    ? list.map(p => `
      <article class="property">

        <div class="property-image"
          data-images='${esc(JSON.stringify(
            (p.cover_url || "")
              .split(/\r?\n/)
              .map(u => imageUrl(u.trim()))
              .filter(Boolean)
              .slice(0, 5)
          ))}'
          style="background-image:url('${esc(
            imageUrl((p.cover_url || "").split(/\r?\n/)[0]?.trim()) ||
            "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=900&q=80"
          )}')">

          ${p.badge ? `<span class="tag">${esc(p.badge)}</span>` : ""}

          ${(p.cover_url || "").split(/\r?\n/).filter(u => u.trim()).length > 1
            ? `
              <button type="button" class="gallery-arrow gallery-prev">‹</button>
              <button type="button" class="gallery-arrow gallery-next">›</button>
              <span class="gallery-count">
                1 / ${(p.cover_url || "").split(/\r?\n/).filter(u => u.trim()).length}
              </span>
            `
            : ""
          }

        </div>

        <div class="property-body">

          <div class="property-meta">
            ${esc(p.city)} · ${esc(p.zone)} · ${esc(p.kind)}
            ${p.bedrooms ? " · " + esc(p.bedrooms) : ""}
          </div>

          <h3>
            ${esc(p.name)}${p.unit ? " · " + esc(p.unit) : ""}
          </h3>

          <p>
            ${esc(p.description || "Consultá para conocer más detalles.")}
          </p>

          <div class="price">
            ${money(p.price)} <small>/ mes</small>
          </div>

          <div class="chips">
            ${(p.amenities || [])
              .slice(0, 5)
              .map(a => `<span class="chip">${esc(a)}</span>`)
              .join("")
            }
          </div>

          ${p.services
            ? `<p>Incluye: ${esc(p.services)}</p>`
            : ""
          }

          <div class="property-actions">

            <a target="_blank" rel="noreferrer"
              href="https://wa.me/${esc(p.whatsapp || cfg.WHATSAPP || "")}?text=${encodeURIComponent(
                "Hola, me interesa " + p.name + " en " + p.zone + ". ¿Me compartís más información?"
              )}">
              Consultar por WhatsApp
            </a>

            ${p.maps_url
              ? `<a target="_blank" rel="noreferrer" href="${esc(p.maps_url)}">Ubicación ↗️</a>`
              : ""
            }

            ${p.photos_url
              ? `<a target="_blank" rel="noreferrer" href="${esc(p.photos_url)}">Fotos ↗️</a>`
              : ""
            }

          </div>

          ${isAdmin
            ? `
              <div class="admin-actions">
                <button data-edit="${p.id}">Editar</button>
                <button data-delete="${p.id}">Eliminar</button>
              </div>
            `
            : ""
          }

        </div>
      </article>
    `).join("")
    : '<div class="empty">No encontramos propiedades con esos filtros. Probá modificar tu búsqueda.</div>';

  const avail = properties.filter(p => p.status === "available");

  $("availableCount").textContent = avail.length;

  if ($("cityCount")) {
    $("cityCount").textContent =
      new Set(avail.map(p => p.zone).filter(Boolean)).size;
  }

  if ($("fromPrice")) {
    $("fromPrice").textContent = avail.length
      ? money(Math.min(...avail.map(p => Number(p.price))))
      : "—";
  }
}

[
  "search",
  "zone",
  "bedroomsFilter",
  "kind",
  "maxPrice",
  "petFriendly"
].forEach(id => {
  $(id).addEventListener(
    id === "search" ? "input" : "change",
    render
  );
});

$("clearFilters").onclick = () => {
  $("search").value = "";
  $("zone").value = "";
  $("bedroomsFilter").value = "";
  $("kind").value = "";
  $("maxPrice").value = "";
  $("petFriendly").value = "";

  activeAmenities.clear();

  document.querySelectorAll(".amenity").forEach(b =>
    b.classList.remove("active")
  );

  render();
};

$("rentedToggle").onclick = () => {
  showRented = !showRented;

  $("rentedToggle").textContent =
    showRented ? "Ver disponibles" : "Ver rentados";

  render();
};

$("adminOpen").onclick = () =>
  isAdmin
    ? $("adminBar").classList.toggle("hidden")
    : $("authDialog").showModal();

$("loginForm").onsubmit = async e => {
  e.preventDefault();

  if (!db) {
    $("loginError").textContent =
      "Primero configurá Supabase en config.js.";
    return;
  }

  const { error } = await db.auth.signInWithPassword({
    email: $("email").value,
    password: $("password").value
  });

  if (error) {
    $("loginError").textContent =
      "No se pudo iniciar sesión. Revisá tus datos.";
    return;
  }

  isAdmin = true;

  $("authDialog").close();
  $("adminBar").classList.remove("hidden");

  render();
};

$("logout").onclick = async () => {
  await db?.auth.signOut();

  isAdmin = false;

  $("adminBar").classList.add("hidden");

  render();
};

$("addProperty").onclick = () => openEditor();

$("editorClose").onclick = $("cancelEdit").onclick = () =>
  $("editorDialog").close();

function openEditor(p = null) {
  $("propertyForm").reset();

  $("propertyId").value = p?.id || "";

  $("formTitle").textContent =
    p ? "Editar propiedad" : "Agregar propiedad";

  const fields = {
    pName: "name",
    pUnit: "unit",
    pZone: "zone",
    pCity: "city",
    pKind: "kind",
    pBedrooms: "bedrooms",
    pPrice: "price",
    pDescription: "description",
    pAmenities: "amenities",
    pServices: "services",
    pPhotos: "photos_url",
    pCover: "cover_url",
    pMaps: "maps_url",
    pWhatsapp: "whatsapp",
    pCategory: "category",
    pStatus: "status",
    pBadge: "badge"
  };

  for (const [id, k] of Object.entries(fields)) {
    let v = p?.[k] ?? (
      k === "city" ? "Tulum" :
      k === "kind" ? "Departamento" :
      k === "category" ? "largo" :
      k === "status" ? "available" : ""
    );

    if (k === "amenities") {
      v = (v || []).join(", ");
    }

    $(id).value = v;
  }

  $("saveError").textContent = "";

  $("editorDialog").showModal();
}

$("cards").addEventListener("click", async e => {
  const arrow = e.target.closest(".gallery-arrow");

  if (arrow) {
    const box = arrow.closest(".property-image");
    const images = JSON.parse(box.dataset.images || "[]");

    if (!images.length) return;

    let index = Number(box.dataset.index || 0);

    index = (
      index +
      (arrow.classList.contains("gallery-next") ? 1 : -1) +
      images.length
    ) % images.length;

    box.dataset.index = index;

    box.style.backgroundImage = `url("${images[index]}")`;

    const count = box.querySelector(".gallery-count");

    if (count) {
      count.textContent = `${index + 1} / ${images.length}`;
    }

    return;
  }

  const edit = e.target.closest("[data-edit]");
  const del = e.target.closest("[data-delete]");

  if (edit) {
    openEditor(
      properties.find(p => p.id === edit.dataset.edit)
    );
  }

  if (del && confirm("¿Eliminar esta propiedad? Esta acción no se puede deshacer.")) {
    const { error } = await db
      .from("properties")
      .delete()
      .eq("id", del.dataset.delete);

    if (error) {
      alert(error.message);
    } else {
      load();
    }
  }
});

$("propertyForm").onsubmit = async e => {
  e.preventDefault();

  const id = $("propertyId").value;

  const row = {
    name: $("pName").value,
    unit: $("pUnit").value,
    zone: $("pZone").value,
    city: $("pCity").value,
    kind: $("pKind").value,
    bedrooms: $("pBedrooms").value,
    price: Number($("pPrice").value),
    description: $("pDescription").value,
    amenities: $("pAmenities").value
      .split(",")
      .map(x => x.trim())
      .filter(Boolean),
    services: $("pServices").value,
    photos_url: $("pPhotos").value,
    cover_url: $("pCover").value,
    maps_url: $("pMaps").value,
    whatsapp: $("pWhatsapp").value,
    category: $("pCategory").value,
    status: $("pStatus").value,
    badge: $("pBadge").value
  };

  const result = id
    ? await db.from("properties").update(row).eq("id", id)
    : await db.from("properties").insert(row);

  if (result.error) {
    $("saveError").textContent = result.error.message;
    return;
  }

  $("editorDialog").close();

  await load();
};

(async () => {
  await load();
})();
