export const navItems = [
  {
    label: "Dashboard",
    path: "/dashboard",
    icon: "bi-speedometer2",
    roles: ["admin", "manager", "employee"],
  },
  {
    label: "Employees",
    path: "/employees",
    icon: "bi-people",
    roles: ["admin", "manager"],
  },
  {
    label: "Departments",
    path: "/departments",
    icon: "bi-diagram-3",
    roles: ["admin", "manager"],
  },
  {
    label: "My Profile",
    path: "/profile",
    icon: "bi-person-badge",
    roles: ["manager", "employee"],
  },
  {
    label: "Attendance",
    path: "/attendance",
    icon: "bi-calendar-check",
    roles: ["admin", "manager", "employee"],
  },
  {
    label: "Leaves",
    path: "/leaves",
    icon: "bi-calendar-x",
    roles: ["admin", "manager", "employee"],
  },
  {
    label: "Payroll",
    path: "/payroll",
    icon: "bi-cash-stack",
    roles: ["admin", "manager", "employee"],
  },
  {
    label: "Notifications",
    path: "/notifications",
    icon: "bi-bell",
    roles: ["admin", "manager", "employee"],
  },
];

export const getNavItemsForRole = (role) => {
  if (!role) return [];
  return navItems.filter((item) => item.roles.includes(role));
};

export const roleBadgeClass = (role) => {
  switch (role) {
    case "admin":
      return "bg-danger";
    case "manager":
      return "bg-warning text-dark";
    case "employee":
      return "bg-success";
    default:
      return "bg-secondary";
  }
};
