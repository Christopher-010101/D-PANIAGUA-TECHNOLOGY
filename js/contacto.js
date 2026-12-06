(() => {
  const form = document.querySelector("#contactForm");
  if (!form) return;
  const identity = document.querySelector("#contactIdentity");
  const submit = form.querySelector('[type="submit"]');
  const fields = [...form.querySelectorAll(".field")];
  const db = window.DP?.db;
  let user = null;

  function setFieldsVisible(visible) {
    fields.forEach((field) => field.classList.toggle("hidden", !visible));
  }

  async function refreshIdentity() {
    if (!db) {
      identity.textContent = "Conecta Supabase e inicia sesión para enviar un mensaje.";
      setFieldsVisible(false);
      submit.disabled = true;
      return;
    }
    const result = await db.auth.getUser();
    user = result.data?.user || null;
    if (result.error || !user) {
      const next = encodeURIComponent("contacto.html");
      identity.innerHTML = `Para escribirnos, <a href="login.html?next=${next}">inicia sesión en tu cuenta</a>.`;
      setFieldsVisible(false);
      submit.disabled = true;
      return;
    }
    const name = String(user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split("@")[0] || "Cliente").trim();
    form.elements.namedItem("nombre").value = name;
    form.elements.namedItem("correo").value = user.email || "";
    identity.textContent = "El nombre y el correo se toman de tu cuenta.";
    setFieldsVisible(true);
    submit.disabled = false;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!db) return window.DP.toast("Conecta Supabase para enviar el mensaje.");
    const auth = await db.auth.getUser();
    user = auth.data?.user || null;
    if (auth.error || !user) return refreshIdentity();
    const descripcion = String(new FormData(form).get("descripcion") || "").trim();
    if (descripcion.length < 10) return window.DP.toast("Escribe al menos 10 caracteres.");
    submit.disabled = true;
    const { error } = await db.from("mensajes_contacto").insert({ usuario_id: user.id, descripcion });
    submit.disabled = false;
    if (error) return window.DP.toast("No se pudo enviar: " + error.message);
    form.reset();
    await refreshIdentity();
    window.DP.toast("Mensaje enviado. Gracias por contactarnos.");
  });

  refreshIdentity();
})();
