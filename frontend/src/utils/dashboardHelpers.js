export const MONTH_SHORT = [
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

export const LEAVE_STATUS_COLORS = {
  Pending: "#ffc107",
  Approved: "#198754",
  Rejected: "#dc3545",
  Cancelled: "#6c757d",
};

const LEAVE_STATUS_ORDER = ["Pending", "Approved", "Rejected", "Cancelled"];
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const isBlank = (val) =>
  val === null ||
  val === undefined ||
  typeof val === "boolean" ||
  (typeof val === "string" && val.trim() === "");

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

  return { year, month, day };
}

export function formatShortDate(dateKey) {
  const parsed = parseValidDateKey(dateKey);
  if (!parsed) {
    return "-";
  }
  const dd = String(parsed.day).padStart(2, "0");
  return `${dd} ${MONTH_SHORT[parsed.month - 1]}`;
}

export function formatMonthShort(month, year) {
  if (isBlank(month) || isBlank(year)) {
    return "-";
  }
  const m = Number(month);
  const y = Number(year);
  if (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(y) || y < 1000 || y > 9999) {
    return "-";
  }
  return `${MONTH_SHORT[m - 1]} ${y}`;
}

export function getTrendChartData(trend) {
  if (!Array.isArray(trend)) {
    return { labels: [], values: [] };
  }
  return {
    labels: trend.map((item) => formatShortDate(item?.date)),
    values: trend.map((item) => Number(item?.present) || 0),
  };
}

export function getDepartmentChartData(departmentWise) {
  if (!Array.isArray(departmentWise)) {
    return { labels: [], values: [] };
  }
  return {
    labels: departmentWise.map((item) => item?.department?.name || "Unknown"),
    values: departmentWise.map((item) => Number(item?.count) || 0),
  };
}

export function getLeaveStatusChartData(leaveByStatus) {
  const src = leaveByStatus || {};
  return {
    labels: [...LEAVE_STATUS_ORDER],
    values: LEAVE_STATUS_ORDER.map((status) => Number(src[status]) || 0),
    colors: LEAVE_STATUS_ORDER.map((status) => LEAVE_STATUS_COLORS[status]),
  };
}

export function getPayrollTrendChartData(payrollTrend) {
  if (!Array.isArray(payrollTrend)) {
    return { labels: [], values: [] };
  }
  return {
    labels: payrollTrend.map((item) => formatMonthShort(item?.month, item?.year)),
    values: payrollTrend.map((item) => Number(item?.totalNet) || 0),
  };
}

export function hasChartData(values) {
  if (!Array.isArray(values)) {
    return false;
  }
  return values.some((v) => Number(v) > 0);
}

export function getStatCards(data, role) {
  const isManager = role === "manager";
  return [
    {
      key: "total",
      label: isManager ? "Team Members" : "Total Employees",
      value: Number(data?.employees?.total) || 0,
      icon: "bi-people",
      variant: "primary",
    },
    {
      key: "active",
      label: isManager ? "Active Members" : "Active Employees",
      value: Number(data?.employees?.active) || 0,
      icon: "bi-person-check",
      variant: "success",
    },
    {
      key: "present",
      label: "Present Today",
      value: Number(data?.today?.present) || 0,
      icon: "bi-calendar-check",
      variant: "info",
    },
    {
      key: "onLeave",
      label: "On Leave Today",
      value: Number(data?.today?.onLeave) || 0,
      icon: "bi-calendar-x",
      variant: "warning",
    },
    {
      key: "absent",
      label: "Absent Today",
      value: Number(data?.today?.absent) || 0,
      icon: "bi-person-x",
      variant: "danger",
    },
    {
      key: "pendingLeaves",
      label: "Pending Leaves",
      value: Number(data?.pendingLeaves) || 0,
      icon: "bi-hourglass-split",
      variant: "secondary",
    },
  ];
}

export function getAttendanceRate(present, active) {
  const a = Number(active) || 0;
  if (a <= 0) {
    return 0;
  }
  const p = Number(present) || 0;
  return Math.min(100, Math.max(0, Math.round((p / a) * 100)));
}

export function getTodayStatusText(today) {
  if (!today || today.checkedIn !== true) {
    return "Not checked in";
  }
  if (today.checkOut === null || today.checkOut === undefined || today.checkOut === "") {
    return "Checked in";
  }
  return "Checked out";
}

export function getEmployeeSummaryCards(data) {
  if (data === null || data === undefined) {
    return [];
  }
  return [
    {
      key: "presentDays",
      label: "Present Days",
      value: Number(data?.thisMonth?.presentDays) || 0,
    },
    {
      key: "halfDays",
      label: "Half Days",
      value: Number(data?.thisMonth?.halfDays) || 0,
    },
    {
      key: "totalHours",
      label: "Hours Worked",
      value: Number(data?.thisMonth?.totalHours) || 0,
    },
    {
      key: "pendingLeaves",
      label: "Pending Leaves",
      value: Number(data?.leave?.pending) || 0,
    },
    {
      key: "approvedDays",
      label: "Approved Leave Days",
      value: Number(data?.leave?.approvedDaysThisYear) || 0,
    },
  ];
}

export function getDashboardParams({ department, month, year } = {}) {
  const keep = (val) => val !== undefined && val !== null && val !== "" && val !== "all";
  const hasDept = keep(department);
  const hasMonth = keep(month);
  const hasYear = keep(year);

  const params = {};
  if (hasDept) {
    params.department = department;
  }
  if (hasMonth && hasYear) {
    params.month = month;
    params.year = year;
  }
  return params;
}

export function getIstHour(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) {
    return NaN;
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(d);

  const hourPart = parts.find((p) => p.type === "hour")?.value;
  return Number.parseInt(hourPart, 10) % 24;
}

export function getGreeting(hour) {
  if (typeof hour !== "number" || !Number.isInteger(hour) || hour < 0 || hour > 23) {
    return "Welcome";
  }
  if (hour <= 11) {
    return "Good morning";
  }
  if (hour <= 16) {
    return "Good afternoon";
  }
  return "Good evening";
}

export function getDashboardView(role) {
  if (role === "admin") return "company";
  if (role === "manager") return "team";
  if (role === "employee") return "personal";
  return "none";
}

export function canSeePayrollWidgets(role) {
  return role === "admin";
}
