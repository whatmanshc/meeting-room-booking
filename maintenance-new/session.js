// Session management for meeting room booking (Supabase version)
const SUPABASE_URL = 'https://lkwtutumvdzesuvesbwh.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxrd3R1dHVtdmR6ZXN1dmVzYndoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNTYwMDEsImV4cCI6MjExMTczMjAwMX0.cELDAyEkCP0wATWCLMQdzlhba-92UgoVxGZNtdgOBGE';

let refreshInFlight = null;

function clearMeetingSession() {
  ['userEmail', 'userName', 'userPicture', 'googleCredential', 'supabaseAccessToken', 'supabaseRefreshToken', 'supabaseExpiresAt', 'isLoggedIn'].forEach(k => localStorage.removeItem(k));
}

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

  if (!res.ok) {
    const err = new Error('Token refresh failed');
    err.status = res.status;
    throw err;
  }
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
  if (!refreshInFlight) {
    refreshInFlight = refreshSupabaseToken().finally(() => { refreshInFlight = null; });
  }
  try {
    return await refreshInFlight;
  } catch (err) {
    if (err.status === 400 || err.status === 401 || !localStorage.getItem('supabaseRefreshToken')) {
      if (window.__lineLeaving) return;
      clearMeetingSession();
      window.location.replace('login.html?expired=1');
    }
    throw new Error('SESSION_EXPIRED');
  }
};

window.warmApiToken = function() { return window.getApiToken().catch(() => {}); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) window.warmApiToken(); });
setInterval(window.warmApiToken, 20 * 60 * 1000);