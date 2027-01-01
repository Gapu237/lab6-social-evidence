import { expect, test, type Page } from '@playwright/test';

const messages = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const captured: string[] = []; messages.set(page, captured);
  await page.route('**/api/health', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'ok', database: { connected: false }, features: { socialPosts: false } }) }));
  page.on('pageerror', (error) => captured.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') captured.push(`${message.type()}: ${message.text()}`);
  });
});
test.afterEach(async ({ page }) => expect(messages.get(page) ?? []).toEqual([]));

test('creates a synthetic post and previews a selected image', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '#JusticeForHimassTanVuu' })).toBeVisible();
  const textarea = page.getByRole('textbox', { name: 'Share a community update' });
  await textarea.fill('Browser test synthetic update');
  await page.getByRole('button', { name: 'Post demo' }).click();
  await expect(page.getByText('Browser test synthetic update')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Synthetic demo post added' })).toBeVisible();

  const imageInput = page.getByLabel('＋ Add image');
  await imageInput.setInputFiles({ name: 'wrong.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') });
  await expect(page.getByRole('alert')).toHaveText('Choose a JPEG, PNG, or WebP image.');
  await imageInput.setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
  await expect(page.getByRole('alert')).toHaveText('Images must be 5 MB or smaller.');
  const png = { name: 'sample.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pS8AAAAASUVORK5CYII=', 'base64') };
  await imageInput.setInputFiles(png);
  await expect(page.getByRole('img', { name: 'Selected image preview' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove image' }).click();
  await expect(page.getByRole('img', { name: 'Selected image preview' })).toHaveCount(0);
  await imageInput.setInputFiles(png);
  await textarea.fill('Browser test image preview');
  await page.getByRole('button', { name: 'Post demo' }).click();
  await expect(page.getByText('Browser test image preview')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Browser test image preview' })).toBeVisible();

  const like = page.getByRole('button', { name: 'Like post by Guest contributor' }).first();
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  const share = page.getByRole('button', { name: 'Share post by Guest contributor' }).first();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await share.click();
  await expect(share).toBeVisible();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/http:\/\/localhost:5173\/#local-/);

  const verify = page.getByRole('button', { name: 'Verify Evidence' }).first();
  await verify.click();
  const verified = page.getByRole('button', { name: 'Evidence Verified' }).first();
  await expect(verified).toHaveAttribute('aria-pressed', 'true');
});

test('login and registration dialogs expose labels, manage focus and support keyboard close', async ({ page }) => {
  await page.goto('/');
  const loginTrigger = page.getByRole('button', { name: 'Log in' });
  await loginTrigger.focus();
  await expect(loginTrigger).toBeFocused();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Welcome back' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Close dialog' })).toBeFocused();
  await expect(dialog.getByLabel('Email address')).toHaveAttribute('type', 'email');
  await expect(dialog.getByLabel('Password')).toHaveAttribute('minlength', '8');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(loginTrigger).toBeFocused();

  await page.getByRole('button', { name: 'Join community' }).click();
  const registration = page.getByRole('dialog', { name: 'Create account' });
  await expect(registration).toBeVisible();
  await registration.getByLabel('Email address').fill('demo@example.test');
  await registration.getByLabel('Password').fill('demo-password-123');
  await registration.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByText('demo@example.test')).toBeVisible();
  await expect(registration).not.toBeVisible();

  await page.goto('/');
  await page.getByRole('button', { name: 'Log in' }).click();
  const login = page.getByRole('dialog', { name: 'Welcome back' });
  await login.getByLabel('Email address').fill('login-demo@example.test');
  await login.getByLabel('Password').fill('demo-password-123');
  await login.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByText('login-demo@example.test')).toBeVisible();
});

test('keyboard can reach the composer and all actions have accessible names', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Share a community update' }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('＋ Add image')).toBeFocused();
  await page.getByRole('textbox', { name: 'Share a community update' }).fill('Keyboard demo text');
  await page.getByRole('textbox', { name: 'Share a community update' }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('＋ Add image')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Post demo' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Like post by Community archive' }).first()).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: 'Share post by Community archive' }).first()).toBeVisible();
});

test('Man Dan FC dashboard labels simulated data and shows streak edge state', async ({ page }) => {
  await page.goto('/man-dan');
  await expect(page.getByRole('heading', { name: 'Matchday dashboard' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('SIMULATED FOOTBALL DATA');
  await expect(page.getByTestId('losing-streak')).toHaveText('3');
  await expect(page.getByText('Man Dan FC: 19th · 18 points')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Post-match Stories' })).toBeVisible();
});
