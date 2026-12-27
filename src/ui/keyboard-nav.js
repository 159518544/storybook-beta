// 共通キーボードナビゲーション管理（Phase 03.3G 全体UI・操作性改善）
// 画面ごとの個別実装ではなく、DOM上の操作可能要素を空間配置で辿る共通基盤。
// ゲーム状態には一切触れず、選択表示と既存クリックハンドラの起動だけを行う。
// 画面固有の意味（Escの戻り先、Q/Eのカテゴリ、合法手フィルタ、初期選択）は
// app.js 側の hooks で与える。

export const KB_DIRECTIONS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
};

// 空間ナビゲーション（純粋関数・テスト対象）
// rects: [{left, top, width, height, priority?}] priority が高いほど選ばれやすい。
export function spatialMove(rects, currentIndex, dir) {
  if (!rects.length) return -1;
  if (currentIndex < 0 || currentIndex >= rects.length) return 0;
  const c = rects[currentIndex];
  const cx = c.left + c.width / 2, cy = c.top + c.height / 2;
  let best = -1, bestScore = Infinity;
  let wrap = -1, wrapScore = Infinity;
  rects.forEach((r, i) => {
    if (i === currentIndex) return;
    const dx = (r.left + r.width / 2) - cx;
    const dy = (r.top + r.height / 2) - cy;
    const primary = dir === 'left' ? -dx : dir === 'right' ? dx
      : dir === 'up' ? -dy : dy;
    const perp = (dir === 'left' || dir === 'right') ? Math.abs(dy) : Math.abs(dx);
    const bonus = (r.priority || 0) * 60;
    if (primary > 4) {
      const score = primary + perp * 2.2 - bonus;
      if (score < bestScore) { bestScore = score; best = i; }
    } else if (primary < -4) {
      // 反対側の端へ回り込む（リスト端での循環）
      const score = perp * 2.2 - Math.abs(primary) * 0.01 - bonus;
      if (score < wrapScore) { wrapScore = score; wrap = i; }
    }
  });
  // 優先候補（進行可能マス等）への回り込みは、非優先候補への移動より優先する
  if (wrap >= 0 && (best < 0 || wrapScore + 250 < bestScore)) return wrap;
  return best;
}

// グループ内循環（純粋関数・テスト対象）
export function nextInGroup(count, current, dir) {
  if (count <= 0) return -1;
  if (current < 0) return dir > 0 ? 0 : count - 1;
  return ((current + dir) % count + count) % count;
}

