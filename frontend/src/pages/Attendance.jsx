import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../api/axios";
import Modal from "../components/Modal";
import { useAuth } from "../context/AuthContext";
import {
  MONTH_NAMES,
  buildAttendanceParams,
  buildManualPayload,
  formatDateLabel,
  formatHours,
  formatMonthYear,
  formatTime,
  getAttendanceBadgeClass,
  getElapsedHours,
  getIstDateKey,
  getIstMonthYear,
  getTodayState,
  getYearOptions,
  validateManualEntry,
} from "../utils/attendanceHelpers";
import { getErrorMessage, getPageNumbers } from "../utils/employeeHelpers";

const PAGE_LIMIT = 10;

const EMPTY_MANUAL_FORM = {
  employee: "",
  date: "",
  checkIn: "",
  checkOut: "",
};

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
      <nav aria-label="Attendance pagination">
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

function Attendance() {
  const { role } = useAuth();
  const isAdmin = role === "admin";
  const isManager = role === "manager";
  const canViewOwn = !isAdmin;
  const canViewRecords = isAdmin || isManager;

  const initialMonthYear = useMemo(() => getIstMonthYear(), []);
  const yearOptions = useMemo(
    () => getYearOptions(initialMonthYear.year),
    [initialMonthYear.year]
  );

  const [activeTab, setActiveTab] = useState(isAdmin ? "records" : "my");

  const isMountedRef = useRef(true);
  const successTimerRef = useRef(null);
  const todayRequestRef = useRef(0);
  const myRequestRef = useRef(0);
  const recordsRequestRef = useRef(0);
  const reportRequestRef = useRef(0);

  const [successMessage, setSuccessMessage] = useState("");

  // Shared lookup lists (for admin / manager)
  const [employeeOptions, setEmployeeOptions] = useState([]);
  const [departmentOptions, setDepartmentOptions] = useState([]);

  // My Attendance: Today card state
  const [todayRecord, setTodayRecord] = useState(null);
  const [todayLoading, setTodayLoading] = useState(canViewOwn);
  const [todayError, setTodayError] = useState("");
  const [todayActionLoading, setTodayActionLoading] = useState(false);
  const [todayActionError, setTodayActionError] = useState("");
  const [nowTime, setNowTime] = useState(() => new Date());

  // My Attendance: History state
  const [myMonth, setMyMonth] = useState(String(initialMonthYear.month));
  const [myYear, setMyYear] = useState(String(initialMonthYear.year));
  const [myPage, setMyPage] = useState(1);
  const [myRecords, setMyRecords] = useState([]);
  const [myTotal, setMyTotal] = useState(0);
  const [myPages, setMyPages] = useState(0);
  const [myLoading, setMyLoading] = useState(canViewOwn);
  const [myError, setMyError] = useState("");
  const [myReloadTick, setMyReloadTick] = useState(0);

  // Records tab state (Admin: All Records, Manager: Team Records)
  const [recEmployee, setRecEmployee] = useState("");
  const [recDepartment, setRecDepartment] = useState("");
  const [recMonth, setRecMonth] = useState(String(initialMonthYear.month));
  const [recYear, setRecYear] = useState(String(initialMonthYear.year));
  const [recPage, setRecPage] = useState(1);
  const [recRecords, setRecRecords] = useState([]);
  const [recTotal, setRecTotal] = useState(0);
  const [recPages, setRecPages] = useState(0);
  const [recLoading, setRecLoading] = useState(isAdmin);
  const [recError, setRecError] = useState("");
  const [recReloadTick, setRecReloadTick] = useState(0);

  // Manual entry modal (admin only)
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualValues, setManualValues] = useState(EMPTY_MANUAL_FORM);
  const [manualErrors, setManualErrors] = useState({});
  const [manualServerError, setManualServerError] = useState("");
  const [manualSaving, setManualSaving] = useState(false);

  // Monthly Report tab state (admin, manager)
  const [reportMonth, setReportMonth] = useState(String(initialMonthYear.month));
  const [reportYear, setReportYear] = useState(String(initialMonthYear.year));
  const [reportDepartment, setReportDepartment] = useState("");
  const [reportRows, setReportRows] = useState([]);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState("");
  const [reportReloadTick, setReportReloadTick] = useState(0);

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

  // Load lookup options for admin / manager
  useEffect(() => {
    if (!canViewRecords) return;
    let active = true;

    api
      .get("/employees", { params: { status: "Active", limit: 100 } })
      .then((res) => {
        if (!active || !isMountedRef.current) return;
        const list = Array.isArray(res.data?.employees) ? res.data.employees : [];
        setEmployeeOptions(list);
      })
      .catch(() => {
        // Keep empty list on lookup failure
      });

    if (isAdmin) {
      api
        .get("/departments")
        .then((res) => {
          if (!active || !isMountedRef.current) return;
          setDepartmentOptions(Array.isArray(res.data) ? res.data : []);
        })
        .catch(() => {
          // Keep empty list on lookup failure
        });
    }

    return () => {
      active = false;
    };
  }, [canViewRecords, isAdmin]);

  // Fetch today's attendance (employee, manager)
  const fetchToday = useCallback(async () => {
    if (!canViewOwn) return;
    const reqId = ++todayRequestRef.current;
    setTodayLoading(true);
    setTodayError("");

    try {
      const res = await api.get("/attendance/today");
      if (!isMountedRef.current || reqId !== todayRequestRef.current) return;
      setTodayRecord(res.data ?? null);
    } catch (error) {
      if (!isMountedRef.current || reqId !== todayRequestRef.current) return;
      setTodayError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current && reqId === todayRequestRef.current) {
        setTodayLoading(false);
      }
    }
  }, [canViewOwn]);

  useEffect(() => {
    if (canViewOwn && activeTab === "my") {
      fetchToday();
    }
  }, [canViewOwn, activeTab, fetchToday]);

  // Refresh elapsed time every 60s when checked in
  const todayState = getTodayState(todayRecord);
  useEffect(() => {
    if (!canViewOwn || todayState !== "checked_in") return;
    setNowTime(new Date());
    const intervalId = setInterval(() => {
      if (isMountedRef.current) {
        setNowTime(new Date());
      }
    }, 60000);

    return () => clearInterval(intervalId);
  }, [canViewOwn, todayState]);

  // Fetch own attendance history (employee, manager)
  const fetchMyHistory = useCallback(async () => {
    if (!canViewOwn) return;
    const reqId = ++myRequestRef.current;
    setMyLoading(true);
    setMyError("");

    try {
      const sendAll = myMonth === "all";
      const params = buildAttendanceParams({
        month: sendAll ? "all" : Number(myMonth),
        year: sendAll ? "all" : Number(myYear),
        page: myPage,
        limit: PAGE_LIMIT,
      });
      const res = await api.get("/attendance/my", { params });
      if (!isMountedRef.current || reqId !== myRequestRef.current) return;

      const data = res.data || {};
      setMyRecords(Array.isArray(data.records) ? data.records : []);
      setMyTotal(typeof data.total === "number" ? data.total : 0);
      setMyPages(typeof data.pages === "number" ? data.pages : 0);
    } catch (error) {
      if (!isMountedRef.current || reqId !== myRequestRef.current) return;
      setMyError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current && reqId === myRequestRef.current) {
        setMyLoading(false);
      }
    }
  }, [canViewOwn, myMonth, myYear, myPage]);

  useEffect(() => {
    if (canViewOwn && activeTab === "my") {
      fetchMyHistory();
    }
  }, [canViewOwn, activeTab, fetchMyHistory, myReloadTick]);

  // Handle check-in / check-out
  const handleAttendanceAction = async (type) => {
    setTodayActionLoading(true);
    setTodayActionError("");

    try {
      const endpoint = type === "checkin" ? "/attendance/checkin" : "/attendance/checkout";
      await api.post(endpoint);
      if (!isMountedRef.current) return;
      showSuccess(
        type === "checkin" ? "Checked in successfully." : "Checked out successfully."
      );
      setNowTime(new Date());
      await fetchToday();
      setMyReloadTick((t) => t + 1);
    } catch (error) {
      if (!isMountedRef.current) return;
      setTodayActionError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current) {
        setTodayActionLoading(false);
      }
    }
  };

  // Fetch team / all records (admin, manager)
  const fetchRecords = useCallback(async () => {
    if (!canViewRecords) return;
    const reqId = ++recordsRequestRef.current;
    setRecLoading(true);
    setRecError("");

    try {
      const sendAll = recMonth === "all";
      const params = buildAttendanceParams({
        employee: recEmployee,
        department: isAdmin ? recDepartment : undefined,
        month: sendAll ? "all" : Number(recMonth),
        year: sendAll ? "all" : Number(recYear),
        page: recPage,
        limit: PAGE_LIMIT,
      });
      const res = await api.get("/attendance", { params });
      if (!isMountedRef.current || reqId !== recordsRequestRef.current) return;

      const data = res.data || {};
      setRecRecords(Array.isArray(data.records) ? data.records : []);
      setRecTotal(typeof data.total === "number" ? data.total : 0);
      setRecPages(typeof data.pages === "number" ? data.pages : 0);
    } catch (error) {
      if (!isMountedRef.current || reqId !== recordsRequestRef.current) return;
      setRecError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current && reqId === recordsRequestRef.current) {
        setRecLoading(false);
      }
    }
  }, [canViewRecords, isAdmin, recEmployee, recDepartment, recMonth, recYear, recPage]);

  useEffect(() => {
    if (canViewRecords && activeTab === "records") {
      fetchRecords();
    }
  }, [canViewRecords, activeTab, fetchRecords, recReloadTick]);

  // Manual entry modal handlers (admin only)
  const openManualModal = () => {
    setManualValues({
      ...EMPTY_MANUAL_FORM,
      date: getIstDateKey(),
    });
    setManualErrors({});
    setManualServerError("");
    setShowManualModal(true);
  };

  const closeManualModal = () => {
    if (manualSaving) return;
    setShowManualModal(false);
    setManualErrors({});
    setManualServerError("");
  };

  const handleManualFieldChange = (field, value) => {
    setManualValues((prev) => ({ ...prev, [field]: value }));
    if (manualErrors[field]) {
      setManualErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleManualSubmit = async (event) => {
    event.preventDefault();
    setManualServerError("");

    const errors = validateManualEntry(manualValues);
    if (Object.keys(errors).length > 0) {
      setManualErrors(errors);
      return;
    }

    const payload = buildManualPayload(manualValues);
    setManualSaving(true);

    try {
      await api.post("/attendance/manual", payload);
      if (!isMountedRef.current) return;
      setShowManualModal(false);
      showSuccess("Attendance record added.");
      setRecReloadTick((t) => t + 1);
    } catch (error) {
      if (!isMountedRef.current) return;
      setManualServerError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current) {
        setManualSaving(false);
      }
    }
  };

  // Fetch monthly report (admin, manager)
  const fetchReport = useCallback(async () => {
    if (!canViewRecords) return;
    const reqId = ++reportRequestRef.current;
    setReportLoading(true);
    setReportError("");

    try {
      const params = {
        month: Number(reportMonth),
        year: Number(reportYear),
      };
      if (isAdmin && reportDepartment) {
        params.department = reportDepartment;
      }
      const res = await api.get("/attendance/report/monthly", { params });
      if (!isMountedRef.current || reqId !== reportRequestRef.current) return;
      setReportRows(Array.isArray(res.data?.report) ? res.data.report : []);
    } catch (error) {
      if (!isMountedRef.current || reqId !== reportRequestRef.current) return;
      setReportError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current && reqId === reportRequestRef.current) {
        setReportLoading(false);
      }
    }
  }, [canViewRecords, isAdmin, reportMonth, reportYear, reportDepartment]);

  useEffect(() => {
    if (canViewRecords && activeTab === "report") {
      fetchReport();
    }
  }, [canViewRecords, activeTab, fetchReport, reportReloadTick]);

  const todayDateLabel = formatDateLabel(getIstDateKey());
  const todayMaxDate = getIstDateKey();

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
        <h1 className="h4 mb-0">Attendance</h1>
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

      {(isManager || isAdmin) && (
        <ul className="nav nav-tabs mb-4" role="tablist">
          {isManager && (
            <li className="nav-item" role="presentation">
              <button
                type="button"
                className={`nav-link ${activeTab === "my" ? "active" : ""}`}
                onClick={() => setActiveTab("my")}
              >
                My Attendance
              </button>
            </li>
          )}
          <li className="nav-item" role="presentation">
            <button
              type="button"
              className={`nav-link ${activeTab === "records" ? "active" : ""}`}
              onClick={() => setActiveTab("records")}
            >
              {isAdmin ? "All Records" : "Team Records"}
            </button>
          </li>
          <li className="nav-item" role="presentation">
            <button
              type="button"
              className={`nav-link ${activeTab === "report" ? "active" : ""}`}
              onClick={() => setActiveTab("report")}
            >
              Monthly Report
            </button>
          </li>
        </ul>
      )}

      {/* My Attendance (employee, manager) */}
      {canViewOwn && activeTab === "my" && (
        <div>
          <div className="card shadow-sm mb-4">
            <div className="card-body p-4">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <h2 className="h5 mb-0">Today&apos;s Attendance</h2>
                <span className="text-muted small">{todayDateLabel}</span>
              </div>

              {todayActionError && (
                <div className="alert alert-danger" role="alert">
                  {todayActionError}
                </div>
              )}

              {todayLoading ? (
                <div className="text-center py-3">
                  <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Loading today&apos;s attendance...</span>
                  </div>
                </div>
              ) : todayError ? (
                <div
                  className="alert alert-danger d-flex align-items-center justify-content-between mb-0"
                  role="alert"
                >
                  <span>{todayError}</span>
                  <button
                    type="button"
                    className="btn btn-outline-danger btn-sm ms-3"
                    onClick={fetchToday}
                  >
                    Retry
                  </button>
                </div>
              ) : todayState === "not_checked_in" ? (
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
                  <p className="mb-0 text-muted">You have not checked in today</p>
                  <button
                    type="button"
                    className="btn btn-success"
                    disabled={todayActionLoading}
                    onClick={() => handleAttendanceAction("checkin")}
                  >
                    {todayActionLoading ? (
                      <>
                        <span
                          className="spinner-border spinner-border-sm me-2"
                          role="status"
                          aria-hidden="true"
                        />
                        Checking in...
                      </>
                    ) : (
                      "Check In"
                    )}
                  </button>
                </div>
              ) : todayState === "checked_in" ? (
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
                  <div>
                    <div className="fw-medium mb-1">
                      Checked in at {formatTime(todayRecord.checkIn)}
                    </div>
                    <div className="text-muted small">
                      Working for{" "}
                      {formatHours(getElapsedHours(todayRecord.checkIn, nowTime))}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={todayActionLoading}
                    onClick={() => handleAttendanceAction("checkout")}
                  >
                    {todayActionLoading ? (
                      <>
                        <span
                          className="spinner-border spinner-border-sm me-2"
                          role="status"
                          aria-hidden="true"
                        />
                        Checking out...
                      </>
                    ) : (
                      "Check Out"
                    )}
                  </button>
                </div>
              ) : (
                <div>
                  <div className="row g-3 mb-3">
                    <div className="col-6 col-md-3">
                      <div className="small text-muted">Check in</div>
                      <div className="fw-medium">{formatTime(todayRecord.checkIn)}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div className="small text-muted">Check out</div>
                      <div className="fw-medium">{formatTime(todayRecord.checkOut)}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div className="small text-muted">Total worked</div>
                      <div className="fw-medium">
                        {formatHours(todayRecord.workingHours)}
                      </div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div className="small text-muted">Status</div>
                      <div>
                        <span
                          className={`badge ${getAttendanceBadgeClass(todayRecord.status)}`}
                        >
                          {todayRecord.status}
                        </span>
                      </div>
                    </div>
                  </div>
                  <p className="text-muted small mb-0">
                    You have completed your attendance for today.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="card shadow-sm mb-3">
            <div className="card-body">
              <div className="row g-2 align-items-end">
                <div className="col-6 col-sm-4 col-md-3">
                  <label htmlFor="my-month" className="form-label small text-muted mb-1">
                    Month
                  </label>
                  <select
                    id="my-month"
                    className="form-select"
                    value={myMonth}
                    onChange={(e) => {
                      setMyMonth(e.target.value);
                      setMyPage(1);
                    }}
                  >
                    <option value="all">All months</option>
                    {MONTH_NAMES.map((name, idx) => (
                      <option key={name} value={String(idx + 1)}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-6 col-sm-4 col-md-2">
                  <label htmlFor="my-year" className="form-label small text-muted mb-1">
                    Year
                  </label>
                  <select
                    id="my-year"
                    className="form-select"
                    value={myYear}
                    disabled={myMonth === "all"}
                    onChange={(e) => {
                      setMyYear(e.target.value);
                      setMyPage(1);
                    }}
                  >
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
                    <span className="visually-hidden">Loading attendance history...</span>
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
              ) : myRecords.length === 0 ? (
                <div className="text-center text-muted py-5">
                  No attendance records found
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Date</th>
                        <th>Check in</th>
                        <th>Check out</th>
                        <th>Hours</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {myRecords.map((rec) => (
                        <tr key={rec._id}>
                          <td className="text-nowrap">{formatDateLabel(rec.date)}</td>
                          <td className="text-nowrap">{formatTime(rec.checkIn)}</td>
                          <td className="text-nowrap">{formatTime(rec.checkOut)}</td>
                          <td className="text-nowrap">
                            {rec.checkOut == null ? "-" : formatHours(rec.workingHours)}
                          </td>
                          <td>
                            <span
                              className={`badge ${getAttendanceBadgeClass(rec.status)}`}
                            >
                              {rec.status}
                            </span>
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

      {/* Records Tab (admin: All Records, manager: Team Records) */}
      {canViewRecords && activeTab === "records" && (
        <div>
          {isAdmin && (
            <div className="d-flex justify-content-end mb-3">
              <button
                type="button"
                className="btn btn-primary"
                onClick={openManualModal}
              >
                <i className="bi bi-plus-lg me-1" />
                Add manual record
              </button>
            </div>
          )}

          <div className="card shadow-sm mb-3">
            <div className="card-body">
              <div className="row g-2 align-items-end">
                <div className="col-12 col-sm-6 col-md-3">
                  <label htmlFor="rec-employee" className="form-label small text-muted mb-1">
                    Employee
                  </label>
                  <select
                    id="rec-employee"
                    className="form-select"
                    value={recEmployee}
                    onChange={(e) => {
                      setRecEmployee(e.target.value);
                      setRecPage(1);
                    }}
                  >
                    <option value="">All employees</option>
                    {employeeOptions.map((emp) => (
                      <option key={emp._id} value={emp._id}>
                        {emp.name} ({emp.employeeId})
                      </option>
                    ))}
                  </select>
                </div>

                {isAdmin && (
                  <div className="col-12 col-sm-6 col-md-3">
                    <label
                      htmlFor="rec-department"
                      className="form-label small text-muted mb-1"
                    >
                      Department
                    </label>
                    <select
                      id="rec-department"
                      className="form-select"
                      value={recDepartment}
                      onChange={(e) => {
                        setRecDepartment(e.target.value);
                        setRecPage(1);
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
                )}

                <div className="col-6 col-sm-6 col-md-3">
                  <label htmlFor="rec-month" className="form-label small text-muted mb-1">
                    Month
                  </label>
                  <select
                    id="rec-month"
                    className="form-select"
                    value={recMonth}
                    onChange={(e) => {
                      setRecMonth(e.target.value);
                      setRecPage(1);
                    }}
                  >
                    <option value="all">All months</option>
                    {MONTH_NAMES.map((name, idx) => (
                      <option key={name} value={String(idx + 1)}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-6 col-sm-6 col-md-3">
                  <label htmlFor="rec-year" className="form-label small text-muted mb-1">
                    Year
                  </label>
                  <select
                    id="rec-year"
                    className="form-select"
                    value={recYear}
                    disabled={recMonth === "all"}
                    onChange={(e) => {
                      setRecYear(e.target.value);
                      setRecPage(1);
                    }}
                  >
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
              {recLoading ? (
                <div className="text-center py-5">
                  <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Loading attendance records...</span>
                  </div>
                </div>
              ) : recError ? (
                <div className="p-4">
                  <div
                    className="alert alert-danger d-flex align-items-center justify-content-between mb-0"
                    role="alert"
                  >
                    <span>{recError}</span>
                    <button
                      type="button"
                      className="btn btn-outline-danger btn-sm ms-3"
                      onClick={() => setRecReloadTick((t) => t + 1)}
                    >
                      Retry
                    </button>
                  </div>
                </div>
              ) : recRecords.length === 0 ? (
                <div className="text-center text-muted py-5">
                  No attendance records found
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Date</th>
                        <th>Employee</th>
                        <th>Department</th>
                        <th>Check in</th>
                        <th>Check out</th>
                        <th>Hours</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recRecords.map((rec) => {
                        const deptName =
                          rec.employee?.department &&
                          typeof rec.employee.department === "object" &&
                          rec.employee.department.name
                            ? rec.employee.department.name
                            : "-";

                        return (
                          <tr key={rec._id}>
                            <td className="text-nowrap">{formatDateLabel(rec.date)}</td>
                            <td>
                              <div className="fw-medium">{rec.employee?.name || "-"}</div>
                              {rec.employee?.employeeId && (
                                <div className="small text-muted">
                                  {rec.employee.employeeId}
                                </div>
                              )}
                            </td>
                            <td>{deptName}</td>
                            <td className="text-nowrap">{formatTime(rec.checkIn)}</td>
                            <td className="text-nowrap">{formatTime(rec.checkOut)}</td>
                            <td className="text-nowrap">
                              {rec.checkOut == null ? "-" : formatHours(rec.workingHours)}
                            </td>
                            <td>
                              <span
                                className={`badge ${getAttendanceBadgeClass(rec.status)}`}
                              >
                                {rec.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {!recLoading && !recError && (
              <PaginationFooter
                page={recPage}
                pages={recPages}
                total={recTotal}
                limit={PAGE_LIMIT}
                onPageChange={setRecPage}
              />
            )}
          </div>
        </div>
      )}

      {/* Monthly Report Tab (admin, manager) */}
      {canViewRecords && activeTab === "report" && (
        <div>
          <div className="card shadow-sm mb-3">
            <div className="card-body">
              <div className="row g-2 align-items-end">
                <div className="col-6 col-sm-4 col-md-3">
                  <label htmlFor="report-month" className="form-label small text-muted mb-1">
                    Month
                  </label>
                  <select
                    id="report-month"
                    className="form-select"
                    value={reportMonth}
                    onChange={(e) => setReportMonth(e.target.value)}
                  >
                    {MONTH_NAMES.map((name, idx) => (
                      <option key={name} value={String(idx + 1)}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-6 col-sm-4 col-md-2">
                  <label htmlFor="report-year" className="form-label small text-muted mb-1">
                    Year
                  </label>
                  <select
                    id="report-year"
                    className="form-select"
                    value={reportYear}
                    onChange={(e) => setReportYear(e.target.value)}
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                {isAdmin && (
                  <div className="col-12 col-sm-4 col-md-3">
                    <label
                      htmlFor="report-department"
                      className="form-label small text-muted mb-1"
                    >
                      Department
                    </label>
                    <select
                      id="report-department"
                      className="form-select"
                      value={reportDepartment}
                      onChange={(e) => setReportDepartment(e.target.value)}
                    >
                      <option value="">All departments</option>
                      {departmentOptions.map((dept) => (
                        <option key={dept._id} value={dept._id}>
                          {dept.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="card shadow-sm">
            <div className="card-header bg-white py-3">
              <h2 className="h5 mb-0">{formatMonthYear(reportMonth, reportYear)}</h2>
            </div>

            <div className="card-body p-0">
              {reportLoading ? (
                <div className="text-center py-5">
                  <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Loading monthly report...</span>
                  </div>
                </div>
              ) : reportError ? (
                <div className="p-4">
                  <div
                    className="alert alert-danger d-flex align-items-center justify-content-between mb-0"
                    role="alert"
                  >
                    <span>{reportError}</span>
                    <button
                      type="button"
                      className="btn btn-outline-danger btn-sm ms-3"
                      onClick={() => setReportReloadTick((t) => t + 1)}
                    >
                      Retry
                    </button>
                  </div>
                </div>
              ) : reportRows.length === 0 ? (
                <div className="text-center text-muted py-5">
                  No attendance records for this month
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Employee</th>
                        <th>Present days</th>
                        <th>Half days</th>
                        <th>Total hours</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reportRows.map((row) => (
                        <tr key={row.employee?._id || row.employee?.employeeId}>
                          <td>
                            <div className="fw-medium">{row.employee?.name || "-"}</div>
                            {row.employee?.employeeId && (
                              <div className="small text-muted">
                                {row.employee.employeeId}
                              </div>
                            )}
                          </td>
                          <td>{row.presentDays}</td>
                          <td>{row.halfDays}</td>
                          <td className="text-nowrap">{formatHours(row.totalHours)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {!reportLoading && !reportError && (
              <div className="card-footer bg-white">
                <span className="text-muted small">{reportRows.length} employees</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manual Attendance Modal (admin only) */}
      {isAdmin && (
        <Modal
          show={showManualModal}
          title="Add manual record"
          onClose={closeManualModal}
          disableClose={manualSaving}
          footer={
            <>
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={closeManualModal}
                disabled={manualSaving}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="manual-attendance-form"
                className="btn btn-primary"
                disabled={manualSaving}
              >
                {manualSaving ? (
                  <>
                    <span
                      className="spinner-border spinner-border-sm me-2"
                      role="status"
                      aria-hidden="true"
                    />
                    Saving...
                  </>
                ) : (
                  "Save Record"
                )}
              </button>
            </>
          }
        >
          {manualServerError && (
            <div className="alert alert-danger" role="alert">
              {manualServerError}
            </div>
          )}

          <form id="manual-attendance-form" onSubmit={handleManualSubmit} noValidate>
            <div className="mb-3">
              <label htmlFor="manual-employee" className="form-label">
                Employee <span className="text-danger">*</span>
              </label>
              <select
                id="manual-employee"
                className={`form-select ${manualErrors.employee ? "is-invalid" : ""}`}
                value={manualValues.employee}
                onChange={(e) => handleManualFieldChange("employee", e.target.value)}
                disabled={manualSaving}
              >
                <option value="">Select employee</option>
                {employeeOptions.map((emp) => (
                  <option key={emp._id} value={emp._id}>
                    {emp.name} ({emp.employeeId})
                  </option>
                ))}
              </select>
              {manualErrors.employee && (
                <div className="invalid-feedback">{manualErrors.employee}</div>
              )}
            </div>

            <div className="mb-3">
              <label htmlFor="manual-date" className="form-label">
                Date <span className="text-danger">*</span>
              </label>
              <input
                id="manual-date"
                type="date"
                max={todayMaxDate}
                className={`form-control ${manualErrors.date ? "is-invalid" : ""}`}
                value={manualValues.date}
                onChange={(e) => handleManualFieldChange("date", e.target.value)}
                disabled={manualSaving}
              />
              {manualErrors.date && (
                <div className="invalid-feedback">{manualErrors.date}</div>
              )}
            </div>

            <div className="row g-3">
              <div className="col-sm-6">
                <label htmlFor="manual-checkin" className="form-label">
                  Check-in time <span className="text-danger">*</span>
                </label>
                <input
                  id="manual-checkin"
                  type="time"
                  className={`form-control ${manualErrors.checkIn ? "is-invalid" : ""}`}
                  value={manualValues.checkIn}
                  onChange={(e) => handleManualFieldChange("checkIn", e.target.value)}
                  disabled={manualSaving}
                />
                {manualErrors.checkIn && (
                  <div className="invalid-feedback">{manualErrors.checkIn}</div>
                )}
              </div>

              <div className="col-sm-6">
                <label htmlFor="manual-checkout" className="form-label">
                  Check-out time
                </label>
                <input
                  id="manual-checkout"
                  type="time"
                  className={`form-control ${manualErrors.checkOut ? "is-invalid" : ""}`}
                  value={manualValues.checkOut}
                  onChange={(e) => handleManualFieldChange("checkOut", e.target.value)}
                  disabled={manualSaving}
                />
                {manualErrors.checkOut && (
                  <div className="invalid-feedback">{manualErrors.checkOut}</div>
                )}
              </div>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export default Attendance;
