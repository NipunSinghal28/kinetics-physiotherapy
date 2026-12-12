
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "../lib/supabase";

// ==============================
// TYPES
// ==============================

type Patient = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  date_of_birth: string | null;
  gender: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  address: string | null;
  created_at: string;
};

type Appointment = {
  id: string;
  appointment_date: string;
  start_time: string;
  end_time: string | null;
  appointment_type: string | null;
  reason_for_visit: string | null;
  status: string;
  doctor_id: string | null;
  doctor_record_id: string | null;
};

type TreatmentRecord = {
  id: string;
  treatment_date: string;
  diagnosis: string | null;
  symptoms: string | null;
  treatment_plan: string | null;
  clinical_notes: string | null;
  doctor_id: string;
  doctor_record_id: string | null;
};

type ExercisePlan = {
  id: string;
  patient_id: string;
  treatment_record_id: string | null;
  doctor_id: string;
  exercise_name: string;
  instructions: string | null;
  repetitions: number | null;
  sets: number | null;
  frequency: string | null;
  duration_minutes: number | null;
  video_url: string | null;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  created_at: string;
};

type ExerciseProgress = {
  id: string;
  exercise_plan_id: string;
  patient_id: string;
  completion_date: string;
  completed: boolean;
  completed_sets: number | null;
  completed_repetitions: number | null;
  pain_level: number | null;
  patient_feedback: string | null;
  created_at: string;
};

// ==============================
// HELPERS
// ==============================

const getLocalToday = () => {
  const today = new Date();

  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
};

const formatDate = (date: string | null) => {
  if (!date) return "Not provided";
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN");
};

const formatTime = (time: string) => time.slice(0, 5);

