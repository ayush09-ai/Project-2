import { Link } from "react-router-dom";

function Forbidden() {
  return (
    <div className="card shadow-sm mx-auto" style={{ maxWidth: "520px" }}>
      <div className="card-body p-4 text-center">
        <h1 className="h4 mb-2">403 - Access denied</h1>
        <p className="text-muted mb-4">
          You do not have permission to view this page.
        </p>
        <Link to="/dashboard" className="btn btn-primary">
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}

export default Forbidden;
