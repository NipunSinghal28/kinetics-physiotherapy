import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  let patientUserId: string | null = null;
  let adminClient: ReturnType<typeof createClient> | null = null;

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const siteUrl = Deno.env.get("SITE_URL");
    if (!supabaseUrl || !anonKey || !serviceRoleKey || !siteUrl) {
      return json({ error: "Server configuration is incomplete. Set SITE_URL and Supabase secrets." }, 500);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Authentication required." }, 401);

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return json({ error: "Invalid session." }, 401);

    adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: profile, error: profileError } = await adminClient
      .from("profiles").select("role").eq("id", user.id).single();
    if (profileError || !profile || !["clinic_admin", "doctor", "clinic_staff"].includes(profile.role)) {
      return json({ error: "You are not authorized to register patients." }, 403);
    }

    const body = await req.json();
    const fullName = typeof body.full_name === "string" ? body.full_name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    if (!fullName || fullName.length > 100 || !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: "A valid patient name and email are required." }, 400);
    }
    if (phone.length > 20 || (phone && !/^[0-9+\-\s()]{7,20}$/.test(phone))) {
      return json({ error: "Please provide a valid phone number." }, 400);
    }

    const dateOfBirth = body.date_of_birth || null;
    const gender = body.gender || null;
    const address = typeof body.address === "string" ? body.address.trim() || null : null;
    const emergencyName = typeof body.emergency_contact_name === "string" ? body.emergency_contact_name.trim() || null : null;
    const emergencyPhone = typeof body.emergency_contact_phone === "string" ? body.emergency_contact_phone.trim() || null : null;
    if (gender && !["male", "female", "other", "prefer_not_to_say"].includes(gender)) {
      return json({ error: "Invalid gender value." }, 400);
    }
    if (dateOfBirth && (typeof dateOfBirth !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth))) {
      return json({ error: "Invalid date of birth." }, 400);
    }

    // Prevent accidental duplicate records for the same email.
    const { data: existingPatient, error: existingError } = await adminClient
      .from("patients").select("id").ilike("email", email).is("archived_at", null).maybeSingle();
    if (existingError) throw existingError;
    if (existingPatient) return json({ error: "A patient with this email already exists. Open the existing patient record instead." }, 409);

    const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
      data: { full_name: fullName, account_type: "patient" },
      redirectTo: `${siteUrl.replace(/\/$/, "")}/reset-password`,
    });
    if (inviteError || !inviteData.user) return json({ error: inviteError?.message ?? "Unable to create patient account." }, 400);
    patientUserId = inviteData.user.id;

    const { error: profileUpsertError } = await adminClient.from("profiles").upsert({
      id: patientUserId, full_name: fullName, phone: phone || null, role: "patient",
    }, { onConflict: "id" });
    if (profileUpsertError) throw new Error("Unable to create patient profile.");

    const { data: patient, error: patientError } = await adminClient.from("patients").insert({
      full_name: fullName, email, phone: phone || null, date_of_birth: dateOfBirth,
      gender, address, emergency_contact_name: emergencyName,
      emergency_contact_phone: emergencyPhone, created_by: user.id, auth_user_id: patientUserId,
    }).select("id").single();
    if (patientError || !patient) throw new Error("Unable to create patient record.");

    return json({ success: true, message: "Patient registered and invitation sent.", patient_id: patient.id }, 201);
  } catch (error) {
    console.error("Patient registration error:", error);
    if (patientUserId && adminClient) {
      await adminClient.auth.admin.deleteUser(patientUserId);
    }
    return json({ error: error instanceof Error ? error.message : "Unexpected registration error." }, 500);
  }
});
