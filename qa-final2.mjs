export default async function run(page, ui) {
  await page.route('**/*.js', route => route.continue({ headers: { ...route.request().headers(), 'Cache-Control': 'no-cache' } }));

  const errors = [];
  page.on('pageerror', err => errors.push('PAGEERROR: ' + err.message.slice(0, 300)));
  page.on('console', msg => { if (msg.type() === 'error') errors.push('C-ERR: ' + msg.text().slice(0, 250)); });

  // Login
  await page.goto('http://localhost:8124/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(7000);
  const email = process.env.LEVFIN_TEST_EMAIL;
  const senha = process.env.LEVFIN_TEST_PASSWORD;
  if (!email || !senha) throw new Error('Defina LEVFIN_TEST_EMAIL e LEVFIN_TEST_PASSWORD antes de executar este teste.');
  await page.fill('#email', email);
  await page.fill('#senha', senha);
  await page.click('#loginForm button[type=submit]');
  await page.waitForURL('**/dashboard.html', { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(3500);

  const results = {};

  // DASHBOARD
  results.dashboard = await page.evaluate(() => ({
    kpiCorrente: document.getElementById('kpiSaldoCorrente')?.textContent,
    kpiPoupanca: document.getElementById('kpiSaldoPoupanca')?.textContent,
    kpiInvestimento: document.getElementById('kpiSaldoInvestimento')?.textContent,
    saldoInicial: document.getElementById('kpiSaldoInicial')?.textContent,
    saldoRealizado: document.getElementById('kpiSaldoFinalRealizado')?.textContent,
    saldoPrevisto: document.getElementById('kpiSaldoFinalPrevisto')?.textContent
  }));
  await page.screenshot({ path: 'final-dash.png', fullPage: true });

  // PAGAR: tabela renderiza (não fica em Carregando...) e edição inline presente
  await page.goto('http://localhost:8124/contas-pagar.html', { waitUntil: 'load' });
  await page.waitForTimeout(8000);
  results.pagar = await page.evaluate(() => ({
    estado: document.getElementById('launchesTableBody')?.innerText?.slice(0, 60),
    comEdicaoInline: document.querySelectorAll('.inline-edit').length
  }));

  // RECEBER
  await page.goto('http://localhost:8124/contas-receber.html', { waitUntil: 'load' });
  await page.waitForTimeout(8000);
  results.receber = await page.evaluate(() => ({
    estado: document.getElementById('receivesTableBody')?.innerText?.slice(0, 60),
    comEdicaoInline: document.querySelectorAll('.inline-edit').length
  }));

  return { results, errors };
}
