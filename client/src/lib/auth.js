import { api } from "./api";


export const Auth = {
async login(email, password) {
const { user } = await api("/auth/login", { method: "POST", body: { email, password } });
return user;
},
async me() {
try { return (await api("/auth/me")).user; } catch { return null; }
},
async logout() {
await api("/auth/logout", { method: "POST" });
}
};