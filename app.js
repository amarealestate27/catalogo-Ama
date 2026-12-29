
const cfg = window.AMA_CONFIG || {};

const hasConfig =
  cfg.SUPABASE_URL &&
  !cfg.SUPABASE_URL.includes("TU-PROYECTO") &&
  cfg.SUPABASE_ANON_KEY &&
  !cfg.SUPABASE_ANON_KEY.includes("TU_CLAVE");

const db = hasConfig
  ? window.supabase.createClient(
      cfg.SUPABASE_URL,
      cfg.SUPABASE_ANON_KEY
    )
  : null;

const $ = id => document.getElementById(id);

let properties = [];
let showRented = false;
let isAdmin = false;
let activeAmenities = new Set();

$("year").textContent = new Date().getFullYear();

$("generalWhatsApp").href =
  `https://wa.me/${cfg.WHATSAPP || ""}?text=${encodeURIComponent(
    "Hola AMA Real Estate, estoy buscando una propiedad en Tulum."
  )}`;

function money(value) {
  return Number(value || 0).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0
  });
}

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function norm(value) {
  return String(value || "").trim().toLowerCase();
}

function imageUrl(url) {
  if (!url) return "";

  const match = url.match(/drive\.google\.com\/file\/d\/([^/]+)/);

  return match
    ? `https://drive.google.com/thumbnail?id=${match[1]}&sz=w1000`
    : url;
}

function isPetFriendly(property) {
  return (property.amenities || []).some(
    amenity => norm(amenity) === "pet friendly"
  );
}

/* CREAR TEXTO PARA ENVIAR AL CLIENTE */

function createPropertyMessage(property) {
  const operationType = property.operation || "renta";

  const propertyName =
    property.name + (property.unit ? " · " + property.unit : "");

  const lines = [
    "AMA REAL ESTATE",
    "",
    operationType === "renta" ? "PROPIEDAD EN RENTA" : "PROPIEDAD EN VENTA",
    "",
    propertyName,
    "",
    `Precio: ${money(property.price)}${operationType === "renta" ? " MXN / mes" : " MXN"}`,
    ""
  ];

  if (property.description) {
    lines.push("DESCRIPCIÓN");
    lines.push(property.description);
    lines.push("");
  }

  const characteristics = [
    property.kind,
    property.bedrooms
  ].filter(Boolean);

  if (characteristics.length) {
    lines.push("CARACTERÍSTICAS");
    lines.push(characteristics.join(" · "));
    lines.push("");
  }

  if (property.amenities && property.amenities.length) {
    lines.push("SERVICIOS Y AMENIDADES");
    property.amenities.forEach(item => lines.push("• " + item));
    lines.push("");
  }

  if (property.services) {
    lines.push("INCLUYE");
    lines.push(property.services);
    lines.push("");
  }

  lines.push("UBICACIÓN");
  lines.push(
    [property.zone, property.city || "Tulum"].filter(Boolean).join(", ")
  );

  if (property.maps_url) {
    lines.push(property.maps_url);
  }

  if (property.photos_url) {
    lines.push("");
    lines.push("FOTOS DE LA PROPIEDAD");
    lines.push(property.photos_url);
  }

  lines.push("");
  lines.push("AMA Real Estate | Tu puerta al paraíso en Tulum");

  return lines.join("\n");
}

/* COPIAR TEXTO */

async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");

  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";

  document.body.appendChild(textarea);
  textarea.select();

  const copied = document.execCommand("copy");

  document.body.removeChild(textarea);

  if (!copied) {
    throw new Error("No se pudo copiar el texto.");
  }
}

async function load() {
  if (!db) {
    $("cards").innerHTML =
      '<div class="empty">El catálogo está preparado. Revisá la configuración de Supabase en config.js.</div>';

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

    $("resultsCount").textContent = "Error al cargar";
    return;
  }

  properties = data || [];
  render();
}

