import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
} from 'lucide-react';
import BrandLogo from '../components/common/BrandLogo';
import { ROLE_META, ROLES } from '../config/roles';
import { useAuth } from '../context/AuthContext';
import type { Role } from '../types/auth';

const DEMO_ROLES: Role[] = [
  ROLES.ADMIN,
  ROLES.STAFF,
  ROLES.INSTRUCTOR,
  ROLES.LEARNER,
];

interface FieldErrors {
  email?: string;
  password?: string;
}

export default function Login() {
  const { login, demoLogin } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState<Role | null>(null);

  const validate = (): boolean => {
    const nextErrors: FieldErrors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      nextErrors.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    if (!password) {
      nextErrors.password = 'Password is required.';
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');

    if (!validate()) return;

    setIsSubmitting(true);
    try {
      const signedInUser = await login(email, password);
      const landingPath = ROLE_META[signedInUser.role]?.defaultPath || '/dashboard';
      navigate(landingPath, { replace: true });
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to sign in. Please try again.';
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoLogin = async (role: Role) => {
    if (isSubmitting || demoLoadingRole !== null) return;
    setError('');
    setFieldErrors({});
    setDemoLoadingRole(role);
    try {
      const signedInUser = await demoLogin(role);
      const landingPath =
        ROLE_META[signedInUser.role]?.defaultPath || '/dashboard';
      navigate(landingPath, { replace: true });
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to sign in with demo account. Please ensure the backend server is running.';
      setError(message);
    } finally {
      setDemoLoadingRole(null);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#2D3A47] lg:flex-row">
      {/* Left Section (~56%): Vanilla Cream panel with sweeping S-curve matching reference */}
      <div className="relative flex flex-col justify-between bg-[#FFF7E6] px-6 py-6 sm:px-10 sm:py-8 lg:w-[56%] lg:px-12 lg:py-9">
        {/* Sweeping S-curve boundary transitioning into Midnight Lagoon */}
        <svg
          viewBox="0 0 180 900"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 -right-px hidden h-full w-32 lg:block"
        >
          {/* Soft Blush Petal under-wave */}
          <path
            d="M180 0V900H14C128 690 -18 460 72 225C108 130 78 52 14 0H180Z"
            fill="#F7C8D3"
            fillOpacity="0.55"
          />
          {/* Main Midnight Lagoon sweeping S-curve */}
          <path
            d="M180 0V900H32C142 695 2 465 92 230C126 135 94 54 32 0H180Z"
            fill="#2D3A47"
          />
        </svg>

        {/* Top Branding */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <Link to="/" aria-label="FirstGear Home">
            <BrandLogo size="lg" />
          </Link>
        </div>

        {/* Center Driving Illustration */}
        <div className="relative z-10 my-2 flex flex-1 flex-col items-center justify-center lg:pr-10">
          <img
            src="/images/login-hero.png"
            alt="FirstGear Driving School"
            className="w-full max-w-[620px] xl:max-w-[680px] object-contain drop-shadow-sm"
          />
        </div>
      </div>

      {/* Right Section (~44%): Midnight Lagoon Login Panel */}
      <div className="relative flex flex-1 flex-col justify-center bg-[#2D3A47] px-6 py-10 sm:px-10 lg:w-[44%] lg:px-12">
        <div className="mb-6 flex justify-end lg:mb-0 lg:absolute lg:right-12 lg:top-8">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E4DCCB] bg-white px-4 py-2 text-xs font-semibold text-[#2D3A47] hover:bg-[#F7C8D3]/35 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </Link>
        </div>
        <div className="mx-auto w-full max-w-[380px]">
          <h1 className="text-3xl font-bold tracking-tight text-white">
            Welcome Back
          </h1>
          <p className="mt-1.5 text-sm text-[#FFF7E6]/90">
            Your driving journey continues here.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-[#FFF7E6]"
              >
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#374151]" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) {
                      setFieldErrors((prev) => ({ ...prev, email: '' }));
                    }
                  }}
                  placeholder="Enter your email"
                  className={`block w-full rounded-full border bg-white py-2.5 pl-11 pr-4 text-[15px] text-[#2D3A47] placeholder:text-[#4B5563] focus:outline-none focus:ring-2 transition-colors ${fieldErrors.email
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/25'
                    : 'border-white/20 focus:border-[#F7C8D3] focus:ring-[#F7C8D3]/30'
                    }`}
                />
              </div>
              {fieldErrors.email && (
                <p className="mt-1.5 text-xs font-medium text-[#F7C8D3]">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-[#FFF7E6]"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#374151]" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: '' }));
                    }
                  }}
                  placeholder="Enter your password"
                  className={`block w-full rounded-full border bg-white py-2.5 pl-11 pr-11 text-[15px] text-[#2D3A47] placeholder:text-[#4B5563] focus:outline-none focus:ring-2 transition-colors ${fieldErrors.password
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/25'
                    : 'border-white/20 focus:border-[#F7C8D3] focus:ring-[#F7C8D3]/30'
                    }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#374151] hover:text-[#2D3A47] transition-colors cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="mt-1.5 text-xs font-medium text-[#F7C8D3]">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting || demoLoadingRole !== null}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[#B46A72] px-5 py-3 text-sm font-semibold text-white hover:bg-[#9C565E] focus:outline-none focus:ring-2 focus:ring-[#F7C8D3]/40 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <span>{isSubmitting ? 'Signing in...' : 'Sign In'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* One-click Demo Accounts */}
          <div className="mt-6 rounded-2xl border border-white/15 bg-white/10 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#FFF7E6]/90">
              {demoLoadingRole
                ? `Signing in as ${ROLE_META[demoLoadingRole]?.label}...`
                : 'Demo Accounts (One-Click Sign In)'}
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {DEMO_ROLES.map((role) => {
                const meta = ROLE_META[role];
                const isThisLoading = demoLoadingRole === role;
                const isBusy = isSubmitting || demoLoadingRole !== null;
                return (
                  <button
                    key={role}
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDemoLogin(role)}
                    className="flex items-center justify-between rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-left text-xs text-white hover:bg-[#FFF7E6] hover:text-[#2D3A47] disabled:cursor-not-allowed disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <span className="font-semibold">{meta?.label}</span>
                    <span className="text-[11px] opacity-85">
                      {isThisLoading ? 'Signing in...' : 'Sign in'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
