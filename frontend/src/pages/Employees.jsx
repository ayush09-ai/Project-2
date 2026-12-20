import { useCallback, useEffect, useRef, useState } from "react";
import api from "../api/axios";
import Modal from "../components/Modal";
import { useAuth } from "../context/AuthContext";
import {
  buildEmployeeParams,
  buildEmployeePayload,
  formatCurrency,
  formatDate,
  getErrorMessage,
  getPageNumbers,
  getStatusBadgeClass,
  toDateInput,
  validateEmployeeForm,
} from "../utils/employeeHelpers";

const EMPTY_CREATE_FORM = {
  name: "",
  email: "",
  password: "",
  phone: "",
  department: "",
  designation: "",
  salary: "",
  joiningDate: "",
  role: "employee",
  status: "Active",
};

function Employees() {
  const { role } = useAuth();
  const isAdmin = role === "admin";

  const isMountedRef = useRef(true);
  const listRequestRef = useRef(0);
  const viewRequestRef = useRef(0);
  const successTimerRef = useRef(null);

  const [departments, setDepartments] = useState([]);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [limit, setLimit] = useState(10);
  const [page, setPage] = useState(1);
  const [reloadTick, setReloadTick] = useState(0);

  const [employees, setEmployees] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");

  const [successMessage, setSuccessMessage] = useState("");

  // Add / Edit modal state
  const [showFormModal, setShowFormModal] = useState(false);
  const [formMode, setFormMode] = useState("create");
  const [editingId, setEditingId] = useState(null);
  const [formValues, setFormValues] = useState(EMPTY_CREATE_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [formServerError, setFormServerError] = useState("");
  const [saving, setSaving] = useState(false);

  // Delete modal state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  // View modal state
  const [viewEmployeeId, setViewEmployeeId] = useState(null);
  const [viewEmployee, setViewEmployee] = useState(null);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewError, setViewError] = useState("");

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

  // Load departments for filter and form select
  useEffect(() => {
    let active = true;
    api
      .get("/departments")
      .then((res) => {
        if (!active || !isMountedRef.current) return;
        setDepartments(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {
        // Keep department list empty if request fails; user can still view employees
      });

    return () => {
      active = false;
    };
  }, []);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!isMountedRef.current) return;
      setDebouncedSearch((prev) => {
        if (prev !== searchInput) {
          setPage(1);
        }
        return searchInput;
      });
    }, 400);

    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchEmployees = useCallback(async () => {
    const reqId = ++listRequestRef.current;
    setLoading(true);
    setListError("");

    try {
      const params = buildEmployeeParams({
        search: debouncedSearch,
        department: departmentFilter,
        status: statusFilter,
        page,
        limit,
      });
      const res = await api.get("/employees", { params });
      if (!isMountedRef.current || reqId !== listRequestRef.current) return;

      const data = res.data || {};
      setEmployees(Array.isArray(data.employees) ? data.employees : []);
      setTotal(typeof data.total === "number" ? data.total : 0);
      setPages(typeof data.pages === "number" ? data.pages : 0);
    } catch (error) {
      if (!isMountedRef.current || reqId !== listRequestRef.current) return;
      setListError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current && reqId === listRequestRef.current) {
        setLoading(false);
      }
    }
  }, [debouncedSearch, departmentFilter, statusFilter, page, limit]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees, reloadTick]);

  const triggerReload = () => {
    setReloadTick((t) => t + 1);
  };

  const openAddModal = () => {
    setFormMode("create");
    setEditingId(null);
    setFormValues(EMPTY_CREATE_FORM);
    setFormErrors({});
    setFormServerError("");
    setShowFormModal(true);
  };

  const openEditModal = (employee) => {
    setFormMode("edit");
    setEditingId(employee._id);
    setFormValues({
      name: employee.name ?? "",
      email: employee.email ?? "",
      password: "",
      phone: employee.phone ?? "",
      department: employee.department?._id ?? "",
      designation: employee.designation ?? "",
      salary: employee.salary ?? "",
      joiningDate: toDateInput(employee.joiningDate),
      role: "",
      status: employee.status ?? "Active",
    });
    setFormErrors({});
    setFormServerError("");
    setShowFormModal(true);
  };

  const closeFormModal = () => {
    if (saving) return;
    setShowFormModal(false);
    setFormErrors({});
    setFormServerError("");
  };

  const handleFieldChange = (field, value) => {
    setFormValues((prev) => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleFormSubmit = async (event) => {
    event.preventDefault();
    setFormServerError("");

    const errors = validateEmployeeForm(formValues, formMode);
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    const payload = buildEmployeePayload(formValues, formMode);
    setSaving(true);

    try {
      if (formMode === "create") {
        await api.post("/employees", payload);
        if (!isMountedRef.current) return;
        setShowFormModal(false);
        setPage(1);
        triggerReload();
        showSuccess("Employee added.");
      } else {
        await api.put(`/employees/${editingId}`, payload);
        if (!isMountedRef.current) return;
        setShowFormModal(false);
        triggerReload();
        showSuccess("Employee updated.");
      }
    } catch (error) {
      if (!isMountedRef.current) return;
      setFormServerError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current) {
        setSaving(false);
      }
    }
  };

  const openDeleteModal = (employee) => {
    setDeleteTarget(employee);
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
      await api.delete(`/employees/${deleteTarget._id}`);
      if (!isMountedRef.current) return;
      setDeleteTarget(null);
      if (employees.length === 1 && page > 1) {
        setPage((prev) => prev - 1);
      } else {
        triggerReload();
      }
      showSuccess("Employee deleted.");
    } catch (error) {
      if (!isMountedRef.current) return;
      setDeleteError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current) {
        setDeleting(false);
      }
    }
  };

  const fetchEmployeeDetails = useCallback(async (id) => {
    const reqId = ++viewRequestRef.current;
    setViewLoading(true);
    setViewError("");
    setViewEmployee(null);

    try {
      const res = await api.get(`/employees/${id}`);
      if (!isMountedRef.current || reqId !== viewRequestRef.current) return;
      setViewEmployee(res.data);
    } catch (error) {
      if (!isMountedRef.current || reqId !== viewRequestRef.current) return;
      setViewError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current && reqId === viewRequestRef.current) {
        setViewLoading(false);
      }
    }
  }, []);

  const openViewModal = (employee) => {
    setViewEmployeeId(employee._id);
    fetchEmployeeDetails(employee._id);
  };

  const closeViewModal = () => {
    viewRequestRef.current += 1;
    setViewEmployeeId(null);
    setViewEmployee(null);
    setViewError("");
    setViewLoading(false);
  };

  const pageNumbers = getPageNumbers(page, pages);
  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = total === 0 ? 0 : Math.min(page * limit, total);
  const hasSalary =
    viewEmployee && Object.prototype.hasOwnProperty.call(viewEmployee, "salary");

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
        <h1 className="h4 mb-0">Employees</h1>
        {isAdmin && (
          <button type="button" className="btn btn-primary" onClick={openAddModal}>
            <i className="bi bi-plus-lg me-1" />
            Add Employee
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

      <div className="card shadow-sm mb-3">
        <div className="card-body">
          <div className="row g-2 align-items-end">
            <div className="col-12 col-md-4">
              <label htmlFor="emp-search" className="form-label small text-muted mb-1">
                Search
              </label>
              <input
                id="emp-search"
                type="text"
                className="form-control"
                placeholder="Search by name, email or ID..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>

            <div className="col-12 col-sm-4 col-md-3">
              <label htmlFor="emp-dept-filter" className="form-label small text-muted mb-1">
                Department
              </label>
              <select
                id="emp-dept-filter"
                className="form-select"
                value={departmentFilter}
                onChange={(e) => {
                  setDepartmentFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All departments</option>
                {departments.map((dept) => (
                  <option key={dept._id} value={dept._id}>
                    {dept.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-6 col-sm-4 col-md-3">
              <label htmlFor="emp-status-filter" className="form-label small text-muted mb-1">
                Status
              </label>
              <select
                id="emp-status-filter"
                className="form-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            <div className="col-6 col-sm-4 col-md-2">
              <label htmlFor="emp-limit" className="form-label small text-muted mb-1">
                Per page
              </label>
              <select
                id="emp-limit"
                className="form-select"
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="card shadow-sm">
        <div className="card-body p-0">
          {loading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary" role="status">
                <span className="visually-hidden">Loading employees...</span>
              </div>
            </div>
          ) : listError ? (
            <div className="p-4">
              <div className="alert alert-danger d-flex align-items-center justify-content-between mb-0" role="alert">
                <span>{listError}</span>
                <button
                  type="button"
                  className="btn btn-outline-danger btn-sm ms-3"
                  onClick={triggerReload}
                >
                  Retry
                </button>
              </div>
            </div>
          ) : employees.length === 0 ? (
            <div className="text-center text-muted py-5">No employees found</div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Employee ID</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Department</th>
                    <th>Designation</th>
                    <th>Joining Date</th>
                    <th>Status</th>
                    {isAdmin && <th>Salary</th>}
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((emp) => (
                    <tr key={emp._id}>
                      <td className="text-nowrap">{emp.employeeId}</td>
                      <td className="fw-medium">{emp.name}</td>
                      <td>{emp.email}</td>
                      <td>{emp.department?.name || "-"}</td>
                      <td>{emp.designation}</td>
                      <td className="text-nowrap">{formatDate(emp.joiningDate)}</td>
                      <td>
                        <span className={`badge ${getStatusBadgeClass(emp.status)}`}>
                          {emp.status}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="text-nowrap">{formatCurrency(emp.salary)}</td>
                      )}
                      <td className="text-end text-nowrap">
                        <div className="btn-group btn-group-sm" role="group">
                          <button
                            type="button"
                            className="btn btn-outline-secondary"
                            title="View"
                            onClick={() => openViewModal(emp)}
                          >
                            View
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                className="btn btn-outline-primary"
                                title="Edit"
                                onClick={() => openEditModal(emp)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline-danger"
                                title="Delete"
                                onClick={() => openDeleteModal(emp)}
                              >
                                Delete
                              </button>
                            </>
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

        {!loading && !listError && total > 0 && (
          <div className="card-footer bg-white d-flex flex-wrap align-items-center justify-content-between gap-2">
            <span className="text-muted small">
              Showing {startItem}-{endItem} of {total}
            </span>
            <nav aria-label="Employees pagination">
              <ul className="pagination pagination-sm mb-0">
                <li className={`page-item ${page <= 1 ? "disabled" : ""}`}>
                  <button
                    type="button"
                    className="page-link"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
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
                      onClick={() => setPage(num)}
                    >
                      {num}
                    </button>
                  </li>
                ))}
                <li className={`page-item ${page >= pages ? "disabled" : ""}`}>
                  <button
                    type="button"
                    className="page-link"
                    onClick={() => setPage((p) => Math.min(pages, p + 1))}
                    disabled={page >= pages}
                  >
                    Next
                  </button>
                </li>
              </ul>
            </nav>
          </div>
        )}
      </div>

      {/* Add / Edit Employee Modal */}
      <Modal
        show={showFormModal}
        title={formMode === "create" ? "Add Employee" : "Edit Employee"}
        onClose={closeFormModal}
        size="lg"
        disableClose={saving}
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={closeFormModal}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="employee-form"
              className="btn btn-primary"
              disabled={saving}
            >
              {saving ? (
                <>
                  <span
                    className="spinner-border spinner-border-sm me-2"
                    role="status"
                    aria-hidden="true"
                  />
                  Saving...
                </>
              ) : formMode === "create" ? (
                "Add Employee"
              ) : (
                "Save Changes"
              )}
            </button>
          </>
        }
      >
        {formServerError && (
          <div className="alert alert-danger" role="alert">
            {formServerError}
          </div>
        )}

        <form id="employee-form" onSubmit={handleFormSubmit} noValidate>
          <div className="row g-3">
            <div className="col-md-6">
              <label htmlFor="form-name" className="form-label">
                Name <span className="text-danger">*</span>
              </label>
              <input
                id="form-name"
                type="text"
                className={`form-control ${formErrors.name ? "is-invalid" : ""}`}
                value={formValues.name}
                onChange={(e) => handleFieldChange("name", e.target.value)}
                disabled={saving}
              />
              {formErrors.name && (
                <div className="invalid-feedback">{formErrors.name}</div>
              )}
            </div>

            <div className="col-md-6">
              <label htmlFor="form-email" className="form-label">
                Email <span className="text-danger">*</span>
              </label>
              <input
                id="form-email"
                type="email"
                className={`form-control ${formErrors.email ? "is-invalid" : ""}`}
                value={formValues.email}
                onChange={(e) => handleFieldChange("email", e.target.value)}
                disabled={saving}
              />
              {formErrors.email && (
                <div className="invalid-feedback">{formErrors.email}</div>
              )}
            </div>

            {formMode === "create" && (
              <div className="col-md-6">
                <label htmlFor="form-password" className="form-label">
                  Password <span className="text-danger">*</span>
                </label>
                <input
                  id="form-password"
                  type="password"
                  autoComplete="new-password"
                  className={`form-control ${formErrors.password ? "is-invalid" : ""}`}
                  value={formValues.password}
                  onChange={(e) => handleFieldChange("password", e.target.value)}
                  disabled={saving}
                />
                {formErrors.password && (
                  <div className="invalid-feedback">{formErrors.password}</div>
                )}
              </div>
            )}

            <div className="col-md-6">
              <label htmlFor="form-phone" className="form-label">
                Phone
              </label>
              <input
                id="form-phone"
                type="text"
                className={`form-control ${formErrors.phone ? "is-invalid" : ""}`}
                placeholder="10-digit number"
                value={formValues.phone}
                onChange={(e) => handleFieldChange("phone", e.target.value)}
                disabled={saving}
              />
              {formErrors.phone && (
                <div className="invalid-feedback">{formErrors.phone}</div>
              )}
            </div>

            <div className="col-md-6">
              <label htmlFor="form-department" className="form-label">
                Department <span className="text-danger">*</span>
              </label>
              <select
                id="form-department"
                className={`form-select ${formErrors.department ? "is-invalid" : ""}`}
                value={formValues.department}
                onChange={(e) => handleFieldChange("department", e.target.value)}
                disabled={saving}
              >
                <option value="">Select department</option>
                {departments.map((dept) => (
                  <option key={dept._id} value={dept._id}>
                    {dept.name}
                  </option>
                ))}
              </select>
              {formErrors.department && (
                <div className="invalid-feedback">{formErrors.department}</div>
              )}
            </div>

            <div className="col-md-6">
              <label htmlFor="form-designation" className="form-label">
                Designation <span className="text-danger">*</span>
              </label>
              <input
                id="form-designation"
                type="text"
                className={`form-control ${formErrors.designation ? "is-invalid" : ""}`}
                value={formValues.designation}
                onChange={(e) => handleFieldChange("designation", e.target.value)}
                disabled={saving}
              />
              {formErrors.designation && (
                <div className="invalid-feedback">{formErrors.designation}</div>
              )}
            </div>

            <div className="col-md-6">
              <label htmlFor="form-salary" className="form-label">
                Salary <span className="text-danger">*</span>
              </label>
              <input
                id="form-salary"
                type="number"
                min="0"
                step="any"
                className={`form-control ${formErrors.salary ? "is-invalid" : ""}`}
                value={formValues.salary}
                onChange={(e) => handleFieldChange("salary", e.target.value)}
                disabled={saving}
              />
              {formErrors.salary && (
                <div className="invalid-feedback">{formErrors.salary}</div>
              )}
            </div>

            <div className="col-md-6">
              <label htmlFor="form-joining-date" className="form-label">
                Joining Date
              </label>
              <input
                id="form-joining-date"
                type="date"
                className="form-control"
                value={formValues.joiningDate}
                onChange={(e) => handleFieldChange("joiningDate", e.target.value)}
                disabled={saving}
              />
            </div>

            <div className="col-md-6">
              <label htmlFor="form-role" className="form-label">
                Role
              </label>
              <select
                id="form-role"
                className={`form-select ${formErrors.role ? "is-invalid" : ""}`}
                value={formValues.role}
                onChange={(e) => handleFieldChange("role", e.target.value)}
                disabled={saving}
              >
                {formMode === "edit" && (
                  <option value="">Keep current role</option>
                )}
                <option value="employee">Employee</option>
                <option value="manager">Manager</option>
              </select>
              {formErrors.role && (
                <div className="invalid-feedback">{formErrors.role}</div>
              )}
            </div>

            {formMode === "edit" && (
              <div className="col-md-6">
                <label htmlFor="form-status" className="form-label">
                  Status
                </label>
                <select
                  id="form-status"
                  className="form-select"
                  value={formValues.status}
                  onChange={(e) => handleFieldChange("status", e.target.value)}
                  disabled={saving}
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
            )}
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        show={Boolean(deleteTarget)}
        title="Delete Employee"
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
        <p className="mb-0">
          Delete <strong>{deleteTarget?.name}</strong>? This also removes their login
          account, attendance, leave and payroll records. This cannot be undone.
        </p>
      </Modal>

      {/* View Employee Modal */}
      <Modal
        show={Boolean(viewEmployeeId)}
        title="Employee Details"
        onClose={closeViewModal}
        footer={
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={closeViewModal}
          >
            Close
          </button>
        }
      >
        {viewLoading ? (
          <div className="text-center py-4">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading employee details...</span>
            </div>
          </div>
        ) : viewError ? (
          <div className="alert alert-danger d-flex align-items-center justify-content-between mb-0" role="alert">
            <span>{viewError}</span>
            <button
              type="button"
              className="btn btn-outline-danger btn-sm ms-3"
              onClick={() => fetchEmployeeDetails(viewEmployeeId)}
            >
              Retry
            </button>
          </div>
        ) : viewEmployee ? (
          <div className="row g-3">
            <div className="col-sm-6">
              <div className="small text-muted">Employee ID</div>
              <div className="fw-medium">{viewEmployee.employeeId || "-"}</div>
            </div>
            <div className="col-sm-6">
              <div className="small text-muted">Name</div>
              <div className="fw-medium">{viewEmployee.name || "-"}</div>
            </div>
            <div className="col-sm-6">
              <div className="small text-muted">Email</div>
              <div className="fw-medium">{viewEmployee.email || "-"}</div>
            </div>
            <div className="col-sm-6">
              <div className="small text-muted">Phone</div>
              <div className="fw-medium">{viewEmployee.phone || "-"}</div>
            </div>
            <div className="col-sm-6">
              <div className="small text-muted">Department</div>
              <div className="fw-medium">{viewEmployee.department?.name || "-"}</div>
            </div>
            <div className="col-sm-6">
              <div className="small text-muted">Designation</div>
              <div className="fw-medium">{viewEmployee.designation || "-"}</div>
            </div>
            <div className="col-sm-6">
              <div className="small text-muted">Joining Date</div>
              <div className="fw-medium">{formatDate(viewEmployee.joiningDate)}</div>
            </div>
            <div className="col-sm-6">
              <div className="small text-muted">Status</div>
              <div>
                <span className={`badge ${getStatusBadgeClass(viewEmployee.status)}`}>
                  {viewEmployee.status}
                </span>
              </div>
            </div>
            {hasSalary && (
              <div className="col-sm-6">
                <div className="small text-muted">Salary</div>
                <div className="fw-medium">{formatCurrency(viewEmployee.salary)}</div>
              </div>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export default Employees;
