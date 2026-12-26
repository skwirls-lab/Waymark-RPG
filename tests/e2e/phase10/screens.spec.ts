import { expect, test } from '@playwright/test';
import {
  buildWren,
  expectNoSeriousAccessibilityIssues,
  expectNoSidewaysScroll,
  joinWithCode,
  openPart,
  openTab,
  signInAsAccount,
  startCampaign,
  writeToEmulator,
} from '../helpers';

test.describe.configure({ timeout: 120_000 });

test('a story with the in-app Warden takes three steps: what, who, begin', async ({
  page,
  request,
}) => {
  await signInAsAccount(page, 'Ivy');
  await buildWren(page);
  const uid = page.url().match(/\/c\/(.+)_1/)![1]!;
  await page.getByRole('link', { name: /All characters/ }).click();

  // Without the plan the door says what it is, and that it is coming.
  await page.getByRole('link', { name: /Play with the in-app Warden/ }).click();
  await expect(page.getByText('Coming soon.')).toBeVisible();
  await expectNoSeriousAccessibilityIssues(page);
  await page.getByRole('link', { name: '← Home' }).click();
  await writeToEmulator(request, `entitlements/${uid}`, { plan: 'ai-warden', status: 'active' });

  // One: what kind of story.
  await page.getByRole('link', { name: /Play with the in-app Warden/ }).click();
  await expect(page.getByRole('heading', { name: 'What kind of story?' })).toBeVisible();
  await page.getByRole('radio', { name: /Quiet Station/ }).check();
  await expect(page.getByText(/asked for a cup of tea/)).toBeVisible();
  await expectNoSeriousAccessibilityIssues(page);
  await expectNoSidewaysScroll(page);
  await page.getByRole('button', { name: 'Next: who are you?' }).click();

  // Two: who are you.
  await expect(page.getByRole('heading', { name: 'Quiet Station', level: 1 })).toBeVisible();
  await expect(page.getByText('You are the host')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Begin the story' })).toBeDisabled();
  await page.getByRole('button', { name: 'Bring Wren in' }).click();

  // Three: begin. The session starts by itself, and the Warden sets the scene.
  await page.getByRole('button', { name: 'Begin the story' }).click();
  await expect(page.getByText(/^Dusk at the gorge/)).toBeVisible();
  await expect(page.getByTestId('session-status')).toContainText('Session 1 is being played');
  await expectNoSeriousAccessibilityIssues(page);
  await expectNoSidewaysScroll(page);

  // The host is a player: the Warden's tools are not among the tabs, and the
  // secrets are there only for someone who asks to look.
  await expect(page.getByRole('tab')).toHaveText(['Play', 'Look back', 'Group']);
  await openTab(page, 'Group');
  await page.getByRole('button', { name: 'Look behind the screen' }).click();
  await expect(page.getByText('Behind the screen.')).toBeVisible();
  await expect(page.getByLabel('Setting and backdrop')).toHaveValue(/Station Kestrel/);

  // The next time, home says where things stand, and play goes on from there.
  await page.getByRole('link', { name: '← Home' }).click();
  await expect(page.getByRole('link', { name: /Quiet Station/ })).toContainText(
    'Session 1: rejoin',
  );
});

test("players write into the story, and see the fight without the enemies' numbers", async ({
  page: warden,
  browser,
}) => {
  await signInAsAccount(warden, 'Dana');
  const code = await startCampaign(warden, 'The Reeds', 'Dana');
  const player = await (await browser.newContext(test.info().project.use)).newPage();
  await signInAsAccount(player, 'Sam');
  await buildWren(player);
  await player.getByRole('link', { name: /All characters/ }).click();
  await joinWithCode(player, code, 'Sam', 'The Reeds');
  await player.getByRole('button', { name: 'Bring Wren in' }).click();
  await expect(player.getByRole('region', { name: 'Wren, your character' })).toBeVisible();

  // Both write into one story, in the order it happened.
  const beat = warden.getByRole('form', { name: 'Add a story beat' });
  await beat.getByLabel('What just happened?').fill('Something moves in the reeds.');
  await beat.getByRole('button', { name: 'Add to the story' }).click();
  await expect(player.getByText('Something moves in the reeds.')).toBeVisible();
  const box = player.getByRole('form', { name: 'Add to the story' });
  await box.getByLabel(/What does Wren do or say\?/).fill('I hold up the lantern.');
  await box.getByRole('button', { name: 'Add to the story' }).click();
  for (const device of [warden, player]) {
    await expect(
      device.getByRole('list', { name: 'The story so far' }).getByRole('listitem'),
    ).toHaveText(['The WardenSomething moves in the reeds.', 'WrenI hold up the lantern.']);
  }

  // The Warden asks for a save, and the player sees it where they are.
  await warden.getByRole('button', { name: 'Act on Wren' }).click();
  await warden.getByLabel('What happens?').selectOption({ label: 'Call for a save' });
  await warden.getByRole('button', { name: 'Apply' }).click();
  const asked = player.getByRole('group', { name: 'Request from the Warden' });
  await expect(asked).toContainText('save');
  await expect(asked.getByRole('link', { name: 'Answer on your sheet' })).toBeVisible();

  // A fight: the player sees whose turn it is and who is where, and nothing more.
  await expect(player.getByRole('region', { name: 'The fight' })).toHaveCount(0);
  await warden.getByRole('button', { name: 'Start a fight' }).click();
  await warden.getByRole('button', { name: 'Add to the fight' }).click();
  await warden.getByLabel('Distance of Bandit').selectOption('far');
  const fight = player.getByRole('region', { name: 'The fight' });
  await expect(fight).toContainText('Round 1');
  await expect(fight).toContainText('FarBandit');
  await expect(fight).not.toContainText('HP');
  await expectNoSeriousAccessibilityIssues(player);
  await expectNoSidewaysScroll(player);
  await warden.getByRole('button', { name: 'End the fight' }).click();
  await expect(fight).toHaveCount(0);

  // Preparing is a place of its own, for the Warden alone.
  await openPart(warden, 'Cards');
  await expect(warden.getByRole('button', { name: 'New card' })).toBeVisible();
  await expect(player.getByRole('tab')).toHaveText(['Play', 'Look back', 'Group']);
});
