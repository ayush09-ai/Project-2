import { useCallback, useEffect, useRef, useState } from "react";
import api from "../api/axios";

function ApiStatus() {
  const [status, setStatus] = useState("loading");
  const [dbStatus, setDbStatus] = useState("");
  const requestIdRef = useRef(0);

  const checkHealth = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setStatus("loading");
    setDbStatus("");

    try {
      const response = await api.get("/health");
      if (requestId !== requestIdRef.current) return;
      setDbStatus(response.data?.db ?? "unknown");
      setStatus("connected");
    } catch {
      if (requestId !== requestIdRef.current) return;
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    checkHealth();
    return () => {
      requestIdRef.current += 1;
    };
  }, [checkHealth]);

  return (
    <div className="card shadow-sm mx-auto" style={{ maxWidth: "420px" }}>
      <div className="card-body text-center py-4">
        <h2 className="h6 text-muted text-uppercase mb-3">API Status</h2>

        {status === "loading" && (
          <div className="d-flex align-items-center justify-content-center gap-2">
            <div className="spinner-border spinner-border-sm text-primary" role="status">
              <span className="visually-hidden">Checking backend status...</span>
            </div>
            <span className="text-muted">Checking backend...</span>
          </div>
        )}

        {status === "connected" && (
          <div>
            <span className="badge bg-success fs-6 mb-2">Backend connected</span>
            <p className="mb-0 text-muted small">
              Database status: <strong>{dbStatus}</strong>
            </p>
          </div>
        )}

        {status === "error" && (
          <div>
            <div className="mb-3">
              <span className="badge bg-danger fs-6">Backend not reachable</span>
            </div>
            <button
              type="button"
              className="btn btn-outline-primary btn-sm"
              onClick={checkHealth}
            >
              Retry
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default ApiStatus;
