(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const NAMES = { windows: 'Windows', macos: 'macOS', linux: 'Linux', android: 'Android', ios: 'iOS' };

  function detectOS() {
    const uad = navigator.userAgentData;
    const ua = navigator.userAgent || '';
    const plat = ((uad && uad.platform) || navigator.platform || '').toLowerCase();
    if (/android/i.test(ua) || plat === 'android') return 'android';
    if (/iphone|ipad|ipod/i.test(ua) || (plat.includes('mac') && navigator.maxTouchPoints > 1)) return 'ios';
    if (plat.includes('win') || /windows/i.test(ua)) return 'windows';
    if (plat.includes('mac') || /mac os/i.test(ua)) return 'macos';
    if (plat.includes('linux') || /linux|x11|cros/i.test(ua)) return 'linux';
    return 'windows';
  }

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 1600);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); }
    catch (e) {
      const a = document.createElement('textarea'); a.value = text; document.body.appendChild(a);
      a.select(); document.execCommand('copy'); a.remove();
    }
    toast('Kopyalandı');
  }
  function download(name, text, crlf) {
    if (crlf) text = text.replace(/\r?\n/g, '\r\n');
    const blob = new Blob([text], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function scriptCard(key, danger) {
    const s = SCRIPTS[key];
    return `<div class="card"><h3>${esc(s.title)}</h3><p>${esc(s.desc)}</p>
      <div class="row">
        <button class="btn ${danger ? 'danger' : ''}" data-act="dl" data-k="${key}">İndir (${s.file})</button>
        <button class="btn ghost" data-act="pv" data-k="${key}">Kodu Önizle</button>
        <button class="btn ghost" data-act="cp" data-k="${key}">Kopyala</button>
      </div></div>`;
  }

  const notes = {
    windows: 'İndirilen .bat dosyasına çift tıklayın; yönetici yetkisi yoksa UAC ile kendini yeniden başlatır. SmartScreen uyarısında "Ek bilgi → Yine de çalıştır".',
    macos: 'Terminal\'de: <code>chmod +x set_ttl65_macos.sh &amp;&amp; ./set_ttl65_macos.sh</code>',
    linux: 'Terminal\'de: <code>chmod +x set_ttl65_linux.sh &amp;&amp; ./set_ttl65_linux.sh</code>'
  };

  function desktopPanel(os) {
    const map = {
      windows: [['windows_set'], ['windows_reset', true]],
      macos: [['mac_set'], ['mac_reset', true]],
      linux: [['linux_set'], ['linux_reset', true]]
    }[os];
    return `<div class="note"><b>${NAMES[os]}:</b> ${notes[os]}</div>
      <div class="grid">${map.map((m) => scriptCard(m[0], m[1])).join('')}</div>`;
  }

  function mobilePanel(os) {
    const android = os === 'android';
    const steps = android
      ? [['📶', 'Wi-Fi ayarlarını açın'], ['🔗', 'Bağlı ağa uzun basın / ⚙ simgesi'], ['⚙️', 'Ağ Ayarları → Gelişmiş'], ['🌐', 'Proxy → Manuel'], ['✍️', 'Ana makine adı ve bağlantı noktasını girin'], ['💾', 'Kaydet']]
      : [['📶', 'Ayarlar → Wi-Fi'], ['ℹ️', 'Ağın yanındaki (i) simgesi'], ['⬇️', 'En altta "Proxy\'yi Yapılandır"'], ['✍️', 'Elle seçin'], ['🖥️', 'Sunucu ve Bağlantı Noktası girin'], ['💾', 'Kaydet']];
    return `<div class="note"><b>Önemli:</b> Root/jailbreak olmadan Android ve iOS, çekirdek TTL / hop-limit parametresini değiştirmeye izin vermez; tarayıcı veya uygulama bunu yapamaz. Bunun yerine trafiği yerel ağ geçidindeki (TTL'i ayarlanmış bir bilgisayar/cihaz) proxy üzerinden yönlendirebilirsiniz.</div>
      <div class="card"><h3>Yerel Proxy Yapılandırıcı</h3>
        <div class="fields">
          <div><label for="ip">Ana cihaz yerel IP</label><input id="ip" value="192.168.43.1" inputmode="decimal"></div>
          <div><label for="port">Port</label><input id="port" value="8080" inputmode="numeric"></div>
        </div>
        <div id="out"></div></div>
      <div class="card"><h3>${NAMES[os]} Kurulum Rehberi</h3>
        <ol class="steps">${steps.map((s, i) => `<li class="${i === 3 ? 'hl' : ''}"><i>${s[0]}</i>${s[1]}</li>`).join('')}</ol>
        <p>${android ? 'Alternatif: Proxy → "Proxy Otomatik Yapılandırma" seçip PAC URL\'si girin (PAC dosyasını yerel bir sunucuda barındırmanız gerekir).' : 'Alternatif: "Otomatik" seçip PAC dosyasının URL\'sini girin (yerel bir sunucuda barındırılmalı).'}</p></div>`;
  }

  function pacText(ip, port) {
    return `function FindProxyForURL(url, host) {\n  return "PROXY ${ip}:${port}; DIRECT";\n}\n`;
  }
  function validIP(v) { return /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(v); }
  function validPort(v) { return /^\d+$/.test(v) && +v >= 1 && +v <= 65535; }

  function renderProxy() {
    const ipI = $('#ip'), poI = $('#port'), out = $('#out');
    const ip = ipI.value.trim(), port = poI.value.trim();
    const okI = validIP(ip), okP = validPort(port);
    ipI.classList.toggle('bad', !okI); poI.classList.toggle('bad', !okP);
    if (!okI || !okP) { out.innerHTML = '<p>Geçerli bir IPv4 adresi ve port (1-65535) girin.</p>'; return; }
    const rows = [['Sunucu / IP', ip], ['Port', port], ['IP:Port', ip + ':' + port], ['PAC dönüş değeri', 'PROXY ' + ip + ':' + port + '; DIRECT']];
    out.innerHTML = rows.map((r) => `<div class="kv"><span>${r[0]}</span><code>${esc(r[1])}</code><button class="btn ghost" data-copy="${esc(r[1])}">Kopyala</button></div>`).join('') +
      `<div class="row"><button class="btn" id="pac-dl">proxy.pac İndir</button>
       <button class="btn ghost" id="pac-pv">Kodu Önizle</button>
       <button class="btn ghost" id="pac-cp">PAC Kopyala</button></div>`;
    $('#pac-dl').onclick = () => download('proxy.pac', pacText(ip, port));
    $('#pac-pv').onclick = () => openModal('proxy.pac', pacText(ip, port));
    $('#pac-cp').onclick = () => copy(pacText(ip, port));
  }

  function openModal(title, code) {
    $('#modal-title').textContent = title; $('#modal-code').textContent = code;
    $('#modal-copy').onclick = () => copy(code); $('#modal').hidden = false;
  }
  const closeModal = () => ($('#modal').hidden = true);

  function show(os) {
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.os === os));
    $('#panel').innerHTML = os === 'android' || os === 'ios' ? mobilePanel(os) : desktopPanel(os);
    if ($('#ip')) { $('#ip').oninput = $('#port').oninput = renderProxy; renderProxy(); }
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.os) return show(t.dataset.os);
    if (t.dataset.copy) return copy(t.dataset.copy);
    const k = t.dataset.k, s = k && SCRIPTS[k];
    if (!s) return;
    const text = s.body;
    if (t.dataset.act === 'dl') download(s.file, text, s.crlf);
    if (t.dataset.act === 'pv') openModal(s.file, text);
    if (t.dataset.act === 'cp') copy(text);
  });
  $('#modal-close').onclick = closeModal;
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  const os = detectOS();
  $('#detected').textContent = 'Algılanan cihaz: ' + NAMES[os];
  show(os);
})();
