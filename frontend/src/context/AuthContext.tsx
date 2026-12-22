import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ROLES } from '../config/roles';
import {
  appendRegisteredLearnerRecords,
  getAllCsvUsers,
} from '../data/csvQueries';
import { MOCK_AUTH_USERS, MOCK_MANAGED_USERS } from '../data/mockUsers';
import { syncFromBackend } from '../data/firstgearStore';
import { ApiError, firstgearApi, getAuthToken, setAuthToken } from '../services/apiClient';
import type {
  AuthContextValue,
  MockUser,
  RegisterAdminInput,
  RegisterLearnerInput,
  Role,
  User,
} from '../types/auth';

const AUTH_STORAGE_KEY = 'firstgear_auth_user';
const MOCK_PASSWORD_HASHES_KEY = 'firstgear_mock_password_hashes_v1';
export const ADMIN_INVITE_CODE = 'FIRSTGEAR-ADMIN-2026';

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

function normalizePhone(phone = ''): string {
  return phone.replace(/\D/g, '');
}

async function hashMockPassword(password: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(`firstgear:${password}`);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `fg_hash_${btoa(password).split('').reverse().join('')}`;
}

function readStoredPasswordHashes(): Record<string, string> {
  try {
    const raw = localStorage.getItem(MOCK_PASSWORD_HASHES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveStoredPasswordHash(userId: string, hash: string): void {
  try {
    const current = readStoredPasswordHashes();
    localStorage.setItem(
      MOCK_PASSWORD_HASHES_KEY,
      JSON.stringify({ ...current, [userId]: hash })
    );
  } catch {
    // Ignore storage errors in mock mode
  }
}

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(() => readStoredUser());
  const [authUsers, setAuthUsers] = useState<MockUser[]>(MOCK_AUTH_USERS);

  useEffect(() => {
    if (user && getAuthToken()) {
      void syncFromBackend(user.role);
    }
  }, [user]);

  const hasAdminAccount = authUsers.some(
    (account) => account.role === ROLES.ADMIN
  );

  /**
   * Authenticates against local mock accounts.
   * Replace this body with an API request when connecting to the backend.
   */
  const login = async (email: string, password: string): Promise<User> => {
    const normalizedEmail = email.trim().toLowerCase();

    // Attempt backend JWT authentication first when API is running
    try {
      const authResult = await firstgearApi.login(normalizedEmail, password);
      const sessionUser: User = {
        id: authResult.user.id,
        name: authResult.user.name,
        email: authResult.user.email,
        phone: authResult.user.phone,
        role: authResult.user.role as Role,
      };
      setAuthToken(authResult.token);
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(sessionUser));
      setUser(sessionUser);
      void syncFromBackend(sessionUser.role);
      return sessionUser;
    } catch (err) {
      // If backend responded with an explicit auth error (401/403), surface it directly
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        throw err;
      }
      // Otherwise (network error / backend not started yet), fall back to local mock auth
    }

    let matched = authUsers.find(
      (account) =>
        account.email.toLowerCase() === normalizedEmail &&
        account.password === password
    );

    // Also allow signing in with registered learners (via hashed credential) or CSV Instructor/Learner demo accounts
    if (!matched) {
      const csvUser = getAllCsvUsers().find(
        (u) =>
          u.email.toLowerCase() === normalizedEmail &&
          (u.role === 'INSTRUCTOR' || u.role === 'LEARNER')
      );
      if (csvUser) {
        const storedHashes = readStoredPasswordHashes();
        const storedHash = storedHashes[csvUser.id];
        const isRegisteredMatch = storedHash
          ? (await hashMockPassword(password)) === storedHash
          : password === 'Password123!';

        if (isRegisteredMatch) {
          matched = {
            id: csvUser.id,
            name: csvUser.name,
            email: csvUser.email,
            phone: csvUser.phone,
            password: '',
            role:
              csvUser.role === 'INSTRUCTOR' ? ROLES.INSTRUCTOR : ROLES.LEARNER,
          };
        }
      }
    }

    if (!matched) {
      throw new Error(
        'Invalid email or password. Please check your credentials.'
      );
    }

    const sessionUser: User = {
      id: matched.id,
      name: matched.name,
      email: matched.email,
      phone: matched.phone,
      role: matched.role,
    };

    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(sessionUser));
    setUser(sessionUser);
    return sessionUser;
  };

  const demoLogin = async (role: Role): Promise<User> => {
    const authResult = await firstgearApi.demoLogin(role);
    const sessionUser: User = {
      id: authResult.user.id,
      name: authResult.user.name,
      email: authResult.user.email,
      phone: authResult.user.phone,
      role: authResult.user.role as Role,
    };
    setAuthToken(authResult.token);
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(sessionUser));
    setUser(sessionUser);
    void syncFromBackend(sessionUser.role);
    return sessionUser;
  };

  /**
   * Simulates Admin registration during initial setup or via an authorized invitation.
   * Real persistence and security enforcement require backend integration.
   */
  const registerAdmin = async (input: RegisterAdminInput): Promise<User> => {
    const isAuthorizedInvite =
      input.inviteCode?.trim() === ADMIN_INVITE_CODE;

    if (hasAdminAccount && !isAuthorizedInvite) {
      throw new Error(
        'An Admin account already exists. Unrestricted Admin registration is disabled; an authorized invitation is required.'
      );
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    const phoneDigits = normalizePhone(input.phone);

    const duplicateEmail =
      authUsers.some((u) => u.email.toLowerCase() === normalizedEmail) ||
      MOCK_MANAGED_USERS.some((u) => u.email.toLowerCase() === normalizedEmail);

    if (duplicateEmail) {
      throw new Error('An account with this email address already exists.');
    }

    const duplicatePhone =
      authUsers.some((u) => normalizePhone(u.phone) === phoneDigits) ||
      MOCK_MANAGED_USERS.some((u) => normalizePhone(u.phone) === phoneDigits);

    if (duplicatePhone) {
      throw new Error('An account with this phone number already exists.');
    }

    const newAdmin: MockUser = {
      id: `usr-admin-${Date.now()}`,
      name: input.name.trim(),
      email: input.email.trim(),
      phone: input.phone.trim(),
      password: input.password,
      role: ROLES.ADMIN,
    };

    setAuthUsers((prev) => [...prev, newAdmin]);

    return {
      id: newAdmin.id,
      name: newAdmin.name,
      email: newAdmin.email,
      phone: newAdmin.phone,
      role: newAdmin.role,
    };
  };

  /**
   * Public Learner Registration (mock frontend-only state + localStorage).
   * Always assigns the Learner role and stores only a SHA-256 digest for mock login.
   */
  const registerLearner = async (
    input: RegisterLearnerInput
  ): Promise<User> => {
    const normalizedEmail = input.email.trim().toLowerCase();
    const phoneDigits = normalizePhone(input.phone);
    const allCsvUsers = getAllCsvUsers();

    const duplicateEmail =
      authUsers.some((u) => u.email.toLowerCase() === normalizedEmail) ||
      MOCK_MANAGED_USERS.some(
        (u) => u.email.toLowerCase() === normalizedEmail
      ) ||
      allCsvUsers.some((u) => u.email.toLowerCase() === normalizedEmail);

    if (duplicateEmail) {
      throw new Error('An account with this email address already exists.');
    }

    const duplicatePhone =
      authUsers.some((u) => normalizePhone(u.phone) === phoneDigits) ||
      MOCK_MANAGED_USERS.some(
        (u) => normalizePhone(u.phone) === phoneDigits
      ) ||
      allCsvUsers.some((u) => normalizePhone(u.phone) === phoneDigits);

    if (duplicatePhone) {
      throw new Error('An account with this phone number already exists.');
    }

    const userId = `usr-lrn-${Date.now()}`;
    const learnerId = `lrn-${Date.now()}`;
    const passwordHash = await hashMockPassword(input.password);

    saveStoredPasswordHash(userId, passwordHash);

    appendRegisteredLearnerRecords(
      {
        id: userId,
        name: input.name.trim(),
        email: input.email.trim(),
        role: ROLES.LEARNER === 'learner' ? 'LEARNER' : 'LEARNER',
        phone: input.phone.trim(),
      },
      {
        id: learnerId,
        user_id: userId,
        dob: input.dob,
        address: input.address.trim(),
        guardian_name: input.guardian_name?.trim() || '',
        guardian_phone: input.guardian_phone?.trim() || '',
      }
    );

    return {
      id: userId,
      name: input.name.trim(),
      email: input.email.trim(),
      phone: input.phone.trim(),
      role: ROLES.LEARNER,
    };
  };

  const updateSelfProfile = (values: {
    name: string;
    email: string;
    phone: string;
  }) => {
    if (!user) return;
    const updatedUser: User = {
      ...user,
      name: values.name.trim() || user.name,
      email: values.email.trim() || user.email,
      phone: values.phone.trim(),
    };
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updatedUser));
    setUser(updatedUser);
    setAuthUsers((prev) =>
      prev.map((item) =>
        item.id === user.id
          ? {
            ...item,
            name: updatedUser.name,
            email: updatedUser.email,
            phone: updatedUser.phone,
          }
          : item
      )
    );
  };

  const changeSelfPassword = (currentPassword: string, newPassword: string) => {
    if (!user) return;
    const currentRecord = authUsers.find((u) => u.id === user.id);
    if (currentRecord && currentRecord.password !== currentPassword) {
      throw new Error('Current password is incorrect.');
    }
    setAuthUsers((prev) =>
      prev.map((item) =>
        item.id === user.id ? { ...item, password: newPassword } : item
      )
    );
  };

  const logout = () => {
    setAuthToken(null);
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        hasAdminAccount,
        login,
        demoLogin,
        logout,
        registerAdmin,
        registerLearner,
        updateSelfProfile,
        changeSelfPassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
