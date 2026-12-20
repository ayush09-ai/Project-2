import { Link } from "react-router-dom";

function NotFound() {
  return (
    <div className="container py-5 text-center">
      <h1 className="h3 mb-3">404 - Page not found</h1>
      <Link to="/" className="btn btn-outline-primary">
        Back to Home
      </Link>
    </div>
  );
}

export default NotFound;
