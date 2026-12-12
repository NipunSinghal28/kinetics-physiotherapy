import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  const respond = (body: object, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return respond({ error: "Authentication required." }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const token = authorization.slice("Bearer ".length);
    const auth = createClient(url, anonKey);
    const { data: authData, error: authError } = await auth.auth.getUser(token);
    if (authError || !authData.user) return respond({ error: "Invalid or expired session." }, 401);

    const db = createClient(url, serviceKey);
    const { data: profile, error: profileError } = await db.from("profiles")
      .select("role").eq("id", authData.user.id).single();
    if (profileError || !["clinic_admin", "doctor"].includes(profile?.role)) {
      return respond({ error: "Only doctors and clinic admins can review requests." }, 403);
    }

    const { request_id, status } = await req.json();
    if (typeof request_id !== "string" || !/^[0-9a-f-]{36}$/i.test(request_id)) return respond({ error: "Invalid request." }, 400);
    if (!["contacted", "approved", "rejected"].includes(status)) return respond({ error: "Invalid review status." }, 400);

    if (status === "approved") {
      const { data, error } = await db.rpc("approve_appointment_request", {
        p_request_id: request_id,
        p_reviewer_id: authData.user.id,
      });
      if (error) {
        console.error("Request approval failed:", error);
        return respond({ error: error.message || "Unable to approve this request." }, 409);
      }
      return respond({ success: true, message: "Request approved and appointment created.", result: data });
    }

    const { data: updated, error } = await db.from("appointment_requests").update({
      status,
      reviewed_by: authData.user.id,
      reviewed_at: new Date().toISOString(),
    }).eq("id", request_id).in("status", ["pending", "contacted"]).select("id").maybeSingle();
    if (error) throw error;
    if (!updated) return respond({ error: "This request has already been reviewed." }, 409);
    return respond({ success: true, message: `Request marked as ${status}.` });
  } catch (error) {
    console.error("Request review error:", error);
    return respond({ error: "Unable to update the appointment request." }, 500);
  }
});