// 入力欄フォーカス中はゲーム操作キーとして扱わない（純粋判定・テスト対象）
export function isTypingTarget(el) {
  if (!el || typeof el !== 'object') return false;
  const tag = String(el.tagName || '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' ||
    el.isContentEditable === true;
}

// 決定キーの連発防止（純粋判定・テスト対象）
// 同一対象への決定は minIntervalMs 以内では1回だけ通す。対象が違えば通す。
export function shouldActivate(lastKey, lastTime, key, now, minIntervalMs = 180) {
  if (key && key === lastKey && now - lastTime < minIntervalMs) return false;
  return true;
}

const CANDIDATE_SELECTOR =
  'button:not(:disabled), a[href], summary, ' +
  'input:not([type="hidden"]):not(:disabled), select:not(:disabled), ' +
  'textarea:not(:disabled), [role="button"]:not([aria-disabled="true"]), ' +
  '[tabindex="0"]';
const DIALOG_SELECTOR =
  '.deck-dialog:not([hidden]), .library-complete-fx, [role="dialog"], ' +
  '.overlay, .ticket-summon-fx, .ticket-summon-result';
const TAB_SELECTOR =
  '[data-kb-tab], [data-testid*="-tab-"], [data-testid^="library-chapter-"], ' +
  '[data-testid="deck-mode-btn"], [data-testid="workshop-mode"], ' +
  '[data-testid="ticket-banner-tab"], [aria-selected]';

function isVisible(el) {
  if (!el.isConnected || el.hidden) return false;
  if (el.closest('[hidden]')) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  if (typeof getComputedStyle !== 'function') return true;
  const style = getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden' &&
    Number(style.opacity) > 0.02;
}

export function kbKeyOf(el) {
  if (!el) return '';
  const d = el.dataset || {};
  return [d.testid || el.id || el.tagName, d.cardId, d.nodeId, d.uid,
    d.handIndex, d.facility, d.bookId, d.choiceId, d.deckId, d.leaderId,
    d.outfitId, d.area, d.bannerId, d.productId]
    .filter(v => v !== undefined && v !== '').join('|');
}

export function createKeyboardNav(hooks = {}) {
  let selected = null;
  let selectedKey = '';
  let active = false;
  let lastActivateKey = '';
  let lastActivateTime = 0;
  let refreshQueued = false;

  const rootEl = () => hooks.root?.() || document.querySelector('#game') || document.body;

  function scopeEl() {
    const root = rootEl();
    if (!root?.querySelectorAll) return null;
    const dialogs = [...root.querySelectorAll(DIALOG_SELECTOR)].filter(isVisible);
    // 最も手前（DOM後方）のダイアログだけを操作対象にする
    return dialogs.length ? dialogs[dialogs.length - 1] : root;
  }

  function candidates() {
    const scope = scopeEl();
    if (!scope) return [];
    let list = [...scope.querySelectorAll(CANDIDATE_SELECTOR)]
      .filter(el => isVisible(el) && !el.hasAttribute('data-kb-skip'));
    // 入れ子の候補は内側を優先する（外側の器を二重に辿らない）
    list = list.filter(el => !list.some(other => other !== el && el.contains(other)));
    if (hooks.filter) list = list.filter(el => hooks.filter(el, scope));
    return list;
  }

  function mark(el, { focus = false, scroll = false, source = 'refresh' } = {}) {
    if (selected && selected !== el) {
      selected.classList.remove('kb-selected');
      selected.removeAttribute('data-kb-selected');
    }
    selected = el || null;
    selectedKey = kbKeyOf(selected);
    if (!selected) return null;
    selected.classList.add('kb-selected');
    selected.setAttribute('data-kb-selected', 'true');
    if (focus && active && !isTypingTarget(selected)) {
      try { selected.focus({ preventScroll: true }); } catch { /* noop */ }
    }
    if (scroll && active && !selected.closest('.constellation-stage')) {
      selected.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    hooks.onSelect?.(selected, source);
    return selected;
  }

  function initialCandidate(list) {
    const sel = hooks.initial?.();
    if (sel) {
      const found = list.find(el => el.matches(sel));
      if (found) return found;
    }
    return list.find(el => el.hasAttribute('data-kb-initial')) ||
      list.find(el => el.classList.contains('primary')) || list[0] || null;
  }

  function refresh() {
    const list = candidates();
    if (!list.length) { mark(null); return null; }
    if (selected?.isConnected && list.includes(selected)) {
      mark(selected);
      return selected;
    }
    const same = selectedKey && list.find(el => kbKeyOf(el) === selectedKey);
    return mark(same || initialCandidate(list), { focus: active });
  }

  function queueRefresh() {
    if (refreshQueued) return;
    refreshQueued = true;
    const run = () => { refreshQueued = false; refresh(); };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
    else setTimeout(run, 0);
  }

  function setActive(on) {
    active = on;
    document.body.classList.toggle('kb-active', on);
  }

  function move(dir) {
    const list = candidates();
    if (!list.length) return;
    let idx = list.indexOf(selected);
    if (idx < 0) { mark(initialCandidate(list), { focus: true, scroll: true, source: 'keyboard' }); return; }
    const rects = list.map(el => {
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height,
        priority: Number(el.dataset.kbPriority || 0) };
    });
    const next = spatialMove(rects, idx, dir);
    if (next >= 0 && next !== idx)
      mark(list[next], { focus: true, scroll: true, source: 'keyboard' });
  }

  function clickEl(el) {
    // SVGの<g>等はclick()を持たないため、イベント発火で既存ハンドラを起動する
    if (typeof el.click === 'function') el.click();
    else el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }

  function activate() {
    const list = candidates();
    if (!selected?.isConnected || !list.includes(selected)) refresh();
    if (!selected) return;
    if (isTypingTarget(selected)) { selected.focus(); return; }
    const key = kbKeyOf(selected);
    const now = performance.now();
    if (!shouldActivate(lastActivateKey, lastActivateTime, key, now)) return;
    lastActivateKey = key;
    lastActivateTime = now;
    clickEl(selected);
    queueRefresh();
  }

  function pageKey(dir) {
    if (hooks.onPage?.(dir)) { queueRefresh(); return; }
    const scope = scopeEl();
    if (!scope) return;
    const tabs = [...scope.querySelectorAll(TAB_SELECTOR)]
      .filter(el => isVisible(el) && !el.disabled &&
        (!hooks.filter || hooks.filter(el, scope)));
    if (tabs.length > 1) {
      // 選択中要素が属するグループ、なければ最初のグループを切り替える
      const groupOf = el => el.dataset.kbGroup ||
        el.closest('[data-kb-group]')?.dataset.kbGroup ||
        el.parentElement?.className || 'tabs';
      const currentGroup = selected && tabs.includes(selected)
        ? groupOf(selected) : groupOf(tabs[0]);
      const group = tabs.filter(el => groupOf(el) === currentGroup);
      let idx = group.indexOf(selected);
      if (idx < 0) idx = group.findIndex(el =>
        el.classList.contains('selected') ||
        el.getAttribute('aria-selected') === 'true');
      const next = group[nextInGroup(group.length, idx, dir)];
      if (next) { mark(next, { focus: true, scroll: true, source: 'keyboard' }); clickEl(next); queueRefresh(); }
      return;
    }
    // ページ送りボタン（図書ページ・スライド・ランク等）
    const pager = [...scope.querySelectorAll(
      '[data-testid$="-prev"], [data-testid$="-next"]')]
      .filter(el => isVisible(el) && !el.disabled);
    const target = pager.find(el =>
      el.dataset.testid.endsWith(dir > 0 ? '-next' : '-prev'));
    if (target) { clickEl(target); queueRefresh(); }
  }

  function onKeydown(ev) {
    if (ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const typing = isTypingTarget(ev.target);
    if (typing) {
      if (ev.key === 'Escape') { ev.target.blur?.(); setActive(true); refresh(); }
      return; // 入力欄では矢印・文字・Enterを奪わない
    }
    const dir = KB_DIRECTIONS[ev.key];
    if (dir) {
      ev.preventDefault();
      setActive(true);
      move(dir);
      return;
    }
    if (ev.key === 'Enter' || ev.key === ' ') {
      if (ev.repeat) { ev.preventDefault(); return; } // 長押し連発防止
      // 選択が未確定なら、まず初期選択を確定してから決定する
      setActive(true);
      ev.preventDefault();
      activate();
      return;
    }
    if (ev.key === 'Escape') {
      if (ev.repeat) return;
      setActive(true);
      if (hooks.onEscape?.()) { ev.preventDefault(); queueRefresh(); }
      return;
    }
    if (ev.key === 'q' || ev.key === 'Q' || ev.key === 'e' || ev.key === 'E' ||
        ev.key === 'PageUp' || ev.key === 'PageDown') {
      if (ev.repeat) return;
      ev.preventDefault();
      setActive(true);
      pageKey((ev.key === 'e' || ev.key === 'E' || ev.key === 'PageDown') ? 1 : -1);
      return;
    }
    if (ev.key === 'Tab') setActive(true); // ネイティブ移動に任せ、focusinで同期
  }

  function syncFromEvent(ev) {
    const el = ev.target.closest?.(CANDIDATE_SELECTOR);
    if (el && candidates().includes(el)) mark(el, { source: 'pointer' });
  }

  document.addEventListener('keydown', onKeydown);
  document.addEventListener('focusin', syncFromEvent);
  document.addEventListener('pointerdown', ev => {
    setActive(false); // マウス操作時は選択輪郭を隠す
    syncFromEvent(ev);
  }, true);
  document.addEventListener('pointerover', ev => {
    if (active) return; // キーボード操作中はホバーで選択を奪わない
    syncFromEvent(ev);
  }, true);

  const start = () => {
    const root = rootEl();
    if (root && typeof MutationObserver === 'function')
      new MutationObserver(queueRefresh)
        .observe(root, { childList: true, subtree: true });
    refresh();
  };
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', start);
  else start();

  return {
    refresh, queueRefresh, candidates,
    get selected() { return selected; },
    get active() { return active; },
    select(el) { return mark(el, { focus: true, scroll: true, source: 'keyboard' }); },
  };
}
