const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\d{10}$/;

export function validateEmployeeForm(values, mode) {
  const v = values || {};
  const errors = {};

  if (!String(v.name ?? "").trim()) {
    errors.name = "Name is required.";
  }

  const trimmedEmail = String(v.email ?? "").trim();
  if (!trimmedEmail) {
    errors.email = "Email is required.";
  } else if (!EMAIL_REGEX.test(trimmedEmail)) {
    errors.email = "Please enter a valid email address.";
  }

  if (mode === "create") {
    const rawPassword = v.password == null ? "" : String(v.password);
    if (!rawPassword) {
      errors.password = "Password is required.";
    } else if (rawPassword.length < 6) {
      errors.password = "Password must be at least 6 characters.";
    }
  }

  const trimmedPhone = String(v.phone ?? "").trim();
  if (trimmedPhone && !PHONE_REGEX.test(trimmedPhone)) {
    errors.phone = "Phone number must be exactly 10 digits.";
  }

  if (!String(v.department ?? "").trim()) {
    errors.department = "Department is required.";
  }

  if (!String(v.designation ?? "").trim()) {
    errors.designation = "Designation is required.";
  }

  const rawSalary = v.salary;
  if (
    rawSalary === undefined ||
    rawSalary === null ||
    typeof rawSalary === "boolean" ||
    String(rawSalary).trim() === ""
  ) {
    errors.salary = "Salary is required.";
  } else {
    const numericSalary = Number(rawSalary);
    if (!Number.isFinite(numericSalary) || numericSalary < 0) {
      errors.salary = "Salary must be a number greater than or equal to 0.";
    }
  }

  const roleValue = v.role == null ? "" : String(v.role).trim();
  if (roleValue && roleValue !== "employee" && roleValue !== "manager") {
    errors.role = "Role must be either employee or manager.";
  }

  return errors;
}

export function buildEmployeePayload(values, mode) {
  const v = values || {};
  const payload = {};

  const trimmedName = String(v.name ?? "").trim();
  const normalizedEmail = String(v.email ?? "").trim().toLowerCase();
  const trimmedPhone = String(v.phone ?? "").trim();
  const trimmedDesignation = String(v.designation ?? "").trim();
  const joiningDate = v.joiningDate == null ? "" : String(v.joiningDate).trim();
  const roleValue = v.role == null ? "" : String(v.role).trim();
  const statusValue = v.status == null ? "" : String(v.status).trim();

  if (mode === "create") {
    payload.name = trimmedName;
    payload.email = normalizedEmail;
    payload.password = v.password == null ? "" : String(v.password);
    if (trimmedPhone) payload.phone = trimmedPhone;
    payload.department = v.department;
    payload.designation = trimmedDesignation;
    payload.salary = Number(v.salary);
    if (joiningDate) payload.joiningDate = joiningDate;
    if (roleValue) payload.role = roleValue;
  } else {
    payload.name = trimmedName;
    payload.email = normalizedEmail;
    if (trimmedPhone) payload.phone = trimmedPhone;
    payload.department = v.department;
    payload.designation = trimmedDesignation;
    payload.salary = Number(v.salary);
    if (joiningDate) payload.joiningDate = joiningDate;
    if (statusValue) payload.status = statusValue;
    if (roleValue) payload.role = roleValue;
  }

  return payload;
}

export function validateDepartmentForm(values) {
  const v = values || {};
  if (!String(v.name ?? "").trim()) {
    return { name: "Department name is required." };
  }
  return {};
}

export function buildEmployeeParams({ search, department, status, page, limit } = {}) {
  const params = {};

  const trimmedSearch = search == null ? "" : String(search).trim();
  if (trimmedSearch !== "" && trimmedSearch !== "all") {
    params.search = trimmedSearch;
  }

  if (department !== undefined && department !== null && department !== "" && department !== "all") {
    params.department = department;
  }

  if (status !== undefined && status !== null && status !== "" && status !== "all") {
    params.status = status;
  }

  if (page !== undefined && page !== null && page !== "" && page !== "all") {
    params.page = page;
  }

  if (limit !== undefined && limit !== null && limit !== "" && limit !== "all") {
    params.limit = limit;
  }

  return params;
}

export function formatCurrency(value) {
  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean" ||
    (typeof value === "string" && value.trim() === "")
  ) {
    return "-";
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return "-";
  }
  return "\u20B9" + num.toLocaleString("en-IN");
}

export function formatDate(value) {
  if (value === null || value === undefined || value === "") {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).formatToParts(date);

  const day = parts.find((p) => p.type === "day")?.value || "";
  const month = parts.find((p) => p.type === "month")?.value || "";
  const year = parts.find((p) => p.type === "year")?.value || "";
  return `${day} ${month} ${year}`;
}

export function toDateInput(value) {
  if (value === null || value === undefined || value === "") {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value || "";
  const month = parts.find((p) => p.type === "month")?.value || "";
  const day = parts.find((p) => p.type === "day")?.value || "";
  return `${year}-${month}-${day}`;
}

export function getPageNumbers(page, pages) {
  if (!pages || pages < 1) {
    return [];
  }
  const start = Math.max(1, Math.min(page - 2, pages - 4));
  const end = Math.min(pages, start + 4);
  const result = [];
  for (let i = start; i <= end; i += 1) {
    result.push(i);
  }
  return result;
}

export function getStatusBadgeClass(status) {
  if (status === "Active") return "bg-success";
  if (status === "Inactive") return "bg-secondary";
  return "bg-light text-dark";
}

export function getErrorMessage(error) {
  if (!error) {
    return "Something went wrong. Please try again.";
  }
  if (!error.response) {
    return "Cannot reach server. Please check your connection.";
  }
  if (error.response.data?.message) {
    return error.response.data.message;
  }
  return "Something went wrong. Please try again.";
}
