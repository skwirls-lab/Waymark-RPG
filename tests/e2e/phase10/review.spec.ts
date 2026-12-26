import { expect, test, type Page } from '@playwright/test';
import {
  buildWren,
  joinWithCode,
  readFromEmulator,
  signInAsAccount,
  signInAsGuest,
  startCampaign,
  stat,
} from '../helpers';

// Faults found by the review of December 2026. Each test failed before its fix.
test.describe.configure({ timeout: 120_000 });

/** Waits until the character on screen has reached the database, and returns its id. */
async function savedCharacter(page: Page): Promise<string> {
  const id = page.url().split('/c/')[1]!;
  await expect
    .poll(async () => (await readFromEmulator(page.request, `characters/${id}`)).status)
    .toBe(200);
  return id;
}

test('a roll can be typed one digit at a time, and an impossible one is explained', async ({
  page,
}) => {
  await signInAsGuest(page);
  await page.getByRole('link', { name: 'Make a character' }).click();
  const strength = page.getByLabel('Strength');
  await strength.pressSequentially('12');
  await expect(strength).toHaveValue('12');
  await strength.fill('');
  await strength.pressSequentially('2');
  await strength.blur();
  await expect(page.getByRole('alert')).toContainText('3d6 can only come to 3 to 18.');
});

test('a second character can never replace the first on a free account', async ({ page }) => {
  await signInAsAccount(page, 'Ann');
  await buildWren(page);
  await savedCharacter(page);
  // Back leaves the builder behind.
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Welcome, Ann' })).toBeVisible();
  // Nor does going straight to the builder's address open it.
  await page.goto('/new');
  await expect(page.getByRole('heading', { name: 'You already have a character' })).toBeVisible();
  await page.getByRole('link', { name: 'Wren' }).click();
  await expect(stat(page, 'hp')).toHaveText('4');
});

test('an unreadable saved draft starts afresh instead of showing a blank page', async ({
  page,
}) => {
  await signInAsGuest(page);
  await page.goto('/new');
  await expect(page.getByLabel('Strength')).toBeVisible();
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('waymark.draft'))!;
    localStorage.setItem(key, '{broken');
  });
  await page.goto('/new');
  await expect(page.getByLabel('Strength')).toBeVisible();
});

test("notes, dice and the Warden's changes all keep out of each other's way", async ({
  browser,
}) => {
  const warden: Page = await (await browser.newContext()).newPage();
  const player: Page = await (await browser.newContext()).newPage();
  await signInAsAccount(warden, 'Dana');
  const code = await startCampaign(warden, 'The Race', 'Dana');
  await signInAsAccount(player, 'Sam');
  await buildWren(player);
  await player.getByRole('link', { name: /All characters/ }).click();
  await joinWithCode(player, code, 'Sam', 'The Race');
  await player.getByRole('button', { name: 'Bring Wren in' }).click();
  await player.getByRole('radio', { name: /Directly/ }).check();
  await expect(warden.getByTestId('summary-Wren')).toBeVisible();
  await player.getByRole('link', { name: 'Wren', exact: true }).click();

  // The Warden harms Wren while the player is in the middle of a note.
  const note = 'The man at the ferry cut the ropes, and he knows that I saw him do it.';
  const typing = player
    .getByRole('textbox', { name: 'Notes' })
    .pressSequentially(note, { delay: 60 });
  await warden.getByRole('button', { name: 'Act on Wren' }).click();
  const act = warden.getByRole('dialog');
  // Leather stops 1 of the 2.
  await act.getByRole('spinbutton').first().fill('2');
  await act.getByRole('button', { name: 'Apply' }).click();
  await typing;
  await expect(stat(player, 'hp')).toHaveText('3');
  await player.getByRole('textbox', { name: 'Notes' }).blur();
  const id = player.url().split('/c/')[1]!;
  await expect
    .poll(async () => {
      const saved = (await readFromEmulator(player.request, `characters/${id}`)).body.fields;
      return [
        saved.notes.stringValue,
        saved.sheet.mapValue.fields.hp.mapValue.fields.current.integerValue,
      ];
    })
    .toEqual([note, '3']);

  // Dice rolled and saves made on the sheet are on the timeline like any other.
  await player.getByRole('button', { name: 'Roll dice' }).click();
  await player.getByRole('button', { name: 'd20', exact: true }).click();
  await player.getByRole('button', { name: 'Close' }).click();
  await player.getByRole('button', { name: 'Make a save' }).click();
  await player.getByLabel('Dexterity save').fill('13');
  await player.getByRole('button', { name: 'Close' }).click();
  await warden.getByRole('tab', { name: 'Story' }).click();
  const timeline = warden.getByRole('list', { name: 'Session 1, newest first' });
  await expect(timeline.getByText(/^Wren rolled d20: \d+\.$/)).toBeVisible();
  const save = timeline.getByRole('listitem').filter({
    hasText: 'Wren rolled 13 for a Dexterity save against 13: success.',
  });
  await expect(save).toHaveCount(1);

  // The Warden can mark a line the player wrote.
  await save.getByRole('button', { name: 'Mark as a milestone' }).click();
  await expect(save.getByRole('button', { name: 'Not a milestone' })).toBeVisible();
  await warden.waitForTimeout(500);
  await expect(warden.getByRole('alert')).toHaveCount(0);
});

test('a dialog keeps the focus while the screen behind it redraws, and gives it back', async ({
  page,
}) => {
  await signInAsAccount(page, 'Fay');
  await buildWren(page);
  const id = await savedCharacter(page);
  const opener = page.getByRole('button', { name: 'Add an item' });
  await opener.click();
  const name = page.getByRole('dialog').getByLabel('Name', { exact: true });
  await expect(name).toBeFocused();
  await name.pressSequentially('Rope');
  // A change from somewhere else redraws the sheet behind the dialog.
  await page.request.patch(
    `http://127.0.0.1:8080/v1/projects/demo-waymark/databases/(default)/documents/characters/${id}?updateMask.fieldPaths=notes`,
    {
      headers: { Authorization: 'Bearer owner' },
      data: { fields: { notes: { stringValue: 'from elsewhere' } } },
    },
  );
  await expect(page.locator('#notes')).toHaveValue('from elsewhere');
  await expect(name).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
});
