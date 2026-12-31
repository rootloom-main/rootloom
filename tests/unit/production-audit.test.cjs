const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

// Exercise the real handlers with isolated adapters. Never use provider credentials.
function load(file, mocks = {}, log = console) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  const resolve = id => {
    if (id in mocks) return mocks[id];
    if (id.startsWith('@/')) return load(id.slice(2) + '.ts', mocks, log);
    return require(id);
  };
  new Function('require', 'exports', 'console', code)(resolve, exports, log);
  return exports;
}
const auth = { '@/lib/cron-auth': { verifyCronRequest: () => ({ ok: true }) } };
const request = new Request('https://example.test/');
test('worker reports idle, retry, terminal and unexpected outcomes without internal details', async () => {
  for (const [value, status] of [[null,200], [{failed:false,retryAt:'later'},503], [{failed:true},500], [new Error('private details'),500]]) {
    const logs = [];
    const {GET} = load('app/api/cron/process-jobs/route.ts', {
      ...auth, '@/lib/jobs': {processNextJob: async () => { if (value instanceof Error) throw value; return value; }},
    }, {error: (...args) => logs.push(args)});
    const res = await GET(request);
    assert.equal(res.status, status);
    assert.doesNotMatch(await res.text() + JSON.stringify(logs), /private details/);
  }
});
test('partial reservation failure still processes the next item and returns a failure', async () => {
  let calls = 0;
  const query = {select:()=>query,eq:()=>query,lt:()=>query,order:()=>query,limit:()=>({data:[{},{}]})};
  const {GET} = load('app/api/cron/release-payment-reservations/route.ts', {
    ...auth, '@/lib/supabase/admin': {createAdminClient:()=>({from:()=>query})},
    '@/lib/payments/reservations': {releasePaymentInventory:async()=>{if (!calls++) throw Error('private'); return true;}},
  }, {error(){}});
  const res = await GET(request);
  assert.equal(calls,2);
  assert.equal(res.status,500);
  assert.doesNotMatch(await res.text(), /private/);
});
test('successful Redis read clears its warning timer', async () => {
  const warnings = [];
  const saved = {...process.env};
  try {
    process.env.UPSTASH_REDIS_REST_URL = 'https://example.test';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test';
    const {getCache} = load('lib/redis.ts', {
      '@upstash/redis': {Redis: class {async get(){return 42;}}},
      './logger': {logger:{warn: m=>warnings.push(m)}},
    });
    assert.equal(await getCache('test'),42);
    await new Promise(resolve=>setTimeout(resolve,180));
    assert.deepEqual(warnings,[]);
  } finally {process.env = saved;}
});
test('invalid contact requests stop before storage or delivery', async () => {
  const {POST} = load('app/api/contact/route.ts', {
    '@/lib/rate-limit': {checkRateLimit:async()=>({success:true})},
    '@/lib/supabase/server': {}, resend:{},
  }, {error(){}});
  for (const body of ['{','null','{"name":" ","email":"bad","message":"a"}']) {
    assert.equal((await POST(new Request(request.url,{method:'POST',body}))).status,400);
  }
});
test('JSON-LD preserves text without literal HTML delimiters', () => {
  const {serializeJsonLd} = load('lib/utils/json-ld.ts');
  const value = {description: 'A < B & B > A'};
  assert.equal(serializeJsonLd(value).includes('<'), false);
  assert.deepEqual(JSON.parse(serializeJsonLd(value)),value);
});
test('webhook rejects invalid signatures and malformed JSON before creating a client', async () => {
  for (const valid of [false,true]) {
    let touched = false;
    const {POST} = load('app/api/payments/webhook/route.ts', {
      '@/lib/analytics/meta-capi': {},
      '@/lib/payments/providers': {getPaymentProvider:()=>({verifyWebhook:()=>valid})},
      '@/lib/payments/service': {},
      '@/lib/supabase/admin': {createAdminClient:()=>{touched=true;}},
    });
    const res = await POST(new Request(request.url,{method:'POST',body:'{'}));
    assert.equal(res.status,400);
    assert.equal(touched,false);
  }
});
test('claimed reminder failures are reported, skipped claims stay successful', async () => {
  for (const claimed of [false,true]) {
    const rpc = async name => ({data: name==='get_coupon_expiry_nudge_batch' ? [{}] :
      name==='get_abandoned_cart_reminder_batch' ? [] : claimed});
    const {GET} = load('app/api/cron/abandoned-carts/route.ts',{
      ...auth, '@/lib/supabase/admin': {createAdminClient:()=>({rpc})},
      '@/lib/ops-events': {}, '@/lib/email': {},
      '@/lib/whatsapp': {sendCouponExpiryNudgeWhatsApp:async()=>false},
    },{error(){}});
    assert.equal((await GET(request)).status,claimed ? 502 : 200);
  }
});
test('missing products return null, database errors propagate', async () => {
  for (const error of [null,{code:'unavailable'}]) {
    const q = {from:()=>q,select:()=>q,eq:()=>q,is:()=>q,maybeSingle:async()=>({data:null,error})};
    const {ProductService} = load('lib/services/productService.ts',{
      '@/lib/supabase/admin': {createAdminClient:()=>q},
      '@/lib/redis': {getCache:async()=>null},
      '@/lib/observability': {profileAsync:(_,fn)=>fn()},
    },{error(){}});
    if(error) await assert.rejects(ProductService.getProductBySlug('sample'),/unavailable/);
    else assert.equal(await ProductService.getProductBySlug('sample'),null);
  }
});
test('non-admin customer and marketing actions stop before any privileged work', async () => {
  let calls = 0;
  const mocks = {
    '@/lib/utils/auth': {isAdmin:async()=>false},
    '@/lib/supabase/server': {createAdminClient:()=>{calls++;throw Error('unexpected admin read');}},
    '@/lib/jobs': {enqueueJob:()=>{calls++;}},
    'next/cache': {}, resend:{Resend:class {}},
  };
  const customer = load('app/admin/customers/customer-actions.ts', mocks);
  const campaign = load('app/admin/marketing/campaigns/campaign-actions.ts', mocks);
  for (const action of [customer.syncCustomersToResend,customer.getAllCustomersForExport,
    campaign.createCampaignAction,campaign.sendCampaignAction,campaign.deleteCampaignAction]) {
    assert.equal((await action()).error,'Forbidden');
  }
  await assert.rejects(campaign.getAudienceCount('all'),/Forbidden/);
  assert.equal(calls,0);
});
test('confirmation distinguishes settled, COD, cancelled and pending orders', () => {
  const {isConfirmedOrder} = load('lib/payments/confirmed-order.ts');
  for (const [status,payment_status,payment_id,ok] of [
    ['pending','pending',null,false],['processing','completed','paid',true],
    ['processing','pending','COD_1',true],['cancelled','completed','paid',false],
    ['processing','pending','online',false],
  ]) assert.equal(isConfirmedOrder({status,payment_status,payment_id}),ok);
});
test('COD retry only records success after an owned conditional update', async () => {
  for (const [write,status] of [[{error:{}},500],[{data:null},409],[{data:{id:'o'}},200]]) {
    let writing = false, events = 0;
    const filters = {};
    const query = {from:()=>query,select:()=>query,eq:(key,value)=>{if(writing) filters[key]=value;return query;},
      update:()=>{writing=true;return query;},maybeSingle:async()=>writing ? write :
        {data:{id:'o',order_number:'x',status:'pending',payment_status:'failed'}}};
    const {POST} = load('app/api/checkout/cod/route.ts',{
      '@/lib/analytics/meta-capi': {readMetaBrowserContext:()=>({})},
      'next/server': {...require('next/server'),after:()=>{}},
      '@/lib/utils/auth':{createSSRClient:async()=>({auth:{getUser:async()=>({data:{user:{id:'u'}}})}})},
      '@/lib/supabase/admin':{createAdminClient:()=>query},'@/lib/whatsapp':{},'@/lib/coupon':{},
      '@/lib/order-processing':{},'@/lib/marketing-attribution':{},'@/lib/ops-events':{recordOpsEvent:async()=>{events++;}},
    },{error(){}});
    const result=await POST(new Request(request.url,{method:'POST',body:JSON.stringify({orderId:'o'})}));
    assert.equal(result.status,status);
    assert.equal(events,status===200?1:0);
    assert.deepEqual(filters,{id:'o',user_id:'u',status:'pending',payment_status:'failed'});
  }
});
test('provider checks a signed payment against current provider data', async () => {
  const crypto = require('node:crypto');
  const orig={...process.env};
  const previous=global.fetch;
  try {
    process.env.RAZORPAY_KEY_ID='fake';
    process.env.RAZORPAY_KEY_SECRET='unit-test';
    process.env.RAZORPAY_WEBHOOK_SECRET='unit-webhook';
    const {RazorpayProvider}=load('lib/payments/providers/razorpay.ts',{'server-only':{},crypto:{default:crypto}});
    const provider=new RazorpayProvider();
    const signature=crypto.createHmac('sha256','unit-test').update('o|p').digest('hex');
    const signed={providerOrderId:'o',providerPaymentId:'p',signature};
    const wh=crypto.createHmac('sha256','unit-webhook').update('{}').digest('hex');
    assert.equal(provider.verifyWebhook('{}',wh),true);
    assert.equal(provider.verifyWebhook('changed',wh),false);
    global.fetch=async()=>Response.json({id:'p',order_id:'o',amount:4567,currency:'INR',status:'authorized'});
    const result=await provider.verifyPayment(signed);
    assert.equal(result.amount,45.67);
    assert.equal(result.status,'authorized');
    await assert.rejects(provider.verifyPayment({...signed,signature:'invalid'}),/Invalid payment signature/);
  } finally {global.fetch=previous;process.env=orig;}
});
test('finalization requires matching owner, amount, currency and capture before RPC', async () => {
  for(const [amount,currency,status,userId,expected] of [
    [9,'INR','captured','u',/amount mismatch/],[10,'USD','captured','u',/amount mismatch/],
    [10,'INR','authorized','u',/not been completed/],[10,'INR','captured','other',/not found/],
    [10,'INR','captured','u',/reached atomic RPC/],
  ]){
    const db={from:()=>db,select:()=>db,eq:()=>db,maybeSingle:async()=>({data:{user_id:'u',amount:10,currency:'INR'}}),
      rpc:async()=>{throw Error('reached atomic RPC');}};
    const {PaymentService}=load('lib/payments/service.ts',{'server-only':{},'@/lib/email':{},'@/lib/whatsapp':{},
      '@/lib/coupon':{},'@/lib/ops-events':{},'@/lib/payments/providers':{getPaymentProvider:()=>({
        verifyPayment:async()=>({amount,currency,status,providerOrderId:'o',providerPaymentId:'p'})})}});
    await assert.rejects(new PaymentService(db).finalizePayment({userId,source:'browser',signature:'mock'}),expected);
  }
});

