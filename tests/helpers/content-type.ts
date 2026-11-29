import { expect, type Page } from '@playwright/test';

export async function selectContentType(page: Page, type: 'expression' | 'word') {
  await page.getByRole('button', { name: 'Content type', exact: true }).click();
  const name = type === 'word' ? 'Word' : 'Expression';
  await page.getByRole('menuitemradio', { name, exact: true }).click();
}

export async function expectContentType(page: Page, type: 'expression' | 'word') {
  await expect(page.locator('input[name="item_type"]')).toHaveValue(type);
}
