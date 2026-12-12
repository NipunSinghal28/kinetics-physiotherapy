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
    const siteUrl = Deno.env.get("SITE_URL");
    if (!siteUrl) return respond({ error: "SITE_URL is not configured." }, 500);

    const token = authorization.slice("Bearer ".length);
    const auth = createClient(url, anonKey);
    const { data: authData, error: authError } = await auth.auth.getUser(token);
    if (authError || !authData.user) return respond({ error: "Invalid or expired session." }, 401);

    const db = createClient(url, serviceKey);
    const { data: caller, error: callerError } = await db.from("profiles")
      .select("role").eq("id", authData.user.id).single();
    if (callerError || !["clinic_admin", "doctor", "clinic_staff"].includes(caller?.role)) {
      return respond({ error: "You are not authorised to invite patient accounts." }, 403);
    }

    const { patient_id } = await req.json();
    if (typeof patient_id !== "string" || !/^[0-9a-f-]{36}$/i.test(patient_id)) {
      return respond({ error: "Invalid patient record." }, 400);
    }

    const { data: patient, error: patientError } = await db.from("patients")
      .select("id, full_name, email, phone, auth_user_id")
      .eq("id", patient_id).maybeSingle();
    if (patientError) throw patientError;
    if (!patient) return respond({ error: "Patient record not found." }, 404);
    if (!patient.email) return respond({ error: "Add an email address to this patient record first." }, 400);
    if (patient.auth_user_id) return respond({ error: "This patient already has portal access." }, 409);

    const { data: inviteData, error: inviteError } = await db.auth.admin.inviteUserByEmail(patient.email, {
      data: { full_name: patient.full_name, account_type: "patient" },
      redirectTo: `${siteUrl.replace(/\/$/, "")}/reset-password`,
    });
    if (inviteError || !inviteData.user) {
      return respond({ error: inviteError?.message ?? "Unable to send the patient invitation." }, 400);
    }

    const { error: profileError } = await db.from("profiles").upsert({
      id: inviteData.user.id,
      full_name: patient.full_name,
      phone: patient.phone,
      role: "patient",
    }, { onConflict: "id" });
    if (profileError) {
      await db.auth.admin.deleteUser(inviteData.user.id);
      return respond({ error: "Unable to create the patient login profile." }, 500);
    }

    const { data: linkedPatient, error: linkError } = await db.from("patients")
      .update({ auth_user_id: inviteData.user.id })
      .eq("id", patient.id).is("auth_user_id", null).select("id").maybeSingle();
    if (linkError || !linkedPatient) {
      await db.auth.admin.deleteUser(inviteData.user.id);
      await db.from("profiles").delete().eq("id", inviteData.user.id);
      return respond({ error: "Unable to link the login to the patient record." }, 500);
    }

    return respond({ success: true, message: `Patient portal invitation sent to ${patient.email}.` });
  } catch (error) {
    console.error("Patient invitation error:", error);
    return respond({ error: "An unexpected error occurred while inviting the patient." }, 500);
  }
});
