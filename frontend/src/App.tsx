import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";

import { Layout } from "./components/Layout";
import { AdminMenu, AdminOverview, AdminUsers } from "./pages/Admin";
import { Empty, Loading } from "./components/ui";
import { useAuth, useUser } from "./lib/auth";
import { Dashboard } from "./pages/Dashboard";
import { LogMeal } from "./pages/LogMeal";
import { Login } from "./pages/Login";
import { MealDetail, Meals } from "./pages/Meals";
import { Menu } from "./pages/Menu";
import { Profile } from "./pages/Profile";
import { Signup } from "./pages/Signup";
import { Suggestions } from "./pages/Suggestions";
import { Water } from "./pages/Water";

function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="center-screen"><Loading /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Layout />;
}

function GuestOnly({ children }: { children: JSX.Element }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="center-screen"><Loading /></div>;
  return user ? <Navigate to="/" replace /> : children;
}

/** Only admin accounts may open admin pages; everyone else goes home.
 *  (The API refuses non-admins too: this just keeps them off a broken page.) */
function AdminOnly({ children }: { children: JSX.Element }) {
  const user = useUser();
  return user.is_admin ? children : <Navigate to="/" replace />;
}

/** Personal tracking pages are for regular users; admins go to their overview. */
function UserOnly({ children }: { children: JSX.Element }) {
  const user = useUser();
  return user.is_admin ? <Navigate to="/" replace /> : children;
}

/** Home is the admin overview for admins and the Today dashboard for users. */
function Home() {
  const user = useUser();
  return user.is_admin ? <AdminOverview /> : <Dashboard />;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
      <Route path="/signup" element={<GuestOnly><Signup /></GuestOnly>} />
      <Route element={<RequireAuth />}>
        <Route index element={<Home />} />
        <Route path="log" element={<UserOnly><LogMeal /></UserOnly>} />
        <Route path="meals" element={<UserOnly><Meals /></UserOnly>} />
        <Route path="meals/:id" element={<UserOnly><MealDetail /></UserOnly>} />
        <Route path="menu" element={<UserOnly><Menu /></UserOnly>} />
        <Route path="water" element={<UserOnly><Water /></UserOnly>} />
        <Route path="suggestions" element={<UserOnly><Suggestions /></UserOnly>} />
        <Route path="profile" element={<Profile />} />
        <Route path="admin" element={<Navigate to="/" replace />} />
        <Route path="admin/users" element={<AdminOnly><AdminUsers /></AdminOnly>} />
        <Route path="admin/menu" element={<AdminOnly><AdminMenu /></AdminOnly>} />
        <Route
          path="*"
          element={
            <Empty icon="search">
              <p>Page not found.</p>
              <Link to="/" className="link">Go home</Link>
            </Empty>
          }
        />
      </Route>
    </Routes>
  );
}
