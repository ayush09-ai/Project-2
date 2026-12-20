import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Offcanvas } from "bootstrap";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { getNavItemsForRole, roleBadgeClass } from "../utils/navConfig";

function AppLayout() {
  const { user, role, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);

  const items = getNavItemsForRole(role);

  useEffect(() => {
    let isMounted = true;

    const fetchUnreadCount = async () => {
      try {
        const res = await api.get("/notifications/unread-count");
        if (isMounted && typeof res.data?.unreadCount === "number") {
          setUnreadCount(res.data.unreadCount);
        }
      } catch {
        // Ignore errors silently
      }
    };

    fetchUnreadCount();
    const intervalId = setInterval(fetchUnreadCount, 60000);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const handleNavClick = () => {
    const sidebarEl = document.getElementById("sidebarMenu");
    if (sidebarEl) {
      Offcanvas.getInstance(sidebarEl)?.hide();
    }
  };

  const badgeText = unreadCount > 99 ? "99+" : unreadCount;

  return (
    <div className="min-vh-100 d-flex flex-column">
      <nav className="navbar navbar-dark bg-dark sticky-top px-3">
        <div className="d-flex align-items-center gap-2">
          <button
            className="btn btn-outline-light btn-sm d-lg-none"
            type="button"
            data-bs-toggle="offcanvas"
            data-bs-target="#sidebarMenu"
            aria-controls="sidebarMenu"
            aria-label="Toggle navigation"
          >
            <i className="bi bi-list fs-5" />
          </button>
          <Link to="/dashboard" className="navbar-brand mb-0 fw-semibold">
            HRMS
          </Link>
        </div>

        <div className="d-flex align-items-center gap-3">
          <Link
            to="/notifications"
            className="text-light text-decoration-none position-relative"
            aria-label="Notifications"
          >
            <i className="bi bi-bell fs-5" />
            {unreadCount > 0 && (
              <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger">
                {badgeText}
                <span className="visually-hidden">unread notifications</span>
              </span>
            )}
          </Link>

          <div className="d-none d-sm-flex align-items-center gap-2 text-light">
            <span className="small">{user?.name}</span>
            <span className={`badge text-capitalize ${roleBadgeClass(role)}`}>
              {role}
            </span>
          </div>

          <button
            type="button"
            className="btn btn-outline-light btn-sm"
            onClick={handleLogout}
          >
            Logout
          </button>
        </div>
      </nav>

      <div className="d-flex flex-grow-1">
        <aside
          className="offcanvas-lg offcanvas-start bg-white border-end flex-shrink-0"
          tabIndex="-1"
          id="sidebarMenu"
          aria-labelledby="sidebarMenuLabel"
          style={{ width: "240px" }}
        >
          <div className="offcanvas-header border-bottom">
            <h5 className="offcanvas-title" id="sidebarMenuLabel">
              HRMS
            </h5>
            <button
              type="button"
              className="btn-close"
              data-bs-dismiss="offcanvas"
              data-bs-target="#sidebarMenu"
              aria-label="Close"
            />
          </div>

          <div className="offcanvas-body d-flex flex-column p-3">
            <div className="d-sm-none pb-3 mb-3 border-bottom d-flex align-items-center justify-content-between gap-2">
              <span className="small fw-medium text-truncate">{user?.name}</span>
              <span className={`badge text-capitalize ${roleBadgeClass(role)}`}>
                {role}
              </span>
            </div>

            <nav className="nav nav-pills flex-column gap-1 w-100">
              {items.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={handleNavClick}
                  className={({ isActive }) =>
                    `nav-link d-flex align-items-center gap-2 ${
                      isActive ? "active" : "text-dark"
                    }`
                  }
                >
                  <i className={"bi " + item.icon} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
          </div>
        </aside>

        <main className="flex-grow-1 p-3 p-md-4" style={{ minWidth: 0 }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default AppLayout;
