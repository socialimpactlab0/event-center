/* =====================================================================
   活動報名程式

   在活動網頁想放報名表的地方貼一行，報名表、流量紀錄、額滿顯示就都接好了：
     <script src="https://你的網址/signup.js" data-event="0313-27"></script>

   同一頁有兩場      data-event="0220-27,0221-27"
   網頁上的報名按鈕  <a href="#signup">我要報名</a>（按了會到報名表，額滿時字會自動改）
   配合網頁換顏色    在網頁的 CSS 寫 :root{--ec-main:#b0562f; --ec-soft:#fff1e8}
   報名之後的入場券、門口自己報到，也在這個檔的後半段
   報名表在別的網頁（名單在 Google 試算表的活動），報名完成後要請他加 LINE 收入場券：
     EventCenter.line(放的地方, { event: '0109-27', id: 他的報名編號 })
   自己測試          網址後面加 ?preview=1，不會留下任何紀錄
   ===================================================================== */
(() => {
  'use strict';

  // ↓↓↓ 只有這兩行要設定（在 Supabase 後台按 Connect 就看得到）↓↓↓
  const DB_URL = 'https://gkidjolgzxutdpnpuece.supabase.co';   // https:// 開頭、.supabase.co 結尾
  const DB_KEY = 'sb_publishable_ObsuPjl5iwCSs-K_prjn-g__jh9g4Rj';   // sb_publishable_ 開頭。這個可以公開；sb_secret_ 開頭的千萬不要貼進來
  // ↑↑↑ 以下不用改 ↑↑↑

  const tag = document.currentScript;
  const EC = window.EventCenter = { url: DB_URL, key: DB_KEY, site: new URL('.', tag.src).href, send, call, mount, ticket, door, survey, line: lineBox, info, head, form, mates, read, style, tool, qr };
  const query = new URLSearchParams(location.search);
  const preview = query.has('preview');


  /* ---------- 小工具 ---------- */
  const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');   // 別人亂打的程式碼，只會變成普通文字
  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  const uuid = () => crypto.randomUUID ? crypto.randomUUID()
    : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
  const remember = (box, key, make) => {   // 記在這支手機裡；記不住就當第一次來
    try { let v = window[box].getItem(key); if (!v) { v = make(); window[box].setItem(key, v); } return v; } catch (e) { return make(); }
  };
  const date = e => { const [y, m, d] = e.day.split('-').map(Number); return [`${m}/${d}`, '日一二三四五六'[new Date(y, m - 1, d).getDay()]]; };
  const hours = e => e.time + (e.end ? '–' + e.end : '');
  const when = e => `${date(e)[0]}（${date(e)[1]}）${hours(e)}`;
  const tw = t => new Date(+new Date(t) + 288e5).toISOString();      // 台灣時間
  const week = t => { const [m, n] = date({ day: tw(t).slice(0, 10) }); return `${m}（${n}）`; };   // → 1/9（六）
  const clock = t => tw(t).slice(11, 16);                             // → 13:42
  const dash = p => /^09\d{8}$/.test(p) ? `${p.slice(0, 4)}-${p.slice(4, 7)}-${p.slice(7)}` : p;
  const digits = t => String(t || '').normalize('NFKC').replace(/\D/g, '');
  const PC = !/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) && !(/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);   // 電腦
  const helper = who => who ? `<p class="ec-note">有問題請找：${esc(who).replace(/0[\d-]{8,12}/g, n => `<a href="tel:${digits(n)}">${n}</a>`)}</p>` : '';   // 洽詢的電話，按了就能打


  /* ---------- 跟資料庫說話 ---------- */
  async function send(method, path, body, token, prefer = '') {
    const headers = { apikey: EC.key, 'Content-Type': 'application/json', Prefer: 'return=representation' + prefer };
    if (token) headers.Authorization = 'Bearer ' + token;
    const r = await fetch(EC.url + path, { method, headers, body: body && JSON.stringify(body), keepalive: path.endsWith('/track') });
    const text = await r.text();
    return { ok: r.ok, status: r.status, data: text ? JSON.parse(text) : null };
  }
  async function call(name, data) {   // 呼叫資料庫裡的函式，例如 call('signup', {...})
    const r = await EC.send('POST', '/rest/v1/rpc/' + name, data);
    if (!r.ok) throw new Error('資料庫沒有回應');
    return r.data;
  }
  async function tryCall(name, data) {   // 網路不穩就多試幾次，三次都不行回 null
    for (let n = 0; n < 3; n++) { try { return await call(name, data); } catch (e) { await wait(1200); } }
    return null;
  }


  /* ---------- 流量紀錄 ---------- */
  // 從哪裡來。想改名稱、想多認一種來源，改這裡就好
  function whereFrom() {
    const utm = (query.get('utm_source') || '').toLowerCase(), medium = query.get('utm_medium') || '', hint = navigator.userAgent + ' ' + document.referrer;
    if (/^(fb|facebook|ig|instagram|meta)/.test(utm)) return !medium || /paid|cpc|ad/i.test(medium) ? 'FB 廣告' : 'FB 貼文';
    if (/^line/.test(utm)) return medium === 'group' ? 'LINE 群組' : 'LINE 分享';
    if (/^threads/.test(utm)) return 'Threads';
    if (/^poster/.test(utm)) return '海報';
    if (utm) return utm;
    if (query.has('fbclid') || /FBAN|FBAV|Instagram|facebook\.com|instagram\.com/.test(hint)) return 'FB 貼文';
    if (/ Line\/|line\.me/.test(hint)) return 'LINE 分享';
    if (/Barcelona|threads\.(net|com)/.test(hint)) return 'Threads';
    if (/google\.|bing\.|yahoo\./.test(document.referrer)) return '搜尋';
    return '';
  }
  function visitInfo(codes) {
    const ua = navigator.userAgent, version = (query.get('utm_content') || '').split('?')[0];
    const from = whereFrom(), key = 'ec_from_' + codes;
    if (from) try { localStorage.setItem(key, from + '|' + version); } catch (e) {}
    const [source, ver] = remember('localStorage', key, () => (from || '直接打開') + '|' + version).split('|');   // 先看廣告、改天再回來報名，還是算廣告帶來的
    return {
      id: remember('sessionStorage', 'ec_visit_' + codes, uuid), visitor: remember('localStorage', 'ec_visitor', uuid),
      source, version: ver, page: location.pathname, seconds: 0,
      device: /iPad|Tablet/i.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua)) ? '平板' : /Mobi|Android|iPhone/i.test(ua) ? '手機' : '電腦',
      bot: !!navigator.webdriver || /bot|crawl|spider|headless|facebookexternalhit|lighthouse|preview/i.test(ua)
    };
  }


  /* ---------- 報名表的題目（後台的預覽和手動新增也用這一份）---------- */
  function head(e) {   // 報名頁最上面：日期、名稱、時間、地點
    const map = e.place ? `<br>${esc(e.place)}　<a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.place)}">看地圖</a>` : '';
    return `<div class="ec-head"><div class="ec-date"><b>${date(e)[0]}</b>星期${date(e)[1]}</div><div><h1>${esc(e.name)}</h1><p>${esc(hours(e))}${map}</p></div></div>`;
  }
  function form(e, one) {   // one：只要一個人的欄位，後台改某一位的資料時用
    const list = (e.questions || []).map((q, i) => [q, i]), mate = list.some(([q]) => q.kind === 'mate');
    const ask = (q, i, n = '') => {   // n：第幾位，第一位是空白
      if (q.kind === 'mate' || (one && mate && q.kind === 'people')) return '';
      if (q.kind === 'people') return `<fieldset><legend>${esc(q.q)}</legend><div class="ec-row">${Array.from({ length: e.max_party }, (_, k) =>
        `<label class="ec-pick"><input type="radio" name="people" value="${k + 1}"${k ? '' : ' checked'}><span>${k + 1} 人</span></label>`).join('')}</div></fieldset>
        ${mate ? Array.from({ length: e.max_party - 1 }, (_, k) => `<div class="ec-mate" role="group" aria-label="第 ${k + 2} 位" data-mate="${k + 2}" hidden><b>第 ${k + 2} 位</b>${person(k + 2)}</div>`).join('') : ''}`;
      const name = q.kind === 'memo' || q.kind === 'email' ? q.kind : 'q' + i + (n && '_' + n);
      const box = q.options ? `<select name="${name}"><option value="">請選擇</option>${q.options.map(o => `<option>${esc(o)}</option>`).join('')}</select>`
        : `<input name="${name}" maxlength="300" placeholder="${esc(q.hint)}"${q.kind === 'email' ? ' type="email" autocomplete="email"' : ''}>`;
      return `<label class="ec-f"><span>${esc(q.q)}${q.must ? '' : ' <small>可以不填</small>'}</span>${box}</label>`;
    };
    const person = n => `<label class="ec-f"><span>姓名</span><input name="name${n}"${n ? '' : ' autocomplete="name"'} maxlength="40"></label>
      <label class="ec-f"><span>電話${n && ' <small>沒有手機可以不填</small>'}</span><input name="phone${n}" type="tel" inputmode="tel"${n ? '' : ' autocomplete="tel"'} maxlength="20"></label>
      ${list.filter(([q]) => q.each).map(([q, i]) => ask(q, i, n)).join('')}`;
    return person('') + list.filter(([q]) => !q.each).map(([q, i]) => ask(q, i)).join('');
  }
  function mates(f) {   // 選了幾個人，就打開幾位的欄位
    f.querySelectorAll('[data-mate]').forEach(m => { m.hidden = !f.elements.people || Number(f.elements.people.value) < Number(m.dataset.mate); });
  }
  function read(f, e) {   // 把填好的表收成一份資料，順便看有沒有漏填
    const val = n => (f.elements[n] ? String(f.elements[n].value).trim() : ''), list = e.questions || [];
    let wrong = null;
    const miss = (n, text, name) => { wrong = wrong || [(n && `第 ${n} 位：`) + text, name]; };
    const answer = (q, i, n, who) => { const k = 'q' + i + (n && '_' + n); if (val(k)) who.answers[q.q] = val(k); else if (q.must) miss(n, `還沒填「${q.q}」`, k); };
    const person = n => {
      const who = { name: val('name' + n), phone: val('phone' + n), answers: {} }, tel = digits(who.phone);
      if (!who.name) miss(n, '還沒填姓名', 'name' + n);
      if (tel || !n) { if (tel.length < 8) miss(n, '電話好像少了幾碼', 'phone' + n); else if (/^09/.test(tel) && tel.length !== 10) miss(n, '手機號碼要 10 碼，請再看一次', 'phone' + n); }
      list.forEach((q, i) => { if (q.each) answer(q, i, n, who); });
      return who;
    };
    const data = { ...person(''), email: val('email'), people: Number(val('people')) || 1, memo: val('memo'), mates: [] };
    list.forEach((q, i) => {
      if (q.kind === 'people') for (let n = 2; n <= data.people && list.some(x => x.kind === 'mate'); n++) data.mates.push(person(n));
      else if (q.kind === 'email') { if (data.email && !/^\S+@\S+\.\S+$/.test(data.email)) miss('', 'Email 好像不對，不填也可以', 'email'); }
      else if (!q.each && !['mate', 'memo'].includes(q.kind)) answer(q, i, '', data);
    });
    return { data, wrong };
  }


  /* ---------- 把報名表放上網頁 ---------- */
  async function mount(box, codes, opt = {}) {
    style();
    box.className = 'ec';
    box.innerHTML = '<p class="ec-note">正在打開報名表…</p>';
    const list = await tryCall('event_info', { codes });
    const contact = (list && list.length && list[0].contact) || opt.contact || '';
    const help = helper(contact), calm = list && list.length && safe(list[0]) ? `<p class="ec-note">${esc(safe(list[0]))}</p>` : '';
    if (!list || !list.length) {
      box.innerHTML = `<p class="ec-note">${list ? '找不到這場活動。' : '報名系統暫時連不上，請過幾分鐘再打開一次。'}</p>${help}`;
      return;
    }

    if (document.readyState === 'loading') await new Promise(ok => document.addEventListener('DOMContentLoaded', ok));

    // 流量：打開網頁、按報名、開始填、離開，各記一次
    const visit = visitInfo(codes), step = {};
    const track = (n, only) => list.forEach(e => {
      if (only && e.code !== only) return;
      step[e.code] = Math.max(step[e.code] || 1, n);
      if (!preview) call('track', { p: { ...visit, event: e.code, step: step[e.code] } }).catch(() => {});
    });
    track(1);
    setInterval(() => { if (!document.hidden) visit.seconds++; }, 1000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) track(1); });

    // 網頁上其他的報名按鈕
    const buttons = document.querySelectorAll('a[href="#signup"]');
    buttons.forEach(a => a.addEventListener('click', () => track(2)));

    let now = list.find(e => e.state === 'open') || list[0], rid = uuid();   // rid：這張表的編號，重送時資料庫才認得是同一張
    if (opt.title) document.title = now.name + '報名';
    const word = { open: '報名中', full: '已額滿', closed: '報名已截止' };

    function draw() {
      const any = list.some(e => e.state === 'open');
      document.documentElement.dataset.signup = any ? 'open' : now.state;
      if (!any) buttons.forEach(a => { a.textContent = word[now.state]; });
      box.innerHTML = `
        ${opt.title ? head(now) : ''}
        ${list.length > 1 ? `<fieldset><legend>選一個場次</legend>${list.map(e =>
          `<label class="ec-pick ec-wide"><input type="radio" name="ec-event" value="${esc(e.code)}"${e === now ? ' checked' : ''}${e.state === 'open' ? '' : ' disabled'}><span>${when(e)} ${esc(e.place)}<b>${word[e.state]}</b></span></label>`).join('')}</fieldset>` : ''}
        ${now.state === 'open' ? `<form novalidate>${now.confirm ? `<p class="ec-tip">${now.waiting ? '名額已經滿了，現在填是<b>排候補</b>，有位子會馬上通知您。' : '填完之後，還要請您<b>再確認一次</b>，報名才算完成。'}臨時不能來沒關係，請提早告訴我們，位子可以讓給別人。</p>` : ''}${form(now)}
          <input name="website" class="ec-trap" tabindex="-1" autocomplete="off" aria-hidden="true">
          <label class="ec-agree"><input type="checkbox" name="agree"><span>同意主辦單位用這些資料聯絡我</span></label>
          <button class="ec-go">${now.confirm && now.waiting ? '排候補' : '送出報名'}</button><p class="ec-say" role="status"></p></form>`
        : `<p class="ec-stop">${word[now.state]}</p><p class="ec-note">謝謝你的關心，這一場${now.state === 'full' ? '已經滿了' : '已經停止報名'}。</p>`}
        ${help}${now.state === 'open' ? calm : ''}`;
      const f = box.querySelector('form');
      if (list.length > 1) box.querySelectorAll('[name="ec-event"]').forEach(r => { r.onchange = () => { now = list.find(e => e.code === r.value); draw(); }; });
      if (!f) return;
      const say = t => { f.querySelector('.ec-say').textContent = t; };
      f.addEventListener('input', () => { track(3, now.code); if (window.fbq) fbq('track', 'Lead', { content_name: now.code }); }, { once: true });
      f.addEventListener('change', () => mates(f));
      f.onsubmit = async ev => {
        ev.preventDefault();
        const { data, wrong } = read(f, now);
        if (wrong) { say(wrong[0]); f.elements[wrong[1]].focus(); return; }
        if (!f.elements.agree.checked) { say('請先勾選同意'); f.elements.agree.focus(); return; }
        const go = f.querySelector('.ec-go');
        go.disabled = true; say('正在送出…');
        const test = (who, i) => ({ key: 'preview' + i, no: '預覽，沒有真的送出', name: who.name, people: i || data.mates.length ? 1 : data.people, status: 'new' });
        const r = preview ? { ok: true, event: now, me: test(data, 0), mates: data.mates.map((m, i) => test(m, i + 1)) }
          : await tryCall('signup', { p: { ...data, event: now.code, rid, website: f.elements.website.value, visit } });
        go.disabled = false;
        if (!r) say('網路不太穩，沒有收到回覆。請再按一次「送出報名」，不會變成兩筆。');
        else if (r.state) { now.state = r.state; draw(); }
        else if (!r.ok) say(r.message);
        else done(r, digits(data.phone), data);
      };
    }

    function done(r, phone, data_) {
      if (window.fbq && !preview) fbq('track', 'CompleteRegistration', { content_name: now.code }, { eventID: rid });
      const url = new URL(location.href), e = url.searchParams.get('e');
      url.search = ''; url.hash = '';
      if (e) url.searchParams.set('e', e);
      ['utm_source=line', 'utm_medium=share', visit.version && 'utm_content=' + visit.version].filter(Boolean).forEach(x => url.searchParams.set(...x.split('=')));
      show(box, r, { phone, mail: !!data_.email, help, url: url.href, again() { rid = uuid(); draw(); box.scrollIntoView(); } });
      box.scrollIntoView({ block: 'start' });
    }
    draw();
  }


  /* ---------- 請他加 LINE：先說有什麼好處，再寫清楚我們是誰、不會要錢，不加也可以 ---------- */
  const safe = e => e.safe ?? '我們不會在電話或 LINE 裡要您匯款，也不會問密碼或銀行資料。';   // 平常照後台「系統設定」寫的，資料庫還是舊版才用這一句
  function addLine(e, key, button, more = {}) {   // key：入場券的代碼。按了會打開官方帳號，那句話先幫他寫好
    const url = `https://line.me/R/oaMessage/${encodeURIComponent(e.line)}/?${encodeURIComponent('我要收提醒 ' + key + (PC ? '' : '（這是我的報名代碼）'))}`, end = '把寫好的那句話傳出去，就好了。';
    const say = [e.line_name && '帳號：' + e.line_name, safe(e), more.free && '不加也可以，我們會打電話或傳簡訊給您'].filter(Boolean);
    return `<div class="ec-line">${more.title ? `<p class="ec-big">${more.title}</p><p>${more.why}</p>` : ''}${PC ? `<img class="ec-qr" data-url="${esc(url)}" alt="${button}的 QR Code" hidden><p class="ec-mid"><b>${button}</b><br>用手機掃一下會打開 LINE，${end}</p>`
      : `<a class="ec-go" target="_blank" rel="noopener" href="${esc(url)}">${button}</a><p class="ec-mid">LINE 打開後，${end}</p>`}
      <ul>${say.map(t => `<li>${esc(t.replace(/。$/, ''))}</li>`).join('')}</ul></div>`;
  }
  function lineReady(box) {   // 電腦打不開 LINE，畫 QR Code 給手機掃。預覽的時候沒有真的入場券，先不要連出去
    const trial = '這是預覽，要真的報名一筆才試得到';
    box.querySelectorAll('.ec-line [data-url]').forEach(img => preview ? img.replaceWith(trial) : qr(img.dataset.url).then(c => { img.src = c.toDataURL(); img.hidden = false; }).catch(() => { img.replaceWith('QR Code 出不來，請用手機打開這一頁'); }));
    if (preview) box.querySelectorAll('.ec-line a').forEach(x => { x.onclick = ev => { ev.preventDefault(); x.nextElementSibling.textContent = trial; }; });
  }
  const TICKET = { title: '入場券和提醒，直接傳到您的 LINE', why: '當天打開 LINE 就有，不用找。', free: true };

  // 在原本的活動網頁報名完，馬上可以加 LINE。名單進了試算表，小幫手就把入場券傳給他。這一場沒有開 LINE，就什麼都不出現
  const infos = {};
  function info(code) { return infos[code] ||= tryCall('event_info', { codes: code }).then(x => (x || [])[0] || null); }   // 可以先叫一次，等一下就不用等
  async function lineBox(box, { event, id }) {
    const e = await info(event);
    if (!e || !e.claim || !e.line || !id || !window.crypto || !crypto.subtle) return false;
    const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id)));
    const key = 'fff' + Array.from(sum, x => x.toString(16).padStart(2, '0')).join('').slice(0, 9);   // 網頁不知道入場券的代碼，用報名編號算一個。資料庫用同一種算法，就找得到是哪一位
    style();
    box.className = 'ec ec-only';
    box.innerHTML = addLine(e, key, '加 LINE，收入場券', TICKET);
    lineReady(box);
    return true;
  }


  /* ---------- 入場券：報名完成的畫面，和 ?t=代碼 打開的那一頁 ---------- */
  async function ticket(box, key) {
    style();
    box.className = 'ec';
    box.innerHTML = '<p class="ec-note">正在打開入場券…</p>';
    const r = await tryCall('ticket', { ticket_key: key });
    if (!r || !r.ok) { box.innerHTML = `<p class="ec-note">${esc(r ? r.message : '暫時連不上，請過幾分鐘再打開一次。')}</p>`; return; }
    document.title = r.event.name + '入場券';
    show(box, r, { help: helper(r.event.contact) });
  }
  const pass = (name, n, pic) => `<div class="ec-gate"><b>入場證</b><span>${esc(name)}，${n} 人</span>${pic}<p>進場時給工作人員掃一下，只能進去一次</p></div>`;   // 報到之後進場還要再驗一次的活動才有
  function show(box, r, more) {   // more.phone 有值就是剛報名完；more.split 是一起報名的人分開回答
    const e = r.event, me = r.me, all = [me, ...(r.mates || [])], many = all.length > 1, link = x => EC.site + '?t=' + x.key, today = tw(Date.now()).slice(0, 10), fresh = 'phone' in more;
    const names = all.map(x => x.name).join('、'), now_ = x => [x.me, ...(x.mates || [])].map(p => (p.came || 0) + (p.in_at || '')).join(), here = x => [x.me, ...(x.mates || [])].filter(p => p.came).length, count = all.reduce((n, x) => n + x.people, 0);
    const some = !many && me.max > 1;   // some：報了好幾個人，但是只留一個人的姓名
    const wait = all.filter(x => !x.came && !['ok', 'off'].includes(x.status)), asking = me.ask && !fresh && !me.over && (wait.length > 0 || (some && more.split && !me.came)), gone = all.every(x => x.status === 'off' && !x.came);
    const first = e.confirm && !me.sure && !me.came && !me.over && !gone, queue = first && me.status === 'wait', by = me.due ? `請在 ${week(me.due)}晚上 8 點前` : '請盡快', press = PC ? '用手機掃下面的 QR Code，' : '按下面的按鈕，';   // first：還沒確認過，還不算報名完成。queue：在排候補
    const line = text => 'https://line.me/R/share?text=' + encodeURIComponent(text), mine = x => line(`${!many ? '我' : x === me ? names : x.name}的入場券\n${e.name}\n${when(e)}\n${e.place}\n${link(x)}`);
    const a = (t, href, look) => `<a class="${look || 'ec-more'}" target="_blank" rel="noopener" href="${esc(href)}">${t}</a>`;
    const b = (t, reply, look, x, num) => `<button type="button" class="${look || 'ec-more'}" data-reply="${reply}"${x ? ` data-who="${esc(x.key)}"` : ''}${num ? ` data-num="${num}"` : ''}>${t}</button>`;
    const code = x => `<img class="ec-qr" data-key="${esc(x.key)}" alt="${esc(x.name)}的入場 QR Code" hidden>`;
    const one = x => {   // 一個人一張：到了、不能來、還沒回答，或是入場 QR Code。進場要再驗一次的活動，報到完變成入場證
      const name = many ? `<b>${esc(x.name)}</b>` : '';
      if (x.came && e.gate && !x.in_at && !me.over) return pass(x.name, x.came, code(x));
      if (x.came) return `<div class="ec-in">${name}<b>${!e.gate ? '可以入場' : x.in_at ? '已經入場' : '報到完成'}</b>${x.came} 人，${x.in_at ? `${clock(x.in_at)} 入場` : `${clock(x.came_at)} 報到`}</div>`;
      if (me.over) return '';
      if (x.status === 'off') return `<div class="ec-who">${name}不能來了${b('又可以來了', 'ok', 'ec-link', x)}</div>`;
      if (x.status === 'wait') return `<div class="ec-who">${name}候補中</div>`;
      if (x.status !== 'ok') return asking ? `<div class="ec-who">${name}${b('會到', 'ok', '', x)}${b('不能來', 'off', '', x)}</div>` : '';
      return `<div class="ec-pass${many ? '' : ' ec-solo'}">${name}${code(x)}<p class="ec-mid">${e.gate ? '報到' : '入場'}時給工作人員掃一下${x.tail ? `，或報電話末三碼 <b>${esc(x.tail)}</b>` : ''}</p>${x !== me ? a(`傳給${esc(x.name)}`, mine(x)) : some ? '<button type="button" class="ec-link" data-split>人數不對，改一下</button>' : ''}</div>`;
    };
    const part = me.over && !here(r) ? '<p class="ec-big">活動已經結束，謝謝您。</p>'
      : gone ? `<p class="ec-big">收到，謝謝您告訴我們。</p><p>希望下次有機會見到您。</p>${b(many ? '我們還是會到' : '我還是會到', 'ok')}`
      : queue ? me.miss ? `<h2>還想來嗎？</h2><p>沒有收到您的回覆，位子先讓給候補的人了。還有位子的話，按一下就排進去。</p>${b('我想來', 'ok', 'ec-go')}${b('不用了', 'off')}`
        : `<p>現在是<b>候補第 ${me.place} 位</b>，有位子會馬上通知您。</p>${me.on_line ? '<p>有位子會傳到您的 LINE。</p>' : e.line ? addLine(e, me.key, '加 LINE，有位子馬上通知', { free: true }) : ''}${fresh ? '' : b('不用排了', 'off')}`
      : first && fresh && e.line && e.must && !me.noline ? `<p>先幫您記下來了。${by}${press}加 LINE，<b>報名才算完成</b>。</p>${addLine(e, me.key, '加 LINE，完成報名')}${b('我沒有 LINE', 'noline')}`
      : first && fresh && me.noline ? `<p>沒關係，${more.mail ? `我們會寄一封信給您，${by}打開信裡的連結確認就好。` : '我們會打電話或傳簡訊跟您確認，請留意。'}</p>`
      : first && fresh ? `<p>${e.line ? `${by}${press}加 LINE，就確認好了。` : more.mail ? `我們會寄一封信給您，${by}打開信裡的連結，按「${many ? `${all.length} 位都會到` : '我會到'}」。` : '我們會打電話或傳簡訊跟您確認，請留意。'}</p>${e.line ? addLine(e, me.key, '加 LINE，完成確認') + `<p class="ec-note">不用 LINE 也可以，${more.mail ? '打開我們寄給您的信，按一下就好。' : '我們會打電話或傳簡訊跟您確認。'}</p>` : ''}`
      : asking && some ? `<h2>你們會來嗎？</h2>${Array.from({ length: Math.min(4, me.max) }, (_, i) => b(i ? `只有 ${me.max - i} 個人會到` : `${me.max} 個人都會到`, 'ok', i ? '' : 'ec-go', null, me.max - i)).join('')}${b('不能來了', 'off')}`
      : asking && !(many && (more.split || wait.length < all.length)) ? `<h2>${many ? all.length + ' 位都' : '您'}會來嗎？</h2>${e.confirm && me.due ? `<p>${by}回覆，位子才會幫您留著。</p>` : ''}${b(many ? `${all.length} 位都會到` : '我會到', 'ok', 'ec-go')}${b(many ? '都不能來了' : '不能來了', 'off')}${many ? '<button type="button" class="ec-more" data-split>不是每一位都能來</button>' : ''}`
      : wait.length === all.length && !asking && !me.over ? `${e.confirm ? '<p class="ec-big">確認好了，位子幫您留著。</p>' : ''}<p>${me.ask ? '' : `活動前 ${e.ask_days} 天，`}我們會再問一次會不會來。按了「${many ? `${all.length} 位都會到` : '我會到'}」，入場 QR Code 就會出現在這裡${many ? '，一人一張' : ''}。</p>`
      : (asking ? '<h2>誰會來？</h2>' : '') + all.map(one).join('');
    const tools = first ? fresh ? '<button type="button" class="ec-more" data-again>再幫一位報名</button>' : '' : me.came || me.over || gone || asking ? ''
      : (me.on_line ? '<p class="ec-tip">活動前的提醒，會傳到您的 LINE。</p>' : e.line ? addLine(e, me.key, '加 LINE，收入場券', TICKET) : a('把入場券存到 LINE', mine(me), 'ec-go'))
        + `<div class="ec-two">${a('加入行事曆', calendar(e))}${fresh ? a('傳給朋友', line(`${e.name}\n${when(e)}\n${e.place}\n${more.url}`)) : b(many ? '都不能來了' : '不能來了', 'off')}</div>`
        + (fresh ? '<button type="button" class="ec-more" data-again>再幫一位報名</button>' : '');
    box.innerHTML = `${head(e)}${fresh ? `<h2>${queue ? '先幫您排候補' : first ? '收到了，還差一步' : '報名完成'}</h2>` : ''}
      <p class="ec-big">${esc(names)}，${count} 人<br><small>報名編號 ${esc(me.no)}${r.with ? `，${esc(r.with)}幫您報名的` : ''}</small></p>
      ${fresh && e.thanks ? `<p>${esc(e.thanks)}</p>` : ''}${part}
      ${more.phone ? `<p class="ec-phone">我們會用 <b>${esc(dash(more.phone))}</b> 聯絡您。<button type="button" class="ec-link" data-fix>打錯了，改一下</button></p>` : ''}
      ${tools}<p class="ec-say" role="status">${esc(r.message)}</p>${more.help || ''}`;

    const say = t => { box.querySelector('.ec-say').textContent = t; }, on = (sel, f) => { const el = box.querySelector(sel); if (el) el.onclick = f; };
    const send = async (data, next) => {   // 回答會不會來、改電話
      if (preview) return say('這是預覽，不會真的送出');
      say('請等一下…');
      const x = await tryCall('ticket', { ticket_key: me.key, ...data });
      if (x) show(box, x, next || more); else say('網路不太穩，請再按一次。');
    };
    box.querySelectorAll('[data-reply]').forEach(el => { el.onclick = () => send({ reply: el.dataset.reply, who: el.dataset.who, num: +el.dataset.num || undefined }, some ? { ...more, split: false } : more); });
    on('[data-again]', more.again);
    on('[data-split]', () => show(box, r, { ...more, split: true }));
    on('[data-fix]', () => {
      box.querySelector('.ec-phone').innerHTML = `<label class="ec-f"><span>正確的電話</span><input type="tel" inputmode="tel" maxlength="20" value="${esc(more.phone)}"></label><button type="button" class="ec-more">改好了</button>`;
      const input = box.querySelector('.ec-phone input');
      input.focus();
      on('.ec-phone button', () => { const phone = digits(input.value); send({ new_phone: phone }, { ...more, phone }).then(() => {}); });
    });
    lineReady(box);
    const pics = box.querySelectorAll('.ec-qr[data-key]');
    pics.forEach(img => qr(link({ key: img.dataset.key })).then(c => { img.src = c.toDataURL(); img.hidden = false; }).catch(() => {}));   // 小工具拿不到也沒關係，報末三碼就好
    clearInterval(show.timer);
    if (pics.length && e.day === today) show.timer = setInterval(async () => {   // 活動當天開著入場券，工作人員一掃，畫面就變成「可以入場」或入場證
      if (document.hidden || !pics[0].isConnected) return;
      const x = await call('ticket', { ticket_key: me.key }).catch(() => null);
      if (x && x.me && now_(x) !== now_(r)) show(box, x, more);
    }, 6000);
  }


  /* ---------- 門口自己報到：?c=代碼，印成 QR Code 貼在門口 ---------- */
  async function door(box, key) {
    style();
    box.className = 'ec';
    const e = await tryCall('share_view', { link: key });
    if (!e || !e.ok) { box.innerHTML = `<p class="ec-note">${esc(e ? e.message : '暫時連不上，請直接找服務台。')}</p>`; return; }
    document.title = e.name + '報到';
    const form_ = (msg, phone) => {
      box.innerHTML = `${head(e)}${e.today ? `<form novalidate><label class="ec-f"><span>報名時留的電話</span><input name="phone" type="tel" inputmode="tel" maxlength="20" value="${esc(phone)}"></label>
        <button class="ec-go">報到</button><p class="ec-say" role="status">${esc(msg)}</p></form>` : `<p class="ec-big">活動當天才能報到</p><p>${esc(when(e))}</p>`}`;
      const f = box.querySelector('form');
      if (f) f.onsubmit = ev => { ev.preventDefault(); go(f.elements.phone.value); };
    };
    const passes = r => (r.pass || []).length ? `<p>${r.pass.length > 1 ? '入場證一人一張。' : ''}先截圖，進場時比較快。</p>${r.pass.map(x => pass(x.name, x.people, `<img class="ec-qr" data-code="${esc(x.code)}" alt="${esc(x.name)}的入場證" hidden>`)).join('')}` : '';   // 進場要再驗一次的活動，報到完給他入場證
    const paint = () => box.querySelectorAll('[data-code]').forEach(img => qr(`${EC.site}?g=${img.dataset.code}`).then(c => { img.src = c.toDataURL(); img.hidden = false; }).catch(() => { img.replaceWith('QR Code 出不來，請跟入口的工作人員說電話末三碼'); }));
    const pick = (r, phone) => {   // 同一支電話有好幾位：點名字，可以點好幾位，再按確定。只剩一位沒到的，先幫他點好
      const only = r.list.length === 1;
      box.innerHTML = `${head(e)}<h2>${r.again ? `您報到過了，還有 ${r.people} 位沒到` : '今天誰到了？'}</h2><p>${only ? '到了就按「確定」。' : '點名字，可以點好幾位，再按「確定」。'}</p><form novalidate>${r.list.map(x => `
        <div><label class="ec-pick ec-wide ec-tick"><input type="checkbox" value="${esc(x.key)}"${only ? ' checked' : ''}><span>${esc(x.name)}<b>${x.off ? '說過不來' : x.people > 1 ? `報 ${x.people} 人` : ''}</b></span></label>${x.people > 1 ? `
          <label class="ec-f ec-many"${only ? '' : ' hidden'}><span>到了幾位</span><select>${Array.from({ length: x.people + 1 }, (_, i) => `<option${i + 1 === x.people ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>` : ''}</div>`).join('')}
        <button class="ec-go">確定，報到</button><p class="ec-say" role="status"></p></form><button type="button" class="ec-more">${r.again ? '還沒到' : '電話打錯了，重新填'}</button>${passes(r)}`;
      paint();
      const f = box.querySelector('form'), all = [...f.querySelectorAll('input')], num = el => el.closest('div').querySelector('select');
      f.onchange = () => { all.forEach(el => { const s = num(el); if (s) s.closest('label').hidden = !el.checked; }); f.querySelector('.ec-say').textContent = ''; };
      f.onsubmit = ev => {
        ev.preventDefault();
        const on = all.filter(el => el.checked);
        if (!on.length) { f.querySelector('.ec-say').textContent = '請先點名字'; return; }
        go(phone, { who: Object.fromEntries(on.map(el => [el.value, num(el) ? +num(el).value : 1])) });
      };
      box.querySelector('.ec-more').onclick = () => form_('');
    };
    const go = async (phone, more) => {
      const say = box.querySelector('.ec-say');
      if (say) say.textContent = '請等一下…';
      const r = await tryCall('check_in', { link: key, phone, ...more });
      if (!r || !r.ok) return form_(r ? r.message : '網路不太穩，請再按一次，或直接找服務台。', phone);
      if (!r.came && r.list) return pick(r, phone);
      if (!r.came) {   // 只留一個人的姓名，報了好幾位：先問到了幾位。again 是他自己報到過了，還有人沒到
        box.innerHTML = `${head(e)}<h2>${r.again ? `您報到過了，還有 ${r.people} 位沒到` : '今天來幾位？'}</h2><p>${r.again ? '現在到了嗎？' : `您報名 ${r.people} 人`}</p><div class="ec-row">${
          Array.from({ length: r.people + (r.again ? 0 : 1) }, (_, i) => `<button type="button" class="ec-more" data-n="${i + 1}">${i + 1} ${r.again ? '位到了' : '人'}</button>`).join('')}${r.again ? '<button type="button" class="ec-more" data-n="0">還沒到</button>' : ''}</div>${passes(r)}`;
        paint();
        box.querySelectorAll('[data-n]').forEach(b => { b.onclick = () => +b.dataset.n ? go(phone, { n: +b.dataset.n }) : form_(''); });
        return;
      }
      box.innerHTML = `${head(e)}<div class="ec-in"><b>報到完成${e.gate ? '' : '，請入場'}</b>${esc(r.name)}，${r.came} 人，${clock(r.came_at)}</div>${passes(r)}${r.left ? `<p>還有 ${r.left} 位沒到，到了再掃一次就好。</p>` : ''}<button type="button" class="ec-more">再報到一位</button>`;
      box.querySelector('button').onclick = () => form_('');
      paint();
    };
    form_('');
  }


  /* ---------- 活動回饋：?f=活動代碼，活動結束時請大家掃 ---------- */
  async function survey(box, code) {
    style(); box.className = 'ec'; box.innerHTML = '<p class="ec-note">正在打開問卷…</p>';
    const r = await tryCall('feedback', { ev: code });
    if (!r || !r.ok) { box.innerHTML = `<p class="ec-note">${esc(r ? r.message : '暫時連不上，請過幾分鐘再打開一次。')}</p>`; return; }
    const e = r.event, roles = [...new Set(r.back.map(q => q.who || ''))];
    document.title = e.name + '回饋';
    const pick = () => {
      box.innerHTML = `${head(e)}<h2>誰來填？</h2>${roles.map(w => `<button type="button" class="ec-more" data-w="${esc(w)}">我是${esc(w)}</button>`).join('')}`;
      box.querySelectorAll('[data-w]').forEach(b => { b.onclick = () => ask(b.dataset.w); });
    };
    const ask = who => {
      const list = r.back.filter(q => (q.who || '') === who), key = uuid();   // key：這份問卷的編號，重送也只算一份
      box.innerHTML = `${head(e)}${!r.open && !preview ? '<p class="ec-tip">活動當天才會開始收，現在只是先看看。</p>' : ''}<form novalidate>${list.map((q, i) => q.options ? `<fieldset><legend>${esc(q.q)}</legend>${q.options.map(o => `<label class="ec-pick ec-wide"><input type="radio" name="q${i}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join('')}</fieldset>`
        : `<label class="ec-f"><span>${esc(q.q)} <small>可以不填</small></span><textarea name="q${i}" maxlength="300" rows="4"></textarea></label>`).join('')}<input name="website" class="ec-trap" tabindex="-1" autocomplete="off" aria-hidden="true"><p class="ec-note">不用留姓名電話。</p><button class="ec-go">送出</button><p class="ec-say" role="status"></p></form>`;
      if (roles.length > 1) box.scrollIntoView({ block: 'start' });
      const f = box.querySelector('form'), say = t => { f.querySelector('.ec-say').textContent = t; };
      f.onsubmit = async ev => {
        ev.preventDefault();
        const answers = {}; list.forEach((q, i) => { const v = f.elements['q' + i].value.trim(); if (v) answers[q.q] = v; });
        const miss = list.findIndex((q, i) => q.options && !q.own && !f.elements['q' + i].value);   // own：可以不選的
        if (miss >= 0) { say(`還沒選「${list[miss].q}」`); f.elements['q' + miss][0].focus(); return; }
        const go = f.querySelector('.ec-go'); go.disabled = true; say('正在送出…');
        const x = preview ? { ok: true } : await tryCall('feedback', { ev: code, p: { key, who, answers, website: f.elements.website.value } });
        go.disabled = false;
        if (!x) return say('網路不太穩，請再按一次，不會變成兩份。');
        if (!x.ok) return say(x.message);
        box.innerHTML = `${head(e)}<h2>收到了，謝謝您</h2><p>您的想法，會讓下一場更好。</p>${roles.filter(w => w !== who).map(w => `<button type="button" class="ec-more" data-w="${esc(w)}">換${esc(w)}填</button>`).join('')}`;
        box.querySelectorAll('[data-w]').forEach(b => { b.onclick = () => ask(b.dataset.w); });
      };
    };
    if (roles.length > 1) pick(); else ask(roles[0]);
  }

  /* ---------- 小工具：QR Code、行事曆、樣式 ---------- */
  const tools = {};
  function tool(url, integrity) {   // 要用到時才去拿別人寫好的小工具，integrity 是指紋，檔案被動過手腳就不會執行
    return tools[url] ||= new Promise((ok, no) => {
      const s = document.createElement('script');
      Object.assign(s, { src: 'https://cdn.jsdelivr.net/npm/' + url, crossOrigin: 'anonymous', integrity, onload: ok, onerror() { delete tools[url]; no(new Error('QR Code 小工具拿不到，請看一下網路')); } });
      document.head.append(s);
    });
  }
  async function qr(text) {   // 把網址畫成 QR Code（qrcode-generator，MIT 授權）
    if (!window.qrcode) await tool('qrcode-generator@1.4.4/qrcode.js', 'sha384-8FWZA6BGMXhsfO+BLtrJK0We6gg5o1JyO8xQm6peWDEUs17ACA5ziE/NIAkl9z2k');
    const q = window.qrcode(0, 'M'), c = document.createElement('canvas');
    q.addData(text); q.make();
    const n = q.getModuleCount(), size = Math.ceil(900 / (n + 8)), g = c.getContext('2d');
    c.width = c.height = (n + 8) * size;
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 4) * size, (y + 4) * size, size, size);
    return c;
  }
  function calendar(e) {   // 蘋果手機用行事曆檔，其他手機用 Google 行事曆
    const utc = t => new Date(`${e.day}T${t}:00+08:00`).toISOString().replace(/[-:]|\.000/g, ''), from = utc(e.time), to = utc(e.end || e.time), text = t => t.replace(/[\\;,]/g, '\\$&');
    if (!/iPhone|iPad|Macintosh/.test(navigator.userAgent)) {
      return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(e.name)}&dates=${from}/${to}&location=${encodeURIComponent(e.place)}`;
    }
    return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//event-center//TW', 'BEGIN:VEVENT', 'UID:' + e.code + '@event-center',
      'DTSTAMP:' + from, 'DTSTART:' + from, 'DTEND:' + to, 'SUMMARY:' + text(e.name), 'LOCATION:' + text(e.place), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'));
  }

  function style() {
    if (document.getElementById('ec-style')) return;
    const s = document.createElement('style');
    s.id = 'ec-style';
    s.textContent = `
.ec{box-sizing:border-box;max-width:560px;margin:0 auto;padding:26px 24px;background:#fff;color:#10201c;border-radius:16px;font-size:18px;line-height:1.6;text-align:left;overflow:hidden}
.ec *{box-sizing:border-box}.ec p{margin:0 0 14px}.ec h1,.ec h2{margin:0 0 6px;font-size:28px;line-height:1.25}.ec [hidden]{display:none!important}
.ec input,.ec select,.ec button{font:inherit;color:inherit}.ec label,.ec legend,.ec h1,.ec h2,.ec p{color:inherit}.ec .ec-note{color:#4b5b55}.ec .ec-say{color:#a83018}.ec small{display:inline;font-size:15px;font-weight:400;color:#4b5b55}
.ec-head{display:grid;grid-template-columns:auto 1fr;gap:18px;align-items:center;margin:-26px -24px 24px;padding:24px;background:var(--ec-main,#00463c);color:#fff}.ec .ec-head p{margin:0}.ec .ec-head a{color:inherit;white-space:nowrap}
.ec-date{min-width:84px;padding:10px 8px;border-radius:12px;background:var(--ec-soft,#e4f5c4);color:#10201c;text-align:center;font-size:15px;line-height:1.35}.ec-date b{display:block;font-size:26px}
.ec form{display:grid;gap:18px;margin:0}.ec fieldset{border:0;margin:0 0 4px;padding:0;min-width:0}.ec legend{padding:0;margin-bottom:4px;font-weight:700}
.ec-f{display:grid;gap:5px;font-weight:700}.ec .ec-f,.ec .ec-agree,.ec .ec-pick{margin:0!important}.ec .ec-wide{margin-top:8px!important}.ec .ec-note a{color:inherit;white-space:nowrap}
.ec-f input,.ec-f select{width:100%;height:56px;padding:0 16px;border:1.5px solid #7b8a84;border-radius:12px;background:#fff;font-weight:400}
.ec-f input::placeholder{color:#5f6e68}
.ec-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(88px,1fr));gap:10px}
.ec-pick{position:relative;display:block;cursor:pointer}.ec-pick input{position:absolute;top:0;left:0;opacity:0;width:100%;height:100%;margin:0;cursor:pointer}
.ec-pick span{display:flex;align-items:center;justify-content:center;min-height:56px;padding:8px 16px;border:2px solid #b3beb8;border-radius:12px;font-weight:700}
.ec-pick input:checked+span{border-color:var(--ec-main,#00594b);background:var(--ec-soft,#e4f5c4)}.ec-pick input:disabled+span{background:#e8ecea;color:#404c47}
.ec-wide span{justify-content:space-between;gap:12px}.ec-wide b{white-space:nowrap}
.ec-tick span{justify-content:flex-start;font-size:20px}.ec-tick b{margin-left:auto;font-size:16px;font-weight:400}.ec-tick span::before{content:"";display:grid;place-items:center;flex:none;width:30px;height:30px;border:2px solid #7b8a84;border-radius:8px;background:#fff}.ec-tick input:checked+span::before{content:"✓";border-color:var(--ec-main,#00594b);background:var(--ec-main,#00594b);color:#fff}.ec .ec-many{margin:8px 0 4px 42px!important}
.ec-agree{display:grid;grid-template-columns:28px 1fr;gap:12px;cursor:pointer}.ec-agree input{width:28px;height:28px;margin:0;accent-color:var(--ec-main,#00594b)}
.ec-go,.ec-more{display:flex;align-items:center;justify-content:center;width:100%;min-height:60px;border-radius:12px;font-size:20px!important;cursor:pointer;text-decoration:none}
.ec .ec-go,.ec .ec-more{font-weight:700}.ec .ec-go{border:0;background:var(--ec-main,#00594b);color:#fff}.ec .ec-go:disabled{opacity:.6}.ec .ec-more{margin:12px 0;border:2px solid currentColor;background:none;color:inherit}
.ec-say{min-height:29px;margin:0!important;font-weight:700}.ec-big~.ec-say:empty{display:none}.ec-big{font-size:22px;font-weight:700}
.ec-two{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}.ec .ec-two .ec-more{font-size:18px!important}.ec-two+.ec-more{margin-top:0}
.ec .ec-mate{display:grid;gap:14px;padding:16px;border-radius:14px;background:var(--ec-soft,#e4f5c4);color:#10201c}.ec .ec-mate>b{font-size:20px}.ec .ec-mate small{color:#33423c}
.ec-who{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;padding:10px 0;border-top:1px solid #d9e0dc;font-size:20px}.ec-who b{flex:1 1 100%}.ec .ec-who .ec-more{flex:1;margin:0;min-height:54px;width:auto}
.ec-pass{padding:16px 0 4px;border-top:1px solid #d9e0dc}.ec-pass.ec-solo{padding:0;border:0}.ec-pass>b{display:block;margin-bottom:8px;text-align:center;font-size:22px}.ec .ec-pass .ec-link{display:block;margin:0 auto 18px}
.ec-in{margin:4px 0 16px;padding:26px 16px;border-radius:14px;background:#0b7a4b;color:#fff;text-align:center;font-size:20px}.ec-in b{display:block;font-size:32px;line-height:1.3}.ec-gate{margin:0 0 16px;padding:0 16px 2px;border:3px solid #0b7a4b;border-radius:14px;text-align:center;font-size:20px;overflow:hidden}.ec-gate>b{display:block;margin:0 -16px 12px;padding:8px;background:#0b7a4b;color:#fff;font-size:24px}.ec-gate>span{display:block;font-weight:700}
.ec-line{margin:0 0 16px;padding:20px 18px 6px;border:2px solid var(--ec-main,#00594b);border-radius:14px;background:var(--ec-soft,#e4f5c4);color:#10201c}.ec .ec-line p{margin-bottom:12px}.ec-line .ec-big{font-size:22px!important}.ec-line .ec-go+p{margin-top:10px}.ec .ec-line .ec-qr{padding:8px;background:#fff;border-radius:12px}
.ec .ec-line ul{list-style:none;margin:0 0 12px;padding:12px 0 0;border-top:1px solid #b7cda6}.ec .ec-line li{position:relative;margin:0 0 6px;padding-left:28px}.ec .ec-line li::before{content:"✓";position:absolute;left:2px;font-weight:700;color:var(--ec-main,#00594b)}.ec.ec-only{max-width:none;margin:20px 0;padding:0;background:none;overflow:visible}
.ec-qr{display:block;width:min(270px,100%);margin:0 auto 10px;image-rendering:pixelated}.ec .ec-mid{text-align:center}
.ec .ec-link{padding:0;border:0;background:none;font-weight:700;text-decoration:underline;text-underline-offset:4px;cursor:pointer}
.ec .ec-tip{padding:14px 16px;border-radius:12px;background:var(--ec-soft,#e4f5c4);color:#10201c}.ec textarea{width:100%;padding:12px 16px;border:1.5px solid #7b8a84;border-radius:12px;background:#fff;color:inherit;font:inherit;font-weight:400}
.ec-stop{font-size:30px;font-weight:700}.ec-trap{position:absolute!important;left:-9999px;width:1px;height:1px}
.ec input:focus-visible,.ec select:focus-visible,.ec button:focus-visible,.ec a:focus-visible,.ec-pick input:focus-visible+span{outline:3px solid #10201c;outline-offset:2px}`;
    document.head.appendChild(s);
  }


  /* ---------- 網頁一打開就把表放在貼那一行的地方 ---------- */
  if (tag && tag.dataset.event) {
    const start = () => {
      const box = document.createElement('div');
      if (document.body.contains(tag)) tag.before(box); else (document.getElementById('signup') || document.body).appendChild(box);
      if (!document.getElementById('signup')) box.id = 'signup';
      mount(box, tag.dataset.event, { contact: tag.dataset.contact, title: 'title' in tag.dataset });
    };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  }
})();
