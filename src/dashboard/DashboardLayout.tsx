
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { supabase } from "../lib/supabase";
import "./DashboardLayout.css";

interface DashboardLayoutProps {
  children: React.ReactNode;
  userRole: "clinic_admin" | "doctor" | "clinic_staff" | "patient";
  userName?: string;
}

export default function DashboardLayout({
  children,
  userRole,
  userName = "User",
}: DashboardLayoutProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let active = true;

    const loadUnread = async () => {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user.id;
      if (!userId) return;
      const refreshCount = async () => {
        const { count } = await supabase.from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId).is("read_at", null);
        if (active) setUnreadCount(count ?? 0);
      };
      await refreshCount();
      channel = supabase.channel(`notifications-${userId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, () => {
          void refreshCount();
        })
        .subscribe();
    };

    void loadUnread();
    return () => { active = false; if (channel) void supabase.removeChannel(channel); };
  }, []);

  const menuItems = [
    { label: "Overview", path: "/dashboard" },
    { label: "Appointments", path: "/dashboard/appointments" },
  ];

  const staffItems = [
    { label: "Patients", path: "/dashboard/patients" },
  ];

  const patientItems = [
    { label: "My Records", path: "/dashboard/my-record" },
  ];

  const managementItems = [
    { label: "Appointment Requests", path: "/dashboard/requests" },
    { label: "Clinic Analytics", path: "/dashboard/analytics" },
    { label: "Staff Management", path: "/dashboard/staff" },
    { label: "Website Management", path: "/dashboard/doctors" },
  ];

  const isClinicTeam = [
    "clinic_admin",
    "doctor",
    "clinic_staff",
  ].includes(userRole);

  const hasManagementAccess = [
    "clinic_admin",
    "doctor",
  ].includes(userRole);

  async function handleLogout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      alert(error.message);
      return;
    }

    window.location.href = "/login";
  }

  const visibleMenuItems = [
    ...menuItems,
    ...(userRole === "patient" ? patientItems : []),
    ...(isClinicTeam && userRole !== "patient" ? staffItems : []),
    ...(hasManagementAccess ? managementItems : []),
  ];

  return (
    <div className="dashboard-container">
      <aside
        className={`dashboard-sidebar ${menuOpen ? "open" : ""}`}
      >
        <h2 className="dashboard-logo">KINETICS</h2>

        <p className="dashboard-subtitle">
          Patient Management
        </p>

        <nav>
          {visibleMenuItems.map((item) => (
            <a
              key={item.path}
              href={item.path}
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <button
          onClick={handleLogout}
          className="logout-button"
        >
          Logout
        </button>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-header">
          <button
            className="menu-toggle"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            ☰
          </button>

          {hasManagementAccess && (
            <a className="dashboard-notification-link" href="/dashboard/requests" aria-label={`${unreadCount} unread appointment notifications`}>
              <Bell size={19} />
              {unreadCount > 0 && <span className="dashboard-notification-count">{unreadCount > 99 ? "99+" : unreadCount}</span>}
            </a>
          )}
          <div>
            <strong>{userName}</strong>
            <span>{userRole.replace("_", " ").toUpperCase()}</span>
          </div>
        </header>

        <section className="dashboard-content">
          {children}
        </section>
      </main>
    </div>
  );
}
