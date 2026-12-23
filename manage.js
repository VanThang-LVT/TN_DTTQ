(() => {
  'use strict';

  // Đổi mã PIN chủ thiệp tại đây (mặc định: 2712 — ngày tốt nghiệp 27/12)
  const HOST_PIN = '2712';
  const SESSION_KEY = 'tntq_host_unlocked';

  const INVITE_INFO = {
    title: 'Lễ tốt nghiệp của Quyên Đàm',
    when: '13:30 · Chủ nhật, 27/12/2026',
    place: 'Trường ĐH GTVT TP.HCM (Số 02 Võ Oanh, P. Thạnh Mỹ Tây, TP.HCM)'
  };

  const $ = (sel, root = document) => root.querySelector(sel);

  let toastTimer;
  function toast(msg, ms = 2600) {
    let el = $('.toast');
    if (el) el.remove();
    el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.textContent = msg;
    document.body.appendChild(el);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.remove(), ms);
  }

  function detectDefaultBaseUrl() {
    const url = new URL('index.html', window.location.href);
    url.search = '';
    url.hash = '';
    return url.href;
  }

  function buildInviteUrl(name, salute) {
    const url = new URL(detectDefaultBaseUrl());
    url.searchParams.set('guest', name);
    if (salute && salute !== 'Gửi') {
      url.searchParams.set('salute', salute);
    }
    return url.href;
  }

  function buildMessage(name, salute, link) {
    return (
      `${salute || 'Thân mời'} ${name} đến dự ${INVITE_INFO.title} cùng mình nhé!\n` +
      `⏰ ${INVITE_INFO.when}\n` +
      `📍 ${INVITE_INFO.place}\n\n` +
      `Xem thiệp mời của ${name} tại đây:\n${link}`
    );
  }

  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(successMsg);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      toast(successMsg);
    }
  }

  // ---- Khóa / Mở khóa bằng mã PIN ----
  const gate = $('#gate');
  const app = $('#app');
  const pinForm = $('#pin-form');
  const pinInput = $('#pin-input');
  const pinErr = $('#pin-err');
  let initialized = false;

  function unlock() {
    gate.hidden = true;
    app.hidden = false;
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {}
    initApp();
  }

  function lock() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {}
    app.hidden = true;
    gate.hidden = false;
    pinInput.value = '';
    pinErr.textContent = '';
    pinInput.focus();
  }

  if (pinForm) {
    pinForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (pinInput.value.trim() === HOST_PIN) {
        pinErr.textContent = '';
        unlock();
      } else {
        pinErr.textContent = 'Mã PIN không đúng, thử lại nhé!';
        pinInput.select();
      }
    });
  }

  function initApp() {
    if (initialized) return;
    initialized = true;

    const lockBtn = $('#btn-lock');
    const form = $('#single-form');
    const nameEl = $('#single-name');
    const saluteEl = $('#single-salute');
    const saluteDd = $('#salute-dd');
    const saluteTrigger = $('#salute-trigger');
    const saluteValue = $('#salute-value');
    const saluteMenu = $('#salute-menu');
    const resultEl = $('#result');
    const resultNameEl = $('#result-name');
    const resultSaluteEl = $('#result-salute');
    const resultUrlEl = $('#result-url');
    const copyLinkBtn = $('#btn-copy-link');
    const copyMsgBtn = $('#btn-copy-msg');
    const previewLink = $('#btn-preview');

    let current = null;

    // Dropdown lời xưng hô tùy chỉnh (không bị tràn màn hình điện thoại)
    function setDdOpen(open) {
      if (!saluteDd || !saluteTrigger || !saluteMenu) return;
      saluteDd.classList.toggle('is-open', open);
      saluteTrigger.setAttribute('aria-expanded', open ? 'true' : 'false');
      saluteMenu.hidden = !open;
    }

    if (saluteDd && saluteTrigger && saluteMenu) {
      const options = Array.from(saluteMenu.querySelectorAll('[role="option"]'));

      saluteTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        setDdOpen(saluteMenu.hidden);
      });

      options.forEach((opt) => {
        opt.addEventListener('click', () => {
          const val = opt.dataset.value || opt.textContent.trim();
          saluteEl.value = val;
          saluteValue.textContent = val;
          options.forEach((o) => o.setAttribute('aria-selected', o === opt ? 'true' : 'false'));
          setDdOpen(false);
          saluteTrigger.focus();
        });
      });

      document.addEventListener('click', (e) => {
        if (!saluteDd.contains(e.target)) setDdOpen(false);
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') setDdOpen(false);
      });
    }

    lockBtn.addEventListener('click', lock);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = nameEl.value.trim().slice(0, 80);
      if (!name) {
        nameEl.focus();
        toast('Vui lòng nhập tên khách mời');
        return;
      }
      const salute = saluteEl.value || 'Thân mời';
      const link = buildInviteUrl(name, salute);
      current = { name, salute, link };

      resultNameEl.textContent = name;
      resultSaluteEl.textContent = salute;
      resultUrlEl.textContent = link;
      resultUrlEl.title = link;
      previewLink.href = link;
      resultEl.hidden = false;

      toast(`Đã tạo link mời cho ${name}!`);
    });

    copyLinkBtn.addEventListener('click', () => {
      if (!current) return;
      copyText(current.link, `Đã copy link mời ${current.name}!`);
    });

    copyMsgBtn.addEventListener('click', () => {
      if (!current) return;
      copyText(buildMessage(current.name, current.salute, current.link), `Đã copy lời mời ${current.name}!`);
    });
  }

  // Tự mở khóa nếu đã nhập PIN trong phiên hiện tại
  try {
    if (sessionStorage.getItem(SESSION_KEY) === '1') {
      unlock();
    }
  } catch {}
})();
