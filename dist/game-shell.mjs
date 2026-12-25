import {setAudio,startAudio} from './sound.mjs';

const PREF_KEY = 'banner-season-ui-v1';
const PANEL_NAMES = ['household', 'realm', 'diplomacy', 'chronicle', 'journal'];
const PANEL_TITLES = { household: 'Family', realm: 'Towns', diplomacy: 'Diplomacy', chronicle: 'Chronicle', journal: 'Journal' };

/** Presentation and preferences only. Campaign mutations belong to app.mjs. */
export function createGameShell({ onNavigate = () => {}, onAction = () => {}, onSetting = () => {}, onInspectTile = () => {} } = {}) {
  const $ = id => document.getElementById(id);
  const main = $('main-menu');
  const management = $('management-dialog');
  const cleanup = [];
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  let manualMotion = false;
  let settings = { renderer: '3d', moments: 'important', reducedMotion: media.matches, sound: true, music: true };
  let model = { state: null, busy: false, hasCampaign: false, saveBlocked: false };
  let activePanel = 'household';
  let returnFocus = null;
  let disposed = false;
  try {
    const saved = JSON.parse(localStorage.getItem(PREF_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (['3d', '2d'].includes(saved.renderer)) settings.renderer = saved.renderer;
      if (['all', 'important', 'off'].includes(saved.moments)) settings.moments = saved.moments;
      for (const key of ['sound', 'music']) if (typeof saved[key] === 'boolean') settings[key] = saved[key];
      if (typeof saved.reducedMotion === 'boolean') { settings.reducedMotion = saved.reducedMotion; manualMotion = true; }
    }
  } catch { /* A malformed preference cannot affect the saved campaign. */ }
  const listen = (target, type, listener, options) => { target.addEventListener(type, listener, options); cleanup.push(() => target.removeEventListener(type, listener, options)); };
  const getSettings = () => ({ ...settings });
  function syncSettings() {
    $('setting-renderer').value = settings.renderer;
    $('setting-moments').value = settings.moments;
    $('setting-reduced-motion').checked = settings.reducedMotion;
    document.body.classList.toggle('reduce-motion', settings.reducedMotion);
    $('setting-sound').checked = settings.sound;
    $('setting-music').checked = settings.music;
    $('setting-music').disabled = !settings.sound;
    for (const button of document.querySelectorAll('[data-mute]')) {
      button.classList.toggle('is-muted', !settings.sound);
      button.setAttribute('aria-label', settings.sound ? 'Mute sound' : 'Turn sound on');
    }
    setAudio({ sound: settings.sound, music: settings.music });
  }
  function setPreference(key, value) {
    settings[key] = value;
    if (key === 'reducedMotion') manualMotion = true;
    try { localStorage.setItem(PREF_KEY, JSON.stringify({ ...settings, reducedMotion: manualMotion ? settings.reducedMotion : undefined })); } catch { /* In-memory settings remain available. */ }
    syncSettings();
    if (key !== 'sound' && key !== 'music') onSetting(getSettings());
  }
  function rememberFocus() {
    const active = document.activeElement;
    if (active && !active.closest('dialog')) returnFocus = active;
  }
  function restoreFocus() {
    const target = returnFocus?.isConnected && !returnFocus.closest('dialog') ? returnFocus : $('open-main-menu');
    if (!document.querySelector('dialog[open]')) target?.focus({ preventScroll: true });
  }
  function toggleMore(open = $('more-menu').hidden) {
    $('more-menu').hidden = !open;
    $('nav-more').setAttribute('aria-expanded', String(open));
  }
  function closeAll() {
    toggleMore(false);
    if (main.open) main.close();
    if (management.open) management.close();
  }
  function openMainMenu(section = 'home') {
    if (disposed || model.busy) return;
    rememberFocus(); closeAll();
    $('menu-home').hidden = section === 'settings';
    $('menu-settings-panel').hidden = section !== 'settings';
    main.showModal();
    (section === 'settings' ? $('setting-renderer') : model.hasCampaign ? $('menu-continue') : $('restart')).focus();
  }
  function closeMainMenu() { if (main.open) main.close(); restoreFocus(); }
  function syncPanel() {
    for (const name of PANEL_NAMES) {
      $(`panel-${name}`).hidden = name !== activePanel;
      const tab = $(`tab-${name}`);
      tab.classList.toggle('active', name === activePanel);
      tab.setAttribute('aria-selected', String(name === activePanel));
      tab.tabIndex = name === activePanel ? 0 : -1;
      tab.disabled = !model.hasCampaign && name !== 'chronicle';
    }
    $('management-title').textContent = PANEL_TITLES[activePanel];
  }
  function openPanel(name) {
    if (disposed || model.busy || !PANEL_NAMES.includes(name) || (!model.hasCampaign && name !== 'chronicle')) return;
    rememberFocus();
    toggleMore(false);
    if (main.open) main.close();
    activePanel = name;
    onNavigate(name);
    syncPanel();
    if (!management.open) management.showModal();
    $(`tab-${name}`).focus({ preventScroll: true });
  }
  function closePanel() {
    if (management.open) management.close();
    if (!model.hasCampaign) openMainMenu(); else restoreFocus();
  }
  function update(next = {}) {
    model = { ...model, ...next };
    const s = model.state;
    $('menu-continue').disabled = !model.hasCampaign || model.busy;
    $('menu-continue').hidden = !model.hasCampaign;
    $('restart').classList.toggle('primary', !model.hasCampaign);
    $('restart').firstChild.textContent = model.hasCampaign ? 'New game ' : 'Play ';
    $('nav-more').disabled = model.busy || !model.hasCampaign;
    if (model.busy) toggleMore(false);
    $('close-main-menu').disabled = !model.hasCampaign;
    $('open-main-menu').disabled = model.busy;
    document.querySelectorAll('[data-shell-panel]').forEach(button => button.disabled = model.busy || !model.hasCampaign);
    $('inspect-tile').disabled = model.busy || !model.hasCampaign;
    if (s) {
      const ruler = s.people?.find(p => p.id === s.ruler);
      $('menu-campaign-summary').textContent = model.hasCampaign ? `${ruler?.name || 'Your household'} · Year ${s.year} · Generation ${s.generation}` : model.saveBlocked ? 'A saved campaign needs attention. Open Saves & recovery to inspect your options.' : 'Take the village next door, then build a realm your children will rule.';
      $('shell-court').textContent = s.court;
      const mapMaxX = Math.max(0, ...(s.map || []).map(t => t.x));
      const mapMaxY = Math.max(0, ...(s.map || []).map(t => t.y));
      $('inspect-x').max = String(mapMaxX + 1); $('inspect-y').max = String(mapMaxY + 1);
      const stories = s.storyArcs || s.stories || [];
      const readyStories = Array.isArray(stories) ? stories.filter(story => story.ready && !story.completed).length : 0;
      const count = model.notificationCount ?? Number(Boolean(s.event)) + Number(Boolean(s.expedition)) + readyStories + Number(!$('card-notices').hidden);
      $('journal-count').textContent = String(count);
      $('journal-count').hidden = !count;
      document.querySelector('[data-shell-panel="journal"]').setAttribute('aria-label', count ? `Journal · ${count} pending notices` : 'Journal');
      $('nav-more').setAttribute('aria-label', count ? `More · ${count} pending notices` : 'More');
    }
    syncPanel();
  }
  listen($('open-main-menu'), 'click', () => openMainMenu());
  listen($('nav-more'), 'click', () => toggleMore());
  listen(document, 'click', event => { if (!event.target.closest('#nav-more, #more-menu')) toggleMore(false); });
  listen(document, 'keydown', event => { if (event.key === 'Escape' && !$('more-menu').hidden) { toggleMore(false); $('nav-more').focus(); } });
  listen($('close-main-menu'), 'click', closeMainMenu);
  listen($('close-management'), 'click', closePanel);
  listen($('menu-continue'), 'click', () => { if (!model.hasCampaign || model.busy) return; closeMainMenu(); onAction('continue'); });
  listen($('menu-import'), 'click', () => { onAction('importSave'); });
  listen($('menu-recovery'), 'click', () => { closeAll(); onAction('recovery'); });
  listen($('menu-settings'), 'click', () => { $('menu-home').hidden = true; $('menu-settings-panel').hidden = false; $('setting-renderer').focus(); });
  listen($('settings-back'), 'click', () => { $('menu-home').hidden = false; $('menu-settings-panel').hidden = true; $('menu-settings').focus(); });
  // Established controls retain app.mjs handlers, which capture and close the current dialog.
  for (const button of document.querySelectorAll('[data-shell-panel]')) listen(button, 'click', () => openPanel(button.dataset.shellPanel));
  for (const button of document.querySelectorAll('[data-tab]')) listen(button, 'click', () => openPanel(button.dataset.tab));
  listen(management.querySelector('.tabs'), 'keydown', event => {
    const tabs = [...management.querySelectorAll('[data-tab]:not(:disabled)')];
    const index = tabs.indexOf(event.target); if (index < 0) return;
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault(); openPanel(tabs[next].dataset.tab);
  });
  listen(main, 'cancel', event => { if (!model.hasCampaign) event.preventDefault(); });
  listen(management, 'cancel', event => { event.preventDefault(); closePanel(); });
  listen(main, 'close', restoreFocus); listen(management, 'close', restoreFocus);
  listen($('setting-renderer'), 'change', event => setPreference('renderer', event.target.value));
  for (const key of ['sound', 'music']) listen($(`setting-${key}`), 'change', event => setPreference(key, event.target.checked));
  // Mute buttons also live in full-screen views that open later.
  listen(document, 'click', event => { if (event.target.closest('[data-mute]')) setPreference('sound', !settings.sound); });
  listen($('setting-moments'), 'change', event => setPreference('moments', event.target.value));
  listen($('setting-reduced-motion'), 'change', event => setPreference('reducedMotion', event.target.checked));
  listen(media, 'change', event => { if (!manualMotion) { settings.reducedMotion = event.matches; syncSettings(); onSetting(getSettings()); } });
  listen($('inspect-tile'), 'click', () => {
    const x = $('inspect-x'), y = $('inspect-y');
    if (!x.reportValidity() || !y.reportValidity()) return;
    const tile = { x: Number(x.value) - 1, y: Number(y.value) - 1 };
    if (!model.state?.map?.some(t => t.x === tile.x && t.y === tile.y)) { $('inspect-feedback').textContent = 'Choose a tile inside this realm.'; return; }
    $('inspect-feedback').textContent = ''; closeAll(); onInspectTile(tile.x, tile.y);
    $('confirm-route').disabled ? $('open-main-menu').focus() : $('confirm-route').focus();
  });
  // iPhones show a pressed button only on pages that listen for touches.
  listen(document, 'touchstart', () => {}, { passive: true });
  startAudio(); syncSettings(); update();
  return { openMainMenu, closeMainMenu, openPanel, closePanel, closeAll, update, getSettings, dispose() { if (disposed) return; disposed = true; closeAll(); cleanup.forEach(fn => fn()); } };
}
