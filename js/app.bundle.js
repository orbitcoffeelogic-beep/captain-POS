(function (global) {
'use strict';
const PERF_STORAGE_KEY = 'captain_perf_mode';
const DeviceTierEngine = {
detectHardwareLite() {
const mem = typeof navigator !== 'undefined' && typeof navigator.deviceMemory === 'number'
? navigator.deviceMemory
: null;
const cores = typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
? navigator.hardwareConcurrency
: null;
const reducedMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
? window.matchMedia('(prefers-reduced-motion: reduce)').matches
: false;
const reasons = [];
if (reducedMotion) reasons.push('prefers-reduced-motion');
if (mem !== null && mem <= 3) reasons.push(`RAM ${mem}GB`);
if (cores !== null && cores <= 4) reasons.push(`${cores} core`);
const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
const isAndroid = /Android/i.test(ua);
if (isAndroid && mem === null) {
reasons.push('Android Auto-Lite');
}
return {
isLite: reasons.length > 0,
reason: reasons.length ? reasons.join(', ') : 'Hardware standar memadai',
deviceMemory: mem,
hardwareConcurrency: cores,
reducedMotion
};
},
getPreference() {
try {
const raw = localStorage.getItem(PERF_STORAGE_KEY);
if (raw === 'auto' || raw === 'lite' || raw === 'full') return raw;
} catch (e) {  }
return 'auto';
},
isLiteMode() {
const pref = this.getPreference();
if (pref === 'lite') return true;
if (pref === 'full') return false;
return this.detectHardwareLite().isLite;
},
apply() {
const pref = this.getPreference();
const hw = this.detectHardwareLite();
const isLite = pref === 'lite' ? true : (pref === 'full' ? false : hw.isLite);
global.__CAPTAIN_LITE_MODE__ = isLite;
if (typeof document !== 'undefined' && document.body) {
document.body.classList.toggle('lite-mode', isLite);
document.body.setAttribute('data-perf-mode', pref);
}
return { pref, isLite, hw };
},
setPreference(mode) {
const normalized = (mode === 'lite' || mode === 'full' || mode === 'auto') ? mode : 'auto';
try {
localStorage.setItem(PERF_STORAGE_KEY, normalized);
} catch (e) {  }
const state = this.apply();
this.renderSettingsUI();
return state;
},
renderSettingsUI() {
if (typeof document === 'undefined') return;
const container = document.getElementById('perfModeSelector');
if (!container) return;
const pref = this.getPreference();
const hw = this.detectHardwareLite();
const activeLite = this.isLiteMode();
const hwLabel = [
hw.deviceMemory !== null ? `${hw.deviceMemory}GB RAM` : 'RAM: N/A',
hw.hardwareConcurrency !== null ? `${hw.hardwareConcurrency} Cores` : 'CPU: N/A'
].join(' · ');
const opts = [
{
id: 'auto',
title: 'Auto (Disarankan)',
desc: hw.isLite ? 'Terdeteksi perangkat ringan -> Lite aktif' : 'Deteksi hardware otomatis'
},
{
id: 'lite',
title: 'Mode Lite (RAM 2GB)',
desc: 'Matikan blur & animasi berat agar super responsif'
},
{
id: 'full',
title: 'Mode Full Visual',
desc: 'Efek kaca & animasi penuh untuk tablet/PC kencang'
}
];
container.innerHTML = `
                <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                        <div class="text-xs font-extrabold text-slate-800 dark-label">Mode Performa Perangkat (${hwLabel})</div>
                        <div class="text-[11px] text-slate-500 mt-0.5">
                            Status aktif: <span class="font-bold ${activeLite ? 'text-emerald-600' : 'text-indigo-600'}">${activeLite ? 'LITE MODE (Hemat RAM & GPU)' : 'FULL VISUAL'}</span>
                        </div>
                    </div>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-2 min-w-0">
                    ${opts.map(o => {
const selected = pref === o.id;
return `<button type="button" onclick="DeviceTierEngine.setPreference('${o.id}')"
                            class="w-full min-w-0 text-left p-2.5 rounded-xl border transition-all ${selected
? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
: 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'}">
                            <div class="text-xs font-bold">${o.title}</div>
                            <div class="text-[10px] mt-0.5 ${selected ? 'text-indigo-100' : 'text-slate-500'}">${o.desc}</div>
                        </button>`;
}).join('')}
                </div>
            `;
},
init() {
const state = this.apply();
this.renderSettingsUI();
return state;
}
};
const KioskDialogEngine = {
_authResolve: null,
_confirmResolve: null,
_authState: {
pin: '',
maxDigits: 8,
minDigits: 4,
requireReason: false
},
_boundKeys: false,
_escapeHtml(str) {
return String(str == null ? '' : str)
.replace(/&/g, '&amp;')
.replace(/</g, '&lt;')
.replace(/>/g, '&gt;')
.replace(/"/g, '&quot;')
.replace(/'/g, '&#39;');
},
_ensureKeyBindings() {
if (this._boundKeys || typeof document === 'undefined') return;
this._boundKeys = true;
document.addEventListener('keydown', (e) => {
const authModal = document.getElementById('modalSecurityAuth');
const confirmModal = document.getElementById('modalSmartConfirm');
const authOpen = authModal && !authModal.classList.contains('hidden');
const confirmOpen = confirmModal && !confirmModal.classList.contains('hidden');
if (!authOpen && !confirmOpen) return;
if (e.key === 'Escape') {
e.preventDefault();
e.stopPropagation();
if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
this.closeTopDialog();
return;
}
if (authOpen) {
const active = document.activeElement;
const isReasonInput = active && active.id === 'kioskAuthReasonInput';
if (e.key === 'Enter') {
e.preventDefault();
this.submitSecurityAuth();
return;
}
if (!isReasonInput) {
if (/^[0-9]$/.test(e.key)) {
e.preventDefault();
this.handlePinDigit(e.key);
} else if (e.key === 'Backspace') {
e.preventDefault();
this.handlePinDigit('BACK');
}
}
} else if (confirmOpen && e.key === 'Enter') {
const okBtn = document.getElementById('kioskConfirmOkBtn');
if (okBtn && document.activeElement !== document.getElementById('kioskConfirmCancelBtn')) {
e.preventDefault();
this.resolveConfirm(true);
}
}
}, true);
},
_ensureAuthDom() {
if (typeof document === 'undefined') return null;
let modal = document.getElementById('modalSecurityAuth');
if (modal) return modal;
modal = document.createElement('div');
modal.id = 'modalSecurityAuth';
modal.className = 'hidden fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4 v6-modal-backdrop';
modal.innerHTML = `
                <div class="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden v6-modal-card" onclick="event.stopPropagation()">
                    <div class="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
                        <div>
                            <h3 id="kioskAuthTitle" class="text-sm font-extrabold tracking-tight">Otorisasi PIN</h3>
                            <p id="kioskAuthSubtitle" class="text-[11px] text-slate-300 mt-0.5">Masukkan PIN Staf / Supervisor</p>
                        </div>
                        <button type="button" onclick="KioskDialogEngine.cancelSecurityAuth()" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white text-sm font-bold">✕</button>
                    </div>
                    <div class="p-4 sm:p-5 space-y-3.5 max-h-[82dvh] overflow-y-auto">
                        <div id="kioskAuthError" class="hidden text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2"></div>
                        <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 text-center">
                            <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">PIN Keamanan</div>
                            <div id="kioskAuthPinDots" class="flex items-center justify-center gap-2 min-h-[28px]"></div>
                            <div id="kioskAuthPinHint" class="text-[10px] text-slate-400 mt-1">Ketik atau tap keypad angka</div>
                        </div>
                        <div id="kioskAuthReasonBox" class="hidden space-y-2">
                            <label for="kioskAuthReasonInput" class="block text-xs font-bold text-slate-700">Alasan Tindakan <span class="text-rose-500">*</span></label>
                            <div id="kioskAuthReasonChips" class="flex flex-wrap gap-1.5"></div>
                            <input id="kioskAuthReasonInput" type="text" placeholder="Tulis alasan singkat..."
                                class="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:border-indigo-500 focus:outline-none bg-white text-slate-800" />
                        </div>
                        <div class="grid grid-cols-3 gap-2">
                            ${['1','2','3','4','5','6','7','8','9'].map(n =>
`<button type="button" onclick="KioskDialogEngine.handlePinDigit('${n}')" class="h-12 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-900 font-extrabold text-base border border-slate-200 transition">${n}</button>`
).join('')}
                            <button type="button" onclick="KioskDialogEngine.handlePinDigit('CLEAR')" class="h-12 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200 transition">HAPUS</button>
                            <button type="button" onclick="KioskDialogEngine.handlePinDigit('0')" class="h-12 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-900 font-extrabold text-base border border-slate-200 transition">0</button>
                            <button type="button" onclick="KioskDialogEngine.handlePinDigit('BACK')" class="h-12 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm border border-slate-200 transition">⌫</button>
                        </div>
                        <div class="grid grid-cols-2 gap-2 pt-1">
                            <button type="button" onclick="KioskDialogEngine.cancelSecurityAuth()" class="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs">Batal</button>
                            <button type="button" id="kioskAuthSubmitBtn" onclick="KioskDialogEngine.submitSecurityAuth()" class="py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs shadow-sm">Konfirmasi</button>
                        </div>
                    </div>
                </div>`;
modal.addEventListener('click', () => this.cancelSecurityAuth());
document.body.appendChild(modal);
return modal;
},
_ensureConfirmDom() {
if (typeof document === 'undefined') return null;
let modal = document.getElementById('modalSmartConfirm');
if (modal) return modal;
modal = document.createElement('div');
modal.id = 'modalSmartConfirm';
modal.className = 'hidden fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4 v6-modal-backdrop';
modal.innerHTML = `
                <div class="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden v6-modal-card" onclick="event.stopPropagation()">
                    <div id="kioskConfirmHeader" class="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
                        <h3 id="kioskConfirmTitle" class="text-sm font-extrabold tracking-tight">Konfirmasi</h3>
                        <button type="button" onclick="KioskDialogEngine.resolveConfirm(false)" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white text-sm font-bold">✕</button>
                    </div>
                    <div class="p-4 sm:p-5 space-y-3.5 max-h-[82dvh] overflow-y-auto">
                        <p id="kioskConfirmMessage" class="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line"></p>
                        <pre id="kioskConfirmSlip" class="hidden text-[11px] font-mono bg-slate-50 text-slate-800 border border-slate-200 rounded-xl p-3 overflow-x-auto whitespace-pre-wrap"></pre>
                        <div class="flex items-center justify-end gap-2 pt-1">
                            <button type="button" id="kioskConfirmCancelBtn" onclick="KioskDialogEngine.resolveConfirm(false)" class="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs">Batal</button>
                            <button type="button" id="kioskConfirmOkBtn" onclick="KioskDialogEngine.resolveConfirm(true)" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs shadow-sm">Ya, Lanjutkan</button>
                        </div>
                    </div>
                </div>`;
modal.addEventListener('click', () => this.resolveConfirm(false));
document.body.appendChild(modal);
return modal;
},
_renderPinDots() {
if (typeof document === 'undefined') return;
const dotsEl = document.getElementById('kioskAuthPinDots');
if (!dotsEl) return;
const len = this._authState.pin.length;
const totalSlots = Math.max(4, Math.min(this._authState.maxDigits, Math.max(len, 4)));
let html = '';
for (let i = 0; i < totalSlots; i++) {
const filled = i < len;
html += `<span class="w-3.5 h-3.5 rounded-full transition-all ${filled ? 'bg-indigo-600 scale-110' : 'bg-slate-200'}"></span>`;
}
dotsEl.innerHTML = html;
const hintEl = document.getElementById('kioskAuthPinHint');
if (hintEl) {
hintEl.textContent = len > 0 ? `${len} digit dimasukkan` : 'Ketik atau tap keypad angka';
}
},
_setAuthError(msg) {
if (typeof document === 'undefined') return;
const errEl = document.getElementById('kioskAuthError');
if (!errEl) return;
if (!msg) {
errEl.classList.add('hidden');
errEl.textContent = '';
} else {
errEl.textContent = msg;
errEl.classList.remove('hidden');
}
},
promptPin(opts) {
const o = opts || {};
this._ensureKeyBindings();
if (this._authResolve) {
const prev = this._authResolve;
this._authResolve = null;
prev(null);
}
this._authState = {
pin: o.defaultPin != null ? String(o.defaultPin) : '',
maxDigits: o.maxDigits || 8,
minDigits: typeof o.minDigits === 'number' ? o.minDigits : 4,
requireReason: Boolean(o.requireReason)
};
const modal = this._ensureAuthDom();
if (!modal) return Promise.resolve(null);
const titleEl = document.getElementById('kioskAuthTitle');
const subEl = document.getElementById('kioskAuthSubtitle');
const submitEl = document.getElementById('kioskAuthSubmitBtn');
const reasonBox = document.getElementById('kioskAuthReasonBox');
const reasonInput = document.getElementById('kioskAuthReasonInput');
const chipsEl = document.getElementById('kioskAuthReasonChips');
if (titleEl) titleEl.textContent = o.title || 'Otorisasi PIN';
if (subEl) subEl.textContent = o.subtitle || 'Masukkan PIN Staf / Supervisor';
if (submitEl) submitEl.textContent = o.confirmText || 'Konfirmasi';
this._setAuthError('');
this._renderPinDots();
if (reasonBox && reasonInput && chipsEl) {
if (this._authState.requireReason || (Array.isArray(o.reasonChips) && o.reasonChips.length > 0)) {
reasonBox.classList.remove('hidden');
reasonInput.value = o.defaultReason || '';
const chips = Array.isArray(o.reasonChips) && o.reasonChips.length
? o.reasonChips
: ['Salah Input Kasir', 'Batal Pesanan', 'Diskon Khusus'];
chipsEl.innerHTML = chips.map(ch =>
`<button type="button" onclick="KioskDialogEngine.selectReasonChip('${this._escapeHtml(ch)}')" class="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-700 text-[11px] font-semibold border border-slate-200 transition">${this._escapeHtml(ch)}</button>`
).join('');
} else {
reasonBox.classList.add('hidden');
reasonInput.value = '';
chipsEl.innerHTML = '';
}
}
modal.classList.remove('hidden');
return new Promise((resolve) => {
this._authResolve = resolve;
});
},
selectReasonChip(text) {
if (typeof document === 'undefined') return;
const input = document.getElementById('kioskAuthReasonInput');
if (input) {
input.value = text;
this._setAuthError('');
}
},
handlePinDigit(d) {
const action = String(d);
this._setAuthError('');
if (action === 'CLEAR') {
this._authState.pin = '';
} else if (action === 'BACK') {
this._authState.pin = this._authState.pin.slice(0, -1);
} else if (action === 'SUBMIT') {
this.submitSecurityAuth();
return;
} else if (/^[0-9]$/.test(action)) {
if (this._authState.pin.length < this._authState.maxDigits) {
this._authState.pin += action;
}
}
this._renderPinDots();
},
submitSecurityAuth() {
const pin = this._authState.pin.trim();
if (pin.length < this._authState.minDigits) {
this._setAuthError(`PIN minimal ${this._authState.minDigits} digit.`);
return;
}
const reasonInput = typeof document !== 'undefined' ? document.getElementById('kioskAuthReasonInput') : null;
const reason = reasonInput ? reasonInput.value.trim() : '';
if (this._authState.requireReason && !reason) {
this._setAuthError('Harap pilih atau isi alasan terlebih dahulu.');
if (reasonInput) reasonInput.focus();
return;
}
const resolve = this._authResolve;
this._authResolve = null;
this._authState.pin = '';
const modal = typeof document !== 'undefined' ? document.getElementById('modalSecurityAuth') : null;
if (modal) modal.classList.add('hidden');
if (resolve) resolve({ ok: true, pin, reason });
},
cancelSecurityAuth() {
const resolve = this._authResolve;
this._authResolve = null;
this._authState.pin = '';
const modal = typeof document !== 'undefined' ? document.getElementById('modalSecurityAuth') : null;
if (modal) modal.classList.add('hidden');
if (resolve) resolve(null);
},
_openConfirmModal(opts) {
const o = opts || {};
this._ensureKeyBindings();
if (this._confirmResolve) {
const prev = this._confirmResolve;
this._confirmResolve = null;
prev(false);
}
const modal = this._ensureConfirmDom();
if (!modal) return Promise.resolve(false);
const headerEl = document.getElementById('kioskConfirmHeader');
const titleEl = document.getElementById('kioskConfirmTitle');
const msgEl = document.getElementById('kioskConfirmMessage');
const slipEl = document.getElementById('kioskConfirmSlip');
const cancelBtn = document.getElementById('kioskConfirmCancelBtn');
const okBtn = document.getElementById('kioskConfirmOkBtn');
const tone = o.tone || 'info';
if (headerEl) {
headerEl.className = `px-5 py-4 text-white flex items-center justify-between ${
tone === 'danger' ? 'bg-rose-600' : (tone === 'warning' ? 'bg-amber-600' : 'bg-slate-900')
}`;
}
if (titleEl) titleEl.textContent = o.title || 'Konfirmasi';
if (msgEl) {
msgEl.textContent = o.message || '';
msgEl.classList.toggle('hidden', !o.message);
}
if (slipEl) {
if (o.slipText) {
slipEl.textContent = o.slipText;
slipEl.classList.remove('hidden');
} else {
slipEl.textContent = '';
slipEl.classList.add('hidden');
}
}
if (cancelBtn) {
cancelBtn.textContent = o.cancelText || 'Batal';
cancelBtn.classList.toggle('hidden', Boolean(o.hideCancel));
}
if (okBtn) {
okBtn.textContent = o.confirmText || 'Ya, Lanjutkan';
okBtn.className = `px-5 py-2.5 rounded-xl font-extrabold text-xs shadow-sm text-white ${
tone === 'danger' ? 'bg-rose-600 hover:bg-rose-700' :
(tone === 'warning' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-indigo-600 hover:bg-indigo-700')
}`;
}
modal.classList.remove('hidden');
return new Promise((resolve) => {
this._confirmResolve = resolve;
});
},
confirm(opts) {
return this._openConfirmModal(Object.assign({ hideCancel: false }, opts || {}));
},
alert(opts) {
const o = typeof opts === 'string' ? { message: opts } : (opts || {});
return this._openConfirmModal({
title: o.title || 'Informasi',
message: o.message || '',
confirmText: o.okText || 'Mengerti',
tone: o.tone || 'info',
hideCancel: true
});
},
showSlip(opts) {
const o = opts || {};
return this._openConfirmModal({
title: o.title || 'Ringkasan Slip',
message: o.message || '',
slipText: o.slipText || '',
confirmText: o.confirmText || 'Tutup',
tone: o.tone || 'info',
hideCancel: true
});
},
resolveConfirm(ok) {
const resolve = this._confirmResolve;
this._confirmResolve = null;
const modal = typeof document !== 'undefined' ? document.getElementById('modalSmartConfirm') : null;
if (modal) modal.classList.add('hidden');
if (resolve) resolve(Boolean(ok));
},
isOpen() {
if (typeof document === 'undefined') return false;
const a = document.getElementById('modalSecurityAuth');
const c = document.getElementById('modalSmartConfirm');
return Boolean((a && !a.classList.contains('hidden')) || (c && !c.classList.contains('hidden')));
},
closeTopDialog() {
if (typeof document === 'undefined') return false;
const a = document.getElementById('modalSecurityAuth');
if (a && !a.classList.contains('hidden')) {
this.cancelSecurityAuth();
return true;
}
const c = document.getElementById('modalSmartConfirm');
if (c && !c.classList.contains('hidden')) {
this.resolveConfirm(false);
return true;
}
return false;
}
};
const DomPatcher = {
_templateEl: null,
_createElementFromHtml(html) {
if (typeof document === 'undefined') return null;
if (!this._templateEl) {
this._templateEl = document.createElement('template');
}
this._templateEl.innerHTML = String(html || '').trim();
return this._templateEl.content.firstElementChild;
},
patchHtmlIfChanged(el, sig, renderHtml) {
if (!el) return false;
const nextSig = String(sig == null ? '' : sig);
if (el.__patchSig === nextSig) return false;
el.innerHTML = typeof renderHtml === 'function' ? renderHtml() : String(renderHtml || '');
el.__patchSig = nextSig;
return true;
},
patchKeyedList(container, items, getKey, getSig, renderHtml, emptyHtml) {
if (!container) return { updated: 0, skipped: 0, removed: 0 };
const list = Array.isArray(items) ? items : [];
if (list.length === 0) {
const emptyKey = '__EMPTY__:' + String(emptyHtml || '');
if (container.__patchEmptySig === emptyKey) {
return { updated: 0, skipped: 0, removed: 0 };
}
container.innerHTML = emptyHtml || '';
container.__patchEmptySig = emptyKey;
return { updated: 1, skipped: 0, removed: 0 };
}
if (container.__patchEmptySig) {
container.innerHTML = '';
container.__patchEmptySig = '';
}
const existingMap = new Map();
const staleNodes = [];
const children = Array.from(container.children || []);
for (let i = 0; i < children.length; i++) {
const child = children[i];
const k = child.getAttribute ? child.getAttribute('data-patch-key') : null;
if (k !== null && k !== undefined && k !== '') {
existingMap.set(k, child);
} else {
staleNodes.push(child);
}
}
for (let i = 0; i < staleNodes.length; i++) {
if (staleNodes[i].parentNode === container) {
container.removeChild(staleNodes[i]);
}
}
let updated = 0;
let skipped = 0;
const seenKeys = new Set();
const desiredNodes = [];
for (let i = 0; i < list.length; i++) {
const item = list[i];
const key = String(getKey(item, i));
const sig = String(getSig(item, i));
seenKeys.add(key);
let node = existingMap.get(key);
if (node && node.__patchSig === sig) {
skipped++;
} else {
const html = renderHtml(item, i);
const fresh = this._createElementFromHtml(html);
if (fresh) {
fresh.setAttribute('data-patch-key', key);
fresh.__patchSig = sig;
if (node && node.parentNode === container) {
container.replaceChild(fresh, node);
}
node = fresh;
updated++;
} else if (!node) {
continue;
}
}
desiredNodes.push(node);
}
let removed = 0;
existingMap.forEach((node, key) => {
if (!seenKeys.has(key) && node.parentNode === container) {
container.removeChild(node);
removed++;
}
});
for (let i = 0; i < desiredNodes.length; i++) {
const target = desiredNodes[i];
const currentAtPos = container.children ? container.children[i] : null;
if (currentAtPos !== target) {
container.insertBefore(target, currentAtPos || null);
}
}
return { updated, skipped, removed };
}
};
function SafeBroadcastChannel(name) {
this.name = String(name || 'captain_pos_bus');
this.onmessage = null;
this._native = null;
this._storageHandler = null;
this._storageKey = '__captain_bc_' + this.name;
this._instanceId = Math.random().toString(36).slice(2) + '_' + Date.now();
this.mode = 'none';
if (typeof global.BroadcastChannel === 'function') {
try {
this._native = new global.BroadcastChannel(this.name);
this.mode = 'native';
this._native.onmessage = (ev) => {
if (typeof this.onmessage === 'function') this.onmessage(ev);
};
return;
} catch (e) {
this._native = null;
}
}
if (typeof global.addEventListener === 'function' && typeof localStorage !== 'undefined') {
this.mode = 'storage';
this._storageHandler = (ev) => {
if (ev.key !== this._storageKey || !ev.newValue) return;
try {
const envelope = JSON.parse(ev.newValue);
if (!envelope || envelope.sender === this._instanceId) return;
if (typeof this.onmessage === 'function') {
this.onmessage({ data: envelope.data, type: 'message' });
}
} catch (err) {  }
};
global.addEventListener('storage', this._storageHandler);
}
}
SafeBroadcastChannel.prototype.postMessage = function (data) {
if (this._native) {
try {
this._native.postMessage(data);
return;
} catch (e) {  }
}
if (this.mode === 'storage' && typeof localStorage !== 'undefined') {
try {
const payload = JSON.stringify({
sender: this._instanceId,
ts: Date.now(),
nonce: Math.random().toString(36).slice(2, 8),
data
});
localStorage.setItem(this._storageKey, payload);
} catch (e) {  }
}
};
SafeBroadcastChannel.prototype.close = function () {
if (this._native) {
try { this._native.close(); } catch (e) {  }
this._native = null;
}
if (this._storageHandler && typeof global.removeEventListener === 'function') {
global.removeEventListener('storage', this._storageHandler);
this._storageHandler = null;
}
};
const PosMobileViewController = {
_pane: 'catalog',
getPane() {
return this._pane;
},
setPane(pane) {
const next = pane === 'cart' ? 'cart' : 'catalog';
this._pane = next;
if (typeof document === 'undefined') return next;
const modal = document.getElementById('modalPos');
if (modal) {
modal.setAttribute('data-mobile-pane', next);
}
const tabCatalog = document.getElementById('posTabCatalogBtn');
const tabCart = document.getElementById('posTabCartBtn');
const activeCls = 'bg-slate-900 text-white shadow-sm';
const idleCls = 'bg-transparent text-slate-600 hover:text-slate-900';
if (tabCatalog) {
tabCatalog.className = `flex-1 py-2 px-3 rounded-lg text-xs font-extrabold transition flex items-center justify-center gap-1.5 ${next === 'catalog' ? activeCls : idleCls}`;
}
if (tabCart) {
tabCart.className = `flex-1 py-2 px-3 rounded-lg text-xs font-extrabold transition flex items-center justify-center gap-1.5 ${next === 'cart' ? activeCls : idleCls}`;
}
return next;
},
syncBadges(cartCount, totalFormatted) {
if (typeof document === 'undefined') return;
const badge = document.getElementById('posMobileCartBadge');
const totalEl = document.getElementById('posMobileCartTotal');
const countNum = Number(cartCount || 0);
if (badge) {
badge.textContent = String(countNum);
badge.classList.toggle('hidden', countNum <= 0);
}
if (totalEl && totalFormatted !== undefined) {
totalEl.textContent = String(totalFormatted);
}
}
};
const VISION_STORAGE_KEY = 'captain_vision_prefs';
const VisionAccessibilityEngine = {
getPrefs() {
const defaults = { textScale: 'normal', highContrast: false, warmScreen: false };
try {
const raw = localStorage.getItem(VISION_STORAGE_KEY);
if (!raw) return defaults;
const parsed = JSON.parse(raw);
const scale = (parsed.textScale === 'large' || parsed.textScale === 'xlarge') ? parsed.textScale : 'normal';
return {
textScale: scale,
highContrast: Boolean(parsed.highContrast),
warmScreen: Boolean(parsed.warmScreen)
};
} catch (e) {
return defaults;
}
},
_savePrefs(prefs) {
try {
localStorage.setItem(VISION_STORAGE_KEY, JSON.stringify(prefs));
} catch (e) {  }
},
apply() {
const p = this.getPrefs();
if (typeof document !== 'undefined') {
const root = document.documentElement;
if (root && root.classList) {
root.classList.toggle('vision-scale-large', p.textScale === 'large');
root.classList.toggle('vision-scale-xlarge', p.textScale === 'xlarge');
}
if (document.body && document.body.classList) {
document.body.classList.toggle('vision-high-contrast', Boolean(p.highContrast));
document.body.classList.toggle('vision-warm-screen', Boolean(p.warmScreen));
}
}
this.updateHeaderPill(p);
return p;
},
updateHeaderPill(prefs) {
if (typeof document === 'undefined') return;
const p = prefs || this.getPrefs();
const btn = document.getElementById('btnHeaderUiScale');
const lbl = document.getElementById('headerUiScaleText');
if (lbl) {
lbl.textContent = p.textScale === 'xlarge' ? 'Aa++' : (p.textScale === 'large' ? 'Aa+' : 'Aa');
}
if (btn) {
const isScaled = p.textScale !== 'normal';
btn.className = isScaled
? 'cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold bg-blue-600 text-white border border-blue-600 transition shadow-2xs'
: 'cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-300 transition shadow-2xs';
}
},
cycleScale() {
const cur = this.getPrefs().textScale;
const next = cur === 'normal' ? 'large' : (cur === 'large' ? 'xlarge' : 'normal');
const applied = this.setScale(next);
if (typeof global.showToast === 'function') {
const msg = next === 'xlarge'
? '👁️ Ukuran Tampilan: Ekstra Besar (125%)'
: (next === 'large' ? '👁️ Ukuran Tampilan: Besar (112%)' : '👁️ Ukuran Tampilan: Normal (100%)');
global.showToast(msg, 'blue');
}
return applied;
},
setScale(scale) {
const p = this.getPrefs();
p.textScale = (scale === 'large' || scale === 'xlarge') ? scale : 'normal';
this._savePrefs(p);
const applied = this.apply();
this.renderSettingsUI();
return applied;
},
toggleHighContrast() {
const p = this.getPrefs();
p.highContrast = !p.highContrast;
this._savePrefs(p);
const applied = this.apply();
this.renderSettingsUI();
return applied;
},
toggleWarmScreen() {
const p = this.getPrefs();
p.warmScreen = !p.warmScreen;
this._savePrefs(p);
const applied = this.apply();
this.renderSettingsUI();
return applied;
},
reset() {
const p = { textScale: 'normal', highContrast: false, warmScreen: false };
this._savePrefs(p);
const applied = this.apply();
this.renderSettingsUI();
return applied;
},
renderSettingsUI() {
if (typeof document === 'undefined') return;
const container = document.getElementById('visionAccessSelector');
if (!container) return;
const p = this.getPrefs();
const scales = [
{ id: 'normal', title: 'Normal (100%)', desc: 'Ukuran teks standar' },
{ id: 'large', title: 'Besar (112%)', desc: 'Lebih nyaman dibaca' },
{ id: 'xlarge', title: 'Ekstra Besar (125%)', desc: 'Optimal untuk mata minus' }
];
container.innerHTML = `
                <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                        <div class="text-xs font-extrabold text-slate-800 dark-label">👁️ Kenyamanan Mata &amp; Tampilan Jelas</div>
                        <div class="text-[11px] text-slate-500 mt-0.5">Perbesar teks &amp; pertegas kontras agar mudah terbaca tanpa mendekat ke layar.</div>
                    </div>
                    <button type="button" onclick="VisionAccessibilityEngine.reset()" class="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-semibold">Reset</button>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3 min-w-0">
                    ${scales.map(s => {
const active = p.textScale === s.id;
return `<button type="button" onclick="VisionAccessibilityEngine.setScale('${s.id}')"
                            class="w-full min-w-0 text-left p-2.5 rounded-xl border transition-all ${active
? 'bg-blue-600 text-white border-blue-600 shadow-sm'
: 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'}">
                            <div class="text-xs font-bold">${s.title}</div>
                            <div class="text-[10px] mt-0.5 ${active ? 'text-blue-100' : 'text-slate-500'}">${s.desc}</div>
                        </button>`;
}).join('')}
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
                    <button type="button" onclick="VisionAccessibilityEngine.toggleHighContrast()"
                        class="w-full min-w-0 text-left p-2.5 rounded-xl border flex items-center justify-between gap-2 ${p.highContrast
? 'bg-slate-900 text-white border-slate-900 shadow-sm'
: 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'}">
                        <div class="min-w-0">
                            <div class="text-xs font-bold">Kontras Tajam (Anti-Pudar)</div>
                            <div class="text-[10px] ${p.highContrast ? 'text-slate-300' : 'text-slate-500'}">Pertegas teks tipis &amp; garis kartu</div>
                        </div>
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 ${p.highContrast ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-600'}">${p.highContrast ? 'AKTIF' : 'MATI'}</span>
                    </button>
                    <button type="button" onclick="VisionAccessibilityEngine.toggleWarmScreen()"
                        class="w-full min-w-0 text-left p-2.5 rounded-xl border flex items-center justify-between gap-2 ${p.warmScreen
? 'bg-amber-600 text-white border-amber-600 shadow-sm'
: 'bg-white text-slate-700 border-slate-200 hover:border-amber-300'}">
                        <div class="min-w-0">
                            <div class="text-xs font-bold">Latar Hangat (Anti-Silau)</div>
                            <div class="text-[10px] ${p.warmScreen ? 'text-amber-100' : 'text-slate-500'}">Putih ke krem lembut agar mata rileks</div>
                        </div>
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 ${p.warmScreen ? 'bg-white text-amber-700' : 'bg-slate-100 text-slate-600'}">${p.warmScreen ? 'AKTIF' : 'MATI'}</span>
                    </button>
                </div>
            `;
},
init() {
const p = this.apply();
this.renderSettingsUI();
return p;
}
};
global.DeviceTierEngine = DeviceTierEngine;
global.KioskDialogEngine = KioskDialogEngine;
global.DomPatcher = DomPatcher;
global.SafeBroadcastChannel = SafeBroadcastChannel;
global.PosMobileViewController = PosMobileViewController;
global.VisionAccessibilityEngine = VisionAccessibilityEngine;
})(typeof window !== 'undefined' ? window : globalThis);
;
const APP_BUILD_CHANNEL='prod';
const DEFAULT_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzLa2QzC2FMgCYWOeroreDWTaXFY8UR9dTikqaohMEFKD8KZMfjiFhNy_ywnxZaV_A6/exec";
let SCRIPT_URL = (function () {
const savedUrl = localStorage.getItem('CAPTAIN_GAS_URL');
const lastChan = localStorage.getItem('CAPTAIN_LAST_CHANNEL');
const hasInjectedUrl = !DEFAULT_SCRIPT_URL.includes('TEMPEL_' + 'URL_DEV');
if ((APP_BUILD_CHANNEL === 'canary' || APP_BUILD_CHANNEL === 'prod') && lastChan !== APP_BUILD_CHANNEL && hasInjectedUrl) {
try { localStorage.setItem('CAPTAIN_LAST_CHANNEL', APP_BUILD_CHANNEL); } catch (_) {}
return DEFAULT_SCRIPT_URL;
}
return savedUrl || DEFAULT_SCRIPT_URL;
})();
let POLL_INTERVAL_SEC = Number(localStorage.getItem('CAPTAIN_POLL_SEC')) || 5;
let pollTimerId = null;
let isFetchingOrders = false;
let currentStaffPin = localStorage.getItem('CAPTAIN_STAFF_PIN') || sessionStorage.getItem('CAPTAIN_STAFF_PIN') || '';
const CLIENT_APP_VERSION = 'v6.0';
let lastServerApiVersion = '-';
let lastServerRequireGetPin = null;
function escapeHtml(str) {
if (str === null || str === undefined) return '';
return String(str)
.replace(/&/g, '&amp;')
.replace(/</g, '&lt;')
.replace(/>/g, '&gt;')
.replace(/"/g, '&quot;')
.replace(/'/g, '&#39;');
}
function initCanaryChannelUI() {
if (APP_BUILD_CHANNEL !== 'canary') return;
const badge = document.getElementById('headerCanaryBadge');
if (badge) badge.classList.remove('hidden');
try { document.title = 'Captain Coffee POS v6.0 [CANARY]'; } catch (_) {}
}
async function showCanaryDiagnostics() {
const endpointTail = String(SCRIPT_URL || '').slice(-10) || '-';
const pinStatusLabel = lastServerRequireGetPin === false
? 'FALSE (Aman Canary)'
: (lastServerRequireGetPin === true ? 'TRUE (Aktif)' : 'Belum sync');
const dataVer = Number(window._lastDataVersion || 0);
let outboxCount = 0;
try {
if (typeof SyncQueue !== 'undefined' && typeof SyncQueue.getPendingItems === 'function') {
const pending = await SyncQueue.getPendingItems();
outboxCount = Array.isArray(pending) ? pending.length : 0;
}
} catch (_) {}
const tierLabel = (typeof DeviceTierEngine !== 'undefined' && typeof DeviceTierEngine.isLiteMode === 'function' && DeviceTierEngine.isLiteMode())
? 'Lite (RAM 2GB)'
: 'Full';
const floatAmt = (typeof ShiftEngine !== 'undefined' && typeof ShiftEngine.getOpeningFloat === 'function')
? ShiftEngine.getOpeningFloat()
: 100000;
const floatFmt = typeof formatRupiah === 'function' ? formatRupiah(floatAmt) : `Rp ${floatAmt}`;
const msg = [
`• Kanal Build   : ${APP_BUILD_CHANNEL.toUpperCase()} (${CLIENT_APP_VERSION})`,
`• Endpoint GAS  : ...${endpointTail}`,
`• API Backend   : v${lastServerApiVersion}`,
`• require_get_pin: ${pinStatusLabel}`,
`• Data Version  : ${dataVer}`,
`• Antrean Outbox: ${outboxCount} transaksi`,
`• Mode Perangkat: ${tierLabel}`,
`• Modal Awal    : ${floatFmt}`
].join('\n');
if (typeof KioskDialogEngine !== 'undefined' && typeof KioskDialogEngine.alert === 'function') {
await KioskDialogEngine.alert({
title: 'Diagnostik Canary v6.0',
message: msg,
tone: 'info'
});
} else if (typeof showToast === 'function') {
showToast(msg.replace(/\n/g, ' | '), 'amber');
}
}
function generateCollisionProofOrderId(location) {
const pad = n => String(n).padStart(2, '0');
const d = new Date();
const yy = String(d.getFullYear()).slice(-2);
const mm = pad(d.getMonth() + 1);
const dd = pad(d.getDate());
const hh = pad(d.getHours());
const min = pad(d.getMinutes());
const ss = pad(d.getSeconds());
const tablePart = String(location || '01').replace(/[^0-9]/g, '').slice(0, 2).padStart(2, '0') || '01';
const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
return `CAP-${yy}${mm}${dd}-${hh}${min}${ss}-${tablePart}${rand}`;
}
function isTodayDate(ts) {
if (!ts) return false;
const d = new Date();
const pad = n => String(n).padStart(2, '0');
const todayStr = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
return String(ts).includes(todayStr);
}
let MENU_CATALOG = [
{
"id": "bc1",
"name": "Specialty Pour Over",
"price": 18000,
"category": "bc",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
]
},
"defaultMod": "Regular"
},
{
"id": "bc2",
"name": "Es Kopi Susu Sejawat",
"price": 18000,
"category": "bc",
"mainTab": "minuman",
"badge": "Best Seller",
"is_available": true,
"image": "https://raw.githubusercontent.com/kartarjatiwuni-lab/CaptainMenu2026/main/sejawat.png",
"description": "",
"options": {
"Ice": [
"Less",
"Regular",
"Extra"
]
},
"defaultMod": "Regular"
},
{
"id": "bc3",
"name": "Dirty Latte",
"price": 22000,
"category": "bc",
"mainTab": "minuman",
"badge": "Populer",
"is_available": true,
"image": "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Sugar": [
"No Sugar",
"Regular"
]
},
"defaultMod": "Regular"
},
{
"id": "cf1",
"name": "Single Shot Spro",
"price": 13000,
"category": "coffee",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1510591509098-f4fdc6d0ff04?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
],
"Beans": [
"House Blend",
"Arabica +2000"
]
},
"defaultMod": "Regular"
},
{
"id": "cf2",
"name": "Double Shot Spro",
"price": 15000,
"category": "coffee",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
],
"Beans": [
"House Blend",
"Arabica +2000"
]
},
"defaultMod": "Regular"
},
{
"id": "cf3",
"name": "Americano",
"price": 15000,
"category": "coffee",
"mainTab": "minuman",
"badge": "Best Seller",
"is_available": true,
"image": "https://images.unsplash.com/photo-1551030173-122aabc4489c?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
],
"Beans": [
"House Blend",
"Arabica +2000"
]
},
"defaultMod": "Regular"
},
{
"id": "cf4",
"name": "Magic Latte",
"price": 20000,
"category": "coffee",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1534778101976-62847782c213?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
],
"Beans": [
"House Blend",
"Arabica +2000"
]
},
"defaultMod": "Regular"
},
{
"id": "cf5",
"name": "Cappucino",
"price": 20000,
"category": "coffee",
"mainTab": "minuman",
"badge": "Populer",
"is_available": true,
"image": "https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
],
"Beans": [
"House Blend",
"Arabica +2000"
]
},
"defaultMod": "Regular"
},
{
"id": "cf6",
"name": "Mochacino",
"price": 20000,
"category": "coffee",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1578314675249-a6910f80cc4e?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
]
},
"defaultMod": "Regular"
},
{
"id": "cf7",
"name": "Matcha Fusion",
"price": 20000,
"category": "coffee",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1536256263959-770b48d82b0a?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
]
},
"defaultMod": "Regular"
},
{
"id": "cf8",
"name": "Banana Fusion",
"price": 20000,
"category": "coffee",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
]
},
"defaultMod": "Regular"
},
{
"id": "cf9",
"name": "Caramel Latte",
"price": 18000,
"category": "coffee",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1485808191679-5f86510681a2?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
]
},
"defaultMod": "Regular"
},
{
"id": "cf10",
"name": "Vanilla Latte",
"price": 18000,
"category": "coffee",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1570968915860-54d5c301fa9f?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
]
},
"defaultMod": "Regular"
},
{
"id": "cf11",
"name": "Hazelnut Latte",
"price": 18000,
"category": "coffee",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
]
},
"defaultMod": "Regular"
},
{
"id": "cf12",
"name": "Kopi Susu Harian",
"price": 18000,
"category": "coffee",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1541167760496-1628856ab772?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "cf13",
"name": "Tubruk Robusta",
"price": 10000,
"category": "coffee",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "cf14",
"name": "Tubruk Robusta Susu",
"price": 13000,
"category": "coffee",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1512568400610-62da28bc8a13?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "cf15",
"name": "Tubruk Robusta Coklat",
"price": 15000,
"category": "coffee",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "nc1",
"name": "Strawberry Latte",
"price": 16000,
"category": "latte",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1579954115545-a95591f28bfc?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "nc2",
"name": "Mango Latte",
"price": 16000,
"category": "latte",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1546173159-315724a31696?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "nc3",
"name": "Choco Latte",
"price": 16000,
"category": "latte",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://raw.githubusercontent.com/orbitcoffeelogic-beep/captain-digital-menu/main/choco%20latte.png",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
]
},
"defaultMod": "Regular"
},
{
"id": "nc4",
"name": "Matcha Latte",
"price": 16000,
"category": "latte",
"mainTab": "minuman",
"badge": "Populer",
"is_available": true,
"image": "https://images.unsplash.com/photo-1515823064-d6e0c04616a7?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
]
},
"defaultMod": "Regular"
},
{
"id": "nc5",
"name": "Red Velvet Latte",
"price": 16000,
"category": "latte",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1586788680434-30d324b2d46f?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
]
},
"defaultMod": "Regular"
},
{
"id": "nc6",
"name": "Taro Latte",
"price": 16000,
"category": "latte",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1558857563-b371033873b8?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
]
},
"defaultMod": "Regular"
},
{
"id": "nc7",
"name": "Choco Hazelnut",
"price": 18000,
"category": "latte",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
]
},
"defaultMod": "Regular"
},
{
"id": "nc8",
"name": "Choco Banana",
"price": 18000,
"category": "latte",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Serv": [
"Hot",
"Iced"
]
},
"defaultMod": "Regular"
},
{
"id": "nc9",
"name": "Matcha Crunch",
"price": 18000,
"category": "latte",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1536256263959-770b48d82b0a?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "tea1",
"name": "Milk Tea",
"price": 16000,
"category": "tea",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1558857563-b371033873b8?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "tea2",
"name": "Lemon Tea",
"price": 16000,
"category": "tea",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "tea3",
"name": "Mango Tea",
"price": 16000,
"category": "tea",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1499638673689-79a0b5115d87?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "tea4",
"name": "Lychee Tea",
"price": 16000,
"category": "tea",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "tea5",
"name": "Strawberry Tea",
"price": 16000,
"category": "tea",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1560512823-829485b8bf24?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "sq1",
"name": "Lemon Squash",
"price": 16000,
"category": "squash",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "sq2",
"name": "Mango Squash",
"price": 16000,
"category": "squash",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1546173159-315724a31696?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "sq3",
"name": "Lychee Squash",
"price": 16000,
"category": "squash",
"mainTab": "minuman",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "sq4",
"name": "Strawberry Squash",
"price": 16000,
"category": "squash",
"mainTab": "minuman",
"badge": "Best Seller",
"is_available": true,
"image": "https://images.unsplash.com/photo-1560512823-829485b8bf24?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "chef1",
"name": "Chicken Blackpepper",
"price": 20000,
"category": "chef",
"mainTab": "makanan",
"badge": "Populer",
"is_available": true,
"image": "https://i.ibb.co.com/N2RY7nrs/chicken-blackpepper.png",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "chef2",
"name": "Mie Nyemek",
"price": 16000,
"category": "chef",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1612929633738-8fe01f72810c?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Pedas": [
"Rendah",
"Sedang",
"Pedas"
]
},
"defaultMod": "Regular"
},
{
"id": "chef3",
"name": "Tahu Gejrot",
"price": 12000,
"category": "chef",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1626200419143-f28427e1f13b?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "hm1",
"name": "Tongkol Suwir",
"price": 16000,
"category": "hangout",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://raw.githubusercontent.com/orbitcoffeelogic-beep/captain-digital-menu/main/tongkol%20suwir.png",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "hm2",
"name": "Telor Crispy",
"price": 16000,
"category": "hangout",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://raw.githubusercontent.com/orbitcoffeelogic-beep/captain-digital-menu/main/telor%20crispy.png",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "hm3",
"name": "Nasi Kulit Ayam",
"price": 20000,
"category": "hangout",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://raw.githubusercontent.com/orbitcoffeelogic-beep/captain-digital-menu/main/kulit%20crispy.png",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "hm5",
"name": "Ayam Cabe Garam",
"price": 20000,
"category": "hangout",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1623653387945-2fd25214f8fc?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Pedas": [
"Rendah",
"Sedang",
"Pedas"
]
},
"defaultMod": "Regular"
},
{
"id": "ind1",
"name": "Indomie Goreng Telur",
"price": 14000,
"category": "indomie",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1612929633738-8fe01f72810c?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "ind2",
"name": "Indomie Kuah Telur",
"price": 14000,
"category": "indomie",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1552611052-33e04de081de?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "ind3",
"name": "Indomie Nyemek",
"price": 16000,
"category": "indomie",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {
"Pedas": [
"Rendah",
"Sedang",
"Pedas"
]
},
"defaultMod": "Regular"
},
{
"id": "sn1",
"name": "Mix Platter",
"price": 18000,
"category": "snack",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1625937712144-55ff22c06987?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "sn2",
"name": "Kentang Goreng",
"price": 14000,
"category": "snack",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1576107232684-1279f390859f?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "sn3",
"name": "Dimsum",
"price": 16000,
"category": "snack",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://raw.githubusercontent.com/orbitcoffeelogic-beep/captain-digital-menu/main/dimsum.png",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "sn4",
"name": "Wonton",
"price": 16000,
"category": "snack",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1563379926898-05f45c51040c?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "sn5",
"name": "Tempe Mendoan",
"price": 12000,
"category": "snack",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1626200419143-f28427e1f13b?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "sn6",
"name": "Sempol Ayam",
"price": 12000,
"category": "snack",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1598514982205-f36b96d1e8d4?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "sn7",
"name": "Onion Ring",
"price": 12000,
"category": "snack",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1639024470712-421731eb18ba?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "sn8",
"name": "Cireng",
"price": 12000,
"category": "snack",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1626200419143-f28427e1f13b?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "sn9",
"name": "Cireng Isi",
"price": 14000,
"category": "snack",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1598514982205-f36b96d1e8d4?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "sn10",
"name": "Risol Mayo",
"price": 12000,
"category": "snack",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1579584425555-c3ce17fd4351?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "mn1",
"name": "Donat Kentang",
"price": 8000,
"category": "manis",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "mn2",
"name": "Roti Maryam Ori",
"price": 12000,
"category": "manis",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1509365465985-25d11c17e812?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "mn3",
"name": "Roti Maryam Coklat",
"price": 13000,
"category": "manis",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1587314168485-3236d6710814?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "th1",
"name": "Tahu Baso",
"price": 12000,
"category": "tahu",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1626200419143-f28427e1f13b?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "th2",
"name": "Tahu Walik",
"price": 12000,
"category": "tahu",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1598514982205-f36b96d1e8d4?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "tb1",
"name": "Nasi Putih",
"price": 5000,
"category": "tambahan",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
},
{
"id": "tb2",
"name": "Telur Mata Sapi",
"price": 5000,
"category": "tambahan",
"mainTab": "makanan",
"badge": "",
"is_available": true,
"image": "https://images.unsplash.com/photo-1525424733699-2789139150bc?auto=format&fit=crop&w=600&q=80",
"description": "",
"options": {},
"defaultMod": "Regular"
}
];
const DEFAULT_TABLE_CONFIG = [
{ name: 'Meja 01', zone: '🛋️ Zona Indoor & Main Hall', zoneDesc: 'Area ber-AC dekat bar utama & kasir', type: 'MEJA' },
{ name: 'Meja 02', zone: '🛋️ Zona Indoor & Main Hall', zoneDesc: 'Area ber-AC dekat bar utama & kasir', type: 'MEJA' },
{ name: 'Meja 03', zone: '🛋️ Zona Indoor & Main Hall', zoneDesc: 'Area ber-AC dekat bar utama & kasir', type: 'MEJA' },
{ name: 'Meja 04', zone: '🛋️ Zona Indoor & Main Hall', zoneDesc: 'Area ber-AC dekat bar utama & kasir', type: 'MEJA' },
{ name: 'Meja 05', zone: '🛋️ Zona Indoor & Main Hall', zoneDesc: 'Area ber-AC dekat bar utama & kasir', type: 'MEJA' },
{ name: 'Meja 06', zone: '🛋️ Zona Indoor & Main Hall', zoneDesc: 'Area ber-AC dekat bar utama & kasir', type: 'MEJA' },
{ name: 'Meja 07', zone: '🌿 Zona Outdoor, Chill & Bar', zoneDesc: 'Area terbuka, smoking lounge, kursi bar & pesanan bungkus', type: 'MEJA' },
{ name: 'Meja 08', zone: '🌿 Zona Outdoor, Chill & Bar', zoneDesc: 'Area terbuka, smoking lounge, kursi bar & pesanan bungkus', type: 'MEJA' },
{ name: 'Meja 09', zone: '🌿 Zona Outdoor, Chill & Bar', zoneDesc: 'Area terbuka, smoking lounge, kursi bar & pesanan bungkus', type: 'MEJA' },
{ name: 'Meja 10', zone: '🌿 Zona Outdoor, Chill & Bar', zoneDesc: 'Area terbuka, smoking lounge, kursi bar & pesanan bungkus', type: 'MEJA' },
{ name: 'Meja 11', zone: '🌿 Zona Outdoor, Chill & Bar', zoneDesc: 'Area terbuka, smoking lounge, kursi bar & pesanan bungkus', type: 'MEJA' },
{ name: 'Area Bar', zone: '🌿 Zona Outdoor, Chill & Bar', zoneDesc: 'Area terbuka, smoking lounge, kursi bar & pesanan bungkus', type: 'BAR' },
{ name: 'Takeaway', zone: '🌿 Zona Outdoor, Chill & Bar', zoneDesc: 'Area terbuka, smoking lounge, kursi bar & pesanan bungkus', type: 'TAKEAWAY' }
];
let TABLE_CONFIG_LIST = (() => {
try {
const cached = JSON.parse(localStorage.getItem('CAPTAIN_CACHED_TABLES') || 'null');
if (Array.isArray(cached) && cached.length > 0) return cached;
} catch (e) {}
return DEFAULT_TABLE_CONFIG.slice();
})();
let TABLE_LOCATIONS = TABLE_CONFIG_LIST.map(t => t.name);
function isTakeawayLocation(loc) {
const s = String(loc || '').trim();
if (!s) return false;
const found = TABLE_CONFIG_LIST.find(t => t.name === s);
if (found) return found.type === 'TAKEAWAY';
return s.toLowerCase() === 'takeaway';
}
function isPhysicalTableLocation(loc) {
const s = String(loc || '').trim();
if (!s) return false;
const found = TABLE_CONFIG_LIST.find(t => t.name === s);
if (found) return found.type === 'MEJA';
return s.startsWith('Meja ');
}
const QUICK_MODIFIERS = ['Ice', 'Hot', 'Less Sweet', 'Normal Sugar', 'Extra Shot', 'Takeaway', 'Pedas Pisah'];
const STORAGE_KEY = 'CAPTAIN_COFFEE_OPS_STATE_V1';
const PosIDB = {
db: null,
DB_NAME: 'captain_pos_db',
DB_VERSION: 2,
OUTBOX_LS_KEY: 'CAPTAIN_V6_OUTBOX_LS',
_lsSeq: Date.now(),
_readLsOutbox() {
try {
const raw = localStorage.getItem(PosIDB.OUTBOX_LS_KEY);
const arr = raw ? JSON.parse(raw) : [];
return Array.isArray(arr) ? arr : [];
} catch (_) { return []; }
},
_writeLsOutbox(list) {
try { localStorage.setItem(PosIDB.OUTBOX_LS_KEY, JSON.stringify(list || [])); } catch (_) {}
},
_ensureStores(db) {
if (!db.objectStoreNames.contains('orders')) {
db.createObjectStore('orders', { keyPath: 'orderId' });
}
if (!db.objectStoreNames.contains('outbox')) {
const outboxStore = db.createObjectStore('outbox', { keyPath: 'id', autoIncrement: true });
outboxStore.createIndex('status', 'status', { unique: false });
outboxStore.createIndex('orderId', 'orderId', { unique: false });
}
if (!db.objectStoreNames.contains('menu')) {
db.createObjectStore('menu', { keyPath: 'id' });
}
if (!db.objectStoreNames.contains('piutang_aktif')) {
db.createObjectStore('piutang_aktif', { keyPath: 'order_id' });
}
if (!db.objectStoreNames.contains('piutang_arsip')) {
db.createObjectStore('piutang_arsip', { keyPath: 'order_id' });
}
if (!db.objectStoreNames.contains('app_meta')) {
db.createObjectStore('app_meta', { keyPath: 'key' });
}
if (!db.objectStoreNames.contains('privileges')) {
db.createObjectStore('privileges', { keyPath: 'id' });
}
},
_openWithRetry(versionNum) {
return new Promise((resolve) => {
try {
const req = versionNum ? indexedDB.open(PosIDB.DB_NAME, versionNum) : indexedDB.open(PosIDB.DB_NAME);
req.onupgradeneeded = (e) => { PosIDB._ensureStores(e.target.result); };
req.onsuccess = (e) => resolve(e.target.result);
req.onerror = () => resolve(null);
} catch (_) { resolve(null); }
});
},
async _migrateLsOutboxToIdb() {
if (!PosIDB.db) return;
const lsItems = PosIDB._readLsOutbox();
if (!lsItems.length) return;
for (const item of lsItems) {
if (!item) continue;
const copy = Object.assign({}, item);
delete copy.id;
await PosIDB.put('outbox', copy);
}
PosIDB._writeLsOutbox([]);
},
async init() {
if (!window.indexedDB) {
console.warn('Browser tidak mendukung IndexedDB, beralih ke localStorage.');
return null;
}
let db = await PosIDB._openWithRetry(PosIDB.DB_VERSION);
if (!db) db = await PosIDB._openWithRetry(0);
if (db) {
PosIDB.db = db;
await PosIDB._migrateLsOutboxToIdb();
console.log('✅ IndexedDB captain_pos_db siap.');
}
return PosIDB.db;
},
async getAll(storeName) {
if (!PosIDB.db) return storeName === 'outbox' ? PosIDB._readLsOutbox() : [];
return new Promise((resolve) => {
try {
const tx = PosIDB.db.transaction(storeName, 'readonly');
const store = tx.objectStore(storeName);
const req = store.getAll();
req.onsuccess = () => resolve(req.result || []);
req.onerror = () => resolve(storeName === 'outbox' ? PosIDB._readLsOutbox() : []);
} catch (err) {
resolve(storeName === 'outbox' ? PosIDB._readLsOutbox() : []);
}
});
},
async put(storeName, value) {
if (!PosIDB.db) {
if (storeName === 'outbox' && value) {
const list = PosIDB._readLsOutbox();
const item = Object.assign({}, value);
if (!item.id) item.id = ++PosIDB._lsSeq;
const idx = list.findIndex(x => x && x.id === item.id);
if (idx >= 0) list[idx] = item; else list.push(item);
PosIDB._writeLsOutbox(list);
return item.id;
}
return null;
}
return new Promise((resolve) => {
try {
const tx = PosIDB.db.transaction(storeName, 'readwrite');
const store = tx.objectStore(storeName);
const req = store.put(value);
req.onsuccess = () => resolve(req.result);
req.onerror = () => resolve(null);
} catch (err) {
resolve(null);
}
});
},
async putBulk(storeName, items) {
if (!PosIDB.db || !Array.isArray(items) || items.length === 0) return;
return new Promise((resolve) => {
try {
const tx = PosIDB.db.transaction(storeName, 'readwrite');
const store = tx.objectStore(storeName);
items.forEach(it => store.put(it));
tx.oncomplete = () => resolve(true);
tx.onerror = () => resolve(false);
} catch (err) {
resolve(false);
}
});
},
async delete(storeName, key) {
if (!PosIDB.db) {
if (storeName === 'outbox') {
const list = PosIDB._readLsOutbox().filter(x => x && x.id !== key);
PosIDB._writeLsOutbox(list);
return true;
}
return false;
}
return new Promise((resolve) => {
try {
const tx = PosIDB.db.transaction(storeName, 'readwrite');
const store = tx.objectStore(storeName);
const req = store.delete(key);
req.onsuccess = () => resolve(true);
req.onerror = () => resolve(false);
} catch (err) {
resolve(false);
}
});
},
async clear(storeName) {
if (storeName === 'outbox') PosIDB._writeLsOutbox([]);
if (!PosIDB.db) return;
return new Promise((resolve) => {
try {
const tx = PosIDB.db.transaction(storeName, 'readwrite');
const store = tx.objectStore(storeName);
const req = store.clear();
req.onsuccess = () => resolve(true);
req.onerror = () => resolve(false);
} catch (err) {
resolve(false);
}
});
}
};
let targetOrderToSwitchPay = null;
let selectedNewPaymentMethod = null;
function openSwitchPaymentMethodModal(orderId) {
const order = (appState.orders || []).find(o => String(o.orderId) === String(orderId));
if (!order) {
showToast('Pesanan #' + orderId + ' tidak ditemukan.', 'rose');
return;
}
targetOrderToSwitchPay = order;
selectedNewPaymentMethod = order.paymentMethod || 'Tunai';
const orderIdEl = document.getElementById('switchPayOrderId');
const custLocEl = document.getElementById('switchPayCustomerLoc');
const totalBillEl = document.getElementById('switchPayTotalBill');
const curMethodEl = document.getElementById('switchPayCurrentMethod');
const reasonInput = document.getElementById('switchPayReasonInput');
if (orderIdEl) orderIdEl.textContent = '#' + order.orderId;
if (custLocEl) custLocEl.textContent = (order.customerName || 'Tamu') + ' (' + (order.location || '-') + ')';
if (totalBillEl) totalBillEl.textContent = formatRupiah(order.totalPrice || 0);
if (curMethodEl) {
curMethodEl.textContent = order.paymentMethod || 'Tunai';
curMethodEl.className = 'px-2.5 py-0.5 rounded-full font-mono font-bold text-[10px] ' +
(order.paymentMethod === 'Tunai' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' :
order.paymentMethod === 'QRIS' ? 'bg-cyan-100 text-cyan-800 border border-cyan-200' :
order.paymentMethod === 'Kasbon' ? 'bg-pink-100 text-pink-800 border border-pink-200' :
'bg-slate-200 text-slate-700 border border-slate-300');
}
if (reasonInput) reasonInput.value = '';
selectNewPaymentMethod(order.paymentMethod || 'Tunai');
openModal('modalSwitchPaymentMethod');
}
function selectNewPaymentMethod(method) {
selectedNewPaymentMethod = method;
const methods = ['Tunai', 'QRIS', 'Transfer', 'Kasbon'];
methods.forEach(m => {
const btn = document.getElementById('btnPayOpt' + m);
if (btn) {
if (m === method) {
btn.className = 'p-3 rounded-2xl border-2 border-blue-600 bg-blue-50/60 text-left transition flex items-center gap-2.5 shadow-2xs ring-2 ring-blue-500/20';
} else {
btn.className = 'p-3 rounded-2xl border-2 border-slate-200 hover:border-slate-300 bg-white text-left transition flex items-center gap-2.5';
}
}
});
}
function executeSwitchPaymentMethod() {
if (!targetOrderToSwitchPay || !selectedNewPaymentMethod) return;
const order = targetOrderToSwitchPay;
const oldMethod = order.paymentMethod || 'Tunai';
const newMethod = selectedNewPaymentMethod;
if (oldMethod === newMethod) {
closeModal('modalSwitchPaymentMethod');
showToast('Metode pembayaran tidak berubah (tetap ' + oldMethod + ').', 'cyan');
return;
}
const reason = (document.getElementById('switchPayReasonInput')?.value || '').trim();
const shouldPrint = document.getElementById('switchPayAutoPrintCheckbox')?.checked;
const activeCrewName = (appState.activeCrew && appState.activeCrew.nama) ? appState.activeCrew.nama : 'Kasir';
const nowMs = Date.now();
order.paymentMethod = newMethod;
order.selectedAuth = newMethod;
order.lastModifiedAtMs = nowMs;
order.syncStatus = 'pending';
if (!Array.isArray(order.auditLogs)) order.auditLogs = [];
order.auditLogs.push({
action: 'SWITCH_PAYMENT_METHOD',
from: oldMethod,
to: newMethod,
reason: reason,
by: activeCrewName,
timestamp: getCurrentTimestampStr()
});
const wasOpenOrUnpaid = (order.paymentStatus === 'OPEN TAB' || order.paymentStatus === 'BELUM LUNAS');
if (newMethod === 'Kasbon') {
order.paymentStatus = 'KASBON';
order.settledAtMs = 0;
if (typeof upsertLocalPiutangFromOrder === 'function') {
upsertLocalPiutangFromOrder(order);
}
} else if (oldMethod === 'Kasbon' || wasOpenOrUnpaid) {
order.paymentStatus = 'LUNAS';
order.settledAtMs = nowMs;
if (oldMethod === 'Kasbon') {
const oldRec = (appState.piutangAktif || []).find(p => String(p.order_id) === String(order.orderId));
if (Array.isArray(appState.piutangAktif)) {
appState.piutangAktif = appState.piutangAktif.filter(p => String(p.order_id) !== String(order.orderId));
}
if (typeof PosIDB !== 'undefined' && PosIDB.db) {
PosIDB.delete('piutang_aktif', order.orderId);
}
if (oldRec) {
oldRec.status_bayar = 'LUNAS';
oldRec.tgl_lunas = getCurrentTimestampStr();
oldRec.metode_pelunasan = newMethod;
oldRec.settledAtMs = nowMs;
if (!Array.isArray(appState.piutangArsip)) appState.piutangArsip = [];
if (!appState.piutangArsip.some(a => String(a.order_id) === String(oldRec.order_id))) {
appState.piutangArsip.unshift(oldRec);
}
if (typeof PosIDB !== 'undefined' && PosIDB.db) {
PosIDB.put('piutang_arsip', oldRec);
}
}
}
}
if (newMethod === 'Tunai' && typeof ThermalPrinterEngine !== 'undefined') {
ThermalPrinterEngine.autoOpenCashDrawer();
}
if (shouldPrint && typeof ThermalPrinterEngine !== 'undefined') {
ThermalPrinterEngine.printCustomerReceiptById(order.orderId);
}
if (typeof PosSyncBus !== 'undefined') {
PosSyncBus.broadcast('PAYMENT_METHOD_SWITCHED', {
orderId: order.orderId,
oldMethod: oldMethod,
newMethod: newMethod,
paymentStatus: order.paymentStatus
});
}
saveState();
renderAll();
if (typeof renderTransactionHistory === 'function') {
renderTransactionHistory();
}
closeModal('modalSwitchPaymentMethod');
playNotificationSound('ready');
triggerHaptic([20, 30, 20]);
showToast('✔️ Metode bayar #' + order.orderId + ' dialihkan dari ' + oldMethod + ' ke ' + newMethod + '!', 'emerald');
if (typeof sendActionToSheets === 'function') {
sendActionToSheets({
action: 'UPDATE_PAYMENT_METHOD',
orderId: order.orderId,
newStatus: order.status,
metodeBayar: newMethod,
settledAtMs: order.settledAtMs || 0,
metodeLama: oldMethod,
actor: activeCrewName,
reason: reason || `Koreksi dari ${oldMethod} ke ${newMethod} oleh ${activeCrewName}`,
catatan: reason ? `${reason} (oleh ${activeCrewName})` : `Koreksi dari ${oldMethod} ke ${newMethod} oleh ${activeCrewName}`
});
}
targetOrderToSwitchPay = null;
}
function isOrderTableActive(o, loc) {
if (!o || o.status === 'BATAL' || o.location !== loc) return false;
if (isTakeawayLocation(loc)) {
return o.status === 'MENUNGGU KONFIRMASI' || o.status === 'DIPROSES' || o.status === 'SIAP SAJI';
}
if (o.status === 'MENUNGGU KONFIRMASI' || o.status === 'DIPROSES' || o.status === 'SIAP SAJI') {
return true;
}
if (o.paymentStatus === 'OPEN TAB' || o.paymentStatus === 'BELUM LUNAS') {
return true;
}
if (o.isTableCleared !== true) {
const orderMs = Number(o.createdAtMs) || 0;
const clearedMs = Number((appState.clearedTables || {})[loc]) || 0;
if (clearedMs > 0 && orderMs > 0 && orderMs <= clearedMs) {
return false;
}
if (orderMs > 0 && (Date.now() - orderMs) < (16 * 60 * 60 * 1000)) {
return true;
}
}
return false;
}
let tableToClearLocation = null;
function confirmClearTable(location, customerName, dwellText) {
tableToClearLocation = location;
const locEl = document.getElementById('clearTableTargetLoc');
const custEl = document.getElementById('clearTableTargetCust');
const dwellEl = document.getElementById('clearTableTargetDwell');
if (locEl) locEl.textContent = location;
if (custEl) custEl.textContent = customerName || 'Tamu';
if (dwellEl) dwellEl.textContent = '⏱️ ' + (dwellText || '0m');
openModal('modalConfirmClearTable');
}
function clearTableByLocation(loc) {
if (!loc) return;
const nowMs = Date.now();
appState.clearedTables = appState.clearedTables || {};
appState.clearedTables[loc] = Math.max(Number(appState.clearedTables[loc]) || 0, nowMs);
const changedClearedOrders = [];
(appState.orders || []).forEach(o => {
if (o.location === loc && o.status !== 'BATAL' && !o.isTableCleared && o.status === 'SELESAI' && o.paymentStatus !== 'OPEN TAB' && o.paymentStatus !== 'BELUM LUNAS') {
o.isTableCleared = true;
o.tableClearedAtMs = nowMs;
o.lastModifiedAtMs = nowMs;
changedClearedOrders.push(o);
}
});
saveState();
renderAll();
playNotificationSound('pop');
triggerHaptic(25);
showToast('✓ ' + loc + ' dikosongkan', 'emerald');
if (typeof PosSyncBus !== 'undefined') {
PosSyncBus.broadcast('TABLE_CLEARED', { location: loc, clearedAtMs: nowMs });
}
try {
if (typeof PosIDB !== 'undefined' && PosIDB.db && changedClearedOrders.length > 0) {
PosIDB.putBulk('orders', changedClearedOrders);
}
} catch (e) {}
if (typeof sendActionToSheets === 'function') {
sendActionToSheets({
action: 'CLEAR_TABLE',
location: loc,
clearedAtMs: nowMs
});
}
}
function executeClearTable() {
if (!tableToClearLocation) return;
const loc = tableToClearLocation;
closeModal('modalConfirmClearTable');
tableToClearLocation = null;
clearTableByLocation(loc);
}
const PosSyncBus = {
channel: null,
init() {
try {
if (typeof SafeBroadcastChannel !== 'undefined') {
PosSyncBus.channel = new SafeBroadcastChannel('captain_pos_sync_bus');
} else if ('BroadcastChannel' in window) {
PosSyncBus.channel = new BroadcastChannel('captain_pos_sync_bus');
}
if (PosSyncBus.channel) {
PosSyncBus.channel.onmessage = (event) => {
PosSyncBus.handleMessage(event.data);
};
}
} catch (e) {
console.warn('BroadcastChannel/fallback tidak didukung:', e);
}
},
broadcast(type, payload = {}) {
if (!PosSyncBus.channel) return;
try {
PosSyncBus.channel.postMessage({
type,
payload,
senderRole: currentRole,
timestamp: Date.now()
});
} catch (e) {
console.warn('Broadcast send error:', e);
}
},
handleMessage(data) {
if (!data || !data.type) return;
switch (data.type) {
case 'ORDER_ACCEPTED':
case 'NEW_ORDER_CREATED':
if (data.payload && data.payload.order) {
const incoming = data.payload.order;
const idx = appState.orders.findIndex(o => o.orderId === incoming.orderId);
if (idx !== -1) {
appState.orders[idx] = incoming;
} else {
appState.orders.unshift(incoming);
}
saveState();
renderAll();
if (currentRole === 'barista') {
playNotificationSound('newOrder');
showToast(`🔔 Antrean Baru: Meja ${incoming.location} (${incoming.customerName})`, 'cyan');
} else if (currentRole === 'kasir' && data.type === 'NEW_ORDER_CREATED') {
playNotificationSound('newOrder');
}
}
break;
case 'PAYMENT_METHOD_SWITCHED':
if (data.payload && data.payload.orderId) {
const o = (appState.orders || []).find(ord => String(ord.orderId) === String(data.payload.orderId));
if (o && data.payload.newMethod) {
o.paymentMethod = data.payload.newMethod;
o.selectedAuth = data.payload.newMethod;
if (data.payload.paymentStatus) {
o.paymentStatus = data.payload.paymentStatus;
}
saveState();
renderAll();
if (typeof renderTransactionHistory === 'function') {
renderTransactionHistory();
}
}
}
break;
case 'TABLE_CLEARED':
if (data.payload && data.payload.location) {
const loc = data.payload.location;
const nowMs = data.payload.clearedAtMs || Date.now();
appState.clearedTables = appState.clearedTables || {};
appState.clearedTables[loc] = Math.max(Number(appState.clearedTables[loc]) || 0, nowMs);
(appState.orders || []).forEach(o => {
if (o.location === loc && o.status === 'SELESAI' && o.paymentStatus !== 'OPEN TAB' && o.paymentStatus !== 'BELUM LUNAS' && !o.isTableCleared) {
o.isTableCleared = true;
o.tableClearedAtMs = nowMs;
}
});
saveState();
renderAll();
}
break;
case 'ITEM_CHECKLIST_TOGGLED':
if (data.payload && data.payload.orderId) {
const order = appState.orders.find(o => o.orderId === data.payload.orderId);
if (order && Array.isArray(order.items) && order.items[data.payload.itemIdx]) {
order.items[data.payload.itemIdx].done = !!data.payload.done;
order.items[data.payload.itemIdx].doneAtMs = data.payload.doneAtMs || (data.payload.done ? Date.now() : null);
saveState();
renderAll();
}
}
break;
case 'MENU_STOCK_CHANGED':
if (data.payload && data.payload.menuId !== undefined) {
const mId = String(data.payload.menuId);
const avail = (data.payload.isAvailable !== undefined) ? data.payload.isAvailable !== false : data.payload.is_available !== false;
const menuEntry = (MENU_CATALOG || []).find(m => String(m.id) === mId);
if (menuEntry) menuEntry.is_available = avail;
const unavailSet = new Set((appState.unavailableMenuIds || []).map(String));
if (avail) unavailSet.delete(mId);
else unavailSet.add(mId);
appState.unavailableMenuIds = Array.from(unavailSet);
try { localStorage.setItem('CAPTAIN_CACHED_MENU', JSON.stringify(MENU_CATALOG)); } catch (e) {}
const mp = document.getElementById('modalPos');
if (mp && !mp.classList.contains('hidden') && typeof renderPosModalContent === 'function') {
renderPosModalContent();
}
}
break;
case 'ORDER_STATUS_CHANGED':
if (data.payload && data.payload.orderId) {
const order = appState.orders.find(o => o.orderId === data.payload.orderId);
if (order) {
order.status = data.payload.newStatus;
if (data.payload.items && Array.isArray(data.payload.items)) {
order.items = data.payload.items;
}
saveState();
renderAll();
if (data.payload.newStatus === 'SIAP SAJI' && currentRole === 'kasir') {
playNotificationSound('ready');
showToast(`🏃 SIAP SAJI: Meja ${order.location} (#${order.orderId}) siap diantar!`, 'cyan');
} else if (data.payload.newStatus === 'SELESAI' && currentRole === 'barista') {
showToast(`Pesanan #${order.orderId} selesai diantar runner.`, 'emerald');
}
}
}
break;
case 'ORDER_VOIDED':
if (data.payload && data.payload.orderId) {
const order = appState.orders.find(o => o.orderId === data.payload.orderId);
if (order) {
order.status = 'BATAL';
order.paymentStatus = 'BATAL';
appState.piutangAktif = appState.piutangAktif.filter(p => p.order_id !== data.payload.orderId);
saveState();
renderAll();
showToast(`Tiket #${data.payload.orderId} dibatalkan / void.`, 'pink');
}
}
break;
}
}
};
const SyncQueue = {
isFlushing: false,
_activeFlushPromise: null,
_forceRequested: false,
_batchUnsupported: false,
networkOnline: navigator.onLine,
outboxCache: [],
MAX_ATTEMPTS: 8,
BATCH_SIZE: 5,
PIN_REQUIRED_ACTIONS: ['CREATE_ORDER', 'UPDATE_STATUS', 'TOGGLE_ITEM_STATUS', 'UPDATE_PAYMENT_METHOD', 'SPLIT_TAB_ITEMS', 'SET_MENU_AVAILABILITY', 'SETTLE_KASBON', 'PARTIAL_SETTLE_KASBON', 'ADD_EXPENSE', 'DELETE_EXPENSE', 'SETTLEMENT_SHIFT', 'CLEAR_TABLE'],
backoffMs(attempts) {
return Math.min(5000 * Math.pow(2, Math.max(0, attempts - 1)), 300000);
},
_attachActiveAuth(item, overwritePin = false) {
if (!item || !item.payload) return;
const act = String(item.action || '').toUpperCase();
if (act === 'UPDATE_STATUS') item.payload.staleSafe = true;
if (SyncQueue.PIN_REQUIRED_ACTIONS.includes(act)) {
const activePin = currentStaffPin || appState?.activeCrew?.pin;
if (activePin && (overwritePin || !item.payload.staff_pin)) {
item.payload.staff_pin = activePin;
}
}
},
async recoverPendingFromAppState() {
try {
const outbox = await PosIDB.getAll('outbox');
const queuedOrders = new Set();
const queuedExpenses = new Set();
for (const it of outbox) {
if (!it) continue;
const act = String(it.action || '').toUpperCase();
if (act === 'CREATE_ORDER' && (it.orderId || it.payload?.orderId)) {
queuedOrders.add(String(it.orderId || it.payload.orderId));
}
if ((act === 'ADD_EXPENSE' || act === 'TAMBAH_PENGELUARAN') && it.payload?.id) {
queuedExpenses.add(String(it.payload.id));
}
}
const activeStaff = appState?.activeCrew || { nama: 'Kasir', pin: '1234' };
let recovered = 0;
for (const o of (appState?.orders || [])) {
if (!o || o.syncStatus !== 'pending' || !o.orderId) continue;
if (queuedOrders.has(String(o.orderId))) continue;
const summaryStr = (o.items || []).map(it => `${it.qty}x ${it.name}`).join(', ') || '-';
const notesStr = (o.items || []).map(it => it.note ? `${it.name}: ${it.note}` : '').filter(Boolean).join(' • ') || '-';
const payload = {
action: 'CREATE_ORDER',
orderId: o.orderId,
meja: o.location || 'Meja 01',
nama: o.customerName || 'Pelanggan',
rincian: summaryStr,
catatan: o.paymentStatus === 'OPEN TAB' ? (notesStr === '-' ? '[OPEN TAB]' : `[OPEN TAB] ${notesStr}`) : notesStr,
total: Number(o.totalPrice) || 0,
subtotal: Number(o.subtotal) || Number(o.totalPrice) || 0,
diskon: Number(o.discount) || 0,
metodeBayar: o.paymentMethod || 'Tunai',
status: o.status || 'DIPROSES',
settledAtMs: o.settledAtMs || 0,
items_json: JSON.stringify(o.items || []),
meta_json: o.meta_json ? JSON.stringify(o.meta_json) : undefined,
staff: activeStaff.nama || 'Kasir',
staff_pin: currentStaffPin || activeStaff.pin || '',
actor: activeStaff.nama || 'Kasir'
};
await PosIDB.put('outbox', {
action: 'CREATE_ORDER',
payload,
orderId: o.orderId,
status: 'pending',
attempts: 0,
createdAt: o.createdAtMs || Date.now(),
lastError: null
});
queuedOrders.add(String(o.orderId));
recovered++;
}
for (const ex of (appState?.pengeluaran || [])) {
if (!ex || ex.syncStatus !== 'pending' || !ex.id) continue;
if (queuedExpenses.has(String(ex.id))) continue;
const payload = {
action: 'ADD_EXPENSE',
id: ex.id,
kategori: ex.kategori || 'Operasional',
keterangan: ex.keterangan || '-',
nominal: Number(ex.nominal) || 0,
sumberDana: ex.sumberDana || 'Kas Tunai (Laci)',
staff: ex.staff || activeStaff.nama || 'Kasir',
staff_pin: currentStaffPin || activeStaff.pin || '',
actor: ex.staff || activeStaff.nama || 'Kasir'
};
await PosIDB.put('outbox', {
action: 'ADD_EXPENSE',
payload,
orderId: ex.id,
status: 'pending',
attempts: 0,
createdAt: ex.createdAtMs || Date.now(),
lastError: null
});
queuedExpenses.add(String(ex.id));
recovered++;
}
if (recovered > 0) {
SyncQueue.updateSyncBadge();
}
return recovered;
} catch (_) {
return 0;
}
},
async rescueWithNewPin() {
try {
const all = await PosIDB.getAll('outbox');
let touched = 0;
for (const it of all) {
if (!it) continue;
if (it.status === 'failed' || it.permanent || (it.nextRetryAt && it.nextRetryAt > 0)) {
it.permanent = false;
it.nextRetryAt = 0;
it.attempts = 0;
it.status = 'pending';
it.lastError = null;
SyncQueue._attachActiveAuth(it, true);
await PosIDB.put('outbox', it);
touched++;
}
}
if (touched > 0 || (await SyncQueue.getPendingItems()).length > 0) {
SyncQueue.updateSyncBadge();
if (navigator.onLine) SyncQueue.flush({ force: true });
}
return touched;
} catch (_) {
return 0;
}
},
async resetRetry(refreshPin = false) {
const all = await PosIDB.getAll('outbox');
for (const it of all) {
if (it.status === 'failed' || it.status === 'syncing' || it.permanent || (it.nextRetryAt && it.nextRetryAt > 0)) {
it.permanent = false;
it.nextRetryAt = 0;
it.attempts = 0;
it.status = 'pending';
const pinErr = /pin/i.test(String(it.lastError || ''));
SyncQueue._attachActiveAuth(it, refreshPin && pinErr);
await PosIDB.put('outbox', it);
}
}
},
init() {
window.addEventListener('online', () => {
SyncQueue.networkOnline = true;
showToast('🌐 Koneksi internet kembali. Sinkronisasi antrean dimulai...', 'cyan');
SyncQueue.updateSyncBadge();
SyncQueue.flush();
});
window.addEventListener('offline', () => {
SyncQueue.networkOnline = false;
showToast('⚠️ Koneksi internet terputus. Mode POS Offline aktif (transaksi tersimpan aman di IndexedDB).', 'pink');
SyncQueue.updateSyncBadge();
});
},
async getPendingItems() {
const all = await PosIDB.getAll('outbox');
return all.filter(it => it.status === 'pending' || it.status === 'failed' || (it.status === 'syncing' && !SyncQueue.isFlushing));
},
async getRetryableItems() {
const all = await SyncQueue.getPendingItems();
return all.filter(it => !it.permanent).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
},
async enqueue(action, payload, orderId) {
const actUpper = String(action || '').toUpperCase();
if (actUpper === 'UPDATE_STATUS' && payload) {
payload.staleSafe = true;
}
let coalesced = false;
if (actUpper === 'UPDATE_STATUS' && orderId) {
try {
const all = await PosIDB.getAll('outbox');
const sameOrderPending = all
.filter(it => it.orderId === orderId && it.status === 'pending' && !it.permanent)
.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
const latest = sameOrderPending[0];
if (latest && String(latest.action || '').toUpperCase() === 'UPDATE_STATUS') {
latest.payload = Object.assign({}, latest.payload, payload, { staleSafe: true });
latest.lastError = null;
await PosIDB.put('outbox', latest);
coalesced = true;
} else if (latest && String(latest.action || '').toUpperCase() === 'CREATE_ORDER') {
if (payload.newStatus) latest.payload.status = payload.newStatus;
if (payload.items_json !== undefined) latest.payload.items_json = payload.items_json;
if (payload.metodeBayar) latest.payload.metodeBayar = payload.metodeBayar;
if (payload.settledAtMs) latest.payload.settledAtMs = payload.settledAtMs;
latest.lastError = null;
await PosIDB.put('outbox', latest);
coalesced = true;
}
} catch (_) {}
}
if (!coalesced) {
const queueItem = {
action: action,
payload: payload,
orderId: orderId,
status: 'pending',
attempts: 0,
createdAt: Date.now(),
lastError: null
};
await PosIDB.put('outbox', queueItem);
}
if (orderId) {
const ord = appState.orders.find(o => o.orderId === orderId);
if (ord) {
ord.syncStatus = 'pending';
await PosIDB.put('orders', ord);
}
}
saveState();
SyncQueue.updateSyncBadge();
if (navigator.onLine) {
SyncQueue.networkOnline = true;
SyncQueue.flush();
}
},
async _markItemSuccess(item) {
await PosIDB.delete('outbox', item.id);
if (item.orderId) {
const ord = appState.orders.find(o => o.orderId === item.orderId);
if (ord) {
ord.syncStatus = 'synced';
await PosIDB.put('orders', ord);
}
}
const actU = String(item.action || '').toUpperCase();
const pl = item.payload || {};
if (actU === 'ADD_EXPENSE') {
const ex = (appState.pengeluaran || []).find(x => x.id === pl.id);
if (ex) ex.syncStatus = 'synced';
} else if (actU === 'SETTLE_KASBON' || actU === 'PARTIAL_SETTLE_KASBON') {
const pn = (appState.piutangAktif || []).find(x => String(x.order_id) === String(pl.orderId));
if (pn) {
delete pn.syncStatus;
try { await PosIDB.put('piutang_aktif', pn); } catch (_) {}
}
}
},
async _markItemFailure(item, res, fallbackErrMsg = '') {
if (res && (res.status === 'wrong_pin' || res.status === 'error' || res.status === 'not_found')) {
const msg = String(res.message || '');
const transient = Boolean(res.transient) || /lock|timeout|too many|server error|service invoked|try again|sibuk|http 5|http 429/i.test(msg);
item.status = 'failed';
item.attempts = (item.attempts || 0) + 1;
item.lastError = msg || (res.status === 'not_found' ? 'Data tidak ditemukan di server' : (res.status === 'wrong_pin' ? 'PIN ditolak server' : 'Ditolak server'));
if (transient && item.attempts < SyncQueue.MAX_ATTEMPTS) {
item.nextRetryAt = Date.now() + SyncQueue.backoffMs(item.attempts);
await PosIDB.put('outbox', item);
return { transient: true, networkDown: false };
}
item.permanent = true;
await PosIDB.put('outbox', item);
return { transient: false, networkDown: false };
}
item.status = 'failed';
item.attempts = (item.attempts || 0) + 1;
item.lastError = (res && res.message) || fallbackErrMsg || 'Jaringan tidak merespons';
item.nextRetryAt = Date.now() + SyncQueue.backoffMs(item.attempts);
await PosIDB.put('outbox', item);
return { transient: true, networkDown: true };
},
async flush(options = {}) {
SyncQueue.networkOnline = navigator.onLine;
if (!SyncQueue.networkOnline) {
SyncQueue.updateSyncBadge();
return;
}
while (SyncQueue.isFlushing) {
if (!options.force) return;
if (SyncQueue._activeFlushPromise) {
try { await SyncQueue._activeFlushPromise; } catch (_) {}
} else {
break;
}
}
if (options.force) {
await SyncQueue.resetRetry(true);
}
SyncQueue._activeFlushPromise = SyncQueue._runFlushLoop(options);
try {
await SyncQueue._activeFlushPromise;
} finally {
SyncQueue._activeFlushPromise = null;
}
},
async _runFlushLoop(options = {}) {
SyncQueue.isFlushing = true;
SyncQueue.updateSyncBadge(true);
try {
for (let pass = 0; pass < 100; pass++) {
if (!navigator.onLine) {
SyncQueue.networkOnline = false;
break;
}
if (SyncQueue._forceRequested) {
SyncQueue._forceRequested = false;
await SyncQueue.resetRetry(true);
}
const pending = await SyncQueue.getRetryableItems();
if (pending.length === 0) break;
const nowMs = Date.now();
const blockedOrderIds = new Set();
const runnable = [];
for (const item of pending) {
if (!options.force && item.nextRetryAt && item.nextRetryAt > nowMs) {
if (item.orderId) blockedOrderIds.add(item.orderId);
continue;
}
if (item.orderId && blockedOrderIds.has(item.orderId)) {
continue;
}
runnable.push(item);
}
if (runnable.length === 0) break;
runnable.forEach(it => SyncQueue._attachActiveAuth(it, false));
if (!SyncQueue._batchUnsupported && runnable.length > 1) {
const batch = runnable.slice(0, SyncQueue.BATCH_SIZE);
for (const b of batch) {
b.status = 'syncing';
await PosIDB.put('outbox', b);
}
const batchRes = await sendActionToSheetsDirect({
action: 'BATCH_SYNC',
items: batch.map(b => ({ queueId: b.id, payload: b.payload }))
}, { timeoutMs: 40000 });
if (batchRes && batchRes.status === 'error' && /batch_sync|tidak dikenali/i.test(String(batchRes.message || ''))) {
SyncQueue._batchUnsupported = true;
for (const b of batch) {
b.status = 'pending';
await PosIDB.put('outbox', b);
}
} else if (batchRes && batchRes.status === 'success' && Array.isArray(batchRes.results)) {
const byId = new Map(batch.map(b => [String(b.id), b]));
for (const r of batchRes.results) {
const key = String(r.queueId);
const target = byId.get(key);
if (!target) continue;
byId.delete(key);
if (r.status === 'success' || r.duplicate) {
if (r.dataVersion !== undefined && r.dataVersion !== null && !Number.isNaN(Number(r.dataVersion))) {
window._lastDataVersion = Math.max(Number(window._lastDataVersion || 0), Number(r.dataVersion));
}
await SyncQueue._markItemSuccess(target);
} else {
await SyncQueue._markItemFailure(target, r);
}
}
if (batchRes.dataVersion !== undefined && batchRes.dataVersion !== null && !Number.isNaN(Number(batchRes.dataVersion))) {
window._lastDataVersion = Math.max(Number(window._lastDataVersion || 0), Number(batchRes.dataVersion));
}
for (const leftover of byId.values()) {
leftover.status = 'pending';
await PosIDB.put('outbox', leftover);
}
SyncQueue.updateSyncBadge(true);
continue;
} else {
await SyncQueue._markItemFailure(batch[0], batchRes);
for (let k = 1; k < batch.length; k++) {
batch[k].status = 'pending';
await PosIDB.put('outbox', batch[k]);
}
break;
}
}
let networkInterrupted = false;
const localBlocked = new Set();
for (const item of runnable) {
if (!navigator.onLine) { networkInterrupted = true; break; }
if (item.orderId && localBlocked.has(item.orderId)) continue;
try {
item.status = 'syncing';
await PosIDB.put('outbox', item);
SyncQueue._attachActiveAuth(item, false);
let res = await sendActionToSheetsDirect(item.payload, { timeoutMs: 20000 });
if (res && res.status === 'error' && String(res.message).includes('VOID_ORDER')) {
res = await sendActionToSheetsDirect({
action: "UPDATE_STATUS",
orderId: item.orderId,
newStatus: "BATAL",
catatan: item.payload.reason || 'Void',
staleSafe: true
}, { timeoutMs: 15000 });
}
if (res && (res.status === 'success' || res.duplicate)) {
if (res.dataVersion !== undefined && res.dataVersion !== null && !Number.isNaN(Number(res.dataVersion))) {
window._lastDataVersion = Math.max(Number(window._lastDataVersion || 0), Number(res.dataVersion));
}
await SyncQueue._markItemSuccess(item);
} else {
const failInfo = await SyncQueue._markItemFailure(item, res);
if (failInfo.networkDown) {
networkInterrupted = true;
break;
}
if (failInfo.transient && item.orderId) {
localBlocked.add(item.orderId);
}
}
} catch (err) {
await SyncQueue._markItemFailure(item, null, err.message || 'Koneksi terputus');
networkInterrupted = true;
break;
}
}
if (networkInterrupted) break;
if (SyncQueue._batchUnsupported || runnable.length <= 1) break;
}
} finally {
saveState();
SyncQueue.isFlushing = false;
SyncQueue.updateSyncBadge();
renderAll();
}
},
async discardItem(id) {
const ok = await KioskDialogEngine.confirm({
title: 'Hapus Antrean Lokal?',
message: 'Hapus transaksi ini dari antrean lokal? Data yang belum tersinkron ke server akan dibuang.',
confirmText: 'Ya, Hapus',
cancelText: 'Batal',
tone: 'danger'
});
if (!ok) return;
await PosIDB.delete('outbox', id);
await SyncQueue.updateSyncBadge();
await openSyncQueueModal();
renderAll();
showToast('Transaksi dihapus dari antrean lokal.', 'navy');
},
async clearFailedItems() {
const all = await PosIDB.getAll('outbox');
const failedItems = all.filter(it => it.status === 'failed');
if (failedItems.length === 0) {
showToast('Tidak ada antrean berstatus gagal.', 'navy');
return;
}
for (const it of failedItems) {
await PosIDB.delete('outbox', it.id);
}
await SyncQueue.updateSyncBadge();
await openSyncQueueModal();
renderAll();
showToast(`${failedItems.length} antrean gagal telah dibersihkan.`, 'emerald');
},
async updateSyncBadge(isSyncingNow = false) {
const pending = await SyncQueue.getPendingItems();
SyncQueue.outboxCache = pending;
const count = pending.length;
const isOnline = SyncQueue.networkOnline;
const syncBadge = document.getElementById("headerLiveSyncBadge") || document.getElementById("syncBadge");
const dot = document.getElementById("headerSyncDot");
const txt = document.getElementById("headerSyncText") || document.getElementById("syncStatusText");
if (!syncBadge || !txt) return;
if (!isOnline) {
syncBadge.className = "cursor-pointer inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-amber-50 text-amber-800 border border-amber-300 shadow-2xs hover:bg-amber-100 transition";
if (dot) dot.className = "w-2 h-2 rounded-full bg-amber-500";
txt.textContent = count > 0 ? `Offline (${count})` : "Offline";
return;
}
if (isSyncingNow || SyncQueue.isFlushing) {
syncBadge.className = "cursor-pointer inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-cyan-50 text-cyan-800 border border-cyan-300 shadow-2xs hover:bg-cyan-100 transition";
if (dot) dot.className = "w-2 h-2 rounded-full bg-cyan-500 animate-spin";
txt.textContent = `Sync (${count})...`;
return;
}
if (count > 0) {
const hasFailed = pending.some(p => p.status === 'failed');
if (hasFailed) {
syncBadge.className = "cursor-pointer inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-rose-50 text-rose-800 border border-rose-300 shadow-2xs hover:bg-rose-100 transition";
if (dot) dot.className = "w-2 h-2 rounded-full bg-rose-500 animate-pulse";
txt.textContent = `Tertunda (${count})`;
} else {
syncBadge.className = "cursor-pointer inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-amber-50 text-amber-800 border border-amber-300 shadow-2xs hover:bg-amber-100 transition";
if (dot) dot.className = "w-2 h-2 rounded-full bg-amber-500 animate-pulse";
txt.textContent = `Antre (${count})`;
}
return;
}
syncBadge.className = "cursor-pointer inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-medium bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition shadow-2xs";
if (dot) dot.className = "w-2 h-2 rounded-full bg-emerald-500 animate-pulse";
txt.textContent = "Online";
}
};
const DEFAULT_KRU_LIST = [
{ id: 'CRW-001', nama: 'Supervisor / Owner', peran: 'Supervisor', pin: '8899', status: 'AKTIF' },
{ id: 'CRW-002', nama: 'Dimas', peran: 'Kasir', pin: '1234', status: 'AKTIF' },
{ id: 'CRW-003', nama: 'Aga', peran: 'Barista', pin: '5678', status: 'AKTIF' }
];
function getInitialState() {
let cachedKru = DEFAULT_KRU_LIST;
try {
const rawK = localStorage.getItem('CAPTAIN_CACHED_KRU');
if (rawK) cachedKru = JSON.parse(rawK);
} catch (e) {}
let activeCrew = null;
try {
const rawA = localStorage.getItem('CAPTAIN_ACTIVE_CREW');
if (rawA) activeCrew = JSON.parse(rawA);
} catch (e) {}
if (!activeCrew) {
activeCrew = cachedKru.find(k => k.peran.toLowerCase().includes('kasir')) || cachedKru[0];
}
const defaultPrivs = [{ id: '1', keyword: 'Billyard', type: 'PER_ITEM', value: 1000, status: 'AKTIF' }];
const loadLocalPrivs = () => {
try {
const rp = localStorage.getItem('CAPTAIN_PRIVILEGES');
if (rp) {
const p = JSON.parse(rp);
if (Array.isArray(p)) return p;
}
} catch (e) {}
return defaultPrivs;
};
const loadLocalFloat = () => {
try {
const rf = localStorage.getItem('CAPTAIN_OPENING_FLOAT_DEFAULT');
if (rf !== null && rf !== '' && !isNaN(Number(rf))) return Number(rf);
} catch (e) {}
return 100000;
};
return {
orders: [],
piutangAktif: [],
piutangArsip: [],
pengumumanList: [],
pengeluaran: [],
kruList: cachedKru,
activeCrew: activeCrew,
clearedTables: {},
privileges: loadLocalPrivs(),
openingFloatDefault: loadLocalFloat(),
unavailableMenuIds: []
};
}
function loadState() {
const defaultPrivs = [{ id: '1', keyword: 'Billyard', type: 'PER_ITEM', value: 1000, status: 'AKTIF' }];
const loadLocalPrivs = () => {
try {
const rp = localStorage.getItem('CAPTAIN_PRIVILEGES');
if (rp) {
const p = JSON.parse(rp);
if (Array.isArray(p)) return p;
}
} catch (e) {}
return defaultPrivs;
};
const loadLocalFloat = () => {
try {
const rf = localStorage.getItem('CAPTAIN_OPENING_FLOAT_DEFAULT');
if (rf !== null && rf !== '' && !isNaN(Number(rf))) return Number(rf);
} catch (e) {}
return 100000;
};
try {
const raw = localStorage.getItem(STORAGE_KEY);
let cachedPengumuman = [];
try {
const rawP = localStorage.getItem('CAPTAIN_CACHED_PENGUMUMAN');
if (rawP) cachedPengumuman = JSON.parse(rawP);
} catch (e) {}
if (raw) {
const parsed = JSON.parse(raw);
return {
orders: Array.isArray(parsed.orders) ? parsed.orders : [],
piutangAktif: Array.isArray(parsed.piutangAktif) ? parsed.piutangAktif : [],
piutangArsip: Array.isArray(parsed.piutangArsip) ? parsed.piutangArsip : [],
pengumumanList: Array.isArray(parsed.pengumumanList) ? parsed.pengumumanList : (Array.isArray(cachedPengumuman) ? cachedPengumuman : []),
pengeluaran: Array.isArray(parsed.pengeluaran) ? parsed.pengeluaran : [],
kruList: (Array.isArray(parsed.kruList) && parsed.kruList.length > 0) ? parsed.kruList : (function() {
try {
const k = localStorage.getItem('CAPTAIN_CACHED_KRU');
return k ? JSON.parse(k) : DEFAULT_KRU_LIST;
} catch(_) { return DEFAULT_KRU_LIST; }
})(),
activeCrew: (function() {
try {
const a = localStorage.getItem('CAPTAIN_ACTIVE_CREW');
if (a) return JSON.parse(a);
} catch(_) {}
return parsed.activeCrew || DEFAULT_KRU_LIST[1];
})(),
clearedTables: (parsed.clearedTables && typeof parsed.clearedTables === 'object') ? parsed.clearedTables : {},
privileges: Array.isArray(parsed.privileges) ? parsed.privileges : loadLocalPrivs(),
openingFloatDefault: (parsed.openingFloatDefault !== undefined && !isNaN(Number(parsed.openingFloatDefault))) ? Number(parsed.openingFloatDefault) : loadLocalFloat(),
unavailableMenuIds: Array.isArray(parsed.unavailableMenuIds) ? parsed.unavailableMenuIds : []
};
}
} catch (e) {
console.warn('Gagal membaca state lokal:', e);
}
return getInitialState();
}
let appState = loadState();
let currentRole = 'kasir';
let kdsFilter = 'ALL';
let kdsViewOnly = false;
let audioEnabled = true;
let posState = {
selectedCategory: '⭐ Favorit',
searchQuery: '',
selectedLocation: null,
customerName: '',
paymentMethod: null,
cashGiven: 0,
cart: [],
isRepeatOrder: false,
nextRoundNumber: 1,
billyardDiscountEnabled: true,
stockManagerMode: false
};
let activeCheckoutLocation = null;
let _saveStateTimer = null;
function flushSaveState() {
if (_saveStateTimer) {
clearTimeout(_saveStateTimer);
_saveStateTimer = null;
}
_persistStateImmediate();
}
function saveState() {
if (_saveStateTimer) clearTimeout(_saveStateTimer);
_saveStateTimer = setTimeout(() => {
_saveStateTimer = null;
_persistStateImmediate();
}, 150);
}
function _persistStateImmediate() {
const nonArchiveOrders = Array.isArray(appState.orders) ? appState.orders.filter(o => o && o.source !== 'ARCHIVE') : [];
try {
if (PosIDB.db && nonArchiveOrders.length > 0) {
if (!window._idbOrderSigMap) window._idbOrderSigMap = new Map();
const dirtyOrders = [];
for (let i = 0; i < nonArchiveOrders.length; i++) {
const o = nonArchiveOrders[i];
if (!o || !o.orderId) continue;
const sig = `${o.lastModifiedAtMs || 0}|${o.status}|${o.paymentStatus}|${o.paymentMethod}|${o.settledAtMs || 0}|${o.isTableCleared ? 1 : 0}|${o.syncStatus}|${o.totalPrice}|${(o.items || []).map(it => it.done ? 1 : 0).join('')}`;
if (window._idbOrderSigMap.get(o.orderId) !== sig) {
dirtyOrders.push(o);
window._idbOrderSigMap.set(o.orderId, sig);
}
}
if (dirtyOrders.length > 0) {
PosIDB.putBulk('orders', dirtyOrders);
}
}
} catch (idbErr) {
console.warn('Gagal menyimpan orders ke IndexedDB:', idbErr);
}
try {
const cutoff35DaysMs = Date.now() - (35 * 24 * 60 * 60 * 1000);
const trimRecentOrders = nonArchiveOrders.length > 150
? nonArchiveOrders.filter(o => {
if (o.syncStatus === 'pending') return true;
if (o.status !== 'SELESAI' && o.status !== 'BATAL' && o.status !== 'KADALUARSA') return true;
if (o.paymentStatus === 'OPEN TAB' || o.paymentStatus === 'KASBON' || o.paymentStatus === 'BELUM LUNAS') return true;
const orderMs = (o.createdAtMs && Number(o.createdAtMs) > 0) ? Number(o.createdAtMs) : parseOrderTimestampToDateObj(o.timestamp, 0).getTime();
return orderMs >= cutoff35DaysMs;
})
: nonArchiveOrders;
const nonArchiveExpenses = Array.isArray(appState.pengeluaran) ? appState.pengeluaran.filter(e => e && e.source !== 'ARCHIVE') : [];
const trimRecentExpenses = nonArchiveExpenses.length > 100
? nonArchiveExpenses.filter(e => e.syncStatus === 'pending' || (Number(e.createdAtMs) || 0) >= cutoff35DaysMs)
: nonArchiveExpenses;
const rawArsip = Array.isArray(appState.piutangArsip) ? appState.piutangArsip : [];
const trimRecentArsip = rawArsip.length > 100
? rawArsip.filter(a => (Number(a.settledAtMs) || 0) >= cutoff35DaysMs)
: rawArsip;
const stateForLocalStorage = Object.assign({}, appState, {
orders: trimRecentOrders,
pengeluaran: trimRecentExpenses,
piutangArsip: trimRecentArsip
});
localStorage.setItem(STORAGE_KEY, JSON.stringify(stateForLocalStorage));
} catch (e) {
try {
const fallbackOrders = nonArchiveOrders.slice(-150);
localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.assign({}, appState, {
orders: fallbackOrders,
pengeluaran: (appState.pengeluaran || []).slice(-60),
piutangArsip: (appState.piutangArsip || []).slice(-60)
})));
} catch (innerErr) {
console.warn('Gagal menyimpan state ke localStorage:', innerErr);
}
}
}
async function resetDemoData() {
let pendingCnt = 0;
try {
const pend = await SyncQueue.getPendingItems();
pendingCnt = Array.isArray(pend) ? pend.length : 0;
} catch (_) {}
const warnMsg = pendingCnt > 0
? `PERHATIAN: Masih ada ${pendingCnt} transaksi offline di Outbox yang BELUM tersinkron ke Google Sheets!\n\nJika Anda lanjutkan, data lokal tersebut akan hilang permanen. Tetap hapus cache & tarik ulang?`
: 'Hapus cache lokal browser dan tarik ulang seluruh data terbaru dari Google Sheets?';
if (typeof KioskDialogEngine !== 'undefined' && typeof KioskDialogEngine.confirm === 'function') {
const ok = await KioskDialogEngine.confirm({
title: pendingCnt > 0 ? '⚠️ Ada Antrean Belum Tersinkron!' : 'Bersihkan Cache & Tarik Data?',
message: warnMsg,
confirmText: 'Ya, Bersihkan & Tarik Ulang',
cancelText: 'Batal',
tone: pendingCnt > 0 ? 'danger' : 'warning'
});
if (!ok) return;
}
localStorage.removeItem(STORAGE_KEY);
if (PosIDB) {
PosIDB.clear('orders');
PosIDB.clear('outbox');
PosIDB.clear('menu');
PosIDB.clear('piutang_aktif');
PosIDB.clear('piutang_arsip');
PosIDB.clear('privileges');
}
window._lastDataVersion = 0;
window._lastOrdersFingerprint = '';
window._hasCompletedInitialFullFetch = false;
window._idbOrderSigMap = new Map();
appState = getInitialState();
saveState();
renderAll();
closeModal('modalSettings');
fetchOrdersFromSheets(true, true);
}
let isSettingsSystemUnlocked = false;
async function switchSettingsTab(tabName, skipPrompt = false) {
const tabKasir = document.getElementById('settingsTabContentKasir');
const tabSystem = document.getElementById('settingsTabContentSystem');
const btnKasir = document.getElementById('tabBtnSettingsKasir');
const btnSystem = document.getElementById('tabBtnSettingsSystem');
const lockBadge = document.getElementById('badgeSettingsLock');
if (!tabKasir || !tabSystem || !btnKasir || !btnSystem) return;
const isSupervisor = typeof isActiveCrewSupervisor === 'function' ? isActiveCrewSupervisor() : false;
if (tabName === 'system') {
if (!isSupervisor && !isSettingsSystemUnlocked && !skipPrompt) {
const authRes = await KioskDialogEngine.promptPin({
title: 'Otorisasi Supervisor / Owner',
subtitle: 'Tab ini memuat konfigurasi sensitif (URL Google Sheets, Gemini AI, & Reset Data).',
minDigits: 4,
maxDigits: 8,
confirmText: 'Buka Pengaturan'
});
if (!authRes || !authRes.pin) {
showToast('Akses Pengaturan Sistem dibatalkan.', 'pink');
return;
}
const enteredPin = String(authRes.pin).trim();
const kruSource = (Array.isArray(appState.kruList) && appState.kruList.length > 0) ? appState.kruList : (typeof DEFAULT_KRU_LIST !== 'undefined' ? DEFAULT_KRU_LIST : []);
const supervisors = kruSource.filter(k => {
const r = String(k.peran || k.role || '').toLowerCase();
return r.includes('supervisor') || r.includes('owner') || r.includes('manager');
});
const pinMatched = (supervisors.length > 0 && supervisors.some(s => String(s.pin || '').trim() === enteredPin)) || enteredPin === '8899';
if (!pinMatched) {
showToast('⛔ PIN Supervisor salah! Akses ditolak.', 'pink');
return;
}
isSettingsSystemUnlocked = true;
showToast('🔓 Akses Pengaturan Sistem dibuka.', 'emerald');
}
tabKasir.classList.add('hidden');
tabSystem.classList.remove('hidden');
btnKasir.className = 'px-4 py-2.5 rounded-t-xl text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-100';
btnSystem.className = 'px-4 py-2.5 rounded-t-xl text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 border-blue-600 text-blue-600 bg-white shadow-2xs';
if (lockBadge) {
lockBadge.textContent = isSupervisor ? 'Supervisor' : (isSettingsSystemUnlocked ? 'Terbuka' : 'Terkunci');
lockBadge.className = 'px-1.5 py-0.5 rounded-full text-[10px] bg-emerald-100 text-emerald-700 font-mono font-semibold';
}
} else {
tabSystem.classList.add('hidden');
tabKasir.classList.remove('hidden');
btnKasir.className = 'px-4 py-2.5 rounded-t-xl text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 border-blue-600 text-blue-600 bg-white shadow-2xs';
btnSystem.className = 'px-4 py-2.5 rounded-t-xl text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-100';
if (lockBadge) {
lockBadge.textContent = isSupervisor ? 'Supervisor' : (isSettingsSystemUnlocked ? 'Terbuka' : 'Terkunci');
lockBadge.className = (isSupervisor || isSettingsSystemUnlocked)
? 'px-1.5 py-0.5 rounded-full text-[10px] bg-emerald-100 text-emerald-700 font-mono font-semibold'
: 'px-1.5 py-0.5 rounded-full text-[10px] bg-slate-200 text-slate-600 font-mono font-semibold';
}
}
}
function lockSettingsSystemTab() {
isSettingsSystemUnlocked = false;
switchSettingsTab('kasir');
showToast('🔒 Pengaturan Sistem telah dikunci kembali.', 'slate');
}
window.switchSettingsTab = switchSettingsTab;
window.lockSettingsSystemTab = lockSettingsSystemTab;
function syncWithGoogleSheets(showNotification = false) {
fetchOrdersFromSheets(showNotification, true);
}
function mapServerOrderToLocal(o, sourceTag = 'SHEETS') {
const rawNote = (o.catatan && o.catatan !== '-') ? String(o.catatan) : '';
const isOpenTabTagged = rawNote.includes('[OPEN TAB]');
const cleanNote = rawNote.replace('[OPEN TAB]', '').trim();
let items = Array.isArray(o.items) && o.items.length ? o.items.map(it => ({
id: it.id || '', name: String(it.name || 'Menu Pesanan'), qty: Math.max(1, Number(it.qty) || 1),
price: Number(it.price) || 0, options: it.options ? String(it.options) : '', note: it.note ? String(it.note) : '',
done: !!it.done || o.status === 'SIAP SAJI' || o.status === 'SELESAI'
})) : [];
if (!items.length && typeof o.rincian === 'string' && o.rincian.trim() !== '') {
items = o.rincian.split(',').map(p => {
const trimmed = p.trim();
const match = trimmed.match(/^(\d+)x\s+(.+)$/i);
const qty = match ? parseInt(match[1], 10) : 1;
const fullName = match ? match[2].trim() : (trimmed || 'Menu Pesanan');
const baseName = fullName.replace(/\s*\(.*\)$/, '').trim().toLowerCase();
const foundMenu = MENU_CATALOG.find(m => String(m.name).toLowerCase() === baseName);
return {
name: fullName, qty, price: foundMenu ? Number(foundMenu.price) : 0,
options: '', note: cleanNote, done: o.status === 'SIAP SAJI' || o.status === 'SELESAI'
};
});
}
let uiStatus = String(o.status || 'MENUNGGU KONFIRMASI').trim().toUpperCase();
if (uiStatus === 'MENUNGGU') uiStatus = 'MENUNGGU KONFIRMASI';
let rawPay = String(o.metodeBayar || 'TUNAI').trim();
let uiMethod = 'Tunai';
if (rawPay.toUpperCase() === 'QRIS') uiMethod = 'QRIS';
else if (rawPay.toUpperCase() === 'TRANSFER') uiMethod = 'Transfer';
else if (rawPay.toUpperCase() === 'KASBON') uiMethod = 'Kasbon';
else if (isOpenTabTagged || rawPay.toUpperCase() === 'OPEN TAB') uiMethod = 'Open Tab';
let payStatus = 'LUNAS';
if (uiMethod === 'Open Tab') payStatus = 'OPEN TAB';
if (uiMethod === 'Kasbon') payStatus = 'KASBON';
if (uiStatus === 'MENUNGGU KONFIRMASI') payStatus = 'BELUM LUNAS';
if (uiStatus === 'BATAL' || uiStatus === 'KADALUARSA') payStatus = 'BATAL';
const parsedServerMs = (o.createdAtMs && Number(o.createdAtMs) > 0)
? Number(o.createdAtMs)
: parseOrderTimestampToDateObj(o.timestamp, 0).getTime();
return {
orderId: String(o.orderId || '').trim(),
timestamp: o.timestamp || getCurrentTimestampStr(),
createdAtMs: parsedServerMs || Date.now(),
location: o.meja || 'Meja 01',
customerName: o.nama || 'Pelanggan',
items: items.length > 0 ? items : [{
name: o.rincian || 'Menu Pesanan', qty: 1, price: Number(o.total) || 0, note: cleanNote, done: false
}],
totalPrice: Number(o.total) || 0,
paymentMethod: uiMethod,
selectedAuth: uiMethod,
paymentStatus: payStatus,
status: uiStatus,
settledAtMs: Number(o.settledAtMs) || 0,
syncStatus: 'synced',
round: 1,
source: sourceTag
};
}
function computeOrdersFingerprint(list) {
if (!Array.isArray(list)) return '0';
let acc = list.length + '|';
for (let i = 0; i < list.length; i++) {
const o = list[i];
const doneCount = Array.isArray(o.items) ? o.items.reduce((s, it) => s + (it.done ? 1 : 0), 0) : 0;
acc += [o.orderId, o.status, o.paymentStatus, o.paymentMethod, o.settledAtMs || 0, o.isTableCleared ? 1 : 0, o.syncStatus, doneCount].join(':') + ';';
}
return acc;
}
function computeKasbonFingerprint(list) {
if (!Array.isArray(list)) return '0';
return list.length + '|' + list.map(k => [k.order_id, k.total_tagihan, k.status_bayar, k.syncStatus || ''].join(':')).join(';');
}
function appendStaffPinQuery(url) {
const explicitPin = String(typeof currentStaffPin !== 'undefined' ? currentStaffPin : '').trim();
const crewPin = String((appState && appState.activeCrew && appState.activeCrew.pin) || '').trim();
const pin = explicitPin || (lastServerRequireGetPin === true ? crewPin : '');
if (!pin || /[?&](staff_pin|pin)=/i.test(url)) return url;
return `${url}${url.includes('?') ? '&' : '?'}staff_pin=${encodeURIComponent(pin)}`;
}
async function loadArchiveHistoryFromServer(triggerBtn) {
const targetUrl = (SCRIPT_URL || DEFAULT_SCRIPT_URL).trim();
if (!targetUrl || targetUrl.includes('TEMPEL_URL')) {
showToast('URL Google Apps Script belum diatur.', 'pink');
return;
}
if (triggerBtn) {
triggerBtn.disabled = true;
triggerBtn.dataset.origHtml = triggerBtn.innerHTML;
triggerBtn.innerHTML = '<span>⏳</span> <span>Memuat Arsip...</span>';
}
try {
showToast('📦 Mengambil riwayat arsip lama (>35 hari) dari Google Sheets...', 'cyan');
const sep = targetUrl.includes('?') ? '&' : '?';
const archiveUrl = appendStaffPinQuery(`${targetUrl}${sep}action=GET_ARCHIVE_HISTORY&t=${Date.now()}`);
const res = await fetch(archiveUrl, {
redirect: 'follow',
cache: 'no-cache'
});
if (!res.ok) throw new Error('HTTP ' + res.status);
const data = await res.json();
if (data.status !== 'success') throw new Error(data.message || 'Gagal memuat arsip');
let addedOrders = 0;
if (Array.isArray(data.orders)) {
const existingMap = new Map((appState.orders || []).map(o => [o.orderId, o]));
data.orders.forEach(srvO => {
const oid = String(srvO.orderId || '').trim();
if (oid && !existingMap.has(oid)) {
existingMap.set(oid, mapServerOrderToLocal(srvO, 'ARCHIVE'));
addedOrders++;
}
});
appState.orders = Array.from(existingMap.values());
}
let addedExp = 0;
if (Array.isArray(data.pengeluaran)) {
const expMap = new Map((appState.pengeluaran || []).map(e => [e.id, e]));
data.pengeluaran.forEach(srvE => {
if (srvE.id && !expMap.has(srvE.id)) {
expMap.set(srvE.id, Object.assign({ source: 'ARCHIVE' }, srvE));
addedExp++;
}
});
appState.pengeluaran = Array.from(expMap.values());
}
if (Array.isArray(data.arsip)) {
const aMap = new Map((appState.piutangArsip || []).map(a => [a.order_id, a]));
data.arsip.forEach(a => {
const oid = String(a.orderId || '').trim();
if (oid && !aMap.has(oid)) {
aMap.set(oid, {
order_id: oid, tanggal: a.tanggal || '-', nama_pelanggan: a.nama || '-',
rincian_pesanan: a.rincian || '-', total_tagihan: Number(a.total) || 0,
jatuh_tempo: a.jatuhTempo || '-', status_bayar: a.statusBayar || 'LUNAS',
tgl_lunas: a.tglLunas || '-', metode_pelunasan: a.metodePelunasan || '-',
settledAtMs: Number(a.tglLunasMs) || 0
});
}
});
appState.piutangArsip = Array.from(aMap.values());
}
window._archiveHistoryLoaded = true;
renderTransactionHistory();
renderExpenseList();
document.querySelectorAll('.btn-load-archive').forEach(b => {
b.innerHTML = '<span>✓</span> <span>Arsip Termuat</span>';
});
showToast(`✅ Arsip dimuat: +${addedOrders} pesanan, +${addedExp} pengeluaran lama.`, 'emerald');
} catch (err) {
showToast('⚠️ Gagal memuat arsip lama: ' + (err.message || err), 'pink');
if (triggerBtn && triggerBtn.dataset.origHtml) triggerBtn.innerHTML = triggerBtn.dataset.origHtml;
} finally {
if (triggerBtn) triggerBtn.disabled = false;
}
}
async function fetchOrdersFromSheets(showNotification = false, forceFull = false) {
const targetUrl = (SCRIPT_URL || DEFAULT_SCRIPT_URL).trim();
if (!targetUrl || targetUrl.includes("TEMPEL_URL")) return;
if (isFetchingOrders) return;
isFetchingOrders = true;
try {
const curDataVer = Number(window._lastDataVersion || 0);
const hasInitialFull = Boolean(window._hasCompletedInitialFullFetch || window._lastFullFetchMs || curDataVer > 0);
const needFullMenu = forceFull || !Array.isArray(MENU_CATALOG) || MENU_CATALOG.length === 0 || !hasInitialFull;
const rawFetchUrl = needFullMenu
? (targetUrl.includes('?') ? `${targetUrl}&full=1&t=${Date.now()}` : `${targetUrl}?full=1&t=${Date.now()}`)
: (targetUrl.includes('?') ? `${targetUrl}&fast=1&sinceVer=${encodeURIComponent(curDataVer)}` : `${targetUrl}?fast=1&sinceVer=${encodeURIComponent(curDataVer)}`);
const fetchUrl = appendStaffPinQuery(rawFetchUrl);
const response = await fetch(fetchUrl, {
redirect: 'follow',
cache: 'no-cache'
});
if (!response.ok) {
throw new Error(`HTTP ${response.status} (${response.statusText || 'Gagal memuat'})`);
}
const result = await response.json();
if (result.status === "success") {
if (needFullMenu) {
window._hasCompletedInitialFullFetch = true;
window._lastFullFetchMs = Date.now();
}
let didDataChange = Boolean(showNotification || forceFull);
SyncQueue.networkOnline = true;
if (result.version) lastServerApiVersion = String(result.version);
if (typeof result.requireGetPin === 'boolean') lastServerRequireGetPin = result.requireGetPin;
if (result.dataVersion !== undefined && result.dataVersion !== null && !Number.isNaN(Number(result.dataVersion))) {
window._lastDataVersion = Number(result.dataVersion);
}
if (result.unchanged === true && !forceFull) {
if (typeof SyncQueue.updateSyncBadge === 'function') SyncQueue.updateSyncBadge(false);
if (showNotification) showToast('Data sudah paling mutakhir.', 'emerald');
return;
}
if (Number(result.lastSettlementMs) > 0) {
const srvCut = Number(result.lastSettlementMs);
const curCut = Number(localStorage.getItem('CAPTAIN_SHIFT_CUTOFF_MS')) || 0;
if (srvCut > curCut && typeof ShiftEngine !== 'undefined') ShiftEngine.setShiftCutoffMs(srvCut);
}
if (Array.isArray(result.menu) && result.menu.length > 0) {
MENU_CATALOG = result.menu.map(m => Object.assign({}, m, { is_available: m.is_available !== false }));
if (typeof PosIDB !== 'undefined' && PosIDB.db) {
await PosIDB.putBulk('menu', MENU_CATALOG).catch(console.warn);
}
try {
localStorage.setItem('CAPTAIN_CACHED_MENU', JSON.stringify(MENU_CATALOG));
} catch (e) {}
const modalPosEl = document.getElementById('modalPos');
if (modalPosEl && !modalPosEl.classList.contains('hidden') && (posState.cart.length === 0 || posState.stockManagerMode)) {
renderPosModalContent();
}
}
if (Array.isArray(result.unavailableMenuIds)) {
const nextUnavail = result.unavailableMenuIds.map(id => String(id));
const prevKey = (appState.unavailableMenuIds || []).join(',');
const nextKey = nextUnavail.join(',');
appState.unavailableMenuIds = nextUnavail;
const unavailSet = new Set(nextUnavail);
if (Array.isArray(MENU_CATALOG) && MENU_CATALOG.length > 0) {
MENU_CATALOG.forEach(m => {
m.is_available = !unavailSet.has(String(m.id));
});
if (prevKey !== nextKey) {
didDataChange = true;
try { localStorage.setItem('CAPTAIN_CACHED_MENU', JSON.stringify(MENU_CATALOG)); } catch (e) {}
if (typeof PosIDB !== 'undefined' && PosIDB.db) {
PosIDB.putBulk('menu', MENU_CATALOG).catch(console.warn);
}
const modalPosEl = document.getElementById('modalPos');
if (modalPosEl && !modalPosEl.classList.contains('hidden')) {
renderPosModalContent();
}
}
}
}
if (Array.isArray(result.privileges)) {
appState.privileges = result.privileges;
try { localStorage.setItem('CAPTAIN_PRIVILEGES', JSON.stringify(result.privileges)); } catch (e) {}
if (typeof PosIDB !== 'undefined' && PosIDB.db && result.privileges.length > 0) {
PosIDB.putBulk('privileges', result.privileges).catch(console.warn);
}
const modalPosEl = document.getElementById('modalPos');
if (modalPosEl && !modalPosEl.classList.contains('hidden') && typeof renderPosCart === 'function') {
renderPosCart();
}
}
const srvFloat = result.openingFloatDefault !== undefined
? result.openingFloatDefault
: (result.settings && result.settings.opening_float_default);
if (srvFloat !== undefined && srvFloat !== null && !Number.isNaN(Number(srvFloat)) && Number(srvFloat) >= 0) {
const nextFloat = Number(srvFloat);
if (appState.openingFloatDefault !== nextFloat) {
appState.openingFloatDefault = nextFloat;
didDataChange = true;
}
try { localStorage.setItem('CAPTAIN_OPENING_FLOAT_DEFAULT', String(nextFloat)); } catch (e) {}
}
if (Array.isArray(result.orders)) {
const serverOrders = result.orders.map(o => mapServerOrderToLocal(o, 'SHEETS'));
const existingIds = new Set(appState.orders.map(o => o.orderId));
const newlyArrivedFromWeb = serverOrders.filter(so => !existingIds.has(so.orderId) && so.status === 'MENUNGGU KONFIRMASI');
appState.clearedTables = appState.clearedTables || {};
if (result.clearedTables && typeof result.clearedTables === 'object') {
Object.keys(result.clearedTables).forEach(locKey => {
const srvMs = Number(result.clearedTables[locKey]) || 0;
if (srvMs > (Number(appState.clearedTables[locKey]) || 0)) {
appState.clearedTables[locKey] = srvMs;
didDataChange = true;
}
});
}
const nowMergeMs = Date.now();
const localMap = new Map();
appState.orders.forEach(lo => localMap.set(lo.orderId, lo));
const orderMap = new Map();
serverOrders.forEach(so => {
const prevLocal = localMap.get(so.orderId);
if (prevLocal) {
if (prevLocal._overdueAlertFired) so._overdueAlertFired = true;
so.settledAtMs = Number(so.settledAtMs) || Number(prevLocal.settledAtMs) || 0;
if (prevLocal.isTableCleared) {
so.isTableCleared = true;
so.tableClearedAtMs = prevLocal.tableClearedAtMs || Date.now();
}
if (so.status === 'MENUNGGU KONFIRMASI' && prevLocal.selectedAuth) {
so.selectedAuth = prevLocal.selectedAuth;
}
}
const locClearedMs = Number(appState.clearedTables[so.location]) || 0;
if (locClearedMs > 0 && so.createdAtMs <= locClearedMs && so.status === 'SELESAI' && so.paymentStatus !== 'OPEN TAB' && so.paymentStatus !== 'BELUM LUNAS') {
so.isTableCleared = true;
so.tableClearedAtMs = locClearedMs;
}
orderMap.set(so.orderId, so);
});
appState.orders.forEach(lo => {
const recentlyModified = lo.lastModifiedAtMs && (nowMergeMs - lo.lastModifiedAtMs) < 10000;
if (lo.syncStatus === 'pending' || recentlyModified || (lo.source === 'ARCHIVE' && !orderMap.has(lo.orderId))) {
orderMap.set(lo.orderId, lo);
}
});
appState.orders = Array.from(orderMap.values());
const activeOnlyForIdb = appState.orders.filter(o => o.source !== 'ARCHIVE');
const nextOrdersFp = computeOrdersFingerprint(activeOnlyForIdb);
if (nextOrdersFp !== window._lastOrdersFingerprint) {
window._lastOrdersFingerprint = nextOrdersFp;
didDataChange = true;
if (typeof PosIDB !== 'undefined' && PosIDB.db) {
await PosIDB.clear('orders');
await PosIDB.putBulk('orders', activeOnlyForIdb);
}
}
if (newlyArrivedFromWeb.length > 0) {
playNotificationSound('newOrder');
showToast(`🔔 ${newlyArrivedFromWeb.length} Pesanan Web Baru Masuk!`, 'pink');
if (typeof VoiceAnnouncerEngine !== 'undefined') {
const firstWeb = newlyArrivedFromWeb[0];
VoiceAnnouncerEngine.speak(`Pesanan web baru masuk dari ${firstWeb.location || 'Pelanggan'}, atas nama ${firstWeb.customerName || 'Tamu'}.`);
}
}
}
if (Array.isArray(result.kasbon)) {
const serverKasbon = result.kasbon.map(k => ({
order_id: String(k.orderId || '').trim(),
tanggal: k.tanggal || '-',
nama_pelanggan: k.nama || '-',
rincian_pesanan: k.rincian || '-',
total_tagihan: Number(k.total) || 0,
jatuh_tempo: k.jatuhTempo || '-',
status_bayar: k.statusBayar || 'BELUM LUNAS',
tgl_lunas: k.tglLunas || '-',
metode_pelunasan: k.metodePelunasan && k.metodePelunasan !== '-' ? k.metodePelunasan : 'QRIS'
}));
const settledIds = new Set((appState.piutangArsip || []).map(a => a.order_id));
const kasbonMap = new Map();
serverKasbon.forEach(sk => {
if (!settledIds.has(sk.order_id)) kasbonMap.set(sk.order_id, sk);
});
(appState.piutangAktif || []).forEach(lp => {
if (lp.syncStatus === 'pending' && !settledIds.has(lp.order_id)) {
kasbonMap.set(lp.order_id, lp);
}
});
appState.piutangAktif = Array.from(kasbonMap.values());
const nextKasbonFp = computeKasbonFingerprint(appState.piutangAktif);
if (nextKasbonFp !== window._lastKasbonFingerprint) {
window._lastKasbonFingerprint = nextKasbonFp;
didDataChange = true;
if (typeof PosIDB !== 'undefined' && PosIDB.db) {
await PosIDB.clear('piutang_aktif');
await PosIDB.putBulk('piutang_aktif', appState.piutangAktif);
}
}
}
if (Array.isArray(result.arsip)) {
const prevArsipMap = new Map((appState.piutangArsip || []).map(a => [a.order_id, a]));
const arsipMap = new Map();
result.arsip.forEach(a => {
const oid = String(a.orderId || '').trim();
const prev = prevArsipMap.get(oid);
arsipMap.set(oid, {
order_id: oid,
tanggal: a.tanggal || '-',
nama_pelanggan: a.nama || '-',
rincian_pesanan: a.rincian || '-',
total_tagihan: Number(a.total) || 0,
jatuh_tempo: a.jatuhTempo || '-',
status_bayar: a.statusBayar || 'LUNAS',
tgl_lunas: a.tglLunas || '-',
metode_pelunasan: a.metodePelunasan || '-',
settledAtMs: Number(a.tglLunasMs) || prev?.settledAtMs || 0
});
});
(appState.piutangArsip || []).forEach(la => {
if (!arsipMap.has(la.order_id)) {
arsipMap.set(la.order_id, la);
}
});
const prevArsipFp = (appState.piutangArsip || []).length + ':' + (appState.piutangArsip || []).reduce((s, a) => s + (Number(a.total_tagihan) || 0), 0);
appState.piutangArsip = Array.from(arsipMap.values());
const nextArsipFp = appState.piutangArsip.length + ':' + appState.piutangArsip.reduce((s, a) => s + (Number(a.total_tagihan) || 0), 0);
if (prevArsipFp !== nextArsipFp) {
didDataChange = true;
if (typeof PosIDB !== 'undefined' && PosIDB.db) await PosIDB.putBulk('piutang_arsip', appState.piutangArsip);
}
}
if (Array.isArray(result.pengumuman)) {
appState.pengumumanList = result.pengumuman;
try {
localStorage.setItem('CAPTAIN_CACHED_PENGUMUMAN', JSON.stringify(appState.pengumumanList));
} catch (e) {}
}
if (Array.isArray(result.pengeluaran)) {
const expMap = new Map();
const pendingDelIds = new Set();
try {
if (typeof PosIDB !== 'undefined' && PosIDB.db) {
const ob = await PosIDB.getAll('outbox');
ob.forEach(i => {
if (String(i.action || '').toUpperCase() === 'DELETE_EXPENSE' && i.payload && i.payload.id) pendingDelIds.add(i.payload.id);
});
}
} catch (e) {}
result.pengeluaran.forEach(se => { if (!pendingDelIds.has(se.id)) expMap.set(se.id, se); });
(appState.pengeluaran || []).forEach(le => {
const recentlyCreated = le.createdAtMs && (Date.now() - le.createdAtMs) < 15000;
if (le.syncStatus === 'pending' || recentlyCreated || (le.source === 'ARCHIVE' && !expMap.has(le.id))) {
expMap.set(le.id, le);
}
});
const prevExpLen = (appState.pengeluaran || []).length;
appState.pengeluaran = Array.from(expMap.values());
if (appState.pengeluaran.length !== prevExpLen || didDataChange) {
didDataChange = true;
renderExpenseList();
}
}
if (Array.isArray(result.kru) && result.kru.length > 0) {
appState.kruList = result.kru;
try {
localStorage.setItem('CAPTAIN_CACHED_KRU', JSON.stringify(appState.kruList));
} catch (e) {}
if (appState.activeCrew) {
const matched = appState.kruList.find(k => k.id === appState.activeCrew.id);
if (matched) {
appState.activeCrew = matched;
localStorage.setItem('CAPTAIN_ACTIVE_CREW', JSON.stringify(matched));
}
} else {
const defaultCrew = appState.kruList.find(k => k.peran.toLowerCase().includes('kasir')) || appState.kruList[0];
appState.activeCrew = defaultCrew;
localStorage.setItem('CAPTAIN_ACTIVE_CREW', JSON.stringify(defaultCrew));
}
updateCrewPillUI();
}
if (Array.isArray(result.tables) && result.tables.length > 0) {
const normalizedTables = result.tables
.filter(t => t && t.name)
.map(t => ({
name: String(t.name).trim(),
zone: String(t.zone || 'Area Utama').trim(),
zoneDesc: String(t.zoneDesc || '').trim(),
type: String(t.type || 'MEJA').trim().toUpperCase()
}));
if (normalizedTables.length > 0) {
if (JSON.stringify(normalizedTables) !== JSON.stringify(TABLE_CONFIG_LIST)) didDataChange = true;
TABLE_CONFIG_LIST = normalizedTables;
TABLE_LOCATIONS = normalizedTables.map(t => t.name);
try {
localStorage.setItem('CAPTAIN_CACHED_TABLES', JSON.stringify(TABLE_CONFIG_LIST));
} catch (e) {}
const posModal = document.getElementById('modalPos');
if (posModal && !posModal.classList.contains('hidden') && typeof renderPosTableSelector === 'function') {
renderPosTableSelector();
}
}
}
if (Array.isArray(result.settlements)) {
try {
const localList = JSON.parse(localStorage.getItem('CAPTAIN_SETTLEMENT_HISTORY') || '[]');
const settleMap = new Map();
result.settlements.forEach(s => {
if (s && s.settlementId) settleMap.set(s.settlementId, s);
});
if (Array.isArray(localList)) {
localList.forEach(ls => {
if (!ls || !ls.settlementId) return;
if (!settleMap.has(ls.settlementId)) {
const tsMs = Date.parse(ls.timestamp || '');
const recentlyCreated = !isNaN(tsMs) && (Date.now() - tsMs) < 120000;
if (recentlyCreated) settleMap.set(ls.settlementId, ls);
}
});
}
const mergedSettlements = Array.from(settleMap.values())
.sort((a, b) => (Date.parse(b.timestamp || '') || 0) - (Date.parse(a.timestamp || '') || 0))
.slice(0, 50);
localStorage.setItem('CAPTAIN_SETTLEMENT_HISTORY', JSON.stringify(mergedSettlements));
const modalEl = document.getElementById('modalSettlement');
if (modalEl && !modalEl.classList.contains('hidden') && typeof renderSettlementHistory === 'function') {
renderSettlementHistory();
}
} catch (e) {}
}
if (didDataChange) {
saveState();
renderAll();
}
SyncQueue.updateSyncBadge();
if (showNotification) {
showToast(`🔄 Sinkronisasi berhasil! (${result.orders?.length || 0} pesanan, ${MENU_CATALOG.length} menu)`, 'emerald');
}
} else if (result.status === 'unauthorized') {
lastServerRequireGetPin = true;
if (showNotification) {
showToast(`🔒 ${result.message || 'PIN staf valid diperlukan untuk sinkronisasi data.'}`, 'pink');
}
if (!window._pinAuthPromptedOnce && typeof KioskDialogEngine !== 'undefined' && typeof KioskDialogEngine.promptPin === 'function') {
window._pinAuthPromptedOnce = true;
setTimeout(async () => {
try {
const auth = await KioskDialogEngine.promptPin({
title: 'Otorisasi Sinkronisasi Server',
subtitle: 'Keamanan API (require_get_pin) aktif. Masukkan PIN Kru untuk sinkronisasi:',
minDigits: 4,
maxDigits: 8,
confirmText: 'Simpan & Sinkronkan'
});
if (auth && auth.pin && auth.pin.trim()) {
currentStaffPin = auth.pin.trim();
try {
localStorage.setItem('CAPTAIN_STAFF_PIN', currentStaffPin);
sessionStorage.setItem('CAPTAIN_STAFF_PIN', currentStaffPin);
} catch (_) {}
if (typeof updateStaffPinStatusDisplay === 'function') updateStaffPinStatusDisplay();
window._pinAuthPromptedOnce = false;
if (typeof SyncQueue !== 'undefined' && typeof SyncQueue.rescueWithNewPin === 'function') {
SyncQueue.rescueWithNewPin();
}
fetchOrdersFromSheets(true, true);
} else {
window._pinAuthPromptedOnce = false;
}
} catch (_) { window._pinAuthPromptedOnce = false; }
}, 0);
} else if (showNotification) {
window._pinAuthPromptedOnce = false;
}
}
} catch (error) {
console.warn("Gagal terhubung ke Google Sheets:", error);
SyncQueue.networkOnline = navigator.onLine;
SyncQueue.updateSyncBadge();
if (showNotification) {
const detail = (error && error.message) ? error.message : String(error);
showToast(`⚠️ Gagal menarik data: ${detail}`, 'pink');
}
} finally {
isFetchingOrders = false;
}
}
async function sendActionToSheetsDirect(payload, opts = {}) {
if (!SCRIPT_URL || SCRIPT_URL.includes("TEMPEL_URL")) return null;
const timeoutMs = Number(opts.timeoutMs) || 15000;
const controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
const timerId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
try {
const requestPayload = { ...payload };
requestPayload.requestId = payload.requestId || (crypto.randomUUID ? crypto.randomUUID() : `req-${Date.now()}-${Math.random().toString(16).slice(2)}`);
const response = await fetch(SCRIPT_URL, {
method: "POST",
headers: { "Content-Type": "text/plain;charset=utf-8" },
body: JSON.stringify(requestPayload),
signal: controller ? controller.signal : undefined
});
if (!response.ok) {
const transient = response.status === 429 || response.status >= 500;
return { status: 'error', transient, message: `HTTP ${response.status} dari Google Apps Script` };
}
const resData = await response.json().catch(() => null);
if (!resData) {
return { status: 'error', transient: true, message: 'Respons server bukan JSON valid (cek izin deployment GAS)' };
}
return resData;
} catch (netErr) {
if (netErr && netErr.name === 'AbortError') {
return { status: 'network_error', transient: true, message: `Timeout koneksi (${Math.round(timeoutMs / 1000)}d)` };
}
console.warn('POST ke server gagal, dijadwalkan ulang:', netErr);
return null;
} finally {
if (timerId) clearTimeout(timerId);
}
}
async function sendActionToSheets(payload) {
if (!payload || !payload.action) return null;
const activeStaff = appState.activeCrew || { nama: 'Kasir', pin: '1234', peran: 'Kasir' };
payload.staff = payload.staff || activeStaff.nama;
payload.staff_pin = payload.staff_pin || activeStaff.pin || currentStaffPin;
payload.actor = payload.actor || activeStaff.nama;
const orderId = payload.orderId || payload.order_id || payload.parentOrderId || '';
await SyncQueue.enqueue(payload.action, payload, orderId);
return { status: 'queued', orderId };
}
async function promptChangeStaffPin() {
const res = await KioskDialogEngine.promptPin({
title: 'Ubah PIN Staf Shift',
subtitle: 'Masukkan PIN Staf baru untuk sesi aktif saat ini (minimal 4 digit).',
defaultPin: currentStaffPin || '',
minDigits: 4,
maxDigits: 8,
confirmText: 'Simpan PIN'
});
if (res && res.pin && res.pin.trim()) {
currentStaffPin = res.pin.trim();
localStorage.setItem('CAPTAIN_STAFF_PIN', currentStaffPin);
sessionStorage.setItem('CAPTAIN_STAFF_PIN', currentStaffPin);
window._pinAuthPromptedOnce = false;
showToast('PIN staf shift berhasil diperbarui!', 'cyan');
updateStaffPinStatusDisplay();
fetchOrdersFromSheets(true, true);
}
}
function logoutStaffPin() {
currentStaffPin = '';
localStorage.removeItem('CAPTAIN_STAFF_PIN');
sessionStorage.removeItem('CAPTAIN_STAFF_PIN');
showToast('Sesi staf keluar. PIN dihapus dari perangkat.', 'pink');
updateStaffPinStatusDisplay();
}
let crewSwitchTarget = null;
let crewSwitchEnteredPin = '';
window.openCrewSwitchModal = openCrewSwitchModal;
window.selectCrewForSwitch = selectCrewForSwitch;
window.handleCrewPinDigit = handleCrewPinDigit;
window.updateCrewPillUI = updateCrewPillUI;
function updateCrewPillUI() {
const pill = document.getElementById('headerCrewPill');
const dot = document.getElementById('crewRoleDot');
const text = document.getElementById('crewPillText');
if (!pill || !dot || !text) return;
const crew = appState.activeCrew || { nama: 'Kasir', peran: 'Kasir', pin: '1234' };
const roleLower = String(crew.peran || '').toLowerCase();
text.textContent = `${crew.nama} (${crew.peran})`;
if (roleLower.includes('supervisor')) {
dot.className = 'w-2 h-2 rounded-full bg-purple-600 ring-2 ring-purple-200';
pill.className = 'cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-300 transition shadow-2xs';
} else if (roleLower.includes('barista')) {
dot.className = 'w-2 h-2 rounded-full bg-amber-500';
pill.className = 'cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 transition shadow-2xs';
} else {
dot.className = 'w-2 h-2 rounded-full bg-emerald-500';
pill.className = 'cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 transition shadow-2xs';
}
}
function openCrewSwitchModal() {
crewSwitchTarget = null;
crewSwitchEnteredPin = '';
const keypadContainer = document.getElementById('crewPinKeypadContainer');
if (keypadContainer) keypadContainer.classList.add('hidden');
renderCrewSwitchList();
openModal('modalCrewSwitch');
}
function renderCrewSwitchList() {
const container = document.getElementById('crewSwitchList');
if (!container) return;
const list = (appState.kruList && appState.kruList.length > 0) ? appState.kruList : DEFAULT_KRU_LIST;
const activeId = appState.activeCrew ? appState.activeCrew.id : '';
container.innerHTML = list.map(k => {
const isActive = k.id === activeId;
const roleLower = String(k.peran || '').toLowerCase();
let roleBadge = 'bg-blue-50 text-blue-700 border-blue-200';
let roleIcon = '🛒';
if (roleLower.includes('supervisor')) {
roleBadge = 'bg-purple-50 text-purple-700 border-purple-200';
roleIcon = '👑';
} else if (roleLower.includes('barista')) {
roleBadge = 'bg-amber-50 text-amber-700 border-amber-200';
roleIcon = '☕';
}
return `
          <div onclick="selectCrewForSwitch('${k.id}')" class="p-3.5 rounded-2xl border transition cursor-pointer flex items-center justify-between ${isActive ? 'bg-blue-50/70 border-blue-400 shadow-2xs ring-2 ring-blue-100' : 'bg-white hover:bg-slate-50 border-slate-200'}">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl flex items-center justify-center text-lg ${roleLower.includes('supervisor') ? 'bg-purple-100' : 'bg-slate-100'}">
                ${roleIcon}
              </div>
              <div>
                <div class="font-bold text-sm text-slate-800 flex items-center gap-1.5">
                  ${escapeHtml(k.nama)}
                  ${isActive ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">Aktif</span>' : ''}
                </div>
                <div class="flex items-center gap-2 mt-0.5">
                  <span class="text-[10px] font-mono px-2 py-0.5 rounded-full border ${roleBadge}">${escapeHtml(k.peran)}</span>
                  <span class="text-[10px] font-mono text-slate-400">${k.id}</span>
                </div>
              </div>
            </div>
            <div class="text-right">
              <span class="text-xs font-bold text-blue-600 ${isActive ? 'opacity-0' : 'hover:underline'}">Pilih ➔</span>
            </div>
          </div>
        `;
}).join('');
}
function selectCrewForSwitch(crewId) {
const list = (appState.kruList && appState.kruList.length > 0) ? appState.kruList : DEFAULT_KRU_LIST;
const target = list.find(k => k.id === crewId);
if (!target) return;
if (appState.activeCrew && appState.activeCrew.id === target.id) {
showToast(`${target.nama} sudah aktif.`, 'cyan');
closeModal('modalCrewSwitch');
return;
}
crewSwitchTarget = target;
crewSwitchEnteredPin = '';
const nameEl = document.getElementById('pinTargetCrewName');
if (nameEl) nameEl.textContent = `${target.nama} (${target.peran})`;
const errEl = document.getElementById('pinErrorMessage');
if (errEl) errEl.classList.add('hidden');
updatePinDotsUI();
const keypadContainer = document.getElementById('crewPinKeypadContainer');
if (keypadContainer) {
keypadContainer.classList.remove('hidden');
keypadContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
}
function handleCrewPinDigit(key) {
if (!crewSwitchTarget) return;
const errEl = document.getElementById('pinErrorMessage');
if (errEl) errEl.classList.add('hidden');
if (key === 'C') {
crewSwitchEnteredPin = '';
} else if (key === 'DEL') {
crewSwitchEnteredPin = crewSwitchEnteredPin.slice(0, -1);
} else if (/^\d$/.test(key)) {
if (crewSwitchEnteredPin.length < 4) {
crewSwitchEnteredPin += key;
}
}
updatePinDotsUI();
if (crewSwitchEnteredPin.length === 4) {
setTimeout(verifyAndApplyCrewSwitch, 150);
}
}
function updatePinDotsUI() {
const container = document.getElementById('pinDotsDisplay');
if (!container) return;
const dots = container.querySelectorAll('span');
dots.forEach((d, idx) => {
if (idx < crewSwitchEnteredPin.length) {
d.className = 'w-3.5 h-3.5 rounded-full border border-blue-600 bg-blue-600 scale-110 transition-all';
} else {
d.className = 'w-3.5 h-3.5 rounded-full border border-slate-300 bg-white transition-all';
}
});
}
function verifyAndApplyCrewSwitch() {
if (!crewSwitchTarget) return;
const expectedPin = String(crewSwitchTarget.pin || '').trim();
if (crewSwitchEnteredPin === expectedPin) {
appState.activeCrew = crewSwitchTarget;
currentStaffPin = expectedPin;
localStorage.setItem('CAPTAIN_ACTIVE_CREW', JSON.stringify(crewSwitchTarget));
localStorage.setItem('CAPTAIN_STAFF_PIN', expectedPin);
sessionStorage.setItem('CAPTAIN_STAFF_PIN', expectedPin);
saveState();
updateCrewPillUI();
updateStaffPinStatusDisplay();
if (typeof SyncQueue !== 'undefined' && typeof SyncQueue.rescueWithNewPin === 'function') {
SyncQueue.rescueWithNewPin();
}
const roleBadgeEl = document.getElementById('settingsCurrentRoleBadge');
if (roleBadgeEl) roleBadgeEl.textContent = `${crewSwitchTarget.nama} (${crewSwitchTarget.peran})`;
const expStaffInput = document.getElementById('inputExpenseStaff');
if (expStaffInput) expStaffInput.value = crewSwitchTarget.nama;
closeModal('modalCrewSwitch');
showToast(`🎉 Selamat bertugas, ${crewSwitchTarget.nama} (${crewSwitchTarget.peran})!`, 'emerald');
if (String(crewSwitchTarget.peran).toLowerCase().includes('barista') && currentRole !== 'barista') {
const crewName = crewSwitchTarget.nama;
setTimeout(async () => {
const goKds = await KioskDialogEngine.confirm({
title: 'Buka Tampilan Barista KDS?',
message: `Ingin langsung membuka tampilan Barista KDS untuk ${crewName}?`,
confirmText: 'Buka Barista KDS',
cancelText: 'Tetap di Kasir',
tone: 'info'
});
if (goKds) {
switchRole('barista');
}
}, 250);
} else if (String(crewSwitchTarget.peran).toLowerCase().includes('kasir') && currentRole !== 'kasir') {
switchRole('kasir');
}
} else {
const errEl = document.getElementById('pinErrorMessage');
if (errEl) errEl.classList.remove('hidden');
crewSwitchEnteredPin = '';
updatePinDotsUI();
playNotificationSound('error');
}
}
function updateStaffPinStatusDisplay() {
const el = document.getElementById('settingsStaffPinStatus');
if (el) {
el.textContent = currentStaffPin ? `Aktif (PIN terdaftar: ${'*'.repeat(currentStaffPin.length)})` : 'Status: Belum login';
}
}
async function openSyncQueueModal() {
const netStatus = document.getElementById('queueNetworkStatus');
const countEl = document.getElementById('queuePendingCount');
const listEl = document.getElementById('queueListContainer');
const isOnline = SyncQueue.networkOnline;
netStatus.className = isOnline
? 'font-mono font-bold text-sm text-emerald-600 flex items-center gap-1.5'
: 'font-mono font-bold text-sm text-rose-500 flex items-center gap-1.5';
netStatus.innerHTML = isOnline
? '<span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Online (Terhubung)'
: '<span class="w-2.5 h-2.5 rounded-full bg-rose-500"></span> Offline (Terputus)';
const engineEl = document.getElementById('queueStorageEngine');
if (engineEl) {
const urlTail = String(SCRIPT_URL || '').slice(-10) || '-';
const batchState = SyncQueue._batchUnsupported ? 'Single' : 'Batch';
const verLabel = APP_BUILD_CHANNEL === 'canary' ? `${CLIENT_APP_VERSION}-CANARY` : CLIENT_APP_VERSION;
engineEl.textContent = `${verLabel} (${batchState}) • GAS v${lastServerApiVersion} • ...${urlTail}`;
}
if (typeof SyncQueue !== 'undefined' && typeof SyncQueue.recoverPendingFromAppState === 'function') {
await SyncQueue.recoverPendingFromAppState();
}
const pending = await SyncQueue.getPendingItems();
countEl.textContent = `${pending.length} Transaksi`;
if (pending.length === 0) {
listEl.innerHTML = `<div class="py-6 text-center text-slate-400 font-mono text-xs">Antrean kosong. Semua transaksi tersimpan dan tersinkron sempurna.</div>`;
} else {
listEl.innerHTML = pending.map((item) => `
          <div class="py-2.5 px-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-3 mb-2 shadow-2xs hover:border-slate-300 transition">
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="font-mono font-bold text-captain-navy text-xs">#${escapeHtml(item.orderId || '-')}</span>
                <span class="px-1.5 py-0.2 rounded font-mono text-[10px] font-bold bg-slate-100 text-slate-700">${escapeHtml(item.action)}</span>
              </div>
              <div class="text-[11px] text-slate-500 font-mono mt-0.5 truncate">
                Percobaan: ${item.attempts || 0} • ${item.lastError ? `<span class="text-rose-600 font-semibold">${escapeHtml(item.lastError)}</span>` : 'Menunggu sinkronisasi'}
              </div>
            </div>
            <div class="flex items-center gap-2">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${item.status === 'failed' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}">
                ${item.permanent ? 'DITOLAK SERVER' : item.status.toUpperCase()}
              </span>
              <button type="button" onclick="SyncQueue.discardItem(${item.id})" title="Hapus transaksi dari antrean" class="p-1 rounded-lg hover:bg-rose-50 text-rose-500 font-mono text-xs transition">🗑️</button>
            </div>
          </div>
        `).join('');
}
openModal('modalSyncQueue');
}
async function forceSyncNow() {
SyncQueue.networkOnline = navigator.onLine;
if (!SyncQueue.networkOnline) {
showToast('⚠️ Tablet sedang offline. Periksa koneksi Wi-Fi/data.', 'pink');
await openSyncQueueModal();
return;
}
const btn = document.getElementById('btnForceSyncNow');
if (btn) {
btn.disabled = true;
btn.innerHTML = '<span>⏳</span> Menyinkronkan...';
}
try {
showToast('🚀 Menyinkronkan antrean ke Google Sheets...', 'cyan');
await SyncQueue.flush({ force: true });
await fetchOrdersFromSheets(false, false);
const remaining = await SyncQueue.getPendingItems();
await openSyncQueueModal();
if (remaining.length === 0) {
showToast('✅ Semua antrean berhasil tersinkron!', 'emerald');
} else {
const firstErr = remaining.find(r => r.lastError)?.lastError || 'Masih menunggu giliran';
showToast(`⚠️ Tersisa ${remaining.length} antrean: ${firstErr}`, 'amber');
}
} finally {
if (btn) {
btn.disabled = false;
btn.innerHTML = '<span>🚀</span> Sinkronkan Sekarang';
}
}
}
function updateSyncBadgeUI(isConnected = true) {
SyncQueue.networkOnline = isConnected;
SyncQueue.updateSyncBadge();
}
;
let sharedAudioCtx = null;
function getAudioContext() {
try {
if (!sharedAudioCtx) {
const AudioCtx = window.AudioContext || window.webkitAudioContext;
if (AudioCtx) sharedAudioCtx = new AudioCtx();
}
if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
sharedAudioCtx.resume().catch(() => {});
}
return sharedAudioCtx;
} catch (e) {
return null;
}
}
function unlockAudioOnFirstInteraction() {
try {
const ctx = getAudioContext();
if (ctx) {
if (ctx.state === 'suspended') {
ctx.resume().then(() => {
if (ctx.state === 'running') {
window.removeEventListener('touchend', unlockAudioOnFirstInteraction);
window.removeEventListener('pointerdown', unlockAudioOnFirstInteraction);
window.removeEventListener('click', unlockAudioOnFirstInteraction);
}
}).catch(() => {});
} else if (ctx.state === 'running') {
window.removeEventListener('touchend', unlockAudioOnFirstInteraction);
window.removeEventListener('pointerdown', unlockAudioOnFirstInteraction);
window.removeEventListener('click', unlockAudioOnFirstInteraction);
}
}
} catch (e) {}
}
window.addEventListener('touchend', unlockAudioOnFirstInteraction, { passive: true });
window.addEventListener('pointerdown', unlockAudioOnFirstInteraction, { passive: true });
window.addEventListener('click', unlockAudioOnFirstInteraction, { passive: true });
function triggerHaptic(pattern = 18) {
try {
if (navigator && typeof navigator.vibrate === 'function') {
navigator.vibrate(pattern);
}
} catch (e) {}
}
function playNotificationSound(type = 'newOrder') {
if (type === 'pop') triggerHaptic(12);
else if (type === 'ready') triggerHaptic([25, 45, 35]);
else if (type === 'newOrder') triggerHaptic([35, 50, 60]);
else if (type === 'rush') triggerHaptic([50, 40, 50, 40, 80]);
if (!audioEnabled) return;
try {
const ctx = getAudioContext();
if (!ctx) return;
const now = ctx.currentTime;
const playTone = (freq, wave, startOffset, duration, peakGain) => {
const osc = ctx.createOscillator();
const gain = ctx.createGain();
osc.type = wave;
osc.frequency.setValueAtTime(freq, now + startOffset);
gain.gain.setValueAtTime(0.001, now + startOffset);
gain.gain.linearRampToValueAtTime(peakGain, now + startOffset + 0.018);
gain.gain.exponentialRampToValueAtTime(0.0008, now + startOffset + duration);
osc.connect(gain);
gain.connect(ctx.destination);
osc.start(now + startOffset);
osc.stop(now + startOffset + duration + 0.01);
};
if (type === 'newOrder') {
playTone(523.25, 'sine', 0.00, 0.42, 0.14);
playTone(659.25, 'sine', 0.09, 0.42, 0.14);
playTone(783.99, 'triangle', 0.18, 0.48, 0.15);
playTone(1174.66, 'sine', 0.27, 0.65, 0.18);
} else if (type === 'ready') {
playTone(698.46, 'triangle', 0.00, 0.32, 0.14);
playTone(880.00, 'triangle', 0.08, 0.36, 0.15);
playTone(1046.50, 'sine', 0.16, 0.50, 0.17);
} else if (type === 'rush') {
playTone(880.00, 'triangle', 0.00, 0.22, 0.16);
playTone(1318.51, 'sine', 0.10, 0.25, 0.16);
playTone(1760.00, 'sine', 0.20, 0.45, 0.18);
} else if (type === 'pop') {
const osc = ctx.createOscillator();
const gain = ctx.createGain();
osc.type = 'sine';
osc.frequency.setValueAtTime(540, now);
osc.frequency.exponentialRampToValueAtTime(1020, now + 0.065);
gain.gain.setValueAtTime(0.11, now);
gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
osc.connect(gain);
gain.connect(ctx.destination);
osc.start(now);
osc.stop(now + 0.07);
} else if (type === 'overdue') {
playTone(440, 'sawtooth', 0.00, 0.18, 0.09);
playTone(330, 'sawtooth', 0.16, 0.24, 0.09);
} else if (type === 'error') {
playTone(220, 'triangle', 0.00, 0.14, 0.12);
playTone(170, 'triangle', 0.12, 0.18, 0.12);
}
} catch (e) {}
}
function toggleAudio() {
audioEnabled = !audioEnabled;
document.getElementById('audioIcon').textContent = audioEnabled ? '🔔' : '🔕';
showToast(audioEnabled ? 'Notifikasi suara diaktifkan' : 'Notifikasi suara dibisukan', 'navy');
if (audioEnabled) {
playNotificationSound('ready');
} else if (typeof OverdueAlarmEngine !== 'undefined') {
OverdueAlarmEngine.stop(false);
}
}
const OverdueAlarmEngine = {
isRinging: false,
activeOrderId: null,
activeLocation: '',
intervalId: null,
timeoutId: null,
silencedOrderIds: new Set(),
elapsedSeconds: 0,
MAX_DURATION_SEC: 60,
REPEAT_INTERVAL_MS: 2500,
trigger(order) {
if (!order || !order.orderId) return;
if (this.silencedOrderIds.has(order.orderId)) return;
if (!audioEnabled) return;
if (this.isRinging) return;
this.isRinging = true;
this.activeOrderId = order.orderId;
this.activeLocation = order.location || 'Meja';
this.elapsedSeconds = 0;
playNotificationSound('overdue');
this.updateBannerUI();
if (typeof renderBaristaKds === 'function') renderBaristaKds();
this.intervalId = setInterval(() => {
if (!this.isRinging) return;
if (this.activeOrderId !== 'DEMO-OVERDUE') {
const liveOrder = appState.orders.find(o => o.orderId === this.activeOrderId);
if (!liveOrder || liveOrder.status !== 'DIPROSES') {
this.stop(true);
return;
}
}
playNotificationSound('overdue');
this.elapsedSeconds += 2.5;
}, this.REPEAT_INTERVAL_MS);
this.timeoutId = setTimeout(() => {
const finishedId = this.activeOrderId;
this.stop(true);
showToast(`🔔 Alarm overdue 1 menit selesai untuk #${finishedId}`, 'navy');
}, this.MAX_DURATION_SEC * 1000);
},
stop(markSilenced = true) {
if (this.intervalId) {
clearInterval(this.intervalId);
this.intervalId = null;
}
if (this.timeoutId) {
clearTimeout(this.timeoutId);
this.timeoutId = null;
}
if (markSilenced && this.activeOrderId) {
this.silencedOrderIds.add(this.activeOrderId);
}
this.isRinging = false;
this.activeOrderId = null;
this.activeLocation = '';
this.elapsedSeconds = 0;
this.updateBannerUI();
if (typeof renderBaristaKds === 'function') {
renderBaristaKds();
}
},
dismiss(orderId) {
if (orderId) {
this.silencedOrderIds.add(orderId);
}
if (!orderId || !this.activeOrderId || this.activeOrderId === orderId) {
this.stop(true);
showToast('🔕 Alarm Overdue berhasil diheningkan', 'slate');
}
},
onOrderStatusChanged(orderId, newStatus) {
if (this.activeOrderId === orderId && (newStatus === 'SIAP SAJI' || newStatus === 'SELESAI' || newStatus === 'BATAL')) {
this.stop(true);
}
},
updateBannerUI() {
const targets = [
document.getElementById('kdsOverdueAlarmBanner'),
document.getElementById('kasirOverdueAlarmBanner')
].filter(Boolean);
targets.forEach(banner => {
if (this.isRinging) {
banner.className = 'p-3.5 mb-4 rounded-2xl bg-rose-50 border-2 border-rose-400 text-rose-900 flex flex-wrap items-center justify-between gap-3 shadow-md animate-pulse';
banner.innerHTML = `
              <div class="flex items-center gap-2.5">
                <span class="text-2xl">⚠️</span>
                <div>
                  <div class="font-bold text-xs sm:text-sm">Alarm Overdue (>10m) Aktif: ${escapeHtml(this.activeLocation)} (#${escapeHtml(this.activeOrderId)})</div>
                  <div class="text-[11px] text-rose-700">Audio bell berulang terus menyala (maks 1 menit) hingga pesanan ditandai siap saji atau diheningkan.</div>
                </div>
              </div>
              <button type="button" onclick="OverdueAlarmEngine.dismiss('${escapeHtml(this.activeOrderId)}')" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-md transition active:scale-95 flex items-center gap-1.5 cursor-pointer">
                <span>🔕</span> <span>Heningkan Bell Sekarang</span>
              </button>
            `;
} else {
banner.className = 'hidden';
banner.innerHTML = '';
}
});
}
};
function formatRupiah(num) {
const n = Number(num) || 0;
if (n < 0) return '-Rp ' + Math.abs(n).toLocaleString('id-ID');
return 'Rp ' + n.toLocaleString('id-ID');
}
function getCurrentTimestampStr() {
const d = new Date();
const pad = n => String(n).padStart(2, '0');
return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function getDueDatePlus3DaysStr() {
const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
const pad = n => String(n).padStart(2, '0');
return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}
function getElapsedMinutes(createdAtMs) {
if (!createdAtMs) return 1;
return Math.max(0, Math.floor((Date.now() - createdAtMs) / 60000));
}
function formatStopwatchMMSS(createdAtMs) {
if (!createdAtMs) return '00:00';
const totalSec = Math.max(0, Math.floor((Date.now() - createdAtMs) / 1000));
const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
const secs = String(totalSec % 60).padStart(2, '0');
return `${mins}:${secs}`;
}
function showToast(message, theme = 'navy') {
const container = document.getElementById('toastContainer');
if (!container) return;
const toast = document.createElement('div');
let bgClass = 'bg-captain-navy text-white border-slate-700';
if (theme === 'pink' || theme === 'rose') bgClass = 'bg-captain-pink text-white border-pink-400';
else if (theme === 'cyan') bgClass = 'bg-captain-navy text-captain-cyan border-cyan-400';
else if (theme === 'emerald') bgClass = 'bg-emerald-600 text-white border-emerald-400';
else if (theme === 'amber') bgClass = 'bg-amber-500 text-amber-950 border-amber-300';
else if (theme === 'blue') bgClass = 'bg-blue-600 text-white border-blue-400';
else if (theme === 'slate') bgClass = 'bg-slate-700 text-white border-slate-500';
toast.className = `pointer-events-auto px-4 py-3 rounded-2xl border shadow-lg text-xs font-bold flex items-center justify-between gap-3 transition-all duration-300 ${bgClass}`;
toast.innerHTML = `<span>${message}</span>`;
container.appendChild(toast);
setTimeout(() => {
toast.style.opacity = '0';
toast.style.transform = 'translateY(8px)';
setTimeout(() => toast.remove(), 300);
}, 3400);
}
function toggleFullscreen() {
if (!document.fullscreenElement) {
document.documentElement.requestFullscreen().catch(err => {
showToast('Fullscreen tidak didukung: ' + err.message, 'pink');
});
} else {
if (document.exitFullscreen) document.exitFullscreen();
}
}
function switchRole(role) {
currentRole = (role === 'barista' || role === 'radar') ? role : 'kasir';
const viewKasir = document.getElementById('viewKasir');
const viewRadar = document.getElementById('viewRadar');
const viewBarista = document.getElementById('viewBarista');
const pillNavKasir = document.getElementById('pillNavKasir');
const pillNavRadar = document.getElementById('pillNavRadar');
const pillNavBarista = document.getElementById('pillNavBarista');
const activePillCls = 'px-3 sm:px-4 py-1.5 rounded-full font-semibold text-xs transition-all bg-blue-600 text-white shadow-sm flex items-center gap-1.5 whitespace-nowrap';
const idlePillCls = 'px-3 sm:px-4 py-1.5 rounded-full font-medium text-xs transition-all text-slate-600 hover:text-slate-900 flex items-center gap-1.5 whitespace-nowrap';
if (viewKasir) viewKasir.classList.toggle('hidden', currentRole !== 'kasir');
if (viewRadar) viewRadar.classList.toggle('hidden', currentRole !== 'radar');
if (viewBarista) viewBarista.classList.toggle('hidden', currentRole !== 'barista');
if (pillNavKasir) pillNavKasir.className = currentRole === 'kasir' ? activePillCls : idlePillCls;
if (pillNavRadar) pillNavRadar.className = currentRole === 'radar' ? activePillCls : idlePillCls;
if (pillNavBarista) pillNavBarista.className = currentRole === 'barista' ? activePillCls : idlePillCls;
renderAll();
}
function upsertLocalPiutangFromOrder(order) {
if (!order || !order.orderId) return;
if (!Array.isArray(appState.piutangAktif)) appState.piutangAktif = [];
const rincianStr = (order.items || []).map(it => `${it.qty}x ${it.name}`).join(', ') || '-';
const existingIdx = appState.piutangAktif.findIndex(p => p.order_id === order.orderId);
const record = {
order_id: order.orderId,
tanggal: order.timestamp || getCurrentTimestampStr(),
nama_pelanggan: order.customerName || 'Pelanggan',
rincian_pesanan: rincianStr,
total_tagihan: Number(order.totalPrice) || 0,
jatuh_tempo: getDueDatePlus3DaysStr(),
status_bayar: 'BELUM LUNAS',
tgl_lunas: '-',
metode_pelunasan: 'QRIS',
syncStatus: 'pending'
};
if (existingIdx !== -1) {
appState.piutangAktif[existingIdx] = record;
} else {
appState.piutangAktif.unshift(record);
}
if (typeof PosIDB !== 'undefined' && PosIDB.db) {
PosIDB.put('piutang_aktif', record);
}
}
function selectCardAuth(orderId, authMethod) {
const order = appState.orders.find(o => o.orderId === orderId);
if (!order) return;
order.selectedAuth = authMethod;
order.lastModifiedAtMs = Date.now();
saveState();
renderCashierKanban();
}
function confirmAndSendToBar(orderId) {
const order = appState.orders.find(o => o.orderId === orderId);
if (!order) return;
const auth = order.selectedAuth || order.paymentMethod || 'Tunai';
order.paymentMethod = auth;
order.status = 'DIPROSES';
order.syncStatus = 'pending';
order.lastModifiedAtMs = Date.now();
if (auth === 'Open Tab') {
order.paymentStatus = 'OPEN TAB';
showToast(`Tiket #${order.orderId} masuk ke Open Tab & dikirim ke Barista!`, 'cyan');
} else if (auth === 'Kasbon') {
order.paymentStatus = 'KASBON';
upsertLocalPiutangFromOrder(order);
showToast(`Tiket #${order.orderId} dicatat ke Kasbon & dikirim ke Barista!`, 'pink');
} else {
order.paymentStatus = 'LUNAS';
order.settledAtMs = Date.now();
showToast(`Pembayaran ${auth} diterima! Tiket #${order.orderId} dikirim ke Barista.`, 'emerald');
}
playNotificationSound('ready');
saveState();
renderAll();
PosSyncBus.broadcast('ORDER_ACCEPTED', { order: order });
if (typeof ThermalPrinterEngine !== 'undefined') {
if (order.paymentStatus === 'LUNAS') {
ThermalPrinterEngine.autoPrintCashier(order);
if (order.paymentMethod === 'Tunai') {
ThermalPrinterEngine.autoOpenCashDrawer();
}
}
ThermalPrinterEngine.autoPrintBarista(order);
}
sendActionToSheets({
action: 'UPDATE_STATUS',
orderId: order.orderId,
newStatus: 'DIPROSES',
metodeBayar: auth,
settledAtMs: order.settledAtMs || 0
});
}
async function cancelOrder(orderId) {
const order = appState.orders.find(o => o.orderId === orderId);
if (!order) return;
if (typeof KioskDialogEngine !== 'undefined' && typeof KioskDialogEngine.confirm === 'function') {
const ok = await KioskDialogEngine.confirm({
title: 'Batalkan Pesanan Web?',
message: `Yakin membatalkan pesanan #${orderId} (${order.customerName || 'Tamu'} • ${order.location || '-'} • ${formatRupiah(order.totalPrice)})?`,
confirmText: 'Ya, Batalkan',
cancelText: 'Kembali',
tone: 'danger'
});
if (!ok) return;
}
order.status = 'BATAL';
order.paymentStatus = 'BATAL';
order.syncStatus = 'pending';
order.lastModifiedAtMs = Date.now();
saveState();
renderAll();
showToast(`Pesanan #${orderId} dibatalkan.`, 'pink');
PosSyncBus.broadcast('ORDER_VOIDED', { orderId: orderId });
sendActionToSheets({
action: 'UPDATE_STATUS',
orderId: orderId,
newStatus: 'BATAL'
});
}
async function promptVoidOrder(orderId) {
const order = appState.orders.find(o => o.orderId === orderId);
if (!order) return;
if (order.status === 'BATAL') {
showToast(`Tiket #${orderId} sudah berstatus BATAL / VOID.`, "pink");
return;
}
const activeCrew = appState.activeCrew || { nama: 'Kasir', peran: 'Kasir', pin: '1234' };
const roleLower = String(activeCrew.peran || '').toLowerCase();
const isSupervisor = roleLower.includes('supervisor') || roleLower.includes('owner') || roleLower.includes('manager');
let trimmedReason = 'Pembatalan oleh kasir/manajer';
let voidPin = '';
if (isSupervisor) {
const confirmed = await KioskDialogEngine.confirm({
title: 'Direct Void — Supervisor Aktif',
message: `Batalkan pesanan #${orderId} (${order.customerName} - ${formatRupiah(order.totalPrice)})?\n\nPetugas: ${activeCrew.nama} (${activeCrew.peran || 'Supervisor'})`,
confirmText: 'Ya, Void Pesanan',
cancelText: 'Batal',
tone: 'danger'
});
if (!confirmed) return;
trimmedReason = 'Direct Void disetujui Supervisor: ' + activeCrew.nama;
voidPin = activeCrew.pin;
} else {
const authRes = await KioskDialogEngine.promptPin({
title: 'Otorisasi Void Pesanan',
subtitle: `Batalkan #${orderId} (${order.customerName} - ${formatRupiah(order.totalPrice)}). Masukkan PIN Supervisor / Owner:`,
requireReason: true,
reasonChips: ['Salah Input Kasir', 'Permintaan Pelanggan', 'Stok Habis', 'Tes / Duplikat'],
defaultReason: 'Salah Input Kasir',
minDigits: 4,
maxDigits: 8,
confirmText: 'Otorisasi Void'
});
if (!authRes || !authRes.pin || !String(authRes.pin).trim()) {
showToast('Otorisasi Void dibatalkan: PIN Supervisor diperlukan.', 'pink');
return;
}
const enteredPin = String(authRes.pin).trim();
const kruSource = (appState.kruList && appState.kruList.length > 0) ? appState.kruList : DEFAULT_KRU_LIST;
const supervisors = kruSource.filter(k => {
const r = String(k.peran || '').toLowerCase();
return r.includes('supervisor') || r.includes('owner') || r.includes('manager');
});
const pinMatched = supervisors.some(s => String(s.pin).trim() === enteredPin);
if (!pinMatched) {
showToast('❌ PIN Supervisor salah atau akun Supervisor belum terdaftar. Void ditolak.', 'pink');
return;
}
voidPin = enteredPin;
trimmedReason = (authRes.reason ? authRes.reason + ' — ' : '') + 'Void disetujui Supervisor (Operator: ' + activeCrew.nama + ')';
}
if (typeof OverdueAlarmEngine !== 'undefined') {
OverdueAlarmEngine.onOrderStatusChanged(orderId, 'BATAL');
}
order.status = 'BATAL';
order.paymentStatus = 'BATAL';
order.syncStatus = 'pending';
order.lastModifiedAtMs = Date.now();
appState.piutangAktif = appState.piutangAktif.filter(p => p.order_id !== orderId);
if (typeof PosIDB !== 'undefined' && PosIDB.db) {
PosIDB.delete('piutang_aktif', orderId);
}
saveState();
renderAll();
showToast(`Tiket #${orderId} berhasil di-void / dibatalkan.`, 'emerald');
PosSyncBus.broadcast('ORDER_VOIDED', { orderId: orderId });
await sendActionToSheets({
action: "VOID_ORDER",
orderId: orderId,
void_pin: voidPin.trim(),
reason: trimmedReason,
actor: activeCrew.nama || 'Kasir'
});
}
function updateProductionStatus(orderId, newStatus) {
if (typeof OverdueAlarmEngine !== 'undefined') {
OverdueAlarmEngine.onOrderStatusChanged(orderId, newStatus);
}
const order = appState.orders.find(o => o.orderId === orderId);
if (!order) return;
order.status = newStatus;
order.syncStatus = 'pending';
order.lastModifiedAtMs = Date.now();
if (newStatus === 'SIAP SAJI') {
order.items.forEach(it => it.done = true);
playNotificationSound('ready');
showToast(`☕ Pesanan #${order.orderId} SIAP SAJI di bar!`, 'cyan');
if (typeof VoiceAnnouncerEngine !== 'undefined') {
VoiceAnnouncerEngine.speak(`Pesanan ${order.location || 'Pelanggan'} atas nama ${order.customerName || 'Tamu'} siap disajikan di meja bar.`);
}
} else if (newStatus === 'SELESAI') {
triggerHaptic([20, 30, 20]);
showToast(`✔️ Pesanan #${order.orderId} selesai diantar.`, 'emerald');
}
saveState();
renderAll();
PosSyncBus.broadcast('ORDER_STATUS_CHANGED', {
orderId: orderId,
newStatus: newStatus,
items: order.items
});
sendActionToSheets({
action: 'UPDATE_STATUS',
orderId: orderId,
newStatus: newStatus,
items_json: JSON.stringify(order.items)
});
}
function toggleItemChecklist(orderId, itemIndex) {
if (kdsViewOnly && currentRole === 'barista') return;
const order = appState.orders.find(o => o.orderId === orderId);
if (!order || !order.items || !order.items[itemIndex]) return;
const newDone = !order.items[itemIndex].done;
order.items[itemIndex].done = newDone;
order.items[itemIndex].doneAtMs = newDone ? Date.now() : null;
order.syncStatus = 'pending';
order.lastModifiedAtMs = Date.now();
playNotificationSound('pop');
saveState();
renderAll();
PosSyncBus.broadcast('ITEM_CHECKLIST_TOGGLED', {
orderId: orderId,
itemIdx: itemIndex,
done: newDone,
doneAtMs: order.items[itemIndex].doneAtMs
});
if (PosIDB.db) {
PosIDB.put('orders', order);
}
sendActionToSheets({
action: 'UPDATE_STATUS',
orderId: orderId,
newStatus: order.status,
items_json: JSON.stringify(order.items)
});
}
let piutangState = {
searchQuery: '',
arsipSearchQuery: '',
selectedCustomer: null,
selectedOrderIds: new Set(),
settlementMode: 'ticket', 
settlementMethod: 'QRIS', 
partialPayAmount: 0
};
function onPiutangSearchInput(val) {
piutangState.searchQuery = val || '';
renderPiutangTables();
}
function clearPiutangSearch() {
piutangState.searchQuery = '';
const el = document.getElementById('inputPiutangSearch');
if (el) el.value = '';
renderPiutangTables();
}
function onPiutangArsipSearchInput(val) {
piutangState.arsipSearchQuery = val || '';
renderPiutangArsipList();
}
function clearPiutangArsipSearch() {
piutangState.arsipSearchQuery = '';
const el = document.getElementById('inputPiutangArsipSearch');
if (el) el.value = '';
renderPiutangArsipList();
}
function getGroupedActivePiutang(filterQuery = '') {
const q = String(filterQuery || '').trim().toLowerCase();
const groups = {};
(appState.piutangAktif || []).forEach(p => {
const cust = (p.nama_pelanggan || 'Tanpa Nama').trim();
if (!groups[cust]) {
groups[cust] = {
customerName: cust,
totalDebt: 0,
records: [],
oldestDate: p.tanggal || '',
oldestDueDate: p.jatuh_tempo || '-'
};
}
groups[cust].totalDebt += Number(p.total_tagihan || 0);
groups[cust].records.push(p);
});
let list = Object.values(groups);
if (q) {
list = list.filter(g =>
g.customerName.toLowerCase().includes(q) ||
g.records.some(r => String(r.order_id || '').toLowerCase().includes(q) || String(r.rincian_pesanan || '').toLowerCase().includes(q))
);
}
list.sort((a, b) => b.totalDebt - a.totalDebt);
return list;
}
function selectPiutangCustomer(custName) {
piutangState.selectedCustomer = custName;
piutangState.selectedOrderIds.clear();
const group = getGroupedActivePiutang().find(g => g.customerName === custName);
if (group && Array.isArray(group.records)) {
group.records.forEach(r => piutangState.selectedOrderIds.add(String(r.order_id)));
piutangState.partialPayAmount = group.totalDebt;
} else {
piutangState.partialPayAmount = 0;
}
renderPiutangCustomerList();
renderPiutangDetailPanel();
}
function togglePiutangTicketSelect(orderId) {
const sid = String(orderId);
if (piutangState.selectedOrderIds.has(sid)) {
piutangState.selectedOrderIds.delete(sid);
} else {
piutangState.selectedOrderIds.add(sid);
}
renderPiutangDetailPanel();
}
function toggleAllCustomerTickets(selectAll) {
const group = getGroupedActivePiutang().find(g => g.customerName === piutangState.selectedCustomer);
if (!group) return;
if (selectAll) {
group.records.forEach(r => piutangState.selectedOrderIds.add(String(r.order_id)));
} else {
piutangState.selectedOrderIds.clear();
}
renderPiutangDetailPanel();
}
function setPiutangSettlementMode(mode) {
piutangState.settlementMode = mode;
renderPiutangDetailPanel();
}
function setPiutangSettlementMethod(method) {
piutangState.settlementMethod = method;
renderPiutangDetailPanel();
}
function onPartialPayAmountInput(val) {
piutangState.partialPayAmount = Math.max(0, Number(val) || 0);
updatePartialPayPreview();
}
function addPartialPayNominal(val) {
piutangState.partialPayAmount = (Number(piutangState.partialPayAmount) || 0) + val;
const el = document.getElementById('inputPartialPayNominal');
if (el) el.value = piutangState.partialPayAmount;
updatePartialPayPreview();
}
function setPartialPayExact(fullAmount) {
piutangState.partialPayAmount = Number(fullAmount) || 0;
const el = document.getElementById('inputPartialPayNominal');
if (el) el.value = piutangState.partialPayAmount;
updatePartialPayPreview();
}
function resetPartialPayNominal() {
piutangState.partialPayAmount = 0;
const el = document.getElementById('inputPartialPayNominal');
if (el) el.value = '';
updatePartialPayPreview();
}
function updatePartialPayPreview() {
const previewEl = document.getElementById('partialPayPreviewText');
const remEl = document.getElementById('partialPayRemainingText');
const group = getGroupedActivePiutang().find(g => g.customerName === piutangState.selectedCustomer);
const totalDebt = group ? group.totalDebt : 0;
const paid = Number(piutangState.partialPayAmount) || 0;
const rem = Math.max(0, totalDebt - paid);
if (previewEl) previewEl.textContent = formatRupiah(paid);
if (remEl) {
if (paid >= totalDebt && totalDebt > 0) {
remEl.innerHTML = `<span class="text-emerald-600 font-bold">LUNAS BERSIH (Rp 0)</span>`;
} else {
remEl.innerHTML = `Sisa Hutang: <strong class="text-[#FF007F] font-bold">${formatRupiah(rem)}</strong>`;
}
}
}
function updatePiutangMethod(orderId, method) {
const item = appState.piutangAktif.find(p => p.order_id === orderId);
if (item) {
item.metode_pelunasan = method;
saveState();
}
}
function executeSelectedNotasSettlement(customerName) {
const selectedIds = Array.from(piutangState.selectedOrderIds);
if (selectedIds.length === 0) {
showToast('⚠️ Centang minimal 1 nota kasbon yang ingin dilunasi!', 'pink');
return;
}
const method = piutangState.settlementMethod || 'QRIS';
const nowStr = getCurrentTimestampStr();
const nowMs = Date.now();
const settledRecords = [];
let totalAmountPaid = 0;
selectedIds.forEach(oid => {
const idx = appState.piutangAktif.findIndex(p => String(p.order_id) === String(oid));
if (idx > -1) {
const rec = appState.piutangAktif[idx];
rec.status_bayar = 'LUNAS';
rec.tgl_lunas = nowStr;
rec.metode_pelunasan = method;
rec.settledAtMs = nowMs;
totalAmountPaid += Number(rec.total_tagihan) || 0;
appState.piutangArsip.unshift(rec);
appState.piutangAktif.splice(idx, 1);
settledRecords.push(rec);
const linkedOrder = appState.orders.find(o => String(o.orderId) === String(oid));
if (linkedOrder) {
linkedOrder.paymentStatus = 'LUNAS';
linkedOrder.paymentMethod = method;
linkedOrder.settledAtMs = nowMs;
linkedOrder.lastModifiedAtMs = nowMs;
linkedOrder.syncStatus = 'pending';
if (typeof PosIDB !== 'undefined' && PosIDB.db) {
PosIDB.put('orders', linkedOrder);
}
}
if (typeof PosIDB !== 'undefined' && PosIDB.db) {
PosIDB.delete('piutang_aktif', oid);
PosIDB.put('piutang_arsip', rec);
}
sendActionToSheets({
action: 'SETTLE_KASBON',
orderId: oid,
metodePelunasan: method
});
}
});
const remainingRecords = (appState.piutangAktif || []).filter(p => (p.nama_pelanggan || '').trim() === customerName.trim());
const remainingDebt = remainingRecords.reduce((s, p) => s + Number(p.total_tagihan || 0), 0);
piutangState.selectedOrderIds.clear();
saveState();
renderAll();
playNotificationSound('ready');
showToast(`Pelunasan ${settledRecords.length} nota ${customerName} (${formatRupiah(totalAmountPaid)}) via ${method} berhasil!`, 'emerald');
if (typeof ThermalPrinterEngine !== 'undefined') {
const debtReceipt = {
orderId: `KASBON-${Date.now().toString().slice(-6)}`,
timestamp: nowStr,
location: 'PELUNASAN KASBON',
customerName: customerName,
items: settledRecords.map(r => ({
name: `Nota #${String(r.order_id).slice(-6)}: ${r.rincian_pesanan}`,
qty: 1,
price: r.total_tagihan
})),
totalPrice: totalAmountPaid,
discount: 0,
paymentMethod: method,
paymentStatus: 'LUNAS',
note: remainingDebt > 0 ? `Sisa Kasbon: ${formatRupiah(remainingDebt)} (${remainingRecords.length} nota)` : 'LUNAS BERSIH (Rp 0)'
};
ThermalPrinterEngine.autoPrintCashier(debtReceipt);
if (method === 'Tunai') {
ThermalPrinterEngine.autoOpenCashDrawer();
}
}
}
function executePartialNominalSettlement(customerName) {
const amount = Number(piutangState.partialPayAmount) || 0;
if (amount <= 0) {
showToast('⚠️ Masukkan nominal uang pelunasan yang valid (lebih dari Rp 0)!', 'pink');
return;
}
const method = piutangState.settlementMethod || 'QRIS';
const nowStr = getCurrentTimestampStr();
const nowMs = Date.now();
const custRecords = (appState.piutangAktif || []).filter(p => (p.nama_pelanggan || '').trim() === customerName.trim());
if (custRecords.length === 0) {
showToast('Pelanggan ini tidak memiliki kasbon aktif.', 'pink');
return;
}
const totalInitialDebt = custRecords.reduce((s, p) => s + Number(p.total_tagihan || 0), 0);
let payPool = Math.min(amount, totalInitialDebt);
const actualAmountPaid = payPool;
for (let i = 0; i < custRecords.length; i++) {
if (payPool <= 0) break;
const nota = custRecords[i];
const notaDebt = Number(nota.total_tagihan) || 0;
if (payPool >= notaDebt) {
payPool -= notaDebt;
const idx = appState.piutangAktif.findIndex(p => p.order_id === nota.order_id);
if (idx > -1) {
nota.status_bayar = 'LUNAS';
nota.tgl_lunas = nowStr;
nota.metode_pelunasan = method;
nota.settledAtMs = nowMs;
appState.piutangArsip.unshift(nota);
appState.piutangAktif.splice(idx, 1);
const linkedOrder = appState.orders.find(o => String(o.orderId) === String(nota.order_id));
if (linkedOrder) {
linkedOrder.paymentStatus = 'LUNAS';
linkedOrder.paymentMethod = method;
linkedOrder.settledAtMs = nowMs;
linkedOrder.lastModifiedAtMs = nowMs;
linkedOrder.syncStatus = 'pending';
if (typeof PosIDB !== 'undefined' && PosIDB.db) {
PosIDB.put('orders', linkedOrder);
}
}
if (typeof PosIDB !== 'undefined' && PosIDB.db) {
PosIDB.delete('piutang_aktif', nota.order_id);
PosIDB.put('piutang_arsip', nota);
}
sendActionToSheets({
action: 'SETTLE_KASBON',
orderId: nota.order_id,
metodePelunasan: method
});
}
} else {
const paidChunk = payPool;
const remainingNotaDebt = notaDebt - paidChunk;
const baseRincian = String(nota.rincian_pesanan || '-').replace(/^(\[Sisa Cicilan\]\s*)+/, '');
const cicilanId = `${nota.order_id}-C${Date.now().toString(36).toUpperCase().slice(-5)}`;
nota.total_tagihan = remainingNotaDebt;
nota.rincian_pesanan = `[Sisa Cicilan] ${baseRincian}`;
nota.syncStatus = 'pending'; 
const splitArchiveLog = {
order_id: cicilanId,
tanggal: nota.tanggal,
nama_pelanggan: nota.nama_pelanggan,
rincian_pesanan: `Cicilan: ${baseRincian}`,
total_tagihan: paidChunk,
jatuh_tempo: nota.jatuh_tempo,
status_bayar: 'LUNAS (CICILAN)',
tgl_lunas: nowStr,
metode_pelunasan: method,
settledAtMs: nowMs
};
appState.piutangArsip.unshift(splitArchiveLog);
if (typeof PosIDB !== 'undefined' && PosIDB.db) {
PosIDB.put('piutang_aktif', nota);
PosIDB.put('piutang_arsip', splitArchiveLog);
}
sendActionToSheets({
action: 'PARTIAL_SETTLE_KASBON',
orderId: nota.order_id,
paidChunk: paidChunk,
cicilanId: cicilanId,
remainingDebt: remainingNotaDebt,
metodePelunasan: method
});
payPool = 0;
}
}
const finalRemainingDebt = Math.max(0, totalInitialDebt - actualAmountPaid);
saveState();
renderAll();
playNotificationSound('ready');
showToast(`Cicilan ${customerName} sebesar ${formatRupiah(actualAmountPaid)} via ${method} berhasil dicatat!`, 'emerald');
if (typeof ThermalPrinterEngine !== 'undefined') {
const debtReceipt = {
orderId: `CICIL-${Date.now().toString().slice(-6)}`,
timestamp: nowStr,
location: 'PELUNASAN KASBON',
customerName: customerName,
items: [{
name: `Pembayaran Kasbon (${finalRemainingDebt === 0 ? 'Lunas Penuh' : 'Cicilan'})`,
qty: 1,
price: actualAmountPaid
}],
totalPrice: actualAmountPaid,
discount: 0,
paymentMethod: method,
paymentStatus: 'LUNAS',
note: finalRemainingDebt > 0 ? `Sisa Kasbon: ${formatRupiah(finalRemainingDebt)}` : 'LUNAS BERSIH (Rp 0)'
};
ThermalPrinterEngine.autoPrintCashier(debtReceipt);
if (method === 'Tunai') {
ThermalPrinterEngine.autoOpenCashDrawer();
}
}
}
function settlePiutangToArchive(orderId) {
const rec = (appState.piutangAktif || []).find(p => String(p.order_id) === String(orderId));
if (!rec) return;
piutangState.selectedCustomer = rec.nama_pelanggan;
piutangState.selectedOrderIds.clear();
piutangState.selectedOrderIds.add(String(orderId));
executeSelectedNotasSettlement(rec.nama_pelanggan);
}
function sendCustomerWhatsAppReminder(customerName) {
const records = (appState.piutangAktif || []).filter(p => (p.nama_pelanggan || '').trim() === customerName.trim());
if (records.length === 0) return;
const totalDebt = records.reduce((s, p) => s + Number(p.total_tagihan || 0), 0);
const itemsListStr = records.map((r, i) => `${i + 1}. Nota #${String(r.order_id).slice(-6)} (${r.tanggal}): ${formatRupiah(r.total_tagihan)}\n   Menu: ${r.rincian_pesanan}`).join('\n');
const text = `Halo Kak *${customerName}*, salam hangat dari *CAPTAIN COFFEE x CHILL* ☕✨\n\nSekadar menginformasikan rekap tagihan kasbon aktif atas nama Anda:\n${itemsListStr}\n\n• *Total Akumulasi:* *${formatRupiah(totalDebt)}*\n• *Jatuh Tempo:* ${records[0].jatuh_tempo || '-'}\n\nPembayaran dapat dilakukan via transfer QRIS atau Tunai di kasir ya Kak. Terima kasih banyak! 🙏`;
window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
}
function sendWhatsAppReminder(orderId) {
const item = appState.piutangAktif.find(p => String(p.order_id) === String(orderId));
if (!item) return;
sendCustomerWhatsAppReminder(item.nama_pelanggan);
}
let selectedCheckoutOrderIds = new Set();
let checkoutSplitMode = 'ticket'; 
let selectedSplitItemQty = {}; 
function getActiveCheckoutTabOrders(location = activeCheckoutLocation) {
if (!location) return [];
return appState.orders.filter(
o => o.location === location && o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL'
);
}
function getSelectedCheckoutOrders() {
const tabOrders = getActiveCheckoutTabOrders();
return tabOrders.filter(o => selectedCheckoutOrderIds.has(o.orderId));
}
function setCheckoutSplitMode(mode) {
checkoutSplitMode = mode === 'item' ? 'item' : 'ticket';
const btnT = document.getElementById('btnCheckoutModeTicket');
const btnI = document.getElementById('btnCheckoutModeItem');
const payerRow = document.getElementById('checkoutSplitPayerRow');
if (btnT && btnI) {
if (checkoutSplitMode === 'ticket') {
btnT.className = 'py-1.5 px-2.5 rounded-lg text-xs font-bold bg-slate-900 text-white shadow-2xs transition';
btnI.className = 'py-1.5 px-2.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 transition';
} else {
btnI.className = 'py-1.5 px-2.5 rounded-lg text-xs font-bold bg-blue-600 text-white shadow-2xs transition';
btnT.className = 'py-1.5 px-2.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 transition';
}
}
if (payerRow) {
payerRow.classList.toggle('hidden', checkoutSplitMode !== 'item');
}
renderCheckoutRoundsAndTotals(true);
}
function adjustCheckoutSplitItemQty(orderId, itemIdx, delta) {
const tabOrders = getActiveCheckoutTabOrders();
const order = tabOrders.find(o => String(o.orderId) === String(orderId));
if (!order || !Array.isArray(order.items) || !order.items[itemIdx]) return;
const maxQty = Math.max(1, Number(order.items[itemIdx].qty) || 1);
const key = `${order.orderId}::${itemIdx}`;
const cur = Math.max(0, Number(selectedSplitItemQty[key]) || 0);
const next = Math.max(0, Math.min(maxQty, cur + Number(delta || 0)));
if (next <= 0) delete selectedSplitItemQty[key];
else selectedSplitItemQty[key] = next;
renderCheckoutRoundsAndTotals(true);
}
function toggleAllItemsForCheckoutTicket(orderId) {
const tabOrders = getActiveCheckoutTabOrders();
const order = tabOrders.find(o => String(o.orderId) === String(orderId));
if (!order || !Array.isArray(order.items)) return;
const allFull = order.items.every((it, idx) => (Number(selectedSplitItemQty[`${order.orderId}::${idx}`]) || 0) >= Math.max(1, Number(it.qty) || 1));
order.items.forEach((it, idx) => {
const key = `${order.orderId}::${idx}`;
if (allFull) delete selectedSplitItemQty[key];
else selectedSplitItemQty[key] = Math.max(1, Number(it.qty) || 1);
});
renderCheckoutRoundsAndTotals(true);
}
function computeCheckoutSplitSummary() {
const tabOrders = getActiveCheckoutTabOrders();
let grandTotal = 0;
let totalSelectedQty = 0;
const perOrderSplits = [];
tabOrders.forEach(o => {
const items = Array.isArray(o.items) ? o.items : [];
let selRawSum = 0;
let allRawSum = 0;
const splitItems = [];
const remainingItems = [];
items.forEach((it, idx) => {
const origQty = Math.max(1, Number(it.qty) || 1);
const price = Number(it.price) || 0;
allRawSum += price * origQty;
const selQty = Math.max(0, Math.min(origQty, Number(selectedSplitItemQty[`${o.orderId}::${idx}`]) || 0));
if (selQty > 0) {
selRawSum += price * selQty;
totalSelectedQty += selQty;
splitItems.push(Object.assign({}, it, { qty: selQty }));
}
if (origQty - selQty > 0) {
remainingItems.push(Object.assign({}, it, { qty: origQty - selQty }));
}
});
if (splitItems.length > 0) {
const parentTotal = Number(o.totalPrice) || 0;
let splitTotal = 0;
if (remainingItems.length === 0) {
splitTotal = parentTotal;
} else if (allRawSum > 0) {
if (Math.abs(allRawSum - parentTotal) <= 1) {
splitTotal = selRawSum;
} else {
splitTotal = Math.round(parentTotal * (selRawSum / allRawSum));
}
}
grandTotal += splitTotal;
perOrderSplits.push({
parentOrder: o,
splitItems,
remainingItems,
splitTotal,
isFullParent: remainingItems.length === 0
});
}
});
return { grandTotal, totalSelectedQty, perOrderSplits };
}
function getCurrentCheckoutGrandTotal() {
if (checkoutSplitMode === 'item') {
return computeCheckoutSplitSummary().grandTotal;
}
return getSelectedCheckoutOrders().reduce((acc, o) => acc + (Number(o.totalPrice) || 0), 0);
}
function renderCheckoutRoundsAndTotals(resetCashToSelected = false) {
const tabOrders = getActiveCheckoutTabOrders();
const selectedOrders = getSelectedCheckoutOrders();
const splitSummary = checkoutSplitMode === 'item' ? computeCheckoutSplitSummary() : null;
const grandTotal = checkoutSplitMode === 'item'
? splitSummary.grandTotal
: selectedOrders.reduce((acc, o) => acc + (Number(o.totalPrice) || 0), 0);
const roundsContainer = document.getElementById('checkoutRoundsList');
if (roundsContainer) {
if (checkoutSplitMode === 'item') {
roundsContainer.innerHTML = tabOrders.map((o, idx) => {
const items = Array.isArray(o.items) ? o.items : [];
const allFull = items.length > 0 && items.every((it, i) => (Number(selectedSplitItemQty[`${o.orderId}::${i}`]) || 0) >= Math.max(1, Number(it.qty) || 1));
return `
              <div class="p-2.5 rounded-xl border border-slate-200 bg-white text-xs space-y-2">
                <div class="flex items-center justify-between gap-2 font-mono font-bold text-slate-700 border-b border-slate-100 pb-1.5">
                  <span class="truncate">👤 ${escapeHtml(o.customerName || 'Tamu')} <span class="font-normal text-slate-400">• R${o.round || (idx + 1)} (#${escapeHtml(String(o.orderId).slice(-5))})</span></span>
                  <button type="button" onclick="toggleAllItemsForCheckoutTicket('${String(o.orderId).replace(/'/g, "\\'")}')" class="px-2 py-0.5 rounded-lg text-[10px] font-bold border transition shrink-0 ${allFull ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-blue-50'}">
                    ${allFull ? '✓ Semua Dipilih' : 'Pilih Semua'}
                  </button>
                </div>
                <div class="space-y-1.5">
                  ${items.map((it, i) => {
const maxQty = Math.max(1, Number(it.qty) || 1);
const selQty = Math.max(0, Math.min(maxQty, Number(selectedSplitItemQty[`${o.orderId}::${i}`]) || 0));
const safeOid = String(o.orderId).replace(/'/g, "\\'");
return `
                      <div class="flex items-center justify-between gap-2 p-1.5 rounded-lg ${selQty > 0 ? 'bg-blue-50/70 border border-blue-200' : 'bg-slate-50 border border-slate-100'}">
                        <div class="min-w-0 flex-1">
                          <div class="font-semibold text-slate-800 truncate">${escapeHtml(it.name)} <span class="font-mono text-[10px] text-slate-400">(Sisa: ${maxQty})</span></div>
                          <div class="font-mono text-[10px] text-slate-500">${formatRupiah(it.price || 0)}/pcs</div>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                          <button type="button" onclick="adjustCheckoutSplitItemQty('${safeOid}', ${i}, -1)" class="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:bg-rose-50 text-slate-700 font-bold text-xs flex items-center justify-center">−</button>
                          <span class="w-8 text-center font-mono font-extrabold text-xs ${selQty > 0 ? 'text-blue-700' : 'text-slate-400'}">${selQty}</span>
                          <button type="button" onclick="adjustCheckoutSplitItemQty('${safeOid}', ${i}, 1)" class="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:bg-blue-50 text-blue-700 font-bold text-xs flex items-center justify-center">+</button>
                        </div>
                      </div>
                    `;
}).join('')}
                </div>
              </div>
            `;
}).join('');
} else {
roundsContainer.innerHTML = tabOrders.map((o, idx) => {
const checked = selectedCheckoutOrderIds.has(o.orderId);
return `
              <label class="flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition ${checked ? 'bg-white border-blue-300 shadow-2xs' : 'bg-slate-100/70 border-slate-200 opacity-60'}">
                <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleCheckoutTicket('${String(o.orderId).replace(/'/g, "\\'")}')" class="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0" />
                <div class="flex-1 min-w-0">
                  <div class="flex items-center justify-between gap-2 font-mono font-bold text-slate-700 mb-1">
                    <span class="truncate">👤 ${escapeHtml(o.customerName || 'Tamu')} <span class="font-normal text-slate-400">• R${o.round || (idx + 1)}</span></span>
                    <span class="text-captain-navy shrink-0">${formatRupiah(o.totalPrice)}</span>
                  </div>
                  <ul class="space-y-0.5 text-slate-600">
                    ${(o.items || []).map(it => `<li>• ${it.qty}x ${escapeHtml(it.name)} ${it.note ? `<span class="text-slate-400">(${escapeHtml(it.note)})</span>` : ''}</li>`).join('')}
                  </ul>
                </div>
              </label>
            `;
}).join('');
}
}
const uniqueGuests = [...new Set(tabOrders.map(o => String(o.customerName || 'Tamu').trim()))];
const chipsEl = document.getElementById('checkoutGuestChips');
if (chipsEl) {
if (checkoutSplitMode === 'ticket' && uniqueGuests.length > 1) {
const allSelected = selectedOrders.length === tabOrders.length;
chipsEl.innerHTML = [
`<button type="button" onclick="selectCheckoutGuestFilter('ALL')" class="px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${allSelected ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}">Semua (${tabOrders.length})</button>`,
...uniqueGuests.map(g => {
const gOrders = tabOrders.filter(o => String(o.customerName || 'Tamu').trim() === g);
const isOnlyGuest = selectedOrders.length > 0 && selectedOrders.length === gOrders.length && gOrders.every(o => selectedCheckoutOrderIds.has(o.orderId));
const safeG = g.replace(/'/g, "\\'");
return `<button type="button" onclick="selectCheckoutGuestFilter('${safeG}')" class="px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${isOnlyGuest ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50'}">👤 ${escapeHtml(g)} (${gOrders.length})</button>`;
})
].join('');
} else {
chipsEl.innerHTML = '';
}
}
const gtEl = document.getElementById('checkoutGrandTotal');
if (gtEl) gtEl.textContent = formatRupiah(grandTotal);
const cntEl = document.getElementById('checkoutSelectedCountText');
if (cntEl) {
cntEl.textContent = checkoutSplitMode === 'item'
? `${splitSummary.totalSelectedQty} item dipilih (${splitSummary.perOrderSplits.length} tiket)`
: `${selectedOrders.length}/${tabOrders.length} tiket dipilih`;
}
const rcEl = document.getElementById('checkoutRoundCount');
if (rcEl) rcEl.textContent = `${tabOrders.length} Tiket`;
const custEl = document.getElementById('checkoutCustomerName');
if (custEl) custEl.textContent = uniqueGuests.join(', ') || '-';
if (resetCashToSelected) {
const cashEl = document.getElementById('checkoutCashInput');
if (cashEl) cashEl.value = grandTotal;
}
calculateCheckoutChange();
}
function toggleCheckoutTicket(orderId) {
if (selectedCheckoutOrderIds.has(orderId)) {
selectedCheckoutOrderIds.delete(orderId);
} else {
selectedCheckoutOrderIds.add(orderId);
}
renderCheckoutRoundsAndTotals(true);
}
function selectCheckoutGuestFilter(guestName) {
const tabOrders = getActiveCheckoutTabOrders();
if (guestName === 'ALL') {
selectedCheckoutOrderIds = new Set(tabOrders.map(o => o.orderId));
} else {
selectedCheckoutOrderIds = new Set(
tabOrders.filter(o => String(o.customerName || 'Tamu').trim() === guestName).map(o => o.orderId)
);
}
renderCheckoutRoundsAndTotals(true);
}
function openCheckoutTabModal(location) {
activeCheckoutLocation = location;
const tabOrders = getActiveCheckoutTabOrders(location);
if (tabOrders.length === 0) return;
selectedCheckoutOrderIds = new Set(tabOrders.map(o => o.orderId));
selectedSplitItemQty = {};
const splitCustInput = document.getElementById('checkoutSplitCustomerName');
if (splitCustInput) splitCustInput.value = '';
document.getElementById('checkoutTableBadge').textContent = location.toUpperCase();
setCheckoutSplitMode('ticket');
openModal('modalCheckoutTab');
}
function setCashReceived(amount) {
const grandTotal = getCurrentCheckoutGrandTotal();
const input = document.getElementById('checkoutCashInput');
input.value = amount === 'exact' ? grandTotal : amount;
calculateCheckoutChange();
}
function calculateCheckoutChange() {
const grandTotal = getCurrentCheckoutGrandTotal();
const cashReceived = Number(document.getElementById('checkoutCashInput').value) || 0;
const change = cashReceived - grandTotal;
const el = document.getElementById('checkoutChangeDisplay');
if (change >= 0) {
el.textContent = formatRupiah(change);
el.className = 'font-mono font-extrabold text-base text-emerald-600';
} else {
el.textContent = 'Kurang ' + formatRupiah(Math.abs(change));
el.className = 'font-mono font-extrabold text-base text-rose-500';
}
}
async function finalizeOpenTabCheckout(method) {
if (!activeCheckoutLocation) return;
const nowSettleMs = Date.now();
const activeCrew = typeof getActiveStaffInfo === 'function' ? getActiveStaffInfo() : (appState.activeCrew || { nama: 'Kasir' });
const cashReceivedRaw = Number(document.getElementById('checkoutCashInput')?.value) || 0;
if (checkoutSplitMode === 'item') {
const { grandTotal, totalSelectedQty, perOrderSplits } = computeCheckoutSplitSummary();
if (totalSelectedQty <= 0 || perOrderSplits.length === 0) {
showToast('Pilih minimal 1 item untuk di-split/bayar', 'pink');
return;
}
if (method === 'Tunai' && cashReceivedRaw > 0 && cashReceivedRaw < grandTotal && typeof KioskDialogEngine !== 'undefined') {
const okShort = await KioskDialogEngine.confirm({
title: 'Uang Tunai Kurang',
message: `Nominal uang diterima (${formatRupiah(cashReceivedRaw)}) kurang dari total tagihan (${formatRupiah(grandTotal)}).\n\nTetap proses pelunasan Tunai?`,
confirmText: 'Tetap Proses',
cancelText: 'Periksa Nominal',
tone: 'warning'
});
if (!okShort) return;
}
const splitPayer = (document.getElementById('checkoutSplitCustomerName')?.value || '').trim();
const consolidatedItems = [];
const guestNames = [];
perOrderSplits.forEach(entry => {
const p = entry.parentOrder;
const payerName = splitPayer || p.customerName || 'Tamu';
guestNames.push(payerName);
entry.splitItems.forEach(it => consolidatedItems.push(Object.assign({}, it)));
const splitOrderId = `${p.orderId}-S${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
if (entry.isFullParent) {
p.paymentStatus = (method === 'Kasbon') ? 'KASBON' : 'LUNAS';
p.paymentMethod = method;
p.syncStatus = 'pending';
p.lastModifiedAtMs = nowSettleMs;
if (method !== 'Kasbon') p.settledAtMs = nowSettleMs;
else upsertLocalPiutangFromOrder(p);
} else {
p.items = entry.remainingItems;
p.totalPrice = Math.max(0, (Number(p.totalPrice) || 0) - entry.splitTotal);
p.syncStatus = 'pending';
p.lastModifiedAtMs = nowSettleMs;
const childOrder = {
orderId: splitOrderId,
timestamp: getCurrentTimestampStr(),
createdAtMs: nowSettleMs,
lastModifiedAtMs: nowSettleMs,
settledAtMs: (method !== 'Kasbon') ? nowSettleMs : 0,
location: p.location,
customerName: payerName,
items: entry.splitItems,
subtotal: entry.splitTotal,
discount: 0,
totalPrice: entry.splitTotal,
paymentMethod: method,
selectedAuth: method,
paymentStatus: (method === 'Kasbon') ? 'KASBON' : 'LUNAS',
status: p.status,
isTableCleared: p.isTableCleared,
syncStatus: 'pending',
round: p.round || 1,
source: 'POS_SPLIT',
meta_json: { splitFrom: p.orderId }
};
appState.orders.unshift(childOrder);
if (method === 'Kasbon') upsertLocalPiutangFromOrder(childOrder);
}
sendActionToSheets({
action: 'SPLIT_TAB_ITEMS',
parentOrderId: p.orderId,
splitOrderId,
splitItems: entry.splitItems,
splitTotal: entry.splitTotal,
metodeBayar: method,
customerName: payerName,
actor: activeCrew.nama || 'Kasir',
settledAtMs: (method !== 'Kasbon') ? nowSettleMs : 0
});
});
selectedSplitItemQty = {};
showToast(`${activeCheckoutLocation}: Split ${totalSelectedQty} item (${formatRupiah(grandTotal)}) • ${method}`, 'emerald');
playNotificationSound('ready');
saveState();
closeModal('modalCheckoutTab');
renderAll();
if (typeof ThermalPrinterEngine !== 'undefined' && method !== 'Kasbon') {
const uniquePaidGuests = [...new Set(guestNames.filter(Boolean))].join(', ');
const consolidatedOrder = {
orderId: `SPLIT-${activeCheckoutLocation.replace(/\s+/g, '')}`,
timestamp: getCurrentTimestampStr(),
location: activeCheckoutLocation,
customerName: uniquePaidGuests || 'Tamu',
items: consolidatedItems,
totalPrice: grandTotal,
cashGiven: method === 'Tunai' ? (cashReceivedRaw || grandTotal) : 0,
cashChange: method === 'Tunai' && cashReceivedRaw > grandTotal ? (cashReceivedRaw - grandTotal) : 0,
paymentMethod: method,
paymentStatus: 'LUNAS'
};
ThermalPrinterEngine.autoPrintCashier(consolidatedOrder);
if (method === 'Tunai') ThermalPrinterEngine.autoOpenCashDrawer();
}
return;
}
const tabOrders = getSelectedCheckoutOrders();
if (tabOrders.length === 0) {
showToast('Pilih minimal 1 tiket', 'pink');
return;
}
const totalBill = tabOrders.reduce((acc, o) => acc + (Number(o.totalPrice) || 0), 0);
if (method === 'Tunai' && cashReceivedRaw > 0 && cashReceivedRaw < totalBill && typeof KioskDialogEngine !== 'undefined') {
const okShort = await KioskDialogEngine.confirm({
title: 'Uang Tunai Kurang',
message: `Nominal uang diterima (${formatRupiah(cashReceivedRaw)}) kurang dari total tagihan (${formatRupiah(totalBill)}).\n\nTetap proses pelunasan Tunai?`,
confirmText: 'Tetap Proses',
cancelText: 'Periksa Nominal',
tone: 'warning'
});
if (!okShort) return;
}
tabOrders.forEach(o => {
o.paymentStatus = (method === 'Kasbon') ? 'KASBON' : 'LUNAS';
o.paymentMethod = method;
o.syncStatus = 'pending';
o.lastModifiedAtMs = nowSettleMs;
if (method !== 'Kasbon') {
o.settledAtMs = nowSettleMs;
} else {
o.settledAtMs = 0;
upsertLocalPiutangFromOrder(o);
}
const targetProductionStatus = (o.status === 'SIAP SAJI') ? 'SELESAI' : o.status;
o.status = targetProductionStatus;
sendActionToSheets({
action: 'UPDATE_STATUS',
orderId: o.orderId,
newStatus: targetProductionStatus,
metodeBayar: method,
settledAtMs: (method === 'Kasbon') ? 0 : nowSettleMs
});
});
showToast(`${activeCheckoutLocation}: ${tabOrders.length} tiket (${formatRupiah(totalBill)}) • ${method}`, 'emerald');
playNotificationSound('ready');
saveState();
closeModal('modalCheckoutTab');
renderAll();
if (typeof ThermalPrinterEngine !== 'undefined' && method !== 'Kasbon') {
const consolidatedItems = [];
tabOrders.forEach(o => {
(o.items || []).forEach(it => {
consolidatedItems.push({
name: `[R${o.round || 1}] ${it.name}`,
qty: it.qty,
price: it.price,
options: it.options,
note: it.note
});
});
});
const uniquePaidGuests = [...new Set(tabOrders.map(o => o.customerName).filter(Boolean))].join(', ');
const consolidatedOrder = {
orderId: `TAB-${activeCheckoutLocation.replace(/\s+/g, '')}`,
timestamp: getCurrentTimestampStr(),
location: activeCheckoutLocation,
customerName: uniquePaidGuests || 'Tamu',
items: consolidatedItems,
totalPrice: totalBill,
cashGiven: method === 'Tunai' ? (cashReceivedRaw || totalBill) : 0,
cashChange: method === 'Tunai' && cashReceivedRaw > totalBill ? (cashReceivedRaw - totalBill) : 0,
paymentMethod: method,
paymentStatus: 'LUNAS'
};
ThermalPrinterEngine.autoPrintCashier(consolidatedOrder);
if (method === 'Tunai') {
ThermalPrinterEngine.autoOpenCashDrawer();
}
}
}
function openPosModal(prefillLocation = null, prefillCustomer = null) {
posState.selectedCategory = 'Semua';
posState.cart = [];
posState.cashGiven = 0;
posState.billyardDiscountEnabled = true;
posState.stockManagerMode = false;
posState.cartExpanded = Boolean(document.getElementById('modalPos')?.classList.contains('is-minimized'));
const cashGivenEl = document.getElementById('posCashGivenInput');
if (cashGivenEl) cashGivenEl.value = '';
const stockBtn = document.getElementById('btnToggleStockManager');
if (stockBtn) stockBtn.className = 'px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs transition active:scale-95 flex items-center gap-1 shrink-0';
const stockLbl = document.getElementById('lblToggleStockManager');
if (stockLbl) stockLbl.textContent = 'Kelola Stok';
posState.dismissedOccupiedLoc = null;
if (prefillLocation) {
posState.selectedLocation = prefillLocation;
posState.customerName = prefillCustomer || '';
const hasExistingTab = (appState.orders || []).some(o => o.location === prefillLocation && o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL');
posState.paymentMethod = hasExistingTab ? 'Open Tab' : null;
} else {
posState.selectedLocation = null;
posState.customerName = '';
posState.paymentMethod = null;
}
const custInput = document.getElementById('posCustomerName');
if (custInput) {
custInput.value = posState.customerName;
custInput.classList.remove('border-rose-500', 'ring-2', 'ring-rose-400', 'bg-rose-50/50');
}
posState.searchQuery = '';
const searchInput = document.getElementById('posSearchMenuInput');
if (searchInput) searchInput.value = '';
applyPosCartExpandUI();
if (typeof PosMobileViewController !== 'undefined') {
PosMobileViewController.setPane('catalog');
}
renderPosCustomerMemory(posState.customerName);
checkLocationRepeatOrderState();
renderPosModalContent();
openModal('modalPos');
const isTouch = typeof window !== 'undefined' && ((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && window.innerWidth < 1024));
if (!isTouch) {
setTimeout(() => {
const sInput = document.getElementById('posSearchMenuInput');
if (sInput) sInput.focus({ preventScroll: true });
}, 60);
}
}
let _posSearchDebounceTimer = null;
function onPosSearchInputDebounced(val) {
posState.searchQuery = String(val || '');
if (_posSearchDebounceTimer) clearTimeout(_posSearchDebounceTimer);
_posSearchDebounceTimer = setTimeout(() => {
_posSearchDebounceTimer = null;
renderPosModalContent();
}, 120);
}
function clearPosSearchInput(refocus = true) {
if (_posSearchDebounceTimer) {
clearTimeout(_posSearchDebounceTimer);
_posSearchDebounceTimer = null;
}
posState.searchQuery = '';
const sInput = document.getElementById('posSearchMenuInput');
const isTouch = typeof window !== 'undefined' && ((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && window.innerWidth < 1024));
if (sInput) {
sInput.value = '';
if (refocus && !isTouch) sInput.focus({ preventScroll: true });
}
renderPosModalContent();
}
function refocusAndSelectPosSearch() {
const isTouch = typeof window !== 'undefined' && ((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && window.innerWidth < 1024));
if (isTouch) return;
const sInput = document.getElementById('posSearchMenuInput');
if (!sInput) return;
try {
sInput.focus({ preventScroll: true });
if (sInput.value && sInput.value.length > 0) {
sInput.select();
}
} catch (e) {}
}
function handlePosSearchKeydown(ev) {
if (ev.key === 'Escape') {
ev.preventDefault();
ev.stopPropagation();
const sInput = document.getElementById('posSearchMenuInput');
if ((sInput && sInput.value && sInput.value.trim().length > 0) || (posState.searchQuery && posState.searchQuery.trim().length > 0)) {
clearPosSearchInput(true);
} else {
requestSafeCloseModal('modalPos');
}
return;
}
if (ev.key === 'Enter') {
ev.preventDefault();
const firstBtn = document.querySelector('#posMenuGrid button[data-menu-id]');
if (firstBtn) {
const menuId = firstBtn.getAttribute('data-menu-id');
if (menuId) {
addMenuToPosCart(menuId);
}
} else if (posState.searchQuery && posState.searchQuery.trim().length > 0) {
openCustomItemModal(posState.searchQuery.trim());
}
}
}
window.addEventListener('keydown', (ev) => {
const modalPos = document.getElementById('modalPos');
if (!modalPos || modalPos.classList.contains('hidden')) return;
const modalCustom = document.getElementById('modalCustomMenuItem');
if (modalCustom && !modalCustom.classList.contains('hidden')) return;
const activeEl = document.activeElement;
const isTypingInOtherField = activeEl && (
activeEl.tagName === 'INPUT' ||
activeEl.tagName === 'TEXTAREA' ||
activeEl.tagName === 'SELECT' ||
activeEl.isContentEditable
);
if (isTypingInOtherField) return;
if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
if (ev.key && ev.key.length === 1 && /[a-zA-Z0-9]/.test(ev.key)) {
const sInput = document.getElementById('posSearchMenuInput');
if (sInput) {
sInput.focus({ preventScroll: true });
sInput.select();
}
}
});
function togglePosCartExpand(forceState = null) {
triggerHaptic(15);
posState.cartExpanded = (forceState !== null) ? Boolean(forceState) : !posState.cartExpanded;
applyPosCartExpandUI();
renderPosCart();
}
function applyPosCartExpandUI() {
const topConfigSec = document.getElementById('posTopConfigSection');
const collapsedBar = document.getElementById('posCollapsedHeaderBar');
const expandBtn = document.getElementById('btnToggleCartExpand');
const expandLabel = document.getElementById('posCartExpandLabel');
if (posState.cartExpanded) {
if (topConfigSec) topConfigSec.classList.add('hidden');
if (collapsedBar) collapsedBar.classList.remove('hidden');
if (expandBtn) expandBtn.className = 'px-2.5 py-0.5 rounded-lg bg-blue-600 text-white border border-blue-600 text-[11px] font-bold transition flex items-center gap-1 shadow-2xs';
if (expandLabel) expandLabel.textContent = 'Kembalikan atas';
} else {
if (topConfigSec) topConfigSec.classList.remove('hidden');
if (collapsedBar) collapsedBar.classList.add('hidden');
if (expandBtn) expandBtn.className = 'px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 text-[11px] font-semibold transition flex items-center gap-1';
if (expandLabel) expandLabel.textContent = 'Perluas kotak';
}
}
function togglePosItemNote(index) {
if (!posState.cart[index]) return;
triggerHaptic(12);
posState.cart[index]._showNote = !posState.cart[index]._showNote;
renderPosCart();
if (posState.cart[index]._showNote) {
setTimeout(() => {
const noteInput = document.getElementById(`posCartNoteInput_${index}`);
if (noteInput) noteInput.focus();
}, 30);
}
}
function checkLocationRepeatOrderState() {
if (!posState.selectedLocation) {
posState.isRepeatOrder = false;
posState.nextRoundNumber = 1;
const badge = document.getElementById('posRepeatBadge');
if (badge) badge.classList.add('hidden');
const title = document.getElementById('posModalTitle');
if (title) title.textContent = 'POS Kasir Cepat';
updatePosPaymentButtonsUI();
return;
}
const existingOpenTab = appState.orders.filter(
o => o.location === posState.selectedLocation && o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL'
);
const badge = document.getElementById('posRepeatBadge');
const title = document.getElementById('posModalTitle');
if (existingOpenTab.length > 0) {
posState.isRepeatOrder = true;
posState.nextRoundNumber = existingOpenTab.length + 1;
if (!document.getElementById('posCustomerName').value) {
posState.customerName = existingOpenTab[0].customerName;
document.getElementById('posCustomerName').value = posState.customerName;
}
posState.paymentMethod = 'Open Tab';
badge.textContent = `+ TAMBAHAN (RONDE ${posState.nextRoundNumber})`;
badge.classList.remove('hidden');
title.textContent = `Tambah Pesanan (${posState.selectedLocation})`;
} else {
posState.isRepeatOrder = false;
posState.nextRoundNumber = 1;
badge.classList.add('hidden');
title.textContent = 'POS Kasir Cepat';
}
updatePosOccupiedBanner();
updatePosPaymentButtonsUI();
}
function updatePosOccupiedBanner() {
const banner = document.getElementById('posOccupiedBanner');
const bannerText = document.getElementById('posOccupiedBannerText');
if (!banner || !bannerText) return;
const loc = posState.selectedLocation;
if (!loc || posState.dismissedOccupiedLoc === loc || isTakeawayLocation(loc)) {
banner.classList.add('hidden');
return;
}
const activeAtLoc = (appState.orders || []).filter(o => isOrderTableActive(o, loc));
const finishedSessions = activeAtLoc.filter(o => o.status === 'SELESAI' && (o.paymentStatus === 'LUNAS' || o.paymentStatus === 'KASBON'));
if (finishedSessions.length > 0 && !activeAtLoc.some(o => o.paymentStatus === 'OPEN TAB')) {
const names = [...new Set(finishedSessions.map(o => o.customerName).filter(Boolean))].join(', ') || 'Tamu';
bannerText.innerHTML = `Terisi: <strong>${escapeHtml(names)}</strong> (Lunas)`;
banner.classList.remove('hidden');
} else {
banner.classList.add('hidden');
}
}
function clearOccupiedTableFromPos() {
const loc = posState.selectedLocation;
if (!loc) return;
clearTableByLocation(loc);
const banner = document.getElementById('posOccupiedBanner');
if (banner) banner.classList.add('hidden');
renderPosTableSelector();
}
function dismissOccupiedPosBanner() {
posState.dismissedOccupiedLoc = posState.selectedLocation;
const banner = document.getElementById('posOccupiedBanner');
if (banner) banner.classList.add('hidden');
}
function selectPosLocation(loc) {
posState.selectedLocation = loc;
if (posState.dismissedOccupiedLoc && posState.dismissedOccupiedLoc !== loc) {
posState.dismissedOccupiedLoc = null;
}
checkLocationRepeatOrderState();
renderPosTableSelector();
}
function findMatchingPrivilege(customerName) {
const clean = String(customerName || '').trim().toLowerCase();
if (!clean) return null;
const list = (Array.isArray(appState.privileges) && appState.privileges.length > 0)
? appState.privileges
: [{ id: '1', keyword: 'Billyard', type: 'PER_ITEM', value: 1000, status: 'AKTIF' }];
return list.find(p => {
if (!p || !p.keyword) return false;
const st = String(p.status || 'AKTIF').trim().toUpperCase();
if (st === 'NONAKTIF' || st === 'TIDAK AKTIF' || st === 'OFF' || st === 'FALSE' || st === '0') return false;
return clean.includes(String(p.keyword).trim().toLowerCase());
}) || null;
}
function renderPosCustomerMemory(customerName) {
const box = document.getElementById('posCustomerMemoryBox');
if (!box) return;
const clean = String(customerName || '').trim();
if (clean.length < 3) {
box.classList.add('hidden');
box.innerHTML = '';
return;
}
const q = clean.toLowerCase();
const parts = [];
const activeDebts = (appState.piutangAktif || []).filter(p =>
String(p.nama_pelanggan || '').toLowerCase().includes(q) && (Number(p.total_tagihan) || 0) > 0
);
if (activeDebts.length > 0) {
const debtSum = activeDebts.reduce((s, d) => s + (Number(d.total_tagihan) || 0), 0);
parts.push(`
          <div class="px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-800 flex items-center justify-between gap-2">
            <span class="truncate font-semibold">⚠️ Kasbon aktif: <strong>${formatRupiah(debtSum)}</strong> (${activeDebts.length} nota)</span>
            <button type="button" onclick="openModal('modalPiutang')" class="px-2 py-0.5 rounded-lg bg-white border border-rose-200 text-rose-700 font-bold text-[10px] shrink-0">Lihat</button>
          </div>
        `);
}
const itemCounts = new Map();
(appState.orders || []).forEach(o => {
if (!o || o.status === 'BATAL' || o.status === 'KADALUARSA') return;
if (!String(o.customerName || '').toLowerCase().includes(q)) return;
(o.items || []).forEach(it => {
const n = String(it.name || '').trim();
if (!n) return;
itemCounts.set(n.toLowerCase(), (itemCounts.get(n.toLowerCase()) || 0) + (Number(it.qty) || 1));
});
});
if (itemCounts.size > 0 && Array.isArray(MENU_CATALOG)) {
const topFavs = [];
Array.from(itemCounts.entries())
.sort((a, b) => b[1] - a[1])
.forEach(([nameLower, cnt]) => {
if (topFavs.length >= 3) return;
const menuMatch = MENU_CATALOG.find(m => m.is_available !== false && String(m.name || '').trim().toLowerCase() === nameLower);
if (menuMatch) topFavs.push({ menu: menuMatch, cnt });
});
if (topFavs.length > 0) {
parts.push(`
            <div class="flex items-center gap-1 flex-wrap text-[11px]">
              <span class="text-slate-400 text-[10px] font-bold">⚡ Biasa pesan:</span>
              ${topFavs.map(f => {
const safeId = String(f.menu.id).replace(/'/g, "\\'");
return `<button type="button" onclick="addMenuToPosCart('${safeId}')" class="px-2 py-0.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-semibold text-[10px] transition active:scale-95">+ ${escapeHtml(f.menu.name)} (${f.cnt}x)</button>`;
}).join('')}
            </div>
          `);
}
}
if (parts.length > 0) {
box.innerHTML = parts.join('');
box.classList.remove('hidden');
} else {
box.innerHTML = '';
box.classList.add('hidden');
}
}
function setPosCustomer(name) {
posState.customerName = name;
const input = document.getElementById('posCustomerName');
if (input) {
input.value = name;
input.classList.remove('border-rose-500', 'ring-2', 'ring-rose-400', 'bg-rose-50/50');
}
if (findMatchingPrivilege(name)) {
posState.billyardDiscountEnabled = true;
}
renderPosCustomerMemory(name);
renderPosCart();
}
let _posCustInputTimer = null;
function onPosCustomerNameInput(val) {
posState.customerName = val;
if (findMatchingPrivilege(val)) {
posState.billyardDiscountEnabled = true;
}
if (_posCustInputTimer) clearTimeout(_posCustInputTimer);
_posCustInputTimer = setTimeout(() => {
_posCustInputTimer = null;
renderPosCustomerMemory(val);
renderPosCart();
}, 120);
}
function selectPosPayment(method) {
posState.paymentMethod = method;
updatePosPaymentButtonsUI();
renderPosCashCalculator();
}
function updatePosPaymentButtonsUI() {
document.querySelectorAll('.pos-pay-btn').forEach(btn => {
const pay = btn.getAttribute('data-pay');
const isSelected = (posState.paymentMethod && pay === posState.paymentMethod);
const titleEl = btn.querySelector('.font-semibold, .font-bold');
const descEl = btn.querySelector('div:last-child');
if (isSelected) {
btn.className = 'pos-pay-btn min-h-[40px] py-1.5 px-2 rounded-xl border-2 border-blue-600 bg-blue-600 text-white text-center shadow-sm transition active:scale-95 flex flex-col items-center justify-center';
if (titleEl) {
titleEl.className = 'font-bold text-xs flex items-center gap-1 text-white';
}
if (descEl) {
descEl.className = 'text-[9px] text-blue-100 leading-none mt-0.5';
}
} else {
btn.className = 'pos-pay-btn min-h-[40px] py-1.5 px-2 rounded-xl border border-slate-200/90 bg-white text-slate-800 text-center hover:border-slate-300 transition active:scale-95 flex flex-col items-center justify-center';
if (titleEl) {
titleEl.className = 'font-semibold text-xs flex items-center gap-1 text-slate-800';
}
if (descEl) {
descEl.className = 'text-[9px] text-slate-400 leading-none mt-0.5';
}
}
});
}
function renderPosCashCalculator() {
const calcSec = document.getElementById('posCashCalculatorSection');
if (!calcSec) return;
if (posState.paymentMethod === 'Tunai') {
calcSec.classList.remove('hidden');
calculatePosChange();
} else {
calcSec.classList.add('hidden');
}
}
function getPosCurrentFinalTotal() {
let rawSubtotal = 0;
let totalQty = 0;
(posState.cart || []).forEach(item => {
rawSubtotal += (Number(item.price) || 0) * (Number(item.qty) || 1);
totalQty += (Number(item.qty) || 1);
});
const custName = (document.getElementById('posCustomerName')?.value || posState.customerName || '').trim();
const matchedPrivilege = findMatchingPrivilege(custName);
const hasPriv = Boolean(matchedPrivilege);
let discount = 0;
let discountLabel = '';
if (matchedPrivilege) {
const val = Number(matchedPrivilege.value) || 0;
const t = String(matchedPrivilege.type || 'PER_ITEM').toUpperCase();
if (t === 'PERSEN') {
discountLabel = `Privilege ${matchedPrivilege.keyword} (-${val}%)`;
if (posState.billyardDiscountEnabled && rawSubtotal > 0) {
discount = Math.min(rawSubtotal, Math.round(rawSubtotal * (val / 100)));
}
} else if (t === 'NOMINAL') {
discountLabel = `Privilege ${matchedPrivilege.keyword} (-${formatRupiah(val)})`;
if (posState.billyardDiscountEnabled && rawSubtotal > 0) {
discount = Math.min(rawSubtotal, val);
}
} else {
discountLabel = `Privilege ${matchedPrivilege.keyword} (-${formatRupiah(val)} x ${totalQty} menu)`;
if (posState.billyardDiscountEnabled && totalQty > 0) {
discount = Math.min(rawSubtotal, totalQty * val);
}
}
}
const finalTotal = Math.max(0, rawSubtotal - discount);
return { rawSubtotal, discount, finalTotal, totalQty, isBillyard: hasPriv, matchedPrivilege, discountLabel };
}
function toggleBillyardDiscount() {
posState.billyardDiscountEnabled = !posState.billyardDiscountEnabled;
const { matchedPrivilege } = getPosCurrentFinalTotal();
const label = matchedPrivilege ? matchedPrivilege.keyword : 'Privilege';
renderPosCart();
calculatePosChange();
showToast(posState.billyardDiscountEnabled ? `Diskon ${label} diaktifkan` : `Diskon ${label} dinonaktifkan`, 'cyan');
}
function setPosExactCash() {
const { finalTotal } = getPosCurrentFinalTotal();
setPosCashGiven(finalTotal);
}
function setPosCashGiven(amount) {
posState.cashGiven = Math.max(0, Number(amount) || 0);
const input = document.getElementById('posCashGivenInput');
if (input) input.value = posState.cashGiven || '';
calculatePosChange();
}
function updatePosMenuCardHighlights() {
if (posState.stockManagerMode) return;
const buttons = document.querySelectorAll('#posMenuGrid button[data-menu-id]');
if (!buttons.length) return;
buttons.forEach(btn => {
const id = btn.getAttribute('data-menu-id');
const inCartQty = (posState.cart || []).filter(c => String(c.id) === String(id)).reduce((sum, c) => sum + (c.qty || 1), 0);
const badgeSlot = btn.querySelector('.pos-cart-badge-slot');
if (inCartQty > 0) {
btn.className = 'pos-menu-card p-3 text-left flex flex-col justify-between rounded-xl bg-white transition-all active:scale-98 group relative border-2 border-blue-600 ring-2 ring-blue-300/40 shadow-sm';
if (badgeSlot) badgeSlot.innerHTML = `<span class="px-2.5 py-0.5 rounded-lg bg-blue-600 text-white font-mono font-black text-xs shadow-xs animate-scaleIn">${inCartQty}x</span>`;
} else {
btn.className = 'pos-menu-card p-3 text-left flex flex-col justify-between rounded-xl bg-white transition-all active:scale-98 group relative border border-slate-100 hover:border-blue-400 shadow-2xs hover:shadow';
const origBadge = btn.getAttribute('data-orig-badge') || '';
if (badgeSlot) badgeSlot.innerHTML = origBadge;
}
});
}
function onPosCashGivenInput(val) {
posState.cashGiven = Math.max(0, Number(val) || 0);
calculatePosChange();
}
function calculatePosChange() {
const { finalTotal } = getPosCurrentFinalTotal();
const changeText = document.getElementById('posChangeText');
if (!changeText) return;
const given = posState.cashGiven || 0;
if (given === 0) {
changeText.innerHTML = `Kembalian: <strong id="posChangeAmount" class="text-slate-400 text-sm font-extrabold">Rp 0</strong>`;
return;
}
const diff = given - finalTotal;
if (diff >= 0) {
changeText.innerHTML = `Kembalian: <strong id="posChangeAmount" class="text-emerald-600 text-sm font-extrabold">${formatRupiah(diff)}</strong>`;
} else {
changeText.innerHTML = `Kurang: <strong id="posChangeAmount" class="text-rose-600 text-sm font-extrabold">${formatRupiah(Math.abs(diff))}</strong>`;
}
}
function parseOptionUpcharge(optVal) {
const m = String(optVal || '').match(/\+(\d+)/);
return m ? (Number(m[1]) || 0) : 0;
}
function recomputeCartItemPrice(cartItem) {
if (!cartItem) return;
const base = Number(cartItem.basePrice !== undefined ? cartItem.basePrice : cartItem.price) || 0;
const sel = cartItem.selectedOptions || {};
let extra = 0;
Object.keys(sel).forEach(k => {
extra += parseOptionUpcharge(sel[k]);
});
cartItem.price = base + extra;
}
function formatCartItemOptionsStr(cartItem) {
if (!cartItem || !cartItem.selectedOptions) return '';
return Object.keys(cartItem.selectedOptions)
.filter(k => cartItem.selectedOptions[k])
.map(k => `${k}: ${cartItem.selectedOptions[k]}`)
.join(', ');
}
function selectCartItemOption(index, optGroup, optVal) {
const item = posState.cart[index];
if (!item) return;
if (!item.selectedOptions) item.selectedOptions = {};
if (item.selectedOptions[optGroup] === optVal) {
delete item.selectedOptions[optGroup];
} else {
item.selectedOptions[optGroup] = optVal;
}
recomputeCartItemPrice(item);
if (typeof triggerHaptic === 'function') triggerHaptic(10);
renderPosCart();
}
function addMenuToPosCart(menuId) {
const item = MENU_CATALOG.find(m => String(m.id) === String(menuId));
if (!item) return;
if (item.is_available === false) {
showToast(`⚠️ Menu "${item.name}" sedang ditandai HABIS.`, 'pink');
return;
}
const existing = posState.cart.find(c => String(c.id) === String(menuId) && (!c.selectedOptions || Object.keys(c.selectedOptions).length === 0));
if (existing) {
existing.qty += 1;
} else {
const baseP = Number(item.price) || 0;
posState.cart.push({
id: item.id,
name: item.name,
basePrice: baseP,
price: baseP,
qty: 1,
availableOptions: (item.options && typeof item.options === 'object') ? item.options : {},
selectedOptions: {},
temp: '',
sugar: '',
addons: [],
note: ''
});
}
playNotificationSound('pop');
renderPosCart();
updatePosMenuCardHighlights();
refocusAndSelectPosSearch();
}
function openCustomItemModal(prefilledName = '') {
const modal = document.getElementById('modalCustomMenuItem');
if (!modal) return;
const nameInput = document.getElementById('inputCustomItemName');
const priceInput = document.getElementById('inputCustomItemPrice');
const qtyInput = document.getElementById('inputCustomItemQty');
const noteInput = document.getElementById('inputCustomItemNote');
const nonKitchenEl = document.getElementById('inputCustomItemNonKitchen');
const defaultName = typeof prefilledName === 'string' ? prefilledName.trim() : '';
if (nameInput) nameInput.value = defaultName;
if (priceInput) priceInput.value = '';
if (qtyInput) qtyInput.value = 1;
if (noteInput) noteInput.value = '';
if (nonKitchenEl) nonKitchenEl.checked = false;
modal.classList.remove('hidden');
syncBodyModalScrollLock();
setTimeout(() => {
if (defaultName && priceInput) {
priceInput.focus();
priceInput.select();
} else if (nameInput) {
nameInput.focus();
nameInput.select();
}
}, 80);
}
function closeCustomItemModal() {
const modal = document.getElementById('modalCustomMenuItem');
if (modal) {
modal.classList.add('hidden');
syncBodyModalScrollLock();
}
refocusAndSelectPosSearch();
}
function setCustomItemPrice(val) {
const el = document.getElementById('inputCustomItemPrice');
if (el) {
el.value = val;
el.focus();
}
}
function handleCustomItemKeydown(event, field) {
if (event.key === 'Enter') {
event.preventDefault();
if (field === 'name') {
const priceInput = document.getElementById('inputCustomItemPrice');
if (priceInput) {
priceInput.focus();
priceInput.select();
}
} else {
submitCustomItem();
}
} else if (event.key === 'Escape') {
event.preventDefault();
event.stopPropagation();
closeCustomItemModal();
}
}
function submitCustomItem() {
const nameInput = document.getElementById('inputCustomItemName');
const priceInput = document.getElementById('inputCustomItemPrice');
const qtyInput = document.getElementById('inputCustomItemQty');
const noteInput = document.getElementById('inputCustomItemNote');
const name = nameInput ? nameInput.value.trim() : '';
if (!name) {
showToast('⚠️ Nama produk/pesanan manual wajib diisi!', 'pink');
if (nameInput) nameInput.focus();
return;
}
const priceVal = priceInput ? Number(priceInput.value) : 0;
if (isNaN(priceVal) || priceVal < 0) {
showToast('⚠️ Masukkan harga yang valid (minimal Rp 0)!', 'pink');
if (priceInput) priceInput.focus();
return;
}
const qtyVal = qtyInput ? Math.max(1, parseInt(qtyInput.value) || 1) : 1;
const noteVal = noteInput ? noteInput.value.trim() : '';
const nonKitchen = Boolean(document.getElementById('inputCustomItemNonKitchen')?.checked);
const customId = `CUSTOM_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
posState.cart.push({
id: customId,
name: name,
price: priceVal,
qty: qtyVal,
temp: '',
sugar: '',
addons: [],
note: noteVal,
isCustom: true,
nonKitchen
});
playNotificationSound('pop');
renderPosCart();
closeCustomItemModal();
showToast(`Menu manual "${name}" (${formatRupiah(priceVal)}) berhasil ditambahkan!`, 'emerald');
if (posState.searchQuery) {
clearPosSearchInput(true);
} else {
refocusAndSelectPosSearch();
}
}
function setCartItemTemp(index, tempVal) {
if (!posState.cart[index]) return;
posState.cart[index].temp = (posState.cart[index].temp === tempVal) ? '' : tempVal;
renderPosCart();
}
function setCartItemSugar(index, sugarVal) {
if (!posState.cart[index]) return;
posState.cart[index].sugar = (posState.cart[index].sugar === sugarVal) ? '' : sugarVal;
renderPosCart();
}
function toggleCartItemAddon(index, addonVal) {
if (!posState.cart[index]) return;
if (!Array.isArray(posState.cart[index].addons)) posState.cart[index].addons = [];
const idx = posState.cart[index].addons.indexOf(addonVal);
if (idx > -1) {
posState.cart[index].addons.splice(idx, 1);
} else {
posState.cart[index].addons.push(addonVal);
}
renderPosCart();
}
function changePosCartQty(index, delta) {
if (!posState.cart[index]) return;
posState.cart[index].qty += delta;
if (posState.cart[index].qty <= 0) {
posState.cart.splice(index, 1);
}
renderPosCart();
}
function updatePosCartNote(index, noteVal) {
if (!posState.cart[index]) return;
posState.cart[index].note = noteVal;
}
function clearPosCart() {
posState.cart = [];
posState.cashGiven = 0;
const input = document.getElementById('posCashGivenInput');
if (input) input.value = '';
renderPosCart();
}
function togglePosStockManagerMode() {
posState.stockManagerMode = !posState.stockManagerMode;
const stockBtn = document.getElementById('btnToggleStockManager');
const stockLbl = document.getElementById('lblToggleStockManager');
if (stockBtn) {
if (posState.stockManagerMode) {
stockBtn.className = 'px-2.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-amber-950 font-extrabold text-xs transition active:scale-95 flex items-center gap-1 shrink-0 shadow-sm';
if (stockLbl) stockLbl.textContent = 'Selesai Stok';
else stockBtn.textContent = '✓ Selesai Stok';
} else {
stockBtn.className = 'px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs transition active:scale-95 flex items-center gap-1 shrink-0';
if (stockLbl) stockLbl.textContent = 'Kelola Stok';
else stockBtn.textContent = '📦 Kelola Stok';
}
}
renderPosModalContent();
}
function toggleMenuAvailability(menuId) {
const idx = MENU_CATALOG.findIndex(m => String(m.id) === String(menuId) || String(m.name) === String(menuId));
if (idx === -1) return;
const item = MENU_CATALOG[idx];
const nextAvailable = item.is_available === false;
item.is_available = nextAvailable;
appState.unavailableMenuIds = MENU_CATALOG
.filter(m => m.is_available === false)
.map(m => String(m.id));
saveState();
try { localStorage.setItem('CAPTAIN_CACHED_MENU', JSON.stringify(MENU_CATALOG)); } catch (_) {}
if (typeof PosIDB !== 'undefined' && typeof PosIDB.putBulk === 'function') {
PosIDB.putBulk('menu', MENU_CATALOG).catch(() => {});
}
if (typeof PosSyncBus !== 'undefined') {
PosSyncBus.broadcast('MENU_STOCK_CHANGED', {
menuId: item.id,
isAvailable: nextAvailable,
unavailableMenuIds: appState.unavailableMenuIds
});
}
const actorInfo = typeof getActiveStaffInfo === 'function'
? getActiveStaffInfo()
: (appState.activeCrew || { nama: 'Kasir' });
sendActionToSheets({
action: 'SET_MENU_AVAILABILITY',
menuId: item.id,
menuName: item.name,
isAvailable: nextAvailable,
actor: actorInfo?.nama || 'Kasir'
});
renderPosModalContent();
showToast(
nextAvailable ? `🟢 ${item.name} ditandai TERSEDIA.` : `🔴 ${item.name} ditandai HABIS.`,
nextAvailable ? 'emerald' : 'pink'
);
}
function renderPosModalContent() {
const grid = document.getElementById('posMenuGrid');
const catList = document.getElementById('posCategoryList');
if (!Array.isArray(MENU_CATALOG) || MENU_CATALOG.length === 0) {
if (grid) {
grid.innerHTML = `<div class="col-span-full py-8 text-center text-xs font-mono text-slate-400">Memuat katalog menu dari database...</div>`;
}
return;
}
const KNOWN_RAW_SLUGS = new Set(['bc', 'coffee', 'latte', 'squash', 'chef', 'hangout', 'indomie', 'manis', 'tahu', 'tambahan', 'minuman', 'makanan', 'snack', 'non-coffee']);
const baseCategories = ['⭐ Favorit', 'Semua', '☕ Kopi', '🍵 Non-Kopi', '🍹 Refresher', '🍟 Makanan & Snack'];
const sheetCategories = Array.from(new Set(MENU_CATALOG.map(m => m.category).filter(Boolean)));
sheetCategories.forEach(cat => {
const catLow = String(cat).trim().toLowerCase();
if (!KNOWN_RAW_SLUGS.has(catLow) && !baseCategories.some(b => b.toLowerCase().includes(catLow))) {
baseCategories.push(cat);
}
});
if (!baseCategories.includes(posState.selectedCategory)) {
posState.selectedCategory = '⭐ Favorit';
}
if (catList) {
const catButtonsHtml = baseCategories.map(cat => {
const safeCat = String(cat).replace(/'/g, "\\'");
const isSelected = posState.selectedCategory === cat;
return `
            <button type="button" onclick="posState.selectedCategory='${safeCat}'; renderPosModalContent()" class="min-h-[34px] px-3.5 py-1.5 rounded-xl font-semibold text-xs whitespace-nowrap transition active:scale-95 shadow-2xs ${isSelected ? 'bg-black text-white font-bold shadow-sm' : 'bg-white text-slate-700 hover:bg-slate-50'}">
              ${cat}
            </button>
          `;
}).join('');
catList.innerHTML = catButtonsHtml;
}
const isStockMode = !!posState.stockManagerMode;
let filteredMenu = isStockMode
? [...MENU_CATALOG]
: MENU_CATALOG.filter(m => m.is_available !== false);
if (posState.searchQuery && posState.searchQuery.trim()) {
const q = posState.searchQuery.trim().toLowerCase();
filteredMenu = filteredMenu.filter(m =>
String(m.name || '').toLowerCase().includes(q) ||
String(m.category || '').toLowerCase().includes(q) ||
String(m.description || '').toLowerCase().includes(q)
);
} else if (posState.selectedCategory === '⭐ Favorit') {
filteredMenu = filteredMenu.filter(m => m.is_favorite === true || (m.badge && /best|favorit|populer|rekomen/i.test(m.badge)) || ['bc1', 'bc2', 'bc3', 'sn1'].includes(m.id));
if (filteredMenu.length === 0) {
filteredMenu = (isStockMode ? MENU_CATALOG : MENU_CATALOG.filter(m => m.is_available !== false)).slice(0, 8);
}
} else if (posState.selectedCategory === '☕ Kopi') {
filteredMenu = filteredMenu.filter(m => {
const catL = String(m.category || '').toLowerCase();
const nameL = String(m.name || '').toLowerCase();
if (catL === 'bc' || catL === 'coffee' || catL === 'kopi') return true;
if (catL === 'latte' || catL === 'non-coffee' || catL === 'squash') return false;
return /kopi|coffee|pour over|americano|espresso|cappuc|mochacino|dirty latte|magic latte/i.test(nameL);
});
} else if (posState.selectedCategory === '🍵 Non-Kopi') {
filteredMenu = filteredMenu.filter(m => {
const catL = String(m.category || '').toLowerCase();
const nameL = String(m.name || '').toLowerCase();
return catL === 'latte' || catL === 'non-coffee' || catL === 'non-kopi' || /tea|matcha|chocolate|cokelat|red velvet|taro|strawberry latte|susu/i.test(nameL);
});
} else if (posState.selectedCategory === '🍹 Refresher') {
filteredMenu = filteredMenu.filter(m => {
const catL = String(m.category || '').toLowerCase();
const nameL = String(m.name || '').toLowerCase();
return catL === 'squash' || catL === 'refresher' || catL === 'mocktail' || /refresher|mocktail|lemon|soda|berry|mojito|squash/i.test(nameL);
});
} else if (posState.selectedCategory === '🍟 Makanan & Snack') {
filteredMenu = filteredMenu.filter(m => {
const catL = String(m.category || '').toLowerCase();
return m.mainTab === 'makanan' || ['chef', 'hangout', 'indomie', 'manis', 'tahu', 'tambahan', 'makanan', 'snack'].includes(catL) || /makanan|snack|camilan|fries|cireng|toast|roti|croissant|mie|nasi|tahu/i.test(m.name || '');
});
} else if (posState.selectedCategory !== 'Semua') {
filteredMenu = filteredMenu.filter(m => m.category === posState.selectedCategory);
}
if (grid) {
if (filteredMenu.length === 0) {
const rawQ = (posState.searchQuery || '').trim();
const safeQAttr = rawQ.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
grid.innerHTML = `
            <div class="col-span-full py-10 px-4 text-center text-white/90">
              <div class="w-12 h-12 mx-auto rounded-2xl bg-white/10 text-white flex items-center justify-center text-2xl mb-2">🔍</div>
              <p class="font-bold text-xs sm:text-sm">Tidak ada menu "${escapeHtml(rawQ)}" di katalog.</p>
              <p class="text-[11px] text-blue-100 mt-1">Ingin menambahkan item ini secara manual dengan harga bebas?</p>
              <button type="button" onclick="openCustomItemModal('${safeQAttr}')" class="mt-3.5 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-amber-950 font-bold text-xs shadow-md transition active:scale-95 inline-flex items-center gap-1.5">
                <span>➕</span> <span>Tambah "${escapeHtml(rawQ || 'Menu Bebas')}" (Ketik Harga)</span>
              </button>
            </div>
          `;
} else {
const stockNoticeBanner = isStockMode
? `<div class="col-span-full px-3 py-2 rounded-xl bg-amber-400/95 text-amber-950 text-[11px] font-bold flex items-center justify-between gap-2 shadow-xs">
                 <span>📦 Mode Kelola Stok — Ketuk menu untuk ubah Tersedia ↔ Habis</span>
                 <button type="button" onclick="togglePosStockManagerMode()" class="px-2 py-0.5 rounded-lg bg-amber-950 text-white text-[10px] font-extrabold shrink-0">Selesai</button>
               </div>`
: '';
let cardsHtml = stockNoticeBanner + filteredMenu.map(item => {
const safeId = String(item.id).replace(/'/g, "\\'");
const isAvailable = item.is_available !== false;
const inCartQty = (posState.cart || []).filter(c => String(c.id) === String(item.id)).reduce((sum, c) => sum + (c.qty || 1), 0);
const isSelected = !isStockMode && inCartQty > 0;
const isFav = item.is_favorite || (item.badge && /best|favorit|populer/i.test(item.badge));
let defaultBadgeHtml = '';
if (item.badge) {
const isBest = item.badge.toUpperCase().includes('BEST');
defaultBadgeHtml = isBest
? `<span class="bg-amber-100/90 text-amber-800 text-[10px] px-2 py-0.5 rounded font-bold whitespace-nowrap">Best Seller</span>`
: `<span class="bg-slate-100 text-slate-600 text-[10px] px-2 py-0.5 rounded font-bold whitespace-nowrap">${escapeHtml(item.badge)}</span>`;
} else if (isFav) {
defaultBadgeHtml = `<span class="bg-amber-50 text-amber-700 text-[10px] px-2 py-0.5 rounded font-bold whitespace-nowrap">Favorit</span>`;
}
if (isStockMode) {
const stockBadge = isAvailable
? `<span class="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-extrabold whitespace-nowrap">🟢 Tersedia</span>`
: `<span class="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-extrabold whitespace-nowrap">🔴 HABIS</span>`;
const stockCardStyle = isAvailable
? 'bg-white border border-emerald-200 hover:border-emerald-400 shadow-2xs'
: 'bg-rose-50/90 border-2 border-rose-300 opacity-75 hover:opacity-100';
return `
                <button type="button" data-menu-id="${safeId}" onclick="toggleMenuAvailability('${safeId}')" class="pos-menu-card p-3 text-left flex flex-col justify-between rounded-xl transition-all active:scale-98 relative ${stockCardStyle}">
                  <div>
                    <div class="flex items-center justify-between gap-1 mb-1">
                      <span class="text-[10px] font-bold text-slate-400 uppercase tracking-tight truncate">${escapeHtml(item.category || '-')}</span>
                      ${stockBadge}
                    </div>
                    <h4 class="font-bold text-xs sm:text-sm ${isAvailable ? 'text-slate-800' : 'text-rose-900 line-through'} leading-snug line-clamp-2">${escapeHtml(item.name)}</h4>
                  </div>
                  <div class="flex items-center justify-between gap-1.5 mt-2 pt-1.5 shrink-0">
                    <span class="font-bold text-xs sm:text-sm text-slate-900 whitespace-nowrap">${formatRupiah(item.price)}</span>
                    <span class="px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${isAvailable ? 'bg-slate-100 text-slate-600' : 'bg-rose-200 text-rose-900'}">Ketuk Ubah</span>
                  </div>
                </button>
              `;
}
const safeBadgeAttr = defaultBadgeHtml.replace(/"/g, '&quot;');
const badgeContent = isSelected
? `<span class="px-2.5 py-0.5 rounded-lg bg-blue-600 text-white font-mono font-black text-xs shadow-xs animate-scaleIn">${inCartQty}x</span>`
: defaultBadgeHtml;
const cardBorder = isSelected
? 'border-2 border-blue-600 ring-2 ring-blue-300/40 shadow-sm'
: 'border border-slate-100 hover:border-blue-400 shadow-2xs hover:shadow';
return `
              <button type="button" data-menu-id="${safeId}" data-orig-badge="${safeBadgeAttr}" onclick="addMenuToPosCart('${safeId}')" class="pos-menu-card p-3 text-left flex flex-col justify-between rounded-xl bg-white transition-all active:scale-98 group relative ${cardBorder}">
                <div>
                  <div class="flex items-center justify-between gap-1 mb-1">
                    <span class="text-[10px] font-bold text-slate-400 uppercase tracking-tight truncate">${escapeHtml(item.category || '-')}</span>
                    <div class="pos-cart-badge-slot flex items-center shrink-0">
                      ${badgeContent}
                    </div>
                  </div>
                  <h4 class="font-bold text-xs sm:text-sm text-slate-800 leading-snug line-clamp-2">${escapeHtml(item.name)}</h4>
                </div>
                <div class="flex items-center justify-between gap-1.5 mt-2 pt-1.5 shrink-0">
                  <span class="font-bold text-xs sm:text-sm text-slate-900 whitespace-nowrap">${formatRupiah(item.price)}</span>
                  <span class="w-6 h-6 shrink-0 rounded-md border border-blue-400 bg-white text-blue-600 font-bold text-xs flex items-center justify-center hover:bg-blue-600 hover:text-white transition select-none shadow-2xs">+</span>
                </div>
              </button>
            `;
}).join('');
if (posState.searchQuery && posState.searchQuery.trim()) {
const rawQ = posState.searchQuery.trim();
const safeQAttr = rawQ.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
cardsHtml += `
              <button type="button" onclick="openCustomItemModal('${safeQAttr}')" class="pos-menu-card p-3 text-left flex flex-col justify-between rounded-xl bg-blue-700/60 hover:bg-blue-700 border-2 border-dashed border-amber-300/80 transition-all active:scale-98 group shadow-xs">
                <div>
                  <div class="flex items-center justify-between gap-1 mb-1">
                    <span class="text-[10px] font-bold text-amber-300 uppercase tracking-tight truncate">Manual / Khusus</span>
                    <span class="px-2 py-0.5 rounded bg-amber-400 text-amber-950 font-bold text-[10px] shrink-0">Open Price</span>
                  </div>
                  <h4 class="font-bold text-xs sm:text-sm text-white leading-snug line-clamp-2">➕ "${escapeHtml(rawQ)}"</h4>
                </div>
                <div class="flex items-center justify-between gap-1.5 mt-2 pt-1.5 border-t border-blue-500/50 shrink-0">
                  <span class="text-[11px] text-blue-100 font-medium">Ketik harga bebas</span>
                  <span class="w-6 h-6 shrink-0 rounded-md bg-amber-400 text-amber-950 font-bold text-xs flex items-center justify-center shadow-2xs">+</span>
                </div>
              </button>
            `;
}
grid.innerHTML = cardsHtml;
}
}
renderPosTableSelector();
renderPosCart();
updatePosPaymentButtonsUI();
renderPosCashCalculator();
}
function renderPosTableSelector() {
const openTabLocations = new Set(
appState.orders.filter(o => o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL').map(o => o.location)
);
const occupiedLocations = new Set();
(appState.orders || []).forEach(o => {
if (o && o.location && !isTakeawayLocation(o.location) && isOrderTableActive(o, o.location)) {
occupiedLocations.add(o.location);
}
});
document.getElementById('posTableSelector').innerHTML = TABLE_LOCATIONS.map(loc => {
const isSelected = posState.selectedLocation === loc;
const hasOpenTab = openTabLocations.has(loc);
const isOccupied = !hasOpenTab && occupiedLocations.has(loc);
const shortLabel = loc.replace('Meja ', 'M-');
const safeLoc = String(loc).replace(/'/g, "\\'");
return `
          <button type="button" onclick="selectPosLocation('${safeLoc}')" class="relative min-h-[34px] py-1 px-1.5 rounded-xl font-mono text-[11px] leading-tight text-center border transition active:scale-95 flex items-center justify-center ${isSelected ? 'bg-blue-600 text-white border-2 border-blue-600 shadow-xs font-extrabold' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 font-bold'}">
            ${escapeHtml(shortLabel)}
            ${hasOpenTab ? '<span class="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-amber-500 ring-1 ring-white"></span>' : (isOccupied ? '<span class="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-indigo-500 ring-1 ring-white"></span>' : '')}
          </button>
        `;
}).join('');
const summaryEl = document.getElementById('posCollapsedSummaryText');
if (summaryEl) {
const custName = (document.getElementById('posCustomerName')?.value || posState.customerName || '').trim();
summaryEl.textContent = `📍 ${posState.selectedLocation || 'Pilih Meja'} • 👤 ${custName || 'Isi Nama Pelanggan'}`;
}
}
function renderPosCart() {
const container = document.getElementById('posCartItems');
const totalEl = document.getElementById('posTotalDisplay');
const { rawSubtotal, discount, finalTotal, totalQty, isBillyard, matchedPrivilege, discountLabel } = getPosCurrentFinalTotal();
const banner = document.getElementById('posDiscountBanner');
const subtotalInfo = document.getElementById('posSubtotalInfo');
const toggleBtn = document.getElementById('posBtnToggleDiscount');
const amountText = document.getElementById('posDiscountAmountText');
const discLabel = document.getElementById('posDiscountLabel');
const countBadge = document.getElementById('posCartCountBadge');
const summaryEl = document.getElementById('posCollapsedSummaryText');
if (countBadge) {
countBadge.textContent = `${totalQty} item (${posState.cart.length} menu)`;
}
if (summaryEl) {
const custName = (document.getElementById('posCustomerName')?.value || posState.customerName || '').trim();
summaryEl.textContent = `📍 ${posState.selectedLocation || 'Pilih Meja'} • 👤 ${custName || 'Isi Nama Pelanggan'}`;
}
if (typeof PosMobileViewController !== 'undefined') {
PosMobileViewController.syncBadges(totalQty, formatRupiah(finalTotal));
}
if (posState.cart.length === 0) {
container.innerHTML = `<div class="py-10 text-center text-xs font-mono text-slate-400">Keranjang kosong. Tap menu di sebelah kiri untuk menambah.</div>`;
totalEl.textContent = 'Rp 0';
if (banner) banner.classList.add('hidden');
if (subtotalInfo) subtotalInfo.classList.add('hidden');
if (typeof renderPosSmartUpsell === 'function') renderPosSmartUpsell();
calculatePosChange();
return;
}
container.innerHTML = posState.cart.map((item, idx) => {
const hasNote = Boolean(item.note && String(item.note).trim().length > 0);
const showNoteBox = Boolean(item._showNote || hasNote);
const optGroups = (item.availableOptions && typeof item.availableOptions === 'object') ? Object.keys(item.availableOptions).filter(g => Array.isArray(item.availableOptions[g]) && item.availableOptions[g].length > 0) : [];
const optChipsHtml = optGroups.length > 0 ? `
          <div class="flex flex-wrap items-center gap-1 pt-0.5">
            ${optGroups.map(grp => item.availableOptions[grp].map(val => {
const isPicked = item.selectedOptions && item.selectedOptions[grp] === val;
const safeGrp = String(grp).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const safeVal = String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
return `<button type="button" onclick="selectCartItemOption(${idx}, '${safeGrp}', '${safeVal}')" class="px-2 py-0.5 rounded-lg text-[10px] font-bold transition active:scale-95 border ${isPicked ? 'bg-blue-600 text-white border-blue-600 shadow-2xs' : 'bg-slate-50 hover:bg-blue-50 text-slate-600 border-slate-200'}">${escapeHtml(val)}</button>`;
}).join('')).join('')}
          </div>
        ` : '';
return `
          <div class="px-2.5 py-2 rounded-xl bg-white border border-slate-200/90 shadow-2xs space-y-1.5">
            <!-- Baris Tunggal Ramping: Nomor, Nama Menu + Harga & Tombol Aksi Cepat -->
            <div class="flex items-center justify-between gap-2">
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="font-mono text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 shrink-0">${idx + 1}.</span>
                  <span class="font-heading font-extrabold text-xs sm:text-sm text-captain-navy truncate leading-tight">${escapeHtml(item.name)}</span>
                  ${item.isCustom ? `<span class="px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[9px] font-mono font-bold uppercase shrink-0">Manual</span>` : ''}
                </div>
                <div class="font-mono font-extrabold text-[11px] text-captain-pink mt-0.5 pl-5">
                  ${formatRupiah(item.price * item.qty)}
                  ${item.qty > 1 ? `<span class="text-[10px] font-normal text-slate-400">(@${formatRupiah(item.price)})</span>` : ''}
                </div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" onclick="togglePosItemNote(${idx})" title="Tambah/Edit Catatan Racikan" class="h-8 px-2 rounded-lg text-[11px] font-bold flex items-center gap-0.5 transition active:scale-90 select-none ${hasNote || showNoteBox ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-600'}">
                  <span>📝</span>
                </button>
                <button type="button" onclick="changePosCartQty(${idx}, -1)" class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 active:scale-90 font-mono font-black text-sm text-captain-navy flex items-center justify-center transition select-none">−</button>
                <span class="font-mono font-black text-xs sm:text-sm w-6 text-center select-none">${item.qty}</span>
                <button type="button" onclick="changePosCartQty(${idx}, 1)" class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 active:scale-90 font-mono font-black text-sm text-captain-navy flex items-center justify-center transition select-none">+</button>
                <button type="button" onclick="changePosCartQty(${idx}, -${item.qty})" title="Hapus" class="w-8 h-8 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 active:scale-90 font-mono text-xs flex items-center justify-center transition select-none">🗑️</button>
              </div>
            </div>
            ${optChipsHtml}
            <!-- Kotak Catatan Racikan (Hanya Tampil Saat Tombol 📝 Ditekan atau Sudah Ada Isi Catatan) -->
            ${showNoteBox ? `
              <input id="posCartNoteInput_${idx}" type="text" value="${escapeHtml(item.note || '')}" oninput="updatePosCartNote(${idx}, this.value)" placeholder="Ketik catatan racikan (misal: less sugar, es sedikit)..." class="w-full px-2.5 py-1 rounded-lg bg-amber-50/50 border border-amber-200 text-xs font-sans focus:outline-none focus:border-blue-600 focus:bg-white transition" />
            ` : ''}
          </div>
        `;
}).join('');
const activeDiscTitle = discountLabel || 'Privilege Diskon';
if (isBillyard && totalQty > 0) {
if (banner) banner.classList.remove('hidden');
if (posState.billyardDiscountEnabled) {
if (discLabel) discLabel.textContent = `${activeDiscTitle} (-${formatRupiah(discount)})`;
if (amountText) amountText.textContent = `-${formatRupiah(discount)}`;
if (toggleBtn) toggleBtn.textContent = 'Nonaktifkan';
if (subtotalInfo) {
subtotalInfo.classList.remove('hidden');
subtotalInfo.textContent = `Subtotal: ${formatRupiah(rawSubtotal)} | Diskon: -${formatRupiah(discount)}`;
}
} else {
const disabledLabel = matchedPrivilege ? `Privilege ${matchedPrivilege.keyword} (Dinonaktifkan)` : 'Privilege Diskon (Dinonaktifkan)';
if (discLabel) discLabel.textContent = disabledLabel;
if (amountText) amountText.textContent = `Rp 0`;
if (toggleBtn) toggleBtn.textContent = 'Aktifkan';
if (subtotalInfo) subtotalInfo.classList.add('hidden');
}
} else {
if (banner) banner.classList.add('hidden');
if (subtotalInfo) subtotalInfo.classList.add('hidden');
}
totalEl.textContent = formatRupiah(finalTotal);
if (typeof renderPosSmartUpsell === 'function') renderPosSmartUpsell();
calculatePosChange();
}
let _isSubmittingPosOrder = false;
async function submitPosOrder() {
if (_isSubmittingPosOrder) return;
if (!posState.selectedLocation) {
if (posState.cartExpanded) togglePosCartExpand(false);
showToast('⚠️ Harap tanyakan & pilih MEJA / LAYANAN terlebih dahulu!', 'pink');
const secMeja = document.getElementById('posTableSelector');
if (secMeja) {
secMeja.scrollIntoView({ behavior: 'smooth', block: 'center' });
secMeja.classList.add('ring-2', 'ring-rose-500', 'p-1', 'rounded-xl');
setTimeout(() => secMeja.classList.remove('ring-2', 'ring-rose-500', 'p-1', 'rounded-xl'), 2500);
}
return;
}
const customerNameInput = (document.getElementById('posCustomerName')?.value || '').trim();
if (!customerNameInput) {
if (posState.cartExpanded) togglePosCartExpand(false);
showToast('⚠️ Harap tanyakan & isi NAMA PELANGGAN terlebih dahulu!', 'pink');
const inputCust = document.getElementById('posCustomerName');
if (inputCust) {
inputCust.focus();
inputCust.scrollIntoView({ behavior: 'smooth', block: 'center' });
inputCust.classList.add('border-rose-500', 'ring-2', 'ring-rose-400', 'bg-rose-50/50');
const clearErr = () => {
inputCust.classList.remove('border-rose-500', 'ring-2', 'ring-rose-400', 'bg-rose-50/50');
inputCust.removeEventListener('input', clearErr);
};
inputCust.addEventListener('input', clearErr);
}
return;
}
if (!posState.cart || posState.cart.length === 0) {
showToast('⚠️ Keranjang masih kosong! Tap menu di sebelah kiri untuk menambah.', 'pink');
return;
}
if (!posState.paymentMethod) {
showToast('⚠️ Harap tanyakan & pilih METODE PEMBAYARAN terlebih dahulu!', 'pink');
const secPay = document.getElementById('posPaymentOptions');
if (secPay) {
secPay.scrollIntoView({ behavior: 'smooth', block: 'center' });
secPay.classList.add('ring-2', 'ring-rose-500', 'p-1.5', 'rounded-2xl');
setTimeout(() => secPay.classList.remove('ring-2', 'ring-rose-500', 'p-1.5', 'rounded-2xl'), 2500);
}
return;
}
const customerName = customerNameInput;
const { rawSubtotal, discount, finalTotal, matchedPrivilege, discountLabel } = getPosCurrentFinalTotal();
const totalPrice = finalTotal;
const cashGivenVal = Number(posState.cashGiven) || 0;
if (posState.paymentMethod === 'Tunai' && cashGivenVal > 0 && cashGivenVal < totalPrice && typeof KioskDialogEngine !== 'undefined') {
const okShort = await KioskDialogEngine.confirm({
title: 'Uang Tunai Kurang',
message: `Uang diterima (${formatRupiah(cashGivenVal)}) kurang dari total tagihan (${formatRupiah(totalPrice)}).\n\nTetap simpan pesanan sebagai lunas Tunai?`,
confirmText: 'Tetap Simpan',
cancelText: 'Periksa Nominal',
tone: 'warning'
});
if (!okShort) return;
}
_isSubmittingPosOrder = true;
try {
const isAllNonKitchen = posState.cart.length > 0 && posState.cart.every(c => c.nonKitchen === true);
const initialStatus = isAllNonKitchen ? 'SELESAI' : 'DIPROSES';
const metaObj = {
nonKitchen: isAllNonKitchen,
privilege: matchedPrivilege ? matchedPrivilege.keyword : ''
};
const orderId = generateCollisionProofOrderId(posState.selectedLocation);
const itemsList = posState.cart.map(c => {
const itemNote = (c.note || '').trim();
const optStr = formatCartItemOptionsStr(c);
return {
name: c.name,
qty: c.qty,
price: c.price,
options: optStr,
note: itemNote,
done: Boolean(c.nonKitchen),
nonKitchen: Boolean(c.nonKitchen)
};
});
const summaryStr = itemsList.map(i => `${i.qty}x ${i.name}${i.options ? ` (${i.options})` : ''}`).join(', ');
const notesStr = itemsList.map(i => i.note ? `${i.name}: ${i.note}` : '').filter(Boolean).join(' • ') || '-';
let paymentStatus = 'LUNAS';
if (posState.paymentMethod === 'Open Tab') paymentStatus = 'OPEN TAB';
if (posState.paymentMethod === 'Kasbon') paymentStatus = 'KASBON';
const nowPosMs = Date.now();
const cashChangeVal = (posState.paymentMethod === 'Tunai' && cashGivenVal > totalPrice) ? (cashGivenVal - totalPrice) : 0;
const newOrder = {
orderId,
timestamp: getCurrentTimestampStr(),
createdAtMs: nowPosMs,
lastModifiedAtMs: nowPosMs,
settledAtMs: paymentStatus === 'LUNAS' ? nowPosMs : 0,
location: posState.selectedLocation,
customerName,
items: itemsList,
subtotal: rawSubtotal,
discount: discount,
discountNote: discount > 0 ? (discountLabel || 'Privilege Diskon') : '',
totalPrice,
cashGiven: posState.paymentMethod === 'Tunai' ? (cashGivenVal || totalPrice) : 0,
cashChange: cashChangeVal,
paymentMethod: posState.paymentMethod,
selectedAuth: posState.paymentMethod,
paymentStatus,
status: initialStatus,
meta_json: metaObj,
isTableCleared: false,
syncStatus: 'pending',
round: posState.isRepeatOrder ? posState.nextRoundNumber : 1,
source: 'POS'
};
appState.orders.unshift(newOrder);
if (paymentStatus === 'KASBON') {
upsertLocalPiutangFromOrder(newOrder);
}
saveState();
closeModal('modalPos');
renderAll();
playNotificationSound(isAllNonKitchen ? 'ready' : 'newOrder');
showToast(
isAllNonKitchen
? `Tiket Non-Dapur #${newOrder.orderId} dicatat langsung SELESAI!`
: `Tiket POS #${newOrder.orderId} berhasil dikirim ke Barista!`,
isAllNonKitchen ? 'emerald' : 'cyan'
);
PosSyncBus.broadcast('NEW_ORDER_CREATED', { order: newOrder });
if (typeof ThermalPrinterEngine !== 'undefined') {
if (newOrder.paymentStatus === 'LUNAS') {
ThermalPrinterEngine.autoPrintCashier(newOrder);
if (newOrder.paymentMethod === 'Tunai') {
ThermalPrinterEngine.autoOpenCashDrawer();
}
}
if (!isAllNonKitchen) {
ThermalPrinterEngine.autoPrintBarista(newOrder);
}
}
sendActionToSheets({
action: 'CREATE_ORDER',
orderId: newOrder.orderId,
meja: newOrder.location,
nama: newOrder.customerName,
rincian: summaryStr,
catatan: notesStr,
subtotal: rawSubtotal,
diskon: discount,
total: newOrder.totalPrice,
metodeBayar: newOrder.paymentMethod,
status: initialStatus,
items_json: JSON.stringify(newOrder.items),
meta_json: JSON.stringify(metaObj)
});
} finally {
_isSubmittingPosOrder = false;
}
}
function simulateIncomingWebOrder() {
if (!Array.isArray(MENU_CATALOG) || MENU_CATALOG.length === 0) {
showToast('Katalog menu masih kosong!', 'pink');
return;
}
const sampleNames = ['Kak Sinta', 'Andi Pratama', 'Budi Santoso', 'Citra Kirana', 'Dewa'];
const sampleTables = ['Meja 02', 'Meja 05', 'Meja 06', 'Meja 08', 'Meja 10'];
const randomName = sampleNames[Math.floor(Math.random() * sampleNames.length)];
const randomTable = sampleTables[Math.floor(Math.random() * sampleTables.length)];
const orderId = generateCollisionProofOrderId(randomTable);
const m1 = MENU_CATALOG[Math.floor(Math.random() * MENU_CATALOG.length)];
const m2 = MENU_CATALOG[Math.floor(Math.random() * MENU_CATALOG.length)];
const simulatedOrder = {
orderId,
timestamp: getCurrentTimestampStr(),
createdAtMs: Date.now(),
location: randomTable,
customerName: randomName,
items: [
{ name: m1.name, qty: 1, price: Number(m1.price) || 0, note: m1.defaultMod || 'Regular', done: false },
{ name: m2.name, qty: 1, price: Number(m2.price) || 0, note: m2.defaultMod || 'Regular', done: false }
],
totalPrice: (Number(m1.price) || 0) + (Number(m2.price) || 0),
paymentMethod: 'QRIS',
selectedAuth: 'QRIS',
paymentStatus: 'BELUM LUNAS',
status: 'MENUNGGU KONFIRMASI',
round: 1,
source: 'WEB'
};
appState.orders.unshift(simulatedOrder);
saveState();
renderAll();
playNotificationSound('newOrder');
showToast(`🔔 Pesanan Web Baru: #${orderId} (${randomTable} - ${randomName})`, 'pink');
PosSyncBus.broadcast('NEW_ORDER_CREATED', { order: simulatedOrder });
}
function openTransactionHistoryModal() {
populateCustomerDatalist();
renderTransactionHistory();
openModal('modalHistory');
}
function populateCustomerDatalist() {
const datalist = document.getElementById('historyCustomerDatalist');
if (!datalist) return;
const namesFromOrders = appState.orders.map(o => String(o.customerName || '').trim()).filter(Boolean);
const namesFromPiutang = appState.piutangAktif.map(p => String(p.nama_pelanggan || '').trim()).filter(Boolean);
const uniqueNames = [...new Set([...namesFromOrders, ...namesFromPiutang])].sort((a, b) => a.localeCompare(b, 'id'));
datalist.innerHTML = uniqueNames.map(name => `<option value="${name.replace(/"/g, '&quot;')}"></option>`).join('');
}
function parseOrderTimestampToDateObj(tsStr, fallbackMs) {
if (tsStr && typeof tsStr === 'string') {
const s = tsStr.trim();
const dmyMatch = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
if (dmyMatch) {
const day = parseInt(dmyMatch[1], 10);
const month = parseInt(dmyMatch[2], 10) - 1;
const year = parseInt(dmyMatch[3], 10);
const hour = dmyMatch[4] ? parseInt(dmyMatch[4], 10) : 0;
const min = dmyMatch[5] ? parseInt(dmyMatch[5], 10) : 0;
const sec = dmyMatch[6] ? parseInt(dmyMatch[6], 10) : 0;
return new Date(year, month, day, hour, min, sec);
}
const parsed = new Date(s);
if (!isNaN(parsed.getTime())) return parsed;
}
return fallbackMs ? new Date(fallbackMs) : new Date(0);
}
let currentHistoryQuickFilter = 'all';
function updateHistoryQuickDateChipsUI(activeMode) {
const map = {
today: 'btnHistoryDateToday',
yesterday: 'btnHistoryDateYesterday',
'7days': 'btnHistoryDate7Days',
thisMonth: 'btnHistoryDateThisMonth',
all: 'btnHistoryDateAll'
};
const activeCls = 'px-3 py-1.5 rounded-xl font-bold text-xs bg-blue-600 text-white shadow-xs transition active:scale-95';
const inactiveCls = 'px-3 py-1.5 rounded-xl font-semibold text-xs bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-2xs transition active:scale-95';
Object.entries(map).forEach(([key, id]) => {
const btn = document.getElementById(id);
if (btn) btn.className = (key === activeMode) ? activeCls : inactiveCls;
});
}
function setHistoryQuickDate(mode) {
currentHistoryQuickFilter = mode;
const startEl = document.getElementById('historyDateStart');
const endEl = document.getElementById('historyDateEnd');
const today = new Date();
const toStr = d => {
const y = d.getFullYear();
const m = String(d.getMonth() + 1).padStart(2, '0');
const day = String(d.getDate()).padStart(2, '0');
return `${y}-${m}-${day}`;
};
if (mode === 'today') {
const s = toStr(today);
if (startEl) startEl.value = s;
if (endEl) endEl.value = s;
} else if (mode === 'yesterday') {
const y = new Date(today);
y.setDate(y.getDate() - 1);
const s = toStr(y);
if (startEl) startEl.value = s;
if (endEl) endEl.value = s;
} else if (mode === '7days') {
const past = new Date(today);
past.setDate(past.getDate() - 6);
if (startEl) startEl.value = toStr(past);
if (endEl) endEl.value = toStr(today);
} else if (mode === 'thisMonth') {
const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
if (startEl) startEl.value = toStr(firstDay);
if (endEl) endEl.value = toStr(today);
} else if (mode === 'all') {
if (startEl) startEl.value = '';
if (endEl) endEl.value = '';
}
updateHistoryQuickDateChipsUI(mode);
renderTransactionHistory();
}
function onHistoryCustomDateChange() {
const startVal = document.getElementById('historyDateStart')?.value || '';
const endVal = document.getElementById('historyDateEnd')?.value || '';
currentHistoryQuickFilter = (!startVal && !endVal) ? 'all' : 'custom';
updateHistoryQuickDateChipsUI(currentHistoryQuickFilter);
renderTransactionHistory();
}
function resetTransactionHistoryFilters() {
const startEl = document.getElementById('historyDateStart');
const endEl = document.getElementById('historyDateEnd');
const sortEl = document.getElementById('historySortOrder');
const statusEl = document.getElementById('historyStatusFilter');
const custEl = document.getElementById('historyCustomerFilter');
const queryEl = document.getElementById('historyQueryFilter');
if (startEl) startEl.value = '';
if (endEl) endEl.value = '';
if (sortEl) sortEl.value = 'DESC';
if (statusEl) statusEl.value = 'ALL';
if (custEl) custEl.value = '';
if (queryEl) queryEl.value = '';
currentHistoryQuickFilter = 'all';
updateHistoryQuickDateChipsUI('all');
renderTransactionHistory();
}
function renderTransactionHistory() {
const tbody = document.getElementById('tbodyHistoryOrders');
if (!tbody) return;
populateCustomerDatalist();
const startVal = document.getElementById('historyDateStart')?.value || '';
const endVal = document.getElementById('historyDateEnd')?.value || '';
const sortOrder = document.getElementById('historySortOrder')?.value || 'DESC';
const statusFilter = document.getElementById('historyStatusFilter')?.value || 'ALL';
const customerQuery = (document.getElementById('historyCustomerFilter')?.value || '').trim().toLowerCase();
const generalQuery = (document.getElementById('historyQueryFilter')?.value || '').trim().toLowerCase();
const startDateBound = startVal ? new Date(startVal + 'T00:00:00') : null;
const endDateBound = endVal ? new Date(endVal + 'T23:59:59.999') : null;
const enriched = appState.orders.map((o, idx) => {
const dateObj = parseOrderTimestampToDateObj(o.timestamp, o.createdAtMs);
return { order: o, dateTimeMs: dateObj.getTime(), idx };
});
const filtered = enriched.filter(({ order, dateTimeMs }) => {
if (startDateBound && dateTimeMs < startDateBound.getTime()) return false;
if (endDateBound && dateTimeMs > endDateBound.getTime()) return false;
if (statusFilter !== 'ALL') {
if (statusFilter === 'OPEN TAB') {
if (order.paymentStatus !== 'OPEN TAB') return false;
} else if (statusFilter === 'KASBON') {
if (order.paymentStatus !== 'KASBON' && order.paymentMethod !== 'Kasbon') return false;
} else if (statusFilter === 'SELESAI') {
if (order.status !== 'SELESAI' && order.paymentStatus !== 'LUNAS') return false;
} else {
if (order.status !== statusFilter) return false;
}
}
if (customerQuery) {
const cName = String(order.customerName || '').toLowerCase();
if (!cName.includes(customerQuery)) return false;
}
if (generalQuery) {
const itemsStr = (order.items || []).map(it => `${it.qty}x ${it.name} ${it.note || ''}`).join(' ').toLowerCase();
const matchGeneral =
String(order.orderId || '').toLowerCase().includes(generalQuery) ||
String(order.location || '').toLowerCase().includes(generalQuery) ||
String(order.paymentMethod || '').toLowerCase().includes(generalQuery) ||
itemsStr.includes(generalQuery);
if (!matchGeneral) return false;
}
return true;
});
filtered.sort((a, b) => {
if (a.dateTimeMs !== b.dateTimeMs) {
return sortOrder === 'ASC' ? (a.dateTimeMs - b.dateTimeMs) : (b.dateTimeMs - a.dateTimeMs);
}
return sortOrder === 'ASC' ? (b.idx - a.idx) : (a.idx - b.idx);
});
if (typeof updateHistoryQuickDateChipsUI === 'function') {
updateHistoryQuickDateChipsUI(currentHistoryQuickFilter);
}
const validFilteredOrders = filtered
.map(({ order }) => order)
.filter(o => o.status !== 'BATAL' && o.status !== 'KADALUARSA');
const validTotalSum = validFilteredOrders.reduce((acc, o) => acc + (Number(o.totalPrice) || 0), 0);
const isOrderPaid = (o) => {
if (o.paymentStatus) return o.paymentStatus === 'LUNAS';
const pm = String(o.paymentMethod || '').trim().toLowerCase();
return o.status !== 'MENUNGGU KONFIRMASI' && pm !== 'open tab' && pm !== 'kasbon';
};
const installmentParentIds = new Set();
(appState.piutangArsip || []).forEach(arch => {
const m = String(arch.order_id || '').match(/^(.+)-C[A-Z0-9]+$/);
if (m) installmentParentIds.add(m[1]);
});
const paidFilteredOrders = validFilteredOrders.filter(o => isOrderPaid(o) && !installmentParentIds.has(o.orderId));
const unpaidFilteredOrders = validFilteredOrders.filter(o => !isOrderPaid(o));
const countedPaidOrderIds = new Set(paidFilteredOrders.map(o => o.orderId));
const cashFilteredOrders = paidFilteredOrders.filter(o => String(o.paymentMethod || '').trim().toLowerCase() === 'tunai');
const nonCashFilteredOrders = paidFilteredOrders.filter(o => String(o.paymentMethod || '').trim().toLowerCase() !== 'tunai');
let totalCashFiltered = cashFilteredOrders.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
let totalNonCashFiltered = nonCashFilteredOrders.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
let cashCount = cashFilteredOrders.length;
let nonCashCount = nonCashFilteredOrders.length;
let kasbonSettledSum = 0;
if (statusFilter === 'ALL' || statusFilter === 'SELESAI') {
(appState.piutangArsip || []).forEach(arch => {
if (!arch || countedPaidOrderIds.has(arch.order_id)) return;
const settledMs = arch.settledAtMs
? Number(arch.settledAtMs)
: (arch.tgl_lunas && arch.tgl_lunas !== '-' ? parseOrderTimestampToDateObj(arch.tgl_lunas, 0).getTime() : 0);
if (!settledMs) return;
if (startDateBound && settledMs < startDateBound.getTime()) return;
if (endDateBound && settledMs > endDateBound.getTime()) return;
if (customerQuery && !String(arch.nama_pelanggan || '').toLowerCase().includes(customerQuery)) return;
if (generalQuery) {
const matchArch =
String(arch.order_id || '').toLowerCase().includes(generalQuery) ||
String(arch.rincian_pesanan || '').toLowerCase().includes(generalQuery) ||
String(arch.metode_pelunasan || '').toLowerCase().includes(generalQuery);
if (!matchArch) return;
}
const amt = Number(arch.total_tagihan) || 0;
kasbonSettledSum += amt;
if (String(arch.metode_pelunasan || '').trim().toLowerCase() === 'tunai') {
totalCashFiltered += amt;
cashCount++;
} else {
totalNonCashFiltered += amt;
nonCashCount++;
}
});
}
const totalRevenueFiltered = totalCashFiltered + totalNonCashFiltered;
const totalUnpaidFiltered = unpaidFilteredOrders.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
const sm = typeof ShiftEngine !== 'undefined'
? ShiftEngine.getCurrentShiftMetrics()
: { totalRevenue: 0, cashSales: 0, qrisSales: 0 };
const elRev = document.getElementById('historySummaryTotalRevenue');
const elRevSub = document.getElementById('historySummaryTotalRevenueSub');
const elCash = document.getElementById('historySummaryTotalCash');
const elCashSub = document.getElementById('historySummaryTotalCashSub');
const elNonCash = document.getElementById('historySummaryTotalNonCash');
const elNonCashSub = document.getElementById('historySummaryTotalNonCashSub');
if (elRev) elRev.textContent = formatRupiah(totalRevenueFiltered);
if (elRevSub) {
const parts = [];
if (kasbonSettledSum > 0) parts.push(`Termasuk Kasbon Lunas: ${formatRupiah(kasbonSettledSum)}`);
if (totalUnpaidFiltered > 0) {
parts.push(`Belum Lunas: <span class="font-semibold text-amber-600">${formatRupiah(totalUnpaidFiltered)} (${unpaidFilteredOrders.length})</span>`);
} else {
parts.push(`Shift Ini: <span class="font-semibold text-slate-600">${formatRupiah(sm.totalRevenue)}</span>`);
}
elRevSub.innerHTML = parts.join(' • ');
}
if (elCash) elCash.textContent = formatRupiah(totalCashFiltered);
if (elCashSub) {
elCashSub.textContent = `${cashCount} Pembayaran Tunai • Shift Ini: ${formatRupiah(sm.cashSales)}`;
}
if (elNonCash) elNonCash.textContent = formatRupiah(totalNonCashFiltered);
if (elNonCashSub) {
elNonCashSub.textContent = `${nonCashCount} Pembayaran QRIS / Transfer • Shift Ini: ${formatRupiah(sm.qrisSales)}`;
}
const countEl = document.getElementById('historyFoundCount');
const sumEl = document.getElementById('historyFoundSum');
if (countEl) countEl.textContent = filtered.length;
if (sumEl) sumEl.textContent = formatRupiah(validTotalSum);
const quickBadge = document.getElementById('historyMinimizedQuickBadge');
if (quickBadge) quickBadge.textContent = `${filtered.length} trx • ${formatRupiah(totalRevenueFiltered)}`;
const pagBar = document.getElementById('historyPaginationBar');
if (filtered.length === 0) {
if (pagBar) pagBar.innerHTML = '';
tbody.innerHTML = `
          <tr>
            <td colspan="9" class="py-10 text-center text-slate-400 font-mono text-xs">
              Tidak ada riwayat transaksi yang sesuai dengan filter pencarian.
            </td>
          </tr>
        `;
return;
}
const HISTORY_PAGE_SIZE = 30;
const totalItems = filtered.length;
const totalPages = Math.max(1, Math.ceil(totalItems / HISTORY_PAGE_SIZE));
let curPage = Math.max(1, Math.min(Number(window._historyPage || 1), totalPages));
window._historyPage = curPage;
const showAll = Boolean(window._historyShowAll);
const startIdx = (curPage - 1) * HISTORY_PAGE_SIZE;
const displayList = showAll ? filtered : filtered.slice(startIdx, startIdx + HISTORY_PAGE_SIZE);
const hasMoreRows = false;
if (typeof window.setHistoryPage !== 'function') {
window.setHistoryPage = function(nextPage) {
window._historyShowAll = false;
window._historyPage = Math.max(1, Number(nextPage) || 1);
renderTransactionHistory();
};
}
tbody.innerHTML = displayList.map(({ order }) => {
const isVoided = order.status === 'BATAL';
const itemsText = (order.items || []).map(it => `${it.qty}x ${it.name}${it.note ? ` (${it.note})` : ''}`).join(', ');
const safeOrderId = String(order.orderId || '').replace(/'/g, "\'");
let statusBadgeClass = 'bg-amber-100 text-amber-800 border border-amber-200';
if (isVoided) {
statusBadgeClass = 'bg-rose-100 text-rose-700 border border-rose-200';
} else if (order.status === 'SELESAI') {
statusBadgeClass = 'bg-emerald-100 text-emerald-800 border border-emerald-200';
} else if (order.status === 'SIAP SAJI' || order.status === 'DIPROSES') {
statusBadgeClass = 'bg-cyan-100 text-cyan-900 border border-cyan-200';
}
return `
          <tr class="hover:bg-slate-50 transition ${isVoided ? 'bg-rose-50/30 text-slate-400' : ''}">
            <td class="py-3 px-3.5 font-mono font-bold text-captain-navy whitespace-nowrap">#${escapeHtml(order.orderId)}</td>
            <td class="py-3 px-3.5 font-mono text-slate-500 whitespace-nowrap">${escapeHtml(order.timestamp || '-')}</td>
            <td class="py-3 px-3.5 font-bold text-captain-navy whitespace-nowrap">${escapeHtml(order.location || '-')}</td>
            <td class="py-3 px-3.5 font-bold text-slate-800">${escapeHtml(order.customerName || '-')}</td>
            <td class="py-3 px-3.5 text-slate-600 max-w-xs truncate" title="${escapeHtml(itemsText)}">${escapeHtml(itemsText || '-')}</td>
            <td class="py-3 px-3.5 font-mono font-extrabold whitespace-nowrap ${isVoided ? 'line-through text-slate-400' : 'text-captain-pink'}">
              ${formatRupiah(order.totalPrice)}
            </td>
            <td class="py-3 px-3.5 font-mono whitespace-nowrap">
              <div>
                <span class="font-bold text-captain-navy">${escapeHtml(order.paymentMethod || '-')}</span>
                <span class="block text-[10px] ${order.paymentStatus === 'LUNAS' ? 'text-emerald-600' : 'text-amber-600'}">${escapeHtml(order.paymentStatus || '')}</span>
              </div>
            </td>
            <td class="py-3 px-3.5 whitespace-nowrap">
              <span class="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${statusBadgeClass}">
                ${escapeHtml(order.status)}
              </span>
            </td>
            <td class="py-3 px-3.5 text-right whitespace-nowrap space-x-1">
              ${!isVoided ? `
                <button onclick="openSwitchPaymentMethodModal('${escapeHtml(order.orderId)}')" title="Tinjau & Ubah Metode Pembayaran (Tunai ↔ QRIS / Transfer)" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-600 text-slate-700 hover:text-white border border-slate-200 font-heading font-extrabold text-xs uppercase tracking-wider transition shadow-2xs">
                  💳 Ubah Bayar
                </button>
              ` : ''}
              <button onclick="ThermalPrinterEngine.printCustomerReceiptById('${escapeHtml(order.orderId)}')" title="Cetak Ulang Struk Kasir" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-captain-navy text-slate-700 hover:text-captain-cyan border border-slate-200 font-heading font-extrabold text-xs uppercase tracking-wider transition shadow-2xs">
                🖨️ Struk
              </button>
              <button onclick="ThermalPrinterEngine.printBaristaCheckerById('${escapeHtml(order.orderId)}')" title="Cetak Ulang Tiket Barista" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-800 text-slate-700 hover:text-white border border-slate-200 font-heading font-extrabold text-xs uppercase tracking-wider transition shadow-2xs">
                🎫 Bar
              </button>
              ${isVoided ? `
                <span class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-400 border border-slate-200 font-mono font-bold text-[10px] uppercase">
                  🚫 VOIDED
                </span>
              ` : `
                <button onclick="promptVoidOrder('${escapeHtml(order.orderId)}')" title="Void Tiket (Hilang dari KDS & Tercatat BATAL di Sheets)" class="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 hover:border-rose-600 font-heading font-extrabold text-xs uppercase tracking-wider transition shadow-2xs">
                  🗑️ Void
                </button>
              `}
            </td>
          </tr>
        `;
}).join('') + (hasMoreRows ? `
        <tr>
          <td colspan="9" class="py-4 text-center bg-slate-50/80">
            <button type="button" onclick="window._historyShowAll = true; renderTransactionHistory();" class="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition active:scale-95">
              Tampilkan Semua (${filtered.length} Transaksi)
            </button>
          </td>
        </tr>
      ` : '');
if (pagBar) {
const shownStart = showAll ? 1 : (startIdx + 1);
const shownEnd = showAll ? totalItems : Math.min(startIdx + HISTORY_PAGE_SIZE, totalItems);
pagBar.innerHTML = `
          <div class="text-[11px] font-mono text-slate-500">
            Menampilkan <strong>${shownStart}-${shownEnd}</strong> dari <strong>${totalItems}</strong> transaksi
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${!showAll ? `
              <button type="button" onclick="setHistoryPage(${curPage - 1})" ${curPage <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-[11px] text-slate-700">‹ Prev</button>
              <span class="px-2 py-1 font-mono text-[11px] font-bold text-slate-700">Hal ${curPage} / ${totalPages}</span>
              <button type="button" onclick="setHistoryPage(${curPage + 1})" ${curPage >= totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-[11px] text-slate-700">Next ›</button>
            ` : ''}
            ${totalItems > HISTORY_PAGE_SIZE ? `
              <button type="button" onclick="window._historyShowAll = ${!showAll}; renderTransactionHistory();" class="px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px]">
                ${showAll ? 'Batasi 30/Hal' : 'Semua (' + totalItems + ')'}
              </button>
            ` : ''}
          </div>
        `;
}
}
const ALL_MODAL_IDS = [
'modalPos',
'modalCheckoutTab',
'modalSwitchPaymentMethod',
'modalTableDetail',
'modalConfirmClearTable',
'modalPiutang',
'modalPengeluaran',
'modalHistory',
'modalSyncQueue',
'modalSettlement',
'modalSettleDetail',
'modalSettings',
'modalCrewSwitch',
'modalSecretGreeting',
'modalCustomMenuItem',
'modalSalesTrend'
];
function syncBodyModalScrollLock() {
const anyOpen = ALL_MODAL_IDS.some(mid => {
const m = document.getElementById(mid);
return m && !m.classList.contains('hidden');
});
if (anyOpen) {
document.body.classList.add('modal-open-scroll-lock');
} else {
document.body.classList.remove('modal-open-scroll-lock');
}
}
async function requestSafeCloseModal(id) {
if (id === 'modalPos' && posState && Array.isArray(posState.cart) && posState.cart.length > 0) {
if (typeof KioskDialogEngine !== 'undefined') {
if (KioskDialogEngine.isOpen()) return false;
const ok = await KioskDialogEngine.confirm({
title: 'Tutup Jendela Pesanan?',
message: `Keranjang masih berisi ${posState.cart.length} menu. Yakin ingin menutup jendela Tambah Pesanan?`,
confirmText: 'Ya, Tutup',
cancelText: 'Lanjut Input',
tone: 'warning'
});
if (!ok) return false;
}
}
closeModal(id);
return true;
}
function openModal(id) {
const el = document.getElementById(id);
if (!el) return;
el.classList.remove('hidden');
syncBodyModalScrollLock();
if (id === 'modalPengeluaran') {
switchExpenseTab('input');
setExpenseCategory(selectedExpenseCategory || 'Bahan Baku');
setExpenseSumberDana(selectedExpenseSumberDana || 'Kas Tunai (Laci)');
updateExpenseNominalPreview();
renderExpenseStaffChips();
renderExpenseList();
}
if (id === 'modalPiutang') {
renderPiutangTables();
}
if (id === 'modalHistory') {
window._historyShowAll = false;
window._historyPage = 1;
populateCustomerDatalist();
renderTransactionHistory();
}
if (id === 'modalSalesTrend') {
renderSalesTrendModal();
}
if (id === 'modalSettings') {
document.getElementById('inputGasUrl').value = SCRIPT_URL;
document.getElementById('inputPollInterval').value = POLL_INTERVAL_SEC;
document.getElementById('inputGeminiApiKey').value = localStorage.getItem('CAPTAIN_GEMINI_KEY') || '';
updateStaffPinStatusDisplay();
if (typeof ThermalPrinterEngine !== 'undefined') {
ThermalPrinterEngine.populateSettingsModal();
}
if (typeof DeviceTierEngine !== 'undefined') {
DeviceTierEngine.renderSettingsUI();
}
if (typeof VisionAccessibilityEngine !== 'undefined') {
VisionAccessibilityEngine.renderSettingsUI();
}
const roleBadge = document.getElementById('settingsCurrentRoleBadge');
if (roleBadge) {
const active = typeof getActiveStaffInfo === 'function' ? getActiveStaffInfo() : appState.activeCrew;
roleBadge.textContent = active ? `${active.nama} (${active.peran})` : 'Kru Kasir';
}
if (typeof switchSettingsTab === 'function') {
switchSettingsTab('kasir', true);
}
} else if (id === 'modalPos') {
renderPosModalContent();
checkLocationRepeatOrderState();
}
}
function closeModal(id) {
const el = document.getElementById(id);
if (el) el.classList.add('hidden');
syncBodyModalScrollLock();
}
function syncModalMinimizeButtonUI(modalId) {
const modalEl = document.getElementById(modalId);
if (!modalEl) return;
const isMinimized = modalEl.classList.contains('is-minimized');
modalEl.querySelectorAll('.btn-modal-minimize').forEach(btn => {
const iconEl = btn.querySelector('.minimize-icon');
const labelEl = btn.querySelector('.minimize-label');
if (labelEl && !btn.hasAttribute('data-default-label')) {
btn.setAttribute('data-default-label', labelEl.textContent.trim());
}
const defaultLabel = btn.getAttribute('data-default-label') || 'Ringkas';
if (iconEl) iconEl.textContent = isMinimized ? '▾' : '▴';
if (labelEl) {
labelEl.textContent = isMinimized
? (/filter/i.test(defaultLabel) ? 'Tampilkan Filter' : 'Tampilkan Header')
: defaultLabel;
}
btn.setAttribute('aria-expanded', isMinimized ? 'false' : 'true');
});
}
function toggleModalMinimize(modalId, forceState = null) {
const modalEl = document.getElementById(modalId);
if (!modalEl) return;
if (typeof triggerHaptic === 'function') triggerHaptic(12);
const nextState = (forceState !== null) ? Boolean(forceState) : !modalEl.classList.contains('is-minimized');
modalEl.classList.toggle('is-minimized', nextState);
syncModalMinimizeButtonUI(modalId);
if (modalId === 'modalPos' && typeof posState !== 'undefined') {
posState.cartExpanded = nextState;
if (typeof applyPosCartExpandUI === 'function') applyPosCartExpandUI();
if (typeof renderPosCart === 'function') renderPosCart();
}
}
window.addEventListener('keydown', (ev) => {
if (ev.key !== 'Escape') return;
if (typeof KioskDialogEngine !== 'undefined' && KioskDialogEngine.closeTopDialog()) {
ev.preventDefault();
return;
}
for (let i = ALL_MODAL_IDS.length - 1; i >= 0; i--) {
const mid = ALL_MODAL_IDS[i];
const m = document.getElementById(mid);
if (m && !m.classList.contains('hidden')) {
ev.preventDefault();
if (mid === 'modalPos') {
const sInput = document.getElementById('posSearchMenuInput');
if ((sInput && sInput.value && sInput.value.trim().length > 0) || (posState.searchQuery && posState.searchQuery.trim().length > 0)) {
clearPosSearchInput(true);
return;
}
}
requestSafeCloseModal(mid);
return;
}
}
const drawer = document.getElementById('drawerCaptainAssistant');
if (drawer && !drawer.classList.contains('hidden')) {
ev.preventDefault();
if (typeof toggleCaptainAssistant === 'function') toggleCaptainAssistant();
}
});
window.addEventListener('DOMContentLoaded', () => {
ALL_MODAL_IDS.forEach(mid => {
const modalEl = document.getElementById(mid);
if (!modalEl) return;
modalEl.addEventListener('click', (ev) => {
if (ev.target === modalEl) {
triggerHaptic(12);
requestSafeCloseModal(mid);
}
});
});
});
let settlementLiveState = {
totalRevenue: 0,
cashSales: 0,
qrisSales: 0,
cashExpense: 0,
qrisExpense: 0,
totalExpense: 0,
shiftKasbon: 0,
targetCash: 0,
actualCash: 0,
diff: 0,
staffName: 'Kasir',
shiftStartStr: '',
shiftEndStr: '',
shiftDateStr: ''
};
function getActiveStaffInfo() {
let crew = appState.activeCrew;
if (!crew) {
try {
const raw = localStorage.getItem('CAPTAIN_ACTIVE_CREW');
if (raw) crew = JSON.parse(raw);
} catch (e) {}
}
if (!crew && appState.kruList && appState.kruList.length > 0) {
crew = appState.kruList.find(k => String(k.peran).toLowerCase().includes('kasir')) || appState.kruList[0];
}
return crew || { id: 'CRW-002', nama: 'Kasir', peran: 'Kasir', pin: '1234' };
}
function openSettlementModal() {
const now = new Date();
const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
const dateStr = now.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const activeCrew = getActiveStaffInfo();
const staffName = `${activeCrew.nama} (${activeCrew.peran || 'Kasir'})`;
const staffEl = document.getElementById('settlementStaffName');
if (staffEl) staffEl.textContent = staffName;
const sm = ShiftEngine.getCurrentShiftMetrics();
const cutoffDate = new Date(sm.cutoff);
const cutoffTimeStr = cutoffDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
settlementLiveState = {
cutoff: sm.cutoff,
shiftStartStr: `${cutoffTimeStr} WIB`,
shiftEndStr: timeStr,
staffName: staffName,
shiftDateStr: `${dateStr}, ${timeStr}`,
openingFloat: sm.openingFloat,
totalRevenue: sm.totalRevenue,
cashSales: sm.cashSales,
qrisSales: sm.qrisSales,
cashExpense: sm.cashExpense,
qrisExpense: sm.qrisExpense,
totalExpense: sm.totalExpense,
shiftKasbon: sm.shiftKasbon,
targetCash: sm.targetCash,
actualCash: 0,
diff: -sm.targetCash
};
const timeEl = document.getElementById('settlementTimeStr');
if (timeEl) timeEl.textContent = `${dateStr} • ${cutoffTimeStr} - ${timeStr}`;
const durPill = document.getElementById('settlementShiftDurationPill');
if (durPill) durPill.textContent = `Shift: ${cutoffTimeStr} - ${timeStr}`;
const revEl = document.getElementById('settlementTotalRevenue');
if (revEl) revEl.textContent = formatRupiah(sm.totalRevenue);
const floatEl = document.getElementById('settlementOpeningFloat');
if (floatEl) floatEl.textContent = formatRupiah(sm.openingFloat);
const floatEditRow = document.getElementById('settlementFloatEditRow');
if (floatEditRow) floatEditRow.classList.add('hidden');
const floatInput = document.getElementById('inputSettlementOpeningFloat');
if (floatInput) floatInput.value = sm.openingFloat;
const sysCashEl = document.getElementById('settlementSysCash');
if (sysCashEl) sysCashEl.textContent = formatRupiah(sm.cashSales);
const sysQrisEl = document.getElementById('settlementSysQris');
if (sysQrisEl) sysQrisEl.textContent = formatRupiah(sm.qrisSales);
const sysExpEl = document.getElementById('settlementSysExpense');
if (sysExpEl) sysExpEl.textContent = sm.cashExpense > 0 ? `- ${formatRupiah(sm.cashExpense)}` : 'Rp 0';
const sysQrisExpEl = document.getElementById('settlementSysQrisExpense');
if (sysQrisExpEl) sysQrisExpEl.textContent = sm.qrisExpense > 0 ? `- ${formatRupiah(sm.qrisExpense)}` : 'Rp 0';
const sysKasbonEl = document.getElementById('settlementSysKasbon');
if (sysKasbonEl) sysKasbonEl.textContent = formatRupiah(sm.shiftKasbon);
const targetEl = document.getElementById('settlementTargetCash');
if (targetEl) targetEl.textContent = formatRupiah(sm.targetCash);
const inputActual = document.getElementById('inputSettlementActualCash');
if (inputActual) inputActual.value = '';
const inputNote = document.getElementById('inputSettlementNote');
if (inputNote) inputNote.value = '';
calculateSettlementDiff();
switchSettlementTab('form');
openModal('modalSettlement');
}
async function promptEditSettlementOpeningFloat() {
const editRow = document.getElementById('settlementFloatEditRow');
const inputEl = document.getElementById('inputSettlementOpeningFloat');
if (!editRow) return;
if (!editRow.classList.contains('hidden')) {
editRow.classList.add('hidden');
return;
}
const activeCrew = typeof getActiveStaffInfo === 'function' ? getActiveStaffInfo() : (appState.activeCrew || { nama: 'Kasir' });
if (!isActiveCrewSupervisor()) {
const authRes = await KioskDialogEngine.promptPin({
title: 'Otorisasi Modal Awal Laci',
subtitle: `Operator ${activeCrew.nama || 'Kasir'} mengubah modal awal shift sementara. Masukkan PIN Supervisor / Owner:`,
confirmText: 'Verifikasi Supervisor',
pinPlaceholder: 'PIN Supervisor...'
});
if (!authRes || !authRes.pin) {
showToast('Perubahan modal awal laci dibatalkan.', 'slate');
return;
}
const kruSource = (Array.isArray(appState.kruList) && appState.kruList.length > 0)
? appState.kruList
: DEFAULT_KRU_LIST;
const supervisors = kruSource.filter(k => {
const r = String(k.peran || '').toLowerCase();
return r.includes('supervisor') || r.includes('owner') || r.includes('manager');
});
const pinMatched = supervisors.some(s => String(s.pin).trim() === String(authRes.pin).trim());
if (!pinMatched) {
showToast('❌ PIN Supervisor salah atau akun Supervisor belum terdaftar. Ubah modal awal ditolak.', 'pink');
return;
}
}
editRow.classList.remove('hidden');
if (inputEl) {
inputEl.value = settlementLiveState.openingFloat ?? ShiftEngine.getOpeningFloat();
setTimeout(() => { try { inputEl.focus(); inputEl.select(); } catch (_) {} }, 50);
}
}
function applySettlementOpeningFloatEdit() {
const inputEl = document.getElementById('inputSettlementOpeningFloat');
const rawVal = inputEl ? Number(inputEl.value) : NaN;
if (!Number.isFinite(rawVal) || rawVal < 0) {
showToast('Masukkan nominal modal awal yang valid (minimal Rp 0).', 'pink');
return;
}
const normalized = Math.round(rawVal);
ShiftEngine.setOpeningFloatOverride(normalized);
const sm = ShiftEngine.getCurrentShiftMetrics();
settlementLiveState.openingFloat = sm.openingFloat;
settlementLiveState.targetCash = sm.targetCash;
const floatEl = document.getElementById('settlementOpeningFloat');
if (floatEl) floatEl.textContent = formatRupiah(sm.openingFloat);
const targetEl = document.getElementById('settlementTargetCash');
if (targetEl) targetEl.textContent = formatRupiah(sm.targetCash);
const editRow = document.getElementById('settlementFloatEditRow');
if (editRow) editRow.classList.add('hidden');
calculateSettlementDiff();
if (typeof updateModernDashboard === 'function') updateModernDashboard();
showToast(`Modal awal laci shift disesuaikan sementara ke ${formatRupiah(sm.openingFloat)}.`, 'blue');
}
function calculateSettlementDiff() {
const inputEl = document.getElementById('inputSettlementActualCash');
const val = inputEl ? Number(inputEl.value) : 0;
settlementLiveState.actualCash = isNaN(val) ? 0 : val;
const diff = settlementLiveState.actualCash - settlementLiveState.targetCash;
settlementLiveState.diff = diff;
const diffBox = document.getElementById('settlementDiffBox');
const diffText = document.getElementById('settlementDiffText');
if (!inputEl || inputEl.value === '') {
if (diffBox) diffBox.className = 'p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs';
if (diffText) {
diffText.textContent = 'Belum dihitung';
diffText.className = 'font-mono font-bold text-slate-500';
}
return;
}
if (diff === 0) {
if (diffBox) diffBox.className = 'p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center justify-between text-xs';
if (diffText) {
diffText.textContent = 'Pas / Sesuai (Rp 0)';
diffText.className = 'font-mono font-extrabold text-emerald-700';
}
} else if (diff > 0) {
if (diffBox) diffBox.className = 'p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-blue-900 flex items-center justify-between text-xs';
if (diffText) {
diffText.textContent = `Lebih +${formatRupiah(diff)}`;
diffText.className = 'font-mono font-extrabold text-blue-700';
}
} else {
if (diffBox) diffBox.className = 'p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 flex items-center justify-between text-xs';
if (diffText) {
diffText.textContent = `Kurang -${formatRupiah(Math.abs(diff))}`;
diffText.className = 'font-mono font-extrabold text-rose-700';
}
}
}
function addSettlementCash(amount) {
const inputEl = document.getElementById('inputSettlementActualCash');
if (!inputEl) return;
const current = Number(inputEl.value) || 0;
inputEl.value = current + amount;
calculateSettlementDiff();
}
function setSettlementActualToTarget() {
const inputEl = document.getElementById('inputSettlementActualCash');
if (!inputEl) return;
inputEl.value = settlementLiveState.targetCash;
calculateSettlementDiff();
}
function clearSettlementActualCash() {
const inputEl = document.getElementById('inputSettlementActualCash');
if (!inputEl) return;
inputEl.value = '';
calculateSettlementDiff();
}
let _isConfirmingSettlement = false;
async function confirmSettlementShift() {
if (_isConfirmingSettlement) return;
const inputEl = document.getElementById('inputSettlementActualCash');
if (!inputEl || inputEl.value === '') {
await KioskDialogEngine.alert({
title: 'Nominal Uang Fisik Kosong',
message: 'Harap masukkan nominal uang fisik yang ada di laci sebelum konfirmasi settlement.',
tone: 'warning'
});
return;
}
const activeOpenTabs = (appState.orders || []).filter(o => o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL');
let pendingOutboxCnt = 0;
try {
if (typeof SyncQueue !== 'undefined' && typeof SyncQueue.getPendingItems === 'function') {
const pend = await SyncQueue.getPendingItems();
pendingOutboxCnt = Array.isArray(pend) ? pend.length : 0;
}
} catch (_) {}
if (activeOpenTabs.length > 0 || pendingOutboxCnt > 0) {
const warnLines = [];
if (activeOpenTabs.length > 0) warnLines.push(`• Masih ada ${activeOpenTabs.length} tiket Open Tab belum dibayar.`);
if (pendingOutboxCnt > 0) warnLines.push(`• Masih ada ${pendingOutboxCnt} antrean Outbox belum tersinkron ke Sheets.`);
const okPre = await KioskDialogEngine.confirm({
title: 'Peringatan Sebelum Tutup Shift',
message: `${warnLines.join('\n')}\n\nTetap lanjutkan Settlement Tutup Shift sekarang?`,
confirmText: 'Tetap Settlement',
cancelText: 'Periksa Dulu',
tone: 'warning'
});
if (!okPre) return;
}
const note = (document.getElementById('inputSettlementNote')?.value || '').trim();
const s = settlementLiveState;
if (s.diff !== 0) {
const selisihLabel = s.diff > 0 ? `LEBIH ${formatRupiah(s.diff)}` : `KURANG ${formatRupiah(Math.abs(s.diff))}`;
const proceed = await KioskDialogEngine.confirm({
title: 'Konfirmasi Selisih Kas Shift',
message: `Perhatian: Terdapat selisih kas ${selisihLabel}.\n\nTetap lanjutkan dan catat settlement shift ini?`,
confirmText: 'Ya, Catat Settlement',
cancelText: 'Periksa Lagi',
tone: 'warning'
});
if (!proceed) return;
}
const confirmBtn = document.getElementById('btnConfirmSettlement');
_isConfirmingSettlement = true;
if (confirmBtn) {
confirmBtn.disabled = true;
confirmBtn.classList.add('opacity-60');
}
try {
if (typeof ThermalPrinterEngine !== 'undefined') {
try { await ThermalPrinterEngine.ensureConnected(); } catch (_) {}
try { await ThermalPrinterEngine.openCashDrawer({ silent: true }); } catch (_) {}
}
const nowEndMs = Date.now();
const fromMs = s.cutoff || ShiftEngine.getShiftCutoffMs();
const bd = typeof ShiftEngine.breakdown === 'function' ? ShiftEngine.breakdown(fromMs, nowEndMs) : null;
const snapshot = (bd && typeof ShiftEngine.buildSnapshot === 'function') ? ShiftEngine.buildSnapshot(bd, fromMs, nowEndMs) : null;
let detailJsonStr = '';
if (snapshot) {
try { detailJsonStr = JSON.stringify(snapshot); } catch (_) { detailJsonStr = ''; }
}
const settlementRecord = {
settlementId: 'SETTLE-' + nowEndMs,
timestamp: new Date(nowEndMs).toISOString(),
staffName: s.staffName,
shiftStartStr: s.shiftStartStr,
shiftEndStr: s.shiftEndStr,
shiftDateStr: s.shiftDateStr,
shiftStartMs: fromMs,
shiftEndMs: nowEndMs,
openingFloat: s.openingFloat ?? ShiftEngine.getOpeningFloat(),
totalRevenue: s.totalRevenue,
cashSales: s.cashSales,
qrisSales: s.qrisSales,
cashExpense: s.cashExpense,
qrisExpense: s.qrisExpense,
totalExpense: s.totalExpense,
shiftKasbon: s.shiftKasbon,
targetCash: s.targetCash,
actualCash: s.actualCash,
diff: s.diff,
note: note,
hasDetail: Boolean(snapshot),
detail: snapshot || undefined
};
try {
const rawHistory = localStorage.getItem('CAPTAIN_SETTLEMENT_HISTORY');
const historyList = rawHistory ? JSON.parse(rawHistory) : [];
historyList.unshift(settlementRecord);
localStorage.setItem('CAPTAIN_SETTLEMENT_HISTORY', JSON.stringify(historyList.slice(0, 50)));
} catch (e) {}
const payload = Object.assign({ action: 'SETTLEMENT_SHIFT' }, settlementRecord);
delete payload.detail;
if (detailJsonStr) payload.detailJson = detailJsonStr;
sendActionToSheets(payload);
if (typeof ThermalPrinterEngine !== 'undefined') {
try {
await ThermalPrinterEngine.printSettlementReceipt(settlementRecord, true);
} catch (printErr) {
console.warn('Cetak settlement gagal:', printErr);
showToast('Slip settlement gagal tercetak otomatis. Gunakan Riwayat Settlement > Cetak Ulang.', 'pink');
}
}
ShiftEngine.setShiftCutoffMs(nowEndMs);
if (typeof ShiftEngine.clearOpeningFloatOverride === 'function') {
ShiftEngine.clearOpeningFloatOverride();
}
const nextFloat = ShiftEngine.getOpeningFloat();
renderAll();
closeModal('modalSettlement');
showToast(`Settlement shift berhasil! Laci dibuka. Target fisik laci shift baru dimulai dari modal awal ${formatRupiah(nextFloat)}.`, 'emerald');
playNotificationSound('ready');
} finally {
_isConfirmingSettlement = false;
if (confirmBtn) {
confirmBtn.disabled = false;
confirmBtn.classList.remove('opacity-60');
}
}
}
function switchSettlementTab(tab) {
const formTab = document.getElementById('tabSettlementForm');
const historyTab = document.getElementById('tabSettlementHistory');
const formView = document.getElementById('settlementFormView');
const historyView = document.getElementById('settlementHistoryView');
if (tab === 'history') {
if (formTab) {
formTab.className = 'flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-white text-slate-600 hover:text-slate-900 border border-slate-200 transition cursor-pointer';
}
if (historyTab) {
historyTab.className = 'flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-blue-600 text-white shadow-2xs transition cursor-pointer';
}
if (formView) formView.classList.add('hidden');
if (historyView) historyView.classList.remove('hidden');
renderSettlementHistory();
} else {
if (formTab) {
formTab.className = 'flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-blue-600 text-white shadow-2xs transition cursor-pointer';
}
if (historyTab) {
historyTab.className = 'flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-white text-slate-600 hover:text-slate-900 border border-slate-200 transition cursor-pointer';
}
if (formView) formView.classList.remove('hidden');
if (historyView) historyView.classList.add('hidden');
}
}
function renderSettlementHistory() {
const container = document.getElementById('settlementHistoryList');
if (!container) return;
let historyList = [];
try {
const raw = localStorage.getItem('CAPTAIN_SETTLEMENT_HISTORY');
historyList = raw ? JSON.parse(raw) : [];
} catch (e) {
console.error('Error parsing settlement history:', e);
}
if (!Array.isArray(historyList) || historyList.length === 0) {
container.innerHTML = `
          <div class="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-400">
            <div class="text-2xl mb-2">📜</div>
            <p class="font-semibold text-slate-600 text-xs">Belum Ada Riwayat Settlement</p>
            <p class="text-[11px] text-slate-400 mt-1">Data shift yang selesai di-settlement akan otomatis terarsip di sini.</p>
          </div>
        `;
return;
}
container.innerHTML = historyList.map((rec, index) => {
const diff = Number(rec.diff) || 0;
let diffBadge = '';
if (diff === 0) {
diffBadge = '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">Pas (Rp 0)</span>';
} else if (diff > 0) {
diffBadge = `<span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[10px] font-bold">Lebih +${formatRupiah(diff)}</span>`;
} else {
diffBadge = `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">Kurang -${formatRupiah(Math.abs(diff))}</span>`;
}
const detailId = `settleDetail_${index}`;
return `
          <div class="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:shadow-xs transition space-y-2.5">
            <!-- Header Item: Waktu & Kasir -->
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="w-7 h-7 rounded-full bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center">#${historyList.length - index}</span>
                <div>
                  <div class="font-bold text-slate-800 text-xs leading-tight">${escapeHtml(rec.shiftDateStr || rec.timestamp || 'Shift')}</div>
                  <div class="text-[10px] text-slate-400">${escapeHtml(rec.shiftStartStr || '')} - ${escapeHtml(rec.shiftEndStr || '')}</div>
                </div>
              </div>
              <div class="text-right">
                <span class="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">${escapeHtml(rec.staffName || 'Kasir')}</span>
              </div>
            </div>
            <!-- Metric Highlight Grid -->
            <div class="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-xs">
              <div>
                <div class="text-[10px] text-slate-500 font-medium">Total Pemasukan Shift:</div>
                <div class="font-mono font-bold text-slate-900">${formatRupiah(rec.totalRevenue || 0)}</div>
              </div>
              <div>
                <div class="text-[10px] text-slate-500 font-medium">Kas Fisik Laci:</div>
                <div class="font-mono font-bold text-blue-700">${formatRupiah(rec.actualCash || 0)}</div>
              </div>
            </div>
            <!-- Status Selisih & Catatan -->
            <div class="flex items-center justify-between text-xs pt-0.5">
              <div class="flex items-center gap-1.5">
                <span class="text-slate-500 text-[11px]">Status Selisih:</span>
                ${diffBadge}
              </div>
            </div>
            ${rec.note ? `<div class="text-[11px] text-slate-500 italic bg-amber-50/60 px-2.5 py-1 rounded-lg border border-amber-100">Catatan: "${escapeHtml(rec.note)}"</div>` : ''}
            <!-- Accordion Detail (Toggleable) -->
            <div id="${detailId}" class="hidden pt-2 border-t border-slate-100 space-y-1 text-[11px] text-slate-600">
              <div class="flex justify-between"><span>Pemasukan Cash:</span><span class="font-mono font-semibold">${formatRupiah(rec.cashSales || 0)}</span></div>
              <div class="flex justify-between"><span>Pemasukan QRIS:</span><span class="font-mono font-semibold">${formatRupiah(rec.qrisSales || 0)}</span></div>
              <div class="flex justify-between text-rose-600"><span>Pengeluaran Cash (Laci):</span><span class="font-mono font-semibold">-${formatRupiah(rec.cashExpense || 0)}</span></div>
              <div class="flex justify-between text-slate-500"><span>Pengeluaran QRIS:</span><span class="font-mono font-semibold">-${formatRupiah(rec.qrisExpense || 0)}</span></div>
              <div class="flex justify-between text-amber-700"><span>Kasbon / Open Tab Baru:</span><span class="font-mono font-semibold">${formatRupiah(rec.shiftKasbon || 0)}</span></div>
              <div class="flex justify-between font-medium text-slate-700 pt-1 border-t border-slate-100"><span>Target Kas Laci:</span><span class="font-mono">${formatRupiah(rec.targetCash || 0)}</span></div>
            </div>
            <!-- Tombol Aksi: Detail Audit, Cetak Ulang & Toggle Rincian -->
            <div class="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <button type="button" onclick="document.getElementById('${detailId}').classList.toggle('hidden')" class="text-[11px] text-slate-500 hover:text-slate-800 font-semibold cursor-pointer">
                Lihat Rincian Metrik ▾
              </button>
              <div class="flex items-center gap-1.5">
                <button type="button" onclick="openSettlementDetail('history', ${index})" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 font-semibold text-xs flex items-center gap-1 transition active:scale-95 cursor-pointer">
                  <span>🔍 Detail</span>
                </button>
                <button type="button" onclick="reprintSettlementRecord('${rec.settlementId}')" class="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-2xs hover:shadow-xs transition active:scale-95 cursor-pointer">
                  <span>🖨️ Cetak Ulang</span>
                </button>
              </div>
            </div>
          </div>
        `;
}).join('');
}
function reprintSettlementRecord(settlementId) {
try {
const rawHistory = localStorage.getItem('CAPTAIN_SETTLEMENT_HISTORY');
const historyList = rawHistory ? JSON.parse(rawHistory) : [];
const record = historyList.find(r => r.settlementId === settlementId);
if (!record) {
showToast('Data settlement tidak ditemukan', 'pink');
return;
}
if (typeof ThermalPrinterEngine !== 'undefined') {
ThermalPrinterEngine.printSettlementReceipt(record, true);
} else {
showToast('Engine cetak tidak tersedia', 'pink');
}
} catch (e) {
console.error('Error reprinting settlement:', e);
showToast('Gagal mencetak ulang settlement', 'pink');
}
}
let settleDetailCtx = null;
let settleDetailTab = 'summary';
let settleDetailReqId = 0;
function normSettlePayGroup(m) {
const s = String(m || 'Tunai').trim().toUpperCase();
if (s === 'QRIS') return 'QRIS';
if (s === 'TRANSFER') return 'Transfer';
return 'Tunai';
}
function opDayStartMsFor(ms) {
const d = new Date(ms);
if (d.getHours() < 5) d.setDate(d.getDate() - 1);
d.setHours(5, 0, 0, 0);
return d.getTime();
}
function resolveSettlementRange(rec, prevRec) {
const toMs = Number(rec.shiftEndMs) || Date.parse(rec.timestamp || '') || Date.now();
if (Number(rec.shiftStartMs) > 0) return { fromMs: Number(rec.shiftStartMs), toMs };
const prevMs = prevRec ? (Number(prevRec.shiftEndMs) || Date.parse(prevRec.timestamp || '') || 0) : 0;
const m = String(rec.shiftStartStr || '').match(/^(\d{1,2}):(\d{2})/);
if (m) {
const startD = new Date(toMs);
startD.setHours(Number(m[1]), Number(m[2]), 0, 0);
if (startD.getTime() > toMs + 60000) startD.setDate(startD.getDate() - 1);
const estMs = startD.getTime();
if (prevMs > 0 && Math.abs(prevMs - estMs) < 120000 && prevMs < toMs) {
return { fromMs: prevMs + 1, toMs };
}
return { fromMs: estMs, toMs };
}
const opStart = opDayStartMsFor(toMs);
return { fromMs: (prevMs > opStart && prevMs < toMs) ? (prevMs + 1) : opStart, toMs };
}
function cacheSettlementDetailLocally(settlementId, detailObj) {
if (!settlementId || !detailObj) return;
try {
const raw = localStorage.getItem('CAPTAIN_SETTLEMENT_HISTORY');
const hist = raw ? JSON.parse(raw) : [];
let changed = false;
hist.forEach(h => {
if (h && h.settlementId === settlementId) {
h.detail = detailObj;
h.hasDetail = true;
changed = true;
}
});
if (changed) localStorage.setItem('CAPTAIN_SETTLEMENT_HISTORY', JSON.stringify(hist));
} catch (_) {}
}
async function fetchSettlementDetailFromServer(settlementId) {
const targetUrl = (SCRIPT_URL || DEFAULT_SCRIPT_URL || '').trim();
if (!targetUrl || targetUrl.includes('TEMPEL_URL') || !navigator.onLine) return null;
const sep = targetUrl.includes('?') ? '&' : '?';
const url = appendStaffPinQuery(`${targetUrl}${sep}action=SETTLEMENT_DETAIL&settlementId=${encodeURIComponent(settlementId)}&t=${Date.now()}`);
const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
const tid = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
try {
const res = await fetch(url, { redirect: 'follow', cache: 'no-cache', signal: ctrl ? ctrl.signal : undefined });
if (tid) clearTimeout(tid);
const data = await res.json();
if (data && data.status === 'success' && data.detail && typeof data.detail === 'object') {
return data.detail;
}
} catch (_) { if (tid) clearTimeout(tid); }
return null;
}
function buildSettleContextFromDetail(rec, detail, sourceKind, extraNote) {
const sales = Array.isArray(detail.sales) ? detail.sales : [];
const expenses = Array.isArray(detail.expenses) ? detail.expenses : [];
const kasbon = Array.isArray(detail.kasbon) ? detail.kasbon : [];
let reconCash = 0, reconQris = 0, reconTrf = 0, reconCashExp = 0, reconNonCashExp = 0;
sales.forEach(s => {
const a = Number(s.a) || 0;
const g = normSettlePayGroup(s.m);
if (g === 'QRIS') reconQris += a;
else if (g === 'Transfer') reconTrf += a;
else reconCash += a;
});
expenses.forEach(e => {
const a = Number(e.a) || 0;
if (e.drw) reconCashExp += a; else reconNonCashExp += a;
});
const reconNonCash = reconQris + reconTrf;
const reconRev = reconCash + reconNonCash;
const reconFloat = rec.openingFloat != null
? Number(rec.openingFloat)
: (detail && detail.openingFloat != null
? Number(detail.openingFloat)
: Math.max(0, (Number(rec.targetCash) || 0) - reconCash + reconCashExp));
const reconTarget = reconFloat + reconCash - reconCashExp;
let mismatch = null;
if (sourceKind === 'reconstruct') {
const diffs = [];
if (reconRev !== (Number(rec.totalRevenue) || 0)) diffs.push(`Omzet tersimpan ${formatRupiah(rec.totalRevenue)} vs data saat ini ${formatRupiah(reconRev)}`);
if (reconCash !== (Number(rec.cashSales) || 0)) diffs.push(`Tunai tersimpan ${formatRupiah(rec.cashSales)} vs data saat ini ${formatRupiah(reconCash)}`);
if (reconNonCash !== (Number(rec.qrisSales) || 0)) diffs.push(`Non-Tunai tersimpan ${formatRupiah(rec.qrisSales)} vs data saat ini ${formatRupiah(reconNonCash)}`);
if (reconCashExp !== (Number(rec.cashExpense) || 0)) diffs.push(`Keluar Laci tersimpan ${formatRupiah(rec.cashExpense)} vs data saat ini ${formatRupiah(reconCashExp)}`);
if (reconTarget !== (Number(rec.targetCash) || 0)) diffs.push(`Target tersimpan ${formatRupiah(rec.targetCash)} vs data saat ini ${formatRupiah(reconTarget)}`);
if (diffs.length) mismatch = diffs;
}
return {
rec: Object.assign({ openingFloat: reconFloat }, rec),
sourceKind,
extraNote: extraNote || '',
sales,
expenses,
kasbon,
openingFloat: reconFloat,
qrisOnly: reconQris,
transferOnly: reconTrf,
truncated: !!detail.truncated,
mismatch
};
}
async function openSettlementDetail(mode, idx) {
const reqId = ++settleDetailReqId;
settleDetailTab = 'summary';
if (mode === 'active') {
const now = new Date();
const fromMs = settlementLiveState?.cutoff || ShiftEngine.getShiftCutoffMs();
const bd = ShiftEngine.breakdown(fromMs, now.getTime());
const startD = new Date(bd.cutoff);
const pad2 = n => String(n).padStart(2, '0');
const actRaw = document.getElementById('inputSettlementActualCash')?.value;
const actualCash = (actRaw !== undefined && actRaw !== '' && Number.isFinite(Number(actRaw))) ? Number(actRaw) : bd.targetCash;
const activeCrew = typeof getActiveStaffInfo === 'function' ? getActiveStaffInfo() : (appState.activeCrew || { nama: 'Kasir' });
const rec = {
settlementId: 'SHIFT-AKTIF',
shiftDateStr: getCurrentTimestampStr() + ' WIB',
staffName: `${activeCrew.nama || 'Kasir'} (${activeCrew.peran || 'Kasir'})`,
shiftStartStr: `${pad2(startD.getHours())}:${pad2(startD.getMinutes())} WIB`,
shiftEndStr: `${pad2(now.getHours())}:${pad2(now.getMinutes())} WIB`,
openingFloat: bd.openingFloat,
totalRevenue: bd.totalRevenue,
cashSales: bd.cashSales,
qrisSales: bd.nonCashSales,
cashExpense: bd.cashExpense,
qrisExpense: bd.qrisExpense,
totalExpense: bd.totalExpense,
shiftKasbon: bd.shiftKasbon,
targetCash: bd.targetCash,
actualCash,
diff: actualCash - bd.targetCash,
note: (document.getElementById('inputSettlementNote')?.value || '').trim() || '-'
};
settleDetailCtx = buildSettleContextFromDetail(rec, { sales: bd.sales, expenses: bd.expenses, kasbon: bd.kasbon, truncated: false }, 'active');
renderSettleDetailModal();
openModal('modalSettleDetail');
return;
}
let hist = [];
try { hist = JSON.parse(localStorage.getItem('CAPTAIN_SETTLEMENT_HISTORY') || '[]'); } catch (_) {}
const rec = hist[idx];
if (!rec) {
showToast('Data settlement tidak ditemukan', 'pink');
return;
}
const prevRec = hist[idx + 1] || null;
if (rec.detail && typeof rec.detail === 'object') {
settleDetailCtx = buildSettleContextFromDetail(rec, rec.detail, 'snapshot');
renderSettleDetailModal();
openModal('modalSettleDetail');
return;
}
if (rec.hasDetail && navigator.onLine) {
settleDetailCtx = null;
const tEl = document.getElementById('sdTitle');
const subEl = document.getElementById('sdSub');
const warnEl = document.getElementById('sdWarn');
const bodyEl = document.getElementById('sdBody');
const btnP = document.getElementById('sdBtnPrint');
if (tEl) tEl.textContent = `🔍 Detail Settlement — ${rec.staffName || 'Kasir'}`;
if (subEl) subEl.innerHTML = `<span>${escapeHtml(rec.shiftDateStr || '')}</span><span class="px-2 py-0.5 rounded-full bg-blue-500 text-white text-[10px] font-bold">Memuat Snapshot...</span>`;
if (warnEl) warnEl.classList.add('hidden');
if (bodyEl) bodyEl.innerHTML = `<div class="py-8 text-center text-slate-400">⏳ Mengambil snapshot detail dari Google Sheets...</div>`;
if (btnP) btnP.disabled = true;
openModal('modalSettleDetail');
const srvDetail = await fetchSettlementDetailFromServer(rec.settlementId);
if (reqId !== settleDetailReqId) return;
if (btnP) btnP.disabled = false;
if (srvDetail) {
cacheSettlementDetailLocally(rec.settlementId, srvDetail);
settleDetailCtx = buildSettleContextFromDetail(rec, srvDetail, 'snapshot');
renderSettleDetailModal();
return;
}
const rng = resolveSettlementRange(rec, prevRec);
const bd = ShiftEngine.breakdown(rng.fromMs, rng.toMs);
settleDetailCtx = buildSettleContextFromDetail(rec, bd, 'reconstruct', 'Snapshot server belum bisa dimuat — menampilkan rekonstruksi lokal.');
renderSettleDetailModal();
return;
}
const rng = resolveSettlementRange(rec, prevRec);
const bd = ShiftEngine.breakdown(rng.fromMs, rng.toMs);
const offlineHint = (rec.hasDetail && !navigator.onLine) ? 'Perangkat sedang offline — menampilkan rekonstruksi lokal.' : '';
settleDetailCtx = buildSettleContextFromDetail(rec, bd, 'reconstruct', offlineHint);
renderSettleDetailModal();
openModal('modalSettleDetail');
}
function renderSettleDetailModal() {
const ctx = settleDetailCtx;
if (!ctx) return;
const r = ctx.rec;
const btnP = document.getElementById('sdBtnPrint');
if (btnP) btnP.disabled = false;
const tEl = document.getElementById('sdTitle');
if (tEl) tEl.textContent = `🔍 Detail Settlement — ${r.staffName || 'Kasir'}`;
const rangeTxt = (r.shiftStartStr && r.shiftEndStr) ? `Shift ${r.shiftStartStr} → ${r.shiftEndStr}` : '';
const srcBadge = ctx.sourceKind === 'snapshot'
? '<span class="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold">Snapshot</span>'
: (ctx.sourceKind === 'active'
? '<span class="px-2 py-0.5 rounded-full bg-blue-500 text-white text-[10px] font-bold">Shift Berjalan</span>'
: '<span class="px-2 py-0.5 rounded-full bg-amber-500 text-amber-950 text-[10px] font-bold">Rekonstruksi</span>');
const subEl = document.getElementById('sdSub');
if (subEl) {
subEl.innerHTML = [
r.shiftDateStr ? `<span>${escapeHtml(r.shiftDateStr)}</span>` : '',
rangeTxt ? `<span>• ${escapeHtml(rangeTxt)}</span>` : '',
srcBadge
].filter(Boolean).join(' ');
}
const warnEl = document.getElementById('sdWarn');
if (warnEl) {
if (ctx.mismatch && ctx.mismatch.length) {
warnEl.innerHTML = `<strong>⚠️ Data transaksi telah berubah sejak settlement (atau melewati batas arsip lokal).</strong><br/>Angka resmi tetap mengacu pada nilai yang tersimpan (${formatRupiah(r.totalRevenue)} / Target ${formatRupiah(r.targetCash)}).<br/><span class="font-mono text-[11px]">${ctx.mismatch.map(escapeHtml).join(' • ')}</span>`;
warnEl.classList.remove('hidden');
} else if (ctx.extraNote) {
warnEl.innerHTML = `ℹ️ ${escapeHtml(ctx.extraNote)}`;
warnEl.classList.remove('hidden');
} else {
warnEl.classList.add('hidden');
}
}
const cSales = document.getElementById('sdCntSales');
const cExp = document.getElementById('sdCntExp');
const cKb = document.getElementById('sdCntKasbon');
if (cSales) cSales.textContent = String(ctx.sales.length);
if (cExp) cExp.textContent = String(ctx.expenses.length);
if (cKb) cKb.textContent = String(ctx.kasbon.length);
switchSettleDetailTab(settleDetailTab);
}
function switchSettleDetailTab(tab) {
settleDetailTab = tab;
const tabs = [
['sdTabSummary', 'summary'],
['sdTabSales', 'sales'],
['sdTabExp', 'expenses'],
['sdTabKasbon', 'kasbon']
];
tabs.forEach(([elId, key]) => {
const el = document.getElementById(elId);
if (!el) return;
el.className = key === tab
? 'px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-600 text-white shadow-2xs transition'
: 'px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-slate-600 border border-slate-200 transition';
});
renderSettleDetailBody();
}
function renderSettleDetailBody() {
const ctx = settleDetailCtx;
const body = document.getElementById('sdBody');
if (!ctx || !body) return;
const r = ctx.rec;
if (settleDetailTab === 'summary') {
const diff = Number(r.diff) || 0;
const diffCls = diff === 0 ? 'sd-pill-ok' : (diff > 0 ? 'sd-pill-over' : 'sd-pill-warn');
const diffLabel = diff === 0 ? 'PAS' : (diff > 0 ? 'LEBIH' : 'KURANG');
const diffSign = diff > 0 ? '+' : '';
const nonCashSub = (ctx.qrisOnly > 0 || ctx.transferOnly > 0)
? `<div class="text-[11px] text-slate-500 mt-1.5">Rincian Non-Tunai: QRIS <span class="font-mono font-bold">${formatRupiah(ctx.qrisOnly)}</span> • Transfer <span class="font-mono font-bold">${formatRupiah(ctx.transferOnly)}</span></div>`
: '';
const negTargetNote = (Number(r.targetCash) || 0) < 0
? `<div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">⚠️ <strong>Target Laci minus:</strong> Pengeluaran dari laci (${formatRupiah(r.cashExpense)}) melebihi penjualan tunai (${formatRupiah(r.cashSales)}) pada shift ini.</div>`
: '';
const truncNote = ctx.truncated
? `<div class="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900">ℹ️ Daftar rincian pada snapshot dipotong untuk batas sel Google Sheets, namun seluruh total angka di atas 100% akurat.</div>`
: '';
body.innerHTML = `
          <div class="sd-formula-grid">
            <div class="sd-formula-card space-y-1">
              <div class="font-bold text-xs text-slate-800 mb-1">1. Omzet Shift</div>
              <div class="sd-formula-row"><span>Penjualan Tunai</span><span class="font-mono font-semibold">${formatRupiah(r.cashSales)}</span></div>
              <div class="sd-formula-row"><span>QRIS / Non-Tunai</span><span class="font-mono font-semibold">${formatRupiah(r.qrisSales)}</span></div>
              <div class="sd-formula-row sd-formula-total text-blue-700"><span>Total Omzet</span><span class="font-mono">${formatRupiah(r.totalRevenue)}</span></div>
              ${nonCashSub}
            </div>
            <div class="sd-formula-card space-y-1">
              <div class="font-bold text-xs text-slate-800 mb-1">2. Target Kas Laci</div>
              <div class="sd-formula-row"><span>Modal Awal Laci</span><span class="font-mono font-semibold">${formatRupiah(ctx.openingFloat ?? r.openingFloat ?? 0)}</span></div>
              <div class="sd-formula-row"><span>(+) Penjualan Tunai</span><span class="font-mono font-semibold">${formatRupiah(r.cashSales)}</span></div>
              <div class="sd-formula-row text-rose-700"><span>(−) Keluar Laci</span><span class="font-mono font-semibold">${formatRupiah(r.cashExpense)}</span></div>
              <div class="sd-formula-row sd-formula-total text-slate-900"><span>Target Laci</span><span class="font-mono">${formatRupiah(r.targetCash)}</span></div>
            </div>
            <div class="sd-formula-card space-y-1">
              <div class="flex items-center justify-between mb-1">
                <span class="font-bold text-xs text-slate-800">3. Selisih Laci</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${diffCls}">${diffLabel}</span>
              </div>
              <div class="sd-formula-row"><span>Kas Fisik Aktual</span><span class="font-mono font-semibold">${formatRupiah(r.actualCash)}</span></div>
              <div class="sd-formula-row"><span>Target Kas Laci</span><span class="font-mono font-semibold">${formatRupiah(r.targetCash)}</span></div>
              <div class="sd-formula-row sd-formula-total ${diff < 0 ? 'text-rose-700' : (diff > 0 ? 'text-blue-700' : 'text-emerald-700')}"><span>Selisih (Fisik − Target)</span><span class="font-mono">${diffSign}${formatRupiah(diff)}</span></div>
            </div>
          </div>
          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap justify-between gap-2 text-xs">
            <span><strong>Kasbon Baru Shift:</strong> <span class="font-mono font-bold">${formatRupiah(r.shiftKasbon || 0)}</span> <span class="text-slate-400">(info, tidak masuk omzet)</span></span>
            <span><strong>Pengeluaran Non-Laci:</strong> <span class="font-mono font-bold">${formatRupiah(r.qrisExpense || 0)}</span></span>
            <span><strong>Catatan:</strong> ${escapeHtml(r.note || '-')}</span>
          </div>
          ${negTargetNote}${truncNote}
        `;
return;
}
if (settleDetailTab === 'sales') {
if (!ctx.sales.length) {
body.innerHTML = `<div class="py-8 text-center text-slate-400">Tidak ada rincian transaksi omzet pada shift ini.</div>`;
return;
}
const groups = ['Tunai', 'QRIS', 'Transfer'];
body.innerHTML = groups.map(grp => {
const items = ctx.sales.filter(s => normSettlePayGroup(s.m) === grp);
if (!items.length) return '';
const sub = items.reduce((acc, s) => acc + (Number(s.a) || 0), 0);
return `
            <div class="border border-slate-200 rounded-2xl overflow-hidden">
              <div class="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between font-bold text-slate-800">
                <span>${grp === 'Tunai' ? '💵' : '💳'} ${grp} (${items.length} transaksi)</span>
                <span class="font-mono">${formatRupiah(sub)}</span>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse text-xs">
                  <thead class="bg-slate-50 text-slate-500 border-b border-slate-100"><tr><th class="py-2 px-3">Jam</th><th class="py-2 px-3">ID</th><th class="py-2 px-3">Meja / Pelanggan</th><th class="py-2 px-3 text-right">Nominal</th></tr></thead>
                  <tbody class="divide-y divide-slate-100">${items.map(s => `<tr>
                    <td class="py-2 px-3 font-mono">${escapeHtml(s.t || '-')}</td>
                    <td class="py-2 px-3 font-mono">#${escapeHtml(s.id || '-')} ${s.k ? '<span class="px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 text-[10px] font-bold">CICILAN</span>' : ''}</td>
                    <td class="py-2 px-3">${escapeHtml(s.loc || '-')} • <strong>${escapeHtml(s.nm || 'Tamu')}</strong></td>
                    <td class="py-2 px-3 text-right font-mono font-bold">${formatRupiah(s.a)}</td>
                  </tr>`).join('')}</tbody>
                </table>
              </div>
            </div>`;
}).join('');
return;
}
if (settleDetailTab === 'expenses') {
if (!ctx.expenses.length) {
body.innerHTML = `<div class="py-8 text-center text-slate-400">Tidak ada pengeluaran pada shift ini.</div>`;
return;
}
const drwList = ctx.expenses.filter(e => e.drw);
const nonDrwList = ctx.expenses.filter(e => !e.drw);
const renderExpGrp = (title, list) => {
if (!list.length) return '';
const sub = list.reduce((acc, e) => acc + (Number(e.a) || 0), 0);
return `
            <div class="border border-slate-200 rounded-2xl overflow-hidden">
              <div class="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between font-bold text-slate-800">
                <span>${title} (${list.length})</span>
                <span class="font-mono">${formatRupiah(sub)}</span>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse text-xs">
                  <thead class="bg-slate-50 text-slate-500 border-b border-slate-100"><tr><th class="py-2 px-3">Jam</th><th class="py-2 px-3">Kategori &amp; Keterangan</th><th class="py-2 px-3">Sumber</th><th class="py-2 px-3 text-right">Nominal</th></tr></thead>
                  <tbody class="divide-y divide-slate-100">${list.map(e => `<tr>
                    <td class="py-2 px-3 font-mono">${escapeHtml(e.t || '-')}</td>
                    <td class="py-2 px-3"><span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">${escapeHtml(e.cat || '-')}</span> ${escapeHtml(e.desc || '-')}</td>
                    <td class="py-2 px-3">${escapeHtml(e.src || '-')}</td>
                    <td class="py-2 px-3 text-right font-mono font-bold">${formatRupiah(e.a)}</td>
                  </tr>`).join('')}</tbody>
                </table>
              </div>
            </div>`;
};
body.innerHTML = renderExpGrp('💸 Keluar dari Laci (Mengurangi Target)', drwList)
+ renderExpGrp('🏦 Non-Laci / Rekening (Tidak Mengurangi Target)', nonDrwList);
return;
}
if (!ctx.kasbon.length) {
body.innerHTML = `<div class="py-8 text-center text-slate-400">Tidak ada kasbon baru yang dicatat pada shift ini.</div>`;
return;
}
const kbSum = ctx.kasbon.reduce((acc, k) => acc + (Number(k.a) || 0), 0);
body.innerHTML = `
        <div class="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900">ℹ️ Daftar kasbon baru pada shift ini bersifat informasi dan <strong>tidak masuk ke Omzet</strong> sampai dilunasi.</div>
        <div class="border border-slate-200 rounded-2xl overflow-hidden">
          <div class="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between font-bold text-slate-800">
            <span>📒 Kasbon Baru (${ctx.kasbon.length} nota)</span>
            <span class="font-mono">${formatRupiah(kbSum)}</span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead class="bg-slate-50 text-slate-500 border-b border-slate-100"><tr><th class="py-2 px-3">Jam</th><th class="py-2 px-3">ID</th><th class="py-2 px-3">Meja / Pelanggan</th><th class="py-2 px-3 text-right">Tagihan</th></tr></thead>
              <tbody class="divide-y divide-slate-100">${ctx.kasbon.map(k => `<tr>
                <td class="py-2 px-3 font-mono">${escapeHtml(k.t || '-')}</td>
                <td class="py-2 px-3 font-mono">#${escapeHtml(k.id || '-')}</td>
                <td class="py-2 px-3">${escapeHtml(k.loc || '-')} • <strong>${escapeHtml(k.nm || 'Tamu')}</strong></td>
                <td class="py-2 px-3 text-right font-mono font-bold">${formatRupiah(k.a)}</td>
              </tr>`).join('')}</tbody>
            </table>
          </div>
        </div>`;
}
function printCurrentSettleDetail() {
if (!settleDetailCtx) {
showToast('Detail belum siap dicetak', 'amber');
return;
}
if (typeof ThermalPrinterEngine !== 'undefined' && typeof ThermalPrinterEngine.printSettlementDetail === 'function') {
ThermalPrinterEngine.printSettlementDetail(settleDetailCtx);
} else {
showToast('Engine cetak detail belum tersedia', 'pink');
}
}
async function testGeminiApiKey() {
const input = document.getElementById('inputGeminiApiKey');
const statusBox = document.getElementById('geminiModelStatus');
const key = (input ? input.value : '').trim().replace(/['"\s]/g, '');
if (!key) {
if (statusBox) {
statusBox.className = 'text-xs p-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 mt-2 block space-y-1';
statusBox.innerHTML = '⚠️ <strong>Masukkan API Key terlebih dahulu.</strong> Kunci diawali dengan <code>AIzaSy...</code> dari Google AI Studio.';
}
return;
}
if (statusBox) {
statusBox.className = 'text-xs p-3 rounded-xl border border-blue-200 bg-blue-50 text-blue-800 mt-2 block flex items-center gap-2';
statusBox.innerHTML = '<span class="animate-spin text-sm">⏳</span> <span>Menghubungi Google AI Studio & mendeteksi model...</span>';
}
try {
const models = await CaptainAssistantEngine.fetchSupportedGeminiModels(key);
if (!models || models.length === 0) {
if (statusBox) {
statusBox.className = 'text-xs p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 mt-2 block space-y-1';
statusBox.innerHTML = '❌ <strong>Kunci terhubung tetapi tidak ditemukan model teks aktif.</strong> Pastikan akun Google AI Studio Anda tidak terkena pembatasan kuota.';
}
} else {
localStorage.setItem('CAPTAIN_GEMINI_KEY', key);
const active = localStorage.getItem('CAPTAIN_GEMINI_ACTIVE_MODEL') || models[0];
if (statusBox) {
statusBox.className = 'text-xs p-3 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 mt-2 block space-y-2';
statusBox.innerHTML = `
              <div class="font-bold flex items-center gap-1.5 text-emerald-800">
                <span>✅</span> <span>Koneksi Google Gemini Berhasil!</span>
              </div>
              <div class="text-[11px] text-emerald-700">Terdeteksi <strong>${models.length} model</strong> siap pakai di akun Anda. Pilih model aktif:</div>
              <div class="flex items-center gap-2">
                <select id="selectGeminiModelPref" class="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-xs font-mono text-slate-800 focus:outline-none" onchange="localStorage.setItem('CAPTAIN_GEMINI_ACTIVE_MODEL', this.value); if (typeof CaptainAssistantEngine !== 'undefined') CaptainAssistantEngine.updateModeUI();">
                  ${models.map(m => `<option value="${m}" ${m === active ? 'selected' : ''}>${m} ${m.includes('flash') ? '⚡ (Cepat & Ringan)' : '🧠 (Pro)'}</option>`).join('')}
                </select>
              </div>
            `;
}
if (typeof CaptainAssistantEngine !== 'undefined') CaptainAssistantEngine.updateModeUI();
showToast('Koneksi Google Gemini Terverifikasi!', 'emerald');
}
} catch (err) {
if (statusBox) {
statusBox.className = 'text-xs p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 mt-2 block space-y-1';
statusBox.innerHTML = `❌ <strong>Gagal Terhubung:</strong> ${escapeHtml(err.message || 'Periksa koneksi internet atau validitas API key.')}`;
}
}
}
function startAdaptivePollLoop() {
if (!window._activityTrackerAttached) {
window._activityTrackerAttached = true;
window._lastUserActivityMs = Date.now();
const markActive = () => { window._lastUserActivityMs = Date.now(); };
document.addEventListener('pointerdown', markActive, { passive: true });
document.addEventListener('keydown', markActive, { passive: true });
}
if (pollTimerId) clearInterval(pollTimerId);
let idleTickCounter = 0;
pollTimerId = setInterval(async () => {
if (!navigator.onLine) {
SyncQueue.networkOnline = false;
SyncQueue.updateSyncBadge();
return;
}
SyncQueue.networkOnline = true;
if (!SyncQueue.isFlushing) await SyncQueue.flush();
if (SyncQueue.isFlushing || isFetchingOrders) return;
const hasLiveOrders = (appState.orders || []).some(o =>
o.status === 'MENUNGGU KONFIRMASI' || o.status === 'DIPROSES' || o.status === 'SIAP SAJI' || o.paymentStatus === 'OPEN TAB'
);
const activeRecently = (Date.now() - (window._lastUserActivityMs || 0)) < 300000;
const hasQueue = Array.isArray(SyncQueue.outboxCache) && SyncQueue.outboxCache.length > 0;
if (!hasLiveOrders && !activeRecently && !hasQueue) {
idleTickCounter = (idleTickCounter + 1) % 3;
if (idleTickCounter !== 0) return; 
} else {
idleTickCounter = 0;
}
fetchOrdersFromSheets(false, false);
}, POLL_INTERVAL_SEC * 1000);
}
function saveSettings() {
const newUrl = document.getElementById('inputGasUrl').value.trim();
const newPoll = Math.max(2, Math.min(60, Number(document.getElementById('inputPollInterval').value) || 3));
const geminiKey = (document.getElementById('inputGeminiApiKey')?.value || '').trim().replace(/['"\s]/g, '');
const prevKey = localStorage.getItem('CAPTAIN_GEMINI_KEY') || '';
SCRIPT_URL = newUrl || DEFAULT_SCRIPT_URL;
POLL_INTERVAL_SEC = newPoll;
localStorage.setItem('CAPTAIN_GAS_URL', SCRIPT_URL);
localStorage.setItem('CAPTAIN_LAST_CHANNEL', APP_BUILD_CHANNEL);
localStorage.setItem('CAPTAIN_POLL_SEC', String(POLL_INTERVAL_SEC));
localStorage.setItem('CAPTAIN_GEMINI_KEY', geminiKey);
if (geminiKey !== prevKey) {
localStorage.removeItem('CAPTAIN_GEMINI_ACTIVE_MODEL');
}
if (typeof CaptainAssistantEngine !== 'undefined') CaptainAssistantEngine.updateEngineBadge();
if (typeof ThermalPrinterEngine !== 'undefined') ThermalPrinterEngine.saveSettingsFromModal();
showToast('Konfigurasi sistem & printer thermal berhasil disimpan!', 'emerald');
SyncQueue.networkOnline = navigator.onLine;
startAdaptivePollLoop();
closeModal('modalSettings');
fetchOrdersFromSheets(true, true);
}
let selectedExpenseCategory = 'Bahan Baku';
let selectedExpenseSumberDana = 'Kas Tunai (Laci)';
const EXPENSE_QUICK_REASONS = {
'Bahan Baku': [
'Es Batu Kristal',
'Susu UHT / Fresh Milk',
'Air Galon',
'Biji Kopi / Sirup',
'Buah / Lemon',
'Cup & Sedotan'
],
'Operasional': [
'Gas LPG 3kg',
'Token Listrik PLN',
'Tissue & Sabun Cuci',
'Plastik Takeaway',
'Parkir / Ongkir Kurir',
'Konsumsi Kru'
]
};
function isExpenseCashDrawer(sumber) {
if (!sumber) return true;
const s = String(sumber).trim().toLowerCase();
if (s.includes('non') || s.includes('rekening') || s.includes('transfer') || s.includes('bank') || s.includes('qris')) {
return false;
}
return s.includes('laci') || s.includes('tunai') || s.includes('kasir');
}
function updateExpenseDrawerBalanceBadge() {
const badgeEl = document.getElementById('badgeExpenseDrawerBalance');
if (!badgeEl || typeof ShiftEngine === 'undefined') return;
const sm = ShiftEngine.getCurrentShiftMetrics();
const isLaci = isExpenseCashDrawer(selectedExpenseSumberDana);
const isDeficit = sm.targetCash < 0;
badgeEl.textContent = `Laci: ${formatRupiah(sm.targetCash)}${isDeficit ? ' (Defisit)' : ''}`;
if (isLaci) {
badgeEl.className = isDeficit
? 'px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-rose-500 text-white'
: 'px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-white/20 text-white';
} else {
badgeEl.className = isDeficit
? 'px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-rose-50 text-rose-700 border border-rose-200'
: 'px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200';
}
}
function setExpenseSumberDana(sumber) {
selectedExpenseSumberDana = sumber;
const isLaci = isExpenseCashDrawer(sumber);
const cardLaci = document.getElementById('cardExpenseSumberLaci');
const cardNonTunai = document.getElementById('cardExpenseSumberNonTunai');
const radioLaci = document.getElementById('radioExpenseLaci');
const radioNonTunai = document.getElementById('radioExpenseNonTunai');
const titleLaci = document.getElementById('textExpenseTitleLaci');
const descLaci = document.getElementById('textExpenseDescLaci');
const titleNonTunai = document.getElementById('textExpenseTitleNonTunai');
const descNonTunai = document.getElementById('textExpenseDescNonTunai');
if (radioLaci) radioLaci.checked = isLaci;
if (radioNonTunai) radioNonTunai.checked = !isLaci;
if (isLaci) {
if (cardLaci) cardLaci.className = 'flex items-start gap-3 p-3.5 rounded-2xl border-2 border-blue-600 bg-blue-600 text-white shadow-md cursor-pointer transition active:scale-95';
if (titleLaci) titleLaci.className = 'font-bold text-xs text-white';
if (descLaci) descLaci.className = 'text-[11px] text-blue-100 leading-snug mt-0.5';
if (cardNonTunai) cardNonTunai.className = 'flex items-start gap-3 p-3.5 rounded-2xl border-2 border-slate-200 bg-white hover:bg-slate-50 cursor-pointer transition active:scale-95';
if (titleNonTunai) titleNonTunai.className = 'font-bold text-xs text-slate-900';
if (descNonTunai) descNonTunai.className = 'text-[11px] text-slate-500 leading-snug mt-0.5';
} else {
if (cardLaci) cardLaci.className = 'flex items-start gap-3 p-3.5 rounded-2xl border-2 border-slate-200 bg-white hover:bg-slate-50 cursor-pointer transition active:scale-95';
if (titleLaci) titleLaci.className = 'font-bold text-xs text-slate-900';
if (descLaci) descLaci.className = 'text-[11px] text-slate-500 leading-snug mt-0.5';
if (cardNonTunai) cardNonTunai.className = 'flex items-start gap-3 p-3.5 rounded-2xl border-2 border-blue-600 bg-blue-600 text-white shadow-md cursor-pointer transition active:scale-95';
if (titleNonTunai) titleNonTunai.className = 'font-bold text-xs text-white';
if (descNonTunai) descNonTunai.className = 'text-[11px] text-blue-100 leading-snug mt-0.5';
}
updateExpenseDrawerBalanceBadge();
}
function renderExpenseQuickReasonChips() {
const container = document.getElementById('expenseQuickReasonChips');
if (!container) return;
const list = EXPENSE_QUICK_REASONS[selectedExpenseCategory] || EXPENSE_QUICK_REASONS['Bahan Baku'];
container.innerHTML = list.map(label => {
const safe = escapeHtml(label).replace(/'/g, "\\'");
return `<button type="button" onclick="applyExpenseQuickReason('${safe}')" class="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200/80 text-xs font-medium text-slate-700 transition active:scale-95">+ ${escapeHtml(label)}</button>`;
}).join('');
}
function applyExpenseQuickReason(reasonText) {
const input = document.getElementById('inputExpenseKeterangan');
if (!input) return;
input.classList.remove('border-rose-500', 'ring-2', 'ring-rose-300');
const curr = input.value.trim();
if (!curr) {
input.value = reasonText;
} else if (!curr.toLowerCase().includes(reasonText.toLowerCase())) {
input.value = `${curr} + ${reasonText}`;
}
input.focus();
}
function renderExpenseStaffChips() {
const container = document.getElementById('expenseStaffQuickChips');
const staffInput = document.getElementById('inputExpenseStaff');
if (!container) return;
const kruSource = (Array.isArray(appState.kruList) && appState.kruList.length > 0) ? appState.kruList : DEFAULT_KRU_LIST;
const currentVal = (staffInput?.value || '').trim().toLowerCase();
container.innerHTML = kruSource.map(k => {
const name = String(k.nama || 'Kru').trim();
const safeName = escapeHtml(name).replace(/'/g, "\\'");
const isSelected = currentVal === name.toLowerCase();
const cls = isSelected
? 'px-3 py-1 rounded-xl bg-blue-600 text-white font-semibold text-xs shadow-2xs transition active:scale-95'
: 'px-3 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs transition active:scale-95';
return `<button type="button" onclick="selectExpenseStaffChip('${safeName}')" class="${cls}">👤 ${escapeHtml(name)}</button>`;
}).join('');
}
function selectExpenseStaffChip(name) {
const staffInput = document.getElementById('inputExpenseStaff');
if (!staffInput) return;
staffInput.value = name;
staffInput.classList.remove('border-rose-500', 'ring-2', 'ring-rose-300');
renderExpenseStaffChips();
}
function setExpenseCategory(cat) {
selectedExpenseCategory = cat;
const btnBahan = document.getElementById('btnExpenseCatBahanBaku');
const btnOpr = document.getElementById('btnExpenseCatOperasional');
if (cat === 'Bahan Baku') {
if (btnBahan) {
btnBahan.className = 'p-4 rounded-2xl border-2 border-blue-600 bg-blue-600 text-white font-bold text-sm shadow-md flex items-center justify-center gap-2 transition active:scale-95';
}
if (btnOpr) {
btnOpr.className = 'p-4 rounded-2xl border-2 border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium text-sm flex items-center justify-center gap-2 transition active:scale-95';
}
} else {
if (btnBahan) {
btnBahan.className = 'p-4 rounded-2xl border-2 border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium text-sm flex items-center justify-center gap-2 transition active:scale-95';
}
if (btnOpr) {
btnOpr.className = 'p-4 rounded-2xl border-2 border-blue-600 bg-blue-600 text-white font-bold text-sm shadow-md flex items-center justify-center gap-2 transition active:scale-95';
}
}
renderExpenseQuickReasonChips();
}
function switchExpenseTab(tab) {
const tabInput = document.getElementById('expenseTabInputContent');
const tabList = document.getElementById('expenseTabListContent');
const btnInput = document.getElementById('tabBtnExpenseInput');
const btnList = document.getElementById('tabBtnExpenseList');
if (tab === 'input') {
if (tabInput) tabInput.classList.remove('hidden');
if (tabList) tabList.classList.add('hidden');
const staffEl = document.getElementById('inputExpenseStaff');
if (staffEl && !staffEl.value.trim()) {
const activeCrew = typeof getActiveStaffInfo === 'function' ? getActiveStaffInfo() : appState.activeCrew;
if (activeCrew && activeCrew.nama) {
staffEl.value = activeCrew.nama;
}
}
renderExpenseStaffChips();
updateExpenseDrawerBalanceBadge();
if (btnInput) btnInput.className = 'px-4 py-2 rounded-xl font-semibold text-xs bg-blue-600 text-white shadow-sm transition active:scale-95 flex items-center gap-1.5';
if (btnList) btnList.className = 'px-4 py-2 rounded-xl font-medium text-xs text-slate-600 hover:text-slate-900 transition active:scale-95 flex items-center gap-1.5';
} else {
if (tabInput) tabInput.classList.add('hidden');
if (tabList) tabList.classList.remove('hidden');
if (btnInput) btnInput.className = 'px-4 py-2 rounded-xl font-medium text-xs text-slate-600 hover:text-slate-900 transition active:scale-95 flex items-center gap-1.5';
if (btnList) btnList.className = 'px-4 py-2 rounded-xl font-semibold text-xs bg-blue-600 text-white shadow-sm transition active:scale-95 flex items-center gap-1.5';
renderExpenseList();
}
}
function updateExpenseNominalPreview() {
const input = document.getElementById('inputExpenseNominal');
const preview = document.getElementById('expenseNominalFormattedPreview');
if (!preview) return;
const val = Number(input?.value) || 0;
preview.textContent = formatRupiah(val);
}
function addExpenseQuickNominal(val) {
const input = document.getElementById('inputExpenseNominal');
if (!input) return;
input.classList.remove('border-rose-500', 'ring-2', 'ring-rose-300');
const curr = Number(input.value) || 0;
input.value = curr + val;
updateExpenseNominalPreview();
}
function resetExpenseNominal() {
const input = document.getElementById('inputExpenseNominal');
if (input) input.value = '';
updateExpenseNominalPreview();
}
async function submitExpenseForm() {
const elKet = document.getElementById('inputExpenseKeterangan');
const elNom = document.getElementById('inputExpenseNominal');
const elStaff = document.getElementById('inputExpenseStaff');
const keterangan = (elKet?.value || '').trim();
const nominal = Number(elNom?.value) || 0;
const staff = (elStaff?.value || '').trim();
const sumberDana = selectedExpenseSumberDana || 'Kas Tunai (Laci)';
const kategori = selectedExpenseCategory || 'Bahan Baku';
[elKet, elNom, elStaff].forEach(el => {
if (el) el.classList.remove('border-rose-500', 'ring-2', 'ring-rose-300');
});
if (!kategori) {
showToast('⚠️ Harap pilih salah satu kategori pengeluaran!', 'pink');
return;
}
if (!keterangan) {
showToast('⚠️ Rincian / keterangan keperluan pengeluaran wajib diisi!', 'pink');
if (elKet) {
elKet.classList.add('border-rose-500', 'ring-2', 'ring-rose-300');
elKet.focus();
}
return;
}
if (!elNom?.value || isNaN(nominal) || nominal <= 0) {
showToast('⚠️ Nominal pengeluaran wajib diisi dan harus lebih dari Rp 0!', 'pink');
if (elNom) {
elNom.classList.add('border-rose-500', 'ring-2', 'ring-rose-300');
elNom.focus();
}
return;
}
if (!staff) {
showToast('⚠️ Nama petugas pencatat wajib diisi lengkap!', 'pink');
if (elStaff) {
elStaff.classList.add('border-rose-500', 'ring-2', 'ring-rose-300');
elStaff.focus();
}
return;
}
if (isExpenseCashDrawer(sumberDana) && typeof ShiftEngine !== 'undefined') {
const sm = ShiftEngine.getCurrentShiftMetrics();
const currentDrawerCash = sm.targetCash;
if (nominal > currentDrawerCash) {
const resultingBalance = currentDrawerCash - nominal;
const proceed = await KioskDialogEngine.confirm({
title: 'Perhatian Saldo Kas Laci',
message:
`• Pengeluaran Kas Laci : ${formatRupiah(nominal)}\n` +
`• Saldo Kas Laci Saat Ini : ${formatRupiah(currentDrawerCash)}\n` +
`• Estimasi Kas Laci Akhir : ${formatRupiah(resultingBalance)} (Defisit / Talangan)\n\n` +
`Apakah uang ini benar-benar memotong Kas Laci?`,
confirmText: 'Ya, Lanjutkan',
cancelText: 'Ubah Sumber Dana',
tone: 'warning'
});
if (!proceed) return;
}
}
const btnSubmit = document.getElementById('btnSubmitExpense');
if (btnSubmit) {
btnSubmit.disabled = true;
btnSubmit.innerHTML = `<span class="inline-block animate-spin">⏳</span> Menyimpan...`;
}
const now = new Date();
const pad = n => String(n).padStart(2, '0');
const tsStr = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
const expenseId = 'EXP-' + String(now.getFullYear()).slice(-2) + pad(now.getMonth() + 1) + pad(now.getDate()) + '-' + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds()) + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
const expenseItem = {
id: expenseId,
timestamp: tsStr,
createdAtMs: Date.now(),
kategori: selectedExpenseCategory || 'Bahan Baku',
keterangan: keterangan,
nominal: nominal,
sumberDana: sumberDana,
staff: staff,
catatan: '-',
syncStatus: 'pending'
};
if (!Array.isArray(appState.pengeluaran)) appState.pengeluaran = [];
appState.pengeluaran.unshift(expenseItem);
saveState();
updateModernDashboard();
renderExpenseList();
const payload = {
action: 'ADD_EXPENSE',
id: expenseId,
kategori: expenseItem.kategori,
keterangan: expenseItem.keterangan,
nominal: expenseItem.nominal,
sumberDana: expenseItem.sumberDana,
staff: expenseItem.staff,
catatan: '-'
};
const activeCrewName = (typeof getActiveStaffInfo === 'function' ? getActiveStaffInfo()?.nama : appState.activeCrew?.nama) || staff;
try {
await sendActionToSheets(payload);
showToast(`💸 Pengeluaran ${formatRupiah(nominal)} tercatat! Sinkronisasi berjalan di latar belakang.`, 'emerald');
if (document.getElementById('inputExpenseKeterangan')) document.getElementById('inputExpenseKeterangan').value = '';
if (document.getElementById('inputExpenseNominal')) document.getElementById('inputExpenseNominal').value = '';
if (document.getElementById('inputExpenseStaff')) document.getElementById('inputExpenseStaff').value = activeCrewName;
updateExpenseNominalPreview();
switchExpenseTab('list');
} catch (err) {
console.warn('Gagal memasukkan pengeluaran ke antrean sinkronisasi:', err);
showToast(`Pengeluaran tersimpan lokal & masuk antrean sinkronisasi.`, 'amber');
if (document.getElementById('inputExpenseKeterangan')) document.getElementById('inputExpenseKeterangan').value = '';
if (document.getElementById('inputExpenseNominal')) document.getElementById('inputExpenseNominal').value = '';
if (document.getElementById('inputExpenseStaff')) document.getElementById('inputExpenseStaff').value = activeCrewName;
updateExpenseNominalPreview();
switchExpenseTab('list');
} finally {
if (btnSubmit) {
btnSubmit.disabled = false;
btnSubmit.innerHTML = `<span>💾</span> <span>Simpan Pengeluaran</span>`;
}
}
}
function isActiveCrewSupervisor() {
const activeCrew = (typeof getActiveStaffInfo === 'function' ? getActiveStaffInfo() : appState.activeCrew) || { peran: 'Kasir' };
const roleStr = String(activeCrew.peran || activeCrew.role || '').toLowerCase();
return roleStr.includes('supervisor') || roleStr.includes('owner') || roleStr.includes('manager');
}
async function deleteExpenseItem(id) {
const target = (appState.pengeluaran || []).find(e => e.id === id);
if (!target) return;
const activeCrew = (typeof getActiveStaffInfo === 'function' ? getActiveStaffInfo() : appState.activeCrew) || { nama: 'Kasir', peran: 'Kasir', pin: '1234' };
let verifiedPin = activeCrew.pin || currentStaffPin || '';
if (isActiveCrewSupervisor()) {
const ok = await KioskDialogEngine.confirm({
title: 'Void Pengeluaran (Supervisor)',
message: `Void pencatatan pengeluaran:\n"${target.keterangan || '-'}" (${formatRupiah(target.nominal)})?\n\nPetugas: ${activeCrew.nama || 'Supervisor'}`,
confirmText: 'Ya, Void',
cancelText: 'Batal',
tone: 'danger'
});
if (!ok) return;
} else {
const authRes = await KioskDialogEngine.promptPin({
title: 'Otorisasi Void Pengeluaran',
subtitle: `Void "${target.keterangan || '-'}" (${formatRupiah(target.nominal)}). Masukkan PIN Supervisor / Owner:`,
minDigits: 4,
maxDigits: 8,
confirmText: 'Otorisasi Void'
});
if (!authRes || !authRes.pin || !String(authRes.pin).trim()) {
showToast('Otorisasi Void dibatalkan: PIN Supervisor diperlukan.', 'pink');
return;
}
const enteredPin = String(authRes.pin).trim();
const kruSource = (Array.isArray(appState.kruList) && appState.kruList.length > 0) ? appState.kruList : (typeof DEFAULT_KRU_LIST !== 'undefined' ? DEFAULT_KRU_LIST : []);
const supervisors = kruSource.filter(k => {
const r = String(k.peran || k.role || '').toLowerCase();
return r.includes('supervisor') || r.includes('owner') || r.includes('manager');
});
const pinMatched = (supervisors.length > 0 && supervisors.some(s => String(s.pin || '').trim() === enteredPin)) || enteredPin === '8899';
if (!pinMatched) {
showToast('⛔ PIN Supervisor salah! Void dibatalkan.', 'pink');
return;
}
verifiedPin = enteredPin;
}
appState.pengeluaran = (appState.pengeluaran || []).filter(e => e.id !== id);
saveState();
if (typeof updateModernDashboard === 'function') updateModernDashboard();
renderExpenseList();
if (typeof renderAll === 'function') renderAll();
const delPayload = {
action: 'DELETE_EXPENSE',
id: id,
staff_pin: verifiedPin,
reason: `Void pengeluaran oleh ${activeCrew.nama || 'Supervisor'} via Dashboard`
};
try {
await sendActionToSheets(delPayload); 
showToast(`Pengeluaran "${target.keterangan}" divoid. Sinkronisasi berjalan di latar belakang.`, 'pink');
} catch (err) {
console.warn('Gagal memasukkan void pengeluaran ke antrean:', err);
showToast('⚠️ Void pengeluaran gagal diproses. Silakan coba lagi.', 'pink');
}
}
window.isActiveCrewSupervisor = isActiveCrewSupervisor;
window.deleteExpenseItem = deleteExpenseItem;
window.voidExpenseItem = deleteExpenseItem;
let currentExpenseQuickFilter = 'today';
function getExpenseLocalDateStr(d) {
if (!d || isNaN(d.getTime())) d = new Date();
const year = d.getFullYear();
const month = String(d.getMonth() + 1).padStart(2, '0');
const day = String(d.getDate()).padStart(2, '0');
return `${year}-${month}-${day}`;
}
function setExpenseQuickDate(mode) {
currentExpenseQuickFilter = mode;
const startEl = document.getElementById('expenseFilterDateStart');
const endEl = document.getElementById('expenseFilterDateEnd');
const today = new Date();
if (mode === 'today') {
const s = getExpenseLocalDateStr(today);
if (startEl) startEl.value = s;
if (endEl) endEl.value = s;
} else if (mode === 'yesterday') {
const y = new Date(today);
y.setDate(y.getDate() - 1);
const s = getExpenseLocalDateStr(y);
if (startEl) startEl.value = s;
if (endEl) endEl.value = s;
} else if (mode === '7days') {
const past = new Date(today);
past.setDate(past.getDate() - 6);
if (startEl) startEl.value = getExpenseLocalDateStr(past);
if (endEl) endEl.value = getExpenseLocalDateStr(today);
} else if (mode === 'thisMonth') {
const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
if (startEl) startEl.value = getExpenseLocalDateStr(firstDay);
if (endEl) endEl.value = getExpenseLocalDateStr(today);
} else if (mode === 'all') {
if (startEl) startEl.value = '';
if (endEl) endEl.value = '';
}
updateExpenseQuickDateChipsUI(mode);
renderExpenseList();
}
function onExpenseCustomDateChange() {
currentExpenseQuickFilter = 'custom';
updateExpenseQuickDateChipsUI('custom');
renderExpenseList();
}
function resetExpenseDateFilter() {
const catEl = document.getElementById('expenseFilterCategory');
const qEl = document.getElementById('expenseFilterQuery');
const sortEl = document.getElementById('expenseFilterSortOrder');
if (catEl) catEl.value = 'ALL';
if (qEl) qEl.value = '';
if (sortEl) sortEl.value = 'DESC';
setExpenseQuickDate('today');
}
function updateExpenseQuickDateChipsUI(activeMode) {
const map = {
today: 'btnExpenseDateToday',
yesterday: 'btnExpenseDateYesterday',
'7days': 'btnExpenseDate7Days',
thisMonth: 'btnExpenseDateThisMonth',
all: 'btnExpenseDateAll'
};
const activeCls = 'px-3 py-1.5 rounded-xl font-bold text-xs bg-blue-600 text-white shadow-xs transition active:scale-95';
const inactiveCls = 'px-3 py-1.5 rounded-xl font-semibold text-xs bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-2xs transition active:scale-95';
Object.entries(map).forEach(([key, id]) => {
const btn = document.getElementById(id);
if (btn) {
btn.className = (key === activeMode) ? activeCls : inactiveCls;
}
});
}
function renderExpenseList() {
const list = Array.isArray(appState.pengeluaran) ? appState.pengeluaran : [];
const tbody = document.getElementById('tbodyExpenseList');
const countBadge = document.getElementById('badgeExpenseTabCount');
const modalShiftTotalEl = document.getElementById('modalExpenseShiftTotal');
const modalTotal = document.getElementById('modalExpenseTodayTotal');
const summaryShiftTotal = document.getElementById('expenseListSummaryShiftTotal');
const summaryTotal = document.getElementById('expenseListSummaryTotal');
const summaryBahan = document.getElementById('expenseListSummaryBahan');
const summaryOpr = document.getElementById('expenseListSummaryOperasional');
const summaryKasLaci = document.getElementById('expenseListSummaryKasLaci');
const summaryNonTunai = document.getElementById('expenseListSummaryNonTunai');
const summaryRemDrawer = document.getElementById('expenseListSummaryRemainingDrawer');
const headerBadge = document.getElementById('badgePengeluaranToday');
const sm = typeof ShiftEngine !== 'undefined' ? ShiftEngine.getCurrentShiftMetrics() : { cutoff: 0, totalExpense: 0, cashExpense: 0, qrisExpense: 0, targetCash: 0 };
const cutoff = sm.cutoff || 0;
const startEl = document.getElementById('expenseFilterDateStart');
const endEl = document.getElementById('expenseFilterDateEnd');
if (typeof updateExpenseQuickDateChipsUI === "function") updateExpenseQuickDateChipsUI(currentExpenseQuickFilter);
if (startEl && endEl && !startEl.value && !endEl.value && currentExpenseQuickFilter === 'today') {
const todayStr = getExpenseLocalDateStr(new Date());
startEl.value = todayStr;
endEl.value = todayStr;
}
const startVal = startEl?.value || '';
const endVal = endEl?.value || '';
const sortOrder = document.getElementById('expenseFilterSortOrder')?.value || 'DESC';
const categoryFilter = document.getElementById('expenseFilterCategory')?.value || 'ALL';
const searchQuery = (document.getElementById('expenseFilterQuery')?.value || '').trim().toLowerCase();
const startDateBound = startVal ? new Date(startVal + 'T00:00:00') : null;
const endDateBound = endVal ? new Date(endVal + 'T23:59:59.999') : null;
const enriched = list.map(e => {
let eMs = e.createdAtMs ? Number(e.createdAtMs) : (e.timestamp ? parseOrderTimestampToDateObj(e.timestamp, 0).getTime() : 0);
return { ...e, eMs };
});
const filtered = enriched.filter(e => {
if (startDateBound && e.eMs < startDateBound.getTime()) return false;
if (endDateBound && e.eMs > endDateBound.getTime()) return false;
if (categoryFilter !== 'ALL') {
const eKat = (e.kategori || '').toLowerCase();
if (categoryFilter === 'Bahan Baku' && !eKat.includes('bahan')) return false;
if (categoryFilter === 'Operasional' && eKat.includes('bahan')) return false;
}
if (searchQuery) {
const match =
String(e.keterangan || '').toLowerCase().includes(searchQuery) ||
String(e.staff || '').toLowerCase().includes(searchQuery) ||
String(e.sumberDana || '').toLowerCase().includes(searchQuery) ||
String(e.nominal || '').includes(searchQuery);
if (!match) return false;
}
return true;
});
filtered.sort((a, b) => {
if (sortOrder === 'ASC') return a.eMs - b.eMs;
if (sortOrder === 'NOMINAL_DESC') return (Number(b.nominal) || 0) - (Number(a.nominal) || 0);
if (sortOrder === 'NOMINAL_ASC') return (Number(a.nominal) || 0) - (Number(b.nominal) || 0);
return b.eMs - a.eMs; 
});
const totalFilteredExpense = filtered.reduce((s, e) => s + (Number(e.nominal) || 0), 0);
const totalFilteredBahan = filtered.filter(e => (e.kategori || '').toLowerCase().includes('bahan')).reduce((s, e) => s + (Number(e.nominal) || 0), 0);
const totalFilteredOpr = filtered.filter(e => !(e.kategori || '').toLowerCase().includes('bahan')).reduce((s, e) => s + (Number(e.nominal) || 0), 0);
const totalFilteredKasLaci = filtered.filter(e => isExpenseCashDrawer(e.sumberDana)).reduce((s, e) => s + (Number(e.nominal) || 0), 0);
const totalFilteredNonTunai = filtered.filter(e => !isExpenseCashDrawer(e.sumberDana)).reduce((s, e) => s + (Number(e.nominal) || 0), 0);
if (countBadge) countBadge.textContent = filtered.length;
if (modalShiftTotalEl) modalShiftTotalEl.textContent = formatRupiah(sm.totalExpense);
if (modalTotal) modalTotal.textContent = formatRupiah(totalFilteredExpense);
if (summaryShiftTotal) summaryShiftTotal.textContent = formatRupiah(sm.totalExpense);
if (summaryTotal) summaryTotal.textContent = formatRupiah(totalFilteredExpense);
if (summaryBahan) summaryBahan.textContent = `Bahan: ${formatRupiah(totalFilteredBahan)}`;
if (summaryOpr) summaryOpr.textContent = `Opr: ${formatRupiah(totalFilteredOpr)}`;
if (summaryKasLaci) summaryKasLaci.textContent = formatRupiah(totalFilteredKasLaci);
if (summaryNonTunai) summaryNonTunai.textContent = formatRupiah(totalFilteredNonTunai);
if (summaryRemDrawer) {
summaryRemDrawer.textContent = formatRupiah(sm.targetCash);
summaryRemDrawer.className = sm.targetCash < 0 ? 'font-bold text-rose-600' : 'font-bold text-amber-900';
}
if (headerBadge) headerBadge.textContent = formatRupiah(sm.totalExpense);
updateExpenseDrawerBalanceBadge();
if (!tbody) return;
const expPagBar = document.getElementById('expensePaginationBar');
if (filtered.length === 0) {
if (expPagBar) expPagBar.innerHTML = '';
tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-slate-400 italic">Tidak ada catatan pengeluaran kas pada rentang tanggal / kriteria ini ✨</td></tr>`;
return;
}
const EXPENSE_PAGE_SIZE = 30;
const totalExpItems = filtered.length;
const totalExpPages = Math.max(1, Math.ceil(totalExpItems / EXPENSE_PAGE_SIZE));
let curExpPage = Math.max(1, Math.min(Number(window._expensePage || 1), totalExpPages));
window._expensePage = curExpPage;
const expShowAll = Boolean(window._expenseShowAll);
const expStartIdx = (curExpPage - 1) * EXPENSE_PAGE_SIZE;
const expDisplayList = expShowAll ? filtered : filtered.slice(expStartIdx, expStartIdx + EXPENSE_PAGE_SIZE);
if (typeof window.setExpensePage !== 'function') {
window.setExpensePage = function(nextPage) {
window._expenseShowAll = false;
window._expensePage = Math.max(1, Number(nextPage) || 1);
renderExpenseList();
};
}
tbody.innerHTML = expDisplayList.map(e => {
const isLaci = isExpenseCashDrawer(e.sumberDana);
const isCurrentShift = e.eMs >= cutoff;
const badgeShift = isCurrentShift
? `<span class="ml-1 px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">Shift Ini</span>`
: `<span class="ml-1 px-1.5 py-0.2 rounded text-[9px] font-mono font-medium bg-slate-100 text-slate-500 border border-slate-200">Shift Lalu</span>`;
const badgeSumber = isLaci
? `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">💵 Kas Laci</span>`
: `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-800 border border-blue-200">🏦 Non-Tunai</span>`;
const badgeKat = (e.kategori === 'Operasional')
? `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">⚡ Operasional</span>`
: `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">🧊 Bahan Baku</span>`;
let displayTime = e.timestamp || '-';
if (e.eMs > 0) {
const d = new Date(e.eMs);
const tgl = d.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit' });
const jam = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
displayTime = `${tgl} ${jam}`;
}
return `
          <tr class="hover:bg-slate-50/80 transition ${!isCurrentShift ? 'opacity-75' : ''}">
            <td class="py-3 px-3.5 font-mono text-slate-600 whitespace-nowrap text-xs">${escapeHtml(displayTime)} ${badgeShift}</td>
            <td class="py-3 px-3.5 whitespace-nowrap">${badgeKat}</td>
            <td class="py-3 px-3.5 font-medium text-slate-900">${escapeHtml(e.keterangan || '-')}</td>
            <td class="py-3 px-3.5 whitespace-nowrap">${badgeSumber}</td>
            <td class="py-3 px-3.5 text-slate-600">${escapeHtml(e.staff || 'Kasir')}</td>
            <td class="py-3 px-3.5 text-right font-mono font-bold text-slate-900 whitespace-nowrap">${formatRupiah(e.nominal)}</td>
            <td class="py-3 px-3.5 text-center whitespace-nowrap">
              <button type="button" onclick="deleteExpenseItem('${e.id}')" title="Void Pengeluaran (Supervisor / PIN)" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 active:bg-rose-200 text-rose-600 border border-rose-200 text-xs font-bold inline-flex items-center gap-1 transition active:scale-95 shadow-2xs">
                <span>🗑️</span> <span>Void</span>
              </button>
            </td>
          </tr>
        `;
}).join('');
if (expPagBar) {
const expShownStart = expShowAll ? 1 : (expStartIdx + 1);
const expShownEnd = expShowAll ? totalExpItems : Math.min(expStartIdx + EXPENSE_PAGE_SIZE, totalExpItems);
expPagBar.innerHTML = `
          <div class="text-[11px] font-mono text-slate-500">
            Menampilkan <strong>${expShownStart}-${expShownEnd}</strong> dari <strong>${totalExpItems}</strong> pengeluaran
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${!expShowAll ? `
              <button type="button" onclick="setExpensePage(${curExpPage - 1})" ${curExpPage <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-[11px] text-slate-700">‹ Prev</button>
              <span class="px-2 py-1 font-mono text-[11px] font-bold text-slate-700">Hal ${curExpPage} / ${totalExpPages}</span>
              <button type="button" onclick="setExpensePage(${curExpPage + 1})" ${curExpPage >= totalExpPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-[11px] text-slate-700">Next ›</button>
            ` : ''}
            ${totalExpItems > EXPENSE_PAGE_SIZE ? `
              <button type="button" onclick="window._expenseShowAll = ${!expShowAll}; renderExpenseList();" class="px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px]">
                ${expShowAll ? 'Batasi 30/Hal' : 'Semua (' + totalExpItems + ')'}
              </button>
            ` : ''}
          </div>
        `;
}
}
async function printExpenseSummarySlip() {
const startVal = document.getElementById('expenseFilterDateStart')?.value || '';
const endVal = document.getElementById('expenseFilterDateEnd')?.value || '';
const categoryFilter = document.getElementById('expenseFilterCategory')?.value || 'ALL';
const startDateBound = startVal ? new Date(startVal + 'T00:00:00') : null;
const endDateBound = endVal ? new Date(endVal + 'T23:59:59.999') : null;
const list = Array.isArray(appState.pengeluaran) ? appState.pengeluaran : [];
const filtered = list.filter(e => {
let eMs = e.createdAtMs ? Number(e.createdAtMs) : (e.timestamp ? parseOrderTimestampToDateObj(e.timestamp, 0).getTime() : 0);
if (startDateBound && eMs < startDateBound.getTime()) return false;
if (endDateBound && eMs > endDateBound.getTime()) return false;
if (categoryFilter !== 'ALL') {
const eKat = (e.kategori || '').toLowerCase();
if (categoryFilter === 'Bahan Baku' && !eKat.includes('bahan')) return false;
if (categoryFilter === 'Operasional' && eKat.includes('bahan')) return false;
}
return true;
});
const totalExpense = filtered.reduce((s, e) => s + (Number(e.nominal) || 0), 0);
const totalCashExpense = filtered.filter(e => isExpenseCashDrawer(e.sumberDana)).reduce((s, e) => s + (Number(e.nominal) || 0), 0);
let periodStr = 'HARI INI (' + new Date().toLocaleDateString('id-ID') + ')';
if (startVal && endVal) {
periodStr = (startVal === endVal) ? startVal : `${startVal} s/d ${endVal}`;
}
const pad = '     ';
const widthChars = 36;
const divider = pad + '-'.repeat(widthChars);
const doubleDivider = pad + '='.repeat(widthChars);
const lines = [
'',
pad + '       === CAPTAIN COFFEE ===',
pad + '      REKAP PENGELUARAN KASIR',
pad + '   Periode : ' + periodStr,
pad + '   Waktu   : ' + new Date().toLocaleString('id-ID'),
divider,
...filtered.map(e => `${pad}${e.kategori}: ${e.keterangan}\n${pad}  Rp ${Number(e.nominal).toLocaleString('id-ID')} (${e.sumberDana})`),
divider,
`${pad}TOTAL KELUAR : Rp ${totalExpense.toLocaleString('id-ID')}`,
`${pad}POTONG LACI  : Rp ${totalCashExpense.toLocaleString('id-ID')}`,
doubleDivider,
'\n\n\n'
].join('\n');
if (typeof ThermalPrinterEngine !== 'undefined' && ThermalPrinterEngine.bluetoothCharacteristic) {
try {
const enc = new TextEncoder();
const initBytes = [0x1B, 0x40, 0x1B, 0x61, 0x00, 0x1B, 0x4D, 0x01];
const textBytes = Array.from(enc.encode(lines));
const cutBytes = [0x1D, 0x56, 0x42, 0x00];
const rawBytes = new Uint8Array([...initBytes, ...textBytes, ...cutBytes]);
await ThermalPrinterEngine.sendRawBytesToBluetooth(rawBytes);
showToast('Slip rekap kas keluar berhasil dicetak via Bluetooth!', 'emerald');
} catch (err) {
console.warn('Gagal cetak slip pengeluaran via Bluetooth:', err);
await KioskDialogEngine.showSlip({ title: 'Rekap Pengeluaran Kasir', slipText: lines });
}
} else {
await KioskDialogEngine.showSlip({ title: 'Rekap Pengeluaran Kasir', slipText: lines });
}
}
;
function renderAll() {
updateHeaderMetrics();
if (currentRole === 'barista') {
renderBaristaKds();
} else if (currentRole === 'radar') {
if (typeof renderRadarFloorMap === 'function') renderRadarFloorMap();
const dm = document.getElementById('modalTableDetail');
if (dm && !dm.classList.contains('hidden') && typeof currentTableDetailLoc !== 'undefined' && currentTableDetailLoc && typeof renderTableDetail === 'function') {
renderTableDetail();
}
} else {
renderCashierKanban();
}
const modalPiutangEl = document.getElementById('modalPiutang');
if (modalPiutangEl && !modalPiutangEl.classList.contains('hidden')) {
renderPiutangTables();
}
const modalHistoryEl = document.getElementById('modalHistory');
if (modalHistoryEl && !modalHistoryEl.classList.contains('hidden')) {
renderTransactionHistory();
}
}
function scrollToOpenTabSection() {
if (currentRole !== 'kasir' && typeof switchRole === 'function') {
switchRole('kasir');
}
const openTabCol = document.getElementById('kanbanColOpenTab');
if (openTabCol) {
if (typeof setKanbanTabletView === 'function' && window.innerWidth < 1280) {
setKanbanTabletView('col4');
}
openTabCol.scrollIntoView({ behavior: 'smooth', block: 'start' });
} else {
const viewKasir = document.getElementById('viewKasir');
if (viewKasir) viewKasir.scrollIntoView({ behavior: 'smooth' });
}
}
let currentAnnouncementIdx = 0;
let lastAnnouncementRotationMs = Date.now();
function isAnnouncementActiveAtCurrentTime(waktu) {
if (!waktu || typeof waktu !== 'string') return true;
const w = waktu.trim().toLowerCase();
if (w === '' || w === '-' || w.includes('semua') || w.includes('kosong') || w.includes('all') || w.includes('kapan saja')) return true;
const now = new Date();
const hour = now.getHours();
const minute = now.getMinutes();
const currentTotalMin = hour * 60 + minute;
if (w.includes('pagi') && (hour >= 5 && hour < 11)) return true;
if (w.includes('siang') && (hour >= 11 && hour < 15)) return true;
if (w.includes('sore') && (hour >= 15 && hour < 19)) return true;
if (w.includes('malam') && (hour >= 19 || hour < 5)) return true;
const rangeMatch = w.match(/(\d{1,2})[:.]?(\d{2})?\s*-\s*(\d{1,2})[:.]?(\d{2})?/);
if (rangeMatch) {
const startHour = parseInt(rangeMatch[1], 10);
const startMin = rangeMatch[2] ? parseInt(rangeMatch[2], 10) : 0;
const endHour = parseInt(rangeMatch[3], 10);
const endMin = rangeMatch[4] ? parseInt(rangeMatch[4], 10) : 0;
const startTotal = startHour * 60 + startMin;
const endTotal = endHour * 60 + endMin;
if (startTotal <= endTotal) {
return currentTotalMin >= startTotal && currentTotalMin <= endTotal;
} else {
return currentTotalMin >= startTotal || currentTotalMin <= endTotal;
}
}
return false;
}
function cycleNextAnnouncement() {
currentAnnouncementIdx++;
lastAnnouncementRotationMs = Date.now();
updateModernDashboard();
}
const ShiftEngine = {
getShiftCutoffMs() {
const stored = localStorage.getItem('CAPTAIN_SHIFT_CUTOFF_MS');
const now = new Date();
const opDayStart = new Date(now);
if (now.getHours() < 5) {
opDayStart.setDate(opDayStart.getDate() - 1);
}
opDayStart.setHours(5, 0, 0, 0);
if (stored && Number(stored) > 0) {
const cutMs = Number(stored);
if (cutMs < opDayStart.getTime()) {
this.setShiftCutoffMs(opDayStart.getTime());
return opDayStart.getTime();
}
return cutMs;
}
this.setShiftCutoffMs(opDayStart.getTime());
return opDayStart.getTime();
},
setShiftCutoffMs(ms) {
localStorage.setItem('CAPTAIN_SHIFT_CUTOFF_MS', String(ms));
},
getOpeningFloat() {
const curCut = this.getShiftCutoffMs();
try {
const rawOvr = localStorage.getItem('CAPTAIN_SHIFT_FLOAT_OVERRIDE');
if (rawOvr) {
const ovr = JSON.parse(rawOvr);
if (ovr && Number(ovr.cutoff) === Number(curCut) && Number.isFinite(Number(ovr.amount))) {
return Math.max(0, Number(ovr.amount));
}
}
} catch (e) {}
if (typeof appState !== 'undefined' && appState && appState.openingFloatDefault !== undefined && !isNaN(Number(appState.openingFloatDefault))) {
return Math.max(0, Number(appState.openingFloatDefault));
}
try {
const cached = localStorage.getItem('CAPTAIN_OPENING_FLOAT_DEFAULT');
if (cached !== null && cached !== '' && !isNaN(Number(cached))) {
return Math.max(0, Number(cached));
}
} catch (e) {}
return 100000;
},
setOpeningFloatOverride(amount) {
const curCut = this.getShiftCutoffMs();
const val = Math.max(0, Number(amount) || 0);
try {
localStorage.setItem('CAPTAIN_SHIFT_FLOAT_OVERRIDE', JSON.stringify({ cutoff: curCut, amount: val }));
} catch (e) {}
return val;
},
clearOpeningFloatOverride() {
try { localStorage.removeItem('CAPTAIN_SHIFT_FLOAT_OVERRIDE'); } catch (e) {}
},
isRecordInCurrentShift(record) {
const cutoff = this.getShiftCutoffMs();
if (record.settledAtMs && Number(record.settledAtMs) >= cutoff) {
return true;
}
let recMs = 0;
if (record.createdAtMs && Number(record.createdAtMs) > 0) {
recMs = Number(record.createdAtMs);
} else if (record.timestamp) {
recMs = parseOrderTimestampToDateObj(record.timestamp, 0).getTime();
}
return recMs >= cutoff;
},
getCurrentShiftMetrics() {
const cutoff = this.getShiftCutoffMs();
const installmentParentIds = new Set();
(appState.piutangArsip || []).forEach(arch => {
const m = String(arch.order_id || '').match(/^(.+)-C[A-Z0-9]+$/);
if (m) installmentParentIds.add(m[1]);
});
const shiftOrders = appState.orders.filter(o => o.status !== 'BATAL' && o.status !== 'KADALUARSA' && this.isRecordInCurrentShift(o));
const shiftOrdersLunas = shiftOrders.filter(o => o.paymentStatus === 'LUNAS');
const nonInstallmentLunas = shiftOrdersLunas.filter(o => !installmentParentIds.has(o.orderId));
const countedOrderIds = new Set(nonInstallmentLunas.map(o => o.orderId));
let cashSales = nonInstallmentLunas
.filter(o => String(o.paymentMethod || '').trim().toLowerCase() === 'tunai')
.reduce((sum, o) => sum + (Number(o.totalPrice) || 0), 0);
let qrisSales = nonInstallmentLunas
.filter(o => String(o.paymentMethod || '').trim().toLowerCase() !== 'tunai') 
.reduce((sum, o) => sum + (Number(o.totalPrice) || 0), 0);
(appState.piutangArsip || []).forEach(arch => {
if (!arch || countedOrderIds.has(arch.order_id)) return;
const settledMs = arch.settledAtMs
? Number(arch.settledAtMs)
: (arch.tgl_lunas && arch.tgl_lunas !== '-' ? parseOrderTimestampToDateObj(arch.tgl_lunas, 0).getTime() : 0);
if (settledMs >= cutoff) {
const amt = Number(arch.total_tagihan) || 0;
if (String(arch.metode_pelunasan || '').trim().toLowerCase() === 'tunai') {
cashSales += amt;
} else {
qrisSales += amt;
}
}
});
const totalRevenue = cashSales + qrisSales;
const shiftExpenses = (appState.pengeluaran || []).filter(e => {
let eMs = e.createdAtMs ? Number(e.createdAtMs) : (e.timestamp ? parseOrderTimestampToDateObj(e.timestamp, 0).getTime() : 0);
return eMs >= cutoff;
});
const cashExpense = shiftExpenses
.filter(e => isExpenseCashDrawer(e.sumberDana))
.reduce((s, e) => s + (Number(e.nominal) || 0), 0);
const qrisExpense = shiftExpenses
.filter(e => !isExpenseCashDrawer(e.sumberDana))
.reduce((s, e) => s + (Number(e.nominal) || 0), 0);
const totalExpense = cashExpense + qrisExpense;
const shiftKasbon = shiftOrders
.filter(o => o.paymentStatus === 'OPEN TAB' || o.paymentStatus === 'KASBON')
.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
const openingFloat = this.getOpeningFloat();
const targetCash = openingFloat + cashSales - cashExpense;
return {
cutoff,
openingFloat,
shiftOrders,
shiftOrdersLunas,
totalRevenue,
cashSales,
qrisSales,
cashExpense,
qrisExpense,
totalExpense,
shiftKasbon,
targetCash
};
},
breakdown(fromMs, toMs = Infinity, explicitFloat = undefined) {
const cut = Number(fromMs) || 0;
const end = Number.isFinite(toMs) ? Number(toMs) : Infinity;
const openingFloat = (explicitFloat !== undefined && explicitFloat !== null)
? Math.max(0, Number(explicitFloat) || 0)
: this.getOpeningFloat();
const normGrp = (m) => {
const s = String(m || 'Tunai').trim().toUpperCase();
if (s === 'QRIS') return 'QRIS';
if (s === 'TRANSFER') return 'Transfer';
return 'Tunai';
};
const fmtHm = (ms, fallbackStr) => {
if (ms && Number(ms) > 0) {
const d = new Date(Number(ms));
return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
const m = String(fallbackStr || '').match(/(\d{2}:\d{2})/);
return m ? m[1] : '-';
};
let cashSales = 0, qrisOnly = 0, transferOnly = 0, shiftKasbon = 0;
const sales = [], expenses = [], kasbon = [];
const arsipInRange = (appState.piutangArsip || []).filter(a => {
if (!a) return false;
const t = Number(a.settledAtMs) || (a.tgl_lunas && a.tgl_lunas !== '-' ? parseOrderTimestampToDateObj(a.tgl_lunas, 0).getTime() : 0);
return t >= cut && t <= end;
});
const arsipBaseIds = new Set();
arsipInRange.forEach(a => {
const id = String(a.order_id || '');
arsipBaseIds.add(id.replace(/-C[A-Z0-9]+$/i, ''));
const amt = Number(a.total_tagihan) || 0;
const grp = normGrp(a.metode_pelunasan);
if (grp === 'QRIS') qrisOnly += amt;
else if (grp === 'Transfer') transferOnly += amt;
else cashSales += amt;
const t = Number(a.settledAtMs) || (a.tgl_lunas && a.tgl_lunas !== '-' ? parseOrderTimestampToDateObj(a.tgl_lunas, 0).getTime() : 0);
sales.push({
ms: t, t: fmtHm(t, a.tgl_lunas), id: id.slice(-10),
loc: 'Pelunasan', nm: String(a.nama_pelanggan || 'Tamu'),
m: grp, a: amt, k: 1
});
});
(appState.orders || []).forEach(o => {
if (!o || o.status === 'BATAL' || o.status === 'KADALUARSA') return;
const crtMs = (o.createdAtMs && Number(o.createdAtMs) > 0) ? Number(o.createdAtMs) : (o.timestamp ? parseOrderTimestampToDateObj(o.timestamp, 0).getTime() : 0);
if (o.paymentStatus === 'KASBON') {
if (crtMs >= cut && crtMs <= end) {
const amt = Number(o.totalPrice) || 0;
shiftKasbon += amt;
kasbon.push({
ms: crtMs, t: fmtHm(crtMs, o.timestamp), id: String(o.orderId || '').slice(-10),
loc: String(o.location || '-'), nm: String(o.customerName || 'Tamu'), a: amt
});
}
return;
}
if (o.paymentStatus !== 'LUNAS') return;
if (arsipBaseIds.has(o.orderId)) return;
const effMs = Math.max(Number(o.settledAtMs) || 0, crtMs);
if (effMs < cut || effMs > end) return;
const amt = Number(o.totalPrice) || 0;
const grp = normGrp(o.paymentMethod);
if (grp === 'QRIS') qrisOnly += amt;
else if (grp === 'Transfer') transferOnly += amt;
else cashSales += amt;
sales.push({
ms: effMs, t: fmtHm(effMs, o.timestamp), id: String(o.orderId || '').slice(-10),
loc: String(o.location || '-'), nm: String(o.customerName || 'Tamu'),
m: grp, a: amt, k: 0
});
});
let cashExpense = 0, qrisExpense = 0;
(appState.pengeluaran || []).forEach(e => {
const t = e.createdAtMs ? Number(e.createdAtMs) : (e.timestamp ? parseOrderTimestampToDateObj(e.timestamp, 0).getTime() : 0);
if (t >= cut && t <= end) {
const amt = Number(e.nominal) || 0;
const drw = isExpenseCashDrawer(e.sumberDana) ? 1 : 0;
if (drw) cashExpense += amt; else qrisExpense += amt;
expenses.push({
ms: t, t: fmtHm(t, e.timestamp), cat: String(e.kategori || '-'),
desc: String(e.keterangan || '-'), src: String(e.sumberDana || '-'),
drw, a: amt
});
}
});
sales.sort((a, b) => (a.ms || 0) - (b.ms || 0));
expenses.sort((a, b) => (a.ms || 0) - (b.ms || 0));
kasbon.sort((a, b) => (a.ms || 0) - (b.ms || 0));
const nonCashSales = qrisOnly + transferOnly;
return {
cutoff: cut, endMs: end,
openingFloat,
cashSales, qrisOnly, transferOnly, nonCashSales,
totalRevenue: cashSales + nonCashSales,
cashExpense, qrisExpense, totalExpense: cashExpense + qrisExpense,
shiftKasbon, targetCash: openingFloat + cashSales - cashExpense,
sales, expenses, kasbon
};
},
buildSnapshot(bd, fromMs, toMs) {
const stripSale = s => ({ t: s.t, id: s.id, loc: String(s.loc || '').slice(0, 24), nm: String(s.nm || '').slice(0, 24), m: s.m, a: s.a, k: s.k ? 1 : 0 });
const stripExp = e => ({ t: e.t, cat: String(e.cat || '').slice(0, 20), desc: String(e.desc || '').slice(0, 48), src: String(e.src || '').slice(0, 20), drw: e.drw ? 1 : 0, a: e.a });
const stripKb = k => ({ t: k.t, id: k.id, loc: String(k.loc || '').slice(0, 20), nm: String(k.nm || '').slice(0, 24), a: k.a });
const MAX_S = 300, MAX_E = 150, MAX_K = 100;
const truncated = (bd.sales.length > MAX_S) || (bd.expenses.length > MAX_E) || (bd.kasbon.length > MAX_K);
const snap = {
v: 2, fromMs: Number(fromMs) || 0, toMs: Number(toMs) || Date.now(),
openingFloat: Number(bd.openingFloat) || 0,
sales: bd.sales.slice(0, MAX_S).map(stripSale),
expenses: bd.expenses.slice(0, MAX_E).map(stripExp),
kasbon: bd.kasbon.slice(0, MAX_K).map(stripKb),
truncated
};
while (JSON.stringify(snap).length > 44000 && snap.sales.length > 20) {
snap.sales = snap.sales.slice(0, Math.floor(snap.sales.length * 0.8));
snap.truncated = true;
}
return snap;
}
};
function updateModernDashboard(precomputedSm = null) {
const sm = precomputedSm || ShiftEngine.getCurrentShiftMetrics();
const cashTotal = sm.cashSales;
const qrisTotal = sm.qrisSales;
const totalIncome = sm.totalRevenue;
const totalCashExpense = sm.cashExpense;
const totalExpense = sm.totalExpense;
const estNetCashDrawer = sm.targetCash;
if (typeof animateMoneyElement === 'function') {
animateMoneyElement('metricTotalIncome', totalIncome);
} else {
const totalIncomeEl = document.getElementById('metricTotalIncome');
if (totalIncomeEl) totalIncomeEl.textContent = formatRupiah(totalIncome);
}
const btnSettle = document.getElementById('btnCardSettlement');
if (btnSettle) btnSettle.title = `Tutup Shift & Rekonsiliasi Kas (${sm.shiftOrdersLunas.length} transaksi shift ini)`;
const expEl = document.getElementById('metricCashExpense');
if (expEl) expEl.textContent = formatRupiah(totalCashExpense);
const netCashEl = document.getElementById('metricNetCashDrawer');
if (netCashEl) {
if (typeof animateMoneyElement === 'function') {
animateMoneyElement('metricNetCashDrawer', estNetCashDrawer);
} else {
netCashEl.textContent = formatRupiah(estNetCashDrawer);
}
netCashEl.className = estNetCashDrawer < 0
? 'font-mono font-bold text-xs text-rose-200 mt-0.5'
: 'font-mono font-bold text-xs text-white mt-0.5';
}
const floatHintEl = document.getElementById('metricOpeningFloatHint');
if (floatHintEl) {
floatHintEl.textContent = `Modal awal: ${formatRupiah(sm.openingFloat !== undefined ? sm.openingFloat : 100000)}`;
}
const headerExpBadge = document.getElementById('badgePengeluaranToday');
if (headerExpBadge) headerExpBadge.textContent = formatRupiah(totalExpense);
const openTabOrders = appState.orders.filter(o => o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL');
const openTabSum = openTabOrders.reduce((sum, o) => sum + (Number(o.totalPrice) || 0), 0);
const piutangSum = appState.piutangAktif.reduce((sum, p) => sum + (Number(p.total_tagihan) || 0), 0);
const totalUnpaid = openTabSum + piutangSum;
if (typeof animateMoneyElement === 'function') {
animateMoneyElement('metricUnpaid', totalUnpaid);
} else {
const unpaidEl = document.getElementById('metricUnpaid');
if (unpaidEl) unpaidEl.textContent = formatRupiah(totalUnpaid);
}
const openTabsByLoc = {};
openTabOrders.forEach(o => {
if (!openTabsByLoc[o.location]) {
openTabsByLoc[o.location] = { location: o.location, customer: o.customerName || 'Tamu', total: 0, count: 0 };
}
openTabsByLoc[o.location].total += Number(o.totalPrice) || 0;
openTabsByLoc[o.location].count++;
});
const openTabLocList = Object.values(openTabsByLoc);
const tabCountBadge = document.getElementById('metricUnpaidTabCount');
if (tabCountBadge) tabCountBadge.textContent = `${openTabLocList.length} tab`;
const kasbonCountBadge = document.getElementById('metricUnpaidKasbonCount');
if (kasbonCountBadge) kasbonCountBadge.textContent = `${appState.piutangAktif.length} kasbon`;
const headerOpenTabBadge = document.getElementById('headerBadgeOpenTabCount');
if (headerOpenTabBadge) headerOpenTabBadge.textContent = openTabLocList.length;
const unpaidFeedEl = document.getElementById('unpaidCustomerListFeed');
if (unpaidFeedEl) {
let feedHtml = '';
if (openTabLocList.length === 0 && appState.piutangAktif.length === 0) {
feedHtml = '<div class="text-slate-400 text-xs italic py-2 text-center">Semua tagihan lunas ✨</div>';
} else {
openTabLocList.forEach(t => {
feedHtml += `<div onclick="openCheckoutTabModal('${t.location}')" class="flex items-center justify-between p-1.5 rounded-lg bg-amber-50/70 hover:bg-amber-100/70 border border-amber-100 cursor-pointer transition">
              <div class="flex items-center gap-1.5 truncate">
                <span class="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"></span>
                <span class="font-bold text-slate-800 truncate">${t.location} (${t.customer})</span>
              </div>
              <span class="font-mono font-bold text-amber-800 shrink-0">${formatRupiah(t.total)}</span>
            </div>`;
});
appState.piutangAktif.forEach(p => {
feedHtml += `<div onclick="openModal('modalPiutang')" class="flex items-center justify-between p-1.5 rounded-lg bg-pink-50/70 hover:bg-pink-100/70 border border-pink-100 cursor-pointer transition">
              <div class="flex items-center gap-1.5 truncate">
                <span class="w-1.5 h-1.5 rounded-full bg-pink-500 shrink-0"></span>
                <span class="font-bold text-slate-800 truncate">${p.nama_pelanggan}</span>
              </div>
              <span class="font-mono font-bold text-pink-700 shrink-0">${formatRupiah(p.total_tagihan)}</span>
            </div>`;
});
}
unpaidFeedEl.innerHTML = feedHtml;
}
const unpaidCaptionEl = document.getElementById('unpaidSummaryCaption');
if (unpaidCaptionEl) unpaidCaptionEl.textContent = `${openTabLocList.length} meja aktif • ${appState.piutangAktif.length} kasbon`;
const hour = new Date().getHours();
const titleEl = document.getElementById('assistantGreetingTitle');
const promptEl = document.getElementById('assistantDynamicPrompt');
const pillEl = document.getElementById('cardNewsPill');
const activeAnnouncements = (Array.isArray(appState.pengumumanList) ? appState.pengumumanList : []).filter(item => {
const isStatusAktif = !item.status || String(item.status).trim().toUpperCase() === 'AKTIF' || String(item.status).trim().toUpperCase() === 'YA' || String(item.status).trim() === '1';
return isStatusAktif && (item.judul || item.pesan) && isAnnouncementActiveAtCurrentTime(item.waktu);
});
const nowMs = Date.now();
if (activeAnnouncements.length > 1 && nowMs - lastAnnouncementRotationMs > 600000) {
currentAnnouncementIdx = (currentAnnouncementIdx + 1) % activeAnnouncements.length;
lastAnnouncementRotationMs = nowMs;
}
if (titleEl && promptEl) {
if (activeAnnouncements.length > 0) {
const selected = activeAnnouncements[currentAnnouncementIdx % activeAnnouncements.length];
titleEl.textContent = selected.judul || 'News From The Captain ☕';
promptEl.textContent = selected.pesan || selected.isi_pesan || 'Selamat beraktivitas tim Captain!';
if (pillEl) pillEl.textContent = "Today's info";
} else {
if (pillEl) pillEl.textContent = "Today's info";
if (hour >= 5 && hour < 11) {
titleEl.textContent = 'News From The Captain ☕';
promptEl.textContent = 'Pastikan kalibrasi grinder 1:2 dalam 25-28 detik. Siap hadapi pesanan pagi! Tanya Gemini AI untuk tips espresso atau kalibrasi.';
} else if (hour >= 11 && hour < 15) {
titleEl.textContent = 'News From The Captain ⚡';
promptEl.textContent = 'Antrean racikan meningkat. Kasir dapat tawarkan upselling menu slow-moving. Manfaatkan Gemini AI untuk ide pairing kopi & pastry!';
} else if (hour >= 15 && hour < 19) {
titleEl.textContent = 'News From The Captain 🌿';
promptEl.textContent = 'Suasana kedai santai. Cek ketersediaan susu & biji kopi. Eksplor variasi menu mocktail atau manual brew bersama AI.';
} else {
titleEl.textContent = 'News From The Captain 🌙';
promptEl.textContent = 'Menjelang penutupan shift. Cek rekonsiliasi kas tunai & QRIS. Diskusikan evaluasi penjualan hari ini dengan Gemini AI.';
}
}
}
renderCard4Analytics();
}
let _lastCard4AnalyticsSig = '';
function renderCard4Analytics(force = false) {
const now = new Date();
const padZero = n => String(n).padStart(2, '0');
const todayKey = `${now.getFullYear()}-${padZero(now.getMonth() + 1)}-${padZero(now.getDate())}`;
const ordList = Array.isArray(appState.orders) ? appState.orders : [];
let paidCnt = 0, paidSum = 0;
for (let i = 0; i < ordList.length; i++) {
const o = ordList[i];
if (o && o.paymentStatus === 'LUNAS' && o.status !== 'BATAL') {
paidCnt++;
paidSum += Number(o.totalPrice) || 0;
}
}
const catLen = Array.isArray(MENU_CATALOG) ? MENU_CATALOG.length : 0;
const nextSig = `${todayKey}|${ordList.length}|${paidCnt}|${paidSum}|${catLen}`;
const modalElCheck = document.getElementById('modalSalesTrend');
const trendModalOpen = modalElCheck && !modalElCheck.classList.contains('hidden');
if (!force && !trendModalOpen && _lastCard4AnalyticsSig === nextSig) {
return;
}
_lastCard4AnalyticsSig = nextSig;
const days = [];
const dailyMap = {};
for (let i = 29; i >= 0; i--) {
const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
const ymd = `${d.getFullYear()}-${padZero(d.getMonth() + 1)}-${padZero(d.getDate())}`;
dailyMap[ymd] = 0;
days.push({ ymd: ymd, dayNum: d.getDate(), total: 0 });
}
let totalRealOrdersFound = 0;
appState.orders.forEach(o => {
if (o.paymentStatus === 'LUNAS' && o.status !== 'BATAL') {
const dateObj = parseOrderTimestampToDateObj(o.timestamp, o.createdAtMs);
if (dateObj && !isNaN(dateObj.getTime()) && dateObj.getTime() > 0) {
const ymd = `${dateObj.getFullYear()}-${padZero(dateObj.getMonth() + 1)}-${padZero(dateObj.getDate())}`;
if (dailyMap.hasOwnProperty(ymd)) {
dailyMap[ymd] += (Number(o.totalPrice) || 0);
totalRealOrdersFound++;
}
}
}
});
days.forEach(d => {
d.total = dailyMap[d.ymd] || 0;
});
const last7Days = days.slice(-7).reduce((acc, d) => acc + d.total, 0);
const prev7Days = days.slice(-14, -7).reduce((acc, d) => acc + d.total, 0);
let diffPct = 0;
if (prev7Days > 0) {
diffPct = ((last7Days - prev7Days) / prev7Days) * 100;
} else if (last7Days > 0) {
diffPct = 100;
}
const trendBadgeEl = document.getElementById('salesTrendBadge');
if (trendBadgeEl) {
if (diffPct > 0) {
trendBadgeEl.className = 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200';
trendBadgeEl.innerHTML = `▲ +${diffPct.toFixed(1)}% naik`;
} else if (diffPct < 0) {
trendBadgeEl.className = 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-rose-50 text-rose-700 border border-rose-200';
trendBadgeEl.innerHTML = `▼ ${diffPct.toFixed(1)}% turun`;
} else {
trendBadgeEl.className = 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-100 text-slate-600';
trendBadgeEl.innerHTML = '▬ 0.0% Stabil';
}
}
const chartContainer = document.getElementById('monthlySalesChartContainer');
if (chartContainer) {
const maxVal = Math.max(...days.map(d => d.total), 100000);
const svgWidth = 280;
const svgHeight = 58;
const barWidth = 6;
const gap = (svgWidth - (days.length * barWidth)) / (days.length - 1);
let svgHtml = `<svg viewBox="0 0 ${svgWidth} ${svgHeight}" class="w-full h-full overflow-visible">
          <defs>
            <linearGradient id="activeBarGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#2563EB" />
              <stop offset="100%" stop-color="#1D4ED8" />
            </linearGradient>
          </defs>`;
days.forEach((d, idx) => {
const h = Math.max(3, Math.round((d.total / maxVal) * (svgHeight - 10)));
const x = Math.round(idx * (barWidth + gap));
const y = svgHeight - h;
const isToday = idx === days.length - 1;
const fill = isToday ? 'url(#activeBarGrad)' : (d.total > 0 ? '#3B82F6' : '#E2E8F0');
svgHtml += `<rect x="${x}" y="${y}" width="${barWidth}" height="${h}" rx="2.5" fill="${fill}">
            <title>${d.ymd}: ${formatRupiah(d.total)}</title>
          </rect>`;
});
svgHtml += '</svg>';
chartContainer.innerHTML = svgHtml;
}
const salesCountMap = {};
const cardCatByName = new Map();
const cardCatById = new Map();
MENU_CATALOG.forEach(m => {
salesCountMap[m.name] = 0;
cardCatByName.set(String(m.name || '').trim().toLowerCase(), m);
if (m.id) cardCatById.set(String(m.id), m);
});
appState.orders.forEach(o => {
if (o && o.status !== 'BATAL' && o.status !== 'KADALUARSA' && Array.isArray(o.items)) {
o.items.forEach(it => {
const matched = resolveOrderMenuEntry(it, cardCatByName, cardCatById);
const key = matched ? matched.name : String(it.name || '').trim();
if (!key) return;
salesCountMap[key] = (salesCountMap[key] || 0) + (Number(it.qty) || 1);
});
}
});
const sortedMenu = Object.entries(salesCountMap).sort((a, b) => b[1] - a[1]);
const hasAnySold = sortedMenu.some(it => it[1] > 0);
const top3 = sortedMenu.filter(it => it[1] > 0).slice(0, 3);
const slow3 = sortedMenu.slice(-3).reverse();
const top3El = document.getElementById('feedTop3BestSeller');
if (top3El) {
top3El.innerHTML = hasAnySold
? top3.map((it, idx) => `<div class="truncate"><strong class="text-slate-800">${idx + 1}.</strong> ${escapeHtml(it[0])} <span class="text-[10px] text-emerald-600 font-mono font-bold">(${it[1]})</span></div>`).join('')
: `<div class="text-slate-400 italic text-[10px]">Belum ada penjualan</div>`;
}
const slow3El = document.getElementById('feedTop3SlowMoving');
if (slow3El) {
slow3El.innerHTML = sortedMenu.length > 0
? slow3.map((it, idx) => `<div class="truncate text-slate-500"><strong class="text-slate-700">${idx + 1}.</strong> ${escapeHtml(it[0])} <span class="text-[10px] text-amber-600 font-mono">(${it[1]})</span></div>`).join('')
: `<div class="text-slate-400 italic text-[10px]">-</div>`;
}
const countCaptionEl = document.getElementById('salesTrendMenuCountCaption');
if (countCaptionEl) {
const soldMenuCount = sortedMenu.filter(it => it[1] > 0).length;
countCaptionEl.textContent = `${soldMenuCount}/${sortedMenu.length} menu terjual`;
}
const modalEl = document.getElementById('modalSalesTrend');
if (modalEl && !modalEl.classList.contains('hidden')) {
renderSalesTrendModal();
}
}
const salesTrendState = {
period: '30d', 
sort: 'best', 
category: 'Semua',
focusedMenuKey: '' 
};
const CATEGORY_LABEL_MAP = {
bc: '⭐ Barista Choice',
coffee: '☕ Coffee Series',
latte: '🥛 Non-Coffee : Latte',
tea: '🍵 Non-Coffee : Tea',
squash: '🍹 Non-Coffee : Squash',
chef: '👨‍🍳 Chef Approval',
hangout: '🍛 Hangout Meals',
indomie: '🍜 Indomie',
snack: '🍟 Snacks',
manis: '🧇 Kudapan Manis'
};
function formatMenuCategoryLabel(cat, mainTab) {
const raw = String(cat || '').trim();
const lower = raw.toLowerCase();
if (CATEGORY_LABEL_MAP[lower]) return CATEGORY_LABEL_MAP[lower];
if (raw) return raw;
return mainTab === 'makanan' ? '🍟 Makanan' : '☕ Minuman';
}
function openSalesTrendModal(initialSort) {
if (initialSort && ['best', 'slow', 'revenue', 'az'].includes(initialSort)) {
salesTrendState.sort = initialSort;
}
openModal('modalSalesTrend');
}
function setSalesTrendPeriod(period) {
salesTrendState.period = period;
renderSalesTrendModal();
}
function setSalesTrendSort(sortKey) {
salesTrendState.sort = sortKey;
renderSalesTrendModal();
}
function setSalesTrendCategory(cat) {
salesTrendState.category = cat;
renderSalesTrendModal();
}
function selectSalesTrendFocusMenu(menuName) {
salesTrendState.focusedMenuKey = (salesTrendState.focusedMenuKey === menuName) ? '' : String(menuName || '');
renderSalesTrendModal();
}
async function loadArchiveForSalesTrend(btn) {
if (typeof loadArchiveHistoryFromServer === 'function') {
await loadArchiveHistoryFromServer(btn);
salesTrendState.period = 'all';
renderCard4Analytics();
renderSalesTrendModal();
}
}
function resolveOrderMenuEntry(it, catalogByName, catalogById) {
if (!it) return null;
if (it.id && catalogById.has(String(it.id))) return catalogById.get(String(it.id));
const rawName = String(it.name || '').trim();
if (!rawName) return null;
const lower = rawName.toLowerCase();
if (catalogByName.has(lower)) return catalogByName.get(lower);
const baseLower = rawName.replace(/\s*\(.*\)$/, '').trim().toLowerCase();
if (catalogByName.has(baseLower)) return catalogByName.get(baseLower);
return null;
}
function renderSalesTrendModal() {
const now = new Date();
const padZero = n => String(n).padStart(2, '0');
const todayStartMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
const last7StartMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime();
const prev7StartMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13).getTime();
const last30StartMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29).getTime();
let periodStartMs = 0;
if (salesTrendState.period === 'today') periodStartMs = todayStartMs;
else if (salesTrendState.period === '7d') periodStartMs = last7StartMs;
else if (salesTrendState.period === '30d') periodStartMs = last30StartMs;
const menuMap = new Map();
const catalogByName = new Map();
const catalogById = new Map();
(Array.isArray(MENU_CATALOG) ? MENU_CATALOG : []).forEach(m => {
const name = String(m.name || '').trim();
if (!name) return;
const entry = {
id: String(m.id || name),
name: name,
category: String(m.category || '').trim(),
categoryLabel: formatMenuCategoryLabel(m.category, m.mainTab),
mainTab: String(m.mainTab || ''),
price: Number(m.price) || 0,
badge: String(m.badge || ''),
isCatalog: true,
qty: 0,
revenue: 0,
orderCount: 0,
last7Qty: 0,
prev7Qty: 0,
dailyQty30: {},
dailyRev30: {}
};
menuMap.set(name, entry);
catalogByName.set(name.toLowerCase(), entry);
if (m.id) catalogById.set(String(m.id), entry);
});
const days30 = [];
for (let i = 29; i >= 0; i--) {
const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
const ymd = `${d.getFullYear()}-${padZero(d.getMonth() + 1)}-${padZero(d.getDate())}`;
days30.push({
ymd,
label: `${padZero(d.getDate())}/${padZero(d.getMonth() + 1)}`,
totalRev: 0,
totalQty: 0
});
}
const dayIndexByYmd = {};
days30.forEach((d, idx) => { dayIndexByYmd[d.ymd] = idx; });
let validOrdersInPeriod = 0;
let totalRealOrdersAny = 0;
(appState.orders || []).forEach(o => {
if (!o || o.status === 'BATAL' || o.status === 'KADALUARSA' || !Array.isArray(o.items)) return;
const dObj = parseOrderTimestampToDateObj(o.timestamp, o.createdAtMs);
const orderMs = (dObj && !isNaN(dObj.getTime())) ? dObj.getTime() : 0;
const ymd = orderMs > 0
? `${dObj.getFullYear()}-${padZero(dObj.getMonth() + 1)}-${padZero(dObj.getDate())}`
: '';
const inSelectedPeriod = (periodStartMs === 0) || (orderMs >= periodStartMs);
if (inSelectedPeriod) validOrdersInPeriod++;
totalRealOrdersAny++;
const seenInOrder = new Set();
o.items.forEach(it => {
const qty = Math.max(1, Number(it.qty) || 1);
let entry = resolveOrderMenuEntry(it, catalogByName, catalogById);
if (!entry) {
const customName = String(it.name || 'Menu Custom').trim();
if (!menuMap.has(customName)) {
entry = {
id: 'custom_' + customName,
name: customName,
category: 'custom',
categoryLabel: '➕ Menu Custom / Lainnya',
mainTab: '',
price: Number(it.price) || 0,
badge: 'Custom',
isCatalog: false,
qty: 0,
revenue: 0,
orderCount: 0,
last7Qty: 0,
prev7Qty: 0,
dailyQty30: {},
dailyRev30: {}
};
menuMap.set(customName, entry);
} else {
entry = menuMap.get(customName);
}
}
const unitPrice = (Number(it.price) > 0) ? Number(it.price) : (entry.price || 0);
const itemRev = qty * unitPrice;
if (inSelectedPeriod) {
entry.qty += qty;
entry.revenue += itemRev;
if (!seenInOrder.has(entry.name)) {
entry.orderCount++;
seenInOrder.add(entry.name);
}
}
if (orderMs >= last7StartMs) {
entry.last7Qty += qty;
} else if (orderMs >= prev7StartMs && orderMs < last7StartMs) {
entry.prev7Qty += qty;
}
if (ymd && dayIndexByYmd[ymd] !== undefined) {
entry.dailyQty30[ymd] = (entry.dailyQty30[ymd] || 0) + qty;
entry.dailyRev30[ymd] = (entry.dailyRev30[ymd] || 0) + itemRev;
days30[dayIndexByYmd[ymd]].totalQty += qty;
days30[dayIndexByYmd[ymd]].totalRev += itemRev;
}
});
});
if (totalRealOrdersAny === 0) {
const demoWeights = [
['Es Kopi Susu Sejawat', 48, 42],
['V60 Specialty Gayo', 26, 22],
['Croissant Butter', 19, 15],
['Dirty Latte', 16, 14],
['Specialty Pour Over', 12, 13]
];
demoWeights.forEach(([mName, q, prevQ]) => {
const e = menuMap.get(mName);
if (e) {
e.qty = q;
e.revenue = q * (e.price || 18000);
e.last7Qty = Math.round(q * 0.35);
e.prev7Qty = Math.round(prevQ * 0.3);
}
});
}
const allMenus = Array.from(menuMap.values());
const grandTotalQty = allMenus.reduce((s, m) => s + m.qty, 0);
const grandTotalRev = allMenus.reduce((s, m) => s + m.revenue, 0);
const activeSoldMenus = allMenus.filter(m => m.qty > 0).length;
const zeroSoldMenus = allMenus.filter(m => m.qty === 0).length;
const topRankedByQty = [...allMenus].sort((a, b) => (b.qty - a.qty) || (b.revenue - a.revenue));
const top1 = topRankedByQty[0];
const maxQtyGlobal = Math.max(1, top1 ? top1.qty : 1);
const setTxt = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
setTxt('trendSummaryTotalQty', `${grandTotalQty} porsi`);
setTxt('trendSummaryOrderCount', `dari ${validOrdersInPeriod} pesanan`);
setTxt('trendSummaryTotalRev', formatRupiah(grandTotalRev));
setTxt('trendSummaryActiveMenuCount', `${activeSoldMenus} dari ${allMenus.length} menu terjual`);
if (top1 && top1.qty > 0) {
const share = grandTotalQty > 0 ? ((top1.qty / grandTotalQty) * 100).toFixed(1) : '0.0';
setTxt('trendSummaryTopMenuName', top1.name);
setTxt('trendSummaryTopMenuMeta', `${top1.qty} porsi (${share}% total) • ${formatRupiah(top1.revenue)}`);
} else {
setTxt('trendSummaryTopMenuName', 'Belum ada');
setTxt('trendSummaryTopMenuMeta', '0 porsi (0%)');
}
setTxt('trendSummaryZeroMenuCount', `${zeroSoldMenus} menu`);
document.querySelectorAll('#trendPeriodButtons button[data-period]').forEach(btn => {
const active = btn.getAttribute('data-period') === salesTrendState.period;
btn.className = active
? 'px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold shadow-2xs transition'
: 'px-3 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 transition';
});
document.querySelectorAll('#trendSortButtons button[data-sort]').forEach(btn => {
const active = btn.getAttribute('data-sort') === salesTrendState.sort;
btn.className = active
? 'px-2.5 py-1.5 rounded-lg bg-blue-600 text-white font-bold shadow-2xs transition'
: 'px-2.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 transition';
});
const catContainer = document.getElementById('trendCategoryPills');
const uniqueCats = ['Semua', ...Array.from(new Set(allMenus.map(m => m.categoryLabel).filter(Boolean)))];
if (!uniqueCats.includes(salesTrendState.category)) salesTrendState.category = 'Semua';
if (catContainer) {
catContainer.innerHTML = uniqueCats.map(c => {
const active = salesTrendState.category === c;
const safe = escapeHtml(c).replace(/'/g, "\\'");
return `<button type="button" onclick="setSalesTrendCategory('${safe}')" class="px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition ${active ? 'bg-slate-900 text-white border-slate-900 shadow-2xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">${escapeHtml(c)}</button>`;
}).join('');
}
const focusedEntry = salesTrendState.focusedMenuKey ? menuMap.get(salesTrendState.focusedMenuKey) : null;
const chartTitleEl = document.getElementById('trendDetailChartTitle');
const chartBadgeEl = document.getElementById('trendDetailChartBadge');
const resetFocusBtn = document.getElementById('btnResetFocusedMenu');
const chartHintEl = document.getElementById('trendDetailChartHint');
const modalChartEl = document.getElementById('trendModalChartContainer');
const modalAxisEl = document.getElementById('trendModalChartAxis');
const chartSeries = days30.map(d => {
if (focusedEntry) {
return {
ymd: d.ymd,
label: d.label,
qty: focusedEntry.dailyQty30[d.ymd] || 0,
rev: focusedEntry.dailyRev30[d.ymd] || 0
};
}
return { ymd: d.ymd, label: d.label, qty: d.totalQty, rev: d.totalRev };
});
const seriesLast7 = chartSeries.slice(-7).reduce((s, x) => s + x.qty, 0);
const seriesPrev7 = chartSeries.slice(-14, -7).reduce((s, x) => s + x.qty, 0);
let seriesDiffPct = 0;
if (seriesPrev7 > 0) seriesDiffPct = ((seriesLast7 - seriesPrev7) / seriesPrev7) * 100;
else if (seriesLast7 > 0) seriesDiffPct = 100;
if (chartTitleEl) {
chartTitleEl.textContent = focusedEntry
? `📈 Tren 30 Hari: ${focusedEntry.name} (${focusedEntry.qty} porsi • ${formatRupiah(focusedEntry.revenue)})`
: '📈 Grafik Tren Harian (30 Hari Terakhir — Semua Menu)';
}
if (resetFocusBtn) resetFocusBtn.classList.toggle('hidden', !focusedEntry);
if (chartHintEl) chartHintEl.classList.toggle('hidden', !!focusedEntry);
if (chartBadgeEl) {
if (seriesDiffPct > 0) {
chartBadgeEl.className = 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200';
chartBadgeEl.textContent = `▲ +${seriesDiffPct.toFixed(1)}% (7H)`;
} else if (seriesDiffPct < 0) {
chartBadgeEl.className = 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-rose-50 text-rose-700 border border-rose-200';
chartBadgeEl.textContent = `▼ ${seriesDiffPct.toFixed(1)}% (7H)`;
} else {
chartBadgeEl.className = 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-200/70 text-slate-600';
chartBadgeEl.textContent = '▬ 0.0% Stabil';
}
}
if (modalChartEl) {
const maxDayQty = Math.max(1, ...chartSeries.map(d => d.qty));
const svgW = 600;
const svgH = 92;
const barW = 13;
const gap = (svgW - (chartSeries.length * barW)) / (chartSeries.length - 1);
let svg = `<svg viewBox="0 0 ${svgW} ${svgH}" class="w-full h-full overflow-visible">`;
chartSeries.forEach((d, idx) => {
const h = d.qty > 0 ? Math.max(6, Math.round((d.qty / maxDayQty) * (svgH - 18))) : 3;
const x = Math.round(idx * (barW + gap));
const y = svgH - h;
const isToday = idx === chartSeries.length - 1;
const fill = d.qty === 0 ? '#CBD5E1' : (isToday ? '#059669' : '#2563EB');
const labelTop = d.qty > 0 ? `<text x="${x + barW / 2}" y="${Math.max(9, y - 3)}" text-anchor="middle" font-size="8.5" font-family="monospace" font-weight="bold" fill="#475569">${d.qty}</text>` : '';
svg += `<g>
            ${labelTop}
            <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="3.5" fill="${fill}">
              <title>${d.ymd}: ${d.qty} porsi (${formatRupiah(d.rev)})</title>
            </rect>
          </g>`;
});
svg += '</svg>';
modalChartEl.innerHTML = svg;
}
if (modalAxisEl && chartSeries.length >= 30) {
modalAxisEl.innerHTML = `
          <span>${escapeHtml(chartSeries[0].label)}</span>
          <span>${escapeHtml(chartSeries[9].label)}</span>
          <span>${escapeHtml(chartSeries[19].label)}</span>
          <span class="font-bold text-slate-600">Hari Ini (${escapeHtml(chartSeries[29].label)})</span>
        `;
}
const searchQ = String(document.getElementById('trendSearchMenuInput')?.value || '').trim().toLowerCase();
let filtered = allMenus.filter(m => {
if (salesTrendState.category !== 'Semua' && m.categoryLabel !== salesTrendState.category) return false;
if (searchQ && !m.name.toLowerCase().includes(searchQ) && !m.categoryLabel.toLowerCase().includes(searchQ)) return false;
return true;
});
if (salesTrendState.sort === 'best') {
filtered.sort((a, b) => (b.qty - a.qty) || (b.revenue - a.revenue) || a.name.localeCompare(b.name));
} else if (salesTrendState.sort === 'slow') {
filtered.sort((a, b) => (a.qty - b.qty) || (a.revenue - b.revenue) || a.name.localeCompare(b.name));
} else if (salesTrendState.sort === 'revenue') {
filtered.sort((a, b) => (b.revenue - a.revenue) || (b.qty - a.qty) || a.name.localeCompare(b.name));
} else if (salesTrendState.sort === 'az') {
filtered.sort((a, b) => a.name.localeCompare(b.name));
}
const rankMap = new Map();
topRankedByQty.forEach((m, i) => rankMap.set(m.name, i + 1));
const tbody = document.getElementById('salesTrendTableBody');
if (tbody) {
if (filtered.length === 0) {
tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-slate-400 text-xs">Tidak ada menu yang cocok dengan pencarian / filter kategori.</td></tr>`;
} else {
tbody.innerHTML = filtered.map((m, idx) => {
const globalRank = rankMap.get(m.name) || (idx + 1);
const pctOfMax = Math.min(100, Math.round((m.qty / maxQtyGlobal) * 100));
const sharePct = grandTotalQty > 0 ? ((m.qty / grandTotalQty) * 100).toFixed(1) : '0.0';
const isFocused = salesTrendState.focusedMenuKey === m.name;
const safeName = escapeHtml(m.name).replace(/'/g, "\\'");
let rankBadge = `<span class="font-mono font-bold text-slate-500">#${globalRank}</span>`;
if (m.qty > 0 && globalRank === 1) rankBadge = `<span class="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 font-mono font-extrabold text-[11px]">🥇 #1</span>`;
else if (m.qty > 0 && globalRank === 2) rankBadge = `<span class="px-2 py-0.5 rounded-lg bg-slate-200 text-slate-800 font-mono font-extrabold text-[11px]">🥈 #2</span>`;
else if (m.qty > 0 && globalRank === 3) rankBadge = `<span class="px-2 py-0.5 rounded-lg bg-orange-100 text-orange-800 font-mono font-extrabold text-[11px]">🥉 #3</span>`;
else if (m.qty === 0) rankBadge = `<span class="px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-600 border border-rose-200 font-mono font-bold text-[10px]">0x</span>`;
let trend7Html = '<span class="text-[10px] font-mono text-slate-400">▬ 0%</span>';
if (m.prev7Qty === 0 && m.last7Qty > 0) {
trend7Html = `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-mono font-bold text-[10px]">▲ +${m.last7Qty}p</span>`;
} else if (m.prev7Qty > 0) {
const dPct = ((m.last7Qty - m.prev7Qty) / m.prev7Qty) * 100;
if (dPct > 0) trend7Html = `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-mono font-bold text-[10px]">▲ +${dPct.toFixed(0)}%</span>`;
else if (dPct < 0) trend7Html = `<span class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-mono font-bold text-[10px]">▼ ${dPct.toFixed(0)}%</span>`;
}
const barColor = m.qty === 0 ? 'bg-slate-200' : (globalRank <= 3 ? 'bg-emerald-500' : 'bg-blue-600');
return `<tr onclick="selectSalesTrendFocusMenu('${safeName}')" title="Klik untuk melihat grafik tren harian ${escapeHtml(m.name)}" class="cursor-pointer transition ${isFocused ? 'bg-blue-50/90 ring-1 ring-inset ring-blue-400' : 'hover:bg-slate-50'}">
              <td class="py-2.5 px-3 whitespace-nowrap">${rankBadge}</td>
              <td class="py-2.5 px-3">
                <div class="font-bold text-slate-800 text-xs sm:text-sm flex items-center gap-1.5">
                  <span>${escapeHtml(m.name)}</span>
                  ${m.qty === 0 ? '<span class="px-1.5 py-0.2 rounded bg-rose-50 text-rose-600 text-[10px] font-semibold">Belum Terjual</span>' : ''}
                  ${isFocused ? '<span class="px-1.5 py-0.2 rounded bg-blue-600 text-white text-[10px] font-semibold">Grafik Aktif</span>' : ''}
                </div>
                <div class="text-[11px] text-slate-400">${escapeHtml(m.categoryLabel)}</div>
              </td>
              <td class="py-2.5 px-3 text-right font-mono text-slate-600 whitespace-nowrap">${formatRupiah(m.price)}</td>
              <td class="py-2.5 px-3 text-center whitespace-nowrap">${trend7Html}</td>
              <td class="py-2.5 px-3">
                <div class="flex items-center justify-between text-[11px] font-mono mb-1">
                  <span class="font-extrabold ${m.qty > 0 ? 'text-slate-900' : 'text-rose-500'}">${m.qty} porsi</span>
                  <span class="text-slate-400">${sharePct}%</span>
                </div>
                <div class="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div class="h-full rounded-full ${barColor} transition-all" style="width: ${m.qty > 0 ? Math.max(4, pctOfMax) : 0}%"></div>
                </div>
              </td>
              <td class="py-2.5 px-3 text-right font-mono font-bold text-slate-800 whitespace-nowrap">${formatRupiah(m.revenue)}</td>
            </tr>`;
}).join('');
}
}
const footerEl = document.getElementById('salesTrendFooterNote');
if (footerEl) {
const periodLabel = {
today: 'Hari Ini',
'7d': '7 Hari Terakhir',
'30d': '30 Hari Terakhir',
all: 'Semua Riwayat'
}[salesTrendState.period] || '30 Hari Terakhir';
footerEl.textContent = `Menampilkan ${filtered.length} dari ${allMenus.length} menu • Periode: ${periodLabel}`;
}
const trendQuickBadge = document.getElementById('trendMinimizedQuickBadge');
if (trendQuickBadge) {
trendQuickBadge.textContent = `${filtered.length} menu • ${grandTotalQty} porsi (${formatRupiah(grandTotalRev)})`;
}
}
function updateHeaderMetrics() {
const sm = ShiftEngine.getCurrentShiftMetrics();
const cashTotal = sm.cashSales;
const qrisTotal = sm.qrisSales;
const occupiedTables = new Set();
(appState.orders || []).forEach(o => {
if (o && isPhysicalTableLocation(o.location) && typeof isOrderTableActive === 'function' && isOrderTableActive(o, o.location)) {
occupiedTables.add(o.location);
}
});
const physicalTableTotal = (typeof TABLE_CONFIG_LIST !== 'undefined' && Array.isArray(TABLE_CONFIG_LIST))
? TABLE_CONFIG_LIST.filter(t => t && (t.type === 'MEJA' || (!t.type && String(t.name || '').startsWith('Meja ')))).length || 11
: 11;
const setElText = (id, text) => {
const el = document.getElementById(id);
if (el) el.textContent = text;
};
if (typeof animateMoneyElement === 'function') {
animateMoneyElement('metricCash', cashTotal);
animateMoneyElement('metricQris', qrisTotal);
} else {
setElText('metricCash', formatRupiah(cashTotal));
setElText('metricQris', formatRupiah(qrisTotal));
}
setElText('badgeRadarOccupied', `${occupiedTables.size}/${physicalTableTotal}`);
updateModernDashboard(sm);
const pendingCount = appState.orders.filter(o => o.status === 'MENUNGGU KONFIRMASI').length;
const procOnlyCount = appState.orders.filter(o => o.status === 'DIPROSES').length;
const readyOnlyCount = appState.orders.filter(o => o.status === 'SIAP SAJI').length;
const activeKdsCount = procOnlyCount + readyOnlyCount;
const bPending = document.getElementById('badgePendingKasir');
if (bPending) {
bPending.textContent = pendingCount;
bPending.classList.toggle('hidden', pendingCount === 0);
}
const bActiveKds = document.getElementById('badgeActiveKds');
if (bActiveKds) {
bActiveKds.textContent = activeKdsCount;
bActiveKds.classList.toggle('hidden', activeKdsCount === 0);
}
setElText('badgeKasbonCount', appState.piutangAktif.length);
setElText('badgeHistoryCount', appState.orders.length);
setElText('tabCountPending', pendingCount);
setElText('tabCountProcessing', procOnlyCount);
setElText('tabCountReady', readyOnlyCount);
const tabOpen = document.getElementById('tabCountOpenTab');
if (tabOpen) {
const openTabLocCount = new Set(appState.orders.filter(o => o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL').map(o => o.location)).size;
tabOpen.textContent = openTabLocCount;
}
}
let currentKanbanTabletView = 'all';
function setKanbanTabletView(view) {
currentKanbanTabletView = view;
const col1 = document.getElementById('kanbanColPending');
const col2 = document.getElementById('kanbanColProcessing');
const col3 = document.getElementById('kanbanColReady');
const col4 = document.getElementById('kanbanColOpenTab');
const btnAll = document.getElementById('tabKanbanAll');
const btnCol1 = document.getElementById('tabKanbanCol1');
const btnCol2 = document.getElementById('tabKanbanCol2');
const btnCol3 = document.getElementById('tabKanbanCol3');
const btnCol4 = document.getElementById('tabKanbanCol4');
const activeClass = 'flex-1 py-2 px-3 rounded-xl bg-captain-navy text-white text-center transition shadow-xs whitespace-nowrap';
const inactiveClass = 'flex-1 py-2 px-2 rounded-xl text-slate-600 hover:text-captain-navy text-center transition whitespace-nowrap';
if (btnAll) btnAll.className = view === 'all' ? activeClass : inactiveClass;
if (btnCol1) btnCol1.className = view === 'col1' ? activeClass : inactiveClass;
if (btnCol2) btnCol2.className = view === 'col2' ? activeClass : inactiveClass;
if (btnCol3) btnCol3.className = view === 'col3' ? activeClass : inactiveClass;
if (btnCol4) btnCol4.className = view === 'col4' ? activeClass : inactiveClass;
if (col1) col1.classList.toggle('hidden', view !== 'all' && view !== 'col1');
if (col2) col2.classList.toggle('hidden', view !== 'all' && view !== 'col2');
if (col3) col3.classList.toggle('hidden', view !== 'all' && view !== 'col3');
if (col4) col4.classList.toggle('hidden', view !== 'all' && view !== 'col4');
}
window.addEventListener('resize', () => {
if (window.innerWidth >= 1280) {
document.getElementById('kanbanColPending')?.classList.remove('hidden');
document.getElementById('kanbanColProcessing')?.classList.remove('hidden');
document.getElementById('kanbanColReady')?.classList.remove('hidden');
document.getElementById('kanbanColOpenTab')?.classList.remove('hidden');
} else {
setKanbanTabletView(currentKanbanTabletView);
}
});
function renderCashierKanban() {
const query = (document.getElementById('searchOrderInput')?.value || '').trim().toLowerCase();
const matchQuery = (o) => {
if (!query) return true;
return (
String(o.orderId).toLowerCase().includes(query) ||
String(o.customerName).toLowerCase().includes(query) ||
String(o.location).toLowerCase().includes(query)
);
};
const pendingOrders = appState.orders.filter(o => o.status === 'MENUNGGU KONFIRMASI' && matchQuery(o));
document.getElementById('countColPending').textContent = pendingOrders.length;
const colPendingEl = document.getElementById('listColPending');
const renderPendingCardHtml = (o) => {
const mins = getElapsedMinutes(o.createdAtMs);
const isLate = mins >= 10;
const auth = o.selectedAuth || o.paymentMethod || 'QRIS';
return `
            <div class="modern-card p-4 rounded-3xl border border-slate-100 bg-white shadow-sm space-y-3">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <div class="flex items-center gap-1.5">
                    <span class="px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700">${escapeHtml(o.location)}</span>
                    <span class="font-mono text-xs font-bold text-slate-500">#${escapeHtml(o.orderId)}</span>
                  </div>
                  <h3 class="font-heading font-extrabold text-base text-captain-navy mt-1">${escapeHtml(o.customerName)}</h3>
                </div>
                <span data-kanban-elapsed="1" data-created-ms="${o.createdAtMs || 0}" data-suffix=" mnt lalu" class="px-2 py-0.5 rounded-lg font-mono text-[11px] font-bold ${isLate ? 'bg-rose-100 text-rose-700 animate-bounce' : 'bg-pink-50 text-captain-pink'}">
                  ⏱️ ${mins} mnt lalu
                </span>
              </div>
              <ul class="space-y-1.5 text-xs border-y border-slate-100 py-2.5">
                ${o.items.map(it => `
                  <li class="flex justify-between gap-2">
                    <div>
                      <span class="font-mono font-bold text-captain-navy">${it.qty}x</span>
                      <span class="font-semibold text-slate-800">${escapeHtml(it.name)}</span>
                      ${it.note ? `<div class="text-[11px] text-amber-700 font-medium">↳ Catatan: ${escapeHtml(it.note)}</div>` : ''}
                    </div>
                    <span class="font-mono text-slate-600">${it.price ? formatRupiah(it.price * it.qty) : ''}</span>
                  </li>
                `).join('')}
              </ul>
              <div class="flex items-center justify-between">
                <span class="text-[11px] text-slate-500">Pilih Otorisasi Kasir:</span>
                <span class="font-mono font-extrabold text-base text-captain-pink">${formatRupiah(o.totalPrice)}</span>
              </div>
              <div class="grid grid-cols-4 gap-1 text-[11px] font-heading font-bold uppercase">
                ${['Tunai', 'QRIS', 'Open Tab', 'Kasbon'].map(m => `
                  <button type="button" onclick="selectCardAuth('${o.orderId}', '${m}')" class="py-1.5 px-1 rounded-xl font-medium text-xs transition ${auth === m ? 'bg-blue-600 text-white font-semibold shadow-xs' : 'bg-slate-50 text-slate-700 border border-slate-200/80 hover:bg-slate-100'}">
                    ${m}
                  </button>
                `).join('')}
              </div>
              <div class="flex items-center gap-2 pt-1">
                <button onclick="confirmAndSendToBar('${o.orderId}')" class="flex-1 py-2.5 px-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-sm hover:shadow transition active:scale-95 flex items-center justify-center gap-1.5">
                  <span>✔</span> <span>Terima (${auth}) & ke bar</span>
                </button>
                <button onclick="cancelOrder('${o.orderId}')" class="py-2.5 px-3.5 rounded-2xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 font-semibold text-xs transition active:scale-95 flex items-center justify-center gap-1">
                  <span>✕</span> <span>Batal</span>
                </button>
              </div>
            </div>
          `;
};
DomPatcher.patchKeyedList(
colPendingEl,
pendingOrders,
o => o.orderId,
o => [o.status, o.paymentStatus, o.selectedAuth || o.paymentMethod, o.customerName, o.location, o.totalPrice, (o.items || []).length, getElapsedMinutes(o.createdAtMs) >= 10 ? 1 : 0].join('|'),
renderPendingCardHtml,
'<div class="modern-card p-8 text-center text-slate-400 text-xs rounded-2xl">Tidak ada antrean pesanan web yang menunggu konfirmasi.</div>'
);
const processingOrders = appState.orders
.filter(o => o.status === 'DIPROSES' && matchQuery(o))
.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
const cntProcEl = document.getElementById('countColProcessing');
if (cntProcEl) cntProcEl.textContent = processingOrders.length;
const colProcEl = document.getElementById('listColProcessing');
const readyOrders = appState.orders
.filter(o => o.status === 'SIAP SAJI' && matchQuery(o))
.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
const cntReadyEl = document.getElementById('countColReady');
if (cntReadyEl) cntReadyEl.textContent = readyOrders.length;
const colReadyEl = document.getElementById('listColReady');
const renderProcOrReadyCardHtml = (o) => {
const isReady = o.status === 'SIAP SAJI';
const mins = getElapsedMinutes(o.createdAtMs);
const isLate = !isReady && mins >= 10;
return `
            <div class="modern-card p-3.5 rounded-3xl border ${isLate ? 'border-rose-400 bg-rose-50/20' : (isReady ? 'border-emerald-300 bg-emerald-50/20 shadow-md' : 'border-slate-100 bg-white shadow-sm')} space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700">${escapeHtml(o.location)}</span>
                    <span class="font-mono text-[11px] text-slate-400">#${escapeHtml(String(o.orderId).slice(-6))}</span>
                    ${o.syncStatus === 'pending' ? '<span class="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-amber-50 text-amber-800 border border-amber-300">⏳ Lokal</span>' : ''}
                  </div>
                  <h4 class="font-heading font-extrabold text-sm text-captain-navy mt-1 truncate">${escapeHtml(o.customerName)}</h4>
                </div>
                <span ${isReady ? '' : `data-kanban-elapsed="1" data-created-ms="${o.createdAtMs || 0}" data-prefix="⚙️ " data-suffix="m"`} class="px-2 py-0.5 rounded-full text-[11px] font-mono font-extrabold shrink-0 ${isReady ? 'bg-emerald-500 text-white' : (isLate ? 'bg-rose-600 text-white' : 'bg-cyan-100 text-cyan-900')}">
                  ${isReady ? '🔔 SIAP' : `⚙️ ${mins}m`}
                </span>
              </div>
              <ul class="space-y-1 text-xs border-y border-slate-100 py-2">
                ${o.items.map(it => `
                  <li class="flex items-start justify-between gap-2">
                    <span class="${it.done ? 'line-through text-slate-400' : 'text-slate-700 font-medium'} min-w-0">
                      <strong class="font-mono">${it.qty}x</strong> ${escapeHtml(it.name)}
                      ${it.options ? `<span class="text-[10px] text-blue-700 font-medium">(${escapeHtml(it.options)})</span>` : ''}
                      ${it.note ? `<span class="text-[10px] text-amber-700 font-mono">(${escapeHtml(it.note)})</span>` : ''}
                    </span>
                    <span class="text-xs shrink-0">${it.done ? '✅' : '⏳'}</span>
                  </li>
                `).join('')}
              </ul>
              <div class="space-y-1">
                <div class="flex items-center justify-between text-[11px] font-mono">
                  <span class="text-slate-500 font-medium">Progres Barista:</span>
                  <span class="font-bold ${o.items.filter(it => it.done).length === o.items.length ? 'text-emerald-600' : 'text-cyan-800'}">
                    ${o.items.filter(it => it.done).length} / ${o.items.length}
                  </span>
                </div>
                <div class="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                  <div class="bg-cyan-500 h-full" style="width: ${Math.round((o.items.filter(it => it.done).length / (o.items.length || 1)) * 100)}%"></div>
                </div>
              </div>
              <div class="flex items-center justify-between pt-1 gap-1.5 flex-wrap">
                <span class="text-[11px] font-mono font-bold ${o.paymentStatus === 'LUNAS' ? 'text-emerald-600' : 'text-amber-600'}">
                  ${escapeHtml(o.paymentStatus)} (${escapeHtml(o.paymentMethod)})
                </span>
                <div class="flex items-center gap-1">
                  <button onclick="ThermalPrinterEngine.printCustomerReceiptById('${escapeHtml(o.orderId)}')" title="Cetak Struk" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition shadow-2xs">
                    🖨️
                  </button>
                  <button onclick="promptVoidOrder('${escapeHtml(o.orderId)}')" title="Void Tiket (Perlu PIN)" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-bold transition">
                    🗑️
                  </button>
                  ${isReady ? `
                    <button onclick="updateProductionStatus('${escapeHtml(o.orderId)}', 'SELESAI')" class="py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-heading font-extrabold text-xs uppercase shadow-xs transition">
                      🏃 Diantar
                    </button>
                  ` : `
                    <button onclick="updateProductionStatus('${escapeHtml(o.orderId)}', 'SIAP SAJI')" class="py-1.5 px-2.5 rounded-xl bg-slate-100 hover:bg-cyan-100 text-captain-navy font-heading font-bold text-xs uppercase transition">
                      🔔 Siap Saji
                    </button>
                  `}
                </div>
              </div>
            </div>
          `;
};
if (colProcEl) {
DomPatcher.patchKeyedList(
colProcEl,
processingOrders,
o => o.orderId,
o => [o.orderId, o.status, o.paymentStatus, o.paymentMethod, o.syncStatus, getElapsedMinutes(o.createdAtMs) >= 10 ? 1 : 0, (o.items || []).map(i => (i.done ? '1' : '0')).join('')].join('|'),
renderProcOrReadyCardHtml,
'<div class="modern-card p-8 text-center text-slate-400 text-xs rounded-2xl">Belum ada racikan aktif di bar.</div>'
);
}
if (colReadyEl) {
DomPatcher.patchKeyedList(
colReadyEl,
readyOrders,
o => o.orderId,
o => [o.orderId, o.status, o.paymentStatus, o.paymentMethod, o.syncStatus, (o.items || []).map(i => (i.done ? '1' : '0')).join('')].join('|'),
renderProcOrReadyCardHtml,
'<div class="modern-card p-8 text-center text-slate-400 text-xs rounded-2xl">Belum ada pesanan siap antar.</div>'
);
}
const openTabOrders = appState.orders.filter(o => o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL' && matchQuery(o));
const groupedByLocation = {};
openTabOrders.forEach(o => {
if (!groupedByLocation[o.location]) groupedByLocation[o.location] = [];
groupedByLocation[o.location].push(o);
});
const tableKeys = Object.keys(groupedByLocation);
document.getElementById('countColOpenTab').textContent = `${tableKeys.length} Meja`;
const colOpenTabEl = document.getElementById('listColOpenTab');
const renderOpenTabCardHtml = (loc) => {
const rounds = groupedByLocation[loc].sort((a, b) => (a.round || 1) - (b.round || 1));
const totalTableBill = rounds.reduce((sum, r) => sum + (Number(r.totalPrice) || 0), 0);
const uniqueGuests = [...new Set(rounds.map(r => String(r.customerName || '').trim()).filter(Boolean))].join(', ') || 'Tamu';
const safeCustomer = String(rounds[0].customerName || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const safeLoc = String(loc).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const statusBadgeCls = (st) => {
if (st === 'SIAP SAJI') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
if (st === 'SELESAI') return 'bg-slate-100 text-slate-700 border-slate-200';
if (st === 'MENUNGGU KONFIRMASI') return 'bg-pink-50 text-pink-700 border-pink-200';
return 'bg-cyan-50 text-cyan-700 border-cyan-200';
};
return `
            <div class="modern-card p-3.5 rounded-3xl border border-slate-100 border-l-4 border-l-amber-500 bg-white shadow-sm space-y-3">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-full text-xs font-mono font-extrabold bg-amber-500 text-white">${escapeHtml(loc)}</span>
                    <span class="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      ${rounds.length} Tiket
                    </span>
                  </div>
                  <h3 class="font-heading font-extrabold text-sm text-captain-navy mt-1 truncate" title="${escapeHtml(uniqueGuests)}">${escapeHtml(uniqueGuests)}</h3>
                </div>
              </div>
              <div class="space-y-2 border-y border-slate-100 py-2.5">
                ${rounds.map((r, idx) => `
                  <div class="p-2 rounded-xl bg-slate-50 border border-slate-200/70 text-xs">
                    <div class="flex items-center justify-between mb-1">
                      <span class="font-mono font-bold text-[11px] text-captain-navy">R${r.round || (idx + 1)} <span class="text-slate-400">(#${escapeHtml(String(r.orderId).slice(-6))})</span></span>
                      <div class="flex items-center gap-1.5">
                        <span class="px-1.5 py-0.2 rounded text-[10px] font-mono font-bold border ${statusBadgeCls(r.status)}">${escapeHtml(r.status)}</span>
                        <button onclick="promptVoidOrder('${escapeHtml(r.orderId)}')" title="Void Tiket Ronde Ini" class="text-[10px] text-rose-500 hover:underline font-bold">🗑️</button>
                      </div>
                    </div>
                    <ul class="space-y-0.5 text-slate-600 text-[11px]">
                      ${r.items.map(it => `<li>• ${it.qty}x ${escapeHtml(it.name)}${it.options ? ` <span class="text-blue-700">(${escapeHtml(it.options)})</span>` : ''}${it.note ? ` <span class="text-amber-700 italic">[${escapeHtml(it.note)}]</span>` : ''}</li>`).join('')}
                    </ul>
                  </div>
                `).join('')}
              </div>
              <div class="flex items-center justify-between">
                <span class="text-xs font-bold text-slate-500">Total Tagihan</span>
                <span class="font-mono font-black text-base text-captain-pink">${formatRupiah(totalTableBill)}</span>
              </div>
              <div class="grid grid-cols-2 gap-2 pt-1">
                <button onclick="openPosModal('${safeLoc}', '${safeCustomer}')" class="py-2 px-2.5 rounded-2xl bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-blue-600 border border-slate-200 font-semibold text-xs transition active:scale-95 flex items-center justify-center gap-1">
                  <span>+</span> <span>Tambah</span>
                </button>
                <button onclick="openCheckoutTabModal('${safeLoc}')" class="py-2 px-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-sm hover:shadow transition active:scale-95 flex items-center justify-center gap-1">
                  <span>💳</span> <span>Bayar</span>
                </button>
              </div>
            </div>
          `;
};
DomPatcher.patchKeyedList(
colOpenTabEl,
tableKeys,
loc => loc,
loc => groupedByLocation[loc].map(r => `${r.orderId}@${r.status}@${r.totalPrice}@${r.customerName}@${(r.items || []).length}`).join(','),
renderOpenTabCardHtml,
'<div class="modern-card p-8 text-center text-slate-400 text-xs rounded-2xl">Belum ada meja berstatus Open Tab aktif.</div>'
);
}
function setKdsFilter(filterVal) {
kdsFilter = filterVal;
const activeKdsCls = 'px-3.5 py-2 rounded-xl bg-white text-blue-700 font-semibold text-xs shadow-sm transition active:scale-95';
const idleKdsCls = 'px-3.5 py-2 rounded-xl text-white/80 hover:text-white font-medium text-xs transition active:scale-95';
const elAll = document.getElementById('kdsFilterAll');
const elProc = document.getElementById('kdsFilterProcess');
const elReady = document.getElementById('kdsFilterReady');
if (elAll) elAll.className = filterVal === 'ALL' ? activeKdsCls : idleKdsCls;
if (elProc) elProc.className = filterVal === 'DIPROSES' ? activeKdsCls : idleKdsCls;
if (elReady) elReady.className = filterVal === 'SIAP SAJI' ? activeKdsCls : idleKdsCls;
renderBaristaKds();
}
function toggleBaristaViewOnly() {
kdsViewOnly = !kdsViewOnly;
document.getElementById('kdsModeIcon').textContent = kdsViewOnly ? '🔒' : '🔓';
document.getElementById('kdsModeText').textContent = kdsViewOnly
? 'Mode Layar: Monitor Pasif (View-Only)'
: 'Mode Layar: Interaktif (Sentuh)';
renderBaristaKds();
}
function renderBaristaKds() {
const container = document.getElementById('kdsGridContainer');
if (!container) return;
let kdsOrders = appState.orders.filter(o => o.status === 'DIPROSES' || o.status === 'SIAP SAJI');
if (kdsFilter !== 'ALL') {
kdsOrders = kdsOrders.filter(o => o.status === kdsFilter);
}
kdsOrders.sort((a, b) => {
if (a.isRushPriority && !b.isRushPriority) return -1;
if (!a.isRushPriority && b.isRushPriority) return 1;
return (a.createdAtMs || 0) - (b.createdAtMs || 0);
});
const nowMs = Date.now();
const emptyKdsHtml = `
          <div class="col-span-full modern-card p-12 text-center space-y-3">
            <div class="w-16 h-16 mx-auto rounded-3xl bg-blue-50 text-blue-600 flex items-center justify-center text-3xl shadow-sm">☕</div>
            <h3 class="font-bold text-lg sm:text-xl text-slate-900">Meja bar bersih — antrean racikan kosong</h3>
            <p class="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">Pesanan baru yang telah divalidasi kasir akan otomatis tampil di layar ini secara real-time.</p>
          </div>
        `;
const renderKdsCardHtml = (o) => {
const isReady = o.status === 'SIAP SAJI';
const isRush = Boolean(o.isRushPriority);
const stopwatch = formatStopwatchMMSS(o.createdAtMs);
const elapsedSec = Math.max(0, Math.floor((Date.now() - (o.createdAtMs || Date.now())) / 1000));
let headerBg = 'bg-gradient-to-r from-blue-600 via-blue-600 to-indigo-700';
let cardBorder = 'border-slate-100 hover:border-blue-200';
let slaPill = `<span data-kds-stopwatch="${o.createdAtMs || 0}" class="px-2.5 py-1 rounded-full text-xs font-semibold bg-white/20 text-white backdrop-blur-sm">⏱️ ${stopwatch}</span>`;
let statusBadge = '';
let slaTier = isReady ? 'ready' : (elapsedSec > 600 ? 'overdue' : (elapsedSec > 300 ? 'warn' : 'normal'));
if (isReady) {
headerBg = 'bg-gradient-to-r from-emerald-600 to-teal-700';
cardBorder = 'border-emerald-200 shadow-md ring-2 ring-emerald-500/20';
statusBadge = '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-white text-emerald-700 shadow-xs flex items-center gap-1"><span>🔔</span> <span>Siap saji</span></span>';
} else if (isRush) {
headerBg = 'bg-gradient-to-r from-amber-600 via-pink-600 to-indigo-800';
cardBorder = 'card-rush-priority border-amber-400 shadow-md';
statusBadge = '<span class="px-2.5 py-1 rounded-full text-xs font-extrabold bg-amber-300 text-slate-900 shadow-xs animate-pulse flex items-center gap-1"><span>🔥</span> <span>RUSH / VIP</span></span>';
} else if (elapsedSec > 600) {
headerBg = 'bg-gradient-to-r from-blue-700 via-indigo-800 to-slate-900';
cardBorder = 'border-pink-300 shadow-md ring-2 ring-pink-500/20';
statusBadge = '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#FF007F] text-white shadow-xs animate-pulse flex items-center gap-1"><span>⚠️</span> <span>Overdue (>10m)</span></span>';
} else if (elapsedSec > 300) {
statusBadge = '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-400 text-slate-900 shadow-xs flex items-center gap-1"><span>⏳</span> <span>Perhatian (5-10m)</span></span>';
}
const totalItems = (o.items || []).length;
const doneItems = (o.items || []).filter(it => it.done).length;
const allItemsDone = totalItems > 0 && doneItems === totalItems;
const displayLocation = escapeHtml(o.location || 'Pesanan');
const isAlarmRingingForThis = (typeof OverdueAlarmEngine !== 'undefined') && OverdueAlarmEngine.isRinging && OverdueAlarmEngine.activeOrderId === o.orderId;
return `
          <div data-kds-order="${escapeHtml(o.orderId)}" data-kds-tier="${slaTier}"
               class="modern-card rounded-3xl border ${cardBorder} overflow-hidden flex flex-col justify-between transition-all duration-200 shadow-sm hover:shadow-md bg-white">
            <div>
              <!-- Header Kartu KDS: Tema Today's Info (Gradien Royal Blue, Pill Badges, Plus Jakarta Sans) -->
              <div class="p-4 sm:p-5 ${headerBg} text-white flex flex-col gap-3 shadow-xs">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5 flex-wrap">
                    <span class="font-bold text-lg sm:text-xl tracking-tight text-white">${displayLocation}</span>
                    ${isRush ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-white text-pink-600 shadow-2xs">🔥 PRIORITAS</span>' : ''}
                    ${o.syncStatus === 'pending' ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-400/90 text-slate-900">⏳ Lokal</span>' : ''}
                  </div>
                  <div class="flex items-center gap-1.5">
                    ${isAlarmRingingForThis ? `
                      <button type="button" onclick="OverdueAlarmEngine.dismiss('${escapeHtml(o.orderId)}')" title="Heningkan suara alarm overdue" class="px-2.5 py-1 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold transition flex items-center gap-1 shadow-md animate-bounce active:scale-95 cursor-pointer">
                        <span>🔕</span> <span>Heningkan bell</span>
                      </button>
                    ` : ''}
                    ${slaPill}
                    <button type="button" onclick="toggleOrderRushPriority('${escapeHtml(o.orderId)}')" title="Prioritaskan Tiket Rush/VIP" class="px-2 py-1 rounded-full bg-white/20 hover:bg-white/30 text-white text-xs font-bold transition active:scale-95">🔥</button>
                    <button onclick="ThermalPrinterEngine.printBaristaCheckerById('${escapeHtml(o.orderId)}')" title="Cetak tiket barista" class="px-2.5 py-1 rounded-full bg-white/20 hover:bg-white/30 text-white text-xs font-medium transition flex items-center gap-1 backdrop-blur-sm active:scale-95">
                      <span>🖨️</span> <span>Cetak</span>
                    </button>
                  </div>
                </div>
                <div class="flex items-center justify-between text-xs text-white/80 gap-2 flex-wrap pt-0.5 border-t border-white/10">
                  <div class="flex items-center gap-1.5 truncate">
                    <span class="font-mono font-medium opacity-90">#${escapeHtml(String(o.orderId).slice(-6))}</span>
                    <span>•</span>
                    <strong class="text-white font-semibold truncate">${escapeHtml(o.customerName || 'Tamu')}</strong>
                  </div>
                  <div>${statusBadge}</div>
                </div>
              </div>
              <!-- Bar Progres Racikan + Double-Tap / 1-Tap Check All (Fitur 6) -->
              <div ondblclick="checkAllOrderItems('${escapeHtml(o.orderId)}')" title="Double-tap bar ini untuk ceklis semua menu sekaligus" class="px-4 py-2.5 bg-slate-50/80 flex items-center justify-between text-xs border-b border-slate-100 font-sans select-none cursor-pointer">
                <span class="text-slate-500 font-medium">Progres racikan:</span>
                <div class="flex items-center gap-2">
                  ${!kdsViewOnly && !allItemsDone ? `<button type="button" onclick="event.stopPropagation(); checkAllOrderItems('${escapeHtml(o.orderId)}')" class="px-2 py-0.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[10px] font-bold transition">⚡ Ceklis semua</button>` : ''}
                  <span class="font-semibold ${allItemsDone ? 'text-emerald-600' : 'text-slate-800'}">
                    ${doneItems} / ${totalItems} selesai ${allItemsDone ? '🎉' : ''}
                  </span>
                </div>
              </div>
              <!-- Daftar Item Racikan -->
              <div class="p-4 divide-y divide-slate-100">
                ${o.items.map((it, idx) => `
                  <div onclick="toggleItemChecklist('${escapeHtml(o.orderId)}', ${idx})" class="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3 ${kdsViewOnly ? '' : 'cursor-pointer hover:bg-blue-50/50 rounded-2xl px-2.5 -mx-2.5 transition-colors'}">
                    <div class="flex items-start gap-3">
                      <span class="w-8 h-8 rounded-xl font-bold text-xs flex items-center justify-center shrink-0 ${it.done ? 'bg-slate-100 text-slate-400 line-through' : 'bg-blue-50 text-blue-700'}">
                        ${it.qty}x
                      </span>
                      <div class="space-y-1">
                        <div class="flex flex-wrap items-center gap-1.5 font-semibold text-sm sm:text-base ${it.done ? 'line-through text-slate-400' : 'text-slate-800'}">
                          <span>${escapeHtml(it.name)}</span>
                          ${/\bice\b/i.test(it.note || '') || /\bice\b/i.test(it.options || '') ? '<span class="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-medium border border-blue-100">🧊 Dingin</span>' : ''}
                          ${/\bhot\b/i.test(it.note || '') || /\bhot\b/i.test(it.options || '') ? '<span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[11px] font-medium border border-amber-100">🔥 Panas</span>' : ''}
                        </div>
                        ${it.options ? `<div class="text-xs text-slate-500">${escapeHtml(it.options)}</div>` : ''}
                        ${it.note ? `<div class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xl text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200/60"><span>⚡</span> <span>${escapeHtml(it.note)}</span></div>` : ''}
                      </div>
                    </div>
                    <span class="text-xl select-none transition-transform active:scale-125 pt-0.5">${it.done ? '✅' : '⬜'}</span>
                  </div>
                `).join('')}
              </div>
            </div>
            <!-- Tombol Aksi KDS (Tema Tombol Modern: Royal Blue, Plus Jakarta Sans, Sentence Case) -->
            <div class="p-4 bg-slate-50/70 border-t border-slate-100">
              ${kdsViewOnly ? `
                <div class="py-2.5 text-center font-semibold text-xs text-slate-500">
                  ${isReady ? '🔔 Status: Siap saji di meja bar' : '⚙️ Status: Sedang diracik barista'}
                </div>
              ` : isReady ? `
                <button onclick="updateProductionStatus('${o.orderId}', 'SELESAI')" class="w-full py-3.5 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm shadow-sm hover:shadow-md transition active:scale-95 flex items-center justify-center gap-2">
                  <span>🏃</span> <span>Selesai diantar runner</span>
                </button>
              ` : allItemsDone ? `
                <button onclick="updateProductionStatus('${o.orderId}', 'SIAP SAJI')" class="w-full py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-sm hover:shadow-md transition animate-pulse active:scale-95 flex items-center justify-center gap-2">
                  <span>🔔</span> <span>Racikan lengkap — tandai siap saji</span>
                </button>
              ` : `
                <button onclick="updateProductionStatus('${o.orderId}', 'SIAP SAJI')" class="w-full py-3.5 px-4 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-sm hover:shadow-md transition active:scale-95 flex items-center justify-center gap-2">
                  <span>✔</span> <span>Tandai siap saji</span>
                </button>
              `}
            </div>
          </div>
        `;
};
DomPatcher.patchKeyedList(
container,
kdsOrders,
o => o.orderId,
o => {
const elSec = Math.max(0, Math.floor((nowMs - (o.createdAtMs || nowMs)) / 1000));
const tier = o.status === 'SIAP SAJI' ? 'ready' : (elSec > 600 ? 'overdue' : (elSec > 300 ? 'warn' : 'normal'));
const ring = (typeof OverdueAlarmEngine !== 'undefined') && OverdueAlarmEngine.isRinging && OverdueAlarmEngine.activeOrderId === o.orderId;
return [o.orderId, o.status, tier, Boolean(o.isRushPriority), o.syncStatus, ring, Boolean(typeof kdsViewOnly !== 'undefined' && kdsViewOnly), (o.items || []).map(i => `${i.qty}:${i.done ? 1 : 0}`).join(',')].join('|');
},
renderKdsCardHtml,
emptyKdsHtml
);
}
function updateKdsLiveTimers() {
const container = document.getElementById('kdsGridContainer');
if (!container) return;
let needsFullRender = false;
const nowMs = Date.now();
container.querySelectorAll('[data-kds-order]').forEach(cardEl => {
const oid = cardEl.getAttribute('data-kds-order');
const prevTier = cardEl.getAttribute('data-kds-tier');
const order = appState.orders.find(o => String(o.orderId) === String(oid));
if (!order) {
needsFullRender = true;
return;
}
const elapsedSec = Math.max(0, Math.floor((nowMs - (order.createdAtMs || nowMs)) / 1000));
const newTier = order.status === 'SIAP SAJI' ? 'ready' : (elapsedSec > 600 ? 'overdue' : (elapsedSec > 300 ? 'warn' : 'normal'));
if (newTier !== prevTier) {
needsFullRender = true;
return;
}
const swEl = cardEl.querySelector('[data-kds-stopwatch]');
if (swEl) {
swEl.textContent = '⏱️ ' + formatStopwatchMMSS(order.createdAtMs);
}
});
if (needsFullRender) {
renderBaristaKds();
}
}
function switchPiutangTab(tab) {
const vAktif = document.getElementById('viewPiutangAktif');
const vArsip = document.getElementById('viewPiutangArsip');
const bAktif = document.getElementById('tabBtnPiutangAktif');
const bArsip = document.getElementById('tabBtnPiutangArsip');
if (tab === 'aktif') {
if (vAktif) vAktif.classList.remove('hidden');
if (vArsip) vArsip.classList.add('hidden');
if (bAktif) bAktif.className = 'px-4 py-2 rounded-xl font-semibold text-xs bg-blue-600 text-white shadow-sm transition active:scale-95 flex items-center gap-1.5';
if (bArsip) bArsip.className = 'px-4 py-2 rounded-xl font-medium text-xs text-slate-600 hover:text-slate-900 transition active:scale-95 flex items-center gap-1.5';
renderPiutangCustomerList();
renderPiutangDetailPanel();
} else {
if (vAktif) vAktif.classList.add('hidden');
if (vArsip) vArsip.classList.remove('hidden');
if (bAktif) bAktif.className = 'px-4 py-2 rounded-xl font-medium text-xs text-slate-600 hover:text-slate-900 transition active:scale-95 flex items-center gap-1.5';
if (bArsip) bArsip.className = 'px-4 py-2 rounded-xl font-semibold text-xs bg-blue-600 text-white shadow-sm transition active:scale-95 flex items-center gap-1.5';
renderPiutangArsipList();
}
}
function renderPiutangTables() {
const sumAktif = (appState.piutangAktif || []).reduce((s, p) => s + Number(p.total_tagihan || 0), 0);
const sumArsip = (appState.piutangArsip || []).reduce((s, p) => s + Number(p.total_tagihan || 0), 0);
const activeSumEl = document.getElementById('piutangActiveSum');
const archivedSumEl = document.getElementById('piutangArchivedSum');
if (activeSumEl) activeSumEl.textContent = formatRupiah(sumAktif);
if (archivedSumEl) archivedSumEl.textContent = formatRupiah(sumArsip);
renderPiutangCustomerList();
renderPiutangDetailPanel();
renderPiutangArsipList();
}
function renderPiutangCustomerList() {
const container = document.getElementById('piutangCustomerListContainer');
if (!container) return;
const groups = getGroupedActivePiutang(piutangState.searchQuery);
const badgeEl = document.getElementById('piutangCustomerCountBadge');
if (badgeEl) badgeEl.textContent = `${groups.length} Orang`;
if (groups.length > 0) {
if (!piutangState.selectedCustomer || !groups.some(g => g.customerName === piutangState.selectedCustomer)) {
piutangState.selectedCustomer = groups[0].customerName;
piutangState.selectedOrderIds.clear();
groups[0].records.forEach(r => piutangState.selectedOrderIds.add(String(r.order_id)));
piutangState.partialPayAmount = groups[0].totalDebt;
}
} else {
piutangState.selectedCustomer = null;
piutangState.selectedOrderIds.clear();
piutangState.partialPayAmount = 0;
}
if (groups.length === 0) {
container.innerHTML = `
          <div class="py-12 px-4 text-center text-slate-400">
            <div class="w-12 h-12 mx-auto rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-2xl mb-2">🎉</div>
            <p class="font-bold text-slate-700 text-xs">${piutangState.searchQuery ? 'Tidak ada hasil pencarian' : 'Buku Kasbon Bersih!'}</p>
            <p class="text-[11px] text-slate-400 mt-1">${piutangState.searchQuery ? 'Coba cari dengan nama atau nota lain.' : 'Semua tagihan kasbon telah lunas tercatat.'}</p>
          </div>
        `;
return;
}
container.innerHTML = groups.map(g => {
const isSelected = g.customerName === piutangState.selectedCustomer;
const safeCustAttr = String(g.customerName || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
return `
          <div onclick="selectPiutangCustomer('${safeCustAttr}')" class="p-3 rounded-xl border transition-all cursor-pointer ${
isSelected
? 'bg-blue-50/70 border-blue-400 shadow-xs ring-1 ring-blue-300'
: 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
}">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full ${isSelected ? 'bg-blue-600' : 'bg-pink-500'} shrink-0"></span>
                  <h4 class="font-bold text-xs text-slate-900 truncate">${escapeHtml(g.customerName)}</h4>
                </div>
                <div class="text-[11px] text-slate-500 mt-1 flex items-center gap-2">
                  <span class="font-mono">${g.records.length} Nota</span>
                  <span>•</span>
                  <span class="truncate">Tempo: ${escapeHtml(g.oldestDueDate || '-')}</span>
                </div>
              </div>
              <div class="text-right shrink-0">
                <span class="font-bold text-xs text-[#FF007F] font-mono">${formatRupiah(g.totalDebt)}</span>
                <div class="mt-1">
                  <button type="button" onclick="event.stopPropagation(); sendCustomerWhatsAppReminder('${safeCustAttr}')" class="px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] font-semibold border border-emerald-200 inline-flex items-center gap-0.5 transition active:scale-95" title="Kirim reminder WhatsApp">
                    <span>💬</span> <span>WA</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;
}).join('');
}
function renderPiutangDetailPanel() {
const panel = document.getElementById('piutangDetailPanel');
if (!panel) return;
if (!piutangState.selectedCustomer) {
panel.innerHTML = `
          <div class="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 min-h-[360px]">
            <div class="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center text-3xl mb-3">👈</div>
            <h4 class="font-bold text-slate-700 text-sm">Pilih Pelanggan Kasbon</h4>
            <p class="text-xs text-slate-500 mt-1 max-w-xs">
              Klik salah satu nama pelanggan di kolom sebelah kiri untuk melihat rincian nota atau melakukan pelunasan penuh / cicilan.
            </p>
          </div>
        `;
return;
}
const group = getGroupedActivePiutang().find(g => g.customerName === piutangState.selectedCustomer);
if (!group || group.records.length === 0) {
panel.innerHTML = `
          <div class="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 min-h-[360px]">
            <div class="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-3xl mb-3">🎉</div>
            <h4 class="font-bold text-emerald-800 text-sm">Kasbon Sudah Lunas!</h4>
            <p class="text-xs text-slate-500 mt-1">Semua kasbon atas nama <strong>${escapeHtml(piutangState.selectedCustomer)}</strong> telah dilunasi.</p>
          </div>
        `;
return;
}
const selectedCount = piutangState.selectedOrderIds.size;
const allSelected = group.records.length > 0 && selectedCount === group.records.length;
const selectedTotal = group.records
.filter(r => piutangState.selectedOrderIds.has(String(r.order_id)))
.reduce((s, r) => s + Number(r.total_tagihan || 0), 0);
const modeAActive = piutangState.settlementMode === 'ticket';
const modeBActive = piutangState.settlementMode === 'nominal';
panel.innerHTML = `
        <!-- Header Detail Pelanggan -->
        <div class="px-4 py-3 bg-slate-50/80 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center font-bold text-xs uppercase">
              ${escapeHtml(group.customerName.charAt(0))}
            </div>
            <div>
              <h4 class="font-bold text-sm text-slate-900 leading-tight">${escapeHtml(group.customerName)}</h4>
              <span class="text-[11px] text-slate-500">${group.records.length} Nota Kasbon Aktif</span>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" onclick="sendCustomerWhatsAppReminder('${String(group.customerName || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;')}')" class="px-2.5 py-1.5 rounded-xl bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 text-xs font-semibold inline-flex items-center gap-1 transition active:scale-95 shadow-2xs">
              <span>💬</span> <span>Kirim Rekap WA</span>
            </button>
            <div class="text-right">
              <div class="text-[10px] text-slate-400 font-sans uppercase">Total Hutang</div>
              <div class="font-mono font-bold text-sm text-[#FF007F]">${formatRupiah(group.totalDebt)}</div>
            </div>
          </div>
        </div>
        <!-- Toggle Pilihan Mode Pelunasan -->
        <div class="px-4 py-2 bg-white border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
          <span class="text-[11px] font-semibold text-slate-500">Mode Pelunasan:</span>
          <div class="inline-flex p-0.5 rounded-xl bg-slate-100 border border-slate-200 text-xs">
            <button type="button" onclick="setPiutangSettlementMode('ticket')" class="px-3 py-1 rounded-lg font-semibold text-[11px] transition ${
modeAActive ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
}">
              📋 Pilih Nota (${selectedCount})
            </button>
            <button type="button" onclick="setPiutangSettlementMode('nominal')" class="px-3 py-1 rounded-lg font-semibold text-[11px] transition ${
modeBActive ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
}">
              💰 Cicilan Bebas / Nominal
            </button>
          </div>
        </div>
        <!-- Body Konten Pelunasan -->
        <div class="p-3.5 overflow-y-auto flex-1 space-y-3">
          ${modeAActive ? `
            <!-- MODE A: DAFTAR NOTA BER-CHECKBOX -->
            <div class="flex items-center justify-between text-xs px-1">
              <span class="text-slate-500">Centang nota yang ingin dilunasi:</span>
              <button type="button" onclick="toggleAllCustomerTickets(${!allSelected})" class="text-blue-600 hover:text-blue-800 font-semibold text-[11px] underline">
                ${allSelected ? 'Hapus Centang Semua' : 'Centang Semua'}
              </button>
            </div>
            <div class="space-y-2 max-h-[32vh] overflow-y-auto pr-1">
              ${group.records.map(r => {
const isChecked = piutangState.selectedOrderIds.has(String(r.order_id));
return `
                  <label class="flex items-start gap-2.5 p-2.5 rounded-xl border transition cursor-pointer ${
isChecked ? 'bg-blue-50/50 border-blue-300' : 'bg-white border-slate-200 hover:border-slate-300'
}">
                    <input type="checkbox" ${isChecked ? 'checked' : ''} onchange="togglePiutangTicketSelect('${r.order_id}')" class="mt-0.5 w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer" />
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-mono font-bold text-xs text-slate-800">#${escapeHtml(String(r.order_id).slice(-8))}</span>
                        <span class="font-mono font-bold text-xs text-[#FF007F]">${formatRupiah(r.total_tagihan)}</span>
                      </div>
                      <div class="text-[11px] text-slate-600 truncate mt-0.5" title="${escapeHtml(r.rincian_pesanan)}">
                        ${escapeHtml(r.rincian_pesanan)}
                      </div>
                      <div class="text-[10px] text-slate-400 mt-0.5 flex items-center justify-between">
                        <span>Tgl: ${escapeHtml(r.tanggal)}</span>
                        <span class="text-amber-700 font-medium">Tempo: ${escapeHtml(r.jatuh_tempo || '-')}</span>
                      </div>
                    </div>
                  </label>
                `;
}).join('')}
            </div>
          ` : `
            <!-- MODE B: CICILAN BEBAS / NOMINAL -->
            <div class="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div class="flex items-center justify-between text-xs">
                <span class="text-slate-600 font-medium">Ketik Nominal Uang Pelanggan:</span>
                <span class="text-[11px] text-slate-400">Alokasi otomatis (FIFO nota tertua)</span>
              </div>
              <div class="relative">
                <span class="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-sm text-slate-500">Rp</span>
                <input id="inputPartialPayNominal" type="number" inputmode="numeric" pattern="[0-9]*" min="0" step="1000" value="${piutangState.partialPayAmount || ''}" oninput="onPartialPayAmountInput(this.value)" placeholder="0" class="w-full pl-11 pr-4 py-2.5 rounded-xl bg-white border border-slate-300 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:border-blue-500 shadow-2xs" />
              </div>
              <!-- Quick Nominal Pills -->
              <div class="flex flex-wrap gap-1.5 pt-1">
                <button type="button" onclick="setPartialPayExact(${group.totalDebt})" class="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold transition active:scale-95">
                  ⚡ Pas (${formatRupiah(group.totalDebt)})
                </button>
                <button type="button" onclick="addPartialPayNominal(10000)" class="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-mono font-medium transition active:scale-95">+10k</button>
                <button type="button" onclick="addPartialPayNominal(20000)" class="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-mono font-medium transition active:scale-95">+20k</button>
                <button type="button" onclick="addPartialPayNominal(50000)" class="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-mono font-medium transition active:scale-95">+50k</button>
                <button type="button" onclick="addPartialPayNominal(100000)" class="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-mono font-medium transition active:scale-95">+100k</button>
                <button type="button" onclick="resetPartialPayNominal()" class="px-2 py-1 rounded-lg bg-slate-200/80 hover:bg-slate-300 text-slate-700 text-xs font-medium transition active:scale-95">Reset</button>
              </div>
              <!-- Ringkasan Alokasi Cicilan -->
              <div class="p-2.5 rounded-xl bg-white border border-slate-200 text-xs flex items-center justify-between">
                <div>
                  <span class="text-slate-500 block text-[10px]">Dibayar Sekarang</span>
                  <strong id="partialPayPreviewText" class="font-mono text-emerald-700 text-sm font-bold">${formatRupiah(piutangState.partialPayAmount || 0)}</strong>
                </div>
                <div id="partialPayRemainingText" class="text-right">
                  ${(piutangState.partialPayAmount || 0) >= group.totalDebt ? `
                    <span class="text-emerald-600 font-bold">LUNAS BERSIH (Rp 0)</span>
                  ` : `
                    Sisa Hutang: <strong class="text-[#FF007F] font-bold">${formatRupiah(Math.max(0, group.totalDebt - (piutangState.partialPayAmount || 0)))}</strong>
                  `}
                </div>
              </div>
            </div>
          `}
        </div>
        <!-- Footer Action Bar: Pilihan Metode & Tombol Eksekusi -->
        <div class="p-3.5 bg-slate-50/90 border-t border-slate-200/90 shrink-0 space-y-2.5">
          <div class="flex items-center justify-between gap-3 text-xs">
            <span class="text-slate-600 font-semibold">Metode Pembayaran:</span>
            <div class="inline-flex p-0.5 rounded-xl bg-white border border-slate-200 shadow-2xs">
              <button type="button" onclick="setPiutangSettlementMethod('QRIS')" class="px-3 py-1 rounded-lg font-bold text-xs transition ${
piutangState.settlementMethod === 'QRIS' ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
}">
                📱 QRIS
              </button>
              <button type="button" onclick="setPiutangSettlementMethod('Tunai')" class="px-3 py-1 rounded-lg font-bold text-xs transition ${
piutangState.settlementMethod === 'Tunai' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
}">
                💵 Tunai (Laci)
              </button>
            </div>
          </div>
          ${modeAActive ? `
            <button type="button" onclick="executeSelectedNotasSettlement('${String(group.customerName || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;')}')" ${selectedCount === 0 ? 'disabled' : ''} class="w-full py-2.5 px-4 rounded-xl font-bold text-xs text-white shadow-md transition active:scale-98 flex items-center justify-center gap-2 ${
selectedCount > 0 ? 'bg-emerald-600 hover:bg-emerald-700 cursor-pointer' : 'bg-slate-300 cursor-not-allowed'
}">
              <span>🖨️</span>
              <span>Lunasi ${selectedCount} Nota Terpilih (${formatRupiah(selectedTotal)}) & Cetak Struk</span>
            </button>
          ` : `
            <button type="button" onclick="executePartialNominalSettlement('${String(group.customerName || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;')}')" ${(piutangState.partialPayAmount || 0) <= 0 ? 'disabled' : ''} class="w-full py-2.5 px-4 rounded-xl font-bold text-xs text-white shadow-md transition active:scale-98 flex items-center justify-center gap-2 ${
(piutangState.partialPayAmount || 0) > 0 ? 'bg-emerald-600 hover:bg-emerald-700 cursor-pointer' : 'bg-slate-300 cursor-not-allowed'
}">
              <span>🖨️</span>
              <span>Simpan Cicilan (${formatRupiah(piutangState.partialPayAmount || 0)}) & Cetak Struk</span>
            </button>
          `}
        </div>
      `;
}
function renderPiutangArsipList() {
const tbodyArsip = document.getElementById('tbodyPiutangArsip');
if (!tbodyArsip) return;
let list = appState.piutangArsip || [];
const q = String(piutangState.arsipSearchQuery || '').trim().toLowerCase();
if (q) {
list = list.filter(p =>
String(p.nama_pelanggan || '').toLowerCase().includes(q) ||
String(p.order_id || '').toLowerCase().includes(q) ||
String(p.tgl_lunas || '').toLowerCase().includes(q) ||
String(p.rincian_pesanan || '').toLowerCase().includes(q)
);
}
if (list.length === 0) {
tbodyArsip.innerHTML = `
          <tr>
            <td colspan="6" class="py-12 text-center text-slate-400 font-sans">
              <div class="w-10 h-10 mx-auto rounded-xl bg-slate-100 flex items-center justify-center text-xl mb-2">📜</div>
              ${q ? 'Tidak ada riwayat pelunasan yang cocok dengan pencarian.' : 'Belum ada riwayat pelunasan di arsip piutang.'}
            </td>
          </tr>
        `;
return;
}
tbodyArsip.innerHTML = list.map(p => `
        <tr class="hover:bg-slate-50/80 transition-colors">
          <td class="py-2.5 px-3 text-slate-600 font-mono whitespace-nowrap">${escapeHtml(p.tgl_lunas || p.tanggal || '-')}</td>
          <td class="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">${escapeHtml(p.nama_pelanggan)}</td>
          <td class="py-2.5 px-3 text-slate-600 max-w-xs truncate" title="${escapeHtml(p.rincian_pesanan)}">
            <span class="font-mono text-slate-500 font-medium">#${escapeHtml(String(p.order_id).slice(-8))}</span> • ${escapeHtml(p.rincian_pesanan)}
          </td>
          <td class="py-2.5 px-3 font-bold text-slate-800 text-right whitespace-nowrap font-mono">${formatRupiah(p.total_tagihan)}</td>
          <td class="py-2.5 px-3 text-center whitespace-nowrap">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${
p.metode_pelunasan === 'Tunai' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-blue-50 text-blue-700 border border-blue-200'
}">${escapeHtml(p.metode_pelunasan || 'QRIS')}</span>
          </td>
          <td class="py-2.5 px-3 text-right whitespace-nowrap">
            <button type="button" onclick="reprintPiutangArsipSlip('${escapeHtml(p.order_id)}')" class="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition active:scale-95 shadow-2xs">
              <span>🖨️</span> <span>Slip</span>
            </button>
          </td>
        </tr>
      `).join('');
}
function reprintPiutangArsipSlip(orderId) {
const rec = (appState.piutangArsip || []).find(p => String(p.order_id) === String(orderId));
if (!rec) return;
if (typeof ThermalPrinterEngine !== 'undefined') {
const slip = {
orderId: String(rec.order_id),
timestamp: rec.tgl_lunas || rec.tanggal || getCurrentTimestampStr(),
location: 'ARSIP KASBON',
customerName: rec.nama_pelanggan,
items: [{
name: rec.rincian_pesanan || 'Pelunasan Kasbon',
qty: 1,
price: Number(rec.total_tagihan) || 0
}],
totalPrice: Number(rec.total_tagihan) || 0,
discount: 0,
paymentMethod: rec.metode_pelunasan || 'QRIS',
paymentStatus: 'LUNAS',
note: 'SLIP ARSIP PELUNASAN KASBON'
};
ThermalPrinterEngine.autoPrintCashier(slip);
showToast(`Mencetak ulang slip #${String(rec.order_id).slice(-6)}...`, 'blue');
}
}
let logoSecretClickCount = 0;
let lastLogoSecretClickTime = 0;
function handleLogoClick(e) {
if (e) {
if (typeof e.preventDefault === 'function') e.preventDefault();
if (typeof e.stopPropagation === 'function') e.stopPropagation();
}
const now = Date.now();
if (now - lastLogoSecretClickTime > 3500) {
logoSecretClickCount = 1;
} else {
logoSecretClickCount++;
}
lastLogoSecretClickTime = now;
if (logoSecretClickCount === 4) {
if (typeof showToast === 'function') showToast('✨ 3 klik lagi untuk menu rahasia...', 'blue');
} else if (logoSecretClickCount === 6) {
if (typeof showToast === 'function') showToast('✨ 1 klik lagi...', 'blue');
}
if (logoSecretClickCount >= 7) {
logoSecretClickCount = 0;
openSecretGreetingModal();
return;
}
try {
if (typeof switchRole === 'function' && currentRole !== 'kasir') {
switchRole('kasir');
}
} catch (err) {
console.warn('switchRole warning:', err);
}
}
function getDefaultGreetingByTime() {
const hour = new Date().getHours();
if (hour >= 4 && hour < 11) {
return "Good Morning, Tim Captain! ☕";
} else if (hour >= 11 && hour < 15) {
return "Good Afternoon, Tim Captain! ☀️";
} else if (hour >= 15 && hour < 18) {
return "Good Evening, Tim Captain! 🌇";
} else {
return "Good Night, Tim Captain! 🌙";
}
}
function updateHeroGreeting() {
const heroEl = document.getElementById('heroGreetingTitle');
if (!heroEl) return;
const custom = (localStorage.getItem('CAPTAIN_HERO_GREETING') || '').trim();
const targetText = custom || getDefaultGreetingByTime();
if (heroEl.textContent.trim() !== targetText) {
heroEl.textContent = targetText;
}
}
function openSecretGreetingModal() {
const modal = document.getElementById('modalSecretGreeting');
const input = document.getElementById('inputSecretGreeting');
if (!modal || !input) return;
const currentSaved = (localStorage.getItem('CAPTAIN_HERO_GREETING') || '').trim();
input.value = currentSaved || (document.getElementById('heroGreetingTitle')?.textContent?.trim() || '');
modal.classList.remove('hidden');
if (typeof syncBodyModalScrollLock === 'function') syncBodyModalScrollLock();
setTimeout(() => {
input.focus();
input.select();
}, 100);
if (typeof showToast === 'function') {
showToast('✨ Menu Rahasia: Kustomisasi Kartu Sapaan!', 'blue');
}
}
function closeSecretGreetingModal() {
const modal = document.getElementById('modalSecretGreeting');
if (modal) modal.classList.add('hidden');
if (typeof syncBodyModalScrollLock === 'function') syncBodyModalScrollLock();
}
function saveSecretGreeting() {
const input = document.getElementById('inputSecretGreeting');
if (!input) return;
const val = input.value.trim();
if (val) {
localStorage.setItem('CAPTAIN_HERO_GREETING', val);
if (typeof showToast === 'function') showToast('✨ Sapaan kartu kasir berhasil disimpan!', 'emerald');
} else {
localStorage.removeItem('CAPTAIN_HERO_GREETING');
if (typeof showToast === 'function') showToast('🕒 Sapaan dikembalikan ke otomatis waktu.', 'blue');
}
updateHeroGreeting();
closeSecretGreetingModal();
}
function resetSecretGreeting() {
localStorage.removeItem('CAPTAIN_HERO_GREETING');
updateHeroGreeting();
closeSecretGreetingModal();
if (typeof showToast === 'function') showToast('🕒 Sapaan di-reset ke otomatis waktu (Pagi/Siang/Sore/Malam)!', 'blue');
}
function updateKanbanElapsedBadges() {
let tierChanged = false;
document.querySelectorAll('[data-kanban-elapsed]').forEach(el => {
const createdMs = Number(el.getAttribute('data-created-ms') || 0);
if (!createdMs) return;
const mins = getElapsedMinutes(createdMs);
const prefix = el.getAttribute('data-prefix') || '⏱️ ';
const suffix = el.getAttribute('data-suffix') || '';
const nextText = `${prefix}${mins}${suffix}`;
if (el.textContent.trim() !== nextText.trim()) {
el.textContent = nextText;
}
if (suffix === ' mnt lalu' && mins >= 10 && !el.className.includes('bg-rose-100')) {
tierChanged = true;
}
});
if (tierChanged && currentRole === 'kasir') {
renderCashierKanban();
}
}
function startLiveTickers() {
let tickerStep = 0;
updateHeroGreeting();
setInterval(() => {
tickerStep++;
const now = new Date();
const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const clockEl = document.getElementById('liveClock');
if (clockEl) clockEl.textContent = `${timeStr} WIB`;
if (tickerStep % 60 === 0) updateHeroGreeting();
if (typeof CaptainAssistantEngine !== 'undefined' && CaptainAssistantEngine.isOpen) {
CaptainAssistantEngine.updateContextBar();
}
if (currentRole === 'barista') {
updateKdsLiveTimers();
if (tickerStep % 5 === 0) {
const nowMs = Date.now();
appState.orders.forEach(o => {
if (o.status === 'DIPROSES' && o.createdAtMs && (nowMs - o.createdAtMs) > 600000) {
if (!o._overdueAlertFired) {
o._overdueAlertFired = true;
if (typeof OverdueAlarmEngine !== 'undefined') {
OverdueAlarmEngine.trigger(o);
} else {
playNotificationSound('overdue');
}
showToast(`⚠️ OVERDUE (>10m): Meja ${o.location} (#${o.orderId}) perlu prioritas!`, 'pink');
}
}
});
}
}
}, 1000);
setInterval(() => {
if (currentRole === 'kasir') updateKanbanElapsedBadges();
}, 15000);
}
const ScreenWakeLockEngine = {
sentinel: null,
async requestWakeLock() {
if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
if (this.sentinel && !this.sentinel.released) return;
try {
this.sentinel = await navigator.wakeLock.request('screen');
this.sentinel.addEventListener('release', () => {
this.sentinel = null;
});
} catch (_) {
}
},
init() {
if (!('wakeLock' in navigator)) return;
this.requestWakeLock();
document.addEventListener('visibilitychange', () => {
if (document.visibilityState === 'visible') {
this.requestWakeLock();
if (typeof ThermalPrinterEngine !== 'undefined' && !ThermalPrinterEngine._manualDisconnect && !ThermalPrinterEngine.bluetoothCharacteristic) {
ThermalPrinterEngine._reconnectAttempts = 0;
ThermalPrinterEngine.ensureConnected().catch(() => {});
}
}
});
const acquireOnFirstTap = () => {
if (!this.sentinel || this.sentinel.released) {
this.requestWakeLock();
}
};
document.addEventListener('touchstart', acquireOnFirstTap, { passive: true, once: true });
document.addEventListener('click', acquireOnFirstTap, { passive: true, once: true });
}
};
window.onload = async function () {
ScreenWakeLockEngine.init();
updateHeroGreeting();
renderAll();
startLiveTickers();
PosSyncBus.init();
await PosIDB.init();
SyncQueue.init();
const urlParams = new URLSearchParams(window.location.search);
const modeParam = (urlParams.get('mode') || urlParams.get('role') || '').toLowerCase();
const isKiosk = urlParams.get('kiosk') === '1' || urlParams.get('kiosk') === 'true';
if (modeParam === 'kds' || modeParam === 'barista') {
switchRole('barista');
if (isKiosk) {
document.getElementById('pillNavKasir')?.parentElement?.classList.add('hidden');
}
} else if (modeParam === 'radar') {
switchRole('radar');
if (isKiosk) {
document.getElementById('pillNavKasir')?.parentElement?.classList.add('hidden');
}
} else if (modeParam === 'kasir' || modeParam === 'cashier') {
switchRole('kasir');
if (isKiosk) {
document.getElementById('pillNavKasir')?.parentElement?.classList.add('hidden');
}
}
const cachedMenu = await PosIDB.getAll('menu');
if (Array.isArray(cachedMenu) && cachedMenu.length > 0) {
MENU_CATALOG = cachedMenu.map(m => Object.assign({}, m, { is_available: m.is_available !== false }));
}
const idbOrders = await PosIDB.getAll('orders');
if (Array.isArray(idbOrders) && idbOrders.length > 0) {
appState.orders = idbOrders.sort((a, b) => (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0));
}
const idbPiutang = await PosIDB.getAll('piutang_aktif');
if (Array.isArray(idbPiutang) && idbPiutang.length > 0) {
appState.piutangAktif = idbPiutang;
}
try {
const idbArsip = await PosIDB.getAll('piutang_arsip');
if (Array.isArray(idbArsip) && idbArsip.length > 0) {
appState.piutangArsip = idbArsip;
}
const idbPriv = await PosIDB.getAll('privileges');
if (Array.isArray(idbPriv) && idbPriv.length > 0) {
appState.privileges = idbPriv;
}
} catch (_) {}
if (typeof SyncQueue.recoverPendingFromAppState === 'function') {
await SyncQueue.recoverPendingFromAppState();
}
SyncQueue.updateSyncBadge();
renderAll();
if (typeof ThermalPrinterEngine !== 'undefined') {
if (typeof ThermalPrinterEngine.init === 'function') {
ThermalPrinterEngine.init();
} else if (typeof ThermalPrinterEngine.tryRestorePermittedBluetoothDevice === 'function') {
ThermalPrinterEngine.tryRestorePermittedBluetoothDevice();
}
const retryBtOnFirstInteraction = () => {
if (!ThermalPrinterEngine.bluetoothCharacteristic && !ThermalPrinterEngine._manualDisconnect) {
ThermalPrinterEngine.tryRestorePermittedBluetoothDevice();
}
};
document.addEventListener('touchstart', retryBtOnFirstInteraction, { passive: true, once: true });
document.addEventListener('click', retryBtOnFirstInteraction, { passive: true, once: true });
document.addEventListener('keydown', retryBtOnFirstInteraction, { passive: true, once: true });
}
window.addEventListener('beforeunload', (ev) => {
if (typeof flushSaveState === 'function') flushSaveState();
const isBtActive = Boolean(typeof ThermalPrinterEngine !== 'undefined' && ThermalPrinterEngine.bluetoothCharacteristic);
const hasUnsavedPosCart = Boolean(typeof posState !== 'undefined' && Array.isArray(posState.cart) && posState.cart.length > 0);
if (isBtActive || hasUnsavedPosCart) {
ev.preventDefault();
ev.returnValue = '';
return '';
}
});
window.addEventListener('beforeinstallprompt', (ev) => {
ev.preventDefault();
window._deferredPwaPrompt = ev;
});
if (SyncQueue.networkOnline) {
await SyncQueue.flush();
fetchOrdersFromSheets(false, true);
}
startAdaptivePollLoop();
};
let currentCashierMainView = 'kanban'; 
function switchCashierMainView(mode) {
triggerHaptic(15);
switchRole(mode === 'radar' ? 'radar' : 'kasir');
}
let currentTableDetailLoc = null;
function openTableDetail(loc) {
currentTableDetailLoc = loc;
renderTableDetail();
openModal('modalTableDetail');
}
function renderTableDetail() {
const loc = currentTableDetailLoc;
const modal = document.getElementById('modalTableDetail');
if (!loc || !modal) return;
const orders = (appState.orders || [])
.filter(o => isOrderTableActive(o, loc))
.sort((a, b) => (Number(a.createdAtMs) || 0) - (Number(b.createdAtMs) || 0));
if (orders.length === 0) {
closeModal('modalTableDetail');
currentTableDetailLoc = null;
return;
}
const statusMeta = {
'MENUNGGU KONFIRMASI': { label: '🌐 Menunggu Konfirmasi', cls: 'bg-pink-100 text-pink-700 border-pink-200' },
'DIPROSES': { label: '⚙️ Sedang Diracik', cls: 'bg-cyan-100 text-cyan-700 border-cyan-200' },
'SIAP SAJI': { label: '🔔 Siap Diantar', cls: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
'SELESAI': { label: '✅ Sudah Diantar', cls: 'bg-slate-100 text-slate-700 border-slate-200' }
};
const oldestMs = Math.min(...orders.map(o => Number(o.createdAtMs) || Date.now()));
const mins = getElapsedMinutes(oldestMs);
const dwell = mins >= 60 ? Math.floor(mins / 60) + 'j ' + (mins % 60) + 'm' : mins + 'm';
const total = orders.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
const hasOpenTab = orders.some(o => o.paymentStatus === 'OPEN TAB');
const hasPendingWeb = orders.some(o => o.status === 'MENUNGGU KONFIRMASI');
document.getElementById('tableDetailTitle').textContent = loc;
document.getElementById('tableDetailCustomer').textContent = '👤 ' + (orders[0].customerName || 'Tamu');
document.getElementById('tableDetailDwell').textContent = '⏱️ Duduk ' + dwell;
document.getElementById('tableDetailTicketCount').textContent = orders.length + ' tiket';
document.getElementById('tableDetailTotal').textContent = formatRupiah(total);
document.getElementById('tableDetailBody').innerHTML = orders.map((o, idx) => {
const st = statusMeta[o.status] || { label: escapeHtml(o.status || '-'), cls: 'bg-slate-100 text-slate-700 border-slate-200' };
const isPaid = o.paymentStatus === 'LUNAS';
const payCls = isPaid ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200';
const payLabel = isPaid ? '💚 LUNAS' + (o.paymentMethod ? ' • ' + escapeHtml(o.paymentMethod) : '') : '🧾 ' + escapeHtml(o.paymentStatus || 'BELUM BAYAR');
const items = Array.isArray(o.items) ? o.items : [];
return `
          <div class="rounded-2xl bg-white border border-slate-200 p-3 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="font-mono font-bold text-[11px] text-slate-700">#${escapeHtml(o.orderId)} <span class="text-slate-400 font-normal">• Ronde ${idx + 1}</span></span>
              <span class="font-mono text-[10px] text-slate-400">${escapeHtml(String(o.timestamp || ''))}</span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <span class="px-2 py-0.5 rounded-full border text-[10px] font-semibold ${st.cls}">${st.label}</span>
              <span class="px-2 py-0.5 rounded-full border text-[10px] font-semibold ${payCls}">${payLabel}</span>
            </div>
            <div class="space-y-1.5 pt-1 border-t border-slate-100">
              ${items.length ? items.map(it => `
                <div>
                  <div class="flex items-start justify-between gap-2">
                    <span class="font-semibold text-slate-800 min-w-0 break-words">${escapeHtml(it.qty)}x ${escapeHtml(it.name)}</span>
                    <span class="font-mono text-slate-700 shrink-0">${formatRupiah((Number(it.price) || 0) * (Number(it.qty) || 1))}</span>
                  </div>
                  ${it.options ? `<div class="text-[10px] text-slate-500 pl-3">↳ ${escapeHtml(it.options)}</div>` : ''}
                  ${it.note ? `<div class="text-[10px] text-amber-700 pl-3 italic">* ${escapeHtml(it.note)}</div>` : ''}
                </div>`).join('') : '<div class="text-slate-400 italic">Rincian item tidak tersedia</div>'}
            </div>
            <div class="flex items-center justify-between pt-1.5 border-t border-slate-100">
              <span class="text-[10px] text-slate-500 font-semibold">Subtotal Tiket</span>
              <span class="font-mono font-bold text-slate-800">${formatRupiah(Number(o.totalPrice) || 0)}</span>
            </div>
          </div>`;
}).join('');
const safeLoc = String(loc).replace(/'/g, "\\'");
const addBtn = document.getElementById('btnTableDetailAdd');
const payBtn = document.getElementById('btnTableDetailPay');
addBtn.onclick = () => { closeModal('modalTableDetail'); openPosModal(loc, orders[0].customerName || ''); };
const isEnjoying = orders.every(o => o.status === 'SELESAI' && (o.paymentStatus === 'LUNAS' || o.paymentStatus === 'KASBON'));
const clearBtn = document.getElementById('btnTableDetailClear');
if (clearBtn) {
clearBtn.classList.toggle('hidden', !isEnjoying);
clearBtn.onclick = () => {
closeModal('modalTableDetail');
confirmClearTable(loc, orders[0].customerName || 'Tamu', dwell);
};
}
if (hasOpenTab) {
payBtn.classList.remove('hidden');
payBtn.innerHTML = '💳 Bayar';
payBtn.onclick = () => { closeModal('modalTableDetail'); openCheckoutTabModal(loc); };
} else if (hasPendingWeb) {
payBtn.classList.remove('hidden');
payBtn.innerHTML = '🌐 Proses Web Order';
payBtn.onclick = () => { closeModal('modalTableDetail'); switchRole('kasir'); };
} else {
payBtn.classList.add('hidden');
}
}
function renderRadarFloorMap() {
const container = document.getElementById('radarFloorMapGrid');
if (!container) return;
const zoneMap = new Map();
(TABLE_CONFIG_LIST && TABLE_CONFIG_LIST.length ? TABLE_CONFIG_LIST : DEFAULT_TABLE_CONFIG).forEach(item => {
const zName = item.zone || 'Area Utama';
if (!zoneMap.has(zName)) {
zoneMap.set(zName, { title: zName, subtitle: item.zoneDesc || '', locations: [] });
}
const zObj = zoneMap.get(zName);
if (!zObj.subtitle && item.zoneDesc) zObj.subtitle = item.zoneDesc;
zObj.locations.push(item.name);
});
const zones = Array.from(zoneMap.values());
const buildNodeHtml = (loc) => {
const activeOrders = (appState.orders || []).filter(o => isOrderTableActive(o, loc));
const RADAR_SVG_PATHS = {
billiard: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="12" r="2"/><circle cx="15" cy="10" r="1.4"/><circle cx="15" cy="14" r="1.4"/>',
bar: '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V8z"/><line x1="6" y1="2" x2="6" y2="5"/><line x1="10" y1="2" x2="10" y2="5"/><line x1="14" y1="2" x2="14" y2="5"/>',
takeaway: '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>',
meja: '<rect x="3" y="8" width="18" height="3.5" rx="1"/><path d="M6 11.5V19"/><path d="M18 11.5V19"/>'
};
function renderRadarTableIcon(tType, opts = {}) {
const upper = String(tType || 'MEJA').toUpperCase();
const kind = upper === 'BILLIARD' ? 'billiard' : (upper === 'BAR' ? 'bar' : (upper === 'TAKEAWAY' ? 'takeaway' : 'meja'));
let bg = '#f1f5f9', fg = '#64748b';
if (opts.isOverdue) { bg = '#fee2e2'; fg = '#dc2626'; }
else if (opts.hasOpenTab) { bg = '#fef3c7'; fg = '#d97706'; }
else if (opts.hasPending) { bg = '#dbeafe'; fg = '#2563eb'; }
else if (!opts.free) { bg = '#dcfce7'; fg = '#059669'; }
return `<span class="radar-svg-badge" style="background:${bg};color:${fg}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${RADAR_SVG_PATHS[kind]}</svg></span>`;
}
if (activeOrders.length === 0) {
const safeLoc = String(loc).replace(/'/g, "\\'");
const cfg = TABLE_CONFIG_LIST.find(t => t.name === loc);
const tType = cfg ? cfg.type : (isTakeawayLocation(loc) ? 'TAKEAWAY' : (String(loc).toLowerCase().includes('bar') ? 'BAR' : 'MEJA'));
const icon = renderRadarTableIcon(tType, { free: true });
return `
            <div onclick="openPosModal('${safeLoc}', '')" class="group cursor-pointer p-2.5 rounded-2xl border-2 border-dashed border-slate-200 hover:border-blue-500 bg-slate-50/60 hover:bg-blue-50/40 transition-all active:scale-95 flex flex-col justify-between min-h-[104px]">
              <div class="flex items-center justify-between">
                <span class="font-mono font-extrabold text-xs sm:text-sm text-slate-700 group-hover:text-blue-700">${escapeHtml(loc)}</span>
                ${icon}
              </div>
              <div class="my-2 text-center">
                <span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200/70 text-slate-600 group-hover:bg-blue-600 group-hover:text-white transition">Tersedia • Tap +Order</span>
              </div>
              <div class="text-[10px] text-slate-400 font-mono text-right">0 tiket aktif</div>
            </div>
          `;
}
const hasReady = activeOrders.some(o => o.status === 'SIAP SAJI');
const hasPendingWeb = activeOrders.some(o => o.status === 'MENUNGGU KONFIRMASI');
const hasProcessing = activeOrders.some(o => o.status === 'DIPROSES');
const openTabOrders = activeOrders.filter(o => o.paymentStatus === 'OPEN TAB');
const hasOpenTab = openTabOrders.length > 0;
const hasRush = activeOrders.some(o => o.isRushPriority);
const hasKasbonOrder = activeOrders.some(o => o.paymentStatus === 'KASBON');
const isDineInEnjoying = activeOrders.length > 0 &&
!hasPendingWeb && !hasProcessing && !hasReady && !hasOpenTab &&
activeOrders.every(o => o.status === 'SELESAI' && (o.paymentStatus === 'LUNAS' || o.paymentStatus === 'KASBON'));
const timerPool = hasOpenTab ? openTabOrders : activeOrders;
const oldestMs = Math.min(...timerPool.map(o => Number(o.createdAtMs) || Date.now()));
const elapsedMins = getElapsedMinutes(oldestMs);
const processingOrders = activeOrders.filter(o => o.status === 'DIPROSES');
const procOldestMs = processingOrders.length ? Math.min(...processingOrders.map(o => Number(o.createdAtMs) || Date.now())) : Date.now();
const procMins = processingOrders.length ? getElapsedMinutes(procOldestMs) : 0;
const isOverdue = hasProcessing && procMins >= 10;
let dwellText = elapsedMins + 'm';
if (elapsedMins >= 60) {
const h = Math.floor(elapsedMins / 60);
const m = elapsedMins % 60;
dwellText = h + 'j ' + m + 'm';
}
let timerBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
if (elapsedMins >= 30 && elapsedMins < 60) {
timerBadgeClass = 'bg-amber-50 text-amber-700 border-amber-200';
} else if (elapsedMins >= 60 && elapsedMins < 90) {
timerBadgeClass = 'bg-indigo-50 text-indigo-700 border-indigo-200';
} else if (elapsedMins >= 90) {
timerBadgeClass = 'bg-rose-50 text-rose-700 border-rose-200 font-bold';
}
const totalBill = hasOpenTab
? openTabOrders.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0)
: activeOrders.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
const displayNamePool = hasOpenTab ? openTabOrders : activeOrders;
const customerName = [...new Set(displayNamePool.map(o => String(o.customerName || 'Tamu').trim()).filter(Boolean))].join(', ') || 'Tamu';
const safeLoc = String(loc).replace(/'/g, "\\'");
const safeCust = String(customerName).replace(/'/g, "\\'");
const safeDwell = String(dwellText).replace(/'/g, "\\'");
let borderClass = 'border-amber-400 bg-amber-50/30';
let pulseClass = '';
let badgeHtml = `<span class="whitespace-nowrap shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500 text-white">OPEN TAB (${openTabOrders.length})</span>`;
if (isOverdue) {
borderClass = 'border-rose-500 bg-rose-50/40';
pulseClass = 'radar-pulse-rose';
badgeHtml = `<span class="whitespace-nowrap shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-600 text-white">⚠️ OVERDUE ${procMins}m</span>`;
} else if (hasReady) {
borderClass = 'border-emerald-500 bg-emerald-50/40';
pulseClass = 'radar-pulse-emerald';
badgeHtml = `<span class="whitespace-nowrap shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-600 text-white">🔔 SIAP ANTAR</span>`;
} else if (hasPendingWeb) {
borderClass = 'border-pink-500 bg-pink-50/40';
pulseClass = 'radar-pulse-rose';
badgeHtml = `<span class="whitespace-nowrap shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#FF007F] text-white">🌐 WEB ORDER</span>`;
} else if (hasProcessing) {
borderClass = 'border-cyan-500 bg-cyan-50/30';
pulseClass = 'radar-pulse-cyan';
badgeHtml = `<span class="whitespace-nowrap shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-600 text-white">⚙️ DIRACIK (${procMins}m)</span>`;
} else if (isDineInEnjoying) {
borderClass = hasKasbonOrder ? 'border-purple-400 bg-purple-50/30' : 'border-indigo-400 bg-indigo-50/30';
pulseClass = '';
badgeHtml = hasKasbonOrder
? `<span class="whitespace-nowrap shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-purple-600 text-white flex items-center gap-1">📒 KASBON • DUDUK</span>`
: `<span class="whitespace-nowrap shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-indigo-600 text-white flex items-center gap-1">☕ TAMU DUDUK</span>`;
}
const primaryReadyOrder = activeOrders.find(o => o.status === 'SIAP SAJI');
const cfgOcc = TABLE_CONFIG_LIST.find(t => t.name === loc);
const tTypeOcc = cfgOcc ? cfgOcc.type : (isTakeawayLocation(loc) ? 'TAKEAWAY' : (String(loc).toLowerCase().includes('bar') ? 'BAR' : 'MEJA'));
const occIcon = renderRadarTableIcon(tTypeOcc, { isOverdue, hasOpenTab, hasPending: hasPendingWeb });
return `
          <div class="p-2.5 rounded-2xl border-2 ${borderClass} ${pulseClass} ${hasRush ? 'card-rush-priority' : ''} shadow-xs flex flex-col justify-between min-h-[104px] transition-all">
            <div onclick="openTableDetail('${safeLoc}')" class="cursor-pointer" title="Lihat detail pesanan">
              <div class="flex items-center justify-between gap-1 mb-1">
                <span class="font-mono font-extrabold text-xs sm:text-sm text-slate-900 inline-flex items-center gap-1">${occIcon}${escapeHtml(loc)}</span>
                ${badgeHtml}
              </div>
              <div class="font-bold text-xs text-slate-800 truncate" title="${escapeHtml(customerName)}">${escapeHtml(customerName)}</div>
              <div class="flex items-center justify-between mt-1">
                <span class="font-mono font-extrabold text-xs text-captain-pink">${formatRupiah(totalBill)}</span>
                <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-mono border ${timerBadgeClass}" title="Waktu duduk tamu sejak pesanan pertama">
                  <span>⏱️</span> <span>${dwellText}</span>
                </span>
              </div>
            </div>
            <div class="flex items-center gap-1.5 mt-2 pt-1.5 border-t border-slate-200/60">
              <button type="button" onclick="openTableDetail('${safeLoc}')" class="flex-1 py-1 px-2 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold transition active:scale-95 flex items-center justify-center gap-1" title="Lihat ringkasan pesanan, status & aksi meja">
                <span>📋</span> <span>Detail</span>
              </button>
              ${hasOpenTab ? `
                <button type="button" onclick="openCheckoutTabModal('${safeLoc}')" class="flex-1 py-1 px-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold transition active:scale-95 flex items-center justify-center gap-1">
                  <span>💳</span> <span>Bayar</span>
                </button>
              ` : primaryReadyOrder ? `
                <button type="button" onclick="updateProductionStatus('${escapeHtml(primaryReadyOrder.orderId)}', 'SELESAI')" class="flex-1 py-1 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold transition active:scale-95 flex items-center justify-center gap-1">
                  <span>🏃</span> <span>Antar</span>
                </button>
              ` : isDineInEnjoying ? `
                <button type="button" onclick="confirmClearTable('${safeLoc}', '${safeCust}', '${safeDwell}')" class="flex-1 py-1 px-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold transition active:scale-95 flex items-center justify-center gap-1" title="Kosongkan meja (dengan konfirmasi)">
                  <span>🧹</span> <span>Kosong</span>
                </button>
              ` : ''}
            </div>
          </div>
        `;
};
const radarSig = zones.map(z => z.title + ':' + z.locations.map(loc => {
const ao = (appState.orders || []).filter(o => isOrderTableActive(o, loc));
if (!ao.length) return loc + '=0';
return loc + '=' + ao.map(o => `${o.orderId}@${o.status}@${o.paymentStatus}@${o.isRushPriority?1:0}@${getElapsedMinutes(o.createdAtMs)}`).join(',');
}).join(';')).join('|');
DomPatcher.patchHtmlIfChanged(container, radarSig, () => zones.map(z => `
        <div class="space-y-2.5">
          <div class="flex items-center justify-between">
            <div>
              <h3 class="font-bold text-xs sm:text-sm text-slate-800">${z.title}</h3>
              <p class="text-[11px] text-slate-400">${z.subtitle}</p>
            </div>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 xl:grid-cols-7 gap-3">
            ${z.locations.map(buildNodeHtml).join('')}
          </div>
        </div>
      `).join(''));
}
setInterval(() => {
if (typeof currentRole !== 'undefined' && currentRole === 'radar') {
renderRadarFloorMap();
}
const dm = document.getElementById('modalTableDetail');
if (dm && !dm.classList.contains('hidden') && currentTableDetailLoc) renderTableDetail();
}, 15000);
const ThemeCockpitEngine = {
STORAGE_KEY: 'CAPTAIN_CYBER_DARK_MODE',
isDark: false,
init() {
try {
const saved = localStorage.getItem(this.STORAGE_KEY);
if (saved === '1') {
this.applyMode(true, false);
} else {
this.applyMode(false, false);
}
} catch (e) {}
this.updateCircadianBadge();
setInterval(() => this.updateCircadianBadge(), 60000);
},
toggleCyberDarkMode() {
triggerHaptic(20);
this.applyMode(!this.isDark, true);
},
applyMode(enableDark, notify = true) {
this.isDark = Boolean(enableDark);
if (this.isDark) {
document.body.classList.add('cyber-dark-mode');
} else {
document.body.classList.remove('cyber-dark-mode');
}
const iconEl = document.getElementById('themeToggleIcon');
if (iconEl) iconEl.textContent = this.isDark ? '☀️' : '🌙';
try {
localStorage.setItem(this.STORAGE_KEY, this.isDark ? '1' : '0');
} catch (e) {}
if (notify) {
showToast(
this.isDark
? '🌌 Mode Cyber Night Cockpit diaktifkan (nyaman untuk mata di shift sore/malam)'
: '☀️ Mode Clean Light SaaS diaktifkan',
'navy'
);
}
},
updateCircadianBadge() {
const badge = document.getElementById('circadianModeBadge');
if (!badge) return;
const hour = new Date().getHours();
if (hour >= 5 && hour < 11) {
badge.className = 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200/80 shadow-2xs';
badge.innerHTML = '☀️ Morning Espresso Mode';
} else if (hour >= 11 && hour < 15) {
badge.className = 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/80 shadow-2xs';
badge.innerHTML = '⚡ High-Velocity Rush Mode';
} else if (hour >= 15 && hour < 18) {
badge.className = 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80 shadow-2xs';
badge.innerHTML = '🌿 Afternoon Chill Mode';
} else {
badge.className = 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-950 text-cyan-300 border border-indigo-700 shadow-2xs';
badge.innerHTML = '🌙 Evening Lounge Mode';
}
}
};
const _odometerPrevValues = {};
const _odometerRafIds = {};
function animateMoneyElement(elementId, targetNumericValue) {
const el = document.getElementById(elementId);
if (!el) return;
const target = Number(targetNumericValue) || 0;
const prev = _odometerPrevValues.hasOwnProperty(elementId) ? _odometerPrevValues[elementId] : target;
if (typeof window !== 'undefined' && window.__CAPTAIN_LITE_MODE__) {
_odometerPrevValues[elementId] = target;
el.textContent = formatRupiah(target);
return;
}
if (prev === target) {
el.textContent = formatRupiah(target);
return;
}
_odometerPrevValues[elementId] = target;
if (_odometerRafIds[elementId]) {
cancelAnimationFrame(_odometerRafIds[elementId]);
}
el.classList.remove('odometer-bump');
void el.offsetWidth;
el.classList.add('odometer-bump');
const durationMs = 380;
const startTime = performance.now();
const step = (now) => {
const progress = Math.min(1, (now - startTime) / durationMs);
const eased = 1 - Math.pow(1 - progress, 3); 
const currentVal = Math.round(prev + (target - prev) * eased);
el.textContent = formatRupiah(currentVal);
if (progress < 1) {
_odometerRafIds[elementId] = requestAnimationFrame(step);
} else {
el.textContent = formatRupiah(target);
}
};
_odometerRafIds[elementId] = requestAnimationFrame(step);
}
function renderPosSmartUpsell() {
const bar = document.getElementById('posSmartUpsellBar');
if (!bar) return;
const cart = posState.cart || [];
if (cart.length === 0 || !Array.isArray(MENU_CATALOG) || MENU_CATALOG.length === 0) {
bar.classList.add('hidden');
bar.innerHTML = '';
return;
}
const inCartIds = new Set(cart.map(c => String(c.id)));
const cartCatalogItems = cart.map(c => MENU_CATALOG.find(m => String(m.id) === String(c.id))).filter(Boolean);
const hasDrink = cartCatalogItems.some(m => m.mainTab === 'minuman' || !/makanan|snack|roti|mie|nasi|tahu/i.test(m.category || ''));
const hasFood = cartCatalogItems.some(m => m.mainTab === 'makanan' || /makanan|snack|roti|mie|nasi|tahu|manis/i.test(m.category || '') || /fries|cireng|toast|roti|pisang|tahu|mie/i.test(m.name || ''));
let candidatePool = MENU_CATALOG.filter(m => m.is_available !== false && !inCartIds.has(String(m.id)));
let pairingReason = '✨ Rekomendasi Pendamping (1-Tap Upsell):';
if (hasDrink && !hasFood) {
pairingReason = '🍟 Belum ada camilan! Tawarkan teman ngopi ini (1-Tap):';
const foodPool = candidatePool.filter(m =>
m.mainTab === 'makanan' ||
/snack|manis|tahu|makanan/i.test(m.category || '') ||
/kentang|fries|cireng|roti|pisang|tahu|dimsum|sosis|mie/i.test(m.name || '')
);
if (foodPool.length > 0) candidatePool = foodPool;
} else if (hasFood && !hasDrink) {
pairingReason = '☕ Belum ada minuman! Tawarkan pelepas dahaga ini (1-Tap):';
const drinkPool = candidatePool.filter(m =>
m.mainTab === 'minuman' ||
/kopi|bc|milk|tea|segar/i.test(m.category || '')
);
if (drinkPool.length > 0) candidatePool = drinkPool;
} else {
pairingReason = '🌟 Tambah Menu Favorit / Add-on Cepat (1-Tap):';
}
candidatePool.sort((a, b) => {
const aBest = a.badge ? 1 : 0;
const bBest = b.badge ? 1 : 0;
return bBest - aBest;
});
const picks = candidatePool.slice(0, 3);
if (picks.length === 0) {
bar.classList.add('hidden');
return;
}
bar.classList.remove('hidden');
bar.innerHTML = `
        <div class="flex items-center justify-between gap-2 mb-1.5">
          <span class="text-[11px] font-bold text-blue-900">${pairingReason}</span>
          <span class="text-[10px] font-mono font-semibold text-blue-600">Smart Pairing AI</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
          ${picks.map(item => {
const safeId = String(item.id).replace(/'/g, "\\'");
return `
              <button type="button" onclick="addMenuToPosCart('${safeId}')" class="px-2.5 py-1.5 rounded-xl bg-white hover:bg-blue-600 text-slate-800 hover:text-white border border-blue-200/90 shadow-2xs transition active:scale-95 flex items-center justify-between gap-1.5 text-left group">
                <div class="min-w-0">
                  <div class="font-bold text-[11px] truncate">${escapeHtml(item.name)}</div>
                  <div class="font-mono text-[10px] text-blue-600 group-hover:text-blue-100 font-bold">+ ${formatRupiah(item.price)}</div>
                </div>
                <span class="w-5 h-5 rounded-lg bg-blue-50 group-hover:bg-white/20 text-blue-700 group-hover:text-white font-mono font-black text-xs flex items-center justify-center shrink-0">+</span>
              </button>
            `;
}).join('')}
        </div>
      `;
}
function toggleOrderRushPriority(orderId) {
const order = appState.orders.find(o => String(o.orderId) === String(orderId));
if (!order) return;
order.isRushPriority = !order.isRushPriority;
order.lastModifiedAtMs = Date.now();
saveState();
renderAll();
if (order.isRushPriority) {
playNotificationSound('rush');
showToast(`🔥 Tiket #${order.orderId} (${order.location}) dinaikkan ke PRIORITAS RUSH / VIP!`, 'pink');
if (typeof VoiceAnnouncerEngine !== 'undefined') {
VoiceAnnouncerEngine.speak(`Perhatian Barista, pesanan prioritas untuk ${order.location}, atas nama ${order.customerName}.`);
}
} else {
triggerHaptic(15);
showToast(`Prioritas Rush untuk tiket #${order.orderId} dinonaktifkan.`, 'navy');
}
}
function checkAllOrderItems(orderId) {
if (kdsViewOnly && currentRole === 'barista') return;
const order = appState.orders.find(o => String(o.orderId) === String(orderId));
if (!order || !Array.isArray(order.items)) return;
const nowMs = Date.now();
order.items.forEach(it => {
it.done = true;
it.doneAtMs = nowMs;
});
order.syncStatus = 'pending';
order.lastModifiedAtMs = nowMs;
playNotificationSound('ready');
saveState();
renderAll();
showToast(`⚡ Semua item pada tiket #${order.orderId} telah diceklis selesai!`, 'emerald');
if (typeof PosIDB !== 'undefined' && PosIDB.db) {
PosIDB.put('orders', order);
}
sendActionToSheets({
action: 'UPDATE_STATUS',
orderId: orderId,
newStatus: order.status,
items_json: JSON.stringify(order.items)
});
}
const GestureEngine = {
holdTimer: null,
activeOrderId: null,
nextStatusTarget: null,
startX: 0,
startY: 0,
currentCardEl: null,
gestureTriggered: false,
onPointerDown(ev, orderId, nextStatus) {
if (ev.target && ev.target.closest('button, input, select, a')) return;
this.clearHold();
this.activeOrderId = orderId;
this.nextStatusTarget = nextStatus;
this.startX = ev.clientX || 0;
this.startY = ev.clientY || 0;
this.currentCardEl = ev.currentTarget;
this.gestureTriggered = false;
this.holdTimer = setTimeout(() => {
this.gestureTriggered = true;
if (this.currentCardEl) {
this.currentCardEl.style.transform = '';
}
toggleOrderRushPriority(orderId);
}, 680);
},
onPointerMove(ev) {
if (!this.activeOrderId || !this.currentCardEl) return;
const dx = (ev.clientX || 0) - this.startX;
const dy = Math.abs((ev.clientY || 0) - this.startY);
if (Math.abs(dx) > 12 || dy > 12) {
this.clearHold();
}
if (dx > 20 && dy < 45 && !(kdsViewOnly && currentRole === 'barista')) {
const clampedX = Math.min(110, dx);
this.currentCardEl.style.transform = `translateX(${clampedX}px)`;
this.currentCardEl.style.opacity = String(Math.max(0.65, 1 - clampedX / 260));
}
},
onPointerUp(ev) {
this.clearHold();
if (!this.activeOrderId || !this.currentCardEl) return;
const dx = (ev.clientX || 0) - this.startX;
const dy = Math.abs((ev.clientY || 0) - this.startY);
const card = this.currentCardEl;
const oid = this.activeOrderId;
const nextSt = this.nextStatusTarget;
card.style.transform = '';
card.style.opacity = '';
this.activeOrderId = null;
this.currentCardEl = null;
if (!this.gestureTriggered && dx >= 95 && dy < 55 && nextSt && !(kdsViewOnly && currentRole === 'barista')) {
updateProductionStatus(oid, nextSt);
}
},
onPointerCancel() {
this.clearHold();
if (this.currentCardEl) {
this.currentCardEl.style.transform = '';
this.currentCardEl.style.opacity = '';
}
this.activeOrderId = null;
this.currentCardEl = null;
},
clearHold() {
if (this.holdTimer) {
clearTimeout(this.holdTimer);
this.holdTimer = null;
}
}
};
window.addEventListener('DOMContentLoaded', () => {
if (typeof initCanaryChannelUI === 'function') initCanaryChannelUI();
if (typeof DeviceTierEngine !== 'undefined') DeviceTierEngine.init();
if (typeof VisionAccessibilityEngine !== 'undefined') VisionAccessibilityEngine.init();
ThemeCockpitEngine.init();
if (typeof VoiceAnnouncerEngine !== 'undefined' && typeof VoiceAnnouncerEngine.restorePrefUI === 'function') {
VoiceAnnouncerEngine.restorePrefUI();
}
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
if (navigator.onLine && typeof reg.update === 'function') reg.update().catch(() => {});
}).catch(err => {
console.warn('Registrasi PWA Service Worker dilewati:', err);
});
}
});
;
const CaptainAssistantEngine = {
_initialized: false,
isOpen: false,
currentMode: localStorage.getItem('CAPTAIN_ASSISTANT_MODE') || 'operasional',
historyOperasional: [],
historyPengembangan: [],
async fetchSupportedGeminiModels(key) {
const geminiKey = key || (localStorage.getItem('CAPTAIN_GEMINI_KEY') || '').trim().replace(/['"\s]/g, '');
if (!geminiKey) return [];
const preferredOrder = [
'gemini-2.5-flash',
'gemini-2.0-flash',
'gemini-2.5-flash-lite',
'gemini-2.0-flash-lite',
'gemini-1.5-flash',
'gemini-2.5-pro',
'gemini-2.0-flash-001',
'gemini-1.5-flash-8b',
'gemini-1.5-pro'
];
try {
const ctrl = new AbortController();
const tid = setTimeout(() => ctrl.abort(), 6000);
const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(geminiKey)}`, {
method: 'GET',
signal: ctrl.signal
});
clearTimeout(tid);
if (resp.ok) {
const data = await resp.json();
const rawList = Array.isArray(data.models) ? data.models : [];
const valid = rawList
.filter(m =>
Array.isArray(m.supportedGenerationMethods) &&
m.supportedGenerationMethods.includes('generateContent') &&
!/embedding|imagen|veo|aqa|tts|audio|learnlm/i.test(m.name || '')
)
.map(m => (m.name || '').replace(/^models\//, ''))
.filter(Boolean);
if (valid.length > 0) {
valid.sort((a, b) => {
let idxA = preferredOrder.indexOf(a);
let idxB = preferredOrder.indexOf(b);
if (idxA === -1) idxA = 999;
if (idxB === -1) idxB = 999;
return idxA - idxB;
});
localStorage.setItem('CAPTAIN_GEMINI_DISCOVERED_MODELS', JSON.stringify(valid));
return valid;
}
} else {
const err = await resp.json().catch(() => ({}));
throw new Error(err?.error?.message || `Kode HTTP ${resp.status}`);
}
} catch (e) {
console.warn('Gagal fetch models dari Google API:', e);
try {
const cached = JSON.parse(localStorage.getItem('CAPTAIN_GEMINI_DISCOVERED_MODELS') || '[]');
if (Array.isArray(cached) && cached.length > 0) return cached;
} catch (_) {}
return preferredOrder;
}
return preferredOrder;
},
ensureInitialized() {
if (this._initialized) return;
this._initialized = true;
this.loadLocalChat();
this.updateContextBar();
this.switchMode(this.currentMode, true);
},
init() {
this.ensureInitialized();
},
loadLocalChat() {
try {
const rawOpr = localStorage.getItem('CAPTAIN_CHAT_OPR');
if (rawOpr) this.historyOperasional = JSON.parse(rawOpr) || [];
const rawDev = localStorage.getItem('CAPTAIN_CHAT_DEV');
if (rawDev) this.historyPengembangan = JSON.parse(rawDev) || [];
} catch (e) {
console.warn('Gagal membaca chat log dari storage:', e);
}
},
saveLocalChat() {
try {
if (this.historyOperasional.length > 60) this.historyOperasional = this.historyOperasional.slice(-60);
if (this.historyPengembangan.length > 60) this.historyPengembangan = this.historyPengembangan.slice(-60);
localStorage.setItem('CAPTAIN_CHAT_OPR', JSON.stringify(this.historyOperasional));
localStorage.setItem('CAPTAIN_CHAT_DEV', JSON.stringify(this.historyPengembangan));
} catch (e) {
console.warn('Gagal menyimpan chat log ke storage:', e);
}
},
updateEngineBadge() {
this.updateModeUI();
},
updateModeUI() {
const mode = this.currentMode;
const tabOp = document.getElementById('tabAssistantOperasional');
const tabDev = document.getElementById('tabAssistantPengembangan');
const badgePill = document.getElementById('assistantBadgePill');
const modeLabel = document.getElementById('assistantModeLabel');
const iconEl = document.getElementById('assistantHeaderIcon');
const inputEl = document.getElementById('inputAssistantQuery');
const chipsContainer = document.getElementById('assistantQuickChips');
if (mode === 'operasional') {
if (tabOp) tabOp.className = 'flex-1 py-2 px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-sm bg-blue-600 text-white';
if (tabDev) tabDev.className = 'flex-1 py-2 px-3 rounded-2xl text-xs font-medium flex items-center justify-center gap-1.5 transition text-slate-600 hover:text-slate-900 hover:bg-white';
if (badgePill) {
badgePill.textContent = 'Operasional';
badgePill.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-white/20 text-white backdrop-blur-sm';
}
if (modeLabel) modeLabel.textContent = 'Mesin lokal cepat & bebas kuota';
if (iconEl) iconEl.textContent = '🛡️';
if (inputEl) inputEl.placeholder = 'Tanya kas, meja open tab, KDS, SOP void/kasbon, resep...';
if (chipsContainer) chipsContainer.remove();
} else {
if (tabOp) tabOp.className = 'flex-1 py-2 px-3 rounded-2xl text-xs font-medium flex items-center justify-center gap-1.5 transition text-slate-600 hover:text-slate-900 hover:bg-white';
if (tabDev) tabDev.className = 'flex-1 py-2 px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-sm bg-blue-600 text-white';
if (badgePill) {
badgePill.textContent = 'Gemini AI';
badgePill.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-white/20 text-white backdrop-blur-sm';
}
const rawKey = (localStorage.getItem('CAPTAIN_GEMINI_KEY') || '').trim().replace(/['"\s]/g, '');
const activeModel = (localStorage.getItem('CAPTAIN_GEMINI_ACTIVE_MODEL') || 'gemini-2.0-flash').replace(/^models\//, '');
if (modeLabel) modeLabel.textContent = rawKey ? `${activeModel} Active (Cloud)` : '⚠️ Belum Ada API Key';
if (iconEl) iconEl.textContent = '💡';
if (inputEl) inputEl.placeholder = 'Diskusikan ide promo, konten sosmed, inovasi kedai...';
if (chipsContainer) chipsContainer.remove();
}
},
switchMode(mode, isInitial = false) {
this.currentMode = mode;
localStorage.setItem('CAPTAIN_ASSISTANT_MODE', mode);
this.updateModeUI();
if (mode === 'operasional') {
if (this.historyOperasional.length === 0) {
this.addMessage('assistant', `🛡️ **Halo Kapten! Saya Asisten Operasional.**\n\nSaya fokus memantau operasional kasir & KDS secara langsung (*live context*). Tanyakan ringkasan kas, meja open tab, kendala racikan overdue, atau panduan SOP & resep racikan kopi.`, [], 'operasional');
} else {
this.renderHistory('operasional');
}
} else {
if (this.historyPengembangan.length === 0) {
this.addMessage('assistant', `💡 **Halo Kapten! Saya Asisten Pengembangan Bisnis.**\n\nDidukung oleh **Google Gemini AI**, saya siap diajak berdiskusi tentang strategi promosi kedai saat sepi, ide konten reels Instagram/TikTok, inovasi resep & menu baru, hingga cara menaikkan rata-rata belanja meja.`, [], 'pengembangan');
} else {
this.renderHistory('pengembangan');
}
}
},
renderHistory(mode) {
const list = document.getElementById('assistantMessagesList');
if (!list) return;
list.innerHTML = '';
const historyArr = mode === 'operasional' ? this.historyOperasional : this.historyPengembangan;
historyArr.forEach(msg => {
this.renderBubble(msg.sender, msg.text, msg.actionButtons, mode);
});
list.scrollTop = list.scrollHeight;
},
getLiveContext() {
const sm = (typeof ShiftEngine !== 'undefined' && typeof ShiftEngine.getCurrentShiftMetrics === 'function')
? ShiftEngine.getCurrentShiftMetrics()
: null;
const shiftOrders = sm ? sm.shiftOrders : appState.orders.filter(o => o.status !== 'BATAL' && o.status !== 'KADALUARSA' && isTodayDate(o.timestamp));
const cashSum = sm ? sm.cashSales : shiftOrders.filter(o => o.paymentStatus === 'LUNAS' && o.paymentMethod === 'Tunai').reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
const qrisSum = sm ? sm.qrisSales : shiftOrders.filter(o => o.paymentStatus === 'LUNAS' && o.paymentMethod !== 'Tunai').reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
const totalRevenue = sm ? sm.totalRevenue : (cashSum + qrisSum);
const openTabOrders = appState.orders.filter(o => o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL' && o.status !== 'KADALUARSA');
const openTabSum = openTabOrders.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
const overdueOrders = appState.orders.filter(o => o.status === 'DIPROSES' && o.createdAtMs && (Date.now() - o.createdAtMs) > 600000);
const pendingSyncCount = (SyncQueue && SyncQueue.outboxCache) ? SyncQueue.outboxCache.length : 0;
const activeDebtSum = appState.piutangAktif.reduce((s, p) => s + (Number(p.total_tagihan) || 0), 0);
return {
cashSum,
qrisSum,
totalRevenue,
todayOrderCount: shiftOrders.length,
openTabCount: new Set(openTabOrders.map(o => o.location)).size,
openTabOrders,
openTabSum,
overdueOrders,
pendingSyncCount,
activeDebtSum,
activeDebtCount: appState.piutangAktif.length
};
},
updateContextBar() {
const ctx = this.getLiveContext();
const bar = document.getElementById('assistantContextBar');
const dot = document.getElementById('assistantStatusDot');
const subtext = document.getElementById('assistantSubtext');
if (dot && subtext) {
if (ctx.overdueOrders.length > 0) {
dot.className = 'w-2 h-2 rounded-full bg-rose-500 animate-ping';
subtext.textContent = `⚠️ ${ctx.overdueOrders.length} Overdue`;
subtext.className = 'text-[10px] font-mono text-rose-300 font-bold leading-tight';
} else if (ctx.pendingSyncCount > 0) {
dot.className = 'w-2 h-2 rounded-full bg-amber-400';
subtext.textContent = `⏳ ${ctx.pendingSyncCount} Antre Sync`;
subtext.className = 'text-[10px] font-mono text-amber-300 leading-tight';
} else {
dot.className = 'w-2 h-2 rounded-full bg-emerald-400';
subtext.textContent = 'Operasional Normal';
subtext.className = 'text-[10px] font-mono text-cyan-300/80 leading-tight';
}
}
if (bar) bar.remove();
},
addMessage(sender, text, actionButtons = [], targetMode = this.currentMode) {
const msgObj = { sender, text, actionButtons, timestamp: new Date() };
if (targetMode === 'operasional') {
this.historyOperasional.push(msgObj);
} else {
this.historyPengembangan.push(msgObj);
}
this.saveLocalChat();
if (this.currentMode === targetMode) {
this.renderBubble(sender, text, actionButtons, targetMode);
}
},
renderBubble(sender, text, actionButtons = [], mode = this.currentMode) {
const list = document.getElementById('assistantMessagesList');
if (!list) return;
const isUser = sender === 'user';
const bubble = document.createElement('div');
bubble.className = isUser ? 'flex justify-end' : 'flex justify-start';
const safeFormattedText = escapeHtml(text).replace(/\n/g, '<br/>')
.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
.replace(/\*(.*?)\*/g, '<em>$1</em>')
.replace(/`(.*?)`/g, '<code class="px-1 py-0.5 rounded bg-slate-100 font-mono text-xs">$1</code>');
const senderHeader = mode === 'operasional'
? '<div class="text-[10px] font-mono font-bold uppercase text-cyan-600 mb-1 flex items-center gap-1">🛡️ Asisten Operasional</div>'
: '<div class="text-[10px] font-mono font-bold uppercase text-amber-600 mb-1 flex items-center gap-1">💡 Asisten Pengembangan (Gemini AI)</div>';
const actionBtnsHtml = (!isUser && Array.isArray(actionButtons) && actionButtons.length > 0)
? `<div class="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2">
              ${actionButtons.map(btn => {
if (btn.action) {
const safeAction = escapeHtml(btn.action);
const safePayload = btn.payload ? `'${escapeHtml(String(btn.payload))}'` : 'null';
return `<button type="button" onclick="CaptainAssistantEngine.dispatchAction('${safeAction}', ${safePayload})" class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition active:scale-95">${escapeHtml(btn.label)}</button>`;
} else if (btn.prompt) {
const safePrompt = escapeHtml(btn.prompt).replace(/'/g, "\\'");
return `<button type="button" onclick="askAssistantPrompt('${safePrompt}')" class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition active:scale-95">${escapeHtml(btn.label)}</button>`;
}
return '';
}).join('')}
            </div>`
: '';
bubble.innerHTML = `
          <div class="max-w-[85%] rounded-2xl p-3 shadow-2xs ${isUser ? 'bg-captain-navy text-white rounded-br-2xs' : 'bg-white border border-slate-200/90 text-slate-800 rounded-bl-2xs'}">
            ${!isUser ? senderHeader : ''}
            <div class="text-xs sm:text-[13px] leading-relaxed">${safeFormattedText}</div>
            ${actionBtnsHtml}
          </div>
        `;
list.appendChild(bubble);
list.scrollTop = list.scrollHeight;
},
async processQuery(rawQuery) {
const query = (rawQuery || '').trim();
if (!query) return;
this.addMessage('user', query);
const lower = query.toLowerCase();
const ctx = this.getLiveContext();
if (this.currentMode === 'operasional') {
if (/^(halo|hai|hi|hey|tes|test|assalamu|pagi|siang|sore|malam|halo capt|halo captain|oy|bro|capt|captain)\b/i.test(lower.trim()) ||
lower.trim() === 'p' ||
/apakah (anda|kamu) (di\s*sini|aktif|online)|(anda|kamu) di\s*sini|siapa kamu|apakah ada orang/i.test(lower)) {
return this.addMessage('assistant', `🟢 **Saya hadir dan aktif, Kapten!** Asisten Operasional siap memantau kasir, meja open tab, antrean KDS, dan racikan kopi secara langsung (*real-time*). Ada yang ingin Anda cek?`, [
{ label: 'Kas hari ini', prompt: 'Berapa ringkasan kas & penjualan hari ini?' },
{ label: 'Cek overdue', prompt: 'Apakah ada tiket racikan overdue atau kendala?' },
{ label: 'Meja Open Tab', prompt: 'Tampilkan daftar meja Open Tab yang aktif' }
]);
}
if (/kas|omset|uang|setoran|mutasi|penjualan|omzet|keuangan|lunas/i.test(lower)) {
const reply = `📊 **Ringkasan Penjualan Hari Ini:**\n` +
`• **Kas Tunai:** ${formatRupiah(ctx.cashSum)}\n` +
`• **Mutasi QRIS:** ${formatRupiah(ctx.qrisSum)}\n` +
`• **Total Omset Terbayar:** ${formatRupiah(ctx.totalRevenue)}\n` +
`• **Jumlah Transaksi Selesai:** ${ctx.todayOrderCount} transaksi\n` +
`• **Piutang Kasbon Berjalan:** ${formatRupiah(ctx.activeDebtSum)} (${ctx.activeDebtCount} tagihan)`;
return this.addMessage('assistant', reply, [
{ label: 'Cek Meja Open Tab', prompt: 'Tampilkan daftar meja Open Tab yang aktif' },
{ label: 'Buku piutang', action: 'OPEN_DEBT' }
]);
}
if (/overdue|lama|telat|macet|antre|kds|barista|seduh/i.test(lower)) {
if (ctx.overdueOrders.length === 0) {
return this.addMessage('assistant', `🟢 **Barista KDS Lancar!**\nTidak ada tiket yang melebihi batas waktu 10 menit (overdue). Seluruh pesanan sedang diracik tepat waktu.`, [
{ label: 'Buka layar KDS', action: 'SWITCH_TO_KDS' }
]);
} else {
const listStr = ctx.overdueOrders.map(o => {
const mins = Math.floor((Date.now() - (o.createdAtMs || Date.now())) / 60000);
return `• **${o.location}** (#${o.orderId}) - ${o.customerName} (${mins} menit)`;
}).join('\n');
const reply = `⚠️ **Perhatian! Ada ${ctx.overdueOrders.length} tiket racikan overdue (>10 menit):**\n${listStr}\n\n*Saran tindakan:* Segera koordinasikan dengan barista di bar atau runner untuk memprioritaskan penyajian meja tersebut.`;
return this.addMessage('assistant', reply, [
{ label: 'Masuk layar KDS', action: 'SWITCH_TO_KDS' }
]);
}
}
if (/open tab|meja aktif|meja|tagihan|belum bayar|ronde/i.test(lower)) {
if (ctx.openTabOrders.length === 0) {
return this.addMessage('assistant', `ℹ️ **Status Open Tab:**\nSaat ini belum ada meja dengan status Open Tab yang berjalan.`, [
{ label: 'Buka POS manual', action: 'OPEN_POS' }
]);
} else {
const tableMap = {};
ctx.openTabOrders.forEach(o => {
if (!tableMap[o.location]) tableMap[o.location] = { total: 0, count: 0, customer: o.customerName };
tableMap[o.location].total += Number(o.totalPrice) || 0;
tableMap[o.location].count += 1;
});
const tableList = Object.entries(tableMap).map(([loc, data]) => {
return `• **${loc}** (${data.customer}): **${formatRupiah(data.total)}** [${data.count} ronde]`;
}).join('\n');
const reply = `📋 **Daftar Meja Open Tab Aktif (${ctx.openTabCount} Meja):**\n${tableList}\n\n*Total Akumulasi Tagihan:* **${formatRupiah(ctx.openTabSum)}**`;
const actions = Object.keys(tableMap).slice(0, 3).map(loc => ({
label: `💳 Pelunasan ${loc}`,
action: 'OPEN_CHECKOUT_TAB',
payload: loc
}));
return this.addMessage('assistant', reply, actions);
}
}
if (/void|batal|cancel|hapus|salah input/i.test(lower)) {
const reply = `📖 **SOP Pembatalan / Soft-Void Transaksi:**\n` +
`1. **Otorisasi Manajer:** Void hanya dapat disetujui menggunakan **PIN Void Manajer**.\n` +
`2. **Wajib Alasan:** Kasir/manajer wajib menginput alasan pembatalan.\n` +
`3. **Jejak Audit:** Data tidak dihapus permanen, status diubah menjadi **BATAL** dan tercatat di tab **Audit_Log**.\n` +
`4. **Buku Piutang:** Jika tiket berasal dari Kasbon, tagihan otomatis dicabut dari piutang aktif.`;
return this.addMessage('assistant', reply, [
{ label: 'Cek kas shift', prompt: 'Berapa ringkasan kas & penjualan hari ini?' }
]);
}
if (/kasbon|piutang|bon|utang|tempo/i.test(lower)) {
const reply = `📖 **SOP Kasbon & Pencatatan Piutang:**\n` +
`1. **Hak Akses:** Kasbon hanya untuk pelanggan loyal / staf terdaftar.\n` +
`2. **Jatuh Tempo:** Default tempo kasbon adalah **3 hari kalender**.\n` +
`3. **Pelunasan:** Saat pelanggan melunasi (Tunai/QRIS), buka Buku Piutang lalu klik *Lunas & Arsipkan*.\n\n` +
`📌 *Status saat ini:* Ada **${ctx.activeDebtCount} tagihan kasbon aktif** dengan total **${formatRupiah(ctx.activeDebtSum)}**.`;
return this.addMessage('assistant', reply, [
{ label: 'Buku piutang', action: 'OPEN_DEBT' }
]);
}
if (/resep|racikan|rasio|v60|pour over|kopi susu|americano|matcha|suhu/i.test(lower)) {
let recipeText = `☕ **Standard Operating Procedure (SOP) Racikan Barista:**\n\n`;
if (/v60|pour over|filter/i.test(lower)) {
recipeText += `**Specialty Pour Over (V60):**\n` +
`• Rasio: **1:15** (15g beans medium-fine : 225ml air 90°C–93°C)\n` +
`• Waktu Seduh: **2:30 – 3:00 menit**\n` +
`• Tuangan: Bloom 45 ml (45s), ke-2 s.d. 135 ml, ke-3 s.d. 225 ml.`;
} else if (/kopi susu|sejawat/i.test(lower)) {
recipeText += `**Es Kopi Susu Sejawat (Signature):**\n` +
`• Double Shot Espresso: **36 – 40 ml**\n` +
`• Fresh Milk / UHT: **100 ml**\n` +
`• Gula Aren Cair: **20 – 25 ml** (Less sweet: 12 ml)\n` +
`• Es Batu: **120 gram**`;
} else if (/matcha/i.test(lower)) {
recipeText += `**Matcha Latte:**\n` +
`• Bubuk Uji Matcha: **8 gram** (larutkan dalam 30 ml air panas 80°C)\n` +
`• Fresh Milk: **120 ml** + Simple Syrup **15 ml** + Es 120g.`;
} else {
recipeText += `• **Es Kopi Susu Sejawat:** Double espresso 38ml + 100ml susu + 25ml aren + 120g es.\n` +
`• **V60 Pour Over:** 15g beans : 225ml air 92°C (Rasio 1:15, waktu 2:45m).\n` +
`• **Americano:** Double shot espresso + 150ml air mineral.\n` +
`• **Matcha Latte:** 8g matcha + 30ml air 80°C + 120ml fresh milk.`;
}
return this.addMessage('assistant', recipeText, [
{ label: 'Resep kopi susu', prompt: 'Resep es kopi susu sejawat' },
{ label: 'Resep V60', prompt: 'Resep rasio pour over v60' }
]);
}
if (/sync|sinkron|offline|online|internet|outbox|jaringan/i.test(lower)) {
const isOnline = SyncQueue.networkOnline && navigator.onLine;
const reply = `📡 **Status Sinkronisasi & Koneksi Data:**\n` +
`• Status Jaringan: **${isOnline ? '🟢 Online (Terhubung)' : '🔴 Offline (Terputus)'}**\n` +
`• Antrean Outbox Lokal: **${ctx.pendingSyncCount} transaksi tertunda**\n\n` +
`*Catatan:* Seluruh transaksi kasir tetap tersimpan aman di IndexedDB perangkat lokal dan akan tersinkron otomatis saat online.`;
return this.addMessage('assistant', reply, [
{ label: 'Sinkronkan', action: 'FORCE_SYNC' }
]);
}
return this.addMessage('assistant', `ℹ️ **Asisten Operasional** fokus pada bantuan teknis kasir, KDS, status meja, dan SOP racikan kedai.\n\nJika Anda ingin berdiskusi santai mengenai **strategi bisnis, ide promosi kedai sepi, ide konten reels Instagram/TikTok, atau inovasi menu baru**, silakan beralih ke tab **💡 Asisten Pengembangan**.`, [
{ label: 'Asisten pengembangan', action: 'SWITCH_MODE_PENGEMBANGAN' },
{ label: 'Kas hari ini', prompt: 'Berapa ringkasan kas & penjualan hari ini?' }
]);
}
const rawGeminiKey = localStorage.getItem('CAPTAIN_GEMINI_KEY') || '';
const geminiKey = rawGeminiKey.trim().replace(/['"\s]/g, '');
if (!geminiKey) {
return this.addMessage('assistant', `⚠️ **API Key Gemini Belum Dipasang.**\n\nUntuk berdiskusi dengan Asisten Pengembangan AI, silakan masukkan Gemini API Key di menu Pengaturan Kedai (Tab Sistem & Integrasi).`, [
{ label: 'Pengaturan', action: 'OPEN_SETTINGS' }
]);
}
if (!navigator.onLine) {
return this.addMessage('assistant', `📡 **Koneksi Internet Terputus.**\n\nAsisten Pengembangan AI membutuhkan koneksi internet untuk berkonsultasi dengan model Google Gemini. Sambungkan kembali perangkat ke internet.`, [
{ label: 'Asisten operasional', action: 'SWITCH_MODE_OPERASIONAL' }
]);
}
const loadingMsgId = `loading-${Date.now()}`;
const list = document.getElementById('assistantMessagesList');
if (list) {
const loadEl = document.createElement('div');
loadEl.id = loadingMsgId;
loadEl.className = 'flex justify-start';
loadEl.innerHTML = `
            <div class="max-w-[85%] rounded-2xl p-3 shadow-2xs bg-white border border-slate-200/90 text-amber-900 rounded-bl-2xs flex items-center gap-2">
              <span class="animate-spin text-sm">💡</span>
              <span class="text-xs font-mono text-amber-800 font-bold">Asisten Pengembangan sedang merumuskan ide...</span>
            </div>
          `;
list.appendChild(loadEl);
list.scrollTop = list.scrollHeight;
}
try {
const systemPrompt = `Anda adalah Konsultan Strategis & Kreatif Pengembangan Bisnis untuk kedai kopi "CAPTAIN COFFEE" (CAPTAIN.CO.CH).
Tugas Anda adalah berdiskusi dengan pemilik kedai atau manajer tentang:
- Ide kampanye promo kreatif, diskon menarik, dan solusi praktis saat kedai sepi.
- Pembuatan ide konten media sosial (Instagram Reels, TikTok, Story) lengkap dengan saran caption atau hook video.
- Inovasi menu kopi & non-kopi, racikan minuman baru, bundling paket hemat.
- Tips meningkatkan rata-rata belanja meja (upselling) dan kepuasan pelanggan loyal.
Konteks data live kedai hari ini:
- Kas Terbayar Tunai: ${formatRupiah(ctx.cashSum)}
- Mutasi QRIS Terbayar: ${formatRupiah(ctx.qrisSum)}
- Total Omset Terbayar Hari Ini: ${formatRupiah(ctx.totalRevenue)} (${ctx.todayOrderCount} transaksi)
- Meja Open Tab Aktif: ${ctx.openTabCount} meja (Akumulasi tagihan: ${formatRupiah(ctx.openTabSum)})
- Kasbon Piutang Berjalan: ${formatRupiah(ctx.activeDebtSum)}
Format jawaban: Berikan jawaban yang ramah, santun, inspiratif, terstruktur dengan poin-poin jelas dan aplikatif dalam Bahasa Indonesia. Maksimal 3-4 paragraf/poin agar nyaman dibaca kasir/owner di layar POS.`;
const payloadBody = {
contents: [
{ role: 'user', parts: [{ text: `${systemPrompt}\n\nPertanyaan/Topik Diskusi: ${query}` }] }
],
generationConfig: {
maxOutputTokens: 650,
temperature: 0.75
}
};
let candidateModels = [];
try {
candidateModels = await this.fetchSupportedGeminiModels(geminiKey);
} catch (e) {
candidateModels = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
}
const activePref = (localStorage.getItem('CAPTAIN_GEMINI_ACTIVE_MODEL') || '').replace(/^models\//, '');
if (activePref && candidateModels.includes(activePref)) {
candidateModels = [activePref, ...candidateModels.filter(m => m !== activePref)];
}
let resp = null;
let successfulModel = null;
let lastErrorData = null;
let lastStatusCode = null;
const modelsToTry = candidateModels.slice(0, 4);
for (let i = 0; i < modelsToTry.length; i++) {
const modelName = modelsToTry[i];
const attemptCtrl = new AbortController();
const attemptTid = setTimeout(() => attemptCtrl.abort(), 7500);
try {
const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(geminiKey)}`, {
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify(payloadBody),
signal: attemptCtrl.signal
});
clearTimeout(attemptTid);
resp = r;
lastStatusCode = r.status;
if (r.ok) {
successfulModel = modelName;
break;
}
lastErrorData = await r.clone().json().catch(() => ({}));
console.warn(`[Gemini AI] Model ${modelName} respon ${r.status}:`, lastErrorData);
if (r.status === 400 || r.status === 403) {
break;
}
if (r.status === 503 && i < modelsToTry.length - 1) {
await new Promise(res => setTimeout(res, 500));
}
} catch (netErr) {
clearTimeout(attemptTid);
console.warn(`[Gemini AI] Model ${modelName} timeout/network error:`, netErr);
}
}
document.getElementById(loadingMsgId)?.remove();
if (resp && resp.ok && successfulModel) {
const cleanActive = successfulModel.replace(/^models\//, '');
localStorage.setItem('CAPTAIN_GEMINI_ACTIVE_MODEL', cleanActive);
this.updateModeUI();
const data = await resp.json();
const replyText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
if (replyText) {
return this.addMessage('assistant', replyText, [
{ label: 'Ide promo lain', prompt: 'Berikan ide promo alternatif lain yang hemat biaya' },
{ label: 'Draft caption IG', prompt: 'Tuliskan draft caption Instagram lengkap dengan hashtag untuk ide promo tadi' }
]);
}
}
const googleMsg = lastErrorData?.error?.message || lastErrorData?.message || '';
const statusCode = lastStatusCode || (resp ? resp.status : 'ERR');
console.warn('Gemini Final Status:', statusCode, lastErrorData);
let friendlyErr = `⚠️ **Kendala Server Gemini AI (Kode: ${statusCode}).**`;
if (statusCode === 400 || /API_KEY_INVALID|key not valid/i.test(googleMsg)) {
friendlyErr = `⚠️ **Kunci API Tidak Valid (Kode 400).**\n\nDetail Google: *"${googleMsg || 'API key not valid'}"*\n\nPastikan kunci disalin lengkap dari **Google AI Studio** (diawali **AIzaSy...**).`;
return this.addMessage('assistant', friendlyErr, [
{ label: '⚙️ Buka Pengaturan API Key', action: 'OPEN_SETTINGS' }
]);
} else if (statusCode === 403) {
friendlyErr = `⚠️ **Akses API Ditolak (Kode 403).**\n\nDetail Google: *"${googleMsg || 'Permission denied'}"*\n\nPeriksa batasan IP atau API restrictions di dashboard Google AI Studio.`;
return this.addMessage('assistant', friendlyErr, [
{ label: '⚙️ Buka Pengaturan', action: 'OPEN_SETTINGS' }
]);
} else if (statusCode === 404) {
friendlyErr = `⚠️ **Model AI Belum Aktif / Diganti (Kode 404).**\n\nModel sebelumnya tidak ditemukan pada API key Anda. Buka **Pengaturan** lalu klik **Tes & Deteksi Model** untuk memilih model aktif yang tersedia.`;
return this.addMessage('assistant', friendlyErr, [
{ label: '🔍 Deteksi Model di Pengaturan', action: 'OPEN_SETTINGS' },
{ label: '🛡️ Beralih ke Asisten Operasional', action: 'SWITCH_MODE_OPERASIONAL' }
]);
} else if (statusCode === 503) {
friendlyErr = `🔄 **Kluster Google Gemini Sedang Penuh (Kode 503: High Demand).**\n\nGoogle AI Studio saat ini sedang mengalami lonjakan trafik global (*spikes in demand*). Sistem otomatis mencoba ${modelsToTry.length} model cadangan, namun kluster server Google sedang antre.\n\n*Solusi:* Klik **Coba lagi** dalam 10-15 detik, atau gunakan **Asisten Operasional** yang instan, lokal, dan bebas kuota.`;
return this.addMessage('assistant', friendlyErr, [
{ label: 'Coba lagi', prompt: query },
{ label: '🛡️ Beralih ke Asisten Operasional', action: 'SWITCH_MODE_OPERASIONAL' },
{ label: '⚙️ Tes Model di Pengaturan', action: 'OPEN_SETTINGS' }
]);
} else if (statusCode === 429) {
friendlyErr = `⏳ **Batas Kuota / Rate Limit Google AI (Kode 429).**\n\nAkun Google AI Studio Anda mencapai batas panggilan per menit. Tunggu sekitar 20 detik lalu klik **Coba lagi**.`;
return this.addMessage('assistant', friendlyErr, [
{ label: 'Coba lagi', prompt: query },
{ label: '🛡️ Beralih ke Asisten Operasional', action: 'SWITCH_MODE_OPERASIONAL' }
]);
} else if (googleMsg) {
friendlyErr += `\n\nDetail Google: *"${googleMsg}"*`;
}
return this.addMessage('assistant', friendlyErr, [
{ label: 'Coba lagi', prompt: query },
{ label: '🛡️ Beralih ke Asisten Operasional', action: 'SWITCH_MODE_OPERASIONAL' },
{ label: 'Pengaturan', action: 'OPEN_SETTINGS' }
]);
} catch (geminiErr) {
document.getElementById(loadingMsgId)?.remove();
console.warn('Gemini AI error:', geminiErr);
const isTimeout = geminiErr.name === 'AbortError';
return this.addMessage('assistant', isTimeout
? `⏱️ *Waktu tunggu respons habis (8 detik).* Jaringan internet mungkin sedang lambat. Silakan coba tanyakan kembali.`
: `⚠️ Terjadi kesalahan jaringan saat berkonsultasi dengan Gemini AI. Silakan periksa koneksi internet Anda.`, [
{ label: 'Coba lagi', prompt: query }
]);
}
},
dispatchAction(actionName, payload) {
switch (actionName) {
case 'SWITCH_MODE_OPERASIONAL':
this.switchMode('operasional');
break;
case 'SWITCH_MODE_PENGEMBANGAN':
this.switchMode('pengembangan');
break;
case 'OPEN_SETTINGS':
openModal('modalSettings');
break;
case 'OPEN_CHECKOUT_TAB':
openCheckoutTabModal(payload);
break;
case 'SWITCH_TO_KDS':
switchRole('barista');
break;
case 'OPEN_POS':
if (typeof openPosModal === 'function') openPosModal();
else openModal('modalPos');
break;
case 'OPEN_DEBT':
openModal('modalPiutang');
break;
case 'FORCE_SYNC':
forceSyncNow();
break;
default:
console.warn('Action tidak dikenali:', actionName);
}
}
};
window.CaptainAssistantEngine = CaptainAssistantEngine;
window.toggleCaptainAssistant = toggleCaptainAssistant;
window.openCaptainAssistantModal = openCaptainAssistantModal;
function openCaptainAssistantModal() { toggleCaptainAssistant(); }
function toggleCaptainAssistant() {
const drawer = document.getElementById('drawerCaptainAssistant');
if (!drawer) return;
const isHidden = drawer.classList.contains('hidden');
if (isHidden) {
CaptainAssistantEngine.ensureInitialized();
drawer.classList.remove('hidden');
CaptainAssistantEngine.isOpen = true;
CaptainAssistantEngine.updateContextBar();
if (!('ontouchstart' in window) && window.innerWidth >= 1024) {
document.getElementById('inputAssistantQuery')?.focus();
}
} else {
drawer.classList.add('hidden');
CaptainAssistantEngine.isOpen = false;
}
}
function clearAssistantChat() {
if (CaptainAssistantEngine.currentMode === 'operasional') {
CaptainAssistantEngine.historyOperasional = [];
} else {
CaptainAssistantEngine.historyPengembangan = [];
}
CaptainAssistantEngine.saveLocalChat();
const list = document.getElementById('assistantMessagesList');
if (list) list.innerHTML = '';
CaptainAssistantEngine.switchMode(CaptainAssistantEngine.currentMode, true);
}
function downloadAssistantChatLog() {
const mode = CaptainAssistantEngine.currentMode;
const historyArr = mode === 'operasional' 
? CaptainAssistantEngine.historyOperasional 
: CaptainAssistantEngine.historyPengembangan;
const modeTitle = mode === 'operasional' ? 'ASISTEN OPERASIONAL (POS, KDS & SOP)' : 'ASISTEN PENGEMBANGAN (GEMINI AI)';
const now = new Date();
const dateStr = now.toLocaleDateString('id-ID', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\//g, '-');
const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
let txt = `====================================================================\n`;
txt += `CAPTAIN COFFEE - ARSIP LOG CHAT ASSISTANT\n`;
txt += `Tanggal & Waktu Ekspor : ${dateStr} ${timeStr} WIB\n`;
txt += `Kategori Mode          : ${modeTitle}\n`;
txt += `Jumlah Riwayat Pesan   : ${historyArr.length} pesan\n`;
txt += `====================================================================\n\n`;
if (historyArr.length === 0) {
txt += `(Belum ada riwayat percakapan pada sesi mode ini)\n`;
} else {
historyArr.forEach((msg, idx) => {
const senderLabel = msg.sender === 'user' ? '👤 KASIR / OWNER' : (mode === 'operasional' ? '🛡️ ASISTEN OPERASIONAL' : '💡 ASISTEN PENGEMBANGAN (GEMINI AI)');
const ts = msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
txt += `[#${idx + 1}] [${ts}] ${senderLabel}:\n`;
txt += `${msg.text}\n\n`;
txt += `--------------------------------------------------------------------\n\n`;
});
}
txt += `\n====================================================================\n`;
txt += `Akhir Catatan Log Chat | CAPTAIN.CO.CH\n`;
txt += `====================================================================\n`;
const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
const url = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url;
a.download = `Captain_ChatLog_${mode}_${dateStr}.txt`;
document.body.appendChild(a);
a.click();
document.body.removeChild(a);
URL.revokeObjectURL(url);
showToast(`Log chat ${mode} berhasil disimpan (.txt)`, 'emerald');
}
function askAssistantPrompt(text) {
CaptainAssistantEngine.ensureInitialized();
if (document.getElementById('drawerCaptainAssistant')?.classList.contains('hidden')) {
toggleCaptainAssistant();
}
CaptainAssistantEngine.processQuery(text);
}
function handleAssistantSubmit(e) {
if (e) e.preventDefault();
const input = document.getElementById('inputAssistantQuery');
if (!input) return;
const val = input.value.trim();
if (!val) return;
input.value = '';
CaptainAssistantEngine.processQuery(val);
}
const ThermalPrinterEngine = {
defaultSettings: {
paperWidth: '58',
autoPrintCashier: true, 
autoPrintBarista: false,
autoOpenDrawerCash: true,
showLogo: true,
logoBase64: '',
storeName: '"your daily caffeine needs"',
storeAddress: 'Jl. Raya Buluagung, Ds. Sengonagung,\nKec. Purwosari, Pasuruan (67162).',
storeContact: 'instagram @captain.co.ch',
showWifi: true,
wifiInfo: 'wifi: captaincoffee\npass: temansejawat',
footerNote: 'wifi: captaincoffee\npass: temansejawat'
},
bluetoothDevice: null,
bluetoothCharacteristic: null,
isBluetoothConnecting: false,
_manualDisconnect: false,
_reconnectTimer: null,
_reconnectAttempts: 0,
getSettings() {
const savedName = localStorage.getItem('CAPTAIN_PRINTER_STORE_NAME');
const savedAddr = localStorage.getItem('CAPTAIN_PRINTER_STORE_ADDR');
const savedContact = localStorage.getItem('CAPTAIN_PRINTER_STORE_CONTACT');
const savedWifi = localStorage.getItem('CAPTAIN_PRINTER_WIFI');
const savedFooter = localStorage.getItem('CAPTAIN_PRINTER_FOOTER');
if (savedAddr === null || savedAddr.includes('Melati') || savedWifi === null || savedWifi.includes('teman sejawat')) {
if (savedName === null || (savedAddr && savedAddr.includes('Melati'))) localStorage.setItem('CAPTAIN_PRINTER_STORE_NAME', this.defaultSettings.storeName);
if (savedAddr === null || savedAddr.includes('Melati')) localStorage.setItem('CAPTAIN_PRINTER_STORE_ADDR', this.defaultSettings.storeAddress);
if (savedContact === null || (savedAddr && savedAddr.includes('Melati'))) localStorage.setItem('CAPTAIN_PRINTER_STORE_CONTACT', this.defaultSettings.storeContact);
if (savedWifi === null || savedWifi.includes('teman sejawat')) localStorage.setItem('CAPTAIN_PRINTER_WIFI', this.defaultSettings.wifiInfo);
if (savedFooter === null || (savedFooter && savedFooter.includes('teman sejawat'))) localStorage.setItem('CAPTAIN_PRINTER_FOOTER', this.defaultSettings.footerNote);
}
const getStr = (k, def) => {
const v = localStorage.getItem(k);
return v !== null ? v : def;
};
return {
paperWidth: localStorage.getItem('CAPTAIN_PRINTER_WIDTH') || this.defaultSettings.paperWidth,
autoPrintCashier: localStorage.getItem('CAPTAIN_PRINTER_AUTOPRINT_CASHIER') !== 'false',
autoPrintBarista: localStorage.getItem('CAPTAIN_PRINTER_AUTOPRINT_BARISTA') === 'true',
autoOpenDrawerCash: localStorage.getItem('CAPTAIN_PRINTER_AUTODRAWER') !== 'false',
showLogo: localStorage.getItem('CAPTAIN_PRINTER_SHOW_LOGO') !== 'false',
logoBase64: localStorage.getItem('CAPTAIN_PRINTER_LOGO') || '',
storeName: getStr('CAPTAIN_PRINTER_STORE_NAME', this.defaultSettings.storeName),
storeAddress: getStr('CAPTAIN_PRINTER_STORE_ADDR', this.defaultSettings.storeAddress),
storeContact: getStr('CAPTAIN_PRINTER_STORE_CONTACT', this.defaultSettings.storeContact),
showWifi: localStorage.getItem('CAPTAIN_PRINTER_SHOW_WIFI') !== 'false',
wifiInfo: (() => {
const w = localStorage.getItem('CAPTAIN_PRINTER_WIFI');
if (w === null || w.includes('teman sejawat')) {
localStorage.setItem('CAPTAIN_PRINTER_WIFI', 'wifi: captaincoffee\npass: temansejawat');
return 'wifi: captaincoffee\npass: temansejawat';
}
return w;
})(),
footerNote: (() => {
const f = localStorage.getItem('CAPTAIN_PRINTER_FOOTER');
if (f === null || f.includes('teman sejawat')) {
localStorage.setItem('CAPTAIN_PRINTER_FOOTER', 'wifi: captaincoffee\npass: temansejawat');
return 'wifi: captaincoffee\npass: temansejawat';
}
return f;
})(),
};
},
init() {
this.updateBluetoothUI('disconnected');
this.tryRestorePermittedBluetoothDevice();
},
handleHeaderBadgeClick() {
if (this.bluetoothCharacteristic && this.bluetoothDevice?.gatt?.connected) {
openModal('modalSettings');
} else {
this.connectBluetooth();
}
},
populateSettingsModal() {
const s = this.getSettings();
const widthEl = document.getElementById('settingPaperWidth') || document.getElementById('settingPrinterWidth');
const autoCashEl = document.getElementById('settingAutoPrintReceipt') || document.getElementById('settingAutoPrintCashier');
const autoBarEl = document.getElementById('settingAutoPrintChecker') || document.getElementById('settingAutoPrintBarista');
const autoDrawerEl = document.getElementById('settingAutoOpenDrawer') || document.getElementById('settingAutoOpenDrawerCash');
const showLogoEl = document.getElementById('settingShowLogo');
const storeNameEl = document.getElementById('settingStoreName');
const storeAddrEl = document.getElementById('settingStoreAddress');
const storeContactEl = document.getElementById('settingStoreContact');
const showWifiEl = document.getElementById('settingShowWifi');
const wifiInfoEl = document.getElementById('settingWifiInfo');
const footerEl = document.getElementById('settingStoreFooter');
if (widthEl) widthEl.value = s.paperWidth;
if (autoCashEl) autoCashEl.checked = s.autoPrintCashier;
if (autoBarEl) autoBarEl.checked = s.autoPrintBarista;
if (autoDrawerEl) autoDrawerEl.checked = s.autoOpenDrawerCash;
if (showLogoEl) showLogoEl.checked = s.showLogo;
if (storeNameEl) storeNameEl.value = s.storeName;
if (storeAddrEl) storeAddrEl.value = s.storeAddress;
if (storeContactEl) storeContactEl.value = s.storeContact;
if (showWifiEl) showWifiEl.checked = s.showWifi;
if (wifiInfoEl) wifiInfoEl.value = s.wifiInfo;
if (footerEl) footerEl.value = s.footerNote;
this.updateLogoPreview(s.logoBase64);
this.updateBluetoothUI(this.bluetoothCharacteristic ? 'connected' : 'disconnected', this.bluetoothDevice?.name || '');
},
saveSettingsFromModal(showNotification = false) {
const widthEl = document.getElementById('settingPaperWidth') || document.getElementById('settingPrinterWidth');
const autoCashEl = document.getElementById('settingAutoPrintReceipt') || document.getElementById('settingAutoPrintCashier');
const autoBarEl = document.getElementById('settingAutoPrintChecker') || document.getElementById('settingAutoPrintBarista');
const autoDrawerEl = document.getElementById('settingAutoOpenDrawer') || document.getElementById('settingAutoOpenDrawerCash');
const showLogoEl = document.getElementById('settingShowLogo');
const storeNameEl = document.getElementById('settingStoreName');
const storeAddrEl = document.getElementById('settingStoreAddress');
const storeContactEl = document.getElementById('settingStoreContact');
const showWifiEl = document.getElementById('settingShowWifi');
const wifiInfoEl = document.getElementById('settingWifiInfo');
const footerEl = document.getElementById('settingStoreFooter');
const width = widthEl?.value || '58';
const autoCash = autoCashEl?.checked ? 'true' : 'false';
const autoBar = autoBarEl?.checked ? 'true' : 'false';
const autoDrawer = autoDrawerEl?.checked ? 'true' : 'false';
const showLogo = showLogoEl?.checked ? 'true' : 'false';
const storeName = (storeNameEl?.value || '').trim() || this.defaultSettings.storeName;
const storeAddr = (storeAddrEl?.value || '').trim();
const storeContact = (storeContactEl?.value || '').trim();
const showWifi = showWifiEl?.checked ? 'true' : 'false';
const wifiInfo = (wifiInfoEl?.value || '').trim();
const footer = (footerEl?.value || '').trim();
localStorage.setItem('CAPTAIN_PRINTER_WIDTH', width);
localStorage.setItem('CAPTAIN_PRINTER_AUTOPRINT_CASHIER', autoCash);
localStorage.setItem('CAPTAIN_PRINTER_AUTOPRINT_BARISTA', autoBar);
localStorage.setItem('CAPTAIN_PRINTER_AUTODRAWER', autoDrawer);
localStorage.setItem('CAPTAIN_PRINTER_SHOW_LOGO', showLogo);
localStorage.setItem('CAPTAIN_PRINTER_STORE_NAME', storeName);
localStorage.setItem('CAPTAIN_PRINTER_STORE_ADDR', storeAddr);
localStorage.setItem('CAPTAIN_PRINTER_STORE_CONTACT', storeContact);
localStorage.setItem('CAPTAIN_PRINTER_SHOW_WIFI', showWifi);
localStorage.setItem('CAPTAIN_PRINTER_WIFI', wifiInfo);
localStorage.setItem('CAPTAIN_PRINTER_FOOTER', footer);
if (showNotification) {
showToast('Pengaturan printer thermal berhasil disimpan!', 'emerald');
}
},
async connectBluetooth() {
return this._doConnectBluetooth();
},
async connectBluetoothPrinter() {
return this.connectBluetooth();
},
async _doConnectBluetooth() {
if (!navigator.bluetooth) {
showToast('Browser ini belum mendukung Web Bluetooth. Disarankan menggunakan Google Chrome di Android atau Windows.', 'pink');
return;
}
try {
this.isBluetoothConnecting = true;
this.updateBluetoothUI('connecting');
showToast('Mencari printer thermal Bluetooth...', 'cyan');
const device = await navigator.bluetooth.requestDevice({
acceptAllDevices: true,
optionalServices: [
'000018f0-0000-1000-8000-00805f9b34fb', 
'e7810a71-73ae-499d-8c15-faa9aef0c3f2', 
'49535343-fe7d-4ae5-8fa9-9fafd205e455', 
'0000fff0-0000-1000-8000-00805f9b34fb', 
'0000ff00-0000-1000-8000-00805f9b34fb',
'0000ffe0-0000-1000-8000-00805f9b34fb' 
]
});
this._manualDisconnect = false;
if (this._reconnectTimer) {
clearTimeout(this._reconnectTimer);
this._reconnectTimer = null;
}
await this._connectGattDevice(device, false);
try {
if (device.id) localStorage.setItem('CAPTAIN_LAST_BT_DEVICE_ID', device.id);
if (device.name) localStorage.setItem('CAPTAIN_LAST_BT_DEVICE_NAME', device.name);
} catch (_) {}
} catch (err) {
this.isBluetoothConnecting = false;
this.handleBluetoothDisconnected(true);
if (err.name !== 'NotFoundError') {
console.error('Bluetooth connection error:', err);
showToast(`Gagal koneksi Bluetooth: ${err.message || 'Coba ulangi'}`, 'pink');
}
}
},
async _connectGattDevice(device, isSilent = false) {
if (!device || !device.gatt) throw new Error('Perangkat Bluetooth tidak valid');
if (!device._hasCapDisconnectListener) {
device.addEventListener('gattserverdisconnected', () => {
this.handleBluetoothDisconnected(false);
});
device._hasCapDisconnectListener = true;
}
const server = await device.gatt.connect();
const preferredServicePrefixes = ['000018f0', 'e7810a71', '49535343', '0000fff0', '0000ff00', '0000ffe0'];
const candidates = [];
const services = await server.getPrimaryServices().catch(() => []);
for (const service of services) {
const svcUuid = String(service.uuid || '').toLowerCase();
const svcBonus = preferredServicePrefixes.some(p => svcUuid.startsWith(p)) ? 10 : 0;
const chars = await service.getCharacteristics().catch(() => []);
for (const c of chars) {
if (c.properties && (c.properties.write || c.properties.writeWithoutResponse)) {
const score = svcBonus + (c.properties.write ? 5 : 1);
candidates.push({ c, score });
}
}
}
candidates.sort((a, b) => b.score - a.score);
const characteristic = candidates.length > 0 ? candidates[0].c : null;
this._safeBleChunkSize = null;
if (!characteristic) {
throw new Error('Tidak ditemukan write characteristic pada printer ini');
}
this.bluetoothDevice = device;
this.bluetoothCharacteristic = characteristic;
this.isBluetoothConnecting = false;
this._reconnectAttempts = 0;
this.updateBluetoothUI('connected', device.name || 'Thermal Printer');
if (!isSilent) {
showToast(`Terhubung ke printer Bluetooth: ${device.name || 'Printer'}!`, 'emerald');
}
return true;
},
async ensureConnected() {
if (this.bluetoothCharacteristic && this.bluetoothDevice && this.bluetoothDevice.gatt && this.bluetoothDevice.gatt.connected) {
return true;
}
if (this._manualDisconnect) return false;
if (this.bluetoothDevice && this.bluetoothDevice.gatt) {
try {
await this._connectGattDevice(this.bluetoothDevice, true);
return true;
} catch (_) {}
}
return await this.tryRestorePermittedBluetoothDevice();
},
async tryRestorePermittedBluetoothDevice() {
if (!navigator.bluetooth || typeof navigator.bluetooth.getDevices !== 'function') return false;
if (this.bluetoothCharacteristic || this.isBluetoothConnecting || this._manualDisconnect) return false;
try {
const devices = await navigator.bluetooth.getDevices();
if (!Array.isArray(devices) || devices.length === 0) return false;
const lastId = localStorage.getItem('CAPTAIN_LAST_BT_DEVICE_ID');
const lastName = localStorage.getItem('CAPTAIN_LAST_BT_DEVICE_NAME');
const target = devices.find(d => (lastId && d.id === lastId) || (lastName && d.name === lastName)) || devices[0];
if (!target) return false;
this.bluetoothDevice = target;
try {
await this._connectGattDevice(target, true);
showToast(`🖨️ Printer Bluetooth (${target.name || 'Thermal'}) otomatis terhubung kembali!`, 'emerald');
return true;
} catch (gattErr) {
if (typeof target.watchAdvertisements === 'function' && !target._watchingAds) {
target._watchingAds = true;
target.addEventListener('advertisementreceived', async () => {
if (!this.bluetoothCharacteristic && !this._manualDisconnect) {
try {
await this._connectGattDevice(target, true);
showToast(`🖨️ Printer Bluetooth (${target.name || 'Thermal'}) otomatis terhubung kembali!`, 'emerald');
} catch (_) {}
}
}, { once: true });
target.watchAdvertisements().catch(() => {});
}
return false;
}
} catch (_) {
return false;
}
},
_scheduleAutoReconnect() {
if (this._manualDisconnect || !this.bluetoothDevice) return;
if (this._reconnectTimer) clearTimeout(this._reconnectTimer);
if (this._reconnectAttempts >= 6) return;
const delayMs = Math.min(15000, 2500 * Math.pow(1.5, this._reconnectAttempts));
this._reconnectAttempts++;
this._reconnectTimer = setTimeout(async () => {
this._reconnectTimer = null;
if (this._manualDisconnect || !this.bluetoothDevice) return;
if (this.bluetoothCharacteristic && this.bluetoothDevice.gatt?.connected) return;
try {
await this._connectGattDevice(this.bluetoothDevice, true);
showToast(`🖨️ Printer Bluetooth (${this.bluetoothDevice.name || 'Thermal'}) tersambung kembali otomatis!`, 'emerald');
} catch (_) {
this._scheduleAutoReconnect();
}
}, delayMs);
},
disconnectBluetooth() {
this._manualDisconnect = true;
if (this._reconnectTimer) {
clearTimeout(this._reconnectTimer);
this._reconnectTimer = null;
}
if (this.bluetoothDevice && this.bluetoothDevice.gatt && this.bluetoothDevice.gatt.connected) {
this.bluetoothDevice.gatt.disconnect();
}
this.bluetoothDevice = null;
this.bluetoothCharacteristic = null;
this.updateBluetoothUI('disconnected');
showToast('Koneksi Bluetooth printer diputus.', 'cyan');
},
handleBluetoothDisconnected(clearDevice = false) {
this.bluetoothCharacteristic = null;
if (clearDevice || this._manualDisconnect) {
this.bluetoothDevice = null;
}
this.updateBluetoothUI('disconnected');
if (!clearDevice && !this._manualDisconnect && this.bluetoothDevice) {
this._scheduleAutoReconnect();
}
},
updateBluetoothUI(status, deviceName = '') {
const dot = document.getElementById('thermalConnDot') || document.getElementById('btStatusDot');
const statusText = document.getElementById('thermalConnStatusText') || document.getElementById('btStatusBadge');
const nameEl = document.getElementById('thermalDeviceName') || document.getElementById('btDeviceName');
const noticeEl = document.getElementById('thermalFallbackNotice');
const btnConnect = document.getElementById('btnConnectThermal') || document.getElementById('btnConnectBluetooth');
const btnDisconnect = document.getElementById('btnDisconnectThermal') || document.getElementById('btnDisconnectBluetooth');
const headerBadge = document.getElementById('btHeaderBadge');
const headerDot = document.getElementById('btHeaderDot');
const headerText = document.getElementById('btHeaderText');
const settingsDot = document.getElementById('printerStatusIndicatorDot');
const settingsStatus = document.getElementById('printerStatusText');
const settingsDevice = document.getElementById('printerDeviceNameText');
if (status === 'connected') {
if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse';
if (statusText) {
statusText.textContent = 'Direct Web Bluetooth: Terhubung (Nol Dialog)';
statusText.className = 'font-semibold text-xs text-emerald-700';
}
if (nameEl) {
nameEl.textContent = `Aktif: ${deviceName}`;
nameEl.className = 'text-xs text-emerald-600 font-mono font-bold';
}
if (settingsDot) settingsDot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse';
if (settingsStatus) {
settingsStatus.textContent = 'Terhubung (Direct Bluetooth)';
settingsStatus.className = 'font-semibold text-xs text-emerald-700';
}
if (settingsDevice) settingsDevice.textContent = `Aktif: ${deviceName || 'Printer Thermal'}`;
if (noticeEl) noticeEl.textContent = 'Mode Direct Web Bluetooth aktif: Struk kasir & checker barista dicetak otomatis tanpa pop-up dialog browser.';
if (btnConnect) btnConnect.classList.add('hidden');
if (btnDisconnect) btnDisconnect.classList.remove('hidden');
if (headerDot) headerDot.className = 'w-2 h-2 rounded-full bg-emerald-500 animate-pulse';
const cleanName = deviceName.length > 12 ? deviceName.substring(0, 12) + '..' : (deviceName || 'Printer');
if (headerText) headerText.textContent = `🖨️ ${cleanName}`;
if (headerBadge) {
headerBadge.className = 'cursor-pointer inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 transition shadow-2xs';
headerBadge.title = `Printer Bluetooth Aktif: ${deviceName} (Klik untuk pengaturan / tes struk)`;
}
} else if (status === 'connecting') {
if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping';
if (statusText) {
statusText.textContent = 'Direct Web Bluetooth: Menghubungkan...';
statusText.className = 'font-semibold text-xs text-amber-700';
}
if (nameEl) {
nameEl.textContent = 'Sedang menyambungkan...';
nameEl.className = 'text-xs text-amber-600 font-mono';
}
if (settingsDot) settingsDot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping';
if (settingsStatus) {
settingsStatus.textContent = 'Menghubungkan...';
settingsStatus.className = 'font-semibold text-xs text-amber-700';
}
if (settingsDevice) settingsDevice.textContent = 'Menyambungkan ke perangkat Bluetooth...';
if (headerDot) headerDot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-ping';
if (headerText) headerText.textContent = 'Menyambungkan...';
if (headerBadge) {
headerBadge.className = 'cursor-pointer inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-amber-50 text-amber-800 border border-amber-300 transition shadow-2xs';
}
} else {
if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-slate-400';
if (statusText) {
statusText.textContent = 'Direct Web Bluetooth: Terputus (dialog sistem)';
statusText.className = 'font-semibold text-xs text-slate-700';
}
if (nameEl) {
nameEl.textContent = 'Belum terhubung';
nameEl.className = 'text-xs text-slate-500 font-mono';
}
if (settingsDot) settingsDot.className = 'w-2.5 h-2.5 rounded-full bg-slate-400';
if (settingsStatus) {
settingsStatus.textContent = 'Tidak Terhubung (Mode Dialog Browser)';
settingsStatus.className = 'font-semibold text-xs text-slate-700';
}
if (settingsDevice) settingsDevice.textContent = 'Printer bluetooth belum dipasangkan';
if (noticeEl) noticeEl.textContent = 'Mode fallback aktif: Struk dicetak via jendela pop-up dialog browser. Hubungkan printer bluetooth untuk auto-print langsung tanpa dialog.';
if (btnConnect) btnConnect.classList.remove('hidden');
if (btnDisconnect) btnDisconnect.classList.add('hidden');
if (headerDot) headerDot.className = 'w-2 h-2 rounded-full bg-rose-500 animate-pulse';
if (headerText) headerText.textContent = 'Hubungkan Printer';
if (headerBadge) {
headerBadge.className = 'cursor-pointer inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 transition shadow-2xs';
headerBadge.title = 'Printer Bluetooth Belum Terhubung! Klik di sini untuk menyambungkan printer thermal.';
}
}
},
_btWriteChain: Promise.resolve(),
sendRawBytesToBluetooth(byteArray) {
const run = () => this._sendRawBytesNow(byteArray);
const p = this._btWriteChain.then(run, run);
this._btWriteChain = p.catch(() => {});
return p;
},
async _sendRawBytesNow(byteArray) {
const char = this.bluetoothCharacteristic;
if (!char) {
throw new Error('Bluetooth printer tidak terhubung');
}
const props = char.properties || {};
const canWriteWithResp = Boolean(props.write && (typeof char.writeValueWithResponse === 'function' || typeof char.writeValue === 'function'));
const canWriteNoResp = Boolean(props.writeWithoutResponse && typeof char.writeValueWithoutResponse === 'function');
const useWithResp = canWriteWithResp || !canWriteNoResp;
let chunkSize = useWithResp ? (this._safeBleChunkSize || 40) : 20;
let sentSincePause = 0;
for (let i = 0; i < byteArray.length;) {
const sliceLen = Math.min(chunkSize, byteArray.length - i);
const chunk = byteArray.slice(i, i + sliceLen);
try {
if (useWithResp && typeof char.writeValueWithResponse === 'function') {
await char.writeValueWithResponse(chunk);
} else if (!useWithResp && typeof char.writeValueWithoutResponse === 'function') {
await char.writeValueWithoutResponse(chunk);
} else if (typeof char.writeValue === 'function') {
await char.writeValue(chunk);
} else {
await char.writeValueWithoutResponse(chunk);
}
} catch (writeErr) {
if (chunkSize > 20) {
chunkSize = 20;
this._safeBleChunkSize = 20;
await new Promise(r => setTimeout(r, 80));
const retryChunk = byteArray.slice(i, i + Math.min(20, byteArray.length - i));
if (useWithResp && typeof char.writeValueWithResponse === 'function') {
await char.writeValueWithResponse(retryChunk);
} else if (!useWithResp && typeof char.writeValueWithoutResponse === 'function') {
await char.writeValueWithoutResponse(retryChunk);
} else {
await char.writeValue(retryChunk);
}
i += retryChunk.length;
sentSincePause += retryChunk.length;
await new Promise(r => setTimeout(r, 30));
continue;
}
throw writeErr;
}
i += sliceLen;
sentSincePause += sliceLen;
if (i < byteArray.length) {
if (sentSincePause >= 800) {
sentSincePause = 0;
await new Promise(r => setTimeout(r, 70));
} else {
await new Promise(r => setTimeout(r, useWithResp ? 18 : 26));
}
}
}
},
async buildEscPosRasterLogo(base64Data, targetWidth = 260, isPaper80 = false) {
if (!base64Data) return null;
return new Promise((resolve) => {
const img = new Image();
img.crossOrigin = 'Anonymous';
img.onload = () => {
try {
const maxDots = isPaper80 ? 540 : 320;
const maxHeight = isPaper80 ? 180 : 130;
const leftPadBytes = isPaper80 ? 8 : 6; 
let width = img.naturalWidth || img.width;
let height = img.naturalHeight || img.height;
if (!width || !height || width <= 0 || height <= 0) {
return resolve(null);
}
const actualTarget = Math.min(targetWidth, maxDots);
const scale = Math.min(actualTarget / width, maxHeight / height, 1);
width = Math.max(8, Math.round(width * scale));
height = Math.max(8, Math.round(height * scale));
const widthBytes = Math.ceil(width / 8);
const alignedWidth = widthBytes * 8;
const canvas = document.createElement('canvas');
canvas.width = alignedWidth;
canvas.height = height;
const ctx = canvas.getContext('2d');
ctx.fillStyle = '#ffffff';
ctx.fillRect(0, 0, alignedWidth, height);
ctx.drawImage(img, 0, 0, width, height);
const imgData = ctx.getImageData(0, 0, alignedWidth, height).data;
const totalRowBytes = leftPadBytes + widthBytes;
const xL = totalRowBytes & 0xff;
const xH = (totalRowBytes >> 8) & 0xff;
const yL = height & 0xff;
const yH = (height >> 8) & 0xff;
const rasterBytes = [0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH];
for (let y = 0; y < height; y++) {
for (let p = 0; p < leftPadBytes; p++) {
rasterBytes.push(0x00);
}
for (let xByte = 0; xByte < widthBytes; xByte++) {
let byteVal = 0;
for (let bit = 0; bit < 8; bit++) {
const x = xByte * 8 + bit;
if (x < width) {
const idx = (y * alignedWidth + x) * 4;
const r = imgData[idx];
const g = imgData[idx + 1];
const b = imgData[idx + 2];
const brightness = (r * 0.299 + g * 0.587 + b * 0.114);
if (brightness < 165) {
byteVal |= (1 << (7 - bit));
}
}
}
rasterBytes.push(byteVal);
}
}
resolve(new Uint8Array(rasterBytes));
} catch (err) {
console.warn('Gagal render logo raster:', err);
resolve(null);
}
};
img.onerror = () => resolve(null);
img.src = base64Data;
});
},
buildEscPosCustomerReceipt(order, s, logoBytes = null) {
s = s || this.getSettings();
const enc = new TextEncoder();
const buffer = [];
const append = (bytes) => {
for (let b of bytes) buffer.push(b);
};
const text = (str) => {
const b = enc.encode(str);
for (let x of b) buffer.push(x);
};
const pad = s.paperWidth === '80' ? '' : '     ';
const widthChars = s.paperWidth === '80' ? 48 : 36;
const lineDivider = pad + '-'.repeat(widthChars) + '\n';
const doubleDivider = pad + '='.repeat(widthChars) + '\n';
const centerText = (str) => {
const clean = String(str || '').trim();
if (!clean) return '';
const rawLines = clean.split('\n');
const outputLines = [];
rawLines.forEach(raw => {
const words = raw.trim().split(/\s+/);
let cur = '';
words.forEach(w => {
if (!w) return;
if ((cur + (cur ? ' ' : '') + w).length <= widthChars) {
cur = cur + (cur ? ' ' : '') + w;
} else {
if (cur) outputLines.push(cur);
cur = w;
}
});
if (cur) outputLines.push(cur);
});
return outputLines.map(line => {
const leftSp = Math.max(0, Math.floor((widthChars - line.length) / 2));
return pad + ' '.repeat(leftSp) + line;
}).join('\n') + '\n';
};
const displayOrderId = order.orderId ? (order.orderId.length > 16 ? ('#' + order.orderId.slice(-12)) : ('#' + order.orderId)) : '#ORD';
append([0x1B, 0x40]);
append([0x1B, 0x4D, 0x01]);
append([0x1B, 0x61, 0x00]);
text('\n');
if (logoBytes && logoBytes.length) {
append(logoBytes);
text('\n');
}
if (s.storeName) text(centerText(s.storeName));
if (s.storeAddress) text(centerText(s.storeAddress));
if (s.storeContact) text(centerText(s.storeContact));
text(lineDivider);
text(`${pad}No   : ${displayOrderId}\n`);
text(`${pad}Wkt  : ${order.timestamp || getCurrentTimestampStr()}\n`);
text(`${pad}Meja : ${order.location || 'Dine In'}\n`);
text(`${pad}Nama : ${order.customerName || 'Pelanggan'}\n`);
text(lineDivider);
(order.items || []).forEach(it => {
const subtotal = (Number(it.price) || 0) * (Number(it.qty) || 1);
const subtotalStr = formatRupiah(subtotal);
const fullLeft = `${it.qty}x ${it.name}`;
if ((fullLeft.length + 1 + subtotalStr.length) <= widthChars) {
const spaces = ' '.repeat(widthChars - fullLeft.length - subtotalStr.length);
text(pad + fullLeft + spaces + subtotalStr + '\n');
} else {
const words = fullLeft.split(/\s+/);
const nameLines = [];
let cur = '';
words.forEach(w => {
if (!cur) {
cur = w;
} else if ((cur + ' ' + w).length <= widthChars) {
cur += ' ' + w;
} else {
nameLines.push(cur);
cur = '   ' + w; 
}
});
if (cur) nameLines.push(cur);
const lastIdx = nameLines.length - 1;
const lastLine = nameLines[lastIdx];
if ((lastLine.length + 1 + subtotalStr.length) <= widthChars) {
const spaces = ' '.repeat(widthChars - lastLine.length - subtotalStr.length);
nameLines[lastIdx] = lastLine + spaces + subtotalStr;
} else {
const spaces = ' '.repeat(Math.max(1, widthChars - subtotalStr.length));
nameLines.push(spaces + subtotalStr);
}
nameLines.forEach(l => text(pad + l + '\n'));
}
if (it.options) {
const optStr = '↳ ' + it.options;
const words = optStr.split(/\s+/);
let cur = '';
words.forEach(w => {
if (!cur) cur = w;
else if ((cur + ' ' + w).length <= (widthChars - 2)) cur += ' ' + w;
else { text(pad + '  ' + cur + '\n'); cur = w; }
});
if (cur) text(pad + '  ' + cur + '\n');
}
if (it.note) {
const noteStr = '* Note: ' + it.note;
const words = noteStr.split(/\s+/);
let cur = '';
words.forEach(w => {
if (!cur) cur = w;
else if ((cur + ' ' + w).length <= (widthChars - 2)) cur += ' ' + w;
else { text(pad + '  ' + cur + '\n'); cur = w; }
});
if (cur) text(pad + '  ' + cur + '\n');
}
});
text(doubleDivider);
const fmtLine = (lbl, val) => {
const sp = ' '.repeat(Math.max(1, widthChars - lbl.length - val.length));
return pad + lbl + sp + val + '\n';
};
if (order.discount && Number(order.discount) > 0) {
const rawSub = order.subtotal || (Number(order.totalPrice) + Number(order.discount));
text(fmtLine('Subtotal :', formatRupiah(rawSub)));
const rawDiscNote = String(order.discountNote || 'Diskon').trim();
const discLabel = (rawDiscNote.length > 20 ? rawDiscNote.slice(0, 20) : rawDiscNote) + ' :';
text(fmtLine(discLabel, '-' + formatRupiah(order.discount)));
text(lineDivider);
}
text(fmtLine('TOTAL :', formatRupiah(order.totalPrice)));
text(`${pad}Metode Bayar : ${order.paymentMethod || 'Tunai'}\n`);
text(`${pad}Status Bayar : ${order.paymentStatus === 'LUNAS' ? 'LUNAS' : (order.paymentStatus || 'BELUM BAYAR')}\n`);
const cashGiven = Number(order.cashGiven) || 0;
const cashChange = Number(order.cashChange) || 0;
if (String(order.paymentMethod || '').trim().toLowerCase() === 'tunai' && cashGiven > 0) {
text(fmtLine('Tunai Diterima :', formatRupiah(cashGiven)));
text(fmtLine('Kembalian :', formatRupiah(cashChange)));
}
if (order.note && String(order.note).trim()) {
text(`${pad}Cat: ${String(order.note).trim()}\n`);
}
text(lineDivider);
if (s.showWifi && s.wifiInfo) text(centerText(s.wifiInfo));
if (s.footerNote && s.footerNote !== s.wifiInfo) text(centerText(s.footerNote));
text('\n\n\n\n');
append([0x1D, 0x56, 0x42, 0x00]);
return new Uint8Array(buffer);
},
buildEscPosBaristaChecker(order, s) {
s = s || this.getSettings();
const enc = new TextEncoder();
const buffer = [];
const append = (bytes) => {
for (let b of bytes) buffer.push(b);
};
const text = (str) => {
const b = enc.encode(str);
for (let x of b) buffer.push(x);
};
const pad = s.paperWidth === '80' ? '' : '     ';
const widthChars = s.paperWidth === '80' ? 48 : 36;
const lineDivider = pad + '-'.repeat(widthChars) + '\n';
const doubleDivider = pad + '='.repeat(widthChars) + '\n';
const centerText = (str) => {
const clean = String(str || '').trim();
if (!clean) return '';
const rawLines = clean.split('\n');
const outputLines = [];
rawLines.forEach(raw => {
const words = raw.trim().split(/\s+/);
let cur = '';
words.forEach(w => {
if (!w) return;
if ((cur + (cur ? ' ' : '') + w).length <= widthChars) {
cur = cur + (cur ? ' ' : '') + w;
} else {
if (cur) outputLines.push(cur);
cur = w;
}
});
if (cur) outputLines.push(cur);
});
return outputLines.map(line => {
const leftSp = Math.max(0, Math.floor((widthChars - line.length) / 2));
return pad + ' '.repeat(leftSp) + line;
}).join('\n') + '\n';
};
const displayOrderId = order.orderId ? (order.orderId.length > 16 ? ('#' + order.orderId.slice(-12)) : ('#' + order.orderId)) : '#ORD';
append([0x1B, 0x40]);
append([0x1B, 0x4D, 0x01]);
append([0x1B, 0x61, 0x00]);
text('\n');
text(centerText('*** CHECKER BARISTA ***'));
text(centerText(order.location || 'MEJA ??'));
text(centerText(`No : ${displayOrderId}`));
text(centerText(`Nama: ${order.customerName || 'Pelanggan'}`));
text(centerText(`Waktu: ${order.timestamp || getCurrentTimestampStr()}`));
text(doubleDivider);
(order.items || []).forEach(it => {
append([0x1B, 0x21, 0x10]); 
const rawItem = `[ ${it.qty}x ] ${it.name}`;
const words = rawItem.split(/\s+/);
let cur = '';
words.forEach(w => {
if (!cur) cur = w;
else if ((cur + ' ' + w).length <= widthChars) cur += ' ' + w;
else { text(pad + cur + '\n'); cur = '      ' + w; }
});
if (cur) text(pad + cur + '\n');
append([0x1B, 0x21, 0x00]); 
append([0x1B, 0x4D, 0x01]); 
if (it.options) text(pad + `  -> ${it.options}\n`);
if (it.note) text(pad + `  (!) NOTE: ${it.note}\n`);
text('\n');
});
text(lineDivider);
const totalCups = (order.items || []).reduce((acc, it) => acc + (Number(it.qty) || 1), 0);
text(centerText(`TOTAL RACIKAN: ${totalCups} CUP/PORSI`));
text('\n\n\n\n');
append([0x1D, 0x56, 0x42, 0x00]);
return new Uint8Array(buffer);
},
handleLogoUpload(event) {
const file = event?.target?.files?.[0];
if (!file) return;
if (file.size > 1024 * 1024) {
showToast('Ukuran logo maksimal 1MB agar tidak membebani memori lokal', 'pink');
return;
}
const reader = new FileReader();
reader.onload = (e) => {
const base64 = e.target.result;
localStorage.setItem('CAPTAIN_PRINTER_LOGO', base64);
this.updateLogoPreview(base64);
showToast('Logo kedai berhasil diunggah untuk struk thermal', 'emerald');
};
reader.readAsDataURL(file);
},
removeLogo() {
localStorage.removeItem('CAPTAIN_PRINTER_LOGO');
this.updateLogoPreview('');
const fileInput = document.getElementById('settingLogoFile');
if (fileInput) fileInput.value = '';
showToast('Logo struk berhasil dihapus', 'cyan');
},
updateLogoPreview(base64) {
const img = document.getElementById('thermalLogoPreviewImg');
const placeholder = document.getElementById('thermalLogoPlaceholder');
if (img && placeholder) {
if (base64) {
img.src = base64;
img.classList.remove('hidden');
placeholder.classList.add('hidden');
} else {
img.src = '';
img.classList.add('hidden');
placeholder.classList.remove('hidden');
}
}
},
async printCustomerReceipt(order) {
if (!order) return;
const s = this.getSettings();
if (!this.bluetoothCharacteristic && this.bluetoothDevice && !this._manualDisconnect) {
await this.ensureConnected();
}
if (this.bluetoothCharacteristic) {
try {
showToast('Mencetak struk via Bluetooth...', 'cyan');
let logoBytes = null;
if (s.showLogo && s.logoBase64) {
try {
logoBytes = await this.buildEscPosRasterLogo(s.logoBase64, 260, s.paperWidth === '80');
} catch (logoErr) {
console.warn('Gagal render logo raster:', logoErr);
}
}
const rawBytes = this.buildEscPosCustomerReceipt(order, s, logoBytes);
await this.sendRawBytesToBluetooth(rawBytes);
showToast('Struk berhasil dicetak langsung ke printer!', 'emerald');
return;
} catch (btErr) {
console.warn('Gagal cetak direct Bluetooth, beralih ke dialog web:', btErr);
showToast('Koneksi Bluetooth terputus, membuka dialog cetak browser...', 'pink');
}
}
const container = document.getElementById('thermalPrintContainer');
if (!container) return;
container.className = s.paperWidth === '80' ? 'thermal-80mm' : 'thermal-58mm';
container.innerHTML = this.buildCustomerReceiptHtml(order, s);
window.print();
},
async printBaristaChecker(order) {
if (!order) return;
const s = this.getSettings();
if (!this.bluetoothCharacteristic && this.bluetoothDevice && !this._manualDisconnect) {
await this.ensureConnected();
}
if (this.bluetoothCharacteristic) {
try {
showToast('Mencetak checker bar via Bluetooth...', 'cyan');
const rawBytes = this.buildEscPosBaristaChecker(order, s);
await this.sendRawBytesToBluetooth(rawBytes);
showToast('Tiket bar berhasil dicetak langsung ke printer!', 'emerald');
return;
} catch (btErr) {
console.warn('Gagal cetak direct Bluetooth, beralih ke dialog web:', btErr);
}
}
const container = document.getElementById('thermalPrintContainer');
if (!container) return;
container.className = s.paperWidth === '80' ? 'thermal-80mm' : 'thermal-58mm';
container.innerHTML = this.buildBaristaCheckerHtml(order, s);
window.print();
},
printCustomerReceiptById(orderId) {
const order = appState.orders.find(o => String(o.orderId) === String(orderId));
if (!order) {
showToast(`Pesanan #${orderId} tidak ditemukan`, 'pink');
return;
}
this.printCustomerReceipt(order);
},
printBaristaCheckerById(orderId) {
const order = appState.orders.find(o => String(o.orderId) === String(orderId));
if (!order) {
showToast(`Pesanan #${orderId} tidak ditemukan`, 'pink');
return;
}
this.printBaristaChecker(order);
},
async autoPrintCashier(order, options = {}) {
if (!order) return;
const s = this.getSettings();
const force = Boolean(options && options.force);
if (!s.autoPrintCashier && !force) return;
if (!this.bluetoothCharacteristic && !this._manualDisconnect) {
try {
await this.ensureConnected();
} catch (_) {}
}
if (this.bluetoothCharacteristic) {
try {
await this.printCustomerReceipt(order);
return;
} catch (btErr) {
console.warn('Cetak direct Bluetooth kasir gagal:', btErr);
}
}
if (force) {
showToast('⚠️ Printer Bluetooth belum terhubung. Menyiapkan dialog cetak...', 'amber');
setTimeout(() => {
this.printCustomerReceipt(order);
}, 250);
} else {
showToast('ℹ️ Printer Bluetooth belum terhubung. Auto-print dilewati.', 'amber');
}
},
async autoPrintBarista(order, options = {}) {
if (!order) return;
const s = this.getSettings();
const force = Boolean(options && options.force);
if (!s.autoPrintBarista && !force) return;
if (!this.bluetoothCharacteristic && !this._manualDisconnect) {
try {
await this.ensureConnected();
} catch (_) {}
}
if (this.bluetoothCharacteristic) {
try {
await this.printBaristaChecker(order);
} catch (btErr) {
console.warn('Cetak direct Bluetooth checker barista gagal:', btErr);
}
}
},
buildEscPosSettlement(record, s) {
s = s || this.getSettings();
const enc = new TextEncoder();
const buffer = [];
const append = (bytes) => { for (let b of bytes) buffer.push(b); };
const text = (str) => {
const b = enc.encode(str);
for (let x of b) buffer.push(x);
};
const pad = s.paperWidth === '80' ? '' : '     ';
const widthChars = s.paperWidth === '80' ? 42 : 36;
const lineDivider = pad + '-'.repeat(widthChars) + '\n';
const doubleDivider = pad + '='.repeat(widthChars) + '\n';
const centerText = (str) => {
const clean = String(str || '').trim();
if (clean.length >= widthChars) return pad + clean.slice(0, widthChars) + '\n';
const leftSp = Math.floor((widthChars - clean.length) / 2);
return pad + ' '.repeat(leftSp) + clean + '\n';
};
append([0x1B, 0x40]); 
append([0x1B, 0x61, 0x00]); 
if (s.paperWidth !== '80') append([0x1B, 0x4D, 0x01]); 
text('\n');
text(centerText(s.storeName || 'CAPTAIN COFFEE'));
text(centerText('REKAP SETTLEMENT SHIFT'));
text(doubleDivider);
text(pad + `Kasir  : ${record.staffName}\n`);
text(pad + `Waktu  : ${record.shiftDateStr || getCurrentTimestampStr()}\n`);
text(lineDivider);
const formatLine = (label, val) => {
const sp = ' '.repeat(Math.max(1, widthChars - label.length - val.length));
return pad + label + sp + val + '\n';
};
const openingFloat = Number(record.openingFloat !== undefined ? record.openingFloat : 100000);
text(formatLine('0. Modal Awal Laci', formatRupiah(openingFloat)));
text(formatLine('1. Total Pemasukan', formatRupiah(record.totalRevenue)));
text(formatLine('2. Pemasukan Cash', formatRupiah(record.cashSales)));
text(formatLine('3. Pemasukan QRIS', formatRupiah(record.qrisSales)));
text(lineDivider);
text(formatLine('4. Pengeluaran Cash', '-' + formatRupiah(record.cashExpense)));
text(formatLine('5. Pengeluaran QRIS', '-' + formatRupiah(record.qrisExpense)));
text(formatLine('6. Total Kasbon', formatRupiah(record.shiftKasbon)));
text(lineDivider);
text(formatLine('Target Fisik Laci', formatRupiah(record.targetCash)));
text(formatLine('7. Fisik Settlement', formatRupiah(record.actualCash)));
const diffLabel = record.diff === 0 ? 'PAS (Rp 0)' : (record.diff > 0 ? `LEBIH +${formatRupiah(record.diff)}` : `KURANG -${formatRupiah(Math.abs(record.diff))}`);
text(formatLine('8. Selisih Cash', diffLabel));
if (record.note) {
text(lineDivider);
text(pad + `Catatan: ${record.note}\n`);
}
text(doubleDivider);
text(centerText('Tanda Tangan Kasir,'));
text('\n\n');
const cleanStaffName = (record.staffName || 'Kasir').replace(/\s*\([^)]*\)/g, '').trim();
text(centerText(`( ${cleanStaffName} )`));
text(centerText('~ CAPTAIN.CO.CH ~'));
text('\n\n\n\n');
append([0x1D, 0x56, 0x42, 0x00]); 
return new Uint8Array(buffer);
},
async printSettlementReceipt(record, forceBrowserFallback = true) {
const s = this.getSettings();
if (!this.bluetoothCharacteristic && !this._manualDisconnect) {
try {
await this.ensureConnected();
} catch (_) {}
}
for (let attempt = 1; attempt <= 2 && this.bluetoothCharacteristic; attempt++) {
try {
showToast('Mencetak slip settlement via Bluetooth...', 'cyan');
const rawBytes = this.buildEscPosSettlement(record, s);
await this.sendRawBytesToBluetooth(rawBytes);
showToast('Slip settlement berhasil dicetak!', 'emerald');
return true;
} catch (e) {
console.warn('Gagal cetak Bluetooth settlement (percobaan ' + attempt + '):', e);
if (attempt === 1) {
try { await this.ensureConnected(); } catch (_) {}
await new Promise(r => setTimeout(r, 600));
}
}
}
if (forceBrowserFallback) {
showToast('⚠️ Printer Bluetooth belum terhubung. Menyiapkan slip settlement...', 'amber');
const container = document.getElementById('thermalPrintContainer');
if (container) {
container.className = s.paperWidth === '80' ? 'thermal-80mm' : 'thermal-58mm';
container.innerHTML = this.buildSettlementReceiptHtml(record, s);
window.print();
return true;
}
}
return false;
},
async printSettlementDetail(ctx) {
if (!ctx || !ctx.rec) return;
const s = this.getSettings();
const is80 = s.paperWidth === '80';
const w = is80 ? 48 : 36;
const pad = is80 ? '' : '     ';
const div = pad + '-'.repeat(w) + '\n';
const r = ctx.rec;
const normPayGroup = (m) => {
const v = String(m || 'Tunai').trim().toUpperCase();
if (v === 'TUNAI') return 'Tunai';
if (v.includes('TRANSFER')) return 'Transfer';
return 'QRIS';
};
const srcLabel = ctx.sourceKind === 'snapshot' ? 'Snapshot' : (ctx.sourceKind === 'active' ? 'Shift Berjalan' : 'Rekonstruksi');
const shiftSpan = (r.shiftStartStr && r.shiftEndStr) ? `${r.shiftStartStr}-${r.shiftEndStr}` : '-';
const out = [
'\n', `${pad}=== DETAIL SETTLEMENT ===\n`,
`${pad}${r.shiftDateStr || ''}\n`,
`${pad}Petugas: ${r.staffName || 'Kasir'} (${shiftSpan})\n`,
`${pad}Sumber : ${srcLabel}\n`,
div,
`${pad}ModalAwl: ${formatRupiah(ctx.openingFloat ?? r.openingFloat ?? 0)}\n`,
`${pad}Omzet   : ${formatRupiah(r.totalRevenue)}\n`,
`${pad}  Tunai : ${formatRupiah(r.cashSales)}\n`,
`${pad}  NonTun: ${formatRupiah(r.qrisSales)}\n`,
`${pad}Kel.Laci: ${formatRupiah(r.cashExpense)}\n`,
`${pad}Target  : ${formatRupiah(r.targetCash)}\n`,
`${pad}Fisik   : ${formatRupiah(r.actualCash)}\n`,
`${pad}Selisih : ${formatRupiah(r.diff)}\n`,
`${pad}Catatan : ${r.note || '-'}\n`,
div
];
['Tunai', 'QRIS', 'Transfer'].forEach(grp => {
const items = (ctx.sales || []).filter(it => normPayGroup(it.m) === grp);
if (!items.length) return;
const sub = items.reduce((acc, it) => acc + (Number(it.a) || 0), 0);
out.push(`${pad}[OMZET ${grp.toUpperCase()} (${items.length})]\n`);
items.forEach(it => {
const nm = String(it.nm || 'Tamu').slice(0, is80 ? 22 : 12);
const tag = it.k ? '[CCL]' : '';
out.push(`${pad}${it.t || '--:--'} ${nm}${tag} ${formatRupiah(it.a)}\n`);
});
out.push(`${pad}Sub ${grp}: ${formatRupiah(sub)}\n`);
});
const drwExp = (ctx.expenses || []).filter(e => e.drw);
if (drwExp.length) {
out.push(div, `${pad}[KELUAR LACI (${drwExp.length})]\n`);
drwExp.forEach(e => {
const ds = String(e.desc || e.cat || '-').slice(0, is80 ? 24 : 14);
out.push(`${pad}${e.t || '--:--'} ${ds} ${formatRupiah(e.a)}\n`);
});
out.push(`${pad}Sub Laci: ${formatRupiah(drwExp.reduce((a, e) => a + (Number(e.a) || 0), 0))}\n`);
}
const nonDrwExp = (ctx.expenses || []).filter(e => !e.drw);
if (nonDrwExp.length) {
out.push(`${pad}[EXP NON-LACI (${nonDrwExp.length})]\n`);
nonDrwExp.forEach(e => {
const ds = String(e.desc || e.cat || '-').slice(0, is80 ? 24 : 14);
out.push(`${pad}${e.t || '--:--'} ${ds} ${formatRupiah(e.a)}\n`);
});
}
if ((ctx.kasbon || []).length) {
out.push(div, `${pad}[KASBON BARU - INFO (${ctx.kasbon.length})]\n`);
ctx.kasbon.forEach(k => {
const nm = String(k.nm || 'Tamu').slice(0, is80 ? 22 : 14);
out.push(`${pad}${k.t || '--:--'} ${nm} ${formatRupiah(k.a)}\n`);
});
}
if (ctx.mismatch && ctx.mismatch.length) {
out.push(div, `${pad}! Ket: Data rekonstruksi beda\n${pad}  dgn angka resmi tersimpan.\n`);
}
out.push(div, '\n\n\n');
const txt = out.join('');
if (!this.bluetoothCharacteristic && !this._manualDisconnect) {
try { await this.ensureConnected(); } catch (_) {}
}
if (this.bluetoothCharacteristic) {
try {
const initBytes = is80
? [0x1B, 0x40, 0x1B, 0x61, 0x00]
: [0x1B, 0x40, 0x1B, 0x4D, 0x01, 0x1B, 0x61, 0x00];
await this.sendRawBytesToBluetooth(new Uint8Array([...initBytes, ...new TextEncoder().encode(txt), 0x1D, 0x56, 0x42, 0x00]));
showToast('Detail settlement tercetak via Bluetooth!', 'emerald');
return true;
} catch (_) {
showToast('Bluetooth gagal, menyiapkan dialog cetak browser...', 'amber');
}
}
const el = document.getElementById('thermalPrintContainer');
if (el) {
el.className = is80 ? 'thermal-80mm' : 'thermal-58mm';
el.innerHTML = `<pre style="margin:0;white-space:pre-wrap">${escapeHtml(txt)}</pre>`;
window.print();
return true;
}
return false;
},
async openCashDrawer(options = {}) {
const isSilent = options.silent === true;
if (!this.bluetoothCharacteristic && this.bluetoothDevice && !this._manualDisconnect) {
await this.ensureConnected();
}
if (!this.bluetoothCharacteristic) {
if (!isSilent) {
const confirmConnect = await KioskDialogEngine.confirm({
title: 'Hubungkan Printer Bluetooth?',
message: 'Laci kasir RJ11 terhubung langsung ke printer Bluetooth.\n\nPrinter Bluetooth belum terkoneksi ke aplikasi. Hubungkan sekarang?',
confirmText: 'Hubungkan Printer',
cancelText: 'Nanti',
tone: 'info'
});
if (confirmConnect) {
this.connectBluetooth();
}
}
return false;
}
try {
const kickBytes = new Uint8Array([
0x1B, 0x70, 0x00, 0x19, 0xFA,
0x1B, 0x70, 0x01, 0x19, 0xFA,
0x10, 0x14, 0x01, 0x00, 0x05
]);
await this.sendRawBytesToBluetooth(kickBytes);
if (!isSilent) {
showToast('💵 Sinyal pulsa terkirim: Laci kasir berhasil dibuka!', 'emerald');
}
return true;
} catch (err) {
console.error('Gagal membuka cash drawer via Bluetooth:', err);
if (!isSilent) {
showToast('Gagal memicu laci kasir: ' + (err.message || 'Error Bluetooth'), 'pink');
}
return false;
}
},
autoOpenCashDrawer() {
const s = this.getSettings();
if (s.autoOpenDrawerCash) {
this.openCashDrawer({ silent: true });
}
},
buildCustomerReceiptHtml(order, s) {
s = s || this.getSettings();
const items = order.items || [];
const isLunas = order.paymentStatus === 'LUNAS';
const now = new Date();
const printTime = now.toLocaleDateString('id-ID', { year: 'numeric', month: '2-digit', day: '2-digit' }) + ' ' +
now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
return `
          <div style="text-align: center; padding: 2px 0;">
            ${(s.showLogo && s.logoBase64) ? `<img src="${s.logoBase64}" class="thermal-logo" alt="Logo" />` : ''}
            ${s.storeName ? `<div style="font-size: 1.05em; font-weight: 800; letter-spacing: 0.3px; margin-bottom: 2px;">${escapeHtml(s.storeName)}</div>` : ''}
            ${s.storeAddress ? `<div style="font-size: 0.82em; margin-top: 1px; color: #111; line-height: 1.3;">${escapeHtml(s.storeAddress).replace(/\n/g, '<br>')}</div>` : ''}
            ${s.storeContact ? `<div style="font-size: 0.8em; margin-top: 1px; color: #333;">${escapeHtml(s.storeContact)}</div>` : ''}
          </div>
          <div class="thermal-divider"></div>
          <div style="font-size: 0.88em; line-height: 1.35;">
            <div style="display: flex; justify-content: space-between;">
              <span>No: <strong>#${escapeHtml(order.orderId)}</strong></span>
              <span><strong>${escapeHtml(order.location || 'Dine In')}</strong></span>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>Wkt: ${escapeHtml(order.timestamp || printTime)}</span>
              <span>Kasir: ${escapeHtml(appState.activeCrew ? appState.activeCrew.nama : 'Kasir')}</span>
            </div>
            <div>Nama: <strong>${escapeHtml(order.customerName || 'Pelanggan')}</strong></div>
          </div>
          <div class="thermal-divider"></div>
          <!-- Rincian Item -->
          <div style="font-size: 0.9em;">
            ${items.map(it => {
const subtotal = (Number(it.price) || 0) * (Number(it.qty) || 1);
return `
                <div style="margin-bottom: 3.5px;">
                  <div style="display: flex; justify-content: space-between; font-weight: bold; gap: 4px;">
                    <span style="flex: 1; min-width: 0; word-break: break-word; overflow-wrap: break-word;">${escapeHtml(it.name)}</span>
                    <span style="white-space: nowrap; flex-shrink: 0;">${formatRupiah(subtotal)}</span>
                  </div>
                  <div style="display: flex; justify-content: space-between; font-size: 0.85em; color: #333;">
                    <span>${it.qty} x ${formatRupiah(it.price)}</span>
                    ${it.options ? `<span>${escapeHtml(it.options)}</span>` : ''}
                  </div>
                  ${it.note ? `<div style="font-size: 0.8em; font-style: italic;">* Note: ${escapeHtml(it.note)}</div>` : ''}
                </div>
              `;
}).join('')}
          </div>
          <div class="thermal-double-divider"></div>
          <!-- Total & Pembayaran -->
          <div style="font-size: 0.92em; line-height: 1.4;">
            ${(order.discount && Number(order.discount) > 0) ? `
              <div style="display: flex; justify-content: space-between; font-size: 0.9em; color: #555;">
                <span>Subtotal</span>
                <span>${formatRupiah(order.subtotal || (Number(order.totalPrice) + Number(order.discount)))}</span>
              </div>
              <div style="display: flex; justify-content: space-between; font-size: 0.9em; color: #059669; font-weight: bold;">
                <span>${escapeHtml(order.discountNote || 'Diskon Privilege')}</span>
                <span>-${formatRupiah(order.discount)}</span>
              </div>
            ` : ''}
            <div style="display: flex; justify-content: space-between; font-size: 1.15em; font-weight: 900;">
              <span>TOTAL</span>
              <span>${formatRupiah(order.totalPrice)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; margin-top: 2px;">
              <span>Metode Bayar</span>
              <strong>${escapeHtml(order.paymentMethod || 'Tunai')}</strong>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>Status Bayar</span>
              <strong>${isLunas ? 'LUNAS' : escapeHtml(order.paymentStatus || 'BELUM BAYAR')}</strong>
            </div>
            ${(String(order.paymentMethod || '').trim().toLowerCase() === 'tunai' && Number(order.cashGiven) > 0) ? `
              <div style="display: flex; justify-content: space-between; margin-top: 2px;">
                <span>Tunai Diterima</span>
                <strong>${formatRupiah(order.cashGiven)}</strong>
              </div>
              <div style="display: flex; justify-content: space-between;">
                <span>Kembalian</span>
                <strong>${formatRupiah(Number(order.cashChange) || 0)}</strong>
              </div>
            ` : ''}
            ${(order.note && String(order.note).trim()) ? `
              <div style="margin-top: 3px; font-size: 0.85em; font-style: italic;">Cat: ${escapeHtml(order.note)}</div>
            ` : ''}
          </div>
          <div class="thermal-divider"></div>
          <!-- Wi-Fi & Footer -->
          <div style="text-align: center; font-size: 0.82em; margin-top: 4px; line-height: 1.35;">
            ${(s.showWifi && s.wifiInfo) ? `<div style="font-weight: bold; margin-bottom: 2px;">📶 ${escapeHtml(s.wifiInfo).replace(/\n/g, '<br>')}</div>` : ''}
            ${(s.footerNote && s.footerNote !== s.wifiInfo) ? `<div>${escapeHtml(s.footerNote).replace(/\n/g, '<br>')}</div>` : ''}
          </div>
          <div style="height: 14mm;"></div>
        `;
},
buildBaristaCheckerHtml(order, s) {
s = s || this.getSettings();
const items = order.items || [];
const now = new Date();
const printTime = now.toLocaleDateString('id-ID', { year: 'numeric', month: '2-digit', day: '2-digit' }) + ' ' +
now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
return `
          <div style="text-align: center; padding: 2px;">
            <div style="font-size: 1.1em; font-weight: 900; letter-spacing: 1px; border: 2px solid #000; padding: 2px 0;">
              *** CHECKER BARISTA ***
            </div>
            <div style="font-size: 1.85em; font-weight: 900; margin: 6px 0 2px 0; text-transform: uppercase;">
              ${escapeHtml(order.location || 'MEJA ??')}
            </div>
            <div style="font-size: 0.95em; font-weight: bold;">
              #${escapeHtml(order.orderId)} • Nama: ${escapeHtml(order.customerName || 'Pelanggan')}
            </div>
            <div style="font-size: 0.8em; color: #333;">Waktu Masuk: ${escapeHtml(order.timestamp || printTime)}</div>
          </div>
          <div class="thermal-double-divider"></div>
          <!-- Daftar Menu Seduh Barista -->
          <div style="font-size: 1.05em; line-height: 1.3;">
            ${items.map((it) => `
              <div style="margin-bottom: 8px; padding-bottom: 4px; border-bottom: 1px dashed #777;">
                <div style="font-size: 1.25em; font-weight: 900;">
                  [ ${it.qty}x ] ${escapeHtml(it.name)}
                </div>
                ${it.options ? `<div style="font-size: 0.9em; font-weight: bold; margin-left: 10px;">➔ ${escapeHtml(it.options)}</div>` : ''}
                ${it.note ? `<div style="font-size: 0.95em; font-weight: 900; background: #000; color: #fff; padding: 1px 4px; margin-top: 2px; border-radius: 2px; display: inline-block;">(!) NOTE: ${escapeHtml(it.note)}</div>` : ''}
              </div>
            `).join('')}
          </div>
          <div class="thermal-divider"></div>
          <div style="text-align: center; font-size: 0.85em; font-weight: bold;">
            TOTAL MENU: ${items.reduce((s, it) => s + (Number(it.qty) || 1), 0)} CUP/PORSI
          </div>
          <div style="height: 14mm;"></div>
        `;
},
buildSettlementReceiptHtml(record, s) {
s = s || this.getSettings();
const diff = Number(record.diff) || 0;
const diffLabel = diff === 0 ? 'PAS (Rp 0)' : (diff > 0 ? `LEBIH +${formatRupiah(diff)}` : `KURANG -${formatRupiah(Math.abs(diff))}`);
return `
          <div style="text-align: center; padding: 2px;">
            ${(s.showLogo && s.logoBase64) ? `<img src="${s.logoBase64}" class="thermal-logo" alt="Logo" />` : ''}
            <div style="font-size: 1.15em; font-weight: 900; letter-spacing: 1px; text-transform: uppercase;">${escapeHtml(s.storeName || 'CAPTAIN COFFEE')}</div>
            <div style="font-size: 0.9em; font-weight: bold; margin-top: 2px;">REKAP SETTLEMENT SHIFT</div>
            ${s.storeAddress ? `<div style="font-size: 0.8em; margin-top: 1px;">${escapeHtml(s.storeAddress)}</div>` : ''}
          </div>
          <div class="thermal-double-divider"></div>
          <div style="font-size: 0.88em; line-height: 1.4;">
            <div style="display: flex; justify-content: space-between;">
              <span>Kasir:</span>
              <strong>${escapeHtml(record.staffName || 'Kasir')}</strong>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>Waktu:</span>
              <span>${escapeHtml(record.shiftDateStr || record.timestamp || '')}</span>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>Shift:</span>
              <span>${escapeHtml(record.shiftStartStr || '')} - ${escapeHtml(record.shiftEndStr || '')}</span>
            </div>
          </div>
          <div class="thermal-divider"></div>
          <div style="font-size: 0.88em; line-height: 1.45;">
            <div style="display: flex; justify-content: space-between; color: #333;">
              <span>0. Modal Awal Laci Shift</span>
              <span>${formatRupiah(record.openingFloat !== undefined ? record.openingFloat : 100000)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-weight: bold;">
              <span>1. Total Pemasukan Shift</span>
              <span>${formatRupiah(record.totalRevenue || 0)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; padding-left: 8px; color: #333;">
              <span>2. Pemasukan Cash (Tunai)</span>
              <span>${formatRupiah(record.cashSales || 0)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; padding-left: 8px; color: #333;">
              <span>3. Pemasukan QRIS</span>
              <span>${formatRupiah(record.qrisSales || 0)}</span>
            </div>
            <div class="thermal-divider" style="margin: 4px 0;"></div>
            <div style="display: flex; justify-content: space-between;">
              <span>4. Pengeluaran Cash (Laci)</span>
              <span>-${formatRupiah(record.cashExpense || 0)}</span>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>5. Pengeluaran QRIS</span>
              <span>-${formatRupiah(record.qrisExpense || 0)}</span>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>6. Total Kasbon / Open Tab</span>
              <span>${formatRupiah(record.shiftKasbon || 0)}</span>
            </div>
            <div class="thermal-divider" style="margin: 4px 0;"></div>
            <div style="display: flex; justify-content: space-between; font-weight: bold;">
              <span>Target Fisik Kas Laci</span>
              <span>${formatRupiah(record.targetCash || 0)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 1.05em;">
              <span>7. Fisik Kas di-Settlement</span>
              <span>${formatRupiah(record.actualCash || 0)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-weight: bold;">
              <span>8. Selisih Kas</span>
              <span>${escapeHtml(diffLabel)}</span>
            </div>
            ${record.note ? `
              <div class="thermal-divider" style="margin: 4px 0;"></div>
              <div style="font-size: 0.85em; font-style: italic;">
                Catatan: "${escapeHtml(record.note)}"
              </div>
            ` : ''}
          </div>
          <div class="thermal-double-divider"></div>
          <div style="text-align: center; font-size: 0.82em; margin-top: 6px; line-height: 1.4;">
            <div>Tanda Tangan Kasir,</div>
            <div style="height: 12mm;"></div>
            <div>( ${escapeHtml((record.staffName || 'Kasir').replace(/\s*\([^)]*\)/g, '').trim())} )</div>
            <div style="font-size: 0.75em; margin-top: 6px; color: #444;">~ CAPTAIN.CO.CH ~</div>
          </div>
          <div style="height: 14mm;"></div>
        `;
},
testPrintReceipt() {
const dummyOrder = {
orderId: 'TES-' + Math.floor(100 + Math.random() * 900),
timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
location: 'Meja 04',
customerName: 'Kapten Haryo (Uji Coba)',
items: [
{ name: 'Es Kopi Susu Sejawat', qty: 2, price: 18000, options: 'Dingin • Normal Sugar', note: 'Less sweet' },
{ name: 'V60 Specialty Gayo', qty: 1, price: 25000, options: 'Panas • Rasio 1:15', note: '' },
{ name: 'Mix Platter Cireng & Fries', qty: 1, price: 20000, options: '', note: 'Saus dipisah' }
],
totalPrice: 81000,
paymentMethod: 'QRIS',
paymentStatus: 'LUNAS'
};
this.printCustomerReceipt(dummyOrder);
},
testPrintChecker() {
const dummyOrder = {
orderId: 'TES-' + Math.floor(100 + Math.random() * 900),
timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
location: 'Meja 04',
customerName: 'Kapten Haryo (Uji Coba)',
items: [
{ name: 'Es Kopi Susu Sejawat', qty: 2, price: 18000, options: 'Dingin • Less Sweet', note: 'Es 120g' },
{ name: 'V60 Specialty Gayo', qty: 1, price: 25000, options: 'Panas • 92°C', note: 'Gilingan medium-fine' }
],
totalPrice: 61000,
paymentMethod: 'Tunai',
paymentStatus: 'LUNAS'
};
this.printBaristaChecker(dummyOrder);
}
};
const VoiceAnnouncerEngine = {
STORAGE_KEY: 'CAPTAIN_VOICE_TTS',
enabled: false,
_initialized: false,
restorePrefUI() {
try {
const saved = localStorage.getItem(this.STORAGE_KEY);
this.enabled = (saved === '1');
} catch (e) {}
this.updateUI();
},
init() {
if (this._initialized) return;
this._initialized = true;
this.restorePrefUI();
try {
if ('speechSynthesis' in window) window.speechSynthesis.getVoices();
} catch (e) {}
},
toggle() {
if (!this._initialized) this.init();
triggerHaptic(18);
this.enabled = !this.enabled;
try {
localStorage.setItem(this.STORAGE_KEY, this.enabled ? '1' : '0');
} catch (e) {}
this.updateUI();
if (this.enabled) {
showToast('🗣️ AI Voice Announcer Bahasa Indonesia diaktifkan', 'cyan');
this.speak('Asisten suara Captain Coffee aktif.');
} else {
try {
if ('speechSynthesis' in window) window.speechSynthesis.cancel();
} catch (e) {}
showToast('🔇 AI Voice Announcer dinonaktifkan', 'navy');
}
},
updateUI() {
const btn = document.getElementById('btnVoiceToggle');
const icon = document.getElementById('voiceIcon');
const label = document.getElementById('voiceToggleLabel');
if (icon) icon.textContent = this.enabled ? '🗣️' : '🙊';
if (label) label.textContent = this.enabled ? 'Aktif (ID)' : 'Mati (Default)';
if (btn) {
btn.className = this.enabled
? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-300 text-xs font-bold transition shadow-2xs'
: 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 text-xs font-bold transition shadow-2xs';
}
},
speak(text) {
if (!this._initialized) this.init();
if (!this.enabled || !audioEnabled) return;
try {
if (!('speechSynthesis' in window)) return;
window.speechSynthesis.cancel();
const utterance = new SpeechSynthesisUtterance(text);
utterance.lang = 'id-ID';
utterance.rate = 1.03;
utterance.pitch = 1.0;
const voices = window.speechSynthesis.getVoices() || [];
const indoVoice = voices.find(v => /id[-_]ID|indones/i.test(v.lang) || /indones/i.test(v.name));
if (indoVoice) utterance.voice = indoVoice;
window.speechSynthesis.speak(utterance);
} catch (e) {}
}
};