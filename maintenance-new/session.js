// Session management for maintenance (Supabase version)
const SUPABASE_URL = 'https://lkwtutumvdzesuvesbwh.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxrd3R1dHVtdmR6ZXN1dmVzYndoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNTYwMDEsImV4cCI6MjExMTczMjAwMX0.cELDAyEkCP0wATWCLMQdzlhba-92UgoVxGZNtdgOBGE';

async function refreshSupabaseToken() {
  const refreshToken = localStorage.getItem('supabaseRefreshToken');
  if (!refreshToken) throw new Error('No refresh token');

  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });

  if (!res.ok) throw new Error('Token refresh failed');
  const session = await res.json();
  localStorage.setItem('supabaseAccessToken', session.access_token);
  localStorage.setItem('supabaseRefreshToken', session.refresh_token);
  localStorage.setItem('supabaseExpiresAt', String(Date.now() + (session.expires_in * 1000)));
  return session.access_token;
}

window.getApiToken = async function() {
  const expiresAt = Number(localStorage.getItem('supabaseExpiresAt') || 0);
  const accessToken = localStorage.getItem('supabaseAccessToken');
  if (accessToken && expiresAt > Date.now() + 60000) return accessToken;
  try {
    return await refreshSupabaseToken();
  } catch (err) {
    // Fallback to Google ID token for Edge Function verification
    return localStorage.getItem('googleCredential');
  }
};

window.warmApiToken = function() { return window.getApiToken().catch(() => {}); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) window.warmApiToken(); });
setInterval(window.warmApiToken, 20 * 60 * 1000);