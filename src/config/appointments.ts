export const APPOINTMENT_DURATION_MINUTES = 45;
export const CLINIC_DAILY_CAPACITY = 4;

export const APPOINTMENT_SLOTS = [
  "09:00",
  "09:45",
  "10:30",
  "11:15",
  "12:00",
  "16:00",
  "16:45",
  "17:30",
  "18:15",
  "19:00",
] as const;

export function getSlotEndTime(start: string): string {
  const [hours, minutes] = start.split(":").map(Number);
  const total = hours * 60 + minutes + APPOINTMENT_DURATION_MINUTES;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}:00`;
}

export function formatSlotTime(time: string): string {
  const [hours, minutes] = time.split(":").map(Number);
  const suffix = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${String(minutes).padStart(2, "0")} ${suffix}`;
}
