import { Routes, Route, Link } from "react-router-dom";
import Shop from "./pages/Shop";
import Footer from "./components/Footer";


function Header() {
  return (
    <header style={{ padding: 16, background: "black", color: "white" }}>
      <nav style={{ display: "flex", gap: 12 }}>
        <Link to="/" style={{ color: "white" }}>Home</Link>
        <Link to="/shop" style={{ color: "white" }}>Shop</Link>
      </nav>
    </header>
  );
}

function Home() {
  return <div style={{ padding: 24 }}>Home works</div>;
}

function App() {
  return (
    <BrowserRouter>
      <div className="app-container">
        <Routes>
          <Route path="/" element={<Shop />} />
          <Route path="/admin/products" element={<AdminProducts />} />
          {/* other routes */}
        </Routes>
        <Footer /> {/* Footer always visible */}
      </div>
    </BrowserRouter>
  );
}

export default App;
