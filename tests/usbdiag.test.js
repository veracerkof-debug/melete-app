import { describe, it, expect } from 'vitest';
import { verdict, reportLines } from '../src/core/usbdiag.js';

describe('диагностика USB-звука', () => {
  it('нет данных (не Android)', () => { expect(verdict(null).kind).toBe('na'); expect(reportLines(null)).toEqual([]); });
  it('ничего не видно — телефон не питает порт или ничего не подключено', () => {
    expect(verdict({ usb: [], audio: [{ type: 'speaker', output: true }] }).kind).toBe('none');
  });
  it('USB-звук виден как вход — всё в порядке', () => {
    const v = verdict({ usb: [{ name: 'Mic', audio: true, vid: 1, pid: 2 }], audio: [{ type: 'usb', input: true, name: 'Mic' }] });
    expect(v.kind).toBe('ok'); expect(v.audioIn).toHaveLength(1);
  });
  it('USB-звуковое устройство есть, а звукового входа нет — не хватает питания или драйвера', () => {
    expect(verdict({ usb: [{ name: 'Mic', audio: true, vid: 1, pid: 2 }], audio: [] }).kind).toBe('noaudio');
  });
  it('подключено не звуковое устройство (хаб, зарядка)', () => {
    expect(verdict({ usb: [{ name: 'Hub', audio: false, vid: 1, pid: 2 }], audio: [] }).kind).toBe('nopower');
  });
  it('строки отчёта: идентификаторы в шестнадцатеричном виде', () => {
    const l = reportLines({ usb: [{ name: 'Mic', maker: 'Acme', audio: true, vid: 4660, pid: 22136 }], audio: [{ type: 'usb', input: true, name: 'Mic', channels: 1 }] });
    expect(l[0]).toContain('ok'); expect(l.join('\n')).toContain('[1234:5678]'); expect(l.join('\n')).toContain('1 кан.');
  });
});
