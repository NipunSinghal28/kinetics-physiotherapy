
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type DashboardStats = {
  totalPatients: number;
  todayAppointments: number;
  treatmentRecords: number;
  staffMembers: number;
};

export default function DashboardHome({ userRole = "clinic_admin" }: { userRole?: "clinic_admin" | "doctor" | "clinic_staff" | "patient" }) {
  const isPatient = userRole === "patient";
  const [stats, setStats] = useState<DashboardStats>({
    totalPatients: 0,
    todayAppointments: 0,
    treatmentRecords: 0,
    staffMembers: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadDashboardStats = async () => {
      try {
        setError("");

        const today = new Date();
        const localDate = [
          today.getFullYear(),
          String(today.getMonth() + 1).padStart(2, "0"),
          String(today.getDate()).padStart(2, "0"),
        ].join("-");

        const [patientsResult, appointmentsResult, treatmentsResult, staffResult] = await Promise.all([
          supabase.from("patients").select("id", { count: "exact", head: true }).is("archived_at", null),
          isPatient
            ? supabase.from("appointments").select("id", { count: "exact", head: true })
                .gte("appointment_date", localDate).not("status", "in", "(cancelled,completed)")
            : supabase.from("appointments").select("id", { count: "exact", head: true })
                .eq("appointment_date", localDate).neq("status", "cancelled"),
          supabase.from("treatment_records").select("id", { count: "exact", head: true }),
          isPatient ? Promise.resolve({ data: 0, error: null }) : supabase.rpc("get_clinic_staff_count"),
        ]);

        if (patientsResult.error) throw patientsResult.error;
        if (appointmentsResult.error) throw appointmentsResult.error;
        if (treatmentsResult.error) throw treatmentsResult.error;
        if (staffResult.error) throw staffResult.error;

        setStats({
          totalPatients: patientsResult.count ?? 0,
          todayAppointments: appointmentsResult.count ?? 0,
          treatmentRecords: treatmentsResult.count ?? 0,
          staffMembers: Number(staffResult.data ?? 0),
        });
      } catch (err) {
        console.error("Dashboard loading error:", err);
        setError("Unable to load dashboard statistics. Please refresh.");
      } finally {
        setLoading(false);
      }
    };

    loadDashboardStats();
  }, [isPatient]);

  return (
    <div>
      <h1>Dashboard Overview</h1>
      <p>{isPatient ? "Welcome to your Kinetics patient portal." : "Welcome to the Kinetics Patient Management System."}</p>

      {error && (
        <p role="alert" style={{ color: "red" }}>
          {error}
        </p>
      )}

      <div className="dashboard-stats">
        <div className="stat-card">
          <h3>{isPatient ? "Your Patient Record" : "Total Patients"}</h3>
          <p>{loading ? "Loading..." : stats.totalPatients}</p>
        </div>

        <div className="stat-card">
          <h3>{isPatient ? "Upcoming Appointments" : "Today's Appointments"}</h3>
          <p>{loading ? "Loading..." : stats.todayAppointments}</p>
        </div>

        <div className="stat-card">
          <h3>{isPatient ? "Your Treatment Records" : "Treatment Records"}</h3>
          <p>{loading ? "Loading..." : stats.treatmentRecords}</p>
        </div>

        {!isPatient && (
          <div className="stat-card">
            <h3>Staff Members</h3>
            <p>{loading ? "Loading..." : stats.staffMembers}</p>
          </div>
        )}
      </div>
    </div>
  );
}
