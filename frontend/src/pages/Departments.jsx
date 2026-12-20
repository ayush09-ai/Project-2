import { useCallback, useEffect, useRef, useState } from "react";
import api from "../api/axios";
import Modal from "../components/Modal";
import { useAuth } from "../context/AuthContext";
import {
  getErrorMessage,
  getStatusBadgeClass,
  validateDepartmentForm,
} from "../utils/employeeHelpers";

const EMPTY_FORM = {
  name: "",
  description: "",
  manager: "",
};

function Departments() {
  const { role } = useAuth();
  const isAdmin = role === "admin";

  const isMountedRef = useRef(true);
  const listRequestRef = useRef(0);
  const empRequestRef = useRef(0);
  const mgrRequestRef = useRef(0);
  const successTimerRef = useRef(null);

  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Add / Edit modal state
  const [showFormModal, setShowFormModal] = useState(false);
  const [formMode, setFormMode] = useState("create");
  const [editingDept, setEditingDept] = useState(null);
  const [formValues, setFormValues] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [formServerError, setFormServerError] = useState("");
  const [saving, setSaving] = useState(false);
  const [managerOptions, setManagerOptions] = useState([]);
  const [loadingManagers, setLoadingManagers] = useState(false);

  // View employees modal state
  const [viewDept, setViewDept] = useState(null);
  const [deptEmployees, setDeptEmployees] = useState([]);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewError, setViewError] = useState("");

  // Delete modal state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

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

  const fetchDepartments = useCallback(async () => {
    const reqId = ++listRequestRef.current;
    setLoading(true);
    setListError("");

    try {
      const res = await api.get("/departments");
      if (!isMountedRef.current || reqId !== listRequestRef.current) return;
      setDepartments(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      if (!isMountedRef.current || reqId !== listRequestRef.current) return;
      setListError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current && reqId === listRequestRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);

  const openAddModal = () => {
    setFormMode("create");
    setEditingDept(null);
    setFormValues(EMPTY_FORM);
    setFormErrors({});
    setFormServerError("");
    setManagerOptions([]);
    setShowFormModal(true);
  };

  const openEditModal = async (dept) => {
    setFormMode("edit");
    setEditingDept(dept);
    setFormValues({
      name: dept.name ?? "",
      description: dept.description ?? "",
      manager: dept.manager?._id ?? "",
    });
    setFormErrors({});
    setFormServerError("");
    setManagerOptions([]);
    setShowFormModal(true);

    const reqId = ++mgrRequestRef.current;
    setLoadingManagers(true);
    try {
      const res = await api.get("/employees", {
        params: { department: dept._id, status: "Active", limit: 100 },
      });
      if (!isMountedRef.current || reqId !== mgrRequestRef.current) return;
      const list = Array.isArray(res.data?.employees) ? res.data.employees : [];
      setManagerOptions(list);
    } catch {
      if (!isMountedRef.current || reqId !== mgrRequestRef.current) return;
      setManagerOptions([]);
    } finally {
      if (isMountedRef.current && reqId === mgrRequestRef.current) {
        setLoadingManagers(false);
      }
    }
  };

  const closeFormModal = () => {
    if (saving) return;
    mgrRequestRef.current += 1;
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

    const errors = validateDepartmentForm(formValues);
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setSaving(true);
    try {
      if (formMode === "create") {
        await api.post("/departments", {
          name: formValues.name.trim(),
          description: formValues.description.trim(),
        });
        if (!isMountedRef.current) return;
        setShowFormModal(false);
        await fetchDepartments();
        showSuccess("Department added.");
      } else {
        await api.put(`/departments/${editingDept._id}`, {
          name: formValues.name.trim(),
          description: formValues.description.trim(),
          manager: formValues.manager || null,
        });
        if (!isMountedRef.current) return;
        setShowFormModal(false);
        await fetchDepartments();
        showSuccess("Department updated.");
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

  const fetchDepartmentEmployees = useCallback(async (deptId) => {
    const reqId = ++empRequestRef.current;
    setViewLoading(true);
    setViewError("");
    setDeptEmployees([]);

    try {
      const res = await api.get(`/departments/${deptId}/employees`);
      if (!isMountedRef.current || reqId !== empRequestRef.current) return;
      setDeptEmployees(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      if (!isMountedRef.current || reqId !== empRequestRef.current) return;
      setViewError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current && reqId === empRequestRef.current) {
        setViewLoading(false);
      }
    }
  }, []);

  const openViewModal = (dept) => {
    setViewDept(dept);
    fetchDepartmentEmployees(dept._id);
  };

  const closeViewModal = () => {
    empRequestRef.current += 1;
    setViewDept(null);
    setDeptEmployees([]);
    setViewError("");
    setViewLoading(false);
  };

  const openDeleteModal = (dept) => {
    setDeleteTarget(dept);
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
      await api.delete(`/departments/${deleteTarget._id}`);
      if (!isMountedRef.current) return;
      setDeleteTarget(null);
      await fetchDepartments();
      showSuccess("Department deleted.");
    } catch (error) {
      if (!isMountedRef.current) return;
      setDeleteError(getErrorMessage(error));
    } finally {
      if (isMountedRef.current) {
        setDeleting(false);
      }
    }
  };

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
        <h1 className="h4 mb-0">Departments</h1>
        {isAdmin && (
          <button type="button" className="btn btn-primary" onClick={openAddModal}>
            <i className="bi bi-plus-lg me-1" />
            Add Department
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

      <div className="card shadow-sm">
        <div className="card-body p-0">
          {loading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary" role="status">
                <span className="visually-hidden">Loading departments...</span>
              </div>
            </div>
          ) : listError ? (
            <div className="p-4">
              <div className="alert alert-danger d-flex align-items-center justify-content-between mb-0" role="alert">
                <span>{listError}</span>
                <button
                  type="button"
                  className="btn btn-outline-danger btn-sm ms-3"
                  onClick={fetchDepartments}
                >
                  Retry
                </button>
              </div>
            </div>
          ) : departments.length === 0 ? (
            <div className="text-center text-muted py-5">No departments yet</div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Name</th>
                    <th>Description</th>
                    <th>Manager</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {departments.map((dept) => (
                    <tr key={dept._id}>
                      <td className="fw-medium">{dept.name}</td>
                      <td>{dept.description || "-"}</td>
                      <td>
                        {dept.manager ? (
                          <span>
                            {dept.manager.name}{" "}
                            <span className="text-muted small">
                              ({dept.manager.employeeId})
                            </span>
                          </span>
                        ) : (
                          <span className="text-muted">Not assigned</span>
                        )}
                      </td>
                      <td className="text-end text-nowrap">
                        <div className="btn-group btn-group-sm" role="group">
                          <button
                            type="button"
                            className="btn btn-outline-secondary"
                            onClick={() => openViewModal(dept)}
                          >
                            View employees
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                className="btn btn-outline-primary"
                                onClick={() => openEditModal(dept)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline-danger"
                                onClick={() => openDeleteModal(dept)}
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
      </div>

      {/* Add / Edit Department Modal */}
      <Modal
        show={showFormModal}
        title={formMode === "create" ? "Add Department" : "Edit Department"}
        onClose={closeFormModal}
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
              form="department-form"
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
                "Add Department"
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

        <form id="department-form" onSubmit={handleFormSubmit} noValidate>
          <div className="mb-3">
            <label htmlFor="dept-name" className="form-label">
              Name <span className="text-danger">*</span>
            </label>
            <input
              id="dept-name"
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

          <div className="mb-3">
            <label htmlFor="dept-description" className="form-label">
              Description
            </label>
            <textarea
              id="dept-description"
              className="form-control"
              rows="3"
              value={formValues.description}
              onChange={(e) => handleFieldChange("description", e.target.value)}
              disabled={saving}
            />
          </div>

          {formMode === "edit" && (
            <div className="mb-0">
              <label htmlFor="dept-manager" className="form-label">
                Manager
              </label>
              <select
                id="dept-manager"
                className="form-select"
                value={formValues.manager}
                onChange={(e) => handleFieldChange("manager", e.target.value)}
                disabled={saving || loadingManagers}
              >
                <option value="">Not assigned</option>
                {managerOptions.map((emp) => (
                  <option key={emp._id} value={emp._id}>
                    {emp.name} ({emp.employeeId})
                  </option>
                ))}
              </select>
              <div className="form-text text-muted">
                To give manager access, also set the employee&apos;s role to Manager on the
                Employees page.
              </div>
            </div>
          )}
        </form>
      </Modal>

      {/* View Department Employees Modal */}
      <Modal
        show={Boolean(viewDept)}
        title={viewDept ? `Employees in ${viewDept.name}` : "Department Employees"}
        onClose={closeViewModal}
        size="lg"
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
              <span className="visually-hidden">Loading employees...</span>
            </div>
          </div>
        ) : viewError ? (
          <div className="alert alert-danger d-flex align-items-center justify-content-between mb-0" role="alert">
            <span>{viewError}</span>
            <button
              type="button"
              className="btn btn-outline-danger btn-sm ms-3"
              onClick={() => fetchDepartmentEmployees(viewDept._id)}
            >
              Retry
            </button>
          </div>
        ) : deptEmployees.length === 0 ? (
          <div className="text-center text-muted py-4">
            No employees in this department
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-sm table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Employee ID</th>
                  <th>Name</th>
                  <th>Designation</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {deptEmployees.map((emp) => (
                  <tr key={emp._id}>
                    <td className="text-nowrap">{emp.employeeId}</td>
                    <td className="fw-medium">{emp.name}</td>
                    <td>{emp.designation}</td>
                    <td>
                      <span className={`badge ${getStatusBadgeClass(emp.status)}`}>
                        {emp.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        show={Boolean(deleteTarget)}
        title="Delete Department"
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
          Are you sure you want to delete department <strong>{deleteTarget?.name}</strong>?
        </p>
      </Modal>
    </div>
  );
}

export default Departments;
