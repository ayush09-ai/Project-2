import { Link, Navigate } from "react-router-dom";
import ApiStatus from "../components/ApiStatus";
import { useAuth } from "../context/AuthContext";

function Home() {
  const { isAuthenticated, loading } = useAuth();

  if (!loading && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="container py-5">
      <div className="text-center mx-auto" style={{ maxWidth: "680px" }}>
        <h1 className="display-6 fw-semibold mb-3">
          HRMS - Human Resource Management System
        </h1>
        <p className="lead text-muted mb-4">
          Manage employees, attendance, leave requests, and payroll in one place.
        </p>

        <div className="mb-4">
          <ApiStatus />
        </div>

        <Link to="/login" className="btn btn-primary px-4">
          Go to Login
        </Link>
      </div>
    </div>
  );
}

export default Home;
