export const PAYROLL_STATUSES = ["Generated", "Paid"];

const isBlank = (val) =>
  val === null ||
  val === undefined ||
  typeof val === "boolean" ||
  (typeof val === "string" && val.trim() === "");

const toStrictInteger = (val) => {
  if (isBlank(val)) return null;
  const num = Number(val);
  if (!Number.isInteger(num)) return null;
  return num;
};

export function formatMoney(value) {
  if (isBlank(value)) {
    return "-";
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return "-";
  }
  return (
    "\u20B9" +
    num.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export function getPayrollStatusBadgeClass(status) {
  if (status === "Generated") return "bg-warning text-dark";
  if (status === "Paid") return "bg-success";
  return "bg-light text-dark";
}

export function getPayrollYearOptions(currentYear, count = 3) {
  const years = [];
  for (let i = 0; i < count; i += 1) {
    years.push(currentYear - i);
  }
  return years;
}

export function getSelectableMonths(year, currentMonth, currentYear) {
  if (year > currentYear) return [];
  const maxMonth = year === currentYear ? currentMonth : 12;
  const months = [];
  for (let m = 1; m <= maxMonth; m += 1) {
    months.push(m);
  }
  return months;
}

export function validateGenerateForm(values, current) {
  const v = values || {};
  const errors = {};

  const validScopes = ["all", "department", "employee"];
  if (!validScopes.includes(v.scope)) {
    errors.scope = "Please select a valid scope.";
  }

  const monthNum = toStrictInteger(v.month);
  const monthValid = monthNum !== null && monthNum >= 1 && monthNum <= 12;
  if (!monthValid) {
    errors.month = "Month must be an integer between 1 and 12.";
  }

  const yearNum = toStrictInteger(v.year);
  const yearValid = yearNum !== null && yearNum >= 1000 && yearNum <= 9999;
  if (!yearValid) {
    errors.year = "Year must be a 4-digit integer.";
  }

  if (
    monthValid &&
    yearValid &&
    current &&
    typeof current === "object" &&
    typeof current.year === "number" &&
    typeof current.month === "number"
  ) {
    if (yearNum > current.year || (yearNum === current.year && monthNum > current.month)) {
      errors.month = "Cannot generate payroll for a future month.";
    }
  }

  if (v.scope === "department" && !String(v.department ?? "").trim()) {
    errors.department = "Department is required.";
  }

  if (v.scope === "employee" && !String(v.employee ?? "").trim()) {
    errors.employee = "Employee is required.";
  }

  const validateOptionalAmount = (raw, key, label) => {
    if (isBlank(raw) && typeof raw !== "boolean") {
      return;
    }
    if (v.scope !== "employee") {
      errors[key] = `${label} is only allowed for a single employee.`;
      return;
    }
    if (typeof raw === "boolean") {
      errors[key] = `${label} must be a number greater than or equal to 0.`;
      return;
    }
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) {
      errors[key] = `${label} must be a number greater than or equal to 0.`;
    }
  };

  validateOptionalAmount(v.bonus, "bonus", "Bonus");
  validateOptionalAmount(v.otherDeductions, "otherDeductions", "Other deductions");

  return errors;
}

export function buildGeneratePayload(values) {
  const v = values || {};
  const payload = {
    month: Number(v.month),
    year: Number(v.year),
  };

  if (v.scope === "department") {
    payload.department = v.department;
  } else if (v.scope === "employee") {
    payload.employee = v.employee;
    if (!isBlank(v.bonus)) {
      payload.bonus = Number(v.bonus);
    }
    if (!isBlank(v.otherDeductions)) {
      payload.otherDeductions = Number(v.otherDeductions);
    }
  }

  return payload;
}

export function buildPayrollParams({
  month,
  year,
  employee,
  department,
  status,
  page,
  limit,
} = {}) {
  const entries = [
    ["month", month],
    ["year", year],
    ["employee", employee],
    ["department", department],
    ["status", status],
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

export function buildSummaryParams({ month, year, department } = {}) {
  const entries = [
    ["month", month],
    ["year", year],
    ["department", department],
  ];

  const params = {};
  for (const [key, value] of entries) {
    if (value !== undefined && value !== null && value !== "" && value !== "all") {
      params[key] = value;
    }
  }
  return params;
}

export function getSlipRows(payroll) {
  if (!payroll) {
    return { earnings: [], deductions: [] };
  }

  const toNum = (val) => {
    if (isBlank(val)) return 0;
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
  };

  const bonus = toNum(payroll.bonus);
  const otherDeductions = toNum(payroll.otherDeductions);

  const earnings = [
    { label: "Basic Salary", amount: toNum(payroll.basicSalary) },
    { label: "House Rent Allowance (HRA)", amount: toNum(payroll.hra) },
    { label: "Special Allowance", amount: toNum(payroll.specialAllowance) },
  ];
  if (bonus > 0) {
    earnings.push({ label: "Bonus", amount: bonus });
  }

  const deductions = [
    { label: "Provident Fund (PF)", amount: toNum(payroll.pf) },
    { label: "Professional Tax", amount: toNum(payroll.professionalTax) },
  ];
  if (otherDeductions > 0) {
    deductions.push({ label: "Other Deductions", amount: otherDeductions });
  }

  return { earnings, deductions };
}

export function canMarkPaid(payroll) {
  return Boolean(payroll && payroll.status === "Generated");
}

export function canDeletePayroll(payroll) {
  return Boolean(payroll && payroll.status === "Generated");
}

export function formatPaidProgress(summary) {
  if (!summary || typeof summary.count !== "number" || summary.count <= 0) {
    return "No payroll generated";
  }
  return `${summary.paidCount ?? 0} of ${summary.count} paid`;
}

export function getSlipFileName(payroll) {
  if (!payroll) {
    return "Salary-Slip";
  }
  const mm = String(payroll.month).padStart(2, "0");
  const empId =
    payroll.employee &&
    typeof payroll.employee === "object" &&
    payroll.employee.employeeId
      ? payroll.employee.employeeId
      : null;

  if (empId) {
    return `Salary-Slip-${empId}-${payroll.year}-${mm}`;
  }
  return `Salary-Slip-${payroll.year}-${mm}`;
}
