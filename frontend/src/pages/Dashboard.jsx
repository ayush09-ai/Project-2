import { useAuth } from "../context/AuthContext";
import { roleBadgeClass } from "../utils/navConfig";

function Dashboard() {
  const { user, role } = useAuth();

  return (
    <div className="card shadow-sm mx-auto" style={{ maxWidth: "520px" }}>
      <div className="card-body p-4 text-center">
        <h1 className="h4 mb-2">Welcome, {user?.name}</h1>
        <p className="text-muted mb-3">{user?.email}</p>
        <div className="mb-3">
          <span className={`badge text-capitalize ${roleBadgeClass(role)}`}>
            {role}
          </span>
        </div>
        <p className="text-muted mb-0">Dashboard coming soon</p>
      </div>
    </div>
  );
}

export default Dashboard;
