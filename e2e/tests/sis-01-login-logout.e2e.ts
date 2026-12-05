import { expect, test } from '../support/fixtures';
import { apiLogin, cookieValue, login, SEED, SESSION_COOKIES } from '../support/seed';

test('@SIS-01 login com usuário e senha do seed e logout pelo menu do usuário', async ({ page }) => {
  const token = await login(page);
  await expect(page.getByText(`Bem vindo ao MeasureSoftGram ${SEED.username}!`)).toBeVisible();

  // o menu lateral já mostra os dados do seed
  await expect(page.getByRole('combobox').filter({ hasText: SEED.organization })).toBeVisible();

  const logoutItem = page.getByRole('menuitem', { name: /Finalizar Sessão|Log out/ });
  // Durante a carga da sessão o Layout pode trocar o cabeçalho pelo menu
  // lateral. Só prossegue quando o menu de fato abriu no layout estabilizado.
  await expect(async () => {
    if (!(await logoutItem.isVisible())) {
      await page.getByText(SEED.username, { exact: true }).click();
    }
    await expect(logoutItem).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 15_000 });
  const [logout] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/bff/session') && r.request().method() === 'DELETE'),
    logoutItem.click()
  ]);
  expect(logout.ok()).toBeTruthy();

  await expect(page.getByText('Volte logo para acompanhar seus produtos!')).toBeVisible();
  await expect.poll(() => cookieValue(page, SESSION_COOKIES.token)).toBeNull();

  // o Service invalidou o token
  const after = await page.request.get('/api/v1/accounts/', { headers: { Authorization: `Token ${token}` } });
  expect(after.status()).toBe(401);
});

test('@SIS-01 senha errada é recusada pelo Service', async ({ request }) => {
  const response = await request.post('/api/v1/accounts/login/', {
    data: { username: SEED.username, password: 'senha-errada' }
  });
  expect(response.status()).toBe(400);
  expect(await response.text()).toContain('Invalid username/email or password');
  // e a certa continua valendo
  expect(await apiLogin(request)).toBeTruthy();
});
