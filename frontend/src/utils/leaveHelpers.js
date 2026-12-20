export const LEAVE_TYPES = ["Casual", "Sick", "Earned"];
export const LEAVE_STATUSES = ["Pending", "Approved", "Rejected", "Cancelled"];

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

function parseValidDateKey(value) {
  if (typeof value !== "string" || !DATE_KEY_REGEX.test(value)) {
    return null;
  }
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const utcMs = Date.UTC(year, month - 1, day);
  const d = new Date(utcMs);
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day, utcMs };
}

export function calcLeaveDays(start, end) {
  const s = parseValidDateKey(start);
  const e = parseValidDateKey(end);
  if (!s || !e || e.utcMs < s.utcMs) {
    return 0;
  }
  return Math.round((e.utcMs - s.utcMs) / 86400000) + 1;
}

export function formatLeaveRange(start, end) {
  const s = parseValidDateKey(start);
  const e = parseValidDateKey(end);
  if (!s || !e) {
    return "-";
  }
  const sDay = String(s.day).padStart(2, "0");
  const eDay = String(e.day).padStart(2, "0");
  const sMonth = MONTH_SHORT[s.month - 1];
  const eMonth = MONTH_SHORT[e.month - 1];

  if (start === end) {
    return `${sDay} ${sMonth} ${s.year}`;
  }
  if (s.year === e.year) {
    return `${sDay} ${sMonth} - ${eDay} ${eMonth} ${s.year}`;
  }
  return `${sDay} ${sMonth} ${s.year} - ${eDay} ${eMonth} ${e.year}`;
}

export function getLeaveStatusBadgeClass(status) {
  switch (status) {
    case "Pending":
      return "bg-warning text-dark";
    case "Approved":
      return "bg-success";
    case "Rejected":
      return "bg-danger";
    case "Cancelled":
      return "bg-secondary";
    default:
      return "bg-light text-dark";
  }
}

export function validateLeaveForm(values, todayKey) {
  const v = values || {};
  const errors = {};

  if (!LEAVE_TYPES.includes(v.leaveType)) {
    errors.leaveType = "Please select a valid leave type.";
  }

  const startDate = v.startDate == null ? "" : String(v.startDate).trim();
  const parsedStart = parseValidDateKey(startDate);
  if (!startDate) {
    errors.startDate = "Start date is required.";
  } else if (!parsedStart) {
    errors.startDate = "Please enter a valid start date.";
  } else if (todayKey && startDate < todayKey) {
    errors.startDate = "Start date cannot be in the past.";
  }

  const endDate = v.endDate == null ? "" : String(v.endDate).trim();
  const parsedEnd = parseValidDateKey(endDate);
  if (!endDate) {
    errors.endDate = "End date is required.";
  } else if (!parsedEnd) {
    errors.endDate = "Please enter a valid end date.";
  } else if (parsedStart) {
    if (endDate < startDate) {
      errors.endDate = "End date cannot be before start date.";
    } else if (parsedEnd.year !== parsedStart.year) {
      errors.endDate = "Start date and end date must be in the same year.";
    }
  }

  const reason = v.reason == null ? "" : String(v.reason).trim();
  if (!reason) {
    errors.reason = "Reason is required.";
  }

  return errors;
}

export function buildLeavePayload(values) {
  const v = values || {};
  return {
    leaveType: v.leaveType,
    startDate: v.startDate,
    endDate: v.endDate,
    reason: v.reason == null ? "" : String(v.reason).trim(),
  };
}

export function buildLeaveParams({
  status,
  employee,
  department,
  year,
  page,
  limit,
} = {}) {
  const entries = [
    ["status", status],
    ["employee", employee],
    ["department", department],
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

export function getBalancePercent(entry) {
  if (!entry || typeof entry.allotted !== "number" || entry.allotted <= 0) {
    return 0;
  }
  const used = typeof entry.used === "number" ? entry.used : 0;
  const pending = typeof entry.pending === "number" ? entry.pending : 0;
  const pct = Math.round(((used + pending) / entry.allotted) * 100);
  return Math.min(100, Math.max(0, pct));
}

export function getRemainingFor(balance, type) {
  const remaining = balance?.[type]?.remaining;
  return typeof remaining === "number" ? remaining : 0;
}

export function canCancelLeave(leave) {
  return Boolean(leave && leave.status === "Pending");
}

export function canReviewLeave(leave, role, ownEmployeeId) {
  if (!leave || leave.status !== "Pending") {
    return false;
  }
  if (role === "admin") {
    return true;
  }
  if (role === "manager") {
    return leave.employee?._id !== ownEmployeeId;
  }
  return false;
}

export function buildReviewPayload(status, comment) {
  const trimmed = comment == null ? "" : String(comment).trim();
  if (trimmed) {
    return { status, comment: trimmed };
  }
  return { status };
}

export function getLeaveYearOptions(currentYear, count = 4) {
  const years = [];
  for (let i = 0; i < count; i += 1) {
    years.push(currentYear + 1 - i);
  }
  return years;
}

export function truncateText(text, max) {
  if (text === null || text === undefined) {
    return "";
  }
  const str = String(text);
  if (str.length <= max) {
    return str;
  }
  return str.slice(0, max) + "...";
}