test('an authorized admin can export synthetic rows through the guarded action', async () => {
  const query={from:()=>query,select:()=>query,order:async()=>({data:[
    {full_name:'Fixture',role:'user',created_at:'2026-01-01',orders:[{count:2}]}
  ]})};
  const customer=load('app/admin/customers/customer-actions.ts',{
    '@/lib/utils/auth':{isAdmin:async()=>true},
    '@/lib/supabase/server':{createAdminClient:()=>query},
    'next/cache':{}, resend:{Resend:class {}},
  });
  const result=await customer.getAllCustomersForExport();
  assert.equal(result.success,true);
  assert.equal(result.data[0].Orders,2);
});

test('replayed captures record one completion and a failed payment write propagates', async () => {
  let completed=0, paid=false, writeFails=true;
  const payment={id:'attempt',user_id:'u',order_id:'order',amount:10,currency:'INR'};
  const db={from:()=>{
    let writing=false;
    const q={select:()=>q,eq:()=>q,neq:()=>q,update:()=>{writing=true;return q;},maybeSingle:async()=>{
      if(!writing)return {data:payment};
      if(writeFails)throw Error('write unavailable');
      if(paid)return {data:null};
      paid=true;
      return {data:{id:'attempt'}};
    }};
    return q;
  },rpc:async()=>({data:{order_number:'fixture'}}),auth:{admin:{getUserById:async()=>({data:{user:null}})}}};
  const {PaymentService}=load('lib/payments/service.ts',{
    'server-only':{},'@/lib/email':{},'@/lib/whatsapp':{},'@/lib/coupon':{},
    '@/lib/ops-events':{recordOpsEvent:async()=>{completed++;}},
    '@/lib/payments/providers':{getPaymentProvider:()=>({verifyPayment:async()=>({
      amount:10,currency:'INR',status:'captured',providerOrderId:'o',providerPaymentId:'p'
    })})},
  });
  const service=new PaymentService(db);
  const verify=()=>service.finalizePayment({userId:'u',source:'browser',signature:'fixture'});
  await assert.rejects(verify(),/write unavailable/);
  assert.equal(completed,0);
  writeFails=false;
  const orders=await Promise.all([verify(),verify()]);
  assert.equal(completed,1);
  assert.ok(orders.every(order=>order.orderNumber==='fixture'));
});

test('failure reporting handles invalid input, unavailable writes and unmatched attempts', async () => {
  for(const [body,status] of [['{',400],['{}',400],['{"providerOrderId":"unknown"}',404],['{"providerOrderId":"unavailable"}',500]]){
    const {POST}=load('app/api/payments/failure/route.ts',{
      '@/lib/utils/auth':{createSSRClient:async()=>({auth:{getUser:async()=>({data:{user:{id:'u'}}})}})},
      '@/lib/supabase/admin':{createAdminClient:()=>({})},
      '@/lib/payments/service':{PaymentService:class {async recordFailure(input){
        if(input.providerOrderId==='unavailable') throw Error('private details');
        return null;
      }}},
    },{error(){}});
    const result=await POST(new Request(request.url,{method:'POST',body}));
    assert.equal(result.status,status);
    assert.doesNotMatch(await result.text(),/private details/);
  }
});
