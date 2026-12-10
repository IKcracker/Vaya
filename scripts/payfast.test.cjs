const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, imports = {}, globals = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    module, exports: module.exports, require: id => {
      if (id in imports) return imports[id];
      throw Error(`Unexpected import: ${id}`);
    }, Buffer, Request, Response, URL, URLSearchParams, Intl, Date, Error, console,
    process: { env: {} }, fetch: async () => { throw Error('Unexpected fetch'); }, ...globals,
  }, { filename: file });
  return module.exports;
}

function payfast(globals) {
  return load('web/lib/payments/payfast.ts', {
    'server-only': {}, 'node:crypto': crypto,
    '@/lib/site-url': { getSiteUrl: () => new URL('https://vaya.example') },
  }, globals);
}

const plain = value => JSON.parse(JSON.stringify(value));
const md5 = value => crypto.createHash('md5').update(value).digest('hex');
const pf = payfast();
const config = { merchantId: '10000100', merchantKey: '46f0cd694581a', passphrase: 'jt7NOE43FZPn', sandbox: true };

// Fixed vector from PayFast's official PHP SDK (tests/PaymentIntegrations/NotificationTest.php).
const sdkItn = [
  ['m_payment_id', '000000020'], ['pf_payment_id', '1579137'], ['payment_status', 'COMPLETE'],
  ['item_name', 'Order #000000020'], ['item_description', ''], ['amount_gross', '15.00'],
  ['amount_fee', '-2.30'], ['amount_net', '12.70'],
  ['custom_str1', ''], ['custom_str2', ''], ['custom_str3', ''], ['custom_str4', ''], ['custom_str5', ''],
  ['custom_int1', ''], ['custom_int2', ''], ['custom_int3', ''], ['custom_int4', ''], ['custom_int5', ''],
  ['name_first', 'Tom'], ['name_last', 'Tom'], ['email_address', 'lindley+user1@appinlet.com'],
  ['merchant_id', '10027938'], ['signature', '4078bca2c8987e0e0c4e7230f2f46323'],
];

test('ITN signatures match PayFast’s own SDK test vector and reject tampering', () => {
  assert.equal(pf.verifyItnSignature(sdkItn, ''), true);
  const body = new URLSearchParams(sdkItn).toString();
  assert.equal(pf.verifyItnSignature(pf.parseItnBody(body), ''), true, 'round-trips through a form body');
  const tampered = sdkItn.map(([key, value]) => [key, key === 'amount_gross' ? '11.00' : value]);
  assert.equal(pf.verifyItnSignature(tampered, ''), false);
  assert.equal(pf.verifyItnSignature(sdkItn, 'a-passphrase'), false, 'passphrase is part of the signature');
  assert.equal(pf.verifyItnSignature(sdkItn.filter(([key]) => key !== 'signature'), ''), false);
});

test('encoding follows PHP urlencode, which PayFast signs with', () => {
  assert.equal(pf.phpUrlEncode("O'Brien ~ (test)*!"), 'O%27Brien+%7E+%28test%29%2A%21');
  assert.equal(pf.phpUrlEncode('a+b@c.co.za'), 'a%2Bb%40c.co.za');
  assert.equal(pf.phpUrlEncode('safe-_.chars'), 'safe-_.chars');
});

const checkoutInput = {
  reference: 'PAY-ABC123', amountCents: 90000, passengerName: 'Zoë  Mokoena-Dlamini',
  passengerEmail: 'zoe@example.test', itemName: 'Vaya trip: Johannesburg → Durban',
  itemDescription: 'Booking BK-1, 2 seats', bookingId: 'BK-1', tripId: 'TRIP-1',
  returnUrl: 'https://vaya.example/payment/callback?reference=PAY-ABC123',
  cancelUrl: 'https://vaya.example/payment/callback?reference=PAY-ABC123&status=cancelled',
  notifyUrl: 'https://vaya.example/api/payments/payfast/notify',
};