const getDateKey = (date: Date) => {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

// ==============================
// COMPONENT
// ==============================

export default function PatientDetailsPage() {
  const { patientId } = useParams<{ patientId: string }>();

  // Patient and history data
  const [patient, setPatient] = useState<Patient | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [treatments, setTreatments] = useState<TreatmentRecord[]>([]);
  const [exercisePlans, setExercisePlans] = useState<ExercisePlan[]>([]);
  const [exerciseProgress, setExerciseProgress] = useState<ExerciseProgress[]>([]);

  // Page states
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Permissions
  const [canManageTreatments, setCanManageTreatments] = useState(false);
  const [isPatientAccount, setIsPatientAccount] = useState(false);

  // Treatment add states
  const [treatmentDate, setTreatmentDate] = useState(getLocalToday());
  const [diagnosis, setDiagnosis] = useState("");
  const [symptoms, setSymptoms] = useState("");
  const [treatmentPlan, setTreatmentPlan] = useState("");
  const [clinicalNotes, setClinicalNotes] = useState("");
  const [savingTreatment, setSavingTreatment] = useState(false);
  const [treatmentStatus, setTreatmentStatus] = useState("");

  // Treatment edit states
  const [editingTreatmentId, setEditingTreatmentId] = useState<string | null>(null);
  const [editTreatmentDate, setEditTreatmentDate] = useState("");
  const [editDiagnosis, setEditDiagnosis] = useState("");
  const [editSymptoms, setEditSymptoms] = useState("");
  const [editTreatmentPlan, setEditTreatmentPlan] = useState("");
  const [editClinicalNotes, setEditClinicalNotes] = useState("");
  const [updatingTreatment, setUpdatingTreatment] = useState(false);
  const [editTreatmentStatus, setEditTreatmentStatus] = useState("");

  // Exercise add states
  const [exerciseName, setExerciseName] = useState("");
  const [exerciseInstructions, setExerciseInstructions] = useState("");
  const [exerciseSets, setExerciseSets] = useState("");
  const [exerciseRepetitions, setExerciseRepetitions] = useState("");
  const [exerciseFrequency, setExerciseFrequency] = useState("");
  const [exerciseDuration, setExerciseDuration] = useState("");
  const [exerciseVideoUrl, setExerciseVideoUrl] = useState("");
  const [exerciseStartDate, setExerciseStartDate] = useState(getLocalToday());
  const [exerciseEndDate, setExerciseEndDate] = useState("");
  const [exerciseTreatmentId, setExerciseTreatmentId] = useState("");

  const [savingExercise, setSavingExercise] = useState(false);
  const [exerciseStatus, setExerciseStatus] = useState("");

  // Exercise edit states
  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(null);
  const [editExerciseName, setEditExerciseName] = useState("");
  const [editExerciseInstructions, setEditExerciseInstructions] = useState("");
  const [editExerciseSets, setEditExerciseSets] = useState("");
  const [editExerciseRepetitions, setEditExerciseRepetitions] = useState("");
  const [editExerciseFrequency, setEditExerciseFrequency] = useState("");
  const [editExerciseDuration, setEditExerciseDuration] = useState("");
  const [editExerciseVideoUrl, setEditExerciseVideoUrl] = useState("");
  const [editExerciseStartDate, setEditExerciseStartDate] = useState("");
  const [editExerciseEndDate, setEditExerciseEndDate] = useState("");
  const [editExerciseTreatmentId, setEditExerciseTreatmentId] = useState("");
  const [editExerciseActive, setEditExerciseActive] = useState(true);

  const [updatingExercise, setUpdatingExercise] = useState(false);
  const [editExerciseStatus, setEditExerciseStatus] = useState("");

  // Exercise progress form states
  const [progressExerciseId, setProgressExerciseId] = useState("");
  const [progressCompleted, setProgressCompleted] = useState(true);
  const [progressSets, setProgressSets] = useState("");
  const [progressRepetitions, setProgressRepetitions] = useState("");
  const [progressPainLevel, setProgressPainLevel] = useState("");
  const [progressFeedback, setProgressFeedback] = useState("");
  const [progressDate, setProgressDate] = useState(getLocalToday());

  const [savingProgress, setSavingProgress] = useState(false);
  const [progressStatus, setProgressStatus] = useState("");

  // ==============================
  // LOAD PATIENT DETAILS
  // ==============================

  useEffect(() => {
    let active = true;

    const loadPatientDetails = async () => {
      if (!patientId) {
        setError("Patient ID is missing.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;
        if (!user) throw new Error("Please log in again.");

        const { data: profileData, error: profileError } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .single();

        if (profileError) throw profileError;

        if (active) {
          setCanManageTreatments(
            profileData.role === "doctor" ||
            profileData.role === "clinic_admin"
          );
          setIsPatientAccount(profileData.role === "patient");
        }

        const [
          patientResult,
          appointmentsResult,
          treatmentsResult,
          plansResult,
          progressResult,
        ] = await Promise.all([
          supabase
            .from("patients")
            .select("*")
            .eq("id", patientId)
            .is("archived_at", null)
            .single(),

          supabase
            .from("appointments")
            .select("*")
            .eq("patient_id", patientId)
            .order("appointment_date", { ascending: false }),

          supabase
            .from("treatment_records")
            .select("*")
            .eq("patient_id", patientId)
            .order("treatment_date", { ascending: false }),

          supabase
            .from("exercise_plans")
            .select("*")
            .eq("patient_id", patientId)
            .order("created_at", { ascending: false }),

          supabase
            .from("exercise_progress")
            .select("*")
            .eq("patient_id", patientId)
            .order("completion_date", { ascending: false }),
        ]);

        if (patientResult.error) throw patientResult.error;
        if (appointmentsResult.error) throw appointmentsResult.error;
        if (treatmentsResult.error) throw treatmentsResult.error;
        if (plansResult.error) throw plansResult.error;
        if (progressResult.error) throw progressResult.error;

        if (active) {
          setPatient(patientResult.data);
          setAppointments(appointmentsResult.data || []);
          setTreatments(treatmentsResult.data || []);
          setExercisePlans(plansResult.data || []);
          setExerciseProgress(progressResult.data || []);
        }
      } catch (err) {
        console.error("Patient details loading error:", err);

        if (active) {
          setError(
            "Unable to load patient details. Please check your access permissions and try again."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadPatientDetails();

    return () => {
      active = false;
    };
  }, [patientId]);

  // ==============================
  // VERIFY CLINIC TEAM PERMISSION
  // ==============================

  const verifyTreatmentPermission = async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw authError;
    if (!user) throw new Error("Please log in again.");

    const { data: profileData, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profileError) throw profileError;

    if (
      profileData.role !== "doctor" &&
      profileData.role !== "clinic_admin"
    ) {
      throw new Error(
        "Only doctors and clinic administrators can manage these records."
      );
    }

    return user;
  };

  // ==============================
  // ADD TREATMENT RECORD
  // ==============================

  const handleAddTreatment = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!patientId) {
      setTreatmentStatus("Patient ID is missing.");
      return;
    }

    if (!treatmentDate) {
      setTreatmentStatus("Please select a treatment date.");
      return;
    }

    setSavingTreatment(true);
    setTreatmentStatus("");

    try {
      const user = await verifyTreatmentPermission();

      // Find the corresponding doctor record, if this account is linked.
      const { data: doctorRecord, error: doctorLookupError } = await supabase
        .from("doctors")
        .select("id")
        .eq("doctor_profile_id", user.id)
        .maybeSingle();

      if (doctorLookupError) throw doctorLookupError;

      const { data, error: insertError } = await supabase
        .from("treatment_records")
        .insert({
  patient_id: patientId,
  doctor_id: user.id,
  doctor_record_id: doctorRecord?.id ?? null,
  treatment_date: treatmentDate,
  diagnosis: diagnosis.trim() || null,
  symptoms: symptoms.trim() || null,
  treatment_plan: treatmentPlan.trim() || null,
  clinical_notes: clinicalNotes.trim() || null,
})
        .select("*")
        .single();

      if (insertError) throw insertError;

      setTreatments((previous) =>
        [data as TreatmentRecord, ...previous].sort(
          (a, b) =>
            new Date(b.treatment_date).getTime() -
            new Date(a.treatment_date).getTime()
        )
      );

      setDiagnosis("");
      setSymptoms("");
      setTreatmentPlan("");
      setClinicalNotes("");
      setTreatmentDate(getLocalToday());

      setTreatmentStatus("SUCCESS: Treatment record added successfully!");
    } catch (err) {
      console.error("Treatment record error:", err);
      setTreatmentStatus(
        err instanceof Error ? err.message : "Unable to save treatment record."
      );
    } finally {
      setSavingTreatment(false);
    }
  };

  // ==============================
  // EDIT TREATMENT RECORD
  // ==============================

  const handleEditTreatment = (record: TreatmentRecord) => {
    setEditingTreatmentId(record.id);
    setEditTreatmentDate(record.treatment_date);
    setEditDiagnosis(record.diagnosis || "");
    setEditSymptoms(record.symptoms || "");
    setEditTreatmentPlan(record.treatment_plan || "");
    setEditClinicalNotes(record.clinical_notes || "");
    setEditTreatmentStatus("");
    setTreatmentStatus("");
  };

  const handleCancelEditTreatment = () => {
    setEditingTreatmentId(null);
    setEditTreatmentStatus("");
  };

  const handleUpdateTreatment = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!editingTreatmentId || !patientId) return;

    if (!editTreatmentDate) {
      setEditTreatmentStatus("Please select a treatment date.");
      return;
    }

    setUpdatingTreatment(true);
    setEditTreatmentStatus("");
    setTreatmentStatus("");

    try {
      await verifyTreatmentPermission();

      const { data, error: updateError } = await supabase
        .from("treatment_records")
        .update({
          treatment_date: editTreatmentDate,
          diagnosis: editDiagnosis.trim() || null,
          symptoms: editSymptoms.trim() || null,
          treatment_plan: editTreatmentPlan.trim() || null,
          clinical_notes: editClinicalNotes.trim() || null,
        })
        .eq("id", editingTreatmentId)
        .eq("patient_id", patientId)
        .select("*")
        .single();

      if (updateError) throw updateError;

      setTreatments((previous) =>
        previous
          .map((record) =>
            record.id === editingTreatmentId
              ? (data as TreatmentRecord)
              : record
          )
          .sort(
            (a, b) =>
              new Date(b.treatment_date).getTime() -
              new Date(a.treatment_date).getTime()
          )
      );

      setEditingTreatmentId(null);
      setTreatmentStatus("SUCCESS: Treatment record updated successfully!");
    } catch (err) {
      console.error("Treatment update error:", err);
      setEditTreatmentStatus(
        err instanceof Error ? err.message : "Unable to update treatment record."
      );
    } finally {
      setUpdatingTreatment(false);
    }
  };

  // ==============================
  // ADD EXERCISE PRESCRIPTION
  // ==============================

  const handleAddExercise = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!patientId) {
      setExerciseStatus("Patient ID is missing.");
      return;
    }

    if (!exerciseName.trim()) {
      setExerciseStatus("Please enter an exercise name.");
      return;
    }

    if (
      (exerciseSets && Number(exerciseSets) < 1) ||
      (exerciseRepetitions && Number(exerciseRepetitions) < 1) ||
      (exerciseDuration && Number(exerciseDuration) < 1)
    ) {
      setExerciseStatus("Sets, repetitions and duration must be positive numbers.");
      return;
    }

    if (
      exerciseEndDate &&
      exerciseStartDate &&
      exerciseEndDate < exerciseStartDate
    ) {
      setExerciseStatus("End date cannot be earlier than start date.");
      return;
    }

    setSavingExercise(true);
    setExerciseStatus("");

    try {
      const user = await verifyTreatmentPermission();

      const { data, error: insertError } = await supabase
        .from("exercise_plans")
        .insert({
          patient_id: patientId,
          doctor_id: user.id,
          treatment_record_id: exerciseTreatmentId || null,
          exercise_name: exerciseName.trim(),
          instructions: exerciseInstructions.trim() || null,
          sets: exerciseSets ? Number(exerciseSets) : null,
          repetitions: exerciseRepetitions
            ? Number(exerciseRepetitions)
            : null,
          frequency: exerciseFrequency.trim() || null,
          duration_minutes: exerciseDuration
            ? Number(exerciseDuration)
            : null,
          video_url: exerciseVideoUrl.trim() || null,
          start_date: exerciseStartDate || null,
          end_date: exerciseEndDate || null,
        })
        .select("*")
        .single();

      if (insertError) throw insertError;

      setExercisePlans((previous) => [
        data as ExercisePlan,
        ...previous,
      ]);

      setExerciseName("");
      setExerciseInstructions("");
      setExerciseSets("");
      setExerciseRepetitions("");
      setExerciseFrequency("");
      setExerciseDuration("");
      setExerciseVideoUrl("");
      setExerciseStartDate(getLocalToday());
      setExerciseEndDate("");
      setExerciseTreatmentId("");

      setExerciseStatus("SUCCESS: Exercise prescription added successfully!");
    } catch (err) {
      console.error("Exercise prescription error:", err);
      setExerciseStatus(
        err instanceof Error ? err.message : "Unable to save exercise prescription."
      );
    } finally {
      setSavingExercise(false);
    }
  };

  // ==============================
  // EDIT EXERCISE PRESCRIPTION
  // ==============================

  const handleEditExercise = (plan: ExercisePlan) => {
    setEditingExerciseId(plan.id);
    setEditExerciseName(plan.exercise_name);
    setEditExerciseInstructions(plan.instructions || "");
    setEditExerciseSets(plan.sets?.toString() || "");
    setEditExerciseRepetitions(plan.repetitions?.toString() || "");
    setEditExerciseFrequency(plan.frequency || "");
    setEditExerciseDuration(plan.duration_minutes?.toString() || "");
    setEditExerciseVideoUrl(plan.video_url || "");
    setEditExerciseStartDate(plan.start_date || "");
    setEditExerciseEndDate(plan.end_date || "");
    setEditExerciseTreatmentId(plan.treatment_record_id || "");
    setEditExerciseActive(plan.is_active);
    setEditExerciseStatus("");
    setExerciseStatus("");
  };

  const handleCancelEditExercise = () => {
    setEditingExerciseId(null);
    setEditExerciseStatus("");
  };

  const handleUpdateExercise = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!editingExerciseId || !patientId) return;

    if (!editExerciseName.trim()) {
      setEditExerciseStatus("Please enter an exercise name.");
      return;
    }

    if (
      (editExerciseSets && Number(editExerciseSets) < 1) ||
      (editExerciseRepetitions && Number(editExerciseRepetitions) < 1) ||
      (editExerciseDuration && Number(editExerciseDuration) < 1)
    ) {
      setEditExerciseStatus("Sets, repetitions and duration must be positive numbers.");
      return;
    }

    if (
      editExerciseEndDate &&
      editExerciseStartDate &&
      editExerciseEndDate < editExerciseStartDate
    ) {
      setEditExerciseStatus("End date cannot be earlier than start date.");
      return;
    }

    setUpdatingExercise(true);
    setEditExerciseStatus("");
    setExerciseStatus("");

    try {
      await verifyTreatmentPermission();

      const { data, error: updateError } = await supabase
        .from("exercise_plans")
        .update({
          treatment_record_id: editExerciseTreatmentId || null,
          exercise_name: editExerciseName.trim(),
          instructions: editExerciseInstructions.trim() || null,
          sets: editExerciseSets ? Number(editExerciseSets) : null,
          repetitions: editExerciseRepetitions
            ? Number(editExerciseRepetitions)
            : null,
          frequency: editExerciseFrequency.trim() || null,
          duration_minutes: editExerciseDuration
            ? Number(editExerciseDuration)
            : null,
          video_url: editExerciseVideoUrl.trim() || null,
          start_date: editExerciseStartDate || null,
          end_date: editExerciseEndDate || null,
          is_active: editExerciseActive,
        })
        .eq("id", editingExerciseId)
        .eq("patient_id", patientId)
        .select("*")
        .single();

      if (updateError) throw updateError;

      setExercisePlans((previous) =>
        previous.map((plan) =>
          plan.id === editingExerciseId
            ? (data as ExercisePlan)
            : plan
        )
      );

      setEditingExerciseId(null);
      setExerciseStatus("SUCCESS: Exercise prescription updated successfully!");
    } catch (err) {
      console.error("Exercise update error:", err);
      setEditExerciseStatus(
        err instanceof Error ? err.message : "Unable to update exercise prescription."
      );
    } finally {
      setUpdatingExercise(false);
    }
  };

  // ==============================
  // ADD EXERCISE PROGRESS
  // ==============================

  const handleAddProgress = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!patientId) {
      setProgressStatus("Patient ID is missing.");
      return;
    }

    const selectedPlan = exercisePlans.find(
      (plan) => plan.id === progressExerciseId
    );

    if (!selectedPlan || !selectedPlan.is_active) {
      setProgressStatus("Please select an active exercise prescription.");
      return;
    }

    const sets = progressSets === "" ? null : Number(progressSets);
    const repetitions =
      progressRepetitions === "" ? null : Number(progressRepetitions);
    const painLevel =
      progressPainLevel === "" ? null : Number(progressPainLevel);

    if (
      (sets !== null && (!Number.isInteger(sets) || sets < 0)) ||
      (repetitions !== null &&
        (!Number.isInteger(repetitions) || repetitions < 0))
    ) {
      setProgressStatus("Sets and repetitions must be whole numbers, zero or greater.");
      return;
    }

    if (
      painLevel !== null &&
      (!Number.isInteger(painLevel) || painLevel < 0 || painLevel > 10)
    ) {
      setProgressStatus("Pain level must be between 0 and 10.");
      return;
    }

    if (!progressDate || progressDate > getLocalToday()) {
      setProgressStatus("Please select a valid date that is not in the future.");
      return;
    }

    setSavingProgress(true);
    setProgressStatus("");

    try {
      const { data, error: insertError } = await supabase
        .from("exercise_progress")
        .insert({
          exercise_plan_id: selectedPlan.id,
          patient_id: patientId,
          completion_date: progressDate,
          completed: progressCompleted,
          completed_sets: sets,
          completed_repetitions: repetitions,
          pain_level: painLevel,
          patient_feedback: progressFeedback.trim() || null,
        })
        .select("*")
        .single();

      if (insertError) throw insertError;

      setExerciseProgress((previous) =>
        [data as ExerciseProgress, ...previous].sort(
          (a, b) =>
            new Date(b.completion_date).getTime() -
            new Date(a.completion_date).getTime()
        )
      );

      setProgressExerciseId("");
      setProgressCompleted(true);
      setProgressSets("");
      setProgressRepetitions("");
      setProgressPainLevel("");
      setProgressFeedback("");
      setProgressDate(getLocalToday());

      setProgressStatus("SUCCESS: Exercise progress recorded successfully!");
    } catch (err) {
      console.error("Exercise progress error:", err);
      setProgressStatus(
        err instanceof Error
          ? err.message
          : "Unable to record exercise progress. Please try again."
      );
    } finally {
      setSavingProgress(false);
    }
  };

  // ==============================
  // LOADING AND ERROR STATES
  // ==============================

  if (loading) {
    return <div className="login-loading">Loading patient details...</div>;
  }

  if (error) {
    return (
      <div className="login-loading">
        <p>{error}</p>
        <Link to={isPatientAccount ? "/dashboard" : "/dashboard/patients"}>{isPatientAccount ? "Back to Dashboard" : "Back to Patients"}</Link>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="login-loading">
        <p>Patient not found.</p>
        <Link to={isPatientAccount ? "/dashboard" : "/dashboard/patients"}>{isPatientAccount ? "Back to Dashboard" : "Back to Patients"}</Link>
      </div>
    );
  }

  // ==============================
  // COMMON STYLES
  // ==============================

  const sectionStyle = {
    background: "#ffffff",
    padding: "22px",
    borderRadius: "12px",
    marginBottom: "22px",
    border: "1px solid #e5e7eb",
  };

  const gridStyle = {
    display: "grid",
    gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
    gap: "18px",
  };

  const fieldStyle = {
    margin: 0,
    color: "#64748b",
    fontSize: "13px",
  };

  const valueStyle = {
    marginTop: "5px",
    color: "#1e293b",
    fontWeight: 600 as const,
  };

  const inputStyle = {
    width: "100%",
    padding: "12px",
    marginTop: "8px",
    border: "1px solid #dbe2ea",
    borderRadius: "8px",
    boxSizing: "border-box" as const,
    fontFamily: "inherit",
    fontSize: "14px",
  };

  const labelStyle = {
    display: "block",
    color: "#334155",
    fontWeight: 600 as const,
    fontSize: "14px",
  };

  const buttonStyle = {
    padding: "11px 18px",
    background: "#168b70",
    color: "#ffffff",
    border: "none",
    borderRadius: "8px",
    fontWeight: 600 as const,
    cursor: "pointer",
  };

  const notificationStyle = (status: string) => ({
    padding: "12px 16px",
    marginBottom: "16px",
    borderRadius: "8px",
    background: status.startsWith("SUCCESS:") ? "#dcfce7" : "#fee2e2",
    color: status.startsWith("SUCCESS:") ? "#166534" : "#991b1b",
    fontWeight: 600 as const,
  });

  // ==============================
  // EXERCISE ANALYTICS
  // ==============================

  const totalExerciseLogs = exerciseProgress.length;

  const completedExerciseLogs = exerciseProgress.filter(
    (item) => item.completed
  ).length;

  const incompleteExerciseLogs =
    totalExerciseLogs - completedExerciseLogs;

  const completionPercentage =
    totalExerciseLogs > 0
      ? Math.round((completedExerciseLogs / totalExerciseLogs) * 100)
      : 0;

  const painEntries = exerciseProgress.filter(
    (item) => item.pain_level !== null
  );

  const averagePain =
    painEntries.length > 0
      ? (
          painEntries.reduce(
            (total, item) => total + (item.pain_level ?? 0),
            0
          ) / painEntries.length
        ).toFixed(1)
      : null;

  // Generate the last seven calendar days.
  const today = new Date();

  const lastSevenDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - (6 - index)
    );

    const dateKey = getDateKey(date);

    const dayLogs = exerciseProgress.filter(
      (item) => item.completion_date === dateKey
    );

    const dayPainEntries = dayLogs.filter(
      (item) => item.pain_level !== null
    );

    const dailyAveragePain =
      dayPainEntries.length > 0
        ? dayPainEntries.reduce(
            (total, item) => total + (item.pain_level ?? 0),
            0
          ) / dayPainEntries.length
        : null;

    return {
      dateKey,
      label: date.toLocaleDateString("en-IN", {
        weekday: "short",
      }),
      total: dayLogs.length,
      completed: dayLogs.filter((item) => item.completed).length,
      averagePain: dailyAveragePain,
    };
  });

  const maximumDailyLogs = Math.max(
    1,
    ...lastSevenDays.map((day) => day.total)
  );

  // ==============================
  // PAGE UI
  // ==============================

  return (
    <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
      <Link
        to={isPatientAccount ? "/dashboard" : "/dashboard/patients"}
        style={{
          display: "inline-block",
          marginBottom: "20px",
          color: "#2563eb",
          textDecoration: "none",
          fontWeight: 600,
        }}
      >
        {isPatientAccount ? "← Back to Dashboard" : "← Back to Patients"}
      </Link>

      <div style={{ marginBottom: "24px" }}>
        <h1 style={{ margin: "0 0 6px", color: "#1e293b" }}>
          {patient.full_name}
        </h1>
        <p style={{ margin: 0, color: "#64748b" }}>
          Patient ID: {patient.id}
        </p>
      </div>

      {/* PATIENT PROFILE */}

      <section style={sectionStyle}>
        <h2>Patient Profile</h2>

        <div style={gridStyle}>
          <div><p style={fieldStyle}>Full Name</p><p style={valueStyle}>{patient.full_name}</p></div>
          <div><p style={fieldStyle}>Phone</p><p style={valueStyle}>{patient.phone || "Not provided"}</p></div>
          <div><p style={fieldStyle}>Email</p><p style={valueStyle}>{patient.email || "Not provided"}</p></div>
          <div><p style={fieldStyle}>Date of Birth</p><p style={valueStyle}>{formatDate(patient.date_of_birth)}</p></div>
          <div><p style={fieldStyle}>Gender</p><p style={valueStyle}>{patient.gender || "Not provided"}</p></div>
          <div><p style={fieldStyle}>Emergency Contact</p><p style={valueStyle}>{patient.emergency_contact_name || "Not provided"}</p></div>
          <div><p style={fieldStyle}>Emergency Phone</p><p style={valueStyle}>{patient.emergency_contact_phone || "Not provided"}</p></div>
          <div><p style={fieldStyle}>Address</p><p style={valueStyle}>{patient.address || "Not provided"}</p></div>
        </div>
      </section>

      {/* APPOINTMENT HISTORY */}

      <section style={sectionStyle}>
        <h2>Appointment History ({appointments.length})</h2>

        {appointments.length === 0 ? (
          <p>No appointments recorded yet.</p>
        ) : (
          appointments.map((appointment) => (
            <div key={appointment.id} style={{ padding: "14px 0", borderBottom: "1px solid #e5e7eb" }}>
              <strong>{formatDate(appointment.appointment_date)}</strong>
              <p>
                Time: {formatTime(appointment.start_time)}
                {appointment.end_time ? ` – ${formatTime(appointment.end_time)}` : ""}
              </p>
              <p>Type: {appointment.appointment_type || "Not specified"}</p>
              <p>Reason: {appointment.reason_for_visit || "Not specified"}</p>
              <p>Status: {appointment.status}</p>
            </div>
          ))
        )}
      </section>

      {/* ADD TREATMENT RECORD */}

      {canManageTreatments && (
        <section style={sectionStyle}>
          <h2>Add Treatment Record</h2>
          <p style={{ color: "#64748b" }}>Record the patient's diagnosis and treatment details.</p>

          <form onSubmit={handleAddTreatment}>
            <div style={gridStyle}>
              <div>
                <label style={labelStyle}>Treatment Date</label>
                <input type="date" value={treatmentDate} onChange={(e) => setTreatmentDate(e.target.value)} max={getLocalToday()} required style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Diagnosis</label>
                <input type="text" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="Enter diagnosis" style={inputStyle} />
              </div>
            </div>

            <div style={{ marginTop: "20px" }}>
              <label style={labelStyle}>Symptoms</label>
              <textarea value={symptoms} onChange={(e) => setSymptoms(e.target.value)} placeholder="Describe the patient's symptoms" rows={3} style={inputStyle} />
            </div>

            <div style={{ marginTop: "20px" }}>
              <label style={labelStyle}>Treatment Plan</label>
              <textarea value={treatmentPlan} onChange={(e) => setTreatmentPlan(e.target.value)} placeholder="Describe the planned treatment" rows={3} style={inputStyle} />
            </div>

            <div style={{ marginTop: "20px" }}>
              <label style={labelStyle}>Clinical Notes</label>
              <textarea value={clinicalNotes} onChange={(e) => setClinicalNotes(e.target.value)} placeholder="Enter additional clinical observations" rows={4} style={inputStyle} />
            </div>

            <button type="submit" disabled={savingTreatment} style={{ ...buttonStyle, marginTop: "20px", opacity: savingTreatment ? 0.7 : 1 }}>
              {savingTreatment ? "Saving..." : "Save Treatment Record"}
            </button>
          </form>
        </section>
      )}

      {/* TREATMENT HISTORY */}

      <section style={sectionStyle}>
        <h2>Treatment History ({treatments.length})</h2>

        {treatmentStatus && (
          <div role="status" style={notificationStyle(treatmentStatus)}>
            {treatmentStatus.replace("SUCCESS: ", "")}
          </div>
        )}

        {treatments.length === 0 ? (
          <p>No treatment records available.</p>
        ) : (
          treatments.map((record) => (
            <div key={record.id} style={{ padding: "18px 0", borderBottom: "1px solid #e5e7eb" }}>
              {editingTreatmentId === record.id ? (
                <form onSubmit={handleUpdateTreatment}>
                  <h3>Edit Treatment Record</h3>

                  <div style={gridStyle}>
                    <div>
                      <label style={labelStyle}>Treatment Date</label>
                      <input type="date" value={editTreatmentDate} onChange={(e) => setEditTreatmentDate(e.target.value)} required style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Diagnosis</label>
                      <input type="text" value={editDiagnosis} onChange={(e) => setEditDiagnosis(e.target.value)} style={inputStyle} />
                    </div>
                  </div>

                  <div style={{ marginTop: "16px" }}>
                    <label style={labelStyle}>Symptoms</label>
                    <textarea value={editSymptoms} onChange={(e) => setEditSymptoms(e.target.value)} rows={3} style={inputStyle} />
                  </div>

                  <div style={{ marginTop: "16px" }}>
                    <label style={labelStyle}>Treatment Plan</label>
                    <textarea value={editTreatmentPlan} onChange={(e) => setEditTreatmentPlan(e.target.value)} rows={3} style={inputStyle} />
                  </div>

                  <div style={{ marginTop: "16px" }}>
                    <label style={labelStyle}>Clinical Notes</label>
                    <textarea value={editClinicalNotes} onChange={(e) => setEditClinicalNotes(e.target.value)} rows={4} style={inputStyle} />
                  </div>

                  {editTreatmentStatus && <p role="alert" style={{ color: "#dc2626", fontWeight: 600 }}>{editTreatmentStatus}</p>}

                  <div style={{ display: "flex", gap: "10px", marginTop: "18px", flexWrap: "wrap" }}>
                    <button type="submit" disabled={updatingTreatment} style={buttonStyle}>
                      {updatingTreatment ? "Saving..." : "Save Changes"}
                    </button>
                    <button type="button" onClick={handleCancelEditTreatment} disabled={updatingTreatment} style={{ ...buttonStyle, background: "#e2e8f0", color: "#334155" }}>
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <strong>{formatDate(record.treatment_date)}</strong>
                  <p>Diagnosis: {record.diagnosis || "Not recorded"}</p>
                  <p>Symptoms: {record.symptoms || "Not recorded"}</p>
                  <p>Treatment Plan: {record.treatment_plan || "Not recorded"}</p>
                  <p>Clinical Notes: {record.clinical_notes || "Not recorded"}</p>

                  {canManageTreatments && (
                    <button type="button" onClick={() => handleEditTreatment(record)} style={{ ...buttonStyle, background: "#2563eb" }}>
                      Edit Record
                    </button>
                  )}
                </>
              )}
            </div>
          ))
        )}
      </section>

      {/* EXERCISE PRESCRIPTION FORM */}

      {canManageTreatments && (
        <section style={sectionStyle}>
          <h2>Add Exercise Prescription</h2>
          <p style={{ color: "#64748b" }}>
            Prescribe exercises and instructions for this patient.
          </p>

          {exerciseStatus && (
            <div role="status" style={notificationStyle(exerciseStatus)}>
              {exerciseStatus.replace("SUCCESS: ", "")}
            </div>
          )}

          <form onSubmit={handleAddExercise}>
            <div style={gridStyle}>
              <div>
                <label style={labelStyle}>Exercise Name *</label>
                <input
                  type="text"
                  value={exerciseName}
                  onChange={(e) => setExerciseName(e.target.value)}
                  placeholder="e.g. Shoulder mobility exercise"
                  required
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Related Treatment Record</label>
                <select
                  value={exerciseTreatmentId}
                  onChange={(e) => setExerciseTreatmentId(e.target.value)}
                  style={inputStyle}
                >
                  <option value="">No linked treatment record</option>
                  {treatments.map((record) => (
                    <option key={record.id} value={record.id}>
                      {formatDate(record.treatment_date)}
                      {record.diagnosis ? ` - ${record.diagnosis}` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelStyle}>Sets</label>
                <input type="number" min="1" value={exerciseSets} onChange={(e) => setExerciseSets(e.target.value)} placeholder="e.g. 3" style={inputStyle} />
              </div>

              <div>
                <label style={labelStyle}>Repetitions</label>
                <input type="number" min="1" value={exerciseRepetitions} onChange={(e) => setExerciseRepetitions(e.target.value)} placeholder="e.g. 10" style={inputStyle} />
              </div>

              <div>
                <label style={labelStyle}>Frequency</label>
                <input type="text" value={exerciseFrequency} onChange={(e) => setExerciseFrequency(e.target.value)} placeholder="e.g. Twice daily" style={inputStyle} />
              </div>

              <div>
                <label style={labelStyle}>Duration (minutes)</label>
                <input type="number" min="1" value={exerciseDuration} onChange={(e) => setExerciseDuration(e.target.value)} placeholder="e.g. 15" style={inputStyle} />
              </div>

              <div>
                <label style={labelStyle}>Start Date</label>
                <input type="date" value={exerciseStartDate} onChange={(e) => setExerciseStartDate(e.target.value)} style={inputStyle} />
              </div>

              <div>
                <label style={labelStyle}>End Date</label>
                <input type="date" min={exerciseStartDate || undefined} value={exerciseEndDate} onChange={(e) => setExerciseEndDate(e.target.value)} style={inputStyle} />
              </div>
            </div>

            <div style={{ marginTop: "18px" }}>
              <label style={labelStyle}>Instructions</label>
              <textarea
                value={exerciseInstructions}
                onChange={(e) => setExerciseInstructions(e.target.value)}
                placeholder="Explain how the patient should perform this exercise."
                rows={4}
                style={inputStyle}
              />
            </div>

            <div style={{ marginTop: "18px" }}>
              <label style={labelStyle}>Video Demonstration URL (optional)</label>
              <input
                type="url"
                value={exerciseVideoUrl}
                onChange={(e) => setExerciseVideoUrl(e.target.value)}
                placeholder="https://..."
                style={inputStyle}
              />
            </div>

            <button type="submit" disabled={savingExercise} style={{ ...buttonStyle, marginTop: "20px", opacity: savingExercise ? 0.7 : 1 }}>
              {savingExercise ? "Saving..." : "Save Exercise Prescription"}
            </button>
          </form>
        </section>
      )}

      {/* EXERCISE PLANS */}

      <section style={sectionStyle}>
        <h2>Exercise Plans ({exercisePlans.length})</h2>

        {exercisePlans.length === 0 ? (
          <p>No exercise plans available.</p>
        ) : (
          exercisePlans.map((plan) => (
            <div key={plan.id} style={{ padding: "18px 0", borderBottom: "1px solid #e5e7eb" }}>
              {editingExerciseId === plan.id ? (
                <form onSubmit={handleUpdateExercise}>
                  <h3>Edit Exercise Prescription</h3>

                  <div style={gridStyle}>
                    <div>
                      <label style={labelStyle}>Exercise Name *</label>
                      <input type="text" value={editExerciseName} onChange={(e) => setEditExerciseName(e.target.value)} required style={inputStyle} />
                    </div>

                    <div>
                      <label style={labelStyle}>Related Treatment Record</label>
                      <select value={editExerciseTreatmentId} onChange={(e) => setEditExerciseTreatmentId(e.target.value)} style={inputStyle}>
                        <option value="">No linked treatment record</option>
                        {treatments.map((record) => (
                          <option key={record.id} value={record.id}>
                            {formatDate(record.treatment_date)}
                            {record.diagnosis ? ` - ${record.diagnosis}` : ""}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={labelStyle}>Sets</label>
                      <input type="number" min="1" value={editExerciseSets} onChange={(e) => setEditExerciseSets(e.target.value)} style={inputStyle} />
                    </div>

                    <div>
                      <label style={labelStyle}>Repetitions</label>
                      <input type="number" min="1" value={editExerciseRepetitions} onChange={(e) => setEditExerciseRepetitions(e.target.value)} style={inputStyle} />
                    </div>

                    <div>
                      <label style={labelStyle}>Frequency</label>
                      <input type="text" value={editExerciseFrequency} onChange={(e) => setEditExerciseFrequency(e.target.value)} style={inputStyle} />
                    </div>

                    <div>
                      <label style={labelStyle}>Duration (minutes)</label>
                      <input type="number" min="1" value={editExerciseDuration} onChange={(e) => setEditExerciseDuration(e.target.value)} style={inputStyle} />
                    </div>

                    <div>
                      <label style={labelStyle}>Start Date</label>
                      <input type="date" value={editExerciseStartDate} onChange={(e) => setEditExerciseStartDate(e.target.value)} style={inputStyle} />
                    </div>

                    <div>
                      <label style={labelStyle}>End Date</label>
                      <input type="date" min={editExerciseStartDate || undefined} value={editExerciseEndDate} onChange={(e) => setEditExerciseEndDate(e.target.value)} style={inputStyle} />
                    </div>
                  </div>

                  <div style={{ marginTop: "16px" }}>
                    <label style={labelStyle}>Instructions</label>
                    <textarea value={editExerciseInstructions} onChange={(e) => setEditExerciseInstructions(e.target.value)} rows={4} style={inputStyle} />
                  </div>

                  <div style={{ marginTop: "16px" }}>
                    <label style={labelStyle}>Video Demonstration URL</label>
                    <input type="url" value={editExerciseVideoUrl} onChange={(e) => setEditExerciseVideoUrl(e.target.value)} placeholder="https://..." style={inputStyle} />
                  </div>

                  <label style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "18px", color: "#334155", fontWeight: 600 }}>
                    <input type="checkbox" checked={editExerciseActive} onChange={(e) => setEditExerciseActive(e.target.checked)} />
                    Prescription is active
                  </label>

                  {editExerciseStatus && (
                    <p role="alert" style={{ color: "#dc2626", fontWeight: 600 }}>
                      {editExerciseStatus}
                    </p>
                  )}

                  <div style={{ display: "flex", gap: "10px", marginTop: "18px", flexWrap: "wrap" }}>
                    <button type="submit" disabled={updatingExercise} style={buttonStyle}>
                      {updatingExercise ? "Saving..." : "Save Changes"}
                    </button>

                    <button type="button" onClick={handleCancelEditExercise} disabled={updatingExercise} style={{ ...buttonStyle, background: "#e2e8f0", color: "#334155" }}>
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
                    <strong style={{ fontSize: "17px" }}>{plan.exercise_name}</strong>
                    <span style={{
                      padding: "5px 10px",
                      borderRadius: "20px",
                      fontSize: "12px",
                      fontWeight: 600,
                      background: plan.is_active ? "#dcfce7" : "#e2e8f0",
                      color: plan.is_active ? "#166534" : "#475569",
                    }}>
                      {plan.is_active ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <p>Instructions: {plan.instructions || "Not provided"}</p>
                  <p>Sets: {plan.sets ?? "Not specified"}</p>
                  <p>Repetitions: {plan.repetitions ?? "Not specified"}</p>
                  <p>Frequency: {plan.frequency || "Not specified"}</p>
                  <p>Duration: {plan.duration_minutes != null ? `${plan.duration_minutes} minutes` : "Not specified"}</p>
                  <p>Start Date: {formatDate(plan.start_date)}</p>
                  <p>End Date: {formatDate(plan.end_date)}</p>

                  {plan.video_url && (
                    <p>
                      Demonstration:{" "}
                      <a href={plan.video_url} target="_blank" rel="noopener noreferrer">
                        Watch exercise video
                      </a>
                    </p>
                  )}

                  {canManageTreatments && (
                    <button type="button" onClick={() => handleEditExercise(plan)} style={{ ...buttonStyle, background: "#2563eb", marginTop: "8px" }}>
                      Edit Prescription
                    </button>
                  )}
                </>
              )}
            </div>
          ))
        )}
      </section>

      {/* EXERCISE PROGRESS ANALYTICS */}

      <section style={sectionStyle}>
        <h2>Exercise Progress Analytics</h2>

        <p style={{ color: "#64748b", marginTop: "-5px" }}>
          Monitor exercise activity and reported pain levels.
        </p>

        {/* SUMMARY CARDS */}

        <div style={gridStyle}>
          <div style={{ padding: "18px", background: "#eff6ff", borderRadius: "10px" }}>
            <p style={fieldStyle}>Total Exercise Logs</p>
            <h2 style={{ color: "#1d4ed8", margin: "8px 0 0" }}>{totalExerciseLogs}</h2>
          </div>

          <div style={{ padding: "18px", background: "#f0fdf4", borderRadius: "10px" }}>
            <p style={fieldStyle}>Completed Logs</p>
            <h2 style={{ color: "#15803d", margin: "8px 0 0" }}>{completedExerciseLogs}</h2>
          </div>

          <div style={{ padding: "18px", background: "#fff7ed", borderRadius: "10px" }}>
            <p style={fieldStyle}>Incomplete Logs</p>
            <h2 style={{ color: "#c2410c", margin: "8px 0 0" }}>{incompleteExerciseLogs}</h2>
          </div>

          <div style={{ padding: "18px", background: "#f5f3ff", borderRadius: "10px" }}>
            <p style={fieldStyle}>Completion Percentage</p>
            <h2 style={{ color: "#6d28d9", margin: "8px 0 0" }}>{completionPercentage}%</h2>
          </div>

          <div style={{ padding: "18px", background: "#fdf2f8", borderRadius: "10px" }}>
            <p style={fieldStyle}>Average Reported Pain</p>
            <h2 style={{ color: "#be185d", margin: "8px 0 0" }}>
              {averagePain !== null ? `${averagePain}/10` : "N/A"}
            </h2>
            <p style={{ ...fieldStyle, marginTop: "5px" }}>
              Based on {painEntries.length} recorded entries
            </p>
          </div>
        </div>

        {/* COMPLETION PROGRESS BAR */}

        <div style={{ marginTop: "28px" }}>
          <h3>Overall Exercise Completion</h3>

          <div style={{ height: "14px", background: "#e2e8f0", borderRadius: "20px", overflow: "hidden" }}>
            <div style={{
              height: "100%",
              width: `${completionPercentage}%`,
              background: "#16a34a",
              borderRadius: "20px",
              transition: "width 0.3s ease",
            }} />
          </div>

          <p style={{ color: "#64748b", fontSize: "13px" }}>
            {completedExerciseLogs} completed out of {totalExerciseLogs} recorded logs.
          </p>
        </div>

        {/* WEEKLY ACTIVITY CHART */}

        <div style={{ marginTop: "30px" }}>
          <h3>Exercise Activity — Last 7 Days</h3>

          {totalExerciseLogs === 0 ? (
            <p style={{ color: "#64748b" }}>No exercise activity available yet.</p>
          ) : (
            <div style={{
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "space-around",
              gap: "10px",
              height: "190px",
              padding: "15px 5px 0",
              borderBottom: "1px solid #cbd5e1",
            }}>
              {lastSevenDays.map((day) => (
                <div key={day.dateKey} style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  height: "100%",
                  gap: "6px",
                }}>
                  <span style={{ fontSize: "12px", color: "#64748b" }}>{day.total}</span>

                  <div style={{
                    width: "min(34px, 75%)",
                    height: `${day.total === 0 ? 0 : (day.total / maximumDailyLogs) * 115}px`,
                    minHeight: day.total > 0 ? "5px" : "0",
                    background: "#168b70",
                    borderRadius: "6px 6px 0 0",
                  }} />

                  <span style={{ fontSize: "12px", color: "#64748b" }}>{day.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* DAILY PAIN TREND */}

        <div style={{ marginTop: "30px" }}>
          <h3>Reported Pain Trend — Last 7 Days</h3>

          <p style={{ color: "#64748b", fontSize: "13px" }}>
            Average reported pain level for each day, on a scale of 0–10.
          </p>

          {painEntries.length === 0 ? (
            <p style={{ color: "#64748b" }}>No pain-level records available yet.</p>
          ) : (
            <div style={{ display: "grid", gap: "14px", marginTop: "18px" }}>
              {lastSevenDays.map((day) => (
                <div key={day.dateKey} style={{
                  display: "grid",
                  gridTemplateColumns: "55px 1fr 45px",
                  alignItems: "center",
                  gap: "12px",
                }}>
                  <span style={{ color: "#64748b", fontSize: "13px" }}>{day.label}</span>

                  <div style={{ height: "12px", background: "#e2e8f0", borderRadius: "20px", overflow: "hidden" }}>
                    {day.averagePain !== null && (
                      <div style={{
                        height: "100%",
                        width: `${day.averagePain * 10}%`,
                        background: "#e87979",
                        borderRadius: "20px",
                      }} />
                    )}
                  </div>

                  <strong style={{ color: "#334155", fontSize: "13px" }}>
                    {day.averagePain !== null ? day.averagePain.toFixed(1) : "—"}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>

        <p style={{
          marginTop: "24px",
          padding: "12px",
          background: "#f8fafc",
          borderRadius: "8px",
          color: "#64748b",
          fontSize: "12px",
        }}>
          Note: Pain scores are patient-reported observations, not a
          medical diagnosis. Trends should be interpreted by the treating
          clinician in the context of the patient's treatment.
        </p>
      </section>

      {/* EXERCISE PROGRESS */}

      <section style={sectionStyle}>
        <h2>Exercise Progress ({exerciseProgress.length})</h2>

        <p style={{ color: "#64748b" }}>
          Record completed exercises, actual effort and patient feedback.
        </p>

        {progressStatus && (
          <div role="status" style={notificationStyle(progressStatus)}>
            {progressStatus.replace("SUCCESS: ", "")}
          </div>
        )}

        {exercisePlans.some((plan) => plan.is_active) ? (
          <form onSubmit={handleAddProgress}>
            <div style={gridStyle}>
              <div>
                <label style={labelStyle}>Exercise *</label>
                <select
                  value={progressExerciseId}
                  onChange={(e) => setProgressExerciseId(e.target.value)}
                  required
                  style={inputStyle}
                >
                  <option value="">Select an exercise</option>
                  {exercisePlans
                    .filter((plan) => plan.is_active)
                    .map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.exercise_name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label style={labelStyle}>Completion Date *</label>
                <input
                  type="date"
                  value={progressDate}
                  max={getLocalToday()}
                  onChange={(e) => setProgressDate(e.target.value)}
                  required
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Completion Status *</label>
                <select
                  value={progressCompleted ? "completed" : "not_completed"}
                  onChange={(e) =>
                    setProgressCompleted(e.target.value === "completed")
                  }
                  style={inputStyle}
                >
                  <option value="completed">Completed</option>
                  <option value="not_completed">Not completed</option>
                </select>
              </div>

              <div>
                <label style={labelStyle}>Sets Completed</label>
                <input type="number" min="0" step="1" value={progressSets} onChange={(e) => setProgressSets(e.target.value)} placeholder="e.g. 3" style={inputStyle} />
              </div>

              <div>
                <label style={labelStyle}>Repetitions Completed</label>
                <input type="number" min="0" step="1" value={progressRepetitions} onChange={(e) => setProgressRepetitions(e.target.value)} placeholder="e.g. 10" style={inputStyle} />
              </div>

              <div>
                <label style={labelStyle}>Pain Level (0–10)</label>
                <select
                  value={progressPainLevel}
                  onChange={(e) => setProgressPainLevel(e.target.value)}
                  style={inputStyle}
                >
                  <option value="">Not recorded</option>
                  {Array.from({ length: 11 }, (_, i) => (
                    <option key={i} value={i}>
                      {i} {i === 0 ? "- No pain" : i === 10 ? "- Worst possible pain" : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ marginTop: "18px" }}>
              <label style={labelStyle}>Patient Feedback / Comments</label>
              <textarea
                value={progressFeedback}
                onChange={(e) => setProgressFeedback(e.target.value)}
                placeholder="How did the exercise feel? Any discomfort or difficulty?"
                rows={4}
                style={inputStyle}
              />
            </div>

            <button
              type="submit"
              disabled={savingProgress}
              style={{
                ...buttonStyle,
                marginTop: "20px",
                opacity: savingProgress ? 0.7 : 1,
              }}
            >
              {savingProgress ? "Saving..." : "Record Exercise Progress"}
            </button>
          </form>
        ) : (
          <p>No active exercise prescriptions are available for this patient.</p>
        )}

        <div style={{ marginTop: "30px" }}>
          <h3>Progress History</h3>

          {exerciseProgress.length === 0 ? (
            <p>No exercise progress recorded yet.</p>
          ) : (
            exerciseProgress.map((progress) => {
              const plan = exercisePlans.find(
                (item) => item.id === progress.exercise_plan_id
              );

              return (
                <div key={progress.id} style={{
                  padding: "16px 0",
                  borderBottom: "1px solid #e5e7eb",
                }}>
                  <div style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "10px",
                    flexWrap: "wrap",
                  }}>
                    <strong>{plan?.exercise_name || "Exercise"}</strong>

                    <span style={{
                      padding: "5px 10px",
                      borderRadius: "20px",
                      fontSize: "12px",
                      fontWeight: 600,
                      background: progress.completed ? "#dcfce7" : "#fee2e2",
                      color: progress.completed ? "#166534" : "#991b1b",
                    }}>
                      {progress.completed ? "Completed" : "Not completed"}
                    </span>
                  </div>

                  <p>Date: {formatDate(progress.completion_date)}</p>
                  <p>Sets completed: {progress.completed_sets ?? "Not recorded"}</p>
                  <p>
                    Repetitions completed:{" "}
                    {progress.completed_repetitions ?? "Not recorded"}
                  </p>
                  <p>Pain level: {progress.pain_level ?? "Not recorded"}/10</p>
                  <p>Patient feedback: {progress.patient_feedback || "None"}</p>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
