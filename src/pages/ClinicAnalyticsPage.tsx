
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Period =
  | "7days"
  | "30days"
  | "3months"
  | "6months"
  | "year"
  | "custom";

type MonthlyStat = {
  label: string;
  patients: number;
  appointments: number;
};

type StatusStat = {
  status: string;
  count: number;
};

type DoctorWorkload = {
  doctorName: string;
  appointments: number;
};

type DoctorPerformance = {
  doctorId: string;
  doctorName: string;
  appointments: number;
  completed: number;
  cancelled: number;
  treatments: number;
  uniquePatients: number;
  completionRate: number;
};

type AnalyticsData = {
  totalPatients: number;
  activePatients: number;
  archivedPatients: number;
  newPatients: number;
  appointments: number;
  treatments: number;

  newPatientsPreviousPeriod: number;
  patientGrowthRate: number | null;
  returningPatients: number;
  patientsWithAppointments: number;
  retentionRate: number | null;
  dataSince: string | null;

  completedAppointments: number;
  cancelledAppointments: number;
  pendingAppointments: number;
  upcomingAppointments: number;
  completionRate: number;
  cancellationRate: number;

  monthlyStats: MonthlyStat[];
  appointmentStatuses: StatusStat[];
  doctorWorkload: DoctorWorkload[];
  doctorPerformance: DoctorPerformance[];
};

const emptyData: AnalyticsData = {
  totalPatients: 0,
  activePatients: 0,
  archivedPatients: 0,
  newPatients: 0,
  appointments: 0,
  treatments: 0,

  newPatientsPreviousPeriod: 0,
  patientGrowthRate: null,
  returningPatients: 0,
  patientsWithAppointments: 0,
  retentionRate: null,
  dataSince: null,

  completedAppointments: 0,
  cancelledAppointments: 0,
  pendingAppointments: 0,
  upcomingAppointments: 0,
  completionRate: 0,
  cancellationRate: 0,

  monthlyStats: [],
  appointmentStatuses: [],
  doctorWorkload: [],
  doctorPerformance: [],
};

const todayString = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const formatDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getDateRange = (
  period: Period,
  customStart: string,
  customEnd: string
) => {
  const end = new Date();
  let start = new Date();

  switch (period) {
    case "7days":
      start.setDate(end.getDate() - 6);
      break;

    case "30days":
      start.setDate(end.getDate() - 29);
      break;

    case "3months":
      start.setMonth(end.getMonth() - 3);
      break;

    case "6months":
      start.setMonth(end.getMonth() - 6);
      break;

    case "year":
      start = new Date(end.getFullYear(), 0, 1);
      break;

    case "custom":
      return {
        startDate: customStart,
        endDate: customEnd,
      };
  }

  return {
    startDate: formatDate(start),
    endDate: formatDate(end),
  };
};

const getChartBuckets = (startDate: string, endDate: string) => {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);

  const days =
    Math.round((end.getTime() - start.getTime()) / 86400000) + 1;

  const daily = days <= 31;

  const buckets: MonthlyStat[] = [];
  const keys: string[] = [];

  if (daily) {
    const cursor = new Date(start);

    while (cursor <= end) {
      const key = formatDate(cursor);

      keys.push(key);

      buckets.push({
        label: cursor.toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
        }),
        patients: 0,
        appointments: 0,
      });

      cursor.setDate(cursor.getDate() + 1);
    }
  } else {
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    const last = new Date(end.getFullYear(), end.getMonth(), 1);

    while (cursor <= last) {
      const key = `${cursor.getFullYear()}-${String(
        cursor.getMonth() + 1
      ).padStart(2, "0")}`;

      keys.push(key);

      buckets.push({
        label: cursor.toLocaleDateString("en-IN", {
          month: "short",
          year: "2-digit",
        }),
        patients: 0,
        appointments: 0,
      });

      cursor.setMonth(cursor.getMonth() + 1);
    }
  }

  return { buckets, keys, daily };
};

