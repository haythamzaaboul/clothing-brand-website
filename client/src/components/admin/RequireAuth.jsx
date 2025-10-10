import { useEffect, useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import api from '../../lib/api';

export default function RequireAuth() {
  const [ok, setOk] = useState(false);
  const [loading, setLoading] = useState(true);
  const nav = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    api.get('/api/auth/me')
      .then(()=> setOk(true))
      .catch(()=> nav(`/admin/login?next=${encodeURIComponent(loc.pathname)}`, { replace:true }))
      .finally(()=> setLoading(false));
  }, [nav, loc.pathname]);

  if (loading) return <div style={{padding:24}}>Checking session…</div>;
  return ok ? <Outlet /> : null;
}
