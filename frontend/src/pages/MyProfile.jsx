import { useCallback, useEffect, useRef, useState } from "react";
import api from "../api/axios";
import {
  formatCurrency,
  formatDate,
  getErrorMessage,
  getStatusBadgeClass,
} from "../utils/employeeHelpers";

function MyProfile() {
  const isMountedRef = useRef(true);
  const requestIdRef = useRef(0);

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const fetchProfile = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setNotFound(false);
    setError("");

    try {
      const res = await api.get("/employees/me");
      if (!isMountedRef.current || reqId !== requestIdRef.current) return;
      setProfile(res.data);
    } catch (err) {
      if (!isMountedRef.current || reqId !== requestIdRef.current) return;
      if (err?.response?.status === 404) {
        setNotFound(true);
      } else {
        setError(getErrorMessage(err));
      }
    } finally {
      if (isMountedRef.current && reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  if (loading) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Loading profile...</span>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="alert alert-info" role="alert">
        No employee profile for this account.
      </div>
    );
  }

  if (error) {
    return (
      <div className="alert alert-danger d-flex align-items-center justify-content-between" role="alert">
        <span>{error}</span>
        <button
          type="button"
          className="btn btn-outline-danger btn-sm ms-3"
          onClick={fetchProfile}
        >
          Retry
        </button>
      </div>
    );
  }

  const initial = (profile?.name || "?").trim().charAt(0).toUpperCase();

  return (
    <div className="card shadow-sm mx-auto" style={{ maxWidth: "680px" }}>
      <div className="card-body p-4">
        <div className="d-flex flex-wrap align-items-center gap-3 pb-4 mb-4 border-bottom">
          <div
            className="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-semibold fs-3 flex-shrink-0"
            style={{ width: "64px", height: "64px" }}
            aria-hidden="true"
          >
            {initial}
          </div>
          <div className="flex-grow-1">
            <h1 className="h4 mb-1">{profile?.name}</h1>
            <div className="text-muted small mb-1">{profile?.employeeId}</div>
            <span className={`badge ${getStatusBadgeClass(profile?.status)}`}>
              {profile?.status}
            </span>
          </div>
        </div>

        <dl className="row mb-0">
          <dt className="col-sm-4 text-muted fw-normal mb-2">Email</dt>
          <dd className="col-sm-8 mb-2">{profile?.email || "-"}</dd>

          <dt className="col-sm-4 text-muted fw-normal mb-2">Phone</dt>
          <dd className="col-sm-8 mb-2">{profile?.phone || "-"}</dd>

          <dt className="col-sm-4 text-muted fw-normal mb-2">Department</dt>
          <dd className="col-sm-8 mb-2">{profile?.department?.name || "-"}</dd>

          <dt className="col-sm-4 text-muted fw-normal mb-2">Designation</dt>
          <dd className="col-sm-8 mb-2">{profile?.designation || "-"}</dd>

          <dt className="col-sm-4 text-muted fw-normal mb-2">Joining Date</dt>
          <dd className="col-sm-8 mb-2">{formatDate(profile?.joiningDate)}</dd>

          <dt className="col-sm-4 text-muted fw-normal mb-0">Salary</dt>
          <dd className="col-sm-8 mb-0">{formatCurrency(profile?.salary)}</dd>
        </dl>
      </div>
    </div>
  );
}

export default MyProfile;
