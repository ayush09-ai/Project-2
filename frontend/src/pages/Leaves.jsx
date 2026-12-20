import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../api/axios";
import Modal from "../components/Modal";
import { useAuth } from "../context/AuthContext";
import { getIstDateKey, getIstMonthYear } from "../utils/attendanceHelpers";
import {
  formatDate,
  getErrorMessage,
  getPageNumbers,
} from "../utils/employeeHelpers";
import {
  LEAVE_STATUSES,
  LEAVE_TYPES,
  buildLeaveParams,
  buildLeavePayload,
  buildReviewPayload,
  calcLeaveDays,
  canCancelLeave,
  canReviewLeave,
  formatLeaveRange,
  getBalancePercent,
  getLeaveStatusBadgeClass,
  getLeaveYearOptions,
  getRemainingFor,
  truncateText,
  validateLeaveForm,
} from "../utils/leaveHelpers";

const PAGE_LIMIT = 10;

const EMPTY_APPLY_FORM = {
  leaveType: "Casual",
  startDate: "",
  endDate: "",
  reason: "",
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
      <nav aria-label="Leaves pagination">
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

function Leaves() {
  const { role } = useAuth();
  const isAdmin = role === "admin";
  const isManager = role === "manager";
  const canApply = !isAdmin;
  const canReview = isAdmin || isManager;

  const initialMonthYear = useMemo(() => getIstMonthYear(), []);
  const yearOptions = useMemo(
    () => getLeaveYearOptions(initialMonthYear.year),
    [initialMonthYear.year]
  );

  const [activeTab, setActiveTab] = useState(isAdmin ? "requests" : "my");

  const isMountedRef = useRef(true);
  const successTimerRef = useRef(null);
  const balanceReqRef = useRef(0);
  const applyBalanceReqRef = useRef(0);
  const myReqRef = useRef(0);
  const requestsReqRef = useRef(0);

  const [successMessage, setSuccessMessage] = useState("");
  const [ownEmployeeId, setOwnEmployeeId] = useState(null);
  const [departmentOptions, setDepartmentOptions] = useState([]);

  // My Leaves: balance cards
  const [balanceYear, setBalanceYear] = useState(String(initialMonthYear.year));
  const [balance, setBalance] = useState(null);
  const [balanceLoading, setBalanceLoading] = useState(canApply);
  const [balanceError, setBalanceError] = useState("");
  const [balanceReloadTick, setBalanceReloadTick] = useState(0);

  // My Leaves: history table
  const [myStatus, setMyStatus] = useState("all");
  const [myYear, setMyYear] = useState("all");
  const [myPage, setMyPage] = useState(1);
  const [myLeaves, setMyLeaves] = useState([]);
  const [myTotal, setMyTotal] = useState(0);
  const [myPages, setMyPages] = useState(0);
  const [myLoading, setMyLoading] = useState(canApply);
  const [myError, setMyError] = useState("");
  const [myReloadTick, setMyReloadTick] = useState(0);

  // Requests tab (admin, manager)
  const [reqStatus, setReqStatus] = useState("Pending");
  const [reqDepartment, setReqDepartment] = useState("");
  const [reqYear, setReqYear] = useState("all");
  const [reqPage, setReqPage] = useState(1);
  const [requests, setRequests] = useState([]);
  const [reqTotal, setReqTotal] = useState(0);
  const [reqPages, setReqPages] = useState(0);
  const [reqLoading, setReqLoading] = useState(isAdmin);
  const [reqError, setReqError] = useState("");
  const [reqReloadTick, setReqReloadTick] = useState(0);

  // Apply modal
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [applyValues, setApplyValues] = useState(EMPTY_APPLY_FORM);
  const [applyErrors, setApplyErrors] = useState({});
  const [applyServerError, setApplyServerError] = useState("");
  const [applySaving, setApplySaving] = useState(false);
  const [applyBalance, setApplyBalance] = useState(null);
  const [applyBalanceYear, setApplyBalanceYear] = useState(null);
  const [applyBalanceLoading, setApplyBalanceLoading] = useState(false);

  // Cancel modal
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");

  // View modal
  const [viewLeave, setViewLeave] = useState(null);

  // Review modal (admin, manager)
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewSavingAction, setReviewSavingAction] = useState("");
  const [reviewError, setReviewError] = useState("");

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

  // Manager: load own employee _id once
  useEffect(() => {
    if (!isManager) return;
    let active = true;
    api
      .get("/employees/me")
      .then((res) => {
        if (!active || !isMountedRef.current) return;
        setOwnEmployeeId(res.data?._id ?? null);
      })
      .catch(() => {
        // Leave ownEmployeeId null if profile request fails
      });
    return () => {
      active = false;
    };
  }, [isManager]);

  // Admin: load departments for filter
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
        // Keep empty list if lookup fails
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  // Fetch balance cards
  const fetchBalance = useCallback(async () => {
    if (!canApply) return;
    const reqId = ++balanceReqRef.current;
    setBalanceLoading(true);
    setBalanceError("");

    try {
      const res = await api.get("/leaves/balance", {
        params: { year: Number(balanceYear) },
      });
      if (!isMountedRef.current || reqId !== balanceReqRef.current) return;
      setBalance(res.data?.balance ?? null);
    } catch (error) {
      if (!isMountedRef.current || reqId !== balanceReqRef.current) return;
      setBalanceError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current && reqId === balanceReqRef.current) {
        setBalanceLoading(false);
      }
    }
  }, [canApply, balanceYear]);

  useEffect(() => {
    if (canApply && activeTab === "my") {
      fetchBalance();
    }
  }, [canApply, activeTab, fetchBalance, balanceReloadTick]);

  // Fetch own leave history
  const fetchMyLeaves = useCallback(async () => {
    if (!canApply) return;
    const reqId = ++myReqRef.current;
    setMyLoading(true);
    setMyError("");

    try {
      const params = buildLeaveParams({
        status: myStatus,
        year: myYear === "all" ? "all" : Number(myYear),
        page: myPage,
        limit: PAGE_LIMIT,
      });
      const res = await api.get("/leaves/my", { params });
      if (!isMountedRef.current || reqId !== myReqRef.current) return;

      const data = res.data || {};
      setMyLeaves(Array.isArray(data.leaves) ? data.leaves : []);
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
  }, [canApply, myStatus, myYear, myPage]);

  useEffect(() => {
    if (canApply && activeTab === "my") {
      fetchMyLeaves();
    }
  }, [canApply, activeTab, fetchMyLeaves, myReloadTick]);

  // Fetch requests (admin / manager)
  const fetchRequests = useCallback(async () => {
    if (!canReview) return;
    const reqId = ++requestsReqRef.current;
    setReqLoading(true);
    setReqError("");

    try {
      const params = buildLeaveParams({
        status: reqStatus,
        department: isAdmin ? reqDepartment : undefined,
        year: reqYear === "all" ? "all" : Number(reqYear),
        page: reqPage,
        limit: PAGE_LIMIT,
      });
      const res = await api.get("/leaves", { params });
      if (!isMountedRef.current || reqId !== requestsReqRef.current) return;

      const data = res.data || {};
      setRequests(Array.isArray(data.leaves) ? data.leaves : []);
      setReqTotal(typeof data.total === "number" ? data.total : 0);
      setReqPages(typeof data.pages === "number" ? data.pages : 0);
    } catch (error) {
      if (!isMountedRef.current || reqId !== requestsReqRef.current) return;
      setReqError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current && reqId === requestsReqRef.current) {
        setReqLoading(false);
      }
    }
  }, [canReview, isAdmin, reqStatus, reqDepartment, reqYear, reqPage]);

  useEffect(() => {
    if (canReview && activeTab === "requests") {
      fetchRequests();
    }
  }, [canReview, activeTab, fetchRequests, reqReloadTick]);

  // Load balance for Apply modal when startDate is a real date
  const isStartDateValid = calcLeaveDays(applyValues.startDate, applyValues.startDate) === 1;
  const startDateYear = isStartDateValid ? Number(applyValues.startDate.slice(0, 4)) : null;

  useEffect(() => {
    if (!showApplyModal || !startDateYear) {
      setApplyBalance(null);
      setApplyBalanceYear(null);
      setApplyBalanceLoading(false);
      return;
    }

    const reqId = ++applyBalanceReqRef.current;
    setApplyBalanceLoading(true);
    api
      .get("/leaves/balance", { params: { year: startDateYear } })
      .then((res) => {
        if (!isMountedRef.current || reqId !== applyBalanceReqRef.current) return;
        setApplyBalance(res.data?.balance ?? null);
        setApplyBalanceYear(startDateYear);
      })
      .catch(() => {
        if (!isMountedRef.current || reqId !== applyBalanceReqRef.current) return;
        setApplyBalance(null);
        setApplyBalanceYear(null);
      })
      .finally(() => {
        if (isMountedRef.current && reqId === applyBalanceReqRef.current) {
          setApplyBalanceLoading(false);
        }
      });
  }, [showApplyModal, startDateYear]);

  // Apply modal handlers
  const openApplyModal = () => {
    setApplyValues(EMPTY_APPLY_FORM);
    setApplyErrors({});
    setApplyServerError("");
    setApplyBalance(null);
    setApplyBalanceYear(null);
    setShowApplyModal(true);
  };

  const closeApplyModal = () => {
    if (applySaving) return;
    applyBalanceReqRef.current += 1;
    setShowApplyModal(false);
    setApplyErrors({});
    setApplyServerError("");
  };

  const handleApplyFieldChange = (field, value) => {
    setApplyValues((prev) => ({ ...prev, [field]: value }));
    if (applyErrors[field]) {
      setApplyErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleApplySubmit = async (event) => {
    event.preventDefault();
    setApplyServerError("");

    const errors = validateLeaveForm(applyValues, getIstDateKey());
    if (Object.keys(errors).length > 0) {
      setApplyErrors(errors);
      return;
    }

    setApplySaving(true);
    try {
      await api.post("/leaves", buildLeavePayload(applyValues));
      if (!isMountedRef.current) return;
      setShowApplyModal(false);
      showSuccess("Leave applied successfully.");
      setBalanceReloadTick((t) => t + 1);
      setMyReloadTick((t) => t + 1);
    } catch (error) {
      if (!isMountedRef.current) return;
      setApplyServerError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current) {
        setApplySaving(false);
      }
    }
  };

  // Cancel modal handlers
  const openCancelModal = (leave) => {
    setCancelTarget(leave);
    setCancelError("");
  };

  const closeCancelModal = () => {
    if (cancelling) return;
    setCancelTarget(null);
    setCancelError("");
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    setCancelError("");

    try {
      await api.put(`/leaves/${cancelTarget._id}/cancel`);
      if (!isMountedRef.current) return;
      setCancelTarget(null);
      showSuccess("Leave cancelled.");
      setBalanceReloadTick((t) => t + 1);
      setMyReloadTick((t) => t + 1);
    } catch (error) {
      if (!isMountedRef.current) return;
      setCancelError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current) {
        setCancelling(false);
      }
    }
  };

  // Review modal handlers
  const openReviewModal = (leave) => {
    setReviewTarget(leave);
    setReviewComment("");
    setReviewError("");
    setReviewSavingAction("");
  };

  const closeReviewModal = () => {
    if (reviewSavingAction) return;
    setReviewTarget(null);
    setReviewComment("");
    setReviewError("");
  };

  const handleReviewAction = async (status) => {
    if (!reviewTarget) return;
    setReviewSavingAction(status);
    setReviewError("");

    try {
      await api.put(
        `/leaves/${reviewTarget._id}/status`,
        buildReviewPayload(status, reviewComment)
      );
      if (!isMountedRef.current) return;
      setReviewTarget(null);
      setReviewComment("");
      showSuccess(status === "Approved" ? "Leave approved." : "Leave rejected.");
      setReqReloadTick((t) => t + 1);
    } catch (error) {
      if (!isMountedRef.current) return;
      setReviewError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current) {
        setReviewSavingAction("");
      }
    }
  };

  const todayKey = getIstDateKey();
  const applyDays = calcLeaveDays(applyValues.startDate, applyValues.endDate);
  const applyRemaining =
    applyBalance && applyBalanceYear === startDateYear
      ? getRemainingFor(applyBalance, applyValues.leaveType)
      : null;
  const exceedsBalance = applyRemaining !== null && applyDays > applyRemaining;

  const pageHeading = isAdmin ? "All Leave Requests" : "Leaves";

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
        <h1 className="h4 mb-0">{pageHeading}</h1>
        {canApply && activeTab === "my" && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={openApplyModal}
          >
            <i className="bi bi-plus-lg me-1" />
            Apply for Leave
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

      {isManager && (
        <ul className="nav nav-tabs mb-4" role="tablist">
          <li className="nav-item" role="presentation">
            <button
              type="button"
              className={`nav-link ${activeTab === "my" ? "active" : ""}`}
              onClick={() => setActiveTab("my")}
            >
              My Leaves
            </button>
          </li>
          <li className="nav-item" role="presentation">
            <button
              type="button"
              className={`nav-link ${activeTab === "requests" ? "active" : ""}`}
              onClick={() => setActiveTab("requests")}
            >
              Team Requests
            </button>
          </li>
        </ul>
      )}

      {/* My Leaves (employee, manager) */}
      {canApply && activeTab === "my" && (
        <div>
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <h2 className="h5 mb-0">Leave Balance</h2>
            <div className="d-flex align-items-center gap-2">
              <label htmlFor="balance-year" className="form-label small text-muted mb-0">
                Year
              </label>
              <select
                id="balance-year"
                className="form-select form-select-sm"
                style={{ width: "auto" }}
                value={balanceYear}
                onChange={(e) => setBalanceYear(e.target.value)}
              >
                {yearOptions.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {balanceLoading ? (
            <div className="card shadow-sm mb-4">
              <div className="card-body text-center py-4">
                <div className="spinner-border text-primary" role="status">
                  <span className="visually-hidden">Loading leave balance...</span>
                </div>
              </div>
            </div>
          ) : balanceError ? (
            <div
              className="alert alert-danger d-flex align-items-center justify-content-between mb-4"
              role="alert"
            >
              <span>{balanceError}</span>
              <button
                type="button"
                className="btn btn-outline-danger btn-sm ms-3"
                onClick={() => setBalanceReloadTick((t) => t + 1)}
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="row g-3 mb-4">
              {LEAVE_TYPES.map((type) => {
                const entry = balance?.[type] || {
                  allotted: 0,
                  used: 0,
                  pending: 0,
                  remaining: 0,
                };
                const pct = getBalancePercent(entry);
                return (
                  <div key={type} className="col-12 col-md-4">
                    <div className="card shadow-sm h-100">
                      <div className="card-body">
                        <div className="text-muted small fw-medium mb-1">{type}</div>
                        <div className="fs-3 fw-semibold mb-1">
                          {entry.remaining ?? 0}{" "}
                          <span className="fs-6 fw-normal text-muted">days left</span>
                        </div>
                        <div className="small text-muted mb-2">
                          Used {entry.used ?? 0} | Pending {entry.pending ?? 0} | Total{" "}
                          {entry.allotted ?? 0}
                        </div>
                        <div className="progress" style={{ height: "8px" }}>
                          <div
                            className="progress-bar"
                            role="progressbar"
                            style={{ width: `${pct}%` }}
                            aria-valuenow={pct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="card shadow-sm mb-3">
            <div className="card-body">
              <div className="row g-2 align-items-end">
                <div className="col-6 col-sm-4 col-md-3">
                  <label htmlFor="my-leave-status" className="form-label small text-muted mb-1">
                    Status
                  </label>
                  <select
                    id="my-leave-status"
                    className="form-select"
                    value={myStatus}
                    onChange={(e) => {
                      setMyStatus(e.target.value);
                      setMyPage(1);
                    }}
                  >
                    <option value="all">All</option>
                    {LEAVE_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-6 col-sm-4 col-md-3">
                  <label htmlFor="my-leave-year" className="form-label small text-muted mb-1">
                    Year
                  </label>
                  <select
                    id="my-leave-year"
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
                    <span className="visually-hidden">Loading leave history...</span>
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
              ) : myLeaves.length === 0 ? (
                <div className="text-center text-muted py-5">No leave records found</div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Type</th>
                        <th>Dates</th>
                        <th>Days</th>
                        <th>Reason</th>
                        <th>Status</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {myLeaves.map((leave) => (
                        <tr key={leave._id}>
                          <td className="fw-medium">{leave.leaveType}</td>
                          <td className="text-nowrap">
                            {formatLeaveRange(leave.startDate, leave.endDate)}
                          </td>
                          <td>{leave.days}</td>
                          <td>{truncateText(leave.reason, 40)}</td>
                          <td>
                            <span
                              className={`badge ${getLeaveStatusBadgeClass(leave.status)}`}
                            >
                              {leave.status}
                            </span>
                          </td>
                          <td className="text-end text-nowrap">
                            <div className="btn-group btn-group-sm" role="group">
                              <button
                                type="button"
                                className="btn btn-outline-secondary"
                                onClick={() => setViewLeave(leave)}
                              >
                                View
                              </button>
                              {canCancelLeave(leave) && (
                                <button
                                  type="button"
                                  className="btn btn-outline-danger"
                                  onClick={() => openCancelModal(leave)}
                                >
                                  Cancel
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

      {/* Requests (admin: All Leave Requests, manager: Team Requests) */}
      {canReview && activeTab === "requests" && (
        <div>
          <div className="card shadow-sm mb-3">
            <div className="card-body">
              <div className="row g-2 align-items-end">
                <div className="col-6 col-sm-4 col-md-3">
                  <label htmlFor="req-status" className="form-label small text-muted mb-1">
                    Status
                  </label>
                  <select
                    id="req-status"
                    className="form-select"
                    value={reqStatus}
                    onChange={(e) => {
                      setReqStatus(e.target.value);
                      setReqPage(1);
                    }}
                  >
                    <option value="all">All</option>
                    {LEAVE_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                {isAdmin && (
                  <div className="col-12 col-sm-4 col-md-3">
                    <label
                      htmlFor="req-department"
                      className="form-label small text-muted mb-1"
                    >
                      Department
                    </label>
                    <select
                      id="req-department"
                      className="form-select"
                      value={reqDepartment}
                      onChange={(e) => {
                        setReqDepartment(e.target.value);
                        setReqPage(1);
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

                <div className="col-6 col-sm-4 col-md-3">
                  <label htmlFor="req-year" className="form-label small text-muted mb-1">
                    Year
                  </label>
                  <select
                    id="req-year"
                    className="form-select"
                    value={reqYear}
                    onChange={(e) => {
                      setReqYear(e.target.value);
                      setReqPage(1);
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
              {reqLoading ? (
                <div className="text-center py-5">
                  <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Loading leave requests...</span>
                  </div>
                </div>
              ) : reqError ? (
                <div className="p-4">
                  <div
                    className="alert alert-danger d-flex align-items-center justify-content-between mb-0"
                    role="alert"
                  >
                    <span>{reqError}</span>
                    <button
                      type="button"
                      className="btn btn-outline-danger btn-sm ms-3"
                      onClick={() => setReqReloadTick((t) => t + 1)}
                    >
                      Retry
                    </button>
                  </div>
                </div>
              ) : requests.length === 0 ? (
                <div className="text-center text-muted py-5">
                  No leave requests found
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Employee</th>
                        <th>Department</th>
                        <th>Type</th>
                        <th>Dates</th>
                        <th>Days</th>
                        <th>Reason</th>
                        <th>Status</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {requests.map((leave) => {
                        const deptName =
                          leave.employee?.department &&
                          typeof leave.employee.department === "object" &&
                          leave.employee.department.name
                            ? leave.employee.department.name
                            : "-";

                        const isOwnPendingManager =
                          isManager &&
                          leave.status === "Pending" &&
                          ownEmployeeId &&
                          leave.employee?._id === ownEmployeeId;

                        const showReviewBtn =
                          (!isManager || Boolean(ownEmployeeId)) &&
                          canReviewLeave(leave, role, ownEmployeeId);

                        return (
                          <tr key={leave._id}>
                            <td>
                              <div className="fw-medium">{leave.employee?.name || "-"}</div>
                              {leave.employee?.employeeId && (
                                <div className="small text-muted">
                                  {leave.employee.employeeId}
                                </div>
                              )}
                            </td>
                            <td>{deptName}</td>
                            <td>{leave.leaveType}</td>
                            <td className="text-nowrap">
                              {formatLeaveRange(leave.startDate, leave.endDate)}
                            </td>
                            <td>{leave.days}</td>
                            <td>{truncateText(leave.reason, 40)}</td>
                            <td>
                              <span
                                className={`badge ${getLeaveStatusBadgeClass(leave.status)}`}
                              >
                                {leave.status}
                              </span>
                            </td>
                            <td className="text-end text-nowrap">
                              <div className="d-inline-flex align-items-center gap-2">
                                <button
                                  type="button"
                                  className="btn btn-outline-secondary btn-sm"
                                  onClick={() => setViewLeave(leave)}
                                >
                                  View
                                </button>
                                {showReviewBtn && (
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() => openReviewModal(leave)}
                                  >
                                    Review
                                  </button>
                                )}
                                {isOwnPendingManager && (
                                  <span className="small text-muted">
                                    Needs admin approval
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {!reqLoading && !reqError && (
              <PaginationFooter
                page={reqPage}
                pages={reqPages}
                total={reqTotal}
                limit={PAGE_LIMIT}
                onPageChange={setReqPage}
              />
            )}
          </div>
        </div>
      )}

      {/* Apply for Leave Modal */}
      {canApply && (
        <Modal
          show={showApplyModal}
          title="Apply for Leave"
          onClose={closeApplyModal}
          disableClose={applySaving}
          footer={
            <>
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={closeApplyModal}
                disabled={applySaving}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="apply-leave-form"
                className="btn btn-primary"
                disabled={applySaving}
              >
                {applySaving ? (
                  <>
                    <span
                      className="spinner-border spinner-border-sm me-2"
                      role="status"
                      aria-hidden="true"
                    />
                    Submitting...
                  </>
                ) : (
                  "Submit Request"
                )}
              </button>
            </>
          }
        >
          {applyServerError && (
            <div className="alert alert-danger" role="alert">
              {applyServerError}
            </div>
          )}

          <form id="apply-leave-form" onSubmit={handleApplySubmit} noValidate>
            <div className="mb-3">
              <label htmlFor="apply-type" className="form-label">
                Leave type <span className="text-danger">*</span>
              </label>
              <select
                id="apply-type"
                className={`form-select ${applyErrors.leaveType ? "is-invalid" : ""}`}
                value={applyValues.leaveType}
                onChange={(e) => handleApplyFieldChange("leaveType", e.target.value)}
                disabled={applySaving}
              >
                {LEAVE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              {applyErrors.leaveType && (
                <div className="invalid-feedback">{applyErrors.leaveType}</div>
              )}
            </div>

            <div className="row g-3 mb-2">
              <div className="col-sm-6">
                <label htmlFor="apply-start" className="form-label">
                  Start date <span className="text-danger">*</span>
                </label>
                <input
                  id="apply-start"
                  type="date"
                  min={todayKey}
                  className={`form-control ${applyErrors.startDate ? "is-invalid" : ""}`}
                  value={applyValues.startDate}
                  onChange={(e) => handleApplyFieldChange("startDate", e.target.value)}
                  disabled={applySaving}
                />
                {applyErrors.startDate && (
                  <div className="invalid-feedback">{applyErrors.startDate}</div>
                )}
              </div>

              <div className="col-sm-6">
                <label htmlFor="apply-end" className="form-label">
                  End date <span className="text-danger">*</span>
                </label>
                <input
                  id="apply-end"
                  type="date"
                  min={applyValues.startDate || todayKey}
                  className={`form-control ${applyErrors.endDate ? "is-invalid" : ""}`}
                  value={applyValues.endDate}
                  onChange={(e) => handleApplyFieldChange("endDate", e.target.value)}
                  disabled={applySaving}
                />
                {applyErrors.endDate && (
                  <div className="invalid-feedback">{applyErrors.endDate}</div>
                )}
              </div>
            </div>

            <div className="mb-3">
              <div className="fw-medium small">Total days: {applyDays}</div>
              {isStartDateValid && !applyBalanceLoading && applyRemaining !== null && (
                <div className="text-muted small">
                  Remaining {applyValues.leaveType} leave in {startDateYear}:{" "}
                  {applyRemaining} days
                </div>
              )}
              {exceedsBalance && (
                <div className="text-warning small fw-medium mt-1">
                  This request is more than your remaining balance.
                </div>
              )}
            </div>

            <div className="mb-0">
              <label htmlFor="apply-reason" className="form-label">
                Reason <span className="text-danger">*</span>
              </label>
              <textarea
                id="apply-reason"
                rows="3"
                className={`form-control ${applyErrors.reason ? "is-invalid" : ""}`}
                value={applyValues.reason}
                onChange={(e) => handleApplyFieldChange("reason", e.target.value)}
                disabled={applySaving}
              />
              {applyErrors.reason && (
                <div className="invalid-feedback">{applyErrors.reason}</div>
              )}
            </div>
          </form>
        </Modal>
      )}

      {/* Cancel Confirmation Modal */}
      <Modal
        show={Boolean(cancelTarget)}
        title="Cancel Leave Request"
        onClose={closeCancelModal}
        disableClose={cancelling}
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={closeCancelModal}
              disabled={cancelling}
            >
              Keep Request
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleConfirmCancel}
              disabled={cancelling}
            >
              {cancelling ? (
                <>
                  <span
                    className="spinner-border spinner-border-sm me-2"
                    role="status"
                    aria-hidden="true"
                  />
                  Cancelling...
                </>
              ) : (
                "Cancel Leave"
              )}
            </button>
          </>
        }
      >
        {cancelError && (
          <div className="alert alert-danger" role="alert">
            {cancelError}
          </div>
        )}
        <p className="mb-0">Cancel this leave request?</p>
      </Modal>

      {/* View Leave Details Modal */}
      <Modal
        show={Boolean(viewLeave)}
        title="Leave Details"
        onClose={() => setViewLeave(null)}
        footer={
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={() => setViewLeave(null)}
          >
            Close
          </button>
        }
      >
        {viewLeave && (
          <div className="row g-3">
            <div className="col-sm-6">
              <div className="small text-muted">Type</div>
              <div className="fw-medium">{viewLeave.leaveType}</div>
            </div>
            <div className="col-sm-6">
              <div className="small text-muted">Status</div>
              <div>
                <span className={`badge ${getLeaveStatusBadgeClass(viewLeave.status)}`}>
                  {viewLeave.status}
                </span>
              </div>
            </div>
            <div className="col-sm-6">
              <div className="small text-muted">Dates</div>
              <div className="fw-medium">
                {formatLeaveRange(viewLeave.startDate, viewLeave.endDate)}
              </div>
            </div>
            <div className="col-sm-6">
              <div className="small text-muted">Days</div>
              <div className="fw-medium">{viewLeave.days}</div>
            </div>
            <div className="col-12">
              <div className="small text-muted">Reason</div>
              <div className="fw-medium">{viewLeave.reason}</div>
            </div>
            <div className="col-sm-6">
              <div className="small text-muted">Applied on</div>
              <div className="fw-medium">{formatDate(viewLeave.createdAt)}</div>
            </div>
            {(viewLeave.reviewedAt || viewLeave.reviewComment) && (
              <>
                <div className="col-sm-6">
                  <div className="small text-muted">Reviewed on</div>
                  <div className="fw-medium">{formatDate(viewLeave.reviewedAt)}</div>
                </div>
                <div className="col-12">
                  <div className="small text-muted">Review comment</div>
                  <div className="fw-medium">{viewLeave.reviewComment || "-"}</div>
                </div>
              </>
            )}
          </div>
        )}
      </Modal>

      {/* Review Modal (admin, manager) */}
      {canReview && (
        <Modal
          show={Boolean(reviewTarget)}
          title="Review Leave Request"
          onClose={closeReviewModal}
          disableClose={Boolean(reviewSavingAction)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-outline-secondary me-auto"
                onClick={closeReviewModal}
                disabled={Boolean(reviewSavingAction)}
              >
                Close
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => handleReviewAction("Rejected")}
                disabled={Boolean(reviewSavingAction)}
              >
                {reviewSavingAction === "Rejected" ? (
                  <>
                    <span
                      className="spinner-border spinner-border-sm me-2"
                      role="status"
                      aria-hidden="true"
                    />
                    Rejecting...
                  </>
                ) : (
                  "Reject"
                )}
              </button>
              <button
                type="button"
                className="btn btn-success"
                onClick={() => handleReviewAction("Approved")}
                disabled={Boolean(reviewSavingAction)}
              >
                {reviewSavingAction === "Approved" ? (
                  <>
                    <span
                      className="spinner-border spinner-border-sm me-2"
                      role="status"
                      aria-hidden="true"
                    />
                    Approving...
                  </>
                ) : (
                  "Approve"
                )}
              </button>
            </>
          }
        >
          {reviewError && (
            <div className="alert alert-danger" role="alert">
              {reviewError}
            </div>
          )}

          {reviewTarget && (
            <>
              <div className="row g-2 mb-3">
                <div className="col-sm-6">
                  <div className="small text-muted">Employee</div>
                  <div className="fw-medium">
                    {reviewTarget.employee?.name || "-"}
                    {reviewTarget.employee?.employeeId && (
                      <span className="text-muted small">
                        {" "}
                        ({reviewTarget.employee.employeeId})
                      </span>
                    )}
                  </div>
                </div>
                <div className="col-sm-6">
                  <div className="small text-muted">Type</div>
                  <div className="fw-medium">{reviewTarget.leaveType}</div>
                </div>
                <div className="col-sm-6">
                  <div className="small text-muted">Dates</div>
                  <div className="fw-medium">
                    {formatLeaveRange(reviewTarget.startDate, reviewTarget.endDate)}
                  </div>
                </div>
                <div className="col-sm-6">
                  <div className="small text-muted">Days</div>
                  <div className="fw-medium">{reviewTarget.days}</div>
                </div>
                <div className="col-12">
                  <div className="small text-muted">Reason</div>
                  <div className="fw-medium">{reviewTarget.reason}</div>
                </div>
              </div>

              <div className="mb-0">
                <label htmlFor="review-comment" className="form-label">
                  Comment (optional)
                </label>
                <textarea
                  id="review-comment"
                  rows="3"
                  className="form-control"
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  disabled={Boolean(reviewSavingAction)}
                />
              </div>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}

export default Leaves;
