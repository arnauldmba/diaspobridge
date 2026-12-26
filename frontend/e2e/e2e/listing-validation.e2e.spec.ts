import { expect, test } from '@playwright/test';

for (const lang of ['fr', 'en']) {
  test('guest draft survives session expiry and publishes after login (' + lang + ')', async ({ page }) => {
    await page.addInitScript(language => {
      localStorage.setItem('lang', language);
      localStorage.setItem('app_lang', language);
    }, lang);
    let attempts = 0;
    const user = { userId: 1, sub: 'test@example.invalid', roles: ['USER'], exp: 4102444800 };
    const token = 'e30.' + btoa(JSON.stringify(user)) + '.test';
    await page.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/auth/login')) {
        return route.fulfill({ json: {}, headers: {
          Authorization: 'Bearer ' + token, 'Access-Control-Expose-Headers': 'Authorization'
        } });
      }
      if (path.endsWith('/users/1')) return route.fulfill({ json: { id: 1, role: 'USER' } });
      if (path.endsWith('/trip') && route.request().method() === 'POST') {
        attempts++;
        expect(route.request().postDataJSON()).toMatchObject({
          originCity: 'München', originCountry: 'DE', destCity: 'Douala', destCountry: 'CM',
          maxWeightKg: 0.5, pricePerKg: 12.34
        });
        if (attempts === 1) return route.fulfill({ status: 401, json: { error: 'TOKEN_EXPIRED' } });
        return route.fulfill({ json: { id: 1 } });
      }
      return route.fulfill({ json: [] });
    });

    await page.goto('/add-listing');
    const origin = page.locator('[formControlName="originCity"] input');
    const destination = page.locator('[formControlName="destCity"] input');
    const submit = page.locator('button[type="submit"]');
    await origin.fill('NotInCatalogue');
    await destination.fill('Douala');
    await destination.press('Tab');
    const unknownCity = lang === 'fr'
      ? 'Cette ville ne figure pas dans notre catalogue.'
      : 'This city is not in our catalogue.';
    await expect(page.getByText(unknownCity)).toBeVisible();
    await origin.fill('Munich');
    await origin.press('Tab');
    await page.locator('[formControlName="departDate"]').click();
    await page.locator('.mat-calendar-body-today').click();
    await page.locator('[formControlName="maxWeightKg"]').fill('0.5');
    await page.locator('[formControlName="pricePerKg"]').fill('12.34');
    await submit.click();

    for (const attempt of [0, 1]) {
      await expect(page).toHaveURL(/auth\/login\?returnUrl=/);
      if (attempt === 1) {
        const expired = lang === 'fr' ? /Votre session a expiré/ : /Your session has expired/;
        await expect(page.getByText(expired)).toBeVisible();
      }
      await page.getByTestId('login-email').fill(user.sub);
      await page.getByTestId('login-password').fill('mock');
      await page.getByTestId('login-button').press('Enter');
      await expect(page).toHaveURL(/\/add-listing$/);
      await expect(origin).toHaveValue('München');
      await expect(destination).toHaveValue('Douala');
      await submit.click();
    }
    await expect(page).toHaveURL('/');
    expect(attempts).toBe(2);
    expect(await page.evaluate(() => sessionStorage.getItem('guestTripDraft'))).toBeNull();
  });
}
