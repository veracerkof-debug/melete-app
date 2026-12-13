// Приём пакета команды (слово автора 13.12.2026): устройство получило `.melete`, присланный командой (`/put` с `meta.sent` и
// `meta.team`; проверку роли сделал sync.js: handleRequest — «Приёмник песен» или «Моё устройство»). Пакет применяется как принятый
// файл `.melete` (share.js: applyImport): песни добавляются или обновляются по ref, сет-листы и расписание — в календарь, табы
// привязываются к песням. Личное у получателя (выученность, темп, метки, время занятий) не трогается. Повторный пакет с тем же id
// не применяется второй раз (список принятых — `melete.team.in`, последние 200). Каждый шаг — в журнал `team`.
import { log } from './log.js';
import { unpack, planImport, applyImport } from './share.js';
import { emptySong } from './library.js';
import { IN_KEY, hasIn, rememberIn } from './team.js';

const readIn = () => { try { const v = JSON.parse(localStorage.getItem(IN_KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
export const teamSeen = (id) => hasIn(readIn(), id);

// → true — применён; false — не принят (отправитель получит отказ и оставит участника в очереди)
export async function receiveTeam(app, meta, u8, peer) {
  const t0 = Date.now(), from = (peer && peer.role) || '?';
  try {
    const un = unpack(u8), plan = planImport(app.store.songs(), un.manifest);
    const r = await applyImport({ store: app.store, files: app.files, unpacked: un, plan, set: true, quotes: false, profile: false, events: true, base: emptySong(app.store.state.settings) });
    try { localStorage.setItem(IN_KEY, JSON.stringify(rememberIn(readIn(), meta.id))); } catch (e) { log('team', 'принятый пакет не удалось запомнить: ' + String((e && e.name) || e).slice(0, 40) + ' (при повторе он применится ещё раз — безопасно)', 'w'); }
    log('team', 'принят пакет команды (роль отправителя ' + from + '): песен +' + r.added + ' ~' + r.updated + ', файлов ' + r.files + ', сет-лист ' + (r.event ? 'да' : 'нет') + ', расписание ' + r.plan + ', ' + Math.round(u8.length / 1024) + ' КБ, ' + (Date.now() - t0) + ' мс');
    if (app.render) app.render();
    import('../ui/index.js').then((U) => import('../i18n/index.js').then((I) => U.toast(I.t('tm.got', { n: r.added + r.updated + (r.event ? 1 : 0) + r.plan })))).catch(() => {});
    return true;
  } catch (e) {
    log('team', 'пакет команды не принят: код ' + String((e && e.message) || e).slice(0, 40) + ', ' + Math.round((u8 && u8.length || 0) / 1024) + ' КБ, ' + (Date.now() - t0) + ' мс', 'w');
    return false;
  }
}
