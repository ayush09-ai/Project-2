import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Title,
  Tooltip,
} from "chart.js";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import {
  MONTH_NAMES,
  formatDateLabel,
  formatHours,
  formatMonthYear,
  formatTime,
  getAttendanceBadgeClass,
  getIstMonthYear,
} from "../utils/attendanceHelpers";
import {
  canSeePayrollWidgets,
  getAttendanceRate,
  getDashboardParams,
  getDashboardView,
  getDepartmentChartData,
  getEmployeeSummaryCards,
  getGreeting,
  getIstHour,
  getLeaveStatusChartData,
  getPayrollTrendChartData,
  getStatCards,
  getTodayStatusText,
  getTrendChartData,
  hasChartData,
} from "../utils/dashboardHelpers";
import { getErrorMessage } from "../utils/employeeHelpers";
import {
  formatMoney,
  formatPaidProgress,
  getPayrollStatusBadgeClass,
  getPayrollYearOptions,
} from "../utils/payrollHelpers";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

function ChartCard({ title, ariaLabel, hasData, children }) {
  return (
    <div className="card shadow-sm h-100">
      <div className="card-header bg-white py-3">
        <h2 className="h6 mb-0">{title}</h2>
      </div>
      <div className="card-body">
        {hasData ? (
          <div
            style={{ height: "280px", position: "relative" }}
            role="img"
            aria-label={ariaLabel}
          >
            {children}
          </div>
        ) : (
          <div
            className="d-flex align-items-center justify-content-center text-muted"
            style={{ height: "280px" }}
          >
            No data to show
          </div>
        )}
      </div>
    </div>
  );
}

