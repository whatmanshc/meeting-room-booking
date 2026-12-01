// Google Sign-In callback
function handleCredentialResponse(response) {
  const credential = response.credential;
  const payload = JSON.parse(atob(credential.split('.')[1]));

  const email = payload.email;
  const name = payload.name;
  const picture = payload.picture;

  if (!email.toLowerCase().endsWith('@shc.ac.th')) {
    document.getElementById('loginMsg').textContent = '❌ อนุญาตเฉพาะบัญชี @shc.ac.th เท่านั้น';
    document.getElementById('loginMsg').className = 'status error';
    return;
  }
  if (/\d/.test(name || '')) {
    document.getElementById('loginMsg').textContent = '❌ ไม่อนุญาตให้เข้าใช้งานบัญชีที่ชื่อมีตัวเลข';
    document.getElementById('loginMsg').className = 'status error';
    return;
  }

  localStorage.setItem('userEmail', email);
  localStorage.setItem('userName', name);
  localStorage.setItem('userPicture', picture);
  localStorage.setItem('googleCredential', credential);
  localStorage.setItem('isLoggedIn', 'true');

  showUserInfo(name, email);

  window.location.replace('facilities.html');
}

function showUserInfo(name, email) {
  document.getElementById('loginSection').style.display = 'none';
  document.getElementById('userInfo').style.display = 'block';
  document.getElementById('userName').textContent = name;
  document.getElementById('userEmail').textContent = email;
}

function signOut() {
  localStorage.removeItem('userEmail');
  localStorage.removeItem('userName');
  localStorage.removeItem('userPicture');
  localStorage.removeItem('googleCredential');
  localStorage.removeItem('isLoggedIn');
  document.getElementById('loginSection').style.display = 'block';
  document.getElementById('userInfo').style.display = 'none';
  google.accounts.id.disableAutoSelect();
}

document.addEventListener('DOMContentLoaded', () => {
  const isLoggedIn = localStorage.getItem('isLoggedIn');
  if (isLoggedIn === 'true' && localStorage.getItem('googleCredential')) {
    window.location.replace('facilities.html');
    return;
  } else if (isLoggedIn === 'true') {
    ['userEmail', 'userName', 'userPicture', 'googleCredential', 'googleAccessToken', 'googleAccessTokenExpiry', 'isLoggedIn'].forEach(k => localStorage.removeItem(k));
  }

  const signOutBtn = document.getElementById('signOutBtn');
  if (signOutBtn) {
    signOutBtn.addEventListener('click', signOut);
  }
});