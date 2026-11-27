import type {
  AuditorDashboardResponse,
  AuthUser,
  ManagedUser,
  ShuttleInfo,
  UserRole,
  WarehouseMapResponse,
} from "./types";

const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export class ApiError extends Error {
  status: number;
  fieldErrors: Record<string, string[]>;

  constructor(
    message: string,
    status: number,
    fieldErrors: Record<string, string[]> = {}
  ) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

function extractError(data: unknown, fallback: string): {
  message: string;
  fieldErrors: Record<string, string[]>;
} {
  if (!data || typeof data !== "object") {
    return { message: fallback, fieldErrors: {} };
  }
  const obj = data as Record<string, unknown>;
  const fieldErrors: Record<string, string[]> = {};
  const messages: string[] = [];

  if (typeof obj.detail === "string") {
    messages.push(obj.detail);
  }
  if (Array.isArray(obj.non_field_errors)) {
    for (const item of obj.non_field_errors) {
      if (typeof item === "string") messages.push(item);
    }
  }

  for (const [key, val] of Object.entries(obj)) {
    if (key === "detail" || key === "non_field_errors") continue;
    if (Array.isArray(val)) {
      const strs = val.filter((x): x is string => typeof x === "string");
      if (strs.length > 0) {
        fieldErrors[key] = strs;
        messages.push(`${key.replace(/_/g, " ")}: ${strs[0]}`);
      }
    } else if (typeof val === "string") {
      fieldErrors[key] = [val];
      messages.push(val);
    }
  }

  return {
    message: messages[0] || fallback,
    fieldErrors,
  };
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Token ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  let parsed: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const { message, fieldErrors } = extractError(
      parsed,
      `Request failed (${res.status})`
    );
    throw new ApiError(message, res.status, fieldErrors);
  }

  return parsed as T;
}

export const api = {
  login(username: string, password: string) {
    return request<{ token: string; user: AuthUser }>("/api/auth/login/", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
  },

  logout(token: string) {
    return request<{ detail: string }>(
      "/api/auth/logout/",
      { method: "POST" },
      token
    );
  },

  me(token: string) {
    return request<AuthUser>("/api/auth/me/", {}, token);
  },

  getWarehouseMap(token: string) {
    return request<WarehouseMapResponse>("/api/warehouse/map/", {}, token);
  },

  loadPallet(
    token: string,
    payload: {
      pallet_number: string;
      barcode: string;
      item_name: string;
      quantity: number;
      location_code: string;
    }
  ) {
    return request<{ detail: string; pallet: unknown }>(
      "/api/warehouse/load/",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      token
    );
  },

  unloadPallet(token: string, location_code: string) {
    return request<{
      detail: string;
      location_code: string;
      pallet_number: string;
    }>(
      "/api/warehouse/unload/",
      {
        method: "POST",
        body: JSON.stringify({ location_code }),
      },
      token
    );
  },

  getShuttle(token: string) {
    return request<ShuttleInfo>("/api/shuttle/", {}, token);
  },

  getAuditorDashboard(token: string) {
    return request<AuditorDashboardResponse>(
      "/api/auditor/dashboard/",
      {},
      token
    );
  },

  getUsers(token: string) {
    return request<ManagedUser[]>("/api/users/", {}, token);
  },

  createUser(
    token: string,
    payload: { username: string; password: string; role: UserRole }
  ) {
    return request<ManagedUser>(
      "/api/users/",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      token
    );
  },

  updateUser(
    token: string,
    userId: number,
    payload: { role?: UserRole; is_active?: boolean }
  ) {
    return request<ManagedUser>(
      `/api/users/${userId}/`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
      token
    );
  },

  resetUserPassword(token: string, userId: number, password: string) {
    return request<{ detail: string }>(
      `/api/users/${userId}/reset-password/`,
      {
        method: "POST",
        body: JSON.stringify({ password }),
      },
      token
    );
  },

  deleteUser(token: string, userId: number) {
    return request<void>(
      `/api/users/${userId}/`,
      {
        method: "DELETE",
      },
      token
    );
  },
};
