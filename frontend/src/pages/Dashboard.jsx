import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function Dashboard() {
  const { user, role, loading, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div className="min-vh-100 d-flex align-items-center justify-content-center">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Loading...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="container py-5">
      <div className="card shadow-sm mx-auto" style={{ maxWidth: "520px" }}>
        <div className="card-body p-4 text-center">
          <h1 className="h4 mb-2">Welcome, {user.name}</h1>
          <p className="text-muted mb-3">{user.email}</p>
          <div className="mb-3">
            <span className="badge bg-primary text-capitalize">{role}</span>
          </div>
          <p className="text-muted mb-4">Dashboard coming soon</p>
          <button type="button" className="btn btn-outline-danger" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
