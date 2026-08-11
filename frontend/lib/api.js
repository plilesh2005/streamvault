// NEXT_PUBLIC_* vars are baked in at BUILD time, not read live - if you
// change this in Vercel's dashboard you must trigger a fresh build (redeploy
// with "Use existing Build Cache" unchecked), or the old value keeps shipping.
const RAW_BASE = process.env.NEXT_PUBLIC_API_BASE;
const BASE = RAW_BASE ? RAW_BASE.replace(/\/$/, "") : "";

if (!RAW_BASE && typeof window !== "undefined") {
  // Fail loudly in the console instead of silently building a broken URL
  // like "undefined/auth/login" (which the browser resolves against its own
  // origin and produces confusing CORS/404 errors instead of a clear cause).
  console.error(
    "[api] NEXT_PUBLIC_API_BASE is not set. Set it in Vercel's Environment " +
      "Variables (e.g. https://your-backend.onrender.com/api) and redeploy " +
      "with the build cache cleared."
  );
}

function token() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("sv_token");
}

export async function api(path, opts = {}) {
  if (!BASE) throw new Error("API base URL is not configured (see console for details).");

  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...(token() ? { Authorization: `Bearer ${token()}` } : {}),
      ...opts.headers,
    },
  });
  if (res.status === 401 && typeof window !== "undefined") {
    localStorage.removeItem("sv_token");
    window.location.href = "/login";
    return null;
  }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Request failed");
  return res.json();
}

export const login = (username, password) => {
  if (!BASE) throw new Error("API base URL is not configured (see console for details).");
  return fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  }).then((r) => r.json());
};
