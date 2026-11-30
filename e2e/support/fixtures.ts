import { expect, test as base } from '@playwright/test';

/** Sem idioma salvo o Front abre em inglês (DEFAULT_LANGUAGE = 'en'); as asserções desta suíte estão em português. */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => localStorage.setItem('locale_lang', 'pt'));
    await use(page);
  }
});

export { expect };
