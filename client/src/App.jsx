// src/App.jsx
import React, { useEffect, useState } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";

import Home from "./pages/Home";
import Shop from "./pages/Shop";
import Product from "./pages/Product";
import Footer from "./components/Footer";
import Checkout from "./pages/Checkout.jsx";
import About from "./pages/about.jsx";
import Contact from "./pages/Contact.jsx";
import Wishlist from "./pages/Wishlist.jsx";

// --- Admin pages (create these if you haven't yet) ---
import AdminLogin from "./pages/AdminLogin";
import AdminLayout from "./pages/AdminLayout";
import AdminDashboard from "./pages/AdminDashboard";
import AdminProducts from "./pages/AdminProducts";
import AdminOrders from "./pages/AdminOrders";
import AdminSettings from "./pages/AdminSettings";

// API auth helper (must include credentials: "include" internally)
import { Auth } from "./lib/auth";

// Tiny guard component for protected admin routes
function Protected({ element, currentUser }) {
  if (!currentUser) return <Navigate to="/admin/login" replace />;
  return element;
}

export default function App() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith("/admin");

  const [currentUser, setCurrentUser] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  useEffect(() => {
    (async () => {
      const me = await Auth.me(); // returns user or null
      setCurrentUser(me);
      setLoadingAuth(false);
    })();
  }, []);

  if (loadingAuth) {
    return <div style={{ padding: 24 }}>Loading…</div>;
  }

  return (
    <>
      <main style={{ minHeight: "80vh" }}>
        <Routes>
          {/* Public */}
          <Route path="/" element={<Home />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/product/:id" element={<Product />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/About" element={<About />}/>
          <Route path="/Contact" element={<Contact/>}/>
          <Route path="/Wishlist" element={<Wishlist />} />



          {/* Admin auth */}
          <Route
            path="/admin/login"
            element={<AdminLogin currentUser={currentUser} />}
          />

          {/* Admin protected (nested) */}
          <Route
            path="/admin"
            element={
              <Protected
                currentUser={currentUser}
                element={<AdminLayout currentUser={currentUser} />}
              />
            }
          >
            <Route index element={<AdminDashboard />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="settings" element={<AdminSettings />} />
          </Route>

          {/* 404 */}
          <Route path="*" element={<div style={{ padding: 24 }}>Not found</div>} />
        </Routes>
      </main>

      {/* Hide footer on admin pages so the admin grid can be full height */}
      {!isAdminRoute && <Footer />}
    </>
  );
}
