'use strict';

// Запуск: node --test test/
// Тестирует window.barbershopSubmitBooking из jscript/script.js
// в изолированном vm-контексте со стабами DOM.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const SRC = fs.readFileSync(
  path.join(__dirname, '..', 'jscript', 'script.js'),
  'utf8'
);

const PAYLOAD = {
  date: '20.12.2026',
  time: '10:00',
  name: 'Иван',
  phone: '+7 900 000-00-00'
};

function classListStub() {
  return { add() {}, remove() {}, contains: () => false };
}

function fieldStub(id, value) {
  return {
    id,
    value,
    classList: classListStub(),
    setAttribute() {},
    removeAttribute() {},
    focus() {},
    addEventListener() {}
  };
}

// Выполняет script.js в чистом контексте. Возвращает window-стаб и,
// если передана форма, перехваченный submit-handler.
function loadScript({ fetchImpl, form } = {}) {
  const listeners = {};
  const statusNode = {
    textContent: '',
    hidden: true,
    classList: classListStub()
  };
  const submitButton = { disabled: false };

  const formEl = form
    ? {
        elements: form.elements,
        addEventListener: (ev, fn) => {
          listeners[ev] = fn;
        },
        querySelector: (sel) =>
          sel === 'button[type="submit"]' ? submitButton : null,
        querySelectorAll: () => [],
        reset() {
          formEl.resetCalled = true;
        }
      }
    : null;

  const windowObj = { location: { href: '' } };
  const sandbox = {
    window: windowObj,
    document: {
      querySelector: (sel) =>
        sel === '.form-record form' ? formEl : null,
      querySelectorAll: () => [],
      getElementById: (id) =>
        id === 'booking-form-status' ? statusNode : null,
      addEventListener() {},
      activeElement: null
    },
    fetch: fetchImpl || (() => Promise.reject(new Error('no fetch stub'))),
    Promise,
    FormData,
    encodeURIComponent,
    console
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(SRC, sandbox, { filename: 'jscript/script.js' });

  return { windowObj, listeners, statusNode, submitButton, formEl };
}

function filledForm() {
  return {
    elements: {
      date: fieldStub('date', PAYLOAD.date),
      time: fieldStub('time', PAYLOAD.time),
      name: fieldStub('username', PAYLOAD.name),
      phone: fieldStub('user-tel', PAYLOAD.phone)
    }
  };
}

test('webhook: POST FormData на Formspree endpoint, resolve channel=formspree', async () => {
  const calls = [];
  const { windowObj } = loadScript({
    fetchImpl: (url, opts) => {
      calls.push({ url, opts });
      return Promise.resolve({ ok: true, status: 200 });
    }
  });

  windowObj.BARBERSHOP_DELIVERY.formspreeEndpoint =
    'https://formspree.io/f/testform';

  const result = await windowObj.barbershopSubmitBooking({ ...PAYLOAD });

  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.channel, 'formspree');
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].url, 'https://formspree.io/f/testform');
  assert.strictEqual(calls[0].opts.method, 'POST');
  assert.strictEqual(calls[0].opts.headers.Accept, 'application/json');
  const body = calls[0].opts.body;
  assert.ok(body instanceof FormData, 'body должен быть FormData');
  assert.strictEqual(body.get('date'), PAYLOAD.date);
  assert.strictEqual(body.get('time'), PAYLOAD.time);
  assert.strictEqual(body.get('name'), PAYLOAD.name);
  assert.strictEqual(body.get('phone'), PAYLOAD.phone);
  assert.strictEqual(body.get('_subject'), 'Запись — Бородинский');
  assert.strictEqual(body.get('source'), 'barbershop-landing');
});

test('webhook: HTTP-ошибка endpoint → reject', async () => {
  const { windowObj } = loadScript({
    fetchImpl: () => Promise.resolve({ ok: false, status: 422 })
  });
  windowObj.BARBERSHOP_DELIVERY.formspreeEndpoint =
    'https://formspree.io/f/testform';

  await assert.rejects(() =>
    windowObj.barbershopSubmitBooking({ ...PAYLOAD })
  );
});

test('webhook: сетевая ошибка fetch → reject', async () => {
  const { windowObj } = loadScript({
    fetchImpl: () => Promise.reject(new TypeError('network down'))
  });
  windowObj.BARBERSHOP_DELIVERY.formspreeEndpoint =
    'https://formspree.io/f/testform';

  await assert.rejects(() =>
    windowObj.barbershopSubmitBooking({ ...PAYLOAD })
  );
});

test('mailto fallback: нет endpoint → открывается mailto, resolve channel=mailto', async () => {
  const { windowObj } = loadScript();
  windowObj.BARBERSHOP_DELIVERY.mailto = 'booking@example.com';

  const result = await windowObj.barbershopSubmitBooking({ ...PAYLOAD });

  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.channel, 'mailto');

  const href = windowObj.location.href;
  assert.ok(href.startsWith('mailto:booking@example.com?'), href);
  const url = new URL(href);
  assert.strictEqual(url.searchParams.get('subject'), 'Запись — Бородинский');
  const body = url.searchParams.get('body');
  for (const v of Object.values(PAYLOAD)) {
    assert.ok(body.includes(v), `body должен содержать ${v}`);
  }
});

test('нет ни endpoint, ни mailto → reject с кодом config', async () => {
  const { windowObj } = loadScript();
  await assert.rejects(
    () => windowObj.barbershopSubmitBooking({ ...PAYLOAD }),
    (err) => err && err.code === 'config'
  );
});

test('submit-handler: mailto-канал → честный статус про почтовый клиент', async () => {
  const { windowObj, listeners, statusNode } = loadScript({
    form: filledForm()
  });
  windowObj.BARBERSHOP_DELIVERY.mailto = 'booking@example.com';

  assert.ok(listeners.submit, 'submit handler не навешан');
  listeners.submit({ preventDefault() {} });
  await new Promise((r) => setImmediate(r));

  assert.strictEqual(statusNode.hidden, false);
  assert.match(statusNode.textContent, /почтов/i);
});

test('submit-handler: ошибка сети → сообщение об ошибке, форма не сброшена', async () => {
  const { windowObj, listeners, statusNode, formEl } = loadScript({
    fetchImpl: () => Promise.reject(new TypeError('network down')),
    form: filledForm()
  });
  windowObj.BARBERSHOP_DELIVERY.formspreeEndpoint =
    'https://formspree.io/f/testform';

  listeners.submit({ preventDefault() {} });
  await new Promise((r) => setImmediate(r));

  assert.strictEqual(statusNode.hidden, false);
  assert.match(statusNode.textContent, /не удалось/i);
  assert.ok(!formEl.resetCalled, 'форму нельзя сбрасывать при ошибке');
});
