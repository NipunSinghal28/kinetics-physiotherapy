import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  const respond = (body: object, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return respond({ error: "Authentication required." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const siteUrl = Deno.env.get("SITE_URL");
    if (!supabaseUrl || !anonKey || !serviceRoleKey || !siteUrl) {
      return respond({ error: "Server configuration is incomplete. Set SITE_URL and Supabase secrets." }, 500);
    }

    const token = authorization.slice("Bearer ".length);
    const authClient = createClient(supabaseUrl, anonKey);
    const { data: userData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !userData.user) return respond({ error: "Invalid or expired session." }, 401);

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: caller, error: profileError } = await adminClient
      .from("profiles").select("role").eq("id", userData.user.id).single();
    if (profileError || !["clinic_admin", "doctor"].includes(caller?.role)) {
      return respond({ error: "Only doctors and clinic admins can create staff accounts." }, 403);
    }

    const body = await req.json();
    const fullName = typeof body.full_name === "string" ? body.full_name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const role = body.role;

    if (!fullName || fullName.length > 120) return respond({ error: "Enter a valid staff name." }, 400);
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return respond({ error: "Enter a valid email address." }, 400);
    }
    if (phone.length > 30) return respond({ error: "Phone number is too long." }, 400);
    if (!["doctor", "clinic_staff"].includes(role)) return respond({ error: "Invalid staff role." }, 400);

    const redirectTo = `${siteUrl.replace(/\/$/, "")}/reset-password`;
    const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
      data: { full_name: fullName },
      redirectTo,
    });
    if (inviteError || !inviteData.user) {
      return respond({ error: inviteError?.message ?? "Unable to invite staff member." }, 400);
    }

    const { error: updateError } = await adminClient.from("profiles").upsert({
      id: inviteData.user.id,
      full_name: fullName,
      phone: phone || null,
      role,
    }, { onConflict: "id" });

    if (updateError) {
      await adminClient.auth.admin.deleteUser(inviteData.user.id);
      return respond({ error: "Could not configure the staff profile." }, 500);
    }

    return respond({
      success: true,
      message: "Staff invitation sent successfully.",
      staff: { id: inviteData.user.id, full_name: fullName, email, phone, role },
    });
  } catch (error) {
    console.error("Staff creation error:", error);
    return respond({ error: "An unexpected server error occurred." }, 500);
  }
});
