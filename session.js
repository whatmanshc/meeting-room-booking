(function () {
  var CLIENT_ID = '1083917668843-6mbdkj7h7qs38h1mur3vbh3fbde2jh0t.apps.googleusercontent.com';
  var ID_KEY = 'googleCredential';
  var TOKEN_KEY = 'googleAccessToken';
  var EXPIRY_KEY = 'googleAccessTokenExpiry';
  var refreshPromise = null;
  var gisPromise = null;
  var RENEW_AHEAD_MS = 10 * 60 * 1000;

  function loadGis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (gisPromise) return gisPromise;
    gisPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { gisPromise = null; reject(new Error('Google Sign-In ไม่โหลด')); };
      document.head.appendChild(s);
    });
    return gisPromise;
  }

  function storeToken(result) {
    if (!result || !result.access_token) throw new Error('ไม่ได้รับ token จาก Google');
    var seconds = Number(result.expires_in) || 3600;
    localStorage.setItem(TOKEN_KEY, result.access_token);
    localStorage.setItem(EXPIRY_KEY, String(Date.now() + Math.max(30, seconds - 60) * 1000));
    return result.access_token;
  }

  function requestSilentToken() {
    return loadGis().then(function () {
      return new Promise(function (resolve, reject) {
        var done = false;
        function finish(err, token) { if (done) return; done = true; err ? reject(err) : resolve(token); }
        try {
          var client = google.accounts.oauth2.initTokenClient({
            client_id: CLIENT_ID,
            scope: 'openid email profile',
            callback: function (result) {
              if (result && result.error) return finish(new Error(result.error));
              try { finish(null, storeToken(result)); } catch (err) { finish(err); }
            }
          });
          client.requestAccessToken({ prompt: '' });
        } catch (err) { finish(err); }
        setTimeout(function () { finish(new Error('หมดเวลารอ token')); }, 10000);
      });
    });
  }

  function idTokenStillValid() {
    try {
      var token = localStorage.getItem(ID_KEY) || '';
      var part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      while (part.length % 4) part += '=';
      var payload = JSON.parse(decodeURIComponent(escape(atob(part))));
      return Number(payload.exp) * 1000 > Date.now() + 60000;
    } catch (err) { return false; }
  }

  function clearSession() {
    ['userEmail', 'userName', 'userPicture', ID_KEY, TOKEN_KEY, EXPIRY_KEY, 'isLoggedIn'].forEach(function (k) {
      localStorage.removeItem(k);
    });
  }

  window.getApiToken = function () {
    var token = localStorage.getItem(TOKEN_KEY) || '';
    var expiry = Number(localStorage.getItem(EXPIRY_KEY) || 0);
    if (token && expiry > Date.now() + RENEW_AHEAD_MS) return Promise.resolve(token);
    if (refreshPromise) return refreshPromise;
    refreshPromise = requestSilentToken().catch(function (err) {
      if (idTokenStillValid()) return localStorage.getItem(ID_KEY);
      clearSession();
      if (!window.__lineLeaving && location.pathname.indexOf('login.html') < 0) location.href = 'login.html';
      throw err;
    }).then(function (value) {
      refreshPromise = null;
      return value;
    }, function (err) {
      refreshPromise = null;
      throw err;
    });
    return refreshPromise;
  };

  window.warmApiToken = function () { return window.getApiToken().catch(function () {}); };
  document.addEventListener('visibilitychange', function () { if (!document.hidden) window.warmApiToken(); });
  setInterval(window.warmApiToken, 20 * 60 * 1000);
})();
