(function () {
  var ua = navigator.userAgent || '';
  if (!/Line\//i.test(ua)) return;

  // Set flag IMMEDIATELY before any redirect logic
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
    var target = urlWithFlag(location.href);
    var box = document.createElement('div');
    box.id = 'lineExternalNotice';
    box.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;font-family:Prompt,Tahoma,sans-serif;box-sizing:border-box;';
    var heading = document.createElement('h2');
    heading.textContent = 'à¹€à¸›à¸´à¸”à¹ƒà¸™à¹€à¸šà¸£à¸²à¸§à¹Œà¹€à¸‹à¸­à¸£à¹Œà¸ à¸²à¸¢à¸™à¸­à¸';
    heading.style.cssText = 'color:#dc2626;margin:0 0 12px;font-size:1.25rem;font-weight:600;';
    var message = document.createElement('p');
    message.textContent = 'LINE à¹„à¸¡à¹ˆà¸­à¸™à¸¸à¸à¸²à¸•à¹ƒà¸«à¹‰à¸¥à¹‡à¸­à¸à¸­à¸´à¸™ Google à¹ƒà¸™à¹à¸­à¸› à¹‚à¸›à¸£à¸”à¹à¸•à¸°à¸›à¸¸à¹ˆà¸¡à¸”à¹‰à¸²à¸™à¸¥à¹ˆà¸²à¸‡à¹€à¸žà¸·à¹ˆà¸­à¹€à¸›à¸´à¸”à¹ƒà¸™ Chrome à¸«à¸£à¸·à¸­ Safari à¹à¸¥à¹‰à¸§à¹€à¸‚à¹‰à¸²à¸ªà¸¹à¹ˆà¸£à¸°à¸šà¸šà¸”à¹‰à¸§à¸¢à¸­à¸µà¹€à¸¡à¸¥à¹‚à¸£à¸‡à¹€à¸£à¸µà¸¢à¸™ @shc.ac.th à¸•à¸²à¸¡à¸›à¸à¸•à¸´';
    message.style.cssText = 'color:#475569;line-height:1.7;margin:0 0 24px;font-size:0.95rem;max-width:90%;';
    var link = document.createElement('a');
    link.href = target;
    link.textContent = 'ðŸŒ à¹€à¸›à¸´à¸”à¹ƒà¸™ Chrome / Safari';
    link.rel = 'noopener';
    link.style.cssText = 'display:inline-block;padding:14px 28px;background:linear-gradient(135deg,#dc2626 0%,#b91c1c 100%);color:#fff;border-radius:10px;font-size:1rem;font-weight:600;text-decoration:none;box-shadow:0 4px 14px rgba(220,38,38,0.3);';
    var hint = document.createElement('p');
    hint.innerHTML = 'à¸«à¸£à¸·à¸­: à¹à¸•à¸° <strong>â‹¯</strong> (à¸¡à¸¸à¸¡à¸‚à¸§à¸²à¸šà¸™à¹ƒà¸™ LINE) &rarr; à¹€à¸¥à¸·à¸­à¸ <strong>"à¹€à¸›à¸´à¸”à¹ƒà¸™à¹€à¸šà¸£à¸²à¸§à¹Œà¹€à¸‹à¸­à¸£à¹Œ"</strong> à¸«à¸£à¸·à¸­ <strong>"Open in Browser"</strong>';
    hint.style.cssText = 'margin-top:16px;color:#94a3b8;font-size:0.85rem;line-height:1.6;max-width:90%;';
    box.appendChild(heading);
    box.appendChild(message);
    box.appendChild(link);
    box.appendChild(hint);
    document.body.appendChild(box);
    // Prevent any other scripts from running
    document.documentElement.style.overflow = 'hidden';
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
      // Replace immediately without waiting for DOMContentLoaded
      window.location.replace(targetUrl);
      return;
    }
  }

  // If we reach here, show fallback immediately
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', showFallback);
  } else {
    showFallback();
  }
})();