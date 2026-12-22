const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') ||
  'http://localhost:5000/api';

const TOKEN_STORAGE_KEY = 'firstgear_auth_token_v1';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});

  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const payload = (await response.json().catch(() => ({}))) as {
    success?: boolean;
    message?: string;
    details?: unknown;
    data?: T;
  };

  if (!response.ok) {
    throw new ApiError(
      response.status,
      payload.message || `Request failed with status ${response.status}`,
      payload.details
    );
  }

  return (payload.data !== undefined ? payload.data : payload) as T;
}

export const firstgearApi = {
  baseUrl: API_BASE_URL,
  health: () =>
    apiRequest<{ success: boolean; api: string; database: string; environment: string }>(
      '/health'
    ),
  login: (email: string, password: string) =>
    apiRequest<{ token: string; user: { id: string; name: string; email: string; phone?: string; role: string } }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) }
    ),
  demoLogin: (role: 'admin' | 'staff' | 'instructor' | 'learner') =>
    apiRequest<{ token: string; user: { id: string; name: string; email: string; phone?: string; role: string } }>(
      '/auth/demo-login',
      { method: 'POST', body: JSON.stringify({ role }) }
    ),
  me: () =>
    apiRequest<{ user: { id: string; name: string; email: string; phone?: string; role: string } }>(
      '/auth/me'
    ),
  setupPassword: (token: string, password: string) =>
    apiRequest<{ success: boolean; message: string }>('/auth/setup-password', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiRequest<{ success: boolean; message: string }>('/auth/change-password', {
      method: 'PATCH',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  users: {
    list: () => apiRequest<unknown[]>('/users'),
    create: (body: unknown) =>
      apiRequest<unknown>('/users', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: unknown) =>
      apiRequest<unknown>(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  },
  learners: {
    list: () => apiRequest<unknown[]>('/learners'),
    create: (body: unknown) =>
      apiRequest<unknown>('/learners', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: unknown) =>
      apiRequest<unknown>(`/learners/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  },
  instructors: {
    list: () => apiRequest<unknown[]>('/instructors'),
    me: () => apiRequest<Record<string, unknown>>('/instructors/me'),
    updateMe: (body: unknown) =>
      apiRequest<Record<string, unknown>>('/instructors/me', {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    create: (body: unknown) =>
      apiRequest<unknown>('/instructors', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: unknown) =>
      apiRequest<unknown>(`/instructors/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  },
  courses: {
    list: () => apiRequest<unknown[]>('/courses'),
    create: (body: unknown) =>
      apiRequest<unknown>('/courses', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: unknown) =>
      apiRequest<unknown>(`/courses/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  },
  bookings: {
    list: () => apiRequest<unknown[]>('/bookings'),
    availableSlots: (date: string) =>
      apiRequest<Array<{ startTime: string; endTime: string; label: string }>>(
        `/bookings/available-slots?date=${encodeURIComponent(date)}`
      ),
    create: (body: unknown) =>
      apiRequest<unknown>('/bookings', { method: 'POST', body: JSON.stringify(body) }),
    request: (body: {
      courseId?: string;
      bookingDate: string;
      startTime: string;
      endTime: string;
      lessonType: string;
      notes?: string;
    }) =>
      apiRequest<unknown>('/bookings/request', { method: 'POST', body: JSON.stringify(body) }),
    learnerAction: (
      id: string,
      body:
        | { action: 'cancel'; notes?: string }
        | {
          action: 'reschedule';
          bookingDate: string;
          startTime: string;
          endTime: string;
          notes?: string;
        }
    ) =>
      apiRequest<unknown>(`/bookings/${id}/learner-action`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    update: (id: string, body: unknown) =>
      apiRequest<unknown>(`/bookings/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  },
  vehicles: {
    list: () => apiRequest<unknown[]>('/vehicles'),
    create: (body: unknown) =>
      apiRequest<unknown>('/vehicles', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: unknown) =>
      apiRequest<unknown>(`/vehicles/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  },
  maintenance: {
    list: () => apiRequest<unknown[]>('/maintenance'),
    create: (body: unknown) =>
      apiRequest<unknown>('/maintenance', { method: 'POST', body: JSON.stringify(body) }),
  },
  vehicleDocuments: {
    list: () => apiRequest<unknown[]>('/vehicle-documents'),
    create: (body: unknown) =>
      apiRequest<unknown>('/vehicle-documents', { method: 'POST', body: JSON.stringify(body) }),
  },
  attendance: {
    list: () => apiRequest<unknown[]>('/attendance'),
    create: (body: unknown) =>
      apiRequest<unknown>('/attendance', { method: 'POST', body: JSON.stringify(body) }),
  },
  payments: {
    list: () => apiRequest<unknown[]>('/payments'),
    create: (body: unknown) =>
      apiRequest<unknown>('/payments', { method: 'POST', body: JSON.stringify(body) }),
    refund: (id: string, action: 'request' | 'approve') =>
      apiRequest<unknown>(`/payments/${id}/refund`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      }),
  },
  leaveRequests: {
    list: () => apiRequest<unknown[]>('/leave-requests'),
    create: (body: unknown) =>
      apiRequest<unknown>('/leave-requests', { method: 'POST', body: JSON.stringify(body) }),
    review: (id: string, status: 'Approved' | 'Rejected' | 'Cancelled', reviewReason?: string) =>
      apiRequest<unknown>(`/leave-requests/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reviewReason }),
      }),
  },
  lessonRecords: {
    list: () => apiRequest<unknown[]>('/lesson-records'),
    create: (body: unknown) =>
      apiRequest<unknown>('/lesson-records', { method: 'POST', body: JSON.stringify(body) }),
  },
  licences: {
    list: () => apiRequest<unknown[]>('/licences'),
    create: (body: unknown) =>
      apiRequest<unknown>('/licences', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: unknown) =>
      apiRequest<unknown>(`/licences/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  },
  analytics: {
    employeePerformance: (params: Record<string, string | number | undefined>) => {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== '' && v !== 'all') {
          qs.set(k, String(v));
        }
      }
      const queryStr = qs.toString();
      return apiRequest<unknown>(
        `/analytics/employee-performance${queryStr ? `?${queryStr}` : ''}`
      );
    },
    exportCsvUrl: (params: Record<string, string | number | undefined>) => {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== '' && v !== 'all') {
          qs.set(k, String(v));
        }
      }
      const queryStr = qs.toString();
      return `${API_BASE_URL}/analytics/employee-performance/export${queryStr ? `?${queryStr}` : ''}`;
    },
    fleet: (params: Record<string, string | number | undefined>) => {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== '' && v !== 'all') {
          qs.set(k, String(v));
        }
      }
      const queryStr = qs.toString();
      return apiRequest<unknown>(`/analytics/fleet${queryStr ? `?${queryStr}` : ''}`);
    },
    fleetVehicleDetails: (vehicleId: string) =>
      apiRequest<unknown>(`/analytics/fleet/vehicles/${vehicleId}`),
  },
};
