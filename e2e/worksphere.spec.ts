import { expect, test } from '@playwright/test';

test.describe('WorkSphere Full-Stack E2E Flows', () => {
  test('logs in via Express API as Project Manager, views projects/tasks, and uses grounded Server AI', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Project Manager/i }).click();

    await expect(page).toHaveURL(/\/project-manager/);
    await expect(page.getByText(/Welcome back, Priya Nair/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Live Full-Stack API/i)).toBeVisible();

    await page.getByRole('link', { name: /Managed Projects/i }).click();
    await expect(page.getByText('Q4 Multi-Region Cloud Migration')).toBeVisible({ timeout: 10000 });

    await page.getByRole('button', { name: /Toggle AI Assistant/i }).click();
    await expect(page.getByText('Server AI')).toBeVisible();
    await page.getByLabel(/AI prompt input/i).fill('What tasks are overdue right now?');
    await page.getByRole('button', { name: /Send message/i }).click();

    await expect(page.getByText(/Verified Overdue & Risk Findings/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Sources & Data Used/i)).toBeVisible({ timeout: 10000 });
  });

  test('enforces role boundary when Team Member visits /platform-admin', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Team Member/i }).click();
    await expect(page).toHaveURL(/\/member/);
    await expect(page.getByText(/Welcome back, Liam O’Connor/i)).toBeVisible({ timeout: 10000 });

    await page.goto('/platform-admin');
    await expect(page.getByText(/Unauthorized Workspace Access/i)).toBeVisible({ timeout: 10000 });
  });
});