const getDateKey = (value: string, daily: boolean) => {
  const date = value.slice(0, 10);
  return daily ? date : date.slice(0, 7);
};

const cardStyle: React.CSSProperties = {
  background: "#ffffff",
  border: "1px solid #e5e7eb",
  borderRadius: "12px",
  padding: "20px",
  minWidth: 0,
};

const sectionStyle: React.CSSProperties = {
  background: "#ffffff",
  border: "1px solid #e5e7eb",
  borderRadius: "12px",
  padding: "22px",
  minWidth: 0,
};

const headingStyle: React.CSSProperties = {
  fontSize: "17px",
  fontWeight: 650,
  color: "#1f2937",
  margin: "0 0 18px",
};

const doctorCellStyle: React.CSSProperties = {
  padding: "15px 12px",
  color: "#374151",
  borderBottom: "1px solid #f3f4f6",
  whiteSpace: "nowrap",
};

export default function ClinicAnalyticsPage() {
  const [period, setPeriod] = useState<Period>("30days");

  const [customStart, setCustomStart] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 29);
    return formatDate(date);
  });

  const [customEnd, setCustomEnd] = useState(todayString);

  const [data, setData] = useState<AnalyticsData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const customRangeInvalid =
    period === "custom" &&
    (!customStart ||
      !customEnd ||
      customStart > customEnd ||
      customEnd > todayString());

  useEffect(() => {
    if (customRangeInvalid) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    const loadAnalytics = async () => {
      setLoading(true);
      setError("");

      try {
        const { startDate, endDate } = getDateRange(
          period,
          customStart,
          customEnd
        );

        const startTimestamp = new Date(
          `${startDate}T00:00:00`
        ).toISOString();

        const endExclusive = new Date(
          `${endDate}T00:00:00`
        );

        endExclusive.setDate(endExclusive.getDate() + 1);

        const endTimestamp = endExclusive.toISOString();

        const rangeStart = new Date(`${startDate}T00:00:00`);

        const rangeDays = Math.round(
          (endExclusive.getTime() - rangeStart.getTime()) / 86400000
        );

        const previousStart = new Date(rangeStart);
        previousStart.setDate(previousStart.getDate() - rangeDays);

        const previousStartTimestamp = previousStart.toISOString();
        const previousEndTimestamp = rangeStart.toISOString();

        const [
          totalPatientsResult,
          activePatientsResult,
          archivedPatientsResult,
          newPatientsResult,
          appointmentsResult,
          treatmentsResult,
          patientTrendResult,
          appointmentTrendResult,
          doctorsResult,
          doctorTreatmentsResult,
          previousPatientsResult,
          firstPatientResult,
        ] = await Promise.all([
          supabase
            .from("patients")
            .select("*", { count: "exact", head: true }),

          supabase
            .from("patients")
            .select("*", { count: "exact", head: true })
            .is("archived_at", null),

          supabase
            .from("patients")
            .select("*", { count: "exact", head: true })
            .not("archived_at", "is", null),

          supabase
            .from("patients")
            .select("*", { count: "exact", head: true })
            .gte("created_at", startTimestamp)
            .lt("created_at", endTimestamp),

          supabase
            .from("appointments")
            .select("*", { count: "exact", head: true })
            .gte("appointment_date", startDate)
            .lte("appointment_date", endDate),

          supabase
            .from("treatment_records")
            .select("*", { count: "exact", head: true })
            .gte("treatment_date", startDate)
            .lte("treatment_date", endDate),

          supabase
            .from("patients")
            .select("created_at")
            .gte("created_at", startTimestamp)
            .lt("created_at", endTimestamp),

          supabase
            .from("appointments")
            .select("appointment_date, status, doctor_id, patient_id")
            .gte("appointment_date", startDate)
            .lte("appointment_date", endDate),

          supabase
            .from("profiles")
            .select("id, full_name")
            .eq("role", "doctor"),

          supabase
            .from("treatment_records")
            .select("doctor_id, patient_id, treatment_date")
            .gte("treatment_date", startDate)
            .lte("treatment_date", endDate),

          supabase
            .from("patients")
            .select("*", { count: "exact", head: true })
            .gte("created_at", previousStartTimestamp)
            .lt("created_at", previousEndTimestamp),

          supabase
            .from("patients")
            .select("created_at")
            .order("created_at", { ascending: true })
            .limit(1)
            .maybeSingle(),
        ]);

        const results = [
          totalPatientsResult,
          activePatientsResult,
          archivedPatientsResult,
          newPatientsResult,
          appointmentsResult,
          treatmentsResult,
          patientTrendResult,
          appointmentTrendResult,
          doctorsResult,
          doctorTreatmentsResult,
          previousPatientsResult,
          firstPatientResult,
        ];

        const failedResult = results.find((result) => result.error);

        if (failedResult?.error) {
          throw new Error(failedResult.error.message);
        }

        const patientRows = patientTrendResult.data ?? [];
        const appointmentRows = appointmentTrendResult.data ?? [];
        const doctorRows = doctorsResult.data ?? [];
        const doctorTreatmentRows = doctorTreatmentsResult.data ?? [];

        const today = todayString();

        let completedAppointments = 0;
        let cancelledAppointments = 0;
        let pendingAppointments = 0;
        let upcomingAppointments = 0;

        appointmentRows.forEach((appointment) => {
          const status = (appointment.status || "").toLowerCase().trim();
          const appointmentDate = appointment.appointment_date?.slice(0, 10);

          const isCompleted = status.includes("complete");
          const isCancelled = status.includes("cancel");

          if (isCompleted) completedAppointments++;
          if (isCancelled) cancelledAppointments++;
          if (status.includes("pending")) pendingAppointments++;

          if (
            appointmentDate >= today &&
            !isCompleted &&
            !isCancelled
          ) {
            upcomingAppointments++;
          }
        });

        const totalPeriodAppointments = appointmentRows.length;

        const completionRate = totalPeriodAppointments
          ? (completedAppointments / totalPeriodAppointments) * 100
          : 0;

        const cancellationRate = totalPeriodAppointments
          ? (cancelledAppointments / totalPeriodAppointments) * 100
          : 0;

        const previousPatientCount = previousPatientsResult.count ?? 0;
        const currentPatientCount = newPatientsResult.count ?? 0;

        const patientGrowthRate =
          previousPatientCount > 0
            ? ((currentPatientCount - previousPatientCount) /
                previousPatientCount) *
              100
            : null;

        const patientAppointmentCounts = new Map<string, number>();

        appointmentRows.forEach((appointment) => {
          if (!appointment.patient_id) return;

          patientAppointmentCounts.set(
            appointment.patient_id,
            (patientAppointmentCounts.get(appointment.patient_id) ?? 0) + 1
          );
        });

        const patientsWithAppointments = patientAppointmentCounts.size;

        const returningPatients = Array.from(
          patientAppointmentCounts.values()
        ).filter((count) => count >= 2).length;

        const retentionRate = patientsWithAppointments
          ? (returningPatients / patientsWithAppointments) * 100
          : null;

        const dataSince = firstPatientResult.data?.created_at
          ? firstPatientResult.data.created_at.slice(0, 10)
          : null;

        const { buckets, keys, daily } = getChartBuckets(
          startDate,
          endDate
        );

        const bucketMap = new Map(
          keys.map((key, index) => [key, index])
        );

        patientRows.forEach((patient) => {
          const key = getDateKey(patient.created_at, daily);
          const index = bucketMap.get(key);

          if (index !== undefined) {
            buckets[index].patients++;
          }
        });

        const statusMap = new Map<string, number>();
        const doctorMap = new Map<string, number>();
        const doctorNames = new Map<string, string>();

        doctorRows.forEach((doctor) => {
          doctorNames.set(
            doctor.id,
            doctor.full_name || "Unnamed Doctor"
          );

          doctorMap.set(doctor.id, 0);
        });

        appointmentRows.forEach((appointment) => {
          const key = getDateKey(appointment.appointment_date, daily);
          const index = bucketMap.get(key);

          if (index !== undefined) {
            buckets[index].appointments++;
          }

          const status = appointment.status || "Unknown";

          statusMap.set(status, (statusMap.get(status) ?? 0) + 1);

          if (appointment.doctor_id) {
            doctorMap.set(
              appointment.doctor_id,
              (doctorMap.get(appointment.doctor_id) ?? 0) + 1
            );
          }
        });

        const doctorWorkload = Array.from(doctorMap.entries())
          .map(([doctorId, count]) => ({
            doctorName: doctorNames.get(doctorId) || "Unknown Doctor",
            appointments: count,
          }))
          .sort((a, b) => b.appointments - a.appointments);

        // Doctor performance calculation.
        const doctorPerformanceMap = new Map<
          string,
          {
            doctorName: string;
            appointments: number;
            completed: number;
            cancelled: number;
            treatments: number;
            patients: Set<string>;
          }
        >();

        doctorRows.forEach((doctor) => {
          doctorPerformanceMap.set(doctor.id, {
            doctorName: doctor.full_name || "Unnamed Doctor",
            appointments: 0,
            completed: 0,
            cancelled: 0,
            treatments: 0,
            patients: new Set<string>(),
          });
        });

        appointmentRows.forEach((appointment) => {
          if (!appointment.doctor_id) return;

          const doctor = doctorPerformanceMap.get(appointment.doctor_id);
          if (!doctor) return;

          doctor.appointments++;

          const status = (appointment.status || "").toLowerCase().trim();

          if (status.includes("complete")) doctor.completed++;
          if (status.includes("cancel")) doctor.cancelled++;

          if (appointment.patient_id) {
            doctor.patients.add(appointment.patient_id);
          }
        });

        doctorTreatmentRows.forEach((record) => {
          if (!record.doctor_id) return;

          const doctor = doctorPerformanceMap.get(record.doctor_id);
          if (!doctor) return;

          doctor.treatments++;

          if (record.patient_id) {
            doctor.patients.add(record.patient_id);
          }
        });

        const doctorPerformance: DoctorPerformance[] = Array.from(
          doctorPerformanceMap.entries()
        )
          .map(([doctorId, doctor]) => ({
            doctorId,
            doctorName: doctor.doctorName,
            appointments: doctor.appointments,
            completed: doctor.completed,
            cancelled: doctor.cancelled,
            treatments: doctor.treatments,
            uniquePatients: doctor.patients.size,
            completionRate: doctor.appointments
              ? (doctor.completed / doctor.appointments) * 100
              : 0,
          }))
          .sort((a, b) => b.appointments - a.appointments);

        if (!cancelled) {
          setData({
            totalPatients: totalPatientsResult.count ?? 0,
            activePatients: activePatientsResult.count ?? 0,
            archivedPatients: archivedPatientsResult.count ?? 0,
            newPatients: currentPatientCount,
            appointments: appointmentsResult.count ?? 0,
            treatments: treatmentsResult.count ?? 0,

            newPatientsPreviousPeriod: previousPatientCount,
            patientGrowthRate,
            returningPatients,
            patientsWithAppointments,
            retentionRate,
            dataSince,

            completedAppointments,
            cancelledAppointments,
            pendingAppointments,
            upcomingAppointments,
            completionRate,
            cancellationRate,

            monthlyStats: buckets,

            appointmentStatuses: Array.from(statusMap.entries())
              .map(([status, count]) => ({ status, count }))
              .sort((a, b) => b.count - a.count),

            doctorWorkload,
            doctorPerformance,
          });

          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Unknown error occurred."
          );
          setLoading(false);
        }
      }
    };

    loadAnalytics();

    return () => {
      cancelled = true;
    };
  }, [period, customStart, customEnd, customRangeInvalid]);

  const maxPatients = Math.max(
    1,
    ...data.monthlyStats.map((item) => item.patients)
  );

  const maxAppointments = Math.max(
    1,
    ...data.monthlyStats.map((item) => item.appointments)
  );

  const maxDoctorAppointments = Math.max(
    1,
    ...data.doctorWorkload.map((item) => item.appointments)
  );

  const totalStatusCount = data.appointmentStatuses.reduce(
    (sum, item) => sum + item.count,
    0
  );

  const periodLabel =
    period === "7days"
      ? "Last 7 days"
      : period === "30days"
      ? "Last 30 days"
      : period === "3months"
      ? "Last 3 months"
      : period === "6months"
      ? "Last 6 months"
      : period === "year"
      ? "This year"
      : "Custom range";

  const metrics = [
    {
      title: "Total Patients",
      value: data.totalPatients,
      subtitle: "All time",
    },
    {
      title: "Active Patients",
      value: data.activePatients,
      subtitle: "All time",
    },
    {
      title: "Archived Patients",
      value: data.archivedPatients,
      subtitle: "All time",
    },
    {
      title: "New Patients",
      value: data.newPatients,
      subtitle: periodLabel,
    },
    {
      title: "Appointments",
      value: data.appointments,
      subtitle: periodLabel,
    },
    {
      title: "Treatment Records",
      value: data.treatments,
      subtitle: periodLabel,
    },
  ];

  const performanceMetrics = [
    {
      title: "Completed",
      value: data.completedAppointments,
      subtitle: "Appointments completed",
    },
    {
      title: "Cancelled",
      value: data.cancelledAppointments,
      subtitle: "Appointments cancelled",
    },
    {
      title: "Pending",
      value: data.pendingAppointments,
      subtitle: "Awaiting completion",
    },
    {
      title: "Upcoming",
      value: data.upcomingAppointments,
      subtitle: "Today and future",
    },
    {
      title: "Completion Rate",
      value: `${data.completionRate.toFixed(1)}%`,
      subtitle: "Completed / total appointments",
    },
    {
      title: "Cancellation Rate",
      value: `${data.cancellationRate.toFixed(1)}%`,
      subtitle: "Cancelled / total appointments",
    },
  ];

  const growthMetrics = [
    {
      title: "New Patients",
      value: data.newPatients,
      subtitle: periodLabel,
    },
    {
      title: "Previous Period",
      value: data.newPatientsPreviousPeriod,
      subtitle: "Previous equivalent period",
    },
    {
      title: "Patient Growth",
      value:
        data.patientGrowthRate === null
          ? "—"
          : `${data.patientGrowthRate > 0 ? "+" : ""}${data.patientGrowthRate.toFixed(1)}%`,
      subtitle:
        data.patientGrowthRate === null
          ? "No previous-period baseline"
          : "Compared with previous period",
    },
    {
      title: "Returning Patients",
      value: data.returningPatients,
      subtitle: "2 or more appointments",
    },
    {
      title: "Patients with Appointments",
      value: data.patientsWithAppointments,
      subtitle: periodLabel,
    },
    {
      title: "Patient Retention",
      value:
        data.retentionRate === null
          ? "—"
          : `${data.retentionRate.toFixed(1)}%`,
      subtitle: "Returning / patients with appointments",
    },
  ];

  return (
    <div
      style={{
        padding: "24px",
        maxWidth: "1400px",
        margin: "0 auto",
      }}
    >
      {/* Page heading */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "16px",
          flexWrap: "wrap",
          marginBottom: "22px",
        }}
      >
        <div>
          <h1 style={{ fontSize: "26px", fontWeight: 700, margin: 0 }}>
            Clinic Analytics
          </h1>

          <p style={{ color: "#6b7280", margin: "7px 0 0" }}>
            Monitor patient activity and clinic performance.
          </p>
        </div>
      </div>

      {/* Date filters */}
      <div style={{ ...sectionStyle, marginBottom: "22px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "14px",
            flexWrap: "wrap",
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: "15px" }}>Date range</h3>

            <p
              style={{
                margin: "5px 0 0",
                color: "#6b7280",
                fontSize: "13px",
              }}
            >
              Select a period to update the analytics.
            </p>
          </div>

          <select
            value={period}
            onChange={(event) => setPeriod(event.target.value as Period)}
            style={{
              padding: "10px 14px",
              border: "1px solid #d1d5db",
              borderRadius: "8px",
              background: "#fff",
              minWidth: "180px",
              fontSize: "14px",
            }}
          >
            <option value="7days">Last 7 days</option>
            <option value="30days">Last 30 days</option>
            <option value="3months">Last 3 months</option>
            <option value="6months">Last 6 months</option>
            <option value="year">This year</option>
            <option value="custom">Custom date range</option>
          </select>
        </div>

        {period === "custom" && (
          <div
            style={{
              display: "flex",
              gap: "14px",
              flexWrap: "wrap",
              marginTop: "18px",
              alignItems: "end",
            }}
          >
            <label style={{ display: "grid", gap: "6px", fontSize: "13px" }}>
              Start date
              <input
                type="date"
                value={customStart}
                max={customEnd || todayString()}
                onChange={(event) => setCustomStart(event.target.value)}
                style={{
                  padding: "9px",
                  border: "1px solid #d1d5db",
                  borderRadius: "7px",
                }}
              />
            </label>

            <label style={{ display: "grid", gap: "6px", fontSize: "13px" }}>
              End date
              <input
                type="date"
                value={customEnd}
                min={customStart}
                max={todayString()}
                onChange={(event) => setCustomEnd(event.target.value)}
                style={{
                  padding: "9px",
                  border: "1px solid #d1d5db",
                  borderRadius: "7px",
                }}
              />
            </label>
          </div>
        )}

        {customRangeInvalid && (
          <p
            style={{
              color: "#dc2626",
              fontSize: "13px",
              marginBottom: 0,
            }}
          >
            Please select a valid date range. The start date must be
            before or equal to the end date, and the end date cannot
            be in the future.
          </p>
        )}
      </div>

      {error && (
        <div
          style={{
            padding: "14px",
            marginBottom: "20px",
            borderRadius: "8px",
            background: "#fef2f2",
            color: "#b91c1c",
          }}
        >
          Unable to load analytics: {error}
        </div>
      )}

      {loading ? (
        <p style={{ color: "#6b7280" }}>Loading clinic analytics...</p>
      ) : (
        <>
          {/* Summary metrics */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
              gap: "15px",
              marginBottom: "22px",
            }}
          >
            {metrics.map((metric) => (
              <div key={metric.title} style={cardStyle}>
                <p
                  style={{
                    color: "#6b7280",
                    fontSize: "13px",
                    margin: "0 0 12px",
                  }}
                >
                  {metric.title}
                </p>

                <div
                  style={{
                    fontSize: "28px",
                    fontWeight: 700,
                    color: "#111827",
                  }}
                >
                  {metric.value.toLocaleString("en-IN")}
                </div>

                <p
                  style={{
                    color: "#9ca3af",
                    fontSize: "12px",
                    margin: "7px 0 0",
                  }}
                >
                  {metric.subtitle}
                </p>
              </div>
            ))}
          </div>

          {/* Appointment Performance */}
          <div style={{ marginBottom: "22px" }}>
            <h2
              style={{
                fontSize: "19px",
                fontWeight: 700,
                marginBottom: "14px",
                color: "#1f2937",
              }}
            >
              Appointment Performance
            </h2>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                gap: "15px",
              }}
            >
              {performanceMetrics.map((item) => (
                <div key={item.title} style={cardStyle}>
                  <p
                    style={{
                      color: "#6b7280",
                      fontSize: "13px",
                      margin: "0 0 12px",
                    }}
                  >
                    {item.title}
                  </p>

                  <div
                    style={{
                      fontSize: "26px",
                      fontWeight: 700,
                      color: "#111827",
                    }}
                  >
                    {item.value}
                  </div>

                  <p
                    style={{
                      color: "#9ca3af",
                      fontSize: "12px",
                      margin: "7px 0 0",
                    }}
                  >
                    {item.subtitle}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Patient Growth Analytics */}
          <div style={{ marginBottom: "22px" }}>
            <h2
              style={{
                fontSize: "19px",
                fontWeight: 700,
                marginBottom: "14px",
                color: "#1f2937",
              }}
            >
              Patient Growth & Retention
            </h2>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
                gap: "15px",
              }}
            >
              {growthMetrics.map((item) => (
                <div key={item.title} style={cardStyle}>
                  <p
                    style={{
                      color: "#6b7280",
                      fontSize: "13px",
                      margin: "0 0 12px",
                    }}
                  >
                    {item.title}
                  </p>

                  <div
                    style={{
                      fontSize: "26px",
                      fontWeight: 700,
                      color: "#111827",
                    }}
                  >
                    {typeof item.value === "number"
                      ? item.value.toLocaleString("en-IN")
                      : item.value}
                  </div>

                  <p
                    style={{
                      color: "#9ca3af",
                      fontSize: "12px",
                      margin: "7px 0 0",
                    }}
                  >
                    {item.subtitle}
                  </p>
                </div>
              ))}
            </div>

            <div
              style={{
                ...sectionStyle,
                marginTop: "15px",
                display: "flex",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "10px",
              }}
            >
              <div>
                <strong style={{ fontSize: "14px" }}>
                  Analytics tracking started
                </strong>

                <p
                  style={{
                    margin: "5px 0 0",
                    color: "#6b7280",
                    fontSize: "13px",
                  }}
                >
                  {data.dataSince
                    ? new Date(`${data.dataSince}T00:00:00`).toLocaleDateString(
                        "en-IN",
                        {
                          day: "2-digit",
                          month: "long",
                          year: "numeric",
                        }
                      )
                    : "No patient registrations recorded yet"}
                </p>
              </div>
            </div>
          </div>

          {/* Registration and appointment trends */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
              gap: "18px",
              marginBottom: "22px",
            }}
          >
            <div style={sectionStyle}>
              <h3 style={headingStyle}>Patient Registrations</h3>

              {data.monthlyStats.length === 0 ? (
                <p style={{ color: "#9ca3af" }}>No data for this period.</p>
              ) : (
                <div style={{ display: "grid", gap: "12px" }}>
                  {data.monthlyStats.map((item) => (
                    <div key={item.label}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: "12px",
                          marginBottom: "5px",
                        }}
                      >
                        <span>{item.label}</span>
                        <strong>{item.patients}</strong>
                      </div>

                      <div
                        style={{
                          height: "9px",
                          background: "#eef2f7",
                          borderRadius: "20px",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            width: `${(item.patients / maxPatients) * 100}%`,
                            background: "#2563eb",
                            borderRadius: "20px",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={sectionStyle}>
              <h3 style={headingStyle}>Appointment Trends</h3>

              {data.monthlyStats.length === 0 ? (
                <p style={{ color: "#9ca3af" }}>No data for this period.</p>
              ) : (
                <div style={{ display: "grid", gap: "12px" }}>
                  {data.monthlyStats.map((item) => (
                    <div key={item.label}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: "12px",
                          marginBottom: "5px",
                        }}
                      >
                        <span>{item.label}</span>
                        <strong>{item.appointments}</strong>
                      </div>

                      <div
                        style={{
                          height: "9px",
                          background: "#eef2f7",
                          borderRadius: "20px",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            width: `${(item.appointments / maxAppointments) * 100}%`,
                            background: "#0891b2",
                            borderRadius: "20px",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Appointment status and doctor workload */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: "18px",
              marginBottom: "22px",
            }}
          >
            <div style={sectionStyle}>
              <h3 style={headingStyle}>Appointment Status Breakdown</h3>

              {data.appointmentStatuses.length === 0 ? (
                <p style={{ color: "#9ca3af" }}>
                  No appointments found for this period.
                </p>
              ) : (
                <div style={{ display: "grid", gap: "16px" }}>
                  {data.appointmentStatuses.map((item) => (
                    <div key={item.status}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          marginBottom: "6px",
                          fontSize: "13px",
                        }}
                      >
                        <span style={{ textTransform: "capitalize" }}>
                          {item.status.replaceAll("_", " ")}
                        </span>

                        <strong>
                          {item.count} (
                          {Math.round(
                            (item.count / totalStatusCount) * 100
                          )}
                          %)
                        </strong>
                      </div>

                      <div
                        style={{
                          height: "9px",
                          background: "#eef2f7",
                          borderRadius: "20px",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            width: `${(item.count / totalStatusCount) * 100}%`,
                            background: "#7c3aed",
                            borderRadius: "20px",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={sectionStyle}>
              <h3 style={headingStyle}>Doctor-wise Workload</h3>

              {data.doctorWorkload.length === 0 ? (
                <p style={{ color: "#9ca3af" }}>
                  No doctor records available.
                </p>
              ) : (
                <div style={{ display: "grid", gap: "16px" }}>
                  {data.doctorWorkload.map((doctor) => (
                    <div key={doctor.doctorName}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          marginBottom: "6px",
                          fontSize: "13px",
                        }}
                      >
                        <span>{doctor.doctorName}</span>
                        <strong>{doctor.appointments}</strong>
                      </div>

                      <div
                        style={{
                          height: "9px",
                          background: "#eef2f7",
                          borderRadius: "20px",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            width: `${(doctor.appointments / maxDoctorAppointments) * 100}%`,
                            background: "#059669",
                            borderRadius: "20px",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Doctor Performance */}
          <div style={sectionStyle}>
            <h2
              style={{
                fontSize: "19px",
                fontWeight: 700,
                margin: "0 0 8px",
                color: "#1f2937",
              }}
            >
              Doctor Performance
            </h2>

            <p
              style={{
                color: "#6b7280",
                fontSize: "13px",
                margin: "0 0 20px",
              }}
            >
              Compare appointments, treatments, and patient coverage
              across doctors for {periodLabel.toLowerCase()}.
            </p>

            {data.doctorPerformance.length === 0 ? (
              <p style={{ color: "#9ca3af" }}>
                No doctor performance data available yet.
              </p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    minWidth: "750px",
                    fontSize: "13px",
                  }}
                >
                  <thead>
                    <tr style={{ background: "#f9fafb" }}>
                      {[
                        "Doctor",
                        "Appointments",
                        "Completed",
                        "Cancelled",
                        "Treatments",
                        "Unique Patients",
                        "Completion Rate",
                      ].map((heading) => (
                        <th
                          key={heading}
                          style={{
                            padding: "13px 12px",
                            textAlign: "left",
                            color: "#6b7280",
                            fontWeight: 600,
                            borderBottom: "1px solid #e5e7eb",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {data.doctorPerformance.map((doctor) => (
                      <tr key={doctor.doctorId}>
                        <td
                          style={{
                            padding: "15px 12px",
                            fontWeight: 600,
                            color: "#111827",
                            borderBottom: "1px solid #f3f4f6",
                          }}
                        >
                          {doctor.doctorName}
                        </td>

                        <td style={doctorCellStyle}>
                          {doctor.appointments}
                        </td>

                        <td style={doctorCellStyle}>
                          {doctor.completed}
                        </td>

                        <td style={doctorCellStyle}>
                          {doctor.cancelled}
                        </td>

                        <td style={doctorCellStyle}>
                          {doctor.treatments}
                        </td>

                        <td style={doctorCellStyle}>
                          {doctor.uniquePatients}
                        </td>

                        <td
                          style={{
                            ...doctorCellStyle,
                            fontWeight: 700,
                            color:
                              doctor.completionRate >= 75
                                ? "#059669"
                                : "#d97706",
                          }}
                        >
                          {doctor.completionRate.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
