// Сметана в банках (400 г): заказ и остаток считаются банками, округление вверх.
// Запуск из папки mini-app-git:  node tests/test_packs.cjs
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const APP = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');

const inject = `
<script>
(function () {
  var out = { steps: [], errors: [] };
  function check(n, got, want) {
    if (String(got) === String(want)) out.steps.push('OK ' + n);
    else { out.steps.push('ПЛОХО ' + n + ': ' + got + ' вместо ' + want); out.errors.push(n); }
  }
  function plural(n, one, few, many) {
    n = Math.abs(n) % 100; var d = n % 10;
    if (n > 10 && n < 20) return many;
    if (d > 1 && d < 5) return few;
    if (d === 1) return one;
    return many;
  }
  function rowOf(name) {
    var found = null;
    Array.prototype.forEach.call(document.querySelectorAll('#resultList .item'), function (r) {
      if (!found && r.getAttribute('data-product') === name) found = r;
    });
    return found;
  }
  function qtyText(row) { return row.querySelector('[data-role="qty"]').textContent.trim(); }
  function type(input, v) { input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); }
  try {
    var A = window.APP, D = window.DATA;
    var from = new Date(2026, 10, 16), to = new Date(2026, 11, 13);
    document.getElementById('from').value = '16.11';
    document.getElementById('to').value = '13.12';
    document.getElementById('b').value = '40';
    document.getElementById('l').value = '40';
    document.getElementById('d').value = '25';
    document.getElementById('calculate').click();

    var days = A.datesToDays(from, to);
    var raw = A.calcRaw(D.menu, D.recipes, days, { 'Завтрак': 40, 'Обед': 40, 'Ужин': 25 }, 0);
    var kg = raw['Сметана'] || 0;
    var row = rowOf('Сметана');
    check('сметана есть в заказе', !!row, true);
    if (row) {
      var want = Math.ceil(kg * 1000 / 400 - 1e-9);
      check('банок = вес / 400 г, вверх', qtyText(row),
        want + ' ' + plural(want, 'банка', 'банки', 'банок'));

      type(row.querySelector('.item-stock'), '2');
      var want2 = Math.ceil((kg - 0.8) * 1000 / 400 - 1e-9);
      check('2 банки списаны как 800 г', parseInt(qtyText(row), 10), want2);
      check('без дробного остатка подписи нет',
        row.querySelector('[data-role="note"]').textContent, '');

      type(row.querySelector('.item-stock'), '2,5');
      check('2,5 банки — зачли 2',
        row.querySelector('[data-role="note"]').textContent, 'зачли 2 банки');

      type(row.querySelector('.item-stock'), '0,5');
      check('полбанки не считается', parseInt(qtyText(row), 10), want);
      check('подпись «зачли 0 банок»',
        row.querySelector('[data-role="note"]').textContent, 'зачли 0 банок');

      type(row.querySelector('.item-stock'), '2');
      var before = qtyText(row);
      document.getElementById('calculate').click();
      check('пересчёт не меняет число банок', qtyText(rowOf('Сметана')), before);

      var cap = null;
      try {
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true, value: { writeText: function (s) { cap = s; return Promise.resolve(); } }
        });
      } catch (e) {}
      document.getElementById('copy').click();
      var txt = cap || document.getElementById('copyText').value || '';
      check('в копии заказа сметана в банках', txt.indexOf('банк') > 0, true);
    }
  } catch (e) { out.errors.push('исключение: ' + e.message); }
  var pre = document.createElement('pre'); pre.id = 'TESTOUT'; pre.textContent = JSON.stringify(out);
  document.body.appendChild(pre);
})();
<\/script>`;

const tmp = path.join(APP, '_packs_test.html');
fs.writeFileSync(tmp, html.replace('</body>', inject + '</body>'), 'utf8');
const browser = ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].find(b => fs.existsSync(b));
let dom = '';
try {
  dom = execFileSync(browser, ['--headless=new', '--disable-gpu', '--no-sandbox',
    '--user-data-dir=' + path.join(os.tmpdir(), 'e' + Date.now()),
    '--virtual-time-budget=6000', '--dump-dom', 'file:///' + tmp.replace(/\\/g, '/')],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
} catch (e) { dom = (e.stdout || '').toString(); }
fs.unlinkSync(tmp);

const m = dom.match(/<pre id="TESTOUT">([\s\S]*?)<\/pre>/);
if (!m) { console.log('ПЛОХО: тест не отработал'); process.exit(1); }
const res = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
res.steps.forEach(s => console.log(s));
console.log(res.errors.length ? '\nИТОГ: ' + res.errors.length + ' проблем' : '\nИТОГ: сметана в банках работает');
process.exit(res.errors.length ? 1 : 0);