test('checkout form uses PayFast’s field order, rand amounts and a verifiable signature', () => {
  const form = pf.buildCheckoutForm(config, checkoutInput);
  assert.equal(form.action, 'https://sandbox.payfast.co.za/eng/process');
  assert.equal(pf.buildCheckoutForm({ ...config, sandbox: false }, checkoutInput).action, 'https://www.payfast.co.za/eng/process');
  const keys = form.fields.map(([key]) => key);
  assert.deepEqual(plain(keys), ['merchant_id', 'merchant_key', 'return_url', 'cancel_url', 'notify_url', 'name_first', 'name_last',
    'email_address', 'm_payment_id', 'amount', 'item_name', 'item_description', 'custom_str1', 'custom_str2', 'signature']);
  const data = Object.fromEntries(form.fields);
  assert.equal(data.amount, '900.00');
  assert.equal(data.name_first, 'Zoe');
  assert.equal(data.name_last, 'Mokoena-Dlamini');
  assert.equal(data.item_name, 'Vaya trip: Johannesburg to Durban');
  // Independent implementation of PayFast's documented algorithm.
  const expected = md5(form.fields.filter(([key]) => key !== 'signature')
    .map(([key, value]) => `${key}=${encodeURIComponent(value.trim()).replace(/%20/g, '+')}`).join('&')
    + `&passphrase=${config.passphrase}`);
  assert.equal(data.signature, expected);
});

test('blank checkout fields are omitted, not signed as empty', () => {
  const form = pf.buildCheckoutForm({ ...config, passphrase: '' }, { ...checkoutInput, passengerName: 'Cher' });
  assert.equal(form.fields.some(([key]) => key === 'name_last'), false);
  const unsigned = form.fields.filter(([key]) => key !== 'signature');
  assert.equal(Object.fromEntries(form.fields).signature, pf.signCheckoutFields(unsigned, ''));
});

test('the auto-submit page escapes values', () => {
  const html = pf.renderCheckoutPage({ action: 'https://sandbox.payfast.co.za/eng/process', fields: [['item_name', '"><script>x</script>']] });
  assert.match(html, /value="&quot;&gt;&lt;script&gt;x&lt;\/script&gt;"/);
  assert.equal(html.includes('"><script>x'), false);
});

test('checkout links expire and cannot be forged or reused for another payment', () => {
  const now = 1_800_000_000_000;
  const expires = now + 60_000;
  const token = pf.signCheckoutLink(config, 'PAY-1', expires);
  assert.equal(pf.verifyCheckoutLink(config, { reference: 'PAY-1', expires: String(expires), token }, now), true);
  assert.equal(pf.verifyCheckoutLink(config, { reference: 'PAY-1', expires: String(expires), token }, expires + 1), false);
  assert.equal(pf.verifyCheckoutLink(config, { reference: 'PAY-2', expires: String(expires), token }, now), false);
  assert.equal(pf.verifyCheckoutLink(config, { reference: 'PAY-1', expires: String(expires + 1), token }, now), false);
  assert.equal(pf.verifyCheckoutLink({ ...config, merchantKey: 'other' }, { reference: 'PAY-1', expires: String(expires), token }, now), false);
  assert.equal(pf.verifyCheckoutLink(config, { reference: 'PAY-1', expires: 'soon', token }, now), false);
});

test('PayFast amounts convert to cents exactly', () => {
  assert.equal(pf.payFastAmountToCents('900.00'), 90000);
  assert.equal(pf.payFastAmountToCents('0.10'), 10);
  assert.equal(pf.payFastAmountToCents('19.99'), 1999);
  assert.equal(pf.payFastAmountToCents('1e3'), null);
  assert.equal(pf.payFastAmountToCents(undefined), null);
  assert.equal(pf.centsToPayFastAmount(1999), '19.99');
});

// --- ITN route -----------------------------------------------------------

const env = { PAYFAST_MERCHANT_ID: '10000100', PAYFAST_MERCHANT_KEY: '46f0cd694581a', PAYFAST_PASSPHRASE: 'jt7NOE43FZPn', PAYFAST_SANDBOX: 'true' };

