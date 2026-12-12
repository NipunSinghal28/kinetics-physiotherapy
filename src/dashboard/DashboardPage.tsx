
import { useEffect, useState } from "react";
import { Navigate, Routes, Route } from "react-router-dom";

import { supabase } from "../lib/supabase";

import DashboardLayout from "./DashboardLayout";
import DashboardHome from "../pages/DashboardHome";
import PatientsPage from "../pages/PatientsPage";
import PatientDetailsPage from "../pages/PatientDetailsPage";
import ClinicAnalyticsPage from "../pages/ClinicAnalyticsPage";
import StaffManagementPage from "../pages/StaffManagementPage";
import AppointmentsPage from "../pages/AppointmentsPage";
import DoctorsManagementPage from "../pages/DoctorsManagementPage";
import AppointmentRequestsPage from "../pages/AppointmentRequestsPage";
import MyPatientRecordPage from "../pages/MyPatientRecordPage";

type UserRole =
  | "clinic_admin"
  | "doctor"
  | "clinic_staff"
  | "patient";

type Profile = {
  full_name: string;
  role: UserRole;
};

export default function DashboardPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const loadDashboard = async () => {
      try {
        const {
          data: sessionData,
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) throw sessionError;

        const user = sessionData.session?.user;

        if (!user) {
          if (active) setLoading(false);
          return;
        }

        const { data, error: profileError } = await supabase
          .from("profiles")
          .select("full_name, role")
          .eq("id", user.id)
          .single();

        if (profileError || !data) {
          throw new Error("Unable to load your account profile.");
        }

        const validRoles: UserRole[] = [
          "clinic_admin",
          "doctor",
          "clinic_staff",
          "patient",
        ];

        if (!validRoles.includes(data.role as UserRole)) {
          throw new Error("Invalid account role.");
        }

        if (active) {
          setProfile({
            full_name: data.full_name,
            role: data.role as UserRole,
          });
        }
      } catch (err) {
        console.error("Dashboard loading error:", err);

        if (active) {
          setError(
            "Unable to load your dashboard. Please contact the clinic administrator."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadDashboard();

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="login-loading">Loading dashboard...</div>;
  }

  if (error) {
    return (
      <div className="login-loading">
        <p>{error}</p>
        <a href="/login">Return to Login</a>
      </div>
    );
  }

  if (!profile) {
    return <Navigate to="/login" replace />;
  }

  const isClinicTeam = [
    "clinic_admin",
    "doctor",
    "clinic_staff",
  ].includes(profile.role);

  // Doctors and admins have identical management access.
  const hasManagementAccess = [
    "clinic_admin",
    "doctor",
  ].includes(profile.role);

  return (
    <DashboardLayout
      userRole={profile.role}
      userName={profile.full_name}
    >
      <Routes>
        <Route index element={<DashboardHome userRole={profile.role} />} />

        <Route
          path="appointments"
          element={<AppointmentsPage />}
        />

        <Route
          path="patients"
          element={
            isClinicTeam ? (
              <PatientsPage />
            ) : (
              <Navigate to="/dashboard" replace />
            )
          }
        />

        <Route path="my-record" element={profile.role === "patient" ? <MyPatientRecordPage /> : <Navigate to="/dashboard" replace />} />
        <Route path="my-record/:patientId" element={profile.role === "patient" ? <PatientDetailsPage /> : <Navigate to="/dashboard" replace />} />

        <Route
          path="patients/:patientId"
          element={
            isClinicTeam ? (
              <PatientDetailsPage />
            ) : (
              <Navigate to="/dashboard" replace />
            )
          }
        />

        <Route
          path="requests"
          element={
            hasManagementAccess ? (
              <AppointmentRequestsPage />
            ) : (
              <Navigate to="/dashboard" replace />
            )
          }
        />

        <Route
          path="staff"
          element={
            hasManagementAccess ? (
              <StaffManagementPage />
            ) : (
              <Navigate to="/dashboard" replace />
            )
          }
        />

        <Route
          path="doctors"
          element={
            hasManagementAccess ? (
              <DoctorsManagementPage />
            ) : (
              <Navigate to="/dashboard" replace />
            )
          }
        />

        <Route
          path="analytics"
          element={
            hasManagementAccess ? (
              <ClinicAnalyticsPage />
            ) : (
              <Navigate to="/dashboard" replace />
            )
          }
        />

        <Route
          path="*"
          element={<Navigate to="/dashboard" replace />}
        />
      </Routes>
    </DashboardLayout>
  );
}