function render() {
  const zone = norm($("zone").value);
  const bedrooms = $("bedroomsFilter").value;
  const kind = $("kind").value;
  const operation = $("operation").value;
  const maxPrice = $("maxPrice").value;
  const pet = $("petFriendly").value;

  let list = properties.filter(property => {
    const propertyOperation = property.operation || "renta";
    const friendly = isPetFriendly(property);
    const price = Number(property.price || 0);

    const statusMatches = showRented
      ? property.status === "rented"
      : property.status === "available";

    const zoneMatches =
      !zone || norm(property.zone).includes(zone);

    const categoryMatches =
      property.category === "largo";

    const bedroomsMatches =
      !bedrooms || property.bedrooms === bedrooms;

    const kindMatches =
      !kind || property.kind === kind;

    const operationMatches =
      !operation || propertyOperation === operation;

    let priceMatches = true;

    if (maxPrice === "mas25") {
      priceMatches = price > 25000;
    } else if (maxPrice) {
      priceMatches = price <= Number(maxPrice);
    }

    const petMatches =
      !pet ||
      (pet === "tengo" && friendly) ||
      (pet === "no_tengo" && !friendly);

    const amenitiesMatch = [...activeAmenities].every(
      amenity => (property.amenities || []).includes(amenity)
    );

    return (
      statusMatches &&
      zoneMatches &&
      categoryMatches &&
      bedroomsMatches &&
      kindMatches &&
      operationMatches &&
      priceMatches &&
      petMatches &&
      amenitiesMatch
    );
  });

  const bedroomOrder = {
    "Estudio": 0,
    "1 recámara": 1,
    "2 recámaras": 2,
    "3 recámaras": 3,
    "4 recámaras": 4
  };

  list.sort((a, b) =>
    (bedroomOrder[a.bedrooms] ?? 99) -
    (bedroomOrder[b.bedrooms] ?? 99) ||
    Number(a.price) - Number(b.price)
  );

  $("resultsCount").textContent =
    `${list.length} ${list.length === 1 ? "propiedad" : "propiedades"}`;

  $("viewMode").textContent = showRented
    ? "Propiedades rentadas"
    : "Propiedades disponibles";

  $("cards").innerHTML = list.length
    ? list.map(property => {
        const images = (property.cover_url || "")
          .split(/\r?\n/)
          .map(url => imageUrl(url.trim()))
          .filter(Boolean)
          .slice(0, 5);

        const firstImage = images[0] ||
          "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=900&q=80";

        const operationType = property.operation || "renta";

        const priceLabel = operationType === "renta"
          ? '<small>/ mes</small>'
          : "";

        const durationLabel = operationType === "renta"
          ? '<div class="duration-label">LARGO PLAZO</div>'
          : "";

        const propertyName = property.name +
          (property.unit ? " · " + property.unit : "");

        const whatsappNumber =
          property.whatsapp || cfg.WHATSAPP || "";

        const whatsappMessage = encodeURIComponent(
          `Hola, me interesa ${property.name} en ${property.zone}. ¿Me compartís más información?`
        );

        return `
          <article class="property">

            <div
              class="property-image"
              data-images='${esc(JSON.stringify(images))}'
              data-index="0"
              style="background-image:url('${esc(firstImage)}')"
            >

              ${property.badge
                ? `<span class="tag">${esc(property.badge)}</span>`
                : ""}

              ${images.length > 1
                ? `
                  <button type="button" class="gallery-arrow gallery-prev" aria-label="Foto anterior">‹</button>
                  <button type="button" class="gallery-arrow gallery-next" aria-label="Foto siguiente">›</button>
                  <span class="gallery-count">1 / ${images.length}</span>
                `
                : ""}

            </div>

            <div class="property-body">

              <div class="property-meta">
                ${esc(property.city || "Tulum")}
                · ${esc(property.zone)}
                · ${esc(property.kind)}
                ${property.bedrooms ? " · " + esc(property.bedrooms) : ""}
              </div>

              <h3>${esc(propertyName)}</h3>

              <div class="price">
                ${money(property.price)}
                ${priceLabel}
              </div>

              <p>${esc(property.description || "Consultá para conocer más detalles.")}</p>

              <div class="chips">
                ${(property.amenities || [])
                  .slice(0, 5)
                  .map(amenity => `<span class="chip">${esc(amenity)}</span>`)
                  .join("")}
              </div>

              ${property.services
                ? `<p>Incluye: ${esc(property.services)}</p>`
                : ""}

              ${durationLabel}

              <div class="property-actions">

                <a
                  target="_blank"
                  rel="noreferrer"
                  href="https://wa.me/${esc(whatsappNumber)}?text=${whatsappMessage}"
                >
                  Consultar por WhatsApp
                </a>

                ${property.maps_url
                  ? `<a target="_blank" rel="noreferrer" href="${esc(property.maps_url)}">Ubicación →</a>`
                  : ""}

                ${property.photos_url
                  ? `<a target="_blank" rel="noreferrer" href="${esc(property.photos_url)}">Fotos →</a>`
                  : ""}

              </div>

              <div class="copy-property">
                <button
                  type="button"
                  class="copy-property-btn"
                  data-copy="${esc(property.id)}"
                >
                  <span class="copy-icon">▣</span>
                  Copiar para enviar
                </button>
              </div>

              ${isAdmin
                ? `
                  <div class="admin-actions">
                    <button type="button" data-edit="${esc(property.id)}">Editar</button>
                    <button type="button" data-delete="${esc(property.id)}">Eliminar</button>
                  </div>
                `
                : ""}

            </div>
          </article>
        `;
      }).join("")
    : '<div class="empty">No encontramos propiedades con esos filtros. Probá modificar tu búsqueda.</div>';
}

