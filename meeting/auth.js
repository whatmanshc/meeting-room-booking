// Google Sign-In callback for Supabase OAuth
const SUPABASE_URL = 'https://lkwtutumvdzesuvesbwh.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxrd3R1dHVtdmR6ZXN1dmVzYndoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNTYwMDEsImV4cCI6MjExMTczMjAwMX0.cELDAyEkCP0wATWCLMQdzlhba-92UgoVxGZNtdgOBGE';

async function handleCredentialResponse(response) {
  const credential = response.credential;
  try {
    const payload = JSON.parse(atob(credential.split('.')[1]));
    const email = payload.email?.toLowerCase();
    const name = payload.name;
    const picture = payload.picture;

    if (!email || !email.endsWith('@shc.ac.th')) {
      document.getElementById('loginMsg').textContent = '❌ อนุญาตเฉพาะบัญชี @shc.ac.th เท่านั้น';
      document.getElementById('loginMsg').className = 'status error';
      return;
    }
    const username = (email.split('@')[0] || '');
    if (/\d/.test(username)) {
      document.getElementById('loginMsg').textContent = '❌ ไม่อนุญาตให้เข้าใช้งานบัญชีที่ชื่อผู้ใช้มีตัวเลข';
      document.getElementById('loginMsg').className = 'status error';
      return;
    }
    if (/\d/.test(name || '')) {
      document.getElementById('loginMsg').textContent = '❌ ไม่อนุญาตให้เข้าใช้งานบัญชีที่ชื่อมีตัวเลข';
      document.getElementById('loginMsg').className = 'status error';
      return;
    }

    // Exchange Google ID token for Supabase session
    const supabaseRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=id_token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({
        provider: 'google',
        id_token: credential,
      }),
    });

    if (!supabaseRes.ok) {
      const err = await supabaseRes.json();
      throw new Error(err.error_description || 'Supabase auth failed');
    }

    const session = await supabaseRes.json();
    localStorage.setItem('supabaseAccessToken', session.access_token);
    localStorage.setItem('supabaseRefreshToken', session.refresh_token);
    localStorage.setItem('supabaseExpiresAt', String(Date.now() + (session.expires_in * 1000)));
    localStorage.setItem('userEmail', email);
    localStorage.setItem('userName', name);
    localStorage.setItem('userPicture', picture);
    localStorage.setItem('googleCredential', credential);
    localStorage.setItem('isLoggedIn', 'true');

    showUserInfo(name, email);
    setTimeout(() => window.location.replace('index.html'), 500);
  } catch (err) {
    document.getElementById('loginMsg').textContent = `❌ เข้าสู่ระบบไม่สำเร็จ: ${err.message}`;
    document.getElementById('loginMsg').className = 'status error';
  }
}

function showUserInfo(name, email) {
  document.getElementById('loginSection').style.display = 'none';
  document.getElementById('userInfo').style.display = 'block';
  document.getElementById('userName').textContent = name;
  document.getElementById('userEmail').textContent = email;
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
    throw new Error('SESSION_EXPIRED');
  }
};

function signOut() {
  ['userEmail', 'userName', 'userPicture', 'googleCredential', 'supabaseAccessToken', 'supabaseRefreshToken', 'supabaseExpiresAt', 'isLoggedIn'].forEach(k => localStorage.removeItem(k));
  document.getElementById('loginSection').style.display = 'block';
  document.getElementById('userInfo').style.display = 'none';
  google.accounts.id.disableAutoSelect();
  window.location.href = 'login.html';
}

document.addEventListener('DOMContentLoaded', () => {
  if (window.__lineLeaving) return;
  const isLoggedIn = localStorage.getItem('isLoggedIn');
  const hasSupabaseSession = !!localStorage.getItem('supabaseAccessToken') && !!localStorage.getItem('supabaseRefreshToken');
  if (isLoggedIn === 'true' && hasSupabaseSession) {
    window.location.replace('index.html');
    return;
  }
  if (isLoggedIn === 'true') {
    ['userEmail', 'userName', 'userPicture', 'googleCredential', 'supabaseAccessToken', 'supabaseRefreshToken', 'supabaseExpiresAt', 'isLoggedIn'].forEach(k => localStorage.removeItem(k));
  }

  if (new URLSearchParams(location.search).get('expired') === '1') {
    const msg = document.getElementById('loginMsg');
    if (msg) {
      msg.textContent = 'เซสชันเดิมหมดอายุ กรุณาเข้าสู่ระบบใหม่';
      msg.className = 'status error';
    }
  }

  const signOutBtn = document.getElementById('signOutBtn');
  if (signOutBtn) signOutBtn.addEventListener('click', signOut);
});