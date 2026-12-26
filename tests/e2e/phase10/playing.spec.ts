import { expect, test } from '@playwright/test';
import {
  buildWren,
  expectNoSeriousAccessibilityIssues,
  expectNoSidewaysScroll,
  openTab,
  signInAsAccount,
  startCampaign,
  writeToEmulator,
} from '../helpers';

test.describe.configure({ timeout: 120_000 });

test("a player's character and the fight are beside the story", async ({ page, request }) => {
  await signInAsAccount(page, 'Ivy');
  await startCampaign(page, 'The Reeds', 'Ivy');
  const uid = page.url().match(/\/k\/(.+)_1/)![1]!;
  await writeToEmulator(request, `entitlements/${uid}`, { plan: 'ai-warden', status: 'active' });
  await openTab(page, 'Group');
  await page.getByRole('button', { name: 'Let the app run this campaign' }).click();
  await expect(page.getByText('You are the host')).toBeVisible();
  await page.getByRole('link', { name: /Home/ }).click();
  await buildWren(page);
  await page.getByRole('link', { name: /All characters/ }).click();
  await page.getByRole('link', { name: /The Reeds/ }).click();
  await page.getByRole('button', { name: 'Bring Wren in' }).click();
  await page.getByRole('button', { name: 'Begin the story' }).click();
  await expect(page.getByText(/^Dusk at the gorge/)).toBeVisible();
  const aloud = page.getByRole('checkbox', { name: 'Read narration aloud' });
  if (await aloud.count()) await aloud.uncheck();

  // What a player needs to decide is in view, without leaving the story.
  const mine = page.getByRole('region', { name: 'Wren, your character' });
  await expect(mine.getByTestId('mine-hp')).toHaveText('4/4');
  await expect(mine.getByTestId('mine-fatigue')).toHaveText('0');

  // An Ability is a tap: it fills in the words, and the player finishes them.
  const box = page.getByLabel('What do you do?', { exact: true }).last();
  await mine.getByRole('button', { name: 'Mend' }).click();
  await expect(box).toHaveValue('I use Mend ');
  await expect(box).toBeFocused();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Mend works. Fatigue 1.')).toBeVisible();
  await expect(mine.getByTestId('mine-fatigue')).toHaveText('1');

  // A fight shows whose turn it is and who is where, and not the enemy's numbers.
  await box.fill('I look for the wolf.');
  await page.getByRole('button', { name: 'Send' }).click();
  const fight = page.getByRole('region', { name: 'The fight' });
  await expect(fight).toContainText('Round 1');
  await expect(fight).toContainText('Wolf');
  await expect(fight).toContainText('Wren');
  await expect(fight).not.toContainText('HP');
  await expectNoSeriousAccessibilityIssues(page);
  await expectNoSidewaysScroll(page);

  // Having the app roll sends the roll: one tap.
  await box.fill('I swing at it.');
  await page.getByRole('button', { name: 'Send' }).click();
  const roll = page.getByRole('group', { name: 'A roll is needed' });
  await expect(roll).toContainText('Wren attacks Wolf');
  await roll.getByRole('button', { name: 'Roll for me' }).click();
  await expect(page.getByText(/^Wren rolled \d+ damage\./)).toBeVisible();
  await expect(roll).toHaveCount(0);
});