/* FILTROS */

[
  "zone",
  "bedroomsFilter",
  "kind",
  "operation",
  "maxPrice",
  "petFriendly"
].forEach(id => {
  $(id).addEventListener("change", render);
});

$("applyFilters").onclick = render;

$("clearFilters").onclick = () => {
  $("zone").value = "";
  $("bedroomsFilter").value = "";
  $("kind").value = "";
  $("operation").value = "";
  $("maxPrice").value = "";
  $("petFriendly").value = "";

  activeAmenities.clear();

  document.querySelectorAll(".amenity").forEach(button => {
    button.classList.remove("active");
  });

  render();
};

/* PROPIEDADES RENTADAS: SOLO ADMIN */

function updateRentedButton() {
  $("rentedToggle").classList.toggle("hidden", !isAdmin);

  if (!isAdmin) {
    showRented = false;
  }

  $("rentedToggle").textContent = showRented
    ? "Ver disponibles"
    : "Ver rentados";
}

$("rentedToggle").onclick = () => {
  if (!isAdmin) return;

  showRented = !showRented;
  updateRentedButton();
  render();
};

/* ACCESO ADMINISTRADOR */

$("adminOpen").onclick = () => {
  if (isAdmin) {
    $("adminBar").classList.toggle("hidden");
  } else {
    $("authDialog").showModal();
  }
};

$("loginForm").onsubmit = async event => {
  event.preventDefault();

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
  showRented = false;

  $("authDialog").close();
  $("adminBar").classList.remove("hidden");

  updateRentedButton();
  render();
};

$("logout").onclick = async () => {
  if (db) {
    await db.auth.signOut();
  }

  isAdmin = false;
  showRented = false;

  $("adminBar").classList.add("hidden");

  updateRentedButton();
  render();
};

/* FORMULARIO ADMINISTRADOR */

$("addProperty").onclick = () => openEditor();

$("editorClose").onclick = $("cancelEdit").onclick = () => {
  $("editorDialog").close();
};

