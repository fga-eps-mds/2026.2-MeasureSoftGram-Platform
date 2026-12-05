import type { Page } from '@playwright/test';
import { expect, test } from '../support/fixtures';
import { login, SEED, seedIds, unique } from '../support/seed';

const nextButton = (page: Page) => page.getByRole('button', { name: /^(Avançar|Next)$/i });
const finishButton = (page: Page) => page.getByRole('button', { name: /^(Finalizar|Finish)$/i });
const releaseName = (page: Page) => page.getByLabel(/Nome da Release|Release Name/);
const localDay = (iso: string) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date(iso));

test('@SIS-03 criar uma release do produto do seed', async ({ page }) => {
  const token = await login(page);
  const { organizationId, productId } = await seedIds(page.request, token);
  const name = unique('Release E2E');
  const headers = { Authorization: `Token ${token}` };
  const releasesUrl = `/api/v1/organizations/${organizationId}/products/${productId}/release/`;

  // A timeline é contínua: a próxima release começa no dia seguinte ao fim da
  // última. Datas arbitrárias no futuro deixam lacunas e o Service as recusa.
  const nextStart = await page.request.get(`${releasesUrl}next-start-date/`, { headers });
  expect(nextStart.status(), await nextStart.text()).toBe(200);
  const { next_start_at: nextStartAt } = await nextStart.json();
  expect(nextStartAt).toBeTruthy();
  const start = localDay(nextStartAt);
  const end = new Date(Date.parse(`${start}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  let createdId: number | undefined;

  try {
    await page.goto(`/products/${organizationId}-${productId}-${encodeURIComponent(SEED.product)}/releases/create/`);
    await expect(page.getByText(SEED.repository, { exact: true })).toBeVisible();
    await nextButton(page).click();

    await releaseName(page).fill(name);
    // Com release anterior, o Front consulta a próxima data e bloqueia o campo.
    // Preencher um input disabled fazia o teste esperar até o timeout.
    const startInput = page.getByTestId('inicio-release');
    await expect(startInput).toBeDisabled();
    await expect(startInput).toHaveValue(start);
    await page.getByLabel(/Data de Fim da Release|Release End Date/).fill(end);
    // Este cenário testa o padrão. "Definir novos pesos" agora abre seleção
    // de entidades e comparação AHP, em vez do antigo formulário de pesos.
    const defaultModel = page.getByTestId('starting-point-default');
    await expect(defaultModel, 'O Front testado deve conter o fluxo de modelos da US13.01 (AHP). Conferir o front_ref e a sincronização do central.').toBeVisible();
    await defaultModel.getByRole('radio').check();
    await nextButton(page).click();
    await expect(finishButton(page)).toBeVisible();

    const [created] = await Promise.all([
      page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith(`/products/${productId}/release/`)),
      finishButton(page).click()
    ]);
    const body = await created.json();
    createdId = body.id;
    expect(created.status(), JSON.stringify(body)).toBe(201);
    expect(localDay(body.start_at)).toBe(start);
    expect(localDay(body.end_at)).toBe(end);
    expect(body.repositories_ids).toHaveLength(1);

    await expect(page.getByText(/Release Criada|Release Created/)).toBeVisible();
    await expect(page).toHaveURL(/\/releases\/?$/);
    await expect(page.getByText(name)).toBeVisible();
  } finally {
    // Não deixa uma release futura vazia mudar a seleção dos dashboards SIS-04
    // nem o ponto de partida da próxima execução contra o mesmo banco.
    if (createdId !== undefined) {
      const removed = await page.request.delete(`${releasesUrl}${createdId}/`, { headers });
      expect(removed.status(), await removed.text()).toBe(204);
    }
  }
});
