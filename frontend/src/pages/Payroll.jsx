import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../api/axios";
import Modal from "../components/Modal";
import { useAuth } from "../context/AuthContext";
import {
  MONTH_NAMES,
  formatMonthYear,
  getIstMonthYear,
} from "../utils/attendanceHelpers";
import {
  formatDate,
  getErrorMessage,
  getPageNumbers,
} from "../utils/employeeHelpers";
import {
  PAYROLL_STATUSES,
  buildGeneratePayload,
  buildPayrollParams,
  buildSummaryParams,
  canDeletePayroll,
  canMarkPaid,
  formatMoney,
  formatPaidProgress,
  getPayrollStatusBadgeClass,
  getPayrollYearOptions,
  getSelectableMonths,
  getSlipFileName,
  getSlipRows,
  validateGenerateForm,
} from "../utils/payrollHelpers";

const PAGE_LIMIT = 10;

function PaginationFooter({ page, pages, total, limit, onPageChange }) {
  if (total <= 0) return null;
  const pageNumbers = getPageNumbers(page, pages);
  const startItem = (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, total);

  return (
    <div className="card-footer bg-white d-flex flex-wrap align-items-center justify-content-between gap-2">
      <span className="text-muted small">
        Showing {startItem}-{endItem} of {total}
      </span>
      <nav aria-label="Payroll pagination">
        <ul className="pagination pagination-sm mb-0">
          <li className={`page-item ${page <= 1 ? "disabled" : ""}`}>
            <button
              type="button"
              className="page-link"
              onClick={() => onPageChange(Math.max(1, page - 1))}
              disabled={page <= 1}
            >
              Previous
            </button>
          </li>
          {pageNumbers.map((num) => (
            <li key={num} className={`page-item ${num === page ? "active" : ""}`}>
              <button
                type="button"
                className="page-link"
                onClick={() => onPageChange(num)}
              >
                {num}
              </button>
            </li>
          ))}
          <li className={`page-item ${page >= pages ? "disabled" : ""}`}>
            <button
              type="button"
              className="page-link"
              onClick={() => onPageChange(Math.min(pages, page + 1))}
              disabled={page >= pages}
            >
              Next
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}

function Payroll() {
  const { role } = useAuth();
  const isAdmin = role === "admin";

  const currentIst = useMemo(() => getIstMonthYear(), []);
  const yearOptions = useMemo(
    () => getPayrollYearOptions(currentIst.year),
    [currentIst.year]
  );

  const isMountedRef = useRef(true);
  const successTimerRef = useRef(null);
  const myReqRef = useRef(0);
  const summaryReqRef = useRef(0);
  const adminListReqRef = useRef(0);
  const slipReqRef = useRef(0);

  const [successMessage, setSuccessMessage] = useState("");

  // My Salary Slips (employee, manager)
  const [myYear, setMyYear] = useState("all");
  const [myPage, setMyPage] = useState(1);
  const [myPayrolls, setMyPayrolls] = useState([]);
  const [myTotal, setMyTotal] = useState(0);
  const [myPages, setMyPages] = useState(0);
  const [myLoading, setMyLoading] = useState(!isAdmin);
  const [myError, setMyError] = useState("");
  const [myReloadTick, setMyReloadTick] = useState(0);

  // Admin lookup lists
  const [departmentOptions, setDepartmentOptions] = useState([]);
  const [employeeOptions, setEmployeeOptions] = useState([]);

  // Admin filters
  const [month, setMonth] = useState(String(currentIst.month));
  const [year, setYear] = useState(String(currentIst.year));
  const [department, setDepartment] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [reloadTick, setReloadTick] = useState(0);

  // Admin summary cards
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(isAdmin);
  const [summaryError, setSummaryError] = useState("");

  // Admin payroll list
  const [payrolls, setPayrolls] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(0);
  const [loading, setLoading] = useState(isAdmin);
  const [listError, setListError] = useState("");

  // Generate Payroll modal
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [genValues, setGenValues] = useState(() => ({
    scope: "all",
    month: String(currentIst.month),
    year: String(currentIst.year),
    department: "",
    employee: "",
    bonus: "",
    otherDeductions: "",
  }));
  const [genErrors, setGenErrors] = useState({});
  const [genServerError, setGenServerError] = useState("");
  const [genSaving, setGenSaving] = useState(false);

  // Mark Paid modal
  const [payTarget, setPayTarget] = useState(null);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  // View salary slip modal (all roles)
  const [slipId, setSlipId] = useState(null);
  const [slip, setSlip] = useState(null);
  const [slipLoading, setSlipLoading] = useState(false);
  const [slipError, setSlipError] = useState("");

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
      }
    };
  }, []);

  const showSuccess = useCallback((message) => {
    if (successTimerRef.current) {
      clearTimeout(successTimerRef.current);
    }
    setSuccessMessage(message);
    successTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) {
        setSuccessMessage("");
      }
    }, 4000);
  }, []);

  // Load admin lookups
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;

    api
      .get("/departments")
      .then((res) => {
        if (!active || !isMountedRef.current) return;
        setDepartmentOptions(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {
        // Keep empty list on failure
      });

    api
      .get("/employees", { params: { status: "Active", limit: 100 } })
      .then((res) => {
        if (!active || !isMountedRef.current) return;
        const list = Array.isArray(res.data?.employees) ? res.data.employees : [];
        setEmployeeOptions(list);
      })
      .catch(() => {
        // Keep empty list on failure
      });

    return () => {
      active = false;
    };
  }, [isAdmin]);

  // Fetch My Salary Slips (employee, manager)
  const fetchMyPayrolls = useCallback(async () => {
    if (isAdmin) return;
    const reqId = ++myReqRef.current;
    setMyLoading(true);
    setMyError("");

    try {
      const params = buildPayrollParams({
        year: myYear === "all" ? "all" : Number(myYear),
        page: myPage,
        limit: PAGE_LIMIT,
      });
      const res = await api.get("/payroll/my", { params });
      if (!isMountedRef.current || reqId !== myReqRef.current) return;

      const data = res.data || {};
      setMyPayrolls(Array.isArray(data.payrolls) ? data.payrolls : []);
      setMyTotal(typeof data.total === "number" ? data.total : 0);
      setMyPages(typeof data.pages === "number" ? data.pages : 0);
    } catch (error) {
      if (!isMountedRef.current || reqId !== myReqRef.current) return;
      setMyError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current && reqId === myReqRef.current) {
        setMyLoading(false);
      }
    }
  }, [isAdmin, myYear, myPage]);

  useEffect(() => {
    if (!isAdmin) {
      fetchMyPayrolls();
    }
  }, [isAdmin, fetchMyPayrolls, myReloadTick]);

  // Fetch admin summary
  const fetchSummary = useCallback(async () => {
    if (!isAdmin) return;
    const reqId = ++summaryReqRef.current;
    setSummaryLoading(true);
    setSummaryError("");

    try {
      const params = buildSummaryParams({
        month: Number(month),
        year: Number(year),
        department,
      });
      const res = await api.get("/payroll/summary", { params });
      if (!isMountedRef.current || reqId !== summaryReqRef.current) return;
      setSummary(res.data ?? null);
    } catch (error) {
      if (!isMountedRef.current || reqId !== summaryReqRef.current) return;
      setSummaryError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current && reqId === summaryReqRef.current) {
        setSummaryLoading(false);
      }
    }
  }, [isAdmin, month, year, department]);

  useEffect(() => {
    if (isAdmin) {
      fetchSummary();
    }
  }, [isAdmin, fetchSummary, reloadTick]);

  // Fetch admin payroll table
  const fetchAdminPayrolls = useCallback(async () => {
    if (!isAdmin) return;
    const reqId = ++adminListReqRef.current;
    setLoading(true);
    setListError("");

    try {
      const params = buildPayrollParams({
        month: Number(month),
        year: Number(year),
        department,
        status,
        page,
        limit: PAGE_LIMIT,
      });
      const res = await api.get("/payroll", { params });
      if (!isMountedRef.current || reqId !== adminListReqRef.current) return;

      const data = res.data || {};
      setPayrolls(Array.isArray(data.payrolls) ? data.payrolls : []);
      setTotal(typeof data.total === "number" ? data.total : 0);
      setPages(typeof data.pages === "number" ? data.pages : 0);
    } catch (error) {
      if (!isMountedRef.current || reqId !== adminListReqRef.current) return;
      setListError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current && reqId === adminListReqRef.current) {
        setLoading(false);
      }
    }
  }, [isAdmin, month, year, department, status, page]);

  useEffect(() => {
    if (isAdmin) {
      fetchAdminPayrolls();
    }
  }, [isAdmin, fetchAdminPayrolls, reloadTick]);

  // View salary slip
  const fetchSlip = useCallback(async (id) => {
    const reqId = ++slipReqRef.current;
    setSlipLoading(true);
    setSlipError("");
    setSlip(null);

    try {
      const res = await api.get(`/payroll/${id}`);
      if (!isMountedRef.current || reqId !== slipReqRef.current) return;
      setSlip(res.data ?? null);
    } catch (error) {
      if (!isMountedRef.current || reqId !== slipReqRef.current) return;
      setSlipError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current && reqId === slipReqRef.current) {
        setSlipLoading(false);
      }
    }
  }, []);

  const openSlipModal = (id) => {
    setSlipId(id);
    fetchSlip(id);
  };

  const closeSlipModal = () => {
    slipReqRef.current += 1;
    setSlipId(null);
    setSlip(null);
    setSlipError("");
    setSlipLoading(false);
  };

  const handlePrintSlip = () => {
    if (!slip) return;
    const previousTitle = document.title;
    document.title = getSlipFileName(slip);
    window.print();
    document.title = previousTitle;
  };

  // Generate Payroll modal handlers
  const openGenerateModal = () => {
    setGenValues({
      scope: "all",
      month: String(currentIst.month),
      year: String(currentIst.year),
      department: "",
      employee: "",
      bonus: "",
      otherDeductions: "",
    });
    setGenErrors({});
    setGenServerError("");
    setShowGenerateModal(true);
  };

  const closeGenerateModal = () => {
    if (genSaving) return;
    setShowGenerateModal(false);
    setGenErrors({});
    setGenServerError("");
  };

  const handleGenFieldChange = (field, value) => {
    setGenValues((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "year") {
        const allowed = getSelectableMonths(
          Number(value),
          currentIst.month,
          currentIst.year
        );
        if (allowed.length > 0 && !allowed.includes(Number(prev.month))) {
          next.month = String(allowed[allowed.length - 1]);
        }
      }
      return next;
    });

    if (genErrors[field]) {
      setGenErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleGenerateSubmit = async (event) => {
    event.preventDefault();
    setGenServerError("");

    const errors = validateGenerateForm(genValues, currentIst);
    if (Object.keys(errors).length > 0) {
      setGenErrors(errors);
      return;
    }

    const payload = buildGeneratePayload(genValues);
    setGenSaving(true);

    try {
      const res = await api.post("/payroll/generate", payload);
      if (!isMountedRef.current) return;
      const created = res.data?.created ?? 0;
      const skipped = res.data?.skipped ?? 0;
      setShowGenerateModal(false);
      setMonth(String(payload.month));
      setYear(String(payload.year));
      setPage(1);
      setReloadTick((t) => t + 1);
      showSuccess(
        `Payroll generated: ${created} created, ${skipped} skipped (already generated).`
      );
    } catch (error) {
      if (!isMountedRef.current) return;
      setGenServerError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current) {
        setGenSaving(false);
      }
    }
  };

  // Mark Paid handlers
  const openPayModal = (record) => {
    setPayTarget(record);
    setPayError("");
  };

  const closePayModal = () => {
    if (paying) return;
    setPayTarget(null);
    setPayError("");
  };

  const handleConfirmPay = async () => {
    if (!payTarget) return;
    setPaying(true);
    setPayError("");

    try {
      await api.put(`/payroll/${payTarget._id}/pay`);
      if (!isMountedRef.current) return;
      setPayTarget(null);
      setReloadTick((t) => t + 1);
      showSuccess("Marked as paid.");
    } catch (error) {
      if (!isMountedRef.current) return;
      setPayError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current) {
        setPaying(false);
      }
    }
  };

  // Delete handlers
  const openDeleteModal = (record) => {
    setDeleteTarget(record);
    setDeleteError("");
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeleteTarget(null);
    setDeleteError("");
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError("");

    try {
      await api.delete(`/payroll/${deleteTarget._id}`);
      if (!isMountedRef.current) return;
      setDeleteTarget(null);
      if (payrolls.length === 1 && page > 1) {
        setPage((p) => p - 1);
      }
      setReloadTick((t) => t + 1);
      showSuccess("Payroll deleted.");
    } catch (error) {
      if (!isMountedRef.current) return;
      setDeleteError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current) {
        setDeleting(false);
      }
    }
  };

  const selectableMonths = getSelectableMonths(
    Number(genValues.year),
    currentIst.month,
    currentIst.year
  );

  const slipRows = getSlipRows(slip);
  const slipDeptName =
    slip?.employee?.department &&
    typeof slip.employee.department === "object" &&
    slip.employee.department.name
      ? slip.employee.department.name
      : "-";

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
        <h1 className="h4 mb-0">{isAdmin ? "Payroll" : "My Salary Slips"}</h1>
        {isAdmin && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={openGenerateModal}
          >
            <i className="bi bi-plus-lg me-1" />
            Generate Payroll
          </button>
        )}
      </div>

      {successMessage && (
        <div className="alert alert-success alert-dismissible fade show" role="alert">
          {successMessage}
          <button
            type="button"
            className="btn-close"
            aria-label="Close"
            onClick={() => setSuccessMessage("")}
          />
        </div>
      )}

      {/* Employee & Manager View: My Salary Slips */}
      {!isAdmin && (
        <div>
          <div className="card shadow-sm mb-3">
            <div className="card-body">
              <div className="row g-2 align-items-end">
                <div className="col-6 col-sm-4 col-md-3">
                  <label htmlFor="my-payroll-year" className="form-label small text-muted mb-1">
                    Year
                  </label>
                  <select
                    id="my-payroll-year"
                    className="form-select"
                    value={myYear}
                    onChange={(e) => {
                      setMyYear(e.target.value);
                      setMyPage(1);
                    }}
                  >
                    <option value="all">All years</option>
                    {yearOptions.map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div className="card shadow-sm">
            <div className="card-body p-0">
              {myLoading ? (
                <div className="text-center py-5">
                  <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Loading salary slips...</span>
                  </div>
                </div>
              ) : myError ? (
                <div className="p-4">
                  <div
                    className="alert alert-danger d-flex align-items-center justify-content-between mb-0"
                    role="alert"
                  >
                    <span>{myError}</span>
                    <button
                      type="button"
                      className="btn btn-outline-danger btn-sm ms-3"
                      onClick={() => setMyReloadTick((t) => t + 1)}
                    >
                      Retry
                    </button>
                  </div>
                </div>
              ) : myPayrolls.length === 0 ? (
                <div className="text-center text-muted py-5">No salary slips yet</div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Month</th>
                        <th>Gross</th>
                        <th>Deductions</th>
                        <th>Net pay</th>
                        <th>Status</th>
                        <th className="text-end">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {myPayrolls.map((rec) => (
                        <tr key={rec._id}>
                          <td className="fw-medium text-nowrap">
                            {formatMonthYear(rec.month, rec.year)}
                          </td>
                          <td className="text-nowrap">
                            {formatMoney(rec.grossEarnings)}
                          </td>
                          <td className="text-nowrap">
                            {formatMoney(rec.totalDeductions)}
                          </td>
                          <td className="fw-bold text-nowrap">
                            {formatMoney(rec.netSalary)}
                          </td>
                          <td>
                            <span
                              className={`badge ${getPayrollStatusBadgeClass(rec.status)}`}
                            >
                              {rec.status}
                            </span>
                          </td>
                          <td className="text-end text-nowrap">
                            <button
                              type="button"
                              className="btn btn-outline-secondary btn-sm"
                              onClick={() => openSlipModal(rec._id)}
                            >
                              View
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {!myLoading && !myError && (
              <PaginationFooter
                page={myPage}
                pages={myPages}
                total={myTotal}
                limit={PAGE_LIMIT}
                onPageChange={setMyPage}
              />
            )}
          </div>
        </div>
      )}

      {/* Admin View */}
      {isAdmin && (
        <div>
          <div className="card shadow-sm mb-3">
            <div className="card-body">
              <div className="row g-2 align-items-end">
                <div className="col-6 col-md-3">
                  <label htmlFor="admin-month" className="form-label small text-muted mb-1">
                    Month
                  </label>
                  <select
                    id="admin-month"
                    className="form-select"
                    value={month}
                    onChange={(e) => {
                      setMonth(e.target.value);
                      setPage(1);
                    }}
                  >
                    {MONTH_NAMES.map((name, idx) => (
                      <option key={name} value={String(idx + 1)}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-6 col-md-2">
                  <label htmlFor="admin-year" className="form-label small text-muted mb-1">
                    Year
                  </label>
                  <select
                    id="admin-year"
                    className="form-select"
                    value={year}
                    onChange={(e) => {
                      setYear(e.target.value);
                      setPage(1);
                    }}
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-12 col-sm-6 col-md-4">
                  <label htmlFor="admin-dept" className="form-label small text-muted mb-1">
                    Department
                  </label>
                  <select
                    id="admin-dept"
                    className="form-select"
                    value={department}
                    onChange={(e) => {
                      setDepartment(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All departments</option>
                    {departmentOptions.map((dept) => (
                      <option key={dept._id} value={dept._id}>
                        {dept.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-12 col-sm-6 col-md-3">
                  <label htmlFor="admin-status" className="form-label small text-muted mb-1">
                    Status
                  </label>
                  <select
                    id="admin-status"
                    className="form-select"
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="all">All</option>
                    {PAYROLL_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Summary Cards */}
          {summaryLoading ? (
            <div className="card shadow-sm mb-3">
              <div className="card-body text-center py-3">
                <div className="spinner-border spinner-border-sm text-primary" role="status">
                  <span className="visually-hidden">Loading summary...</span>
                </div>
              </div>
            </div>
          ) : summaryError ? (
            <div
              className="alert alert-danger d-flex align-items-center justify-content-between mb-3"
              role="alert"
            >
              <span>{summaryError}</span>
              <button
                type="button"
                className="btn btn-outline-danger btn-sm ms-3"
                onClick={() => setReloadTick((t) => t + 1)}
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="row g-3 mb-3">
              <div className="col-6 col-lg">
                <div className="card shadow-sm h-100">
                  <div className="card-body">
                    <div className="small text-muted mb-1">Employees</div>
                    <div className="h5 mb-0">{summary?.count ?? 0}</div>
                  </div>
                </div>
              </div>
              <div className="col-6 col-lg">
                <div className="card shadow-sm h-100">
                  <div className="card-body">
                    <div className="small text-muted mb-1">Total gross</div>
                    <div className="h5 mb-0">
                      {formatMoney(summary?.totalGross ?? 0)}
                    </div>
                  </div>
                </div>
              </div>
              <div className="col-6 col-lg">
                <div className="card shadow-sm h-100">
                  <div className="card-body">
                    <div className="small text-muted mb-1">Total deductions</div>
                    <div className="h5 mb-0">
                      {formatMoney(summary?.totalDeductions ?? 0)}
                    </div>
                  </div>
                </div>
              </div>
              <div className="col-6 col-lg">
                <div className="card shadow-sm h-100">
                  <div className="card-body">
                    <div className="small text-muted mb-1">Total net pay</div>
                    <div className="h5 mb-0">
                      {formatMoney(summary?.totalNet ?? 0)}
                    </div>
                  </div>
                </div>
              </div>
              <div className="col-12 col-lg">
                <div className="card shadow-sm h-100">
                  <div className="card-body">
                    <div className="small text-muted mb-1">Paid</div>
                    <div className="h6 mb-0">{formatPaidProgress(summary)}</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Payroll Table */}
          <div className="card shadow-sm">
            <div className="card-body p-0">
              {loading ? (
                <div className="text-center py-5">
                  <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Loading payroll records...</span>
                  </div>
                </div>
              ) : listError ? (
                <div className="p-4">
                  <div
                    className="alert alert-danger d-flex align-items-center justify-content-between mb-0"
                    role="alert"
                  >
                    <span>{listError}</span>
                    <button
                      type="button"
                      className="btn btn-outline-danger btn-sm ms-3"
                      onClick={() => setReloadTick((t) => t + 1)}
                    >
                      Retry
                    </button>
                  </div>
                </div>
              ) : payrolls.length === 0 ? (
                <div className="text-center text-muted py-5">
                  No payroll found for {formatMonthYear(month, year)}. Use Generate
                  Payroll.
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Employee</th>
                        <th>Designation</th>
                        <th>Gross</th>
                        <th>Deductions</th>
                        <th>Net pay</th>
                        <th>Status</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payrolls.map((rec) => (
                        <tr key={rec._id}>
                          <td>
                            <div className="fw-medium">{rec.employee?.name || "-"}</div>
                            {rec.employee?.employeeId && (
                              <div className="small text-muted">
                                {rec.employee.employeeId}
                              </div>
                            )}
                          </td>
                          <td>{rec.employee?.designation || "-"}</td>
                          <td className="text-nowrap">
                            {formatMoney(rec.grossEarnings)}
                          </td>
                          <td className="text-nowrap">
                            {formatMoney(rec.totalDeductions)}
                          </td>
                          <td className="fw-bold text-nowrap">
                            {formatMoney(rec.netSalary)}
                          </td>
                          <td>
                            <span
                              className={`badge ${getPayrollStatusBadgeClass(rec.status)}`}
                            >
                              {rec.status}
                            </span>
                          </td>
                          <td className="text-end text-nowrap">
                            <div className="d-inline-flex align-items-center gap-1">
                              <button
                                type="button"
                                className="btn btn-outline-secondary btn-sm"
                                onClick={() => openSlipModal(rec._id)}
                              >
                                View
                              </button>
                              {canMarkPaid(rec) && (
                                <button
                                  type="button"
                                  className="btn btn-success btn-sm"
                                  onClick={() => openPayModal(rec)}
                                >
                                  Mark Paid
                                </button>
                              )}
                              {canDeletePayroll(rec) && (
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  onClick={() => openDeleteModal(rec)}
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {!loading && !listError && (
              <PaginationFooter
                page={page}
                pages={pages}
                total={total}
                limit={PAGE_LIMIT}
                onPageChange={setPage}
              />
            )}
          </div>
        </div>
      )}

      {/* Generate Payroll Modal (admin) */}
      {isAdmin && (
        <Modal
          show={showGenerateModal}
          title="Generate Payroll"
          onClose={closeGenerateModal}
          disableClose={genSaving}
          footer={
            <>
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={closeGenerateModal}
                disabled={genSaving}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="generate-payroll-form"
                className="btn btn-primary"
                disabled={genSaving}
              >
                {genSaving ? (
                  <>
                    <span
                      className="spinner-border spinner-border-sm me-2"
                      role="status"
                      aria-hidden="true"
                    />
                    Generating...
                  </>
                ) : (
                  "Generate"
                )}
              </button>
            </>
          }
        >
          {genServerError && (
            <div className="alert alert-danger" role="alert">
              {genServerError}
            </div>
          )}

          <form id="generate-payroll-form" onSubmit={handleGenerateSubmit} noValidate>
            <div className="mb-3">
              <div className="form-label">Scope</div>
              <div className="d-flex flex-column gap-1">
                <div className="form-check">
                  <input
                    id="scope-all"
                    className="form-check-input"
                    type="radio"
                    name="payroll-scope"
                    value="all"
                    checked={genValues.scope === "all"}
                    onChange={(e) => handleGenFieldChange("scope", e.target.value)}
                    disabled={genSaving}
                  />
                  <label className="form-check-label" htmlFor="scope-all">
                    All active employees
                  </label>
                </div>
                <div className="form-check">
                  <input
                    id="scope-department"
                    className="form-check-input"
                    type="radio"
                    name="payroll-scope"
                    value="department"
                    checked={genValues.scope === "department"}
                    onChange={(e) => handleGenFieldChange("scope", e.target.value)}
                    disabled={genSaving}
                  />
                  <label className="form-check-label" htmlFor="scope-department">
                    One department
                  </label>
                </div>
                <div className="form-check">
                  <input
                    id="scope-employee"
                    className="form-check-input"
                    type="radio"
                    name="payroll-scope"
                    value="employee"
                    checked={genValues.scope === "employee"}
                    onChange={(e) => handleGenFieldChange("scope", e.target.value)}
                    disabled={genSaving}
                  />
                  <label className="form-check-label" htmlFor="scope-employee">
                    One employee
                  </label>
                </div>
              </div>
              {genErrors.scope && (
                <div className="text-danger small mt-1">{genErrors.scope}</div>
              )}
            </div>

            <div className="row g-3 mb-3">
              <div className="col-sm-6">
                <label htmlFor="gen-month" className="form-label">
                  Month <span className="text-danger">*</span>
                </label>
                <select
                  id="gen-month"
                  className={`form-select ${genErrors.month ? "is-invalid" : ""}`}
                  value={genValues.month}
                  onChange={(e) => handleGenFieldChange("month", e.target.value)}
                  disabled={genSaving}
                >
                  {selectableMonths.map((m) => (
                    <option key={m} value={String(m)}>
                      {MONTH_NAMES[m - 1]}
                    </option>
                  ))}
                </select>
                {genErrors.month && (
                  <div className="invalid-feedback">{genErrors.month}</div>
                )}
              </div>

              <div className="col-sm-6">
                <label htmlFor="gen-year" className="form-label">
                  Year <span className="text-danger">*</span>
                </label>
                <select
                  id="gen-year"
                  className={`form-select ${genErrors.year ? "is-invalid" : ""}`}
                  value={genValues.year}
                  onChange={(e) => handleGenFieldChange("year", e.target.value)}
                  disabled={genSaving}
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={String(y)}>
                      {y}
                    </option>
                  ))}
                </select>
                {genErrors.year && (
                  <div className="invalid-feedback">{genErrors.year}</div>
                )}
              </div>
            </div>

            {genValues.scope === "department" && (
              <div className="mb-3">
                <label htmlFor="gen-department" className="form-label">
                  Department <span className="text-danger">*</span>
                </label>
                <select
                  id="gen-department"
                  className={`form-select ${genErrors.department ? "is-invalid" : ""}`}
                  value={genValues.department}
                  onChange={(e) => handleGenFieldChange("department", e.target.value)}
                  disabled={genSaving}
                >
                  <option value="">Select department</option>
                  {departmentOptions.map((dept) => (
                    <option key={dept._id} value={dept._id}>
                      {dept.name}
                    </option>
                  ))}
                </select>
                {genErrors.department && (
                  <div className="invalid-feedback">{genErrors.department}</div>
                )}
              </div>
            )}

            {genValues.scope === "employee" && (
              <>
                <div className="mb-3">
                  <label htmlFor="gen-employee" className="form-label">
                    Employee <span className="text-danger">*</span>
                  </label>
                  <select
                    id="gen-employee"
                    className={`form-select ${genErrors.employee ? "is-invalid" : ""}`}
                    value={genValues.employee}
                    onChange={(e) => handleGenFieldChange("employee", e.target.value)}
                    disabled={genSaving}
                  >
                    <option value="">Select employee</option>
                    {employeeOptions.map((emp) => (
                      <option key={emp._id} value={emp._id}>
                        {emp.name} ({emp.employeeId})
                      </option>
                    ))}
                  </select>
                  {genErrors.employee && (
                    <div className="invalid-feedback">{genErrors.employee}</div>
                  )}
                </div>

                <div className="row g-3">
                  <div className="col-sm-6">
                    <label htmlFor="gen-bonus" className="form-label">
                      Bonus
                    </label>
                    <input
                      id="gen-bonus"
                      type="number"
                      min="0"
                      step="any"
                      className={`form-control ${genErrors.bonus ? "is-invalid" : ""}`}
                      value={genValues.bonus}
                      onChange={(e) => handleGenFieldChange("bonus", e.target.value)}
                      disabled={genSaving}
                    />
                    {genErrors.bonus && (
                      <div className="invalid-feedback">{genErrors.bonus}</div>
                    )}
                  </div>

                  <div className="col-sm-6">
                    <label htmlFor="gen-other-deductions" className="form-label">
                      Other deductions
                    </label>
                    <input
                      id="gen-other-deductions"
                      type="number"
                      min="0"
                      step="any"
                      className={`form-control ${genErrors.otherDeductions ? "is-invalid" : ""}`}
                      value={genValues.otherDeductions}
                      onChange={(e) =>
                        handleGenFieldChange("otherDeductions", e.target.value)
                      }
                      disabled={genSaving}
                    />
                    {genErrors.otherDeductions && (
                      <div className="invalid-feedback">{genErrors.otherDeductions}</div>
                    )}
                  </div>
                </div>
              </>
            )}
          </form>
        </Modal>
      )}

      {/* Mark Paid Confirmation Modal (admin) */}
      {isAdmin && (
        <Modal
          show={Boolean(payTarget)}
          title="Mark as Paid"
          onClose={closePayModal}
          disableClose={paying}
          footer={
            <>
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={closePayModal}
                disabled={paying}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-success"
                onClick={handleConfirmPay}
                disabled={paying}
              >
                {paying ? (
                  <>
                    <span
                      className="spinner-border spinner-border-sm me-2"
                      role="status"
                      aria-hidden="true"
                    />
                    Updating...
                  </>
                ) : (
                  "Confirm Paid"
                )}
              </button>
            </>
          }
        >
          {payError && (
            <div className="alert alert-danger" role="alert">
              {payError}
            </div>
          )}
          <p className="mb-0">
            Mark salary of <strong>{payTarget?.employee?.name || "this employee"}</strong>{" "}
            for{" "}
            <strong>
              {payTarget ? formatMonthYear(payTarget.month, payTarget.year) : ""}
            </strong>{" "}
            as paid?
          </p>
        </Modal>
      )}

      {/* Delete Confirmation Modal (admin) */}
      {isAdmin && (
        <Modal
          show={Boolean(deleteTarget)}
          title="Delete Payroll"
          onClose={closeDeleteModal}
          disableClose={deleting}
          footer={
            <>
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={closeDeleteModal}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                {deleting ? (
                  <>
                    <span
                      className="spinner-border spinner-border-sm me-2"
                      role="status"
                      aria-hidden="true"
                    />
                    Deleting...
                  </>
                ) : (
                  "Delete"
                )}
              </button>
            </>
          }
        >
          {deleteError && (
            <div className="alert alert-danger" role="alert">
              {deleteError}
            </div>
          )}
          <p className="mb-0">Delete this payroll record? This cannot be undone.</p>
        </Modal>
      )}

      {/* View Salary Slip Modal (all roles) */}
      <Modal
        show={Boolean(slipId)}
        title="Salary Slip"
        onClose={closeSlipModal}
        size="lg"
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={closeSlipModal}
            >
              Close
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handlePrintSlip}
              disabled={!slip || slipLoading}
            >
              <i className="bi bi-printer me-1" />
              Print / Save as PDF
            </button>
          </>
        }
      >
        {slipLoading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading salary slip...</span>
            </div>
          </div>
        ) : slipError ? (
          <div
            className="alert alert-danger d-flex align-items-center justify-content-between mb-0"
            role="alert"
          >
            <span>{slipError}</span>
            <button
              type="button"
              className="btn btn-outline-danger btn-sm ms-3"
              onClick={() => fetchSlip(slipId)}
            >
              Retry
            </button>
          </div>
        ) : slip ? (
          <div id="salary-slip" className="p-2">
            <div className="text-center border-bottom pb-3 mb-3">
              <h2 className="h4 fw-bold mb-1">HRMS</h2>
              <div className="text-muted">
                Salary Slip - {formatMonthYear(slip.month, slip.year)}
              </div>
            </div>

            <div className="row g-2 border-bottom pb-3 mb-3">
              <div className="col-sm-6">
                <div className="small text-muted">Employee Name</div>
                <div className="fw-medium">{slip.employee?.name || "-"}</div>
              </div>
              <div className="col-sm-6">
                <div className="small text-muted">Employee ID</div>
                <div className="fw-medium">{slip.employee?.employeeId || "-"}</div>
              </div>
              <div className="col-sm-6">
                <div className="small text-muted">Designation</div>
                <div className="fw-medium">{slip.employee?.designation || "-"}</div>
              </div>
              <div className="col-sm-6">
                <div className="small text-muted">Department</div>
                <div className="fw-medium">{slipDeptName}</div>
              </div>
              <div className="col-sm-6">
                <div className="small text-muted">Monthly Salary</div>
                <div className="fw-medium">{formatMoney(slip.monthlySalary)}</div>
              </div>
            </div>

            <div className="row g-3 mb-3">
              <div className="col-md-6">
                <h3 className="h6 text-uppercase text-muted mb-2">Earnings</h3>
                <table className="table table-sm table-bordered mb-0">
                  <tbody>
                    {slipRows.earnings.map((row) => (
                      <tr key={row.label}>
                        <td>{row.label}</td>
                        <td className="text-end text-nowrap">
                          {formatMoney(row.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="table-light">
                    <tr>
                      <th>Gross earnings</th>
                      <th className="text-end text-nowrap">
                        {formatMoney(slip.grossEarnings)}
                      </th>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="col-md-6">
                <h3 className="h6 text-uppercase text-muted mb-2">Deductions</h3>
                <table className="table table-sm table-bordered mb-0">
                  <tbody>
                    {slipRows.deductions.map((row) => (
                      <tr key={row.label}>
                        <td>{row.label}</td>
                        <td className="text-end text-nowrap">
                          {formatMoney(row.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="table-light">
                    <tr>
                      <th>Total deductions</th>
                      <th className="text-end text-nowrap">
                        {formatMoney(slip.totalDeductions)}
                      </th>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <div className="bg-light border rounded p-3 d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
              <span className="h5 mb-0">Net pay</span>
              <span className="h5 fw-bold text-primary mb-0">
                {formatMoney(slip.netSalary)}
              </span>
            </div>

            <div className="d-flex flex-wrap align-items-center gap-3 small">
              <div>
                <span className="text-muted me-2">Status:</span>
                <span className={`badge ${getPayrollStatusBadgeClass(slip.status)}`}>
                  {slip.status}
                </span>
              </div>
              {slip.status === "Paid" && slip.paidAt && (
                <div>
                  <span className="text-muted me-2">Paid on:</span>
                  <span className="fw-medium">{formatDate(slip.paidAt)}</span>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export default Payroll;