function openEditor(property = null) {
  $("propertyForm").reset();

  $("propertyId").value = property?.id || "";

  $("formTitle").textContent = property
    ? "Editar propiedad"
    : "Agregar propiedad";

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
    pOperation: "operation",
    pStatus: "status",
    pBadge: "badge"
  };

  for (const [id, field] of Object.entries(fields)) {
    let value = property?.[field] ?? "";

    if (field === "city" && !value) {
      value = "Tulum";
    }

    if (field === "kind" && !value) {
      value = "Departamento";
    }

    if (field === "category" && !value) {
      value = "largo";
    }

    if (field === "operation" && !value) {
      value = "renta";
    }

    if (field === "status" && !value) {
      value = "available";
    }

    if (field === "amenities") {
      value = (value || []).join(", ");
    }

    $(id).value = value;
  }

  $("saveError").textContent = "";

  $("editorDialog").showModal();
}

/* GALERÍA Y ACCIONES DE LAS TARJETAS */

$("cards").addEventListener("click", async event => {
  const copyButton = event.target.closest("[data-copy]");

  if (copyButton) {
    const property = properties.find(
      item => String(item.id) === copyButton.dataset.copy
    );

    if (!property) return;

    try {
      const message = createPropertyMessage(property);

      await copyTextToClipboard(message);

      const originalText = copyButton.innerHTML;

      copyButton.innerHTML = "✓ Copiado correctamente";
      copyButton.classList.add("copied");

      setTimeout(() => {
        copyButton.innerHTML = originalText;
        copyButton.classList.remove("copied");
      }, 2000);

    } catch (error) {
      alert("No se pudo copiar el texto. Intentá nuevamente.");
    }

    return;
  }

  const arrow = event.target.closest(".gallery-arrow");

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

  const editButton = event.target.closest("[data-edit]");
  const deleteButton = event.target.closest("[data-delete]");

  if (editButton && isAdmin) {
    const property = properties.find(
      item => String(item.id) === editButton.dataset.edit
    );

    if (property) {
      openEditor(property);
    }
  }

  if (deleteButton && isAdmin) {
    if (!confirm("¿Eliminar esta propiedad? Esta acción no se puede deshacer.")) {
      return;
    }

    const { error } = await db
      .from("properties")
      .delete()
      .eq("id", deleteButton.dataset.delete);

    if (error) {
      alert(error.message);
    } else {
      await load();
    }
  }
});

/* GUARDAR Y ACTUALIZAR PROPIEDADES */

$("propertyForm").onsubmit = async event => {
  event.preventDefault();

  if (!db || !isAdmin) {
    $("saveError").textContent =
      "No hay una sesión de administrador activa.";
    return;
  }

  const id = $("propertyId").value;

  const row = {
    name: $("pName").value.trim(),
    unit: $("pUnit").value.trim(),
    zone: $("pZone").value.trim(),
    city: $("pCity").value.trim(),
    kind: $("pKind").value,
    bedrooms: $("pBedrooms").value,
    price: Number($("pPrice").value),
    description: $("pDescription").value.trim(),

    amenities: $("pAmenities").value
      .split(",")
      .map(value => value.trim())
      .filter(Boolean),

    services: $("pServices").value.trim(),
    photos_url: $("pPhotos").value.trim(),
    cover_url: $("pCover").value.trim(),
    maps_url: $("pMaps").value.trim(),
    whatsapp: $("pWhatsapp").value.trim(),

    category: $("pCategory").value,
    operation: $("pOperation").value || "renta",
    status: $("pStatus").value,
    badge: $("pBadge").value
  };

  const result = id
    ? await db.from("properties").update(row).eq("id", id)
    : await db.from("properties").insert(row);

  if (result.error) {
    $("saveError").textContent =
      "No se pudo guardar: " + result.error.message;
    return;
  }

  $("editorDialog").close();

  await load();
};

/* INICIO */

updateRentedButton();

(async () => {
  await load();
})();