function Dashboard() {
  const { user, role } = useAuth();
  const view = getDashboardView(role);
  const showPayroll = canSeePayrollWidgets(role);
  const isAdmin = view === "company";
  const isManager = view === "team";
  const isEmployee = view === "personal";

  const currentIst = useMemo(() => getIstMonthYear(), []);
  const yearOptions = useMemo(
    () => getPayrollYearOptions(currentIst.year),
    [currentIst.year]
  );

  const isMountedRef = useRef(true);
  const requestIdRef = useRef(0);

  const [departments, setDepartments] = useState([]);
  const [selectedDept, setSelectedDept] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(String(currentIst.month));
  const [selectedYear, setSelectedYear] = useState(String(currentIst.year));

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(view !== "none");
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Admin: load departments for filter
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;

    api
      .get("/departments")
      .then((res) => {
        if (!active || !isMountedRef.current) return;
        setDepartments(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {
        // Keep empty list if departments lookup fails
      });

    return () => {
      active = false;
    };
  }, [isAdmin]);

  const fetchDashboard = useCallback(async () => {
    if (view === "none") return;
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError("");

    try {
      const config = isAdmin
        ? {
            params: getDashboardParams({
              department: selectedDept,
              month: Number(selectedMonth),
              year: Number(selectedYear),
            }),
          }
        : undefined;

      const res = await api.get("/dashboard", config);
      if (!isMountedRef.current || reqId !== requestIdRef.current) return;
      setData(res.data ?? null);
    } catch (err) {
      if (!isMountedRef.current || reqId !== requestIdRef.current) return;
      setError(getErrorMessage(err));
    } finally {
      if (isMountedRef.current && reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [view, isAdmin, selectedDept, selectedMonth, selectedYear]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard, reloadTick]);

  const handleRefresh = () => {
    setReloadTick((t) => t + 1);
  };

  if (view === "none") {
    return (
      <div className="alert alert-info" role="alert">
        No dashboard available for this account.
      </div>
    );
  }

  const greeting = getGreeting(getIstHour());
  const headingLabel = isAdmin ? "Dashboard" : isManager ? "Team Dashboard" : "My Dashboard";

  // Prepare admin/manager chart data
  const statCards = getStatCards(data, role);
  const presentToday = Number(data?.today?.present) || 0;
  const activeEmployees = Number(data?.employees?.active) || 0;
  const attendanceRate = getAttendanceRate(presentToday, activeEmployees);

  const trendData = getTrendChartData(data?.attendanceTrend);
  const leaveData = getLeaveStatusChartData(data?.leaveByStatus);
  const deptData = getDepartmentChartData(data?.departmentWise);
  const payrollTrendData = showPayroll
    ? getPayrollTrendChartData(data?.payrollTrend)
    : { labels: [], values: [] };

  const employeeCards = isEmployee ? getEmployeeSummaryCards(data) : [];
  const monthCards = employeeCards.slice(0, 3);
  const leaveCards = employeeCards.slice(3);

  const trendChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: { precision: 0 },
      },
    },
  };

  const leaveChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: "bottom" },
    },
  };

  const deptChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: "y",
    plugins: {
      legend: { display: false },
    },
    scales: {
      x: {
        beginAtZero: true,
        ticks: { precision: 0 },
      },
    },
  };

  const payrollChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) => formatMoney(context.parsed.y),
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          callback: (value) => "\u20B9" + Number(value).toLocaleString("en-IN"),
        },
      },
    },
  };

  return (
    <div>
      {/* Header */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
        <div>
          <h1 className="h4 mb-1">
            {greeting}, {user?.name || "User"}
          </h1>
          <div className="text-muted small">{headingLabel}</div>
        </div>
        <button
          type="button"
          className="btn btn-outline-primary btn-sm"
          onClick={handleRefresh}
          disabled={loading}
        >
          <i className="bi bi-arrow-clockwise me-1" />
          Refresh
        </button>
      </div>

      {/* Admin Filters */}
      {isAdmin && (
        <div className="card shadow-sm mb-4">
          <div className="card-body">
            <div className="row g-2 align-items-end">
              <div className="col-12 col-md-4">
                <label htmlFor="dash-dept" className="form-label small text-muted mb-1">
                  Department
                </label>
                <select
                  id="dash-dept"
                  className="form-select"
                  value={selectedDept}
                  onChange={(e) => setSelectedDept(e.target.value)}
                >
                  <option value="">All departments</option>
                  {departments.map((dept) => (
                    <option key={dept._id} value={dept._id}>
                      {dept.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-6 col-md-4">
                <label htmlFor="dash-month" className="form-label small text-muted mb-1">
                  Payroll month
                </label>
                <select
                  id="dash-month"
                  className="form-select"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                >
                  {MONTH_NAMES.map((name, idx) => (
                    <option key={name} value={String(idx + 1)}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-6 col-md-4">
                <label htmlFor="dash-year" className="form-label small text-muted mb-1">
                  Year
                </label>
                <select
                  id="dash-year"
                  className="form-select"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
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
      )}

      {/* Loading / Error */}
      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading dashboard...</span>
          </div>
        </div>
      ) : error ? (
        <div
          className="alert alert-danger d-flex align-items-center justify-content-between"
          role="alert"
        >
          <span>{error}</span>
          <button
            type="button"
            className="btn btn-outline-danger btn-sm ms-3"
            onClick={handleRefresh}
          >
            Retry
          </button>
        </div>
      ) : (isAdmin || isManager) && data ? (
        <div>
          {/* 6 Stat Cards */}
          <div className="row row-cols-2 row-cols-md-3 row-cols-xl-6 g-3 mb-4">
            {statCards.map((card) => {
              const iconTextClass =
                card.variant === "warning" ? "text-dark" : "text-white";
              return (
                <div key={card.key} className="col">
                  <div className="card shadow-sm h-100">
                    <div className="card-body d-flex flex-column align-items-center text-center p-3">
                      <div
                        className={`rounded-circle bg-${card.variant} ${iconTextClass} d-flex align-items-center justify-content-center mb-2`}
                        style={{ width: "42px", height: "42px" }}
                        aria-hidden="true"
                      >
                        <i className={`bi ${card.icon} fs-5`} />
                      </div>
                      <div className="small text-muted mb-1">{card.label}</div>
                      <div className="h4 fw-bold mb-0">{card.value}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Attendance Today Progress */}
          <div className="card shadow-sm mb-4">
            <div className="card-body">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                <h2 className="h6 mb-0">Attendance today</h2>
                <span className="small text-muted">
                  {presentToday} of {activeEmployees} active employees present (
                  {attendanceRate}%)
                </span>
              </div>
              <div className="progress" style={{ height: "12px" }}>
                <div
                  className="progress-bar bg-success"
                  role="progressbar"
                  style={{ width: `${attendanceRate}%` }}
                  aria-valuenow={attendanceRate}
                  aria-valuemin={0}
                  aria-valuemax={100}
                />
              </div>
            </div>
          </div>

          {/* Charts */}
          <div className="row g-3 mb-4">
            <div className="col-12 col-lg-8">
              <ChartCard
                title="Attendance - last 7 days"
                ariaLabel="Line chart of attendance over the last 7 days"
                hasData={hasChartData(trendData.values)}
              >
                <Line
                  data={{
                    labels: trendData.labels,
                    datasets: [
                      {
                        label: "Present",
                        data: trendData.values,
                        borderColor: "#0d6efd",
                        backgroundColor: "rgba(13, 110, 253, 0.15)",
                        fill: true,
                        tension: 0.3,
                      },
                    ],
                  }}
                  options={trendChartOptions}
                />
              </ChartCard>
            </div>

            <div className="col-12 col-lg-4">
              <ChartCard
                title="Leave requests by status"
                ariaLabel="Doughnut chart of leave requests by status"
                hasData={hasChartData(leaveData.values)}
              >
                <Doughnut
                  data={{
                    labels: leaveData.labels,
                    datasets: [
                      {
                        data: leaveData.values,
                        backgroundColor: leaveData.colors,
                      },
                    ],
                  }}
                  options={leaveChartOptions}
                />
              </ChartCard>
            </div>

            <div className={showPayroll ? "col-12 col-lg-6" : "col-12"}>
              <ChartCard
                title="Employees by department"
                ariaLabel="Horizontal bar chart of employees by department"
                hasData={hasChartData(deptData.values)}
              >
                <Bar
                  data={{
                    labels: deptData.labels,
                    datasets: [
                      {
                        label: "Employees",
                        data: deptData.values,
                        backgroundColor: "#0d6efd",
                      },
                    ],
                  }}
                  options={deptChartOptions}
                />
              </ChartCard>
            </div>

            {showPayroll && (
              <div className="col-12 col-lg-6">
                <ChartCard
                  title="Net payroll - last 6 months"
                  ariaLabel="Bar chart of net payroll over the last 6 months"
                  hasData={hasChartData(payrollTrendData.values)}
                >
                  <Bar
                    data={{
                      labels: payrollTrendData.labels,
                      datasets: [
                        {
                          label: "Net Payroll",
                          data: payrollTrendData.values,
                          backgroundColor: "#198754",
                        },
                      ],
                    }}
                    options={payrollChartOptions}
                  />
                </ChartCard>
              </div>
            )}
          </div>

          {/* Admin-only Payroll Summary Section */}
          {showPayroll && data.payroll && (
            <div className="mb-4">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <h2 className="h5 mb-0">
                  Payroll - {formatMonthYear(data.payroll.month, data.payroll.year)}
                </h2>
                <Link to="/payroll" className="btn btn-outline-primary btn-sm">
                  Open Payroll
                </Link>
              </div>
              <div className="row g-3">
                <div className="col-6 col-lg">
                  <div className="card shadow-sm h-100">
                    <div className="card-body">
                      <div className="small text-muted mb-1">Payslips generated</div>
                      <div className="h5 mb-0">{data.payroll.count ?? 0}</div>
                    </div>
                  </div>
                </div>
                <div className="col-6 col-lg">
                  <div className="card shadow-sm h-100">
                    <div className="card-body">
                      <div className="small text-muted mb-1">Total gross</div>
                      <div className="h5 mb-0">
                        {formatMoney(data.payroll.totalGross ?? 0)}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="col-6 col-lg">
                  <div className="card shadow-sm h-100">
                    <div className="card-body">
                      <div className="small text-muted mb-1">Total deductions</div>
                      <div className="h5 mb-0">
                        {formatMoney(data.payroll.totalDeductions ?? 0)}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="col-6 col-lg">
                  <div className="card shadow-sm h-100">
                    <div className="card-body">
                      <div className="small text-muted mb-1">Total net pay</div>
                      <div className="h5 mb-0">
                        {formatMoney(data.payroll.totalNet ?? 0)}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="col-12 col-lg">
                  <div className="card shadow-sm h-100">
                    <div className="card-body">
                      <div className="small text-muted mb-1">Paid status</div>
                      <div className="h6 mb-0">
                        {formatPaidProgress(data.payroll)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Quick Links */}
          <div className="card shadow-sm">
            <div className="card-body d-flex flex-wrap align-items-center gap-2">
              <span className="small text-muted me-2">Quick links:</span>
              <Link to="/attendance" className="btn btn-outline-secondary btn-sm">
                Attendance
              </Link>
              <Link to="/leaves" className="btn btn-outline-secondary btn-sm">
                Leaves
              </Link>
              {isAdmin && (
                <>
                  <Link to="/payroll" className="btn btn-outline-secondary btn-sm">
                    Payroll
                  </Link>
                  <Link to="/employees" className="btn btn-outline-secondary btn-sm">
                    Employees
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      ) : isEmployee && data ? (
        <div>
          {/* Today Card */}
          <div className="card shadow-sm mb-4">
            <div className="card-body p-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
              <div>
                <div className="small text-muted mb-1">
                  {formatDateLabel(data.today?.date)}
                </div>
                <h2 className="h5 mb-2">{getTodayStatusText(data.today)}</h2>
                <div className="d-flex flex-wrap align-items-center gap-3 small text-muted">
                  {data.today?.checkedIn && (
                    <span>Check-in: {formatTime(data.today.checkIn)}</span>
                  )}
                  {data.today?.checkedIn && data.today?.checkOut && (
                    <>
                      <span>Check-out: {formatTime(data.today.checkOut)}</span>
                      {data.today.status && (
                        <span
                          className={`badge ${getAttendanceBadgeClass(
                            data.today.status
                          )}`}
                        >
                          {data.today.status}
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>
              <Link to="/attendance" className="btn btn-primary">
                Go to Attendance
              </Link>
            </div>
          </div>

          {/* This Month & Leaves Summary Cards */}
          <div className="row g-4 mb-4">
            <div className="col-12 col-lg-7">
              <h2 className="h6 text-muted text-uppercase mb-3">This month</h2>
              <div className="row g-3">
                {monthCards.map((card) => (
                  <div key={card.key} className="col-4">
                    <div className="card shadow-sm h-100">
                      <div className="card-body text-center">
                        <div className="small text-muted mb-1">{card.label}</div>
                        <div className="h4 fw-bold mb-0">
                          {card.key === "totalHours"
                            ? formatHours(card.value)
                            : card.value}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="col-12 col-lg-5">
              <h2 className="h6 text-muted text-uppercase mb-3">Leaves</h2>
              <div className="row g-3">
                {leaveCards.map((card) => (
                  <div key={card.key} className="col-6">
                    <div className="card shadow-sm h-100">
                      <div className="card-body text-center">
                        <div className="small text-muted mb-1">{card.label}</div>
                        <div className="h4 fw-bold mb-0">{card.value}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Latest Salary Slip */}
          <div className="card shadow-sm mb-4">
            <div className="card-body p-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
              <div>
                <h2 className="h6 text-muted text-uppercase mb-2">
                  Latest salary slip
                </h2>
                {data.latestPayroll ? (
                  <div>
                    <div className="fw-semibold mb-1">
                      {formatMonthYear(
                        data.latestPayroll.month,
                        data.latestPayroll.year
                      )}
                    </div>
                    <div className="d-flex flex-wrap align-items-center gap-2">
                      <span>
                        Net pay{" "}
                        <strong>{formatMoney(data.latestPayroll.netSalary)}</strong>
                      </span>
                      <span
                        className={`badge ${getPayrollStatusBadgeClass(
                          data.latestPayroll.status
                        )}`}
                      >
                        {data.latestPayroll.status}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-muted mb-0">No salary slip yet</p>
                )}
              </div>
              {data.latestPayroll && (
                <Link to="/payroll" className="btn btn-outline-primary">
                  View salary slips
                </Link>
              )}
            </div>
          </div>

          {/* Quick Links */}
          <div className="card shadow-sm">
            <div className="card-body d-flex flex-wrap align-items-center gap-2">
              <span className="small text-muted me-2">Quick links:</span>
              <Link to="/attendance" className="btn btn-outline-secondary btn-sm">
                Attendance
              </Link>
              <Link to="/leaves" className="btn btn-outline-secondary btn-sm">
                Leaves
              </Link>
              <Link to="/payroll" className="btn btn-outline-secondary btn-sm">
                Payroll
              </Link>
              <Link to="/profile" className="btn btn-outline-secondary btn-sm">
                My Profile
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default Dashboard;
