import { NavLink, Outlet } from 'react-router-dom';

export default function AdminLayout() {
  return (
    <div style={shell}>
      <aside style={sidebar}>
        <div style={brand}>MyBrand Admin</div>
        <nav style={{display:'grid', gap:6}}>
          <NavItem to="/admin">Dashboard</NavItem>
          <NavItem to="/admin/products">Products</NavItem>
          <NavItem to="/admin/orders">Orders</NavItem>
          <NavItem to="/admin/settings">Settings</NavItem>
        </nav>
        <div style={credits}>v0.1</div>
      </aside>

      <section style={{display:'grid', gridTemplateRows:'64px 1fr'}}>
        <Header />
        <main style={{padding:'22px 26px'}}><Outlet/></main>
      </section>
    </div>
  );
}

function Header() {
  return (
    <header style={header}>
      <div style={{opacity:.8}}>Store Console</div>
      <div />
    </header>
  );
}

function NavItem({to, children}) {
  return (
    <NavLink
      to={to}
      style={({isActive})=>({
        padding:'10px 12px',
        borderRadius:12,
        color:'#eaf0ff',
        textDecoration:'none',
        background: isActive ? '#10182a' : 'transparent',
        border: isActive ? '1px solid #2b3550' : '1px solid transparent'
      })}
    >{children}</NavLink>
  );
}

/* styles */
const shell   = {display:'grid', gridTemplateColumns:'240px 1fr', minHeight:'100vh', background:'#0f1115', color:'#eaf0ff'};
const sidebar = {background:'#0b0f18', borderRight:'1px solid #1e2638', padding:'18px', display:'grid', alignContent:'start', gap:14};
const brand   = {fontWeight:800, fontSize:20, marginBottom:8, letterSpacing:.3};
const header  = {display:'flex', alignItems:'center', justifyContent:'space-between', padding:'0 24px', borderBottom:'1px solid #1e2638', background:'#0b0f18'};
const credits = {marginTop:'auto', fontSize:12, opacity:.4};
