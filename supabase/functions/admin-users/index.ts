import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const roleNames = ["administrador", "empleado", "cliente"] as const;

Deno.serve(async (req) => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...cors, "Content-Type": "application/json" },
  });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "Debes iniciar sesión." }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const configuredSecretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  let serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (configuredSecretKeys) {
    try { serviceKey = JSON.parse(configuredSecretKeys)["default"] ?? serviceKey; }
    catch { return json({ error: "La configuración segura de Supabase no es válida." }, 500); }
  }
  if (!url || !serviceKey) return json({ error: "Faltan secretos de Supabase en la función." }, 500);

  const adminDb = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await adminDb.auth.getUser(authorization.slice("Bearer ".length));
  if (authError || !authData.user) return json({ error: "Sesión no válida." }, 401);
  const callerId = authData.user.id;
  const { data: caller, error: callerError } = await adminDb.from("usuarios")
    .select("id_rol,esta_activo").eq("id_usuario", callerId).maybeSingle();
  if (callerError || !caller || !caller.esta_activo) return json({ error: "La cuenta está inactiva." }, 403);
  const { data: callerRole } = await adminDb.from("roles").select("nombre_rol").eq("id_rol", caller.id_rol).maybeSingle();
  const role = callerRole?.nombre_rol as string | undefined;
  if (!role) return json({ error: "La cuenta no tiene un rol válido." }, 403);

  let body: {
    action?: string; userId?: string; fullName?: string; role?: string; phone?: string;
    isActive?: boolean; messageId?: string; status?: string;
  };
  try { body = await req.json(); } catch { return json({ error: "Solicitud JSON no válida." }, 400); }

  if (body.action === "list_contact_messages" || body.action === "set_contact_message_state") {
    if (!(["administrador", "empleado"] as string[]).includes(role)) return json({ error: "Acceso reservado al personal." }, 403);
    if (body.action === "set_contact_message_state") {
      if (!body.messageId || !["nuevo", "leido", "resuelto"].includes(body.status || "")) return json({ error: "Estado o mensaje no válidos." }, 400);
      const { error } = await adminDb.from("mensajes_contacto").update({
        estado_mensaje: body.status,
        fecha_respuesta: body.status === "resuelto" ? new Date().toISOString() : null,
      }).eq("id_mensaje", body.messageId);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }
    const [{ data: messages, error }, authUsers] = await Promise.all([
      adminDb.from("mensajes_contacto").select("id_mensaje,usuario_id,descripcion,estado_mensaje,fecha_envio,fecha_respuesta").order("fecha_envio", { ascending: false }),
      listAuthUsers(adminDb),
    ]);
    if (error) return json({ error: "No se pudieron cargar los mensajes." }, 500);
    if (authUsers instanceof Error) return json({ error: authUsers.message }, 500);
    const accounts = new Map(authUsers.map((user) => [user.id, user]));
    return json({ messages: (messages ?? []).map((message) => {
      const account = accounts.get(message.usuario_id);
      return {
        ...message,
        nombre_autor: String(account?.user_metadata?.full_name || account?.email?.split("@")[0] || "Cliente"),
        correo_autor: account?.email || "",
      };
    }) });
  }

  if (body.action === "list") {
    if (!["administrador", "empleado"].includes(role || "")) return json({ error: "Acceso reservado al personal." }, 403);
    const authUsers = await listAuthUsers(adminDb);
    if (authUsers instanceof Error) return json({ error: "No se pudieron consultar las cuentas." }, 500);
    const [{ data: users, error: usersError }, { data: roles, error: rolesError }, { data: orders, error: ordersError }] = await Promise.all([
      adminDb.from("usuarios").select("id_usuario,id_rol,telefono,esta_activo,fecha_creacion"),
      adminDb.from("roles").select("id_rol,nombre_rol"),
      adminDb.from("pedidos").select("usuario_id,total,estado_pedido,estado_pago"),
    ]);
    if (usersError || rolesError || ordersError) return json({ error: "No se pudieron cargar los datos de las cuentas." }, 500);
    const roleById = new Map((roles ?? []).map((item) => [item.id_rol, item.nombre_rol]));
    const profileById = new Map((users ?? []).map((user) => [user.id_usuario, user]));
    const totals = new Map<string, { count: number; total: number }>();
    for (const order of orders ?? []) {
      const current = totals.get(order.usuario_id) ?? { count: 0, total: 0 };
      if (order.estado_pedido !== "cancelled") {
        current.count += 1;
        if (order.estado_pago === "confirmed") current.total += Number(order.total) || 0;
      }
      totals.set(order.usuario_id, current);
    }
    return json({ users: authUsers.map((account) => {
      const profile = profileById.get(account.id);
      const purchases = totals.get(account.id) ?? { count: 0, total: 0 };
      return {
        id: account.id,
        email: account.email ?? "",
        created_at: profile?.fecha_creacion ?? account.created_at,
        full_name: String(account.user_metadata?.full_name || ""),
        phone: profile?.telefono ?? "",
        role_id: profile?.id_rol ?? null,
        role: profile ? roleById.get(profile.id_rol) ?? "cliente" : "cliente",
        is_active: profile?.esta_activo ?? !account.banned_until,
        order_count: purchases.count,
        purchase_total: purchases.total,
      };
    }) });
  }

  if (role !== "administrador") return json({ error: "Acceso denegado: solo administradores activos." }, 403);

  const targetId = body.userId;
  if (!targetId || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(targetId)) return json({ error: "Identificador de usuario no válido." }, 400);

  if (body.action === "update") {
    const fullName = String(body.fullName ?? "").trim();
    const newRole = String(body.role ?? "").trim();
    const phone = String(body.phone ?? "").trim().slice(0, 40);
    const isActive = body.isActive !== false;
    if (fullName.length < 2 || fullName.length > 120) return json({ error: "El nombre debe tener entre 2 y 120 caracteres." }, 400);
    if (!(roleNames as readonly string[]).includes(newRole)) return json({ error: "Rol no válido." }, 400);
    const [{ data: target, error: targetError }, { data: roleRecord, error: roleError }] = await Promise.all([
      adminDb.from("usuarios").select("id_rol,esta_activo").eq("id_usuario", targetId).maybeSingle(),
      adminDb.from("roles").select("id_rol,nombre_rol").eq("nombre_rol", newRole).maybeSingle(),
    ]);
    if (targetError || !target) return json({ error: "No se encontró el usuario." }, 404);
    if (roleError || !roleRecord) return json({ error: "No se encontró el rol." }, 400);
    const { data: oldRole } = await adminDb.from("roles").select("nombre_rol").eq("id_rol", target.id_rol).maybeSingle();
    if (targetId === callerId && !isActive) return json({ error: "No puedes desactivar tu propia cuenta administrativa." }, 400);
    if (oldRole?.nombre_rol === "administrador" && target.esta_activo && (newRole !== "administrador" || !isActive)) {
      const { count, error } = await adminDb.from("usuarios").select("id_usuario", { count: "exact", head: true }).eq("id_rol", target.id_rol).eq("esta_activo", true);
      if (error) return json({ error: "No se pudo verificar el último administrador." }, 500);
      if ((count ?? 0) <= 1) return json({ error: "No puedes desactivar o cambiar el rol del último administrador activo." }, 409);
    }
    const { data: authTarget, error: authGetError } = await adminDb.auth.admin.getUserById(targetId);
    if (authGetError || !authTarget.user) return json({ error: "No se encontró la cuenta de Auth." }, 404);
    const previousMetadata = authTarget.user.user_metadata ?? {};
    const { error: authUpdateError } = await adminDb.auth.admin.updateUserById(targetId, {
      user_metadata: { ...previousMetadata, full_name: fullName },
      ban_duration: isActive ? "none" : "876000h",
    });
    if (authUpdateError) return json({ error: "No se pudo actualizar Auth: " + authUpdateError.message }, 400);
    const { error } = await adminDb.from("usuarios").update({
      telefono: phone || null, id_rol: roleRecord.id_rol, esta_activo: isActive,
      fecha_actualizacion: new Date().toISOString(),
    }).eq("id_usuario", targetId);
    if (error) {
      await adminDb.auth.admin.updateUserById(targetId, {
        user_metadata: previousMetadata,
        ban_duration: target.esta_activo ? "none" : "876000h",
      });
      return json({ error: error.message }, 400);
    }
    return json({ ok: true });
  }

  if (body.action === "delete") {
    if (targetId === callerId) return json({ error: "No puedes eliminar tu propia cuenta administrativa." }, 400);
    const { data: target, error: targetError } = await adminDb.from("usuarios").select("id_rol").eq("id_usuario", targetId).maybeSingle();
    if (targetError || !target) return json({ error: "No se encontró el usuario." }, 404);
    const { data: targetRole } = await adminDb.from("roles").select("nombre_rol").eq("id_rol", target.id_rol).maybeSingle();
    if (targetRole?.nombre_rol === "administrador") {
      const { count, error } = await adminDb.from("usuarios").select("id_usuario", { count: "exact", head: true }).eq("id_rol", target.id_rol);
      if (error) return json({ error: "No se pudo comprobar el número de administradores." }, 500);
      if ((count ?? 0) <= 1) return json({ error: "No puedes eliminar al último administrador." }, 409);
    }
    const dependencies = await Promise.all([
      adminDb.from("pedidos").select("id_pedido", { count: "exact", head: true }).eq("usuario_id", targetId),
      adminDb.from("mensajes_contacto").select("id_mensaje", { count: "exact", head: true }).eq("usuario_id", targetId),
      adminDb.from("resenas").select("id_resena", { count: "exact", head: true }).eq("usuario_id", targetId),
    ]);
    if (dependencies.some((item) => item.error)) return json({ error: "No se pudieron comprobar los datos asociados a la cuenta." }, 500);
    if (dependencies.some((item) => (item.count ?? 0) > 0)) return json({ error: "La cuenta conserva pedidos, mensajes o reseñas y no se puede eliminar sin perder historial." }, 409);
    const { error: deleteError } = await adminDb.auth.admin.deleteUser(targetId);
    if (deleteError) return json({ error: deleteError.message }, 400);
    return json({ ok: true });
  }

  return json({ error: "Acción no reconocida." }, 400);
});

async function listAuthUsers(client: ReturnType<typeof createClient>) {
  const users: Array<{ id: string; email?: string; created_at: string; user_metadata?: Record<string, unknown>; banned_until?: string | null }> = [];
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return error;
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }
  return users;
}
