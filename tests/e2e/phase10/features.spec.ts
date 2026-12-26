import { expect, test } from '@playwright/test';
import {
  buildWren,
  expectNoSeriousAccessibilityIssues,
  expectNoSidewaysScroll,
  joinWithCode,
  openPart,
  openTab,
  signInAsAccount,
  signInAsGuest,
  startCampaign,
  uniqueEmail,
  writeToEmulator,
} from '../helpers';

test.describe.configure({ timeout: 120_000 });

test('a ready-made character is playing in three taps, and can still be changed', async ({
  page,
}) => {
  await signInAsGuest(page);
  await page.getByRole('link', { name: 'Make a character' }).click();
  await expect(page).toHaveTitle('Make a character · Waymark');
  await page.getByText('In a hurry? Use a ready-made character').click();
  await expectNoSeriousAccessibilityIssues(page);
  await page.getByRole('button', { name: 'Play Isolde' }).click();
  await page.getByRole('button', { name: 'Finish character' }).click();
  await expect(page.getByRole('heading', { name: 'Isolde', level: 1 })).toBeVisible();
  await expect(page.getByText('Healer · Tier 1')).toBeVisible();
  await expect(page).toHaveTitle('Isolde · Waymark');
});

test('a ready adventure loads its plan and hidden cards; the chronicle keeps no secrets', async ({
  page,
}) => {
  await signInAsAccount(page, 'Dana');
  await startCampaign(page, 'The Valley', 'Dana');
  await openPart(page, 'Setting and plans');
  await page.getByText('Load a ready adventure').click();
  await page.getByRole('button', { name: 'Load The Rope Bridge' }).click();
  await expect(page.getByText(/The Rope Bridge is ready/)).toBeVisible();
  await expect(page.getByLabel('Setting and backdrop')).toHaveValue(/green valley was flooded/);
  await expect(page.getByRole('button', { name: 'Loaded' })).toBeDisabled();
  await openPart(page, 'Cards');
  const marrow = page.getByTestId('card-Old Marrow');
  await expect(marrow).toContainText('Planned');
  await expect(marrow).toContainText('He cut the ropes');
  await expect(page.getByTestId('card-Guards at the landing')).toContainText('2 × Bandit');
  await page.getByRole('button', { name: 'Reveal Old Marrow to players' }).click();
  await expect(marrow).toContainText('Met');

  await openTab(page, 'Play');
  await page.getByLabel('What just happened?').fill('They crossed by the goat path.');
  await page.getByLabel('Milestone').check();
  await page.getByRole('button', { name: 'Add to the story' }).click();
  await page.getByLabel('What just happened?').fill('Quill is watching them.');
  await page.getByLabel('Milestone').check();
  await page.getByLabel('Only I can see this').check();
  await page.getByRole('button', { name: 'Add to the story' }).click();
  await openTab(page, 'Look back');
  await page.getByRole('link', { name: /The chronicle/ }).click();
  await expect(page.getByRole('heading', { name: 'The Valley', level: 1 })).toBeVisible();
  await expect(page.getByText('They crossed by the goat path.')).toBeVisible();
  await expect(page.getByText('Old Marrow')).toBeVisible();
  await expect(page.getByText('Sister Quill')).toHaveCount(0);
  await expect(page.getByText('Quill is watching them.')).toHaveCount(0);
  await expect(page.getByText(/He cut the ropes/)).toHaveCount(0);
  await expectNoSeriousAccessibilityIssues(page);
  await expectNoSidewaysScroll(page);
});

test('the Warden asks everyone for the opening saves, and they are ticked as they come in', async ({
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
  await expect(warden.getByTestId('summary-Wren')).toBeVisible();
  await warden.getByRole('button', { name: 'Start a fight' }).click();
  await expect(warden.getByLabel('Made the Dexterity save')).not.toBeChecked();
  await warden.getByRole('button', { name: 'Ask the players to roll' }).click();

  const asked = player.getByRole('group', { name: 'Request from the Warden' });
  await expect(asked).toContainText('Make a Dexterity save to act before the enemies');
  await asked.getByRole('link', { name: 'Answer on your sheet' }).click();
  await player.getByRole('button', { name: 'Roll now' }).click();
  await player.getByLabel('Your roll').fill('5');
  await player.getByRole('button', { name: 'Send result' }).click();
  await expect(warden.getByLabel('Made the Dexterity save')).toBeChecked();
});

test('a turn can be spoken, and a story with the in-app Warden writes its own summary', async ({
  page,
  request,
}) => {
  // Stands in for the browser's own listening, which a test cannot speak to.
  await page.addInitScript(() => {
    class Ear {
      onresult?: (e: object) => void;
      onend?: () => void;
      start() {
        setTimeout(() => {
          this.onresult?.({ results: [[{ transcript: 'I look for another way' }]] });
          this.onend?.();
        }, 50);
      }
      stop() {}
    }
    Object.assign(window, { webkitSpeechRecognition: Ear, SpeechRecognition: Ear });
  });
  await signInAsAccount(page, 'Ivy');
  await buildWren(page);
  const uid = page.url().match(/\/c\/(.+)_1/)![1]!;
  await writeToEmulator(request, `entitlements/${uid}`, { plan: 'ai-warden', status: 'active' });
  await page.getByRole('link', { name: /All characters/ }).click();
  await page.getByRole('link', { name: /Play with the in-app Warden/ }).click();
  await page.getByRole('radio', { name: /The Late Shift/ }).check();
  await page.getByRole('button', { name: 'Next: who are you?' }).click();
  await page.getByRole('button', { name: 'Bring Wren in' }).click();
  await page.getByRole('button', { name: 'Begin the story' }).click();
  await expect(page.getByText(/^Dusk at the gorge/)).toBeVisible();

  await page.getByRole('button', { name: 'Speak' }).click();
  await expect(page.getByLabel('What do you do?', { exact: true }).last()).toHaveValue(
    'I look for another way',
  );
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText(/^The ferryman looks up/)).toBeVisible();

  await page.getByRole('button', { name: 'End the session' }).click();
  const before = page.getByRole('region', { name: 'Previously, in your story' });
  await expect(before).toContainText('The Fall of the Rope Bridge.');
  await expect(page.getByRole('button', { name: 'Begin the story' })).toBeEnabled();
});

test('a guest who already has an account moves their character into it', async ({ page }) => {
  // The account exists already, with nothing in it.
  const email = uniqueEmail('Jo');
  const signIn = () =>
    page.evaluate(([e]) => window.__waymarkTest!.signInAsGoogleUser('Jo', e!), [email]);
  await page.goto('/sign-in');
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeEnabled();
  await signIn();
  await expect(page.getByRole('heading', { name: 'Welcome, Jo' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Continue as a guest' })).toBeVisible();

  await signInAsGuest(page);
  await buildWren(page);
  await page.getByRole('link', { name: /All characters/ }).click();
  await page.getByRole('button', { name: 'I already have one: move this there' }).click();
  await expect(page.getByRole('button', { name: 'Now sign in to your account' })).toBeVisible();
  // The sign-in window itself is Google's; the test signs in the way it would.
  await signIn();
  await expect(page.getByRole('heading', { name: 'Welcome, Jo' })).toBeVisible();
  await expect(
    page.getByText('Everything you made as a guest is now in this account.'),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: /Wren/ })).toBeVisible();
});