function itn(overrides = {}, passphrase = env.PAYFAST_PASSPHRASE) {
  const pairs = Object.entries({
    m_payment_id: 'PAY-1', pf_payment_id: '777', payment_status: 'COMPLETE', item_name: 'Vaya trip',
    item_description: '', amount_gross: '200.00', amount_fee: '-4.60', amount_net: '195.40',
    custom_str1: 'BK-1', name_first: 'Lerato', name_last: 'Mokoena', email_address: 'lerato@example.test',
    merchant_id: env.PAYFAST_MERCHANT_ID, ...overrides,
  });
  const sig = md5(pf.itnParamString(pairs) + (passphrase ? `&passphrase=${passphrase}` : ''));
  return new URLSearchParams([...pairs, ['signature', sig]]).toString();
}

function notifyRoute({ validation = 'VALID', payment = { amountCents: 20000 } } = {}) {
  const calls = { settle: [], fail: [], validate: [] };
  const fetch = async (url, init) => {
    calls.validate.push({ url, body: init.body });
    if (validation instanceof Error) throw validation;
    return new Response(validation);
  };
  const lib = payfast({ process: { env }, fetch });
  const route = load('web/app/api/payments/payfast/notify/route.ts', {
    '@/lib/db': { isDatabaseConfigured: () => true },
    '@/lib/db/public': {
      getMobilePayment: async reference => (payment && reference === 'PAY-1' ? payment : null),
      settleMobilePayment: async (reference, provider) => { calls.settle.push({ reference, provider }); return { duplicate: false }; },
      failMobilePayment: async reference => { calls.fail.push(reference); },
    },
    '@/lib/payments/payfast': lib,
  }, { process: { env } });
  const post = body => route.POST(new Request('https://vaya.example/api/payments/payfast/notify', { method: 'POST', body, headers: { 'content-type': 'application/x-www-form-urlencoded' } }));
  return { post, calls };
}

test('a valid, PayFast-confirmed COMPLETE ITN settles the payment once', async () => {
  const { post, calls } = notifyRoute();
  const response = await post(itn());
  assert.equal(response.status, 200);
  assert.deepEqual(plain(calls.settle), [{ reference: 'PAY-1', provider: { name: 'PayFast', transactionId: '777' } }]);
  assert.equal(calls.validate[0].url, 'https://sandbox.payfast.co.za/eng/query/validate');
  assert.equal(calls.validate[0].body.includes('signature='), false);
  assert.equal(calls.validate[0].body.includes('passphrase'), false);
});

test('ITNs with a bad signature, wrong merchant or wrong amount never settle', async () => {
  for (const [body, status] of [
    [itn({}, 'wrong-passphrase'), 400],
    [itn({ merchant_id: '999' }), 400],
    [itn({ amount_gross: '1.00' }), 400],
  ]) {
    const { post, calls } = notifyRoute();
    assert.equal((await post(body)).status, status);
    assert.equal(calls.settle.length, 0);
  }
});

test('ITNs PayFast does not confirm are rejected; validation outages are retried', async () => {
  const invalid = notifyRoute({ validation: 'INVALID' });
  assert.equal((await invalid.post(itn())).status, 400);
  assert.equal(invalid.calls.settle.length, 0);

  const outage = notifyRoute({ validation: Error('network down') });
  assert.equal((await outage.post(itn())).status, 502, 'non-200 makes PayFast retry');
  assert.equal(outage.calls.settle.length, 0);
});

test('failed ITNs mark the attempt failed and unknown payments are acknowledged', async () => {
  const failed = notifyRoute();
  assert.equal((await failed.post(itn({ payment_status: 'FAILED' }))).status, 200);
  assert.deepEqual(failed.calls.fail, ['PAY-1']);
  assert.equal(failed.calls.settle.length, 0);

  const unknown = notifyRoute({ payment: null });
  assert.equal((await unknown.post(itn())).status, 200);
  assert.equal(unknown.calls.settle.length, 0);
});
