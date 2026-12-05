/* 出現ギミック: 視界に入った文章ブロックだけを段階表示する */
(function () {
  var els = document.querySelectorAll('.rv');
  if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    els.forEach(function (el) { el.classList.add('on'); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) {
        e.target.classList.add('on');
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.3 });
  els.forEach(function (el) { io.observe(el); });
})();

/* Vべる: 実データ配信 JSON の取得と番組表・各パネル描画 */
(() => {
  const API_URLS = [
    'https://vberu-streams.mono0261.workers.dev/',
    'https://script.google.com/macros/s/AKfycbyExVYmwqJHGaPH7h0oDlYWfXNy9AZWE0TycveNSjELPKs8_qLj0mOLtxdGkQrhLnBKOQ/exec',
  ];
  const REFRESH_MS = 5 * 60 * 1000;
  const TZ = 'Asia/Tokyo';
  const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'];

  const MEMBERS = [
    { id: 'UCt7_srJeiw55kTcK7M9ID6g', name: '音霊 魂子', color: '#9575CD' },
    { id: 'UC7wZb5INldbGweowOhBIs8Q', name: '石狩 あかり', color: '#FF8A65' },
    { id: 'UCs-lYkwb-NYKE9_ssTRDK3Q', name: '山黒 音玄', color: '#9E9E9E' },
    { id: 'UCXXnWssOLdB2jg-4CznteAA', name: '栗駒 こまる', color: '#FFF176' },
    { id: 'UCyY6YeINiwQoA-FnmdQCkug', name: '千代浦 蝶美', color: '#F06292' },
    { id: 'UCFvEuP2EDkvrgJpHI6-pyNw', name: '我部 りえる', color: '#FFCDD2' },
    { id: 'UCAHXqn4nAd2j3LRu1Qyi_JA', name: 'エトラ', color: '#FFCC80' },
    { id: 'UCmiYJycZXBGc4s_zjIRUHhQ', name: '春雨 麗女', color: '#64B5F6' },
    { id: 'UC1sBUU-y9FlHNukwsrR4bmA', name: 'ぷわぷわぽぷら', color: '#FFD54F' },
    { id: 'UCIwHOJn_3QjBTwQ_gNj7WRA', name: '萌実', color: '#AED581' },
    { id: 'UCxy3KNlLQiN64tikKipnQNg', name: '月赴 ゐぶき', color: '#8D6E63' },
    { id: 'UCdi5pj0MDQ-3LFNUFIFmD8w', name: 'うる虎 がーる', color: '#FFB74D' },
    { id: 'UCXXlhNCp1EPbDQ2pzmmy9aw', name: '八十科 むじな', color: '#90A4AE' },
    { id: 'UCPLeqi7rIqS9uY4_TrSUOMg', name: 'あおぎり高校 公式', color: '#29B6F6' }
  ];
  const MEMBER_MAP = new Map(MEMBERS.map((m) => [m.id, m]));

  const jstFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });

  function getJstParts(input) {
    const d = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(d.getTime())) return null;
    const parts = {};
    for (const p of jstFormatter.formatToParts(d)) {
      if (p.type !== 'literal') parts[p.type] = p.value;
    }
    const y = Number(parts.year);
    const m = Number(parts.month);
    const day = Number(parts.day);
    const dow = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
    return {
      year: parts.year,
      month: parts.month,
      day: parts.day,
      yNum: y,
      mNum: m,
      dNum: day,
      hour: parts.hour,
      minute: parts.minute,
      dowNum: dow,
      dow: WEEKDAYS_JA[dow],
      dateKey: `${parts.year}-${parts.month}-${parts.day}`
    };
  }

  function formatHHMM(iso) {
    const p = getJstParts(iso);
    return p ? `${p.hour}:${p.minute}` : '--:--';
  }

  function formatHH00(iso) {
    const p = getJstParts(iso);
    return p ? `${p.hour}:00` : '--:00';
  }

  function formatMDHHMM(iso) {
    const p = getJstParts(iso);
    return p ? `${p.mNum}/${p.dNum} ${p.hour}:${p.minute}` : '--/-- --:--';
  }

  function formatRelative(iso) {
    const t = Date.parse(iso);
    if (Number.isNaN(t)) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (diffSec < 3600) {
      return `${Math.max(1, Math.floor(diffSec / 60))}分前`;
    }
    if (diffSec < 86400) {
      return `${Math.floor(diffSec / 3600)}時間前`;
    }
    return `${Math.floor(diffSec / 86400)}日前`;
  }

  function formatDuration(isoDur) {
    if (typeof isoDur !== 'string') return '';
    const m = isoDur.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
    if (!m) return '';
    const h = Number(m[1] || 0);
    const min = Number(m[2] || 0);
    const sec = Number(m[3] || 0);
    if (h === 0 && min === 0 && sec === 0) return '';
    const pad = (n) => String(n).padStart(2, '0');
    if (h > 0) return `${h}:${pad(min)}:${pad(sec)}`;
    return `${min}:${pad(sec)}`;
  }

  function statusLabel(status) {
    if (status === 'live') return '●LIVE';
    if (status === 'upcoming') return '予定';
    return 'アーカイブ';
  }

  function pillInfo(status) {
    if (status === 'live') return { cls: 'app-card-pill app-card-pill--live', text: '配信中' };
    if (status === 'upcoming') return { cls: 'app-card-pill app-card-pill--upcoming', text: '配信予定' };
    return { cls: 'app-card-pill app-card-pill--ended', text: 'アーカイブ' };
  }

  function timeMs(item) {
    const t = Date.parse(item && item.scheduledStartTime);
    return Number.isNaN(t) ? 0 : t;
  }

  function partitionItems(items) {
    const live = [];
    const upcoming = [];
    const ended = [];
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      if (item.status === 'live') live.push(item);
      else if (item.status === 'upcoming') upcoming.push(item);
      else if (item.status === 'ended') ended.push(item);
    }
    live.sort((a, b) => timeMs(a) - timeMs(b));
    upcoming.sort((a, b) => timeMs(a) - timeMs(b));
    ended.sort((a, b) => timeMs(b) - timeMs(a));
    return { live, upcoming, ended };
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    if (tag === 'img') {
      node.classList.add('fade-img');
      const mark = () => {
        node.classList.add('is-loaded');
        if (node.parentElement) node.parentElement.classList.add('is-loaded');
      };
      node.addEventListener('load', mark);
      node.addEventListener('error', mark);
      if (node.complete && node.naturalWidth > 0) mark();
    }
    return node;
  }

  function createIconBtn(kind) {
    const NS = 'http://www.w3.org/2000/svg';
    const btn = el('span', `app-card-btn app-card-btn--${kind}`);
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');

    if (kind === 'cal') {
      const rect = document.createElementNS(NS, 'rect');
      rect.setAttribute('x', '3');
      rect.setAttribute('y', '4');
      rect.setAttribute('width', '18');
      rect.setAttribute('height', '18');
      rect.setAttribute('rx', '2');
      svg.appendChild(rect);
      for (const [x1, y1, x2, y2] of [
        ['16', '2', '16', '6'],
        ['8', '2', '8', '6'],
        ['3', '10', '21', '10'],
        ['12', '14', '12', '18'],
        ['10', '16', '14', '16']
      ]) {
        const line = document.createElementNS(NS, 'line');
        line.setAttribute('x1', x1);
        line.setAttribute('y1', y1);
        line.setAttribute('x2', x2);
        line.setAttribute('y2', y2);
        svg.appendChild(line);
      }
    } else {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', 'M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20');
      svg.appendChild(path);
      for (const [x1, y1, x2, y2] of [
        ['9', '7', '16', '7'],
        ['9', '11', '16', '11']
      ]) {
        const line = document.createElementNS(NS, 'line');
        line.setAttribute('x1', x1);
        line.setAttribute('y1', y1);
        line.setAttribute('x2', x2);
        line.setAttribute('y2', y2);
        svg.appendChild(line);
      }
    }
    btn.appendChild(svg);
    return btn;
  }

  function buildAppCard(item) {
    const card = el('div', 'app-card');
    const head = el('div', 'app-card-head');

    const avatar = el('img', 'app-card-avatar');
    avatar.src = (item && item.channelThumbnailUrl) || 'assets/icon.png';
    avatar.alt = (item && item.channelTitle) || '';
    avatar.loading = 'eager';
    head.appendChild(avatar);

    head.appendChild(el('span', 'app-card-ch', (item && item.channelTitle) || 'Vべる'));

    if (item && item.status === 'live') {
      head.appendChild(el('span', 'app-card-live-badge', 'LIVE'));
    }

    const timeText = !item
      ? '--/-- --:--'
      : item.status === 'upcoming'
        ? formatMDHHMM(item.scheduledStartTime)
        : formatRelative(item.scheduledStartTime);
    head.appendChild(el('span', 'app-card-time', timeText));
    card.appendChild(head);

    const thumbWrap = el('div', 'app-card-thumb');
    const thumb = el('img');
    thumb.src = (item && item.thumbnailUrl) || 'assets/thumb-sing.svg';
    thumb.alt = (item && item.title) || '配信サムネイル';
    thumb.loading = 'eager';
    thumbWrap.appendChild(thumb);

    const pill = pillInfo(item ? item.status : 'upcoming');
    thumbWrap.appendChild(el('span', pill.cls, pill.text));
    card.appendChild(thumbWrap);

    card.appendChild(el('p', 'app-card-title', (item && item.title) || '配信スケジュール'));

    const foot = el('div', 'app-card-foot');
    foot.setAttribute('aria-hidden', 'true');
    foot.appendChild(createIconBtn('cal'));
    foot.appendChild(createIconBtn('memo'));
    card.appendChild(foot);

    return card;
  }

  let notifShown = false;

  function renderGuideStrip(live, upcoming, ended, isInitial) {
    const strip = document.querySelector('.guide-strip');
    if (!strip) return;
    const slotsWrap = strip.querySelector('.guide-slots');
    const timesWrap = strip.querySelector('.guide-times');
    const items = [...live, ...upcoming, ...ended].slice(0, 4);
    if (!items.length) return;

    if (slotsWrap) {
      slotsWrap.textContent = '';
      const tones = ['', 'guide-slot--tone2', 'guide-slot--tone3', 'guide-slot--tone4'];
      items.forEach((item, idx) => {
        const isLive = item.status === 'live';
        const cls = isLive ? 'guide-slot guide-slot--live' : `guide-slot ${tones[idx] || ''}`.trim();
        const slot = el('div', cls);
        slot.appendChild(el('span', 'guide-time', formatHHMM(item.scheduledStartTime)));
        slot.appendChild(el('span', 'guide-prog', item.title || ''));
        slot.appendChild(el('span', isLive ? 'guide-live' : 'guide-badge', statusLabel(item.status)));
        slotsWrap.appendChild(slot);
      });
    }

    if (timesWrap) {
      timesWrap.textContent = '';
      items.forEach((item) => {
        timesWrap.appendChild(el('span', 'guide-tick', formatHH00(item.scheduledStartTime)));
      });
    }

    if (isInitial && !notifShown && live.length > 0) {
      const notif = strip.querySelector('.guide-notif');
      if (notif) {
        const titleEl = notif.querySelector('.guide-notif-title');
        const textEl = notif.querySelector('.guide-notif-text');
        if (titleEl) titleEl.textContent = '配信中';
        if (textEl) textEl.textContent = live[0].title || '';
        notifShown = true;
        notif.classList.add('show');
        setTimeout(() => notif.classList.remove('show'), 5500);
      }
    }
  }

  function renderHeroAppCard(rep) {
    const wrap = document.getElementById('hero-app-card');
    if (!wrap) return;
    wrap.textContent = '';
    wrap.appendChild(buildAppCard(rep));
  }

  function renderFeatureAppCard(nextItem) {
    const wrap = document.getElementById('feature-app-card');
    if (!wrap || !nextItem) return;
    wrap.textContent = '';
    wrap.appendChild(buildAppCard(nextItem));
  }

  function renderMonthCal(items) {
    const cal = document.getElementById('feature-month-cal');
    const grid = document.getElementById('feature-month-cal-grid');
    if (!cal || !grid) return;

    const today = getJstParts(new Date());
    if (!today) return;
    const year = today.yNum;
    const month = today.mNum;

    const titleEl = cal.querySelector('.month-cal-title');
    if (titleEl) titleEl.textContent = `${year}年 ${month}月`;

    const byDate = new Map();
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const p = getJstParts(item.scheduledStartTime);
      if (!p) continue;
      if (!byDate.has(p.dateKey)) {
        byDate.set(p.dateKey, { mNum: p.mNum, dNum: p.dNum, items: [], channels: new Map() });
      }
      const bucket = byDate.get(p.dateKey);
      bucket.items.push(item);
      if (item.channelThumbnailUrl && bucket.channels.size < 3) {
        const chKey = item.channelId || item.channelTitle || item.channelThumbnailUrl;
        if (!bucket.channels.has(chKey)) {
          const member = MEMBER_MAP.get(item.channelId);
          bucket.channels.set(chKey, {
            url: item.channelThumbnailUrl,
            title: item.channelTitle || '',
            color: member ? member.color : '#9575CD'
          });
        }
      }
    }

    const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const prevMonthDays = new Date(Date.UTC(year, month - 1, 0)).getUTCDate();
    const totalCells = Math.ceil((firstDow + daysInMonth) / 7) * 7;

    const pad2 = (n) => String(n).padStart(2, '0');
    grid.textContent = '';
    for (let i = 0; i < totalCells; i++) {
      let dayNum;
      let isOutside = false;
      let cellKey = '';

      if (i < firstDow) {
        dayNum = prevMonthDays - firstDow + 1 + i;
        isOutside = true;
      } else if (i >= firstDow + daysInMonth) {
        dayNum = i - (firstDow + daysInMonth) + 1;
        isOutside = true;
      } else {
        dayNum = i - firstDow + 1;
        cellKey = `${year}-${pad2(month)}-${pad2(dayNum)}`;
      }

      const cell = el('div', 'month-cal-cell');
      if (isOutside) cell.classList.add('is-outside');
      if (cellKey === today.dateKey) cell.classList.add('is-today');

      cell.appendChild(el('span', 'month-cal-day', dayNum));

      const bucket = cellKey ? byDate.get(cellKey) : null;
      if (bucket && bucket.channels.size > 0) {
        const avs = el('div', 'month-cal-avatars');
        for (const ch of bucket.channels.values()) {
          const img = el('img', 'month-cal-av');
          img.src = ch.url;
          img.alt = ch.title;
          img.loading = 'eager';
          img.style.setProperty('--mc', ch.color);
          avs.appendChild(img);
        }
        cell.appendChild(avs);
      }
      grid.appendChild(cell);
    }

    const sumDateEl = document.getElementById('cal-summary-date');
    const sumCountEl = document.getElementById('cal-summary-count');
    const sumMiniEl = document.getElementById('cal-summary-mini');

    let targetKey = today.dateKey;
    let targetBucket = byDate.get(targetKey);
    if (!targetBucket || targetBucket.items.length === 0) {
      const futureKeys = Array.from(byDate.keys()).filter((k) => k > today.dateKey).sort();
      if (futureKeys.length > 0) {
        targetKey = futureKeys[0];
        targetBucket = byDate.get(targetKey);
      } else {
        const pastKeys = Array.from(byDate.keys()).sort();
        if (pastKeys.length > 0) {
          targetKey = pastKeys[pastKeys.length - 1];
          targetBucket = byDate.get(targetKey);
        }
      }
    }

    if (targetBucket && targetBucket.items.length > 0) {
      if (sumDateEl) sumDateEl.textContent = `${targetBucket.mNum}月${targetBucket.dNum}日の配信スケジュール`;
      if (sumCountEl) sumCountEl.textContent = `${targetBucket.items.length}件`;
      if (sumMiniEl) {
        sumMiniEl.textContent = '';
        const first = targetBucket.items[0];
        const av = el('img', 'month-cal-mini-av');
        av.src = first.channelThumbnailUrl || 'assets/icon.png';
        av.alt = first.channelTitle || '';
        av.loading = 'eager';
        sumMiniEl.appendChild(av);
        sumMiniEl.appendChild(el('span', 'month-cal-mini-title', first.title || ''));
        sumMiniEl.appendChild(el('span', 'month-cal-mini-time', formatHHMM(first.scheduledStartTime)));
      }
    } else {
      if (sumDateEl) sumDateEl.textContent = `${today.mNum}月${today.dNum}日の配信スケジュール`;
      if (sumCountEl) sumCountEl.textContent = '0件';
      if (sumMiniEl) sumMiniEl.textContent = '';
    }
  }

  function renderStreamsPanel(live, upcoming, ended) {
    const list = document.getElementById('screen-streams-list');
    if (!list) return;
    const ordered = [...live, ...upcoming, ...ended].slice(0, 2);
    if (!ordered.length) return;
    list.textContent = '';
    for (const item of ordered) {
      list.appendChild(buildAppCard(item));
    }
  }

  function renderSettingsPanel(items) {
    const list = document.getElementById('screen-settings-list');
    if (!list) return;

    const avatarById = new Map();
    for (const item of items) {
      if (item && item.channelId && item.channelThumbnailUrl && !avatarById.has(item.channelId)) {
        avatarById.set(item.channelId, item.channelThumbnailUrl);
      }
    }

    const rows = [];
    for (const m of MEMBERS.slice(0, 5)) {
      const avUrl = avatarById.get(m.id);
      if (!avUrl) continue;
      rows.push({ name: m.name, avatar: avUrl });
    }
    if (!rows.length) return;

    list.textContent = '';
    for (const m of rows) {
      const row = el('div', 'member-row');
      const avatar = el('img', 'member-avatar');
      avatar.src = m.avatar;
      avatar.alt = m.name;
      avatar.loading = 'eager';
      row.appendChild(avatar);

      const info = el('div', 'member-info');
      info.appendChild(el('span', 'member-name', m.name));
      info.appendChild(el('span', 'member-link', 'チャンネルを開く'));
      row.appendChild(info);

      const toggles = el('div', 'member-toggles');
      toggles.setAttribute('aria-hidden', 'true');

      const colVis = el('div', 'toggle-col');
      colVis.appendChild(el('span', 'toggle-label', '表示'));
      colVis.appendChild(el('span', 'ios-switch ios-switch--red'));
      toggles.appendChild(colVis);

      const colNotif = el('div', 'toggle-col');
      colNotif.appendChild(el('span', 'toggle-label', '通知'));
      colNotif.appendChild(el('span', 'ios-switch ios-switch--gold'));
      toggles.appendChild(colNotif);

      row.appendChild(toggles);
      list.appendChild(row);
    }
  }

  function renderVideosPanel(ended) {
    const list = document.getElementById('screen-videos-list');
    if (!list) return;
    const latest = ended.slice(0, 2);
    if (!latest.length) return;

    list.textContent = '';
    for (const item of latest) {
      const card = el('div', 'video-card');
      const thumbWrap = el('div', 'video-thumb-wrap');
      const thumb = el('img', 'video-thumb');
      thumb.src = item.thumbnailUrl || 'assets/thumb-sing.svg';
      thumb.alt = item.title || '';
      thumb.loading = 'eager';
      thumbWrap.appendChild(thumb);

      const durText = formatDuration(item.duration);
      if (durText) {
        thumbWrap.appendChild(el('span', 'video-dur', durText));
      }
      if (item.isShort) {
        thumbWrap.appendChild(el('span', 'video-shorts-pill', '▶ Shorts'));
      }
      card.appendChild(thumbWrap);

      const body = el('div', 'video-body');
      const avatar = el('img', 'video-avatar');
      avatar.src = item.channelThumbnailUrl || 'assets/icon.png';
      avatar.alt = item.channelTitle || '';
      avatar.loading = 'eager';
      body.appendChild(avatar);

      const meta = el('div', 'video-meta');
      meta.appendChild(el('p', 'video-title', item.title || ''));
      const member = MEMBER_MAP.get(item.channelId);
      const displayName = (member && member.name) || item.channelTitle || '';
      const rel = formatRelative(item.scheduledStartTime);
      meta.appendChild(el('p', 'video-sub', rel ? `${displayName} ・ ${rel}` : displayName));
      body.appendChild(meta);

      const memoBtn = createIconBtn('memo');
      memoBtn.setAttribute('aria-hidden', 'true');
      body.appendChild(memoBtn);

      card.appendChild(body);
      list.appendChild(card);
    }
  }

  const CACHE_KEY = 'vberu-streams-v1';
  let hasRendered = false;
  const splashStart = Date.now();
  let splashDone = false;

  function hideSplash() {
    if (splashDone) return;
    splashDone = true;
    const s = document.getElementById('splash');
    if (!s) return;
    const wait = Math.max(0, 500 - (Date.now() - splashStart));
    setTimeout(() => {
      s.classList.add('done');
      setTimeout(() => s.remove(), 700);
    }, wait);
  }

  function hideSplashWhenHeroReady() {
    const img = document.querySelector('#hero-app-card .app-card-thumb img');
    if (!img) { hideSplash(); return; }
    if (img.classList.contains('is-loaded')) { hideSplash(); return; }
    img.addEventListener('load', hideSplash);
    img.addEventListener('error', hideSplash);
    setTimeout(hideSplash, 2500);
  }

  function renderFromData(data) {
    const { live, upcoming, ended } = partitionItems(data);
    const ordered = [...live, ...upcoming, ...ended];
    const rep = ordered[0] || null;
    const nextItem = ordered[1] || rep;
    const isFirst = !hasRendered;
    hasRendered = true;

    renderGuideStrip(live, upcoming, ended, isFirst);
    renderHeroAppCard(rep);
    if (isFirst) hideSplashWhenHeroReady();
    renderFeatureAppCard(nextItem);
    renderMonthCal(data);
    renderStreamsPanel(live, upcoming, ended);
    renderSettingsPanel(data);
    renderVideosPanel(ended);
  }

  async function fetchAndRender(isInitial) {
    try {
      let data = null;
      for (const url of API_URLS) {
        try {
          const res = await fetch(url, { cache: 'no-store' });
          if (!res.ok) continue;
          const parsed = await res.json();
          if (Array.isArray(parsed)) { data = parsed; break; }
        } catch (_) {}
      }
      if (!data) throw new Error('All endpoints failed');
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch (_) {}
      renderFromData(data);
    } catch (_) {
      if (isInitial && !hasRendered) {
        renderHeroAppCard(null);
        renderMonthCal([]);
        hideSplash();
      }
    }
  }

  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      const data = JSON.parse(cached);
      if (Array.isArray(data) && data.length) renderFromData(data);
    }
  } catch (_) {}

  fetchAndRender(true);
  setInterval(() => fetchAndRender(false), REFRESH_MS);
})();
