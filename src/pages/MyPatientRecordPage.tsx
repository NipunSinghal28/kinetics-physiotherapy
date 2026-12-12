import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "../lib/supabase";

export default function MyPatientRecordPage() {
  const [patientId, setPatientId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError || !authData.user) throw new Error("Please sign in again.");
        const { data, error: patientError } = await supabase.from("patients")
          .select("id").eq("auth_user_id", authData.user.id).maybeSingle();
        if (patientError) throw patientError;
        if (!data) throw new Error("No patient record is linked to this login. Please contact the clinic.");
        if (active) setPatientId(data.id);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Unable to load your patient record.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, []);

  if (loading) return <div className="login-loading">Loading your record...</div>;
  if (error) return <div className="login-loading"><p>{error}</p><a href="/dashboard">Return to dashboard</a></div>;
  if (patientId) return <Navigate to={`/dashboard/my-record/${patientId}`} replace />;
  return null;
}
