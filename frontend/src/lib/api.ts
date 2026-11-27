import { markOffline } from "./connectivity";

const BASE = "/api/v1";
const NO_REFRESH = ["/auth/login", "/auth/register", "/auth/google", "/auth/refresh"];

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function cookie(name: string): string {
  return document.cookie.split("; ").find((c) => c.startsWith(`${name}=`))?.split("=")[1] ?? "";
}

type Options = { method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"; body?: unknown };

export async function api<T>(path: string, { method = "GET", body }: Options = {}, retry = true): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (method !== "GET") headers["X-CSRF-Token"] = cookie("sm_csrf");

  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method,
      headers,
      credentials: "include",
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    markOffline(); // network failure, not an HTTP error
    throw new ApiError(0, "Can't reach StudyMate. Check your connection.");
  }

  // Access tokens are short-lived; silently rotate once and replay.
  if (res.status === 401 && retry && !NO_REFRESH.includes(path)) {
    const refreshed = await fetch(`${BASE}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: { "X-CSRF-Token": cookie("sm_csrf") },
    });
    if (refreshed.ok) return api<T>(path, { method, body }, false);
  }

  if (res.status === 502 || res.status === 503 || res.status === 504) {
    markOffline(); // the gateway is up but the API behind it isn't
    throw new ApiError(0, "StudyMate is unreachable right now. Your changes will sync later.");
  }

  if (!res.ok) {
    let message = "Something went wrong. Please try again.";
    try {
      const data = await res.json();
      if (typeof data.detail === "string") message = data.detail;
      else if (Array.isArray(data.detail)) message = data.detail.map((d: { msg: string }) => d.msg.replace(/^Value error, /, "")).join(". ");
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, message);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}
