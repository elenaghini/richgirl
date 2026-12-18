import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version, x-supabase-client-platform, x-supabase-client-runtime, x-supabase-client-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !serviceKey) return reply({ error: "Konfigurasi secrets Supabase belum lengkap. Periksa SUPABASE_URL, SUPABASE_ANON_KEY, dan SUPABASE_SERVICE_ROLE_KEY pada Edge Function Secrets." }, 500);
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return reply({ error: "Unauthorized" }, 401);

    const authClient = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: { user: caller }, error: authError } = await authClient.auth.getUser(token);
    if (authError || !caller) return reply({ error: "Sesi login tidak valid." }, 401);

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: callerProfile, error: profileError } = await admin
      .from("profiles").select("role,is_active").eq("id", caller.id).maybeSingle();
    if (profileError || callerProfile?.role !== "admin" || callerProfile?.is_active === false)
      return reply({ error: "Hanya Admin aktif yang boleh mengelola akun Sales." }, 403);

    const body = await req.json();
    const action = String(body.action || "");
    if (action === "create") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const full_name = String(body.full_name || "").trim();
      const username = String(body.username || "").trim();
      if (!email || !full_name || !username || password.length < 8)
        return reply({ error: "Nama, username, email, dan password minimal 8 karakter wajib diisi." }, 400);
      const { data, error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true,
        user_metadata: { full_name, username, role: "sales" },
      });
      if (error) return reply({ error: error.message }, 400);
      const { error: upsertError } = await admin.from("profiles").upsert({
        id: data.user.id, full_name, username, email,
        phone: String(body.phone || ""), role: "sales", is_active: body.is_active !== false,
      }, { onConflict: "id" });
      if (upsertError) {
        await admin.auth.admin.deleteUser(data.user.id);
        return reply({ error: `Profil Sales gagal dibuat: ${upsertError.message}` }, 400);
      }
      return reply({ ok: true, user_id: data.user.id });
    }

    const userId = String(body.user_id || "");
    if (!userId) return reply({ error: "user_id wajib diisi." }, 400);
    const { data: target, error: targetError } = await admin.from("profiles")
      .select("id,role").eq("id", userId).maybeSingle();
    if (targetError || !target || target.role !== "sales")
      return reply({ error: "Akun Sales tidak ditemukan." }, 404);

    if (action === "delete") {
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) return reply({ error: error.message }, 400);
      return reply({ ok: true });
    }
    if (action === "update_password") {
      const password = String(body.password || "");
      if (password.length < 8) return reply({ error: "Password minimal 8 karakter." }, 400);
      const { error } = await admin.auth.admin.updateUserById(userId, { password });
      if (error) return reply({ error: error.message }, 400);
    } else if (action === "update_profile") {
      const email = String(body.email || "").trim().toLowerCase();
      const { error } = await admin.auth.admin.updateUserById(userId, { email, email_confirm: true });
      if (error) return reply({ error: error.message }, 400);
    } else {
      return reply({ error: "Aksi tidak dikenal." }, 400);
    }

    const patch: Record<string, unknown> = {
      full_name: String(body.full_name || "").trim(),
      username: String(body.username || "").trim(),
      email: String(body.email || "").trim().toLowerCase(),
      phone: String(body.phone || ""),
      is_active: body.is_active !== false,
    };
    const { error: updateError } = await admin.from("profiles").update(patch).eq("id", userId);
    if (updateError) return reply({ error: updateError.message }, 400);
    return reply({ ok: true });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Unexpected error" }, 500);
  }
});
