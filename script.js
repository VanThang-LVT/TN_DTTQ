(() => {
  'use strict';

  const dataEl = document.getElementById('invite-data');
  const INVITE = dataEl ? JSON.parse(dataEl.textContent) : {};

  const STORAGE_RSVP_KEY = `tntq_rsvp_${INVITE.code || 'quyen'}`;
  const STORAGE_WISHES_KEY = `tntq_wishes_${INVITE.code || 'quyen'}`;
  const WISHES_PAGE_SIZE = 12;

  // Cấu hình Supabase từ supabase-config.js
  const SB_CFG = window.SUPABASE_CONFIG || {};
  const SB_URL = String(SB_CFG.url || '')
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
  const SB_KEY = String(SB_CFG.anonKey || '').trim();
  const USE_SUPABASE = Boolean(SB_URL && SB_KEY);

  function sbHeaders(extra = {}) {
    const headers = {
      apikey: SB_KEY,
      'Content-Type': 'application/json',
      ...extra
    };
    // Khóa JWT cũ (eyJ...) hỗ trợ thêm Authorization header; khóa mới (sb_publishable_...) chỉ cần apikey
    if (!SB_KEY.startsWith('sb_')) {
      headers.Authorization = `Bearer ${SB_KEY}`;
    }
    return headers;
  }

  async function sbFetchWishes(offset = 0, limit = WISHES_PAGE_SIZE) {
    const qs = new URLSearchParams({
      select: 'id,name,message,created_at',
      is_hidden: 'eq.false',
      order: 'created_at.desc',
      limit: String(limit),
      offset: String(offset)
    });
    const res = await fetch(`${SB_URL}/rest/v1/wishes?${qs.toString()}`, {
      method: 'GET',
      headers: sbHeaders({ Prefer: 'count=exact' })
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const rows = await res.json();
    const range = res.headers.get('content-range') || '';
    const totalMatch = range.match(/\/(\d+)$/);
    const total = totalMatch ? Number(totalMatch[1]) : offset + rows.length;
    return {
      items: rows.map((r) => ({
        id: r.id,
        name: r.name,
        text: r.message,
        createdAt: r.created_at
      })),
      total
    };
  }

  async function sbInsertRsvp({ name, attending, partySize, wish }) {
    const res = await fetch(`${SB_URL}/rest/v1/rsvps`, {
      method: 'POST',
      headers: sbHeaders({ Prefer: 'return=minimal' }),
      body: JSON.stringify({
        name,
        attending,
        party_size: attending === 'NO' ? 1 : Number(partySize) || 1,
        wish: wish || null
      })
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`RSVP HTTP ${res.status}: ${detail}`);
    }
  }

  async function sbInsertWish({ name, text }) {
    const res = await fetch(`${SB_URL}/rest/v1/wishes`, {
      method: 'POST',
      headers: sbHeaders({ Prefer: 'return=representation' }),
      body: JSON.stringify({
        name,
        message: text
      })
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`WISH HTTP ${res.status}: ${detail}`);
    }
    const rows = await res.json().catch(() => []);
    const row = Array.isArray(rows) ? rows[0] : null;
    return row
      ? { id: row.id, name: row.name, text: row.message, createdAt: row.created_at }
      : { id: `w-${Date.now()}`, name, text, createdAt: new Date().toISOString() };
  }

  // ---- Tiện ích ----
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  let toastTimer;
  function toast(msg, duration = 2800) {
    let el = $('.c-toast');
    if (el) el.remove();
    el = document.createElement('div');
    el.className = 'c-toast';
    el.setAttribute('role', 'status');
    el.textContent = msg;
    document.body.appendChild(el);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.remove(), duration);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRelativeTime(iso) {
    if (!iso) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (diffSec < 60) return 'Vừa xong';
    const min = Math.floor(diffSec / 60);
    if (min < 60) return `${min} phút trước`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr} giờ trước`;
    const day = Math.floor(hr / 24);
    if (day < 30) return `${day} ngày trước`;
    return new Date(iso).toLocaleDateString('vi-VN');
  }

  function getSavedJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
  }

  // ---- Cá nhân hoá tên khách qua URL (?guest=... hoặc ?to=... & tùy chọn ?salute=...) ----
  const params = new URLSearchParams(window.location.search);
  const urlGuest = (params.get('guest') || params.get('to') || params.get('name') || '').trim().slice(0, 80);
  const urlSalute = (params.get('salute') || params.get('s') || '').trim().slice(0, 40);

  if (urlSalute) {
    const envSalute = $('#env-salute');
    if (envSalute) envSalute.textContent = urlSalute;
    const heroSalute = $('#hero-salute');
    if (heroSalute) heroSalute.textContent = urlSalute;
  }

  if (urlGuest) {
    const envGuest = $('#env-guest');
    if (envGuest) envGuest.textContent = urlGuest;

    const heroGuest = $('#hero-guest');
    if (heroGuest) {
      heroGuest.textContent = urlGuest;
      const badge = $('#hero-to');
      if (badge) badge.hidden = false;
    }

    const nameInput = $('input[name="name"]');
    if (nameInput && !nameInput.value) nameInput.value = urlGuest;

    document.title = `Mời ${urlGuest} · ${INVITE.title || 'Lễ tốt nghiệp'}`;
  }

  // ---- Phong bì mở đầu ----
  const env = $('#envelope');
  let envCloseTimer;

  function openEnvelope() {
    if (!env || env.classList.contains('is-open')) return;
    env.classList.add('is-open');
    document.body.style.overflow = '';
    clearTimeout(envCloseTimer);
    envCloseTimer = setTimeout(() => {
      env.classList.add('is-gone');
    }, 3400);
  }

  function replayEnvelope() {
    if (!env) return;
    clearTimeout(envCloseTimer);
    env.classList.remove('is-gone', 'is-open');
    // Force reflow để animation chạy lại từ đầu
    void env.offsetWidth;
    document.body.style.overflow = 'hidden';
  }

  if (env) {
    document.body.style.overflow = 'hidden';
    $$('[data-act="open-env"]', env).forEach((el) => {
      el.addEventListener('click', openEnvelope);
    });
  }

  const replayBtn = $('[data-act="replay-env"]');
  if (replayBtn) {
    replayBtn.addEventListener('click', replayEnvelope);
  }

  // ---- Đếm ngược ngày tốt nghiệp ----
  const chip = $('.c-when-chip[data-at]');
  function updateCountdown() {
    if (!chip) return;
    const target = new Date(chip.dataset.at).getTime();
    const now = Date.now();
    const diffMs = target - now;
    const endMs = target + 3 * 3600 * 1000;

    chip.classList.remove('is-live');

    if (now >= target && now <= endMs) {
      chip.textContent = 'Đang diễn ra';
      chip.classList.add('is-live');
      return;
    }
    if (now > endMs) {
      chip.textContent = 'Đã diễn ra';
      return;
    }

    const totalHours = Math.floor(diffMs / 3600000);
    const totalDays = Math.ceil(diffMs / 86400000);

    // Kiểm tra cùng ngày theo giờ VN (+07:00)
    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
    if (fmt.format(now) === fmt.format(target)) {
      chip.textContent = totalHours >= 1 ? `Hôm nay · Còn ${totalHours} giờ` : 'Sắp bắt đầu!';
      chip.classList.add('is-live');
      return;
    }

    if (totalDays === 1) {
      chip.textContent = 'Ngày mai';
      chip.classList.add('is-live');
    } else {
      chip.textContent = `Còn ${totalDays} ngày`;
    }
  }
  updateCountdown();
  setInterval(updateCountdown, 60000);

  // ---- Reveal khi cuộn + thanh lối tắt nổi ----
  const reveals = $$('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('is-in'));
  }

  const dock = $('.c-dock');
  function updateDock() {
    if (!dock) return;
    dock.classList.toggle('is-on', window.scrollY > 220);
  }
  window.addEventListener('scroll', updateDock, { passive: true });
  updateDock();

  // ---- Lưu lịch điện thoại (.ics) ----
  const icsBtn = $('[data-act="ics"]');
  if (icsBtn) {
    icsBtn.addEventListener('click', () => {
      const uid = `${INVITE.code || 'quyen-grad'}-${Date.now()}@thiepmoi`;
      const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
      const startUtc = '20261227T063000Z'; // 13:30 GMT+7
      const endUtc = '20261227T093000Z';   // 16:30 GMT+7
      const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
      const ics = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Thiep Moi//Graduation//VI',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${startUtc}`,
        `DTEND:${endUtc}`,
        `SUMMARY:${esc(INVITE.title)}`,
        `LOCATION:${esc(INVITE.loc)}`,
        `DESCRIPTION:${esc(INVITE.note)}`,
        'END:VEVENT',
        'END:VCALENDAR'
      ].join('\r\n');

      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'le-tot-nghiep-quyen-dam.ics';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Đã tải file lịch (.ics)');
    });
  }

  // ---- Xem bản đồ Google Maps ngay tại đây ----
  const mapBtn = $('[data-act="map-embed"]');
  if (mapBtn) {
    mapBtn.addEventListener('click', () => {
      const box = mapBtn.closest('.c-map');
      if (!box) return;
      const raw = (box.dataset.q || 'Trường Đại học Giao thông vận tải TP.HCM, 02 Võ Oanh').trim();
      const q = /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(raw) ? raw : encodeURIComponent(raw);
      box.innerHTML = `<iframe title="Bản đồ Trường ĐH GTVT TP.HCM" allowfullscreen src="https://www.google.com/maps?q=${q}&amp;hl=vi&amp;z=16&amp;output=embed"></iframe>`;
    });
  }

  // ---- Tải ảnh thiệp mời (Canvas 1080×1350, fallback tải ảnh 2.jpg nếu chạy file://) ----
  const downloadCardBtn = $('[data-act="download-card"]');
  if (downloadCardBtn) {
    downloadCardBtn.addEventListener('click', async () => {
      downloadCardBtn.disabled = true;
      try {
        await document.fonts.ready;
        const canvas = document.createElement('canvas');
        canvas.width = 1080;
        canvas.height = 1350;
        const ctx = canvas.getContext('2d');

        const img = new Image();
        img.src = '2.jpg';
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
        });

        // Object-fit: cover với focal point 22% từ trên
        const ratio = Math.max(canvas.width / img.width, canvas.height / img.height);
        const dw = img.width * ratio;
        const dh = img.height * ratio;
        const dx = (canvas.width - dw) / 2;
        const dy = (canvas.height - dh) * 0.22;
        ctx.drawImage(img, dx, dy, dw, dh);

        // Lớp gradient trên / dưới
        const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
        grad.addColorStop(0, 'rgba(11, 12, 14, 0.58)');
        grad.addColorStop(0.28, 'rgba(11, 12, 14, 0.05)');
        grad.addColorStop(0.56, 'rgba(11, 12, 14, 0.05)');
        grad.addColorStop(1, 'rgba(11, 12, 14, 0.90)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Viền vàng
        ctx.strokeStyle = 'rgba(242, 211, 154, 0.52)';
        ctx.lineWidth = 3;
        ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

        // Chữ phía trên
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f2d39a';
        ctx.font = '600 24px "Be Vietnam Pro", sans-serif';
        ctx.fillText('GRADUATION INVITATION', canvas.width / 2, 108);

        // Chữ phía dưới
        ctx.fillStyle = 'rgba(255, 244, 218, 0.92)';
        ctx.font = '500 24px "Be Vietnam Pro", sans-serif';
        ctx.fillText('THÂN MỜI BẠN ĐẾN DỰ', canvas.width / 2, 1090);

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 84px "Dancing Script", cursive';
        ctx.fillText('Lễ tốt nghiệp của Quyên Đàm', canvas.width / 2, 1180);

        ctx.fillStyle = '#f2d39a';
        ctx.font = '600 28px "Be Vietnam Pro", sans-serif';
        ctx.fillText('13:30  ·  Chủ nhật, 27/12/2026', canvas.width / 2, 1240);

        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.font = '400 24px "Be Vietnam Pro", sans-serif';
        ctx.fillText('Trường ĐH GTVT TP.HCM', canvas.width / 2, 1284);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = 'thiep-moi-quyen-dam.jpg';
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast('Đã tải ảnh thiệp mời!');
      } catch {
        // Khi mở trực tiếp bằng file:// trình duyệt chặn xuất canvas từ ảnh local
        const a = document.createElement('a');
        a.href = '2.jpg';
        a.download = 'quyen-dam-tot-nghiep.jpg';
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast('Đang tải ảnh gốc (mở qua web server để xuất thiệp kèm chữ)');
      } finally {
        downloadCardBtn.disabled = false;
      }
    });
  }

  // ---- Sao chép link thiệp ----
  const copyBtn = $('[data-act="copy-link"]');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        toast('Đã sao chép đường dẫn thiệp!');
      } catch {
        toast('Không sao chép tự động được, hãy copy trên thanh địa chỉ');
      }
    });
  }

  // ---- Lightbox xem ảnh ----
  const lb = $('.c-lightbox');
  const lbImg = lb ? $('img', lb) : null;
  const lbTriggers = $$('[data-lightbox]');
  const lbItems = [
    { src: '2.jpg', alt: 'Đàm Thị Thu Quyên — Ảnh chân dung tốt nghiệp' },
    { src: '1.jpg', alt: 'Lễ tốt nghiệp tại Trường ĐH GTVT TP.HCM' }
  ];
  let lbIndex = 0;

  function showLightbox(index) {
    if (!lb || !lbImg || !lbItems.length) return;
    lbIndex = (index + lbItems.length) % lbItems.length;
    const item = lbItems[lbIndex];
    lbImg.src = item.src;
    lbImg.alt = item.alt;
    if (!lb.open) lb.showModal();
  }

  lbTriggers.forEach((el) => {
    el.addEventListener('click', () => {
      const targetSrc = el.dataset.lightbox;
      const found = lbItems.findIndex((x) => x.src === targetSrc);
      showLightbox(found >= 0 ? found : 0);
    });
  });

  if (lb) {
    $('[data-act="lb-close"]', lb).addEventListener('click', () => lb.close());
    $('[data-act="lb-prev"]', lb).addEventListener('click', () => showLightbox(lbIndex - 1));
    $('[data-act="lb-next"]', lb).addEventListener('click', () => showLightbox(lbIndex + 1));
    lb.addEventListener('click', (e) => {
      if (e.target === lb) lb.close();
    });
    lb.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') showLightbox(lbIndex - 1);
      if (e.key === 'ArrowRight') showLightbox(lbIndex + 1);
    });
  }

  // ---- Pháo giấy vàng ----
  function launchConfetti() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#f2d39a', '#fff4da', '#d4a652', '#ffffff', '#e5c07b'];
    for (let i = 0; i < 42; i++) {
      const piece = document.createElement('span');
      piece.className = 'c-confetti';
      piece.style.left = `${Math.random() * 100}vw`;
      piece.style.background = colors[i % colors.length];
      piece.style.animationDuration = `${2.4 + Math.random() * 2}s`;
      piece.style.animationDelay = `${Math.random() * 0.4}s`;
      piece.style.setProperty('--dx', `${(Math.random() - 0.5) * 160}px`);
      piece.style.setProperty('--rot', `${360 + Math.random() * 540}deg`);
      document.body.appendChild(piece);
      setTimeout(() => piece.remove(), 4800);
    }
  }

  // ---- Tường lời chúc (Supabase + dự phòng localStorage khi chưa cấu hình) ----
  const wishesBox = $('.c-wishes');
  const moreWishesBtn = $('[data-act="more-wishes"]');
  let loadedWishes = [];
  let totalWishes = 0;

  function renderWishes(items, { emptyText } = {}) {
    if (!wishesBox) return;
    if (!items.length) {
      wishesBox.innerHTML = `<p class="c-wish-empty">${escapeHtml(
        emptyText || 'Chưa có lời chúc nào. Hãy là người đầu tiên gửi lời chúc tới Quyên Đàm nhé!'
      )}</p>`;
      if (moreWishesBtn) moreWishesBtn.hidden = true;
      return;
    }

    wishesBox.innerHTML = items
      .map((w) => {
        const isLong = (w.text || '').length > 90;
        const timeText = w.createdAt ? formatRelativeTime(w.createdAt) : '';
        return `
          <article class="c-wish${isLong ? ' is-long' : ''}">
            <p>${escapeHtml(w.text)}</p>
            <footer>
              <b>${escapeHtml(w.name)}</b>
              <span>${escapeHtml(timeText)}</span>
            </footer>
          </article>
        `;
      })
      .join('');

    if (moreWishesBtn) {
      moreWishesBtn.hidden = !(USE_SUPABASE && loadedWishes.length < totalWishes);
    }
  }

  async function initWishes({ append = false } = {}) {
    if (!wishesBox) return;

    if (!USE_SUPABASE) {
      const saved = getSavedJson(STORAGE_WISHES_KEY, []);
      loadedWishes = Array.isArray(saved) ? saved : [];
      totalWishes = loadedWishes.length;
      renderWishes(loadedWishes);
      return;
    }

    if (!append) {
      wishesBox.innerHTML = '<p class="c-wish-empty">Đang tải lời chúc…</p>';
    } else if (moreWishesBtn) {
      moreWishesBtn.disabled = true;
      moreWishesBtn.textContent = 'Đang tải…';
    }

    try {
      const offset = append ? loadedWishes.length : 0;
      const { items, total } = await sbFetchWishes(offset, WISHES_PAGE_SIZE);
      loadedWishes = append ? [...loadedWishes, ...items] : items;
      totalWishes = total;
      renderWishes(loadedWishes);
    } catch (err) {
      console.error('Không tải được lời chúc từ Supabase:', err);
      if (!append) {
        const saved = getSavedJson(STORAGE_WISHES_KEY, []);
        loadedWishes = Array.isArray(saved) ? saved : [];
        totalWishes = loadedWishes.length;
        renderWishes(loadedWishes, {
          emptyText: 'Không tải được lời chúc lúc này. Vui lòng thử lại sau nhé!'
        });
      } else {
        toast('Không tải thêm được lời chúc, thử lại sau nhé.');
      }
    } finally {
      if (moreWishesBtn) {
        moreWishesBtn.disabled = false;
        moreWishesBtn.textContent = 'Xem thêm lời chúc';
      }
    }
  }

  if (moreWishesBtn) {
    moreWishesBtn.addEventListener('click', () => initWishes({ append: true }));
  }

  initWishes();

  // ---- Form xác nhận tham dự (RSVP) & Vé mời cá nhân ----
  const form = $('.c-form');
  const passSlot = $('.c-pass-slot');
  const partyLabel = $('.c-party');
  const formMsg = $('.c-form-msg');

  const STATUS_META = {
    YES:   { label: 'Sẽ đến',     sub: 'Rất vui được đón tiếp bạn!',    cls: '' },
    MAYBE: { label: 'Cố gắng',    sub: 'Mong sẽ gặp bạn tại buổi lễ!',  cls: '' },
    NO:    { label: 'Không đến',  sub: 'Cảm ơn bạn đã phản hồi!',       cls: 'is-no' }
  };

  function renderPass(rsvp) {
    if (!passSlot || !rsvp) return;
    const meta = STATUS_META[rsvp.attending] || STATUS_META.YES;
    const partyText =
      rsvp.attending === 'NO'
        ? '—'
        : rsvp.partySize === '6'
          ? '6 người trở lên'
          : `${rsvp.partySize} người`;

    passSlot.innerHTML = `
      <div class="c-pass ${meta.cls}">
        <div class="c-pass-top">
          <small>Thiệp xác nhận · ${meta.label}</small>
          <b>${escapeHtml(rsvp.name)}</b>
          <span>${meta.sub}</span>
        </div>
        <div class="c-pass-bot">
          <div><small>Thời gian</small>13:30 · 27/12/2026</div>
          <div><small>Số lượng</small>${partyText}</div>
          <div class="is-wide"><small>Địa điểm</small>${escapeHtml(INVITE.place)}</div>
        </div>
      </div>
      <div class="c-pass-acts">
        <button type="button" class="c-btn c-btn-sm c-btn-ghost" data-act="edit-rsvp">Cập nhật phản hồi</button>
      </div>
      <p class="c-pass-note">${
        rsvp.synced
          ? 'Phản hồi đã được gửi tới Quyên Đàm.'
          : 'Phản hồi đã được lưu trên thiết bị này.'
      }</p>
    `;

    const editBtn = $('[data-act="edit-rsvp"]', passSlot);
    if (editBtn && form) {
      editBtn.addEventListener('click', () => {
        form.hidden = false;
        passSlot.innerHTML = '';
        form.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  }

  // Khôi phục RSVP đã lưu (nếu có)
  const existingRsvp = getSavedJson(STORAGE_RSVP_KEY, null);
  if (existingRsvp && form) {
    form.hidden = true;
    renderPass(existingRsvp);
    // Điền sẵn lại form nếu khách muốn chỉnh sửa
    $('input[name="name"]', form).value = existingRsvp.name || '';
    const radio = $(`input[name="attending"][value="${existingRsvp.attending}"]`, form);
    if (radio) radio.checked = true;
    $('select[name="partySize"]', form).value = existingRsvp.partySize || '1';
    if (partyLabel) partyLabel.hidden = existingRsvp.attending === 'NO';
  }

  if (form) {
    // Ẩn/hiện chọn số người đi cùng khi chọn "Không đến"
    $$('input[name="attending"]', form).forEach((radio) => {
      radio.addEventListener('change', () => {
        if (partyLabel) partyLabel.hidden = radio.value === 'NO';
      });
    });

    // Chọn nhanh lời chúc mẫu
    $$('[data-act="wish-pick"]', form).forEach((btn) => {
      btn.addEventListener('click', () => {
        const ta = $('textarea[name="wish"]', form);
        if (ta) {
          ta.value = btn.textContent.trim();
          ta.focus();
        }
      });
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (formMsg) {
        formMsg.textContent = '';
        formMsg.className = 'c-form-msg';
      }

      // Chống spam honeypot
      const hp = $('input[name="website"]', form);
      if (hp && hp.value) return;

      const nameInput = $('input[name="name"]', form);
      const name = (nameInput.value || '').trim();
      const attendingInput = $('input[name="attending"]:checked', form);
      const partySize = $('select[name="partySize"]', form).value || '1';
      const wishInput = $('textarea[name="wish"]', form);
      const wishText = (wishInput.value || '').trim();
      const submitBtn = $('button[type="submit"]', form);
      const submitLabel = submitBtn ? submitBtn.textContent : '';

      nameInput.classList.remove('is-bad');

      if (!name) {
        nameInput.classList.add('is-bad');
        nameInput.focus();
        if (formMsg) {
          formMsg.textContent = 'Vui lòng nhập tên của bạn nhé!';
          formMsg.classList.add('is-err');
        }
        return;
      }

      if (!attendingInput) {
        if (formMsg) {
          formMsg.textContent = 'Vui lòng chọn trạng thái tham dự (Sẽ đến / Cố gắng / Không đến).';
          formMsg.classList.add('is-err');
        }
        return;
      }

      const rsvp = {
        name,
        attending: attendingInput.value,
        partySize,
        updatedAt: new Date().toISOString(),
        synced: false
      };

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Đang gửi…';
      }

      try {
        if (USE_SUPABASE) {
          await sbInsertRsvp({
            name: rsvp.name,
            attending: rsvp.attending,
            partySize: rsvp.partySize,
            wish: wishText
          });
          rsvp.synced = true;

          if (wishText) {
            const newWish = await sbInsertWish({ name: rsvp.name, text: wishText });
            loadedWishes = [newWish, ...loadedWishes];
            totalWishes += 1;
            renderWishes(loadedWishes);
            wishInput.value = '';
          }
        } else if (wishText) {
          const userWishes = getSavedJson(STORAGE_WISHES_KEY, []);
          const newWish = {
            id: `w-${Date.now()}`,
            name,
            text: wishText,
            createdAt: new Date().toISOString()
          };
          userWishes.unshift(newWish);
          saveJson(STORAGE_WISHES_KEY, userWishes);
          loadedWishes = userWishes;
          totalWishes = userWishes.length;
          wishInput.value = '';
          renderWishes(loadedWishes);
        }

        saveJson(STORAGE_RSVP_KEY, rsvp);
        form.hidden = true;
        renderPass(rsvp);

        if (rsvp.attending !== 'NO') {
          launchConfetti();
          toast('Cảm ơn bạn đã xác nhận tham dự!');
        } else {
          toast('Cảm ơn bạn đã gửi phản hồi!');
        }
      } catch (err) {
        console.error('Lỗi gửi phản hồi Supabase:', err);
        if (formMsg) {
          formMsg.textContent = 'Gửi chưa thành công, vui lòng kiểm tra mạng và thử lại nhé!';
          formMsg.classList.add('is-err');
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = submitLabel || 'Gửi câu trả lời';
        }
      }
    });
  }
})();
