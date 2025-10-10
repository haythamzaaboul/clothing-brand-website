export const API = import.meta.env.VITE_API ?? "http://localhost:4000/api";


export async function api(path, { method = "GET", body, headers } = {}) {
const res = await fetch(`${API}${path}`, {
method,
headers: { "Content-Type": "application/json", ...(headers || {}) },
body: body ? JSON.stringify(body) : undefined,
credentials: "include", // VERY IMPORTANT: send/receive cookies
});
if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
return res.json();
}