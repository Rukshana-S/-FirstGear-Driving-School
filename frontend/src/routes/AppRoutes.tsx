import type { ReactElement, ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import MainLayout from '../components/layout/MainLayout';
import { hasPermission } from '../config/permissions';
import { NAVIGATION_BY_ROLE, getNavigationForRole } from '../config/navigation';
import { ROLE_META, ROLES } from '../config/roles';
import { useAuth } from '../context/AuthContext';
import AdminRegister from '../pages/AdminRegister';
import Attendance from '../pages/Attendance';
import Bookings from '../pages/Bookings';
import Courses from '../pages/Courses';
import Dashboard from '../pages/Dashboard';
import DriverReadiness from '../pages/DriverReadiness';
import FirstGearIntelligence from '../pages/FirstGearIntelligence';
import Home from '../pages/Home';
import Instructors from '../pages/Instructors';
import LearnerAssignment from '../pages/LearnerAssignment';
import LearnerRegister from '../pages/LearnerRegister';
import Learners from '../pages/Learners';
import LeaveManagement from '../pages/LeaveManagement';
import Login from '../pages/Login';
import ModulePlaceholder from '../pages/ModulePlaceholder';
import NotFound from '../pages/NotFound';
import Payments from '../pages/Payments';
import Settings from '../pages/Settings';
import SetupPassword from '../pages/SetupPassword';
import FleetDocuments from '../pages/fleet/FleetDocuments';
import FleetMaintenance from '../pages/fleet/FleetMaintenance';
import FleetOverview from '../pages/fleet/FleetOverview';
import InstructorAttendance from '../pages/instructor/InstructorAttendance';
import InstructorBookings from '../pages/instructor/InstructorBookings';
import InstructorLearners from '../pages/instructor/InstructorLearners';
import InstructorLessonRecords from '../pages/instructor/InstructorLessonRecords';
import InstructorProfile from '../pages/instructor/InstructorProfile';
import LearnerBookings from '../pages/learner/LearnerBookings';
import LearnerCourses from '../pages/learner/LearnerCourses';
import LearnerPayments from '../pages/learner/LearnerPayments';
import LearnerProfile from '../pages/learner/LearnerProfile';
import LearnerProgress from '../pages/learner/LearnerProgress';
import type { Role } from '../types/auth';

const ALL_MODULE_PATHS: string[] = Array.from(
  new Set([
    ...Object.values(NAVIGATION_BY_ROLE)
      .flat()
      .flatMap((item) =>
        item.children ? [item.path, ...item.children.map((c) => c.path)] : [item.path]
      ),
    '/vehicles',
  ])
);

function renderPageForPath(path: string, role?: Role): ReactElement {
  if (path === '/dashboard') {
    return <Dashboard />;
  }

  if (role === ROLES.ADMIN || role === ROLES.STAFF) {
    switch (path) {
      case '/learners':
        return <Learners />;
      case '/learner-assignment':
        return hasPermission(role, 'learners:assign_instructor') ? (
          <LearnerAssignment />
        ) : (
          <Navigate to="/dashboard" replace />
        );
      case '/instructors':
        return <Instructors />;
      case '/courses':
        return <Courses />;
      case '/bookings':
        return <Bookings />;
      case '/attendance':
        return hasPermission(role, 'attendance:view') ? (
          <Attendance />
        ) : (
          <Navigate to="/dashboard" replace />
        );
      case '/leave-management':
        return hasPermission(role, 'leave:manage') ? (
          <LeaveManagement />
        ) : (
          <Navigate to="/dashboard" replace />
        );
      case '/my-leave-requests':
        return hasPermission(role, 'leave:staff_self') ? (
          <LeaveManagement />
        ) : (
          <Navigate to="/dashboard" replace />
        );
      case '/vehicles':
      case '/fleet/overview':
        return hasPermission(role, 'vehicles:manage') ? (
          <FleetOverview />
        ) : (
          <Navigate to="/dashboard" replace />
        );
      case '/fleet/maintenance':
        return hasPermission(role, 'vehicles:manage') ? (
          <FleetMaintenance />
        ) : (
          <Navigate to="/dashboard" replace />
        );
      case '/fleet/documents':
        return hasPermission(role, 'vehicles:manage') ? (
          <FleetDocuments />
        ) : (
          <Navigate to="/dashboard" replace />
        );
      case '/payments':
        return <Payments />;
      case '/driver-readiness':
        return <DriverReadiness />;
      case '/intelligence':
        return hasPermission(role, 'analytics:view_all') ? (
          <FirstGearIntelligence />
        ) : (
          <Navigate to="/dashboard" replace />
        );
      case '/settings':
        return <Settings />;
      default:
        return <ModulePlaceholder />;
    }
  }

  if (role === ROLES.INSTRUCTOR) {
    switch (path) {
      case '/my-bookings':
        return <InstructorBookings />;
      case '/my-learners':
        return <InstructorLearners />;
      case '/lesson-records':
        return <InstructorLessonRecords />;
      case '/my-attendance':
        return <InstructorAttendance />;
      case '/leave-management':
        return <LeaveManagement />;
      case '/driver-readiness':
        return <DriverReadiness />;
      case '/intelligence':
        return hasPermission(role, 'analytics:view_self') ? (
          <FirstGearIntelligence />
        ) : (
          <Navigate to="/dashboard" replace />
        );
      case '/my-profile':
        return <InstructorProfile />;
      default:
        return <ModulePlaceholder />;
    }
  }

  if (role === ROLES.LEARNER) {
    switch (path) {
      case '/my-courses':
        return <LearnerCourses />;
      case '/my-bookings':
        return <LearnerBookings />;
      case '/my-progress':
        return <LearnerProgress />;
      case '/payments':
        return <LearnerPayments />;
      case '/driver-readiness':
        return <DriverReadiness />;
      case '/my-absence-requests':
        return <LeaveManagement />;
      case '/my-profile':
        return <LearnerProfile />;
      default:
        return <ModulePlaceholder />;
    }
  }

  return <ModulePlaceholder />;
}

interface RouteGuardProps {
  children: ReactNode;
}

function ProtectedRoute({ children }: RouteGuardProps) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function PublicOnlyRoute({ children }: RouteGuardProps) {
  const { isAuthenticated, user } = useAuth();
  if (isAuthenticated && user) {
    const landingPath = ROLE_META[user.role]?.defaultPath || '/dashboard';
    return <Navigate to={landingPath} replace />;
  }
  return <>{children}</>;
}

export default function AppRoutes() {
  const { user } = useAuth();
  const allowedPaths = new Set(
    getNavigationForRole(user?.role).flatMap((item) =>
      item.children
        ? [item.path, ...item.children.map((c) => c.path)]
        : [item.path]
    )
  );
  const landingPath = (user && ROLE_META[user.role]?.defaultPath) || '/dashboard';

  return (
    <Routes>
      <Route
        path="/"
        element={
          <PublicOnlyRoute>
            <Home />
          </PublicOnlyRoute>
        }
      />

      <Route path="/home" element={<Home />} />

      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <Login />
          </PublicOnlyRoute>
        }
      />

      <Route path="/setup-password" element={<SetupPassword />} />

      <Route
        path="/register"
        element={
          <ProtectedRoute>
            {hasPermission(user?.role, 'learners:manage') ? (
              <LearnerRegister />
            ) : (
              <Navigate to={landingPath} replace />
            )}
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin-register"
        element={
          <PublicOnlyRoute>
            <AdminRegister />
          </PublicOnlyRoute>
        }
      />

      <Route
        element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }
      >
        {ALL_MODULE_PATHS.map((path) => (
          <Route
            key={path}
            path={path}
            element={
              allowedPaths.has(path) ? (
                renderPageForPath(path, user?.role)
              ) : (
                <Navigate to={landingPath} replace />
              )
            }
          />
        ))}

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
