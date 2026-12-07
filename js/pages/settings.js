import { state, saveProfile, exportAll, restoreBackup, resetRoutineToWorkbook, deleteEverything, setSetting, notify } from '../store.js';
import { validateBackup } from '../db.js';
import { todayStr } from '../dates.js';
import { esc, icon, toast, confirmDialog, currencyList } from '../ui.js';

async function doExport() {
  const data = await exportAll();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `plate-backup-${todayStr()}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  await setSetting('lastBackup', new Date().toISOString()); notify(); toast('Backup downloaded');
}

export const settings = {
  title: 'Profile & Settings',
  async render() {
    const p = state.profile;
    const last = state.settings.lastBackup ? new Date(state.settings.lastBackup).toLocaleString() : 'never';
    return `<div class="page-head"><h1>Profile &amp; Settings</h1></div>
      <form class="card" id="pform" novalidate>
        <h3>Profile</h3>
        <label class="field"><span>Name</span><input name="name" value="${esc(p.name)}" autocomplete="off"></label>
        <label class="field"><span>Age</span><input name="age" type="number" inputmode="numeric" min="0" max="120" value="${p.age ?? ''}"></label>
        <div class="row gap"><label class="field grow"><span>Daily calorie target (kcal)</span><input name="calorieTarget" type="number" inputmode="numeric" min="500" max="10000" required value="${p.calorieTarget}"></label>
          <label class="field grow"><span>Daily protein target (g)</span><input name="proteinTarget" type="number" inputmode="numeric" min="10" max="500" required value="${p.proteinTarget}"></label></div>
        <label class="field"><span>Currency</span><select name="currency">${currencyList.map((c) => `<option ${c === p.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <p class="muted small">Targets never change on their own. Past days keep the targets they had.</p>
        <div class="error" id="perr" role="alert"></div>
        <button class="btn primary" type="submit">Save profile</button>
      </form>

      <section class="card"><h3>Backup &amp; restore</h3>
        <p class="muted small">All data lives only on this device. Export a JSON backup now and then — especially before clearing browser data. Last backup: ${esc(last)}.</p>
        <div class="row gap wrap"><button class="btn" data-act="export">${icon('download')} Export backup</button>
        <button class="btn" data-act="import">${icon('upload')} Import backup</button><input type="file" id="ifile" accept="application/json,.json" hidden></div>
      </section>

      <section class="card"><h3>Routine &amp; data</h3>
        <p class="muted small">Restore the original weekly routine, foods and meals from your workbook. Your history, purchases and profile are kept.</p>
        <button class="btn" data-act="resetRoutine">Restore workbook routine</button>
        <hr>
        <p class="muted small">Permanently delete your history, purchases and profile, and reset everything to the workbook defaults.</p>
        <button class="btn danger" data-act="wipe">${icon('trash')} Delete all my data</button>
      </section>

      <section class="card"><h3>Install on your phone</h3>
        <p class="small">Open this page in <b>Chrome on Android</b>, tap the ⋮ menu → <b>Add to Home screen</b> (or <b>Install app</b>). It then opens full-screen and works offline. The page must be served over HTTPS (or localhost) — see README.</p>
        <p class="muted small" id="storinfo"></p>
      </section>
      <p class="foot-note">Plate · local-first · no account · no server · your data never leaves this device.</p>`;
  },
  async mount(view) {
    try {
      if (navigator.storage?.estimate) {
        const e = await navigator.storage.estimate(); const persisted = await navigator.storage.persisted?.();
        const el = view.querySelector('#storinfo'); if (el) el.textContent = `Storage used: ${(e.usage / 1024).toFixed(0)} KB · ${persisted ? 'persistent storage granted' : 'storage may be cleared if the browser is low on space — keep backups'}.`;
      }
    } catch { /* ignore */ }
    const form = view.querySelector('#pform'); if (!form) return;
    form.onsubmit = async (e) => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(form)); const err = view.querySelector('#perr');
      const k = Number(d.calorieTarget), pr = Number(d.proteinTarget);
      if (!(k >= 500 && k <= 10000)) return (err.textContent = 'Calorie target must be between 500 and 10,000.');
      if (!(pr >= 10 && pr <= 500)) return (err.textContent = 'Protein target must be between 10 and 500 g.');
      err.textContent = '';
      await saveProfile({ name: d.name.trim(), age: d.age === '' ? null : Number(d.age), calorieTarget: k, proteinTarget: pr, currency: d.currency });
      toast('Profile saved');
    };
    const file = view.querySelector('#ifile');
    file.onchange = async () => {
      const f = file.files[0]; file.value = ''; if (!f) return;
      try {
        const obj = JSON.parse(await f.text()); validateBackup(obj);
        const n = (obj.data.days || []).length;
        if (await confirmDialog({ title: 'Restore this backup?', message: `This replaces ALL data on this device with the backup (${obj.data.foods.length} foods, ${obj.data.meals.length} meals, ${n} daily records). Exported ${obj.exportedAt?.slice(0, 10) || ''}. This can't be undone — export a backup first if unsure.`, confirmText: 'Replace my data', danger: true })) {
          await restoreBackup(obj); toast('Backup restored');
        }
      } catch (err) { toast(err.message || 'Could not read that file', 'warn'); }
    };
  },
  actions: {
    export: doExport,
    import() { document.getElementById('ifile').click(); },
    async resetRoutine() {
      if (await confirmDialog({ title: 'Restore workbook routine?', message: 'Your weekly routine, foods and meals will be replaced by the original workbook data. Your edits to them will be lost. History, purchases and profile are kept.', confirmText: 'Restore', danger: true })) { await resetRoutineToWorkbook(); toast('Workbook routine restored'); }
    },
    async wipe() {
      if (await confirmDialog({ title: 'Delete all data?', message: 'This permanently deletes your profile, history, purchases and all edits on this device. Export a backup first if you might need it.', confirmText: 'Delete everything', danger: true, requireText: 'DELETE' })) { await deleteEverything(); toast('All data deleted'); location.hash = '#/today'; }
    },
  },
};
