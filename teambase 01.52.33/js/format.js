const danish = "da-DK";

export function time(value) {
  return new Date(value).toLocaleTimeString(danish, { hour: "2-digit", minute: "2-digit" });
}

export function day(value) {
  return new Date(value).toLocaleDateString(danish, { day: "numeric", month: "long" });
}

export function weekday(value) {
  const text = new Date(value).toLocaleDateString(danish, { weekday: "long" });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function relativeDay(value) {
  const date = new Date(value);
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  if (sameDay(date, today)) return "I dag";
  if (sameDay(date, tomorrow)) return "I morgen";
  return weekday(date);
}

export function sameDay(a, b) {
  const left = new Date(a);
  const right = new Date(b);
  return left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate();
}

export function duration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function hoursMinutes(ms) {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return `${hours} t ${minutes} min`;
}

export function decimalHours(ms) {
  return `${(ms / 3600000).toFixed(2).replace(".", ",")}t`;
}

export function monthTitle(year, month) {
  const date = new Date(year, month - 1, 1);
  const text = date.toLocaleDateString(danish, { month: "long", year: "numeric" });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function statusTitle(status) {
  if (status === "draft") return "Kladde";
  if (status === "collecting_wishes") return "Ønsker";
  if (status === "published") return "Publiceret";
  return status;
}

export function toLocalInput(value) {
  const date = new Date(value);
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function displayName(person) {
  const name = person?.full_name?.trim() ?? "";
  return name || "Medarbejder";
}

export function firstName(person) {
  return displayName(person).split(" ")[0];
}

export function initials(person) {
  const parts = displayName(person).split(" ").filter(Boolean);
  const letters = parts.slice(0, 2).map((part) => part[0]).join("");
  return (letters || "?").toUpperCase();
}

export function isComputer() {
  return !/iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
}

export function dateKey(value = new Date()) {
  const date = new Date(value);
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isoWeekday(value = new Date()) {
  const day = new Date(value).getDay();
  return day === 0 ? 7 : day;
}

export function addDays(value, amount) {
  const date = new Date(value);
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + amount);
  return date;
}

export function money(amount) {
  return Number(amount || 0).toLocaleString("da-DK", { style: "currency", currency: "DKK" });
}

export function shiftPay(clockIn, clockOut, rate, allowances) {
  const start = new Date(clockIn);
  const end = new Date(clockOut);
  let total = ((end - start) / 3600000) * Number(rate || 0);
  for (const allowance of allowances) {
    if (allowance.unit === "shift") total += Number(allowance.amount);
    if (allowance.unit === "hour" && allowance.starts_at && allowance.ends_at) {
      total += overlapHours(start, end, allowance.starts_at, allowance.ends_at) * Number(allowance.amount);
    }
  }
  return total;
}

function overlapHours(clockIn, clockOut, startText, endText) {
  const [startHour, startMinute] = String(startText).slice(0, 5).split(":").map(Number);
  const [endHour, endMinute] = String(endText).slice(0, 5).split(":").map(Number);
  const windowStart = new Date(clockIn);
  windowStart.setHours(startHour, startMinute, 0, 0);
  const windowEnd = new Date(clockIn);
  windowEnd.setHours(endHour, endMinute, 0, 0);
  const overlapStart = Math.max(clockIn.getTime(), windowStart.getTime());
  const overlapEnd = Math.min(clockOut.getTime(), windowEnd.getTime());
  return Math.max(0, (overlapEnd - overlapStart) / 3600000);
}

export function sameLocalDay(start, end) {
  const left = new Date(start);
  const right = new Date(end);
  return left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate();
}

export function previewText(message) {
  const body = message?.body?.trim() ?? "";
  if (body) return body;
  if (message?.media_kind === "video" || /\.(mp4|mov|webm)$/i.test(message?.image_path || "")) return "Video";
  if (message?.image_path) return "Billede";
  return "Ingen beskeder endnu";
}
