import AxeBuilder from '@axe-core/playwright';
import { expect, type APIRequestContext, type Page } from '@playwright/test';

export async function expectNoSeriousAccessibilityIssues(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(serious.map((v) => `${v.id}: ${v.help} (${v.nodes[0]?.target})`)).toEqual([]);
}

export async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

export async function signInAsGuest(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Continue as a guest' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, guest' })).toBeVisible();
}

const next = (page: Page) => page.getByRole('button', { name: 'Next' }).click();

/**
 * Builds Wren, the rulebook's example character, by typing in fixed rolls:
 * Strength 9, Dexterity 13, Willpower 11, 4 HP, and a kit roll of 3, 4, 1.
 * `check` runs on each step, for accessibility and layout checks.
 */
export async function buildWren(
  page: Page,
  check: (step: string) => Promise<void> = async () => {},
  name = 'Wren',
) {
  await page.getByRole('link', { name: 'Make a character' }).click();

  await page.getByLabel('Strength').fill('9');
  await page.getByLabel('Dexterity').fill('13');
  await page.getByLabel('Willpower').fill('11');
  await check('attributes');
  await next(page);

  await page.getByLabel('Hit Protection').fill('4');
  await check('hit protection');
  await next(page);

  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Background').fill('Scout');
  await check('background');
  await next(page);

  await page.getByRole('radio', { name: /No Origin/ }).check();
  await check('origin');
  await next(page);

  await page.getByLabel(/^Yes\./).check();
  await page.getByRole('combobox').selectOption('mending');
  await page.getByRole('checkbox', { name: /^Mend\./ }).check();
  await page.getByRole('checkbox', { name: /^Cleanse\./ }).check();
  await check('affinity');
  await next(page);

  await page.getByLabel('Coins').fill('10');
  await page.getByLabel('Weapon').fill('3');
  await page.getByLabel('Armor').fill('4');
  await page.getByLabel('Tools').fill('1');
  await check('gear');
  await page.getByRole('button', { name: 'Finish character' }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
}

export const stat = (page: Page, name: string) => page.getByTestId(`stat-${name}`);

/** Reads a document straight from the Firestore emulator, past the security rules. */
export async function readFromEmulator(request: APIRequestContext, path: string) {
  const response = await request.get(
    `http://127.0.0.1:8080/v1/projects/demo-waymark/databases/(default)/documents/${path}`,
    { headers: { Authorization: 'Bearer owner' } },
  );
  return { status: response.status(), body: response.ok() ? await response.json() : null };
}

let serial = 0;
/** A new address each time, so every test gets fresh accounts and their own free-plan limits. */
export const uniqueEmail = (name: string) =>
  `${name.toLowerCase()}-${Date.now()}-${++serial}@example.com`;

/** Signs in as a Google account holder, using the Auth emulator's stand-in identity. */
export async function signInAsAccount(page: Page, name: string) {
  await page.goto('/sign-in');
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeEnabled();
  await page.evaluate(
    ([n, e]) => window.__waymarkTest!.signInAsGoogleUser(n!, e!),
    [name, uniqueEmail(name)],
  );
  await expect(page.getByRole('heading', { name: `Welcome, ${name}` })).toBeVisible();
}

/** Starts a campaign from the home screen and returns its join code. */
export async function startCampaign(
  page: Page,
  campaignName: string,
  wardenName: string,
): Promise<string> {
  await page.getByRole('button', { name: 'Run a game' }).click();
  const form = page.getByRole('form', { name: 'Start a campaign' });
  await form.getByLabel('Campaign name').fill(campaignName);
  await form.getByLabel('Your name').fill(wardenName);
  await form.getByRole('button', { name: 'Start campaign' }).click();
  await expect(page.getByRole('heading', { name: campaignName, level: 1 })).toBeVisible();
  const code = (await page.getByTestId('join-code').textContent())!.trim();
  expect(code).toMatch(/^[A-Z2-9]{6}$/);
  // Play happens in sessions, so the group sits down to one straight away.
  await page.getByRole('button', { name: 'Start session 1' }).click();
  await expect(page.getByTestId('session-status')).toContainText('Session 1 is being played');
  return code;
}

export async function joinWithCode(
  page: Page,
  code: string,
  playerName: string,
  campaignName: string,
) {
  await page.getByRole('button', { name: 'Join a game' }).click();
  const form = page.getByRole('form', { name: 'Join a campaign' });
  await form.getByLabel('Join code').fill(code);
  await form.getByLabel('Your name').fill(playerName);
  await form.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(page.getByRole('heading', { name: campaignName, level: 1 })).toBeVisible();
}

/**
 * Writes a document straight into the Firestore emulator, past the security
 * rules, as the server would. Used to stand in for the payment provider.
 */
export async function writeToEmulator(
  request: APIRequestContext,
  path: string,
  data: Record<string, string | number | null>,
) {
  const fields = Object.fromEntries(
    Object.entries(data).map(([key, value]) => [
      key,
      value === null
        ? { nullValue: null }
        : typeof value === 'number'
          ? { integerValue: String(value) }
          : { stringValue: value },
    ]),
  );
  const response = await request.patch(
    `http://127.0.0.1:8080/v1/projects/demo-waymark/databases/(default)/documents/${path}`,
    { headers: { Authorization: 'Bearer owner' }, data: { fields } },
  );
  expect(response.ok()).toBe(true);
}

/** Opens one of a campaign's places: Play, Prepare, Look back or Group. */
export const openTab = (page: Page, name: 'Play' | 'Prepare' | 'Look back' | 'Group') =>
  page.getByRole('tab', { name, exact: true }).click();

/** Opens one part of Prepare. */
export async function openPart(
  page: Page,
  name: 'Setting and plans' | 'Cards' | 'Workshop' | 'Notes',
) {
  await openTab(page, 'Prepare');
  await page
    .getByRole('navigation', { name: 'Prepare' })
    .getByRole('button', { name, exact: true })
    .click();
}
