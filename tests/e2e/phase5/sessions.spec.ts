import { expect, test } from '@playwright/test';
import {
  expectNoSeriousAccessibilityIssues,
  expectNoSidewaysScroll,
  openTab,
  signInAsAccount,
} from '../helpers';

test.describe.configure({ timeout: 120_000 });

test('play happens in sessions: nothing is recorded until one starts, and each has its own part of the timeline', async ({
  page,
}) => {
  await signInAsAccount(page, 'Dana');
  // Started by hand here, to see the campaign before any session.
  await page.getByRole('button', { name: 'Run a game' }).click();
  const form = page.getByRole('form', { name: 'Start a campaign' });
  await form.getByLabel('Campaign name').fill('The Drowned Valley');
  await form.getByLabel('Your name').fill('Dana');
  await form.getByRole('button', { name: 'Start campaign' }).click();
  await expect(page.getByTestId('session-status')).toContainText('No session is being played.');
  // A new campaign opens on the group, with the way to invite people.
  await expect(page.getByTestId('join-code')).toBeVisible();
  await openTab(page, 'Play');
  await expectNoSeriousAccessibilityIssues(page);

  // Between sessions: a roll is shown to the roller and not recorded; no beat can be added; no fight.
  await page
    .getByRole('group', { name: 'Roll in the open' })
    .getByRole('button', { name: 'd6' })
    .click();
  await expect(page.getByText(/^You rolled a d6: \d\.$/)).toBeVisible();
  await expect(
    page.getByText('No session is being played, so rolls are not recorded.'),
  ).toBeVisible();
  await expect(page.getByText(/start the session\. From then on/)).toBeVisible();
  await expect(page.getByRole('form', { name: 'Add a story beat' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Start a fight' })).toBeDisabled();

  // Session 1: a beat and a roll, both on the timeline under the session.
  await page.getByRole('button', { name: 'Start session 1' }).click();
  await expect(page.getByTestId('session-status')).toContainText('Session 1 is being played');
  await expect(page.getByRole('button', { name: 'Start a fight' })).toBeEnabled();
  const beat = page.getByRole('form', { name: 'Add a story beat' });
  await beat.getByLabel('What just happened?').fill('The party reached the gorge at dusk.');
  await beat.getByRole('button', { name: 'Add to the story' }).click();
  await page
    .getByRole('group', { name: 'Roll in the open' })
    .getByRole('button', { name: 'd20' })
    .click();
  await expect(page.getByRole('list', { name: 'The story so far' })).toContainText(
    /Dana rolled a d20: \d+/,
  );
  await openTab(page, 'Look back');
  const first = page.getByRole('list', { name: /^Session 1,/ }).locator('li > p');
  await expect(first).toHaveCount(2);
  await expect(first.nth(0)).toHaveText(/^Dana rolled a d20: \d+$/);
  await expect(first.nth(1)).toHaveText('The party reached the gorge at dusk.');
  await expect(page.getByRole('heading', { name: /Session 1/ })).toContainText('Being played now');
  await expectNoSeriousAccessibilityIssues(page);
  await expectNoSidewaysScroll(page);

  // "The story only" leaves the roll out.
  await page.getByRole('combobox', { name: 'Show', exact: true }).selectOption('story');
  await expect(first).toHaveCount(1);
  await page.getByRole('combobox', { name: 'Show', exact: true }).selectOption('all');

  // Ending it records who ran it and how long it was, and it can be given a summary.
  await page.getByRole('button', { name: 'End the session' }).click();
  await expect(page.getByTestId('session-status')).toContainText('No session is being played.');
  await expect(page.getByTestId('session-1')).toContainText(/1 min · Run by a person/);
  await page.getByRole('button', { name: 'Write a summary' }).click();
  await page
    .getByRole('group', { name: 'Summary of session 1' })
    .getByLabel('Summary')
    .fill('They found the bridge cut.');
  await page.getByRole('button', { name: 'Save summary' }).click();
  await expect(page.getByText('They found the bridge cut.')).toBeVisible();
  // Between sessions, the Play screen says where the story was left.
  await openTab(page, 'Play');
  await expect(page.getByRole('region', { name: 'Previously, in your story' })).toContainText(
    'They found the bridge cut.',
  );

  // The next sitting is session 2, with its own part of the timeline above the first.
  await page.getByRole('button', { name: 'Start session 2' }).click();
  await openTab(page, 'Play');
  await beat.getByLabel('What just happened?').fill('Morning. The ferry is gone.');
  await beat.getByRole('button', { name: 'Add to the story' }).click();
  await openTab(page, 'Look back');
  await expect(page.getByRole('list', { name: /^Session 2,/ }).locator('li > p')).toHaveText([
    'Morning. The ferry is gone.',
  ]);
  // Earlier sessions are kept folded, and loaded when opened.
  await expect(first).toHaveCount(0);
  await page.getByRole('button', { name: 'Show what happened in session 1' }).click();
  await expect(first).toHaveCount(2);
  const headings = page.getByRole('heading', { level: 3, name: /^Session \d/ });
  await expect(headings.nth(0)).toContainText('Session 2');
  await expect(headings.nth(1)).toContainText('Session 1');
  await expectNoSeriousAccessibilityIssues(page);
});
