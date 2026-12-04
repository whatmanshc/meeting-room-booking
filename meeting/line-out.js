(function () {
  var ua = navigator.userAgent || '';
  if (!/Line\//i.test(ua)) return;

  // Stop every other redirect on this page from overriding the LINE guard.
  window.__lineLeaving = true;

  var FLAG = 'openExternalBrowser=1';
  var hasFlag = new RegExp('[?&]' + FLAG + '(?:&|$)').test(location.search);

  function urlWithFlag(url) {
    if (new RegExp('[?&]' + FLAG + '(?:&|$)').test(url)) return url;
    var hashIndex = url.indexOf('#');
    var hash = hashIndex >= 0 ? url.substring(hashIndex) : '';
    var base = hashIndex >= 0 ? url.substring(0, hashIndex) : url;
    return base + (base.indexOf('?') >= 0 ? '&' : '?') + FLAG + hash;
  }

  function showFallback() {
    if (!document.body || document.getElementById('lineExternalNotice')) return;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    var vw = Math.max(280, Math.min((window.visualViewport && window.visualViewport.width) || window.innerWidth || 390, 420));
    var vh = Math.max(400, (window.visualViewport && window.visualViewport.height) || window.innerHeight || 720);
    var textWidth = Math.max(232, vw - 48);

    var box = document.createElement('div');
    box.id = 'lineExternalNotice';
    box.style.cssText = 'position:fixed;left:0;top:0;width:' + vw + 'px;height:' + vh + 'px;background:#fff;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;font-family:"IBM Plex Sans Thai",Tahoma,sans-serif;box-sizing:border-box;overflow:auto;';

    var heading = document.createElement('h2');
    heading.textContent = 'เปิดในเบราว์เซอร์ภายนอก';
    heading.style.cssText = 'color:#dc2626;-webkit-text-fill-color:#dc2626;background:none;text-shadow:none;margin:0 0 12px;font-size:20px;font-weight:700;line-height:1.4;max-width:' + textWidth + 'px;';

    var message = document.createElement('p');
    message.textContent = 'LINE ไม่อนุญาตให้ล็อกอิน Google ในแอป กรุณาเปิดลิงก์นี้ใน Chrome หรือ Safari แล้วเข้าสู่ระบบด้วยอีเมลโรงเรียน @shc.ac.th';
    message.style.cssText = 'color:#475569;line-height:1.7;margin:0 0 20px;max-width:' + textWidth + 'px;font-size:15px;';

    var link = document.createElement('a');
    link.href = urlWithFlag(location.href);
    link.rel = 'noopener';
    link.textContent = 'เปิดใน Chrome / Safari';
    link.style.cssText = 'display:inline-block;padding:14px 28px;background:#dc2626;color:#fff;border-radius:10px;font-size:16px;font-weight:600;text-decoration:none;box-shadow:0 4px 14px rgba(220,38,38,.3);';

    var hint = document.createElement('p');
    hint.innerHTML = 'หรือแตะ <b>⋯</b> มุมขวาบนใน LINE แล้วเลือก <b>เปิดในเบราว์เซอร์</b>';
    hint.style.cssText = 'margin-top:16px;color:#94a3b8;font-size:13px;line-height:1.6;max-width:' + textWidth + 'px;';

    box.appendChild(heading);
    box.appendChild(message);
    box.appendChild(link);
    box.appendChild(hint);
    document.body.appendChild(box);
  }

  var target = urlWithFlag(location.href);
  if (target !== location.href) {
    var recent = false;
    try {
      var last = parseInt(sessionStorage.getItem('lineOutAttempt') || '0', 10);
      recent = Date.now() - last < 2000;
      sessionStorage.setItem('lineOutAttempt', String(Date.now()));
    } catch (e) {}
    if (!recent) {
      window.location.replace(target);
      return;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', showFallback);
  } else {
    showFallback();
  }
})();
