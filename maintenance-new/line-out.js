(function () {
  var ua = navigator.userAgent || '';
  if (!/Line\//i.test(ua)) return;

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
    var target = urlWithFlag(location.href);
    var box = document.createElement('div');
    box.id = 'lineExternalNotice';
    box.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;font-family:Prompt,Tahoma,sans-serif;';
    var heading = document.createElement('h2');
    heading.textContent = 'เปิดในเบราว์เซอร์ภายนอก';
    heading.style.cssText = 'color:#06c755;margin:0 0 12px;';
    var message = document.createElement('p');
    message.textContent = 'แตะปุ่มด้านล่างเพื่อเปิด Chrome หรือ Safari แล้วเข้าสู่ระบบด้วยอีเมลโรงเรียนตามปกติ';
    message.style.cssText = 'color:#475569;line-height:1.6;margin:0 0 20px;';
    var link = document.createElement('a');
    link.href = target;
    link.textContent = 'เปิดใน Chrome หรือ Safari';
    link.rel = 'noopener';
    link.style.cssText = 'padding:12px 24px;background:#06c755;color:#fff;border-radius:8px;font-size:1rem;text-decoration:none;';
    box.appendChild(heading);
    box.appendChild(message);
    box.appendChild(link);
    document.body.appendChild(box);
  }

  var targetUrl = urlWithFlag(location.href);
  if (targetUrl !== location.href) {
    var recent = false;
    try {
      var last = parseInt(sessionStorage.getItem('lineOutAttempt') || '0', 10);
      recent = Date.now() - last < 2000;
      sessionStorage.setItem('lineOutAttempt', String(Date.now()));
    } catch (e) {}
    if (!recent) {
      window.location.replace(targetUrl);
      return;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', showFallback);
  } else {
    showFallback();
  }
})();
