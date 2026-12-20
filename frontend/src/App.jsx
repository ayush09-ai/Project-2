import { Route, Routes } from "react-router-dom";
import AppLayout from "./components/AppLayout";
import Attendance from "./pages/Attendance";
import Dashboard from "./pages/Dashboard";
import Departments from "./pages/Departments";
import Employees from "./pages/Employees";
import Home from "./pages/Home";
import Leaves from "./pages/Leaves";
import Login from "./pages/Login";
import MyProfile from "./pages/MyProfile";
import NotFound from "./pages/NotFound";
import Notifications from "./pages/Notifications";
import Payroll from "./pages/Payroll";
import Register from "./pages/Register";
import ProtectedRoute from "./routes/ProtectedRoute";

function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/attendance" element={<Attendance />} />
          <Route path="/leaves" element={<Leaves />} />
          <Route path="/payroll" element={<Payroll />} />
          <Route path="/notifications" element={<Notifications />} />

          <Route element={<ProtectedRoute allowedRoles={["admin", "manager"]} />}>
            <Route path="/employees" element={<Employees />} />
            <Route path="/departments" element={<Departments />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={["manager", "employee"]} />}>
            <Route path="/profile" element={<MyProfile />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default App;
