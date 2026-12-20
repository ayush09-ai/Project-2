export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function parseValidDateKey(dateKey) {
  if (typeof dateKey !== "string" || !DATE_KEY_REGEX.test(dateKey)) {
    return null;
  }
  const [yearStr, monthStr, dayStr] = dateKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day, date: d };
}

export function formatTime(value) {
  if (value === null || value === undefined || value === "") {
    return "-";
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === "hour")?.value || "";
  const minute = parts.find((p) => p.type === "minute")?.value || "";
  const dayPeriod = (parts.find((p) => p.type === "dayPeriod")?.value || "").toUpperCase();

  if (!hour || !minute || !dayPeriod) {
    return "-";
  }
  return `${hour}:${minute} ${dayPeriod}`;
}

export function formatHours(hours) {
  if (
    hours === null ||
    hours === undefined ||
    typeof hours === "boolean" ||
    (typeof hours === "string" && hours.trim() === "")
  ) {
    return "-";
  }
  const num = Number(hours);
  if (!Number.isFinite(num) || num < 0) {
    return "-";
  }

  const totalMinutes = Math.round(num * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = String(totalMinutes % 60).padStart(2, "0");
  return `${h}h ${m}m`;
}

export function formatDateLabel(dateKey) {
  const parsed = parseValidDateKey(dateKey);
  if (!parsed) {
    return "-";
  }
  const weekday = WEEKDAY_SHORT[parsed.date.getUTCDay()];
  const day = String(parsed.day).padStart(2, "0");
  const month = MONTH_SHORT[parsed.month - 1];
  return `${weekday}, ${day} ${month} ${parsed.year}`;
}

export function getAttendanceBadgeClass(status) {
  if (status === "Present") return "bg-success";
  if (status === "Half Day") return "bg-warning text-dark";
  return "bg-secondary";
}

export function getTodayState(record) {
  if (!record || !record.checkIn) {
    return "not_checked_in";
  }
  if (!record.checkOut) {
    return "checked_in";
  }
  return "completed";
}

export function getYearOptions(currentYear, count = 3) {
  const years = [];
  for (let i = 0; i < count; i += 1) {
    years.push(currentYear - i);
  }
  return years;
}

export function buildAttendanceParams({
  employee,
  department,
  from,
  to,
  month,
  year,
  page,
  limit,
} = {}) {
  const entries = [
    ["employee", employee],
    ["department", department],
    ["from", from],
    ["to", to],
    ["month", month],
    ["year", year],
    ["page", page],
    ["limit", limit],
  ];

  const params = {};
  for (const [key, value] of entries) {
    if (value !== undefined && value !== null && value !== "" && value !== "all") {
      params[key] = value;
    }
  }
  return params;
}

export function validateManualEntry(values) {
  const v = values || {};
  const errors = {};

  const employee = String(v.employee ?? "").trim();
  if (!employee) {
    errors.employee = "Employee is required.";
  }

  const date = String(v.date ?? "").trim();
  if (!date) {
    errors.date = "Date is required.";
  } else if (!parseValidDateKey(date)) {
    errors.date = "Please enter a valid date (YYYY-MM-DD).";
  }

  const checkIn = String(v.checkIn ?? "").trim();
  let checkInValid = false;
  if (!checkIn) {
    errors.checkIn = "Check-in time is required.";
  } else if (!TIME_REGEX.test(checkIn)) {
    errors.checkIn = "Please enter a valid time (HH:MM).";
  } else {
    checkInValid = true;
  }

  const checkOut = v.checkOut == null ? "" : String(v.checkOut).trim();
  if (checkOut) {
    if (!TIME_REGEX.test(checkOut)) {
      errors.checkOut = "Please enter a valid time (HH:MM).";
    } else if (checkInValid && checkOut <= checkIn) {
      errors.checkOut = "Check-out time must be later than check-in time.";
    }
  }

  return errors;
}

export function buildManualPayload(values) {
  const v = values || {};
  const employee = String(v.employee ?? "").trim();
  const date = String(v.date ?? "").trim();
  const checkIn = String(v.checkIn ?? "").trim();
  const checkOut = v.checkOut == null ? "" : String(v.checkOut).trim();

  const payload = {
    employee,
    date,
    checkIn: `${date}T${checkIn}:00+05:30`,
  };

  if (checkOut) {
    payload.checkOut = `${date}T${checkOut}:00+05:30`;
  }

  return payload;
}

export function getIstMonthYear(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    month: "numeric",
    year: "numeric",
  }).formatToParts(d);

  const month = Number(parts.find((p) => p.type === "month")?.value);
  const year = Number(parts.find((p) => p.type === "year")?.value);
  return { month, year };
}

export function getIstDateKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);

  const year = parts.find((p) => p.type === "year")?.value || "";
  const month = parts.find((p) => p.type === "month")?.value || "";
  const day = parts.find((p) => p.type === "day")?.value || "";
  return `${year}-${month}-${day}`;
}

export function formatMonthYear(month, year) {
  if (
    month === null ||
    month === undefined ||
    year === null ||
    year === undefined ||
    typeof month === "boolean" ||
    typeof year === "boolean" ||
    String(month).trim() === "" ||
    String(year).trim() === ""
  ) {
    return "-";
  }

  const m = Number(month);
  const y = Number(year);
  if (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(y) || y < 1000 || y > 9999) {
    return "-";
  }

  return `${MONTH_NAMES[m - 1]} ${y}`;
}

export function getElapsedHours(checkIn, now = new Date()) {
  if (
    checkIn === null ||
    checkIn === undefined ||
    checkIn === "" ||
    now === null ||
    now === undefined ||
    now === ""
  ) {
    return null;
  }

  const start = checkIn instanceof Date ? checkIn : new Date(checkIn);
  const end = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return null;
  }

  const diffMs = end.getTime() - start.getTime();
  if (diffMs <= 0) {
    return 0;
  }

  return Math.round((diffMs / 3600000) * 100) / 100;
}
