import React, { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { Auth } from "../lib/auth";
import "./AdminLogin.css";

export default function AdminLogin({ currentUser }) {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // If already logged in, land them on the orders page directly
  if (currentUser) return <Navigate to="/admin/orders" replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await Auth.login(email, password);

      // Explicit absolute redirect as requested
      window.location.replace("http://localhost:5173/admin/orders");

      // If you ever want SPA navigation instead, comment the above line
      // and use: nav("/admin/orders", { replace: true });
    } catch (err) {
      setError(err?.message || "Login failed");
      setLoading(false);
    }
  }

  return (
    <div className="admin-login-page">
      <div className="login-card" role="region" aria-label="Admin Login">
        <h1 className="login-title">Admin Login</h1>
        <p className="login-sub">Sign in to manage products and orders.</p>

        {error && <div className="error" role="alert">{error}</div>}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-field">
            <label className="form-label" htmlFor="email">Email</label>
            <input
              id="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              autoComplete="username"
              required
            />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="password">Password</label>
            <input
              id="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              autoComplete="current-password"
              required
            />
          </div>

          <button className="submit" type="submit" disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
          </button>

          <div className="helper-row" aria-hidden="true">
            <span />
            <span>{/* space for future “Forgot password?” */}</span>
          </div>
        </form>
      </div>
    </div>
  );
}
