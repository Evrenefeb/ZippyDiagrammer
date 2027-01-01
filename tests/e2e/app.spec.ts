import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const currentDir = dirname(fileURLToPath(import.meta.url));
const validDiagramFixture = readFileSync(
  resolve(currentDir, '../fixtures/valid-diagram.json'),
  'utf-8',
);
const invalidDiagramFixture = readFileSync(
  resolve(currentDir, '../fixtures/invalid-diagram.json'),
  'utf-8',
);

test.describe('Zippy Diagrammer — Core Studio E2E Flows', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.clear();
      window.localStorage.setItem('zd:locale', 'en');
    });
    await page.goto('/');
    await expect(page.getByTestId('project-panel')).toBeVisible();
  });

  test('E2E-01: renders 3-column studio workspace and syncs code editor with live preview', async ({
    page,
  }) => {
    await expect(page.getByRole('tab', { name: 'Project' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Simulation' })).toBeVisible();
    await expect(page.getByTestId('playback-dock')).toBeVisible();

    const cmContent = page.locator('.cm-content').first();
    await expect(cmContent).toBeVisible();

    // Update Mermaid source via CodeMirror editor
    await cmContent.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.insertText(
      'flowchart TD\n  StartNode[Start Order] --> PayNode[Payment Confirmed]',
    );

    // Preview SVG should render the updated node labels
    const previewAside = page.getByLabel('Script and Preview panel');
    await expect(previewAside).toContainText('Start Order', { timeout: 10_000 });
    await expect(previewAside).toContainText('Payment Confirmed', { timeout: 10_000 });
  });

  test('E2E-02: displays SyntaxErrorBanner on invalid Mermaid and recovers via Undo (Ctrl+Z)', async ({
    page,
  }) => {
    // Switch to Sequence diagram (CanvasWorkspace reports syntaxError to store)
    await page.getByTestId('project-add-diagram-btn').click();
    await page.getByRole('button', { name: 'Sequence' }).click();

    const cmContent = page.locator('.cm-content').first();
    await expect(cmContent).toBeVisible();

    // Ensure a valid render is committed first
    await cmContent.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.insertText(
      'sequenceDiagram\n  Alice->>Bob: Hello\n  Bob-->>Alice: Hi',
    );
    await expect(
      page.getByRole('region', { name: 'Mermaid preview' }),
    ).toContainText('Hello', { timeout: 10_000 });

    // Introduce invalid syntax
    await cmContent.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.insertText('sequenceDiagram\n  @@@INVALID_SYNTAX@@@');

    const errorBanner = page.getByTestId('syntax-error-banner');
    await expect(errorBanner).toBeVisible({ timeout: 10_000 });

    // Recover using Undo (Ctrl+Z) button
    await errorBanner.getByRole('button', { name: /Undo \(Ctrl\+Z\)/i }).click();

    await expect(errorBanner).toBeHidden({ timeout: 10_000 });
    await expect(
      page.getByRole('region', { name: 'Mermaid preview' }),
    ).toContainText('Hello', { timeout: 10_000 });
  });

  test('E2E-03: creates simulation steps with caption, plays them, and isolates steps across diagrams', async ({
    page,
  }) => {
    // Open Simulation tab
    await page.getByRole('tab', { name: 'Simulation' }).click();
    await expect(page.getByTestId('simulation-panel')).toBeVisible();

    // Add two simulation steps
    await page.getByTestId('add-simulation-step-btn').click();
    await page.getByTestId('add-simulation-step-btn').click();
    await expect(page.getByTestId('simulation-step-count-badge')).toHaveText('2');

    // Fill caption on step 1
    const step1Caption = page.getByLabel('Step 1 caption');
    await step1Caption.fill('First step started');
    await step1Caption.blur();

    // Step forward in Simulation Mode and verify caption strip
    await page.getByTestId('mode-simulation-btn').click();
    await page.getByTestId('simulator-next-btn').click();

    await expect(page.getByTestId('playback-caption')).toBeVisible();
    await expect(page.getByTestId('playback-caption')).toHaveText(
      'First step started',
    );
    await expect(page.getByTestId('simulation-step-counter')).toHaveText('1 / 2');

    // Switch to Project tab and add a new Sequence diagram
    await page.getByRole('tab', { name: 'Project' }).click();
    await page.getByTestId('project-add-diagram-btn').click();
    await page.getByRole('button', { name: 'Sequence' }).click();

    // Simulation steps must be strictly isolated (0 steps on the new Sequence diagram)
    await page.getByRole('tab', { name: 'Simulation' }).click();
    await expect(page.getByTestId('simulation-step-count-badge')).toHaveText('0');
    await expect(page.getByTestId('playback-caption')).toBeHidden();
  });

  test('E2E-04: toggles Animation mode Run and Auto-Run controls', async ({
    page,
  }) => {
    await page.getByTestId('mode-animation-btn').click();
    await expect(page.getByTestId('animation-controls')).toBeVisible();

    const autoRunToggle = page.getByTestId('animator-autorun-toggle');
    await expect(autoRunToggle).toHaveAttribute('aria-checked', 'false');

    await autoRunToggle.click();
    await expect(autoRunToggle).toHaveAttribute('aria-checked', 'true');

    await page.getByTestId('animator-run-btn').click();

    await autoRunToggle.click();
    await expect(autoRunToggle).toHaveAttribute('aria-checked', 'false');
  });

  test('E2E-05: validates AI JSON import with Zod and adds valid diagram to active project', async ({
    page,
  }) => {
    // Open ImportAIModal via conflict-free shortcut Alt+Shift+I
    await page.keyboard.press('Alt+Shift+I');
    const modal = page.getByTestId('import-ai-modal');
    await expect(modal).toBeVisible();

    const textarea = page.getByTestId('import-ai-textarea');

    // Invalid JSON must trigger Zod error and disable submit
    await textarea.fill(invalidDiagramFixture);
    await expect(page.getByTestId('import-validation-error')).toBeVisible();
    await expect(page.getByTestId('import-ai-submit-btn')).toBeDisabled();

    // Valid fixture JSON must pass validation and import into project
    await textarea.fill(validDiagramFixture);
    await expect(page.getByTestId('import-validation-success')).toBeVisible();
    await expect(page.getByTestId('import-ai-submit-btn')).toBeEnabled();

    await page.getByTestId('import-ai-submit-btn').click();
    await expect(modal).toBeHidden();

    // Active project should now list the imported diagram
    await expect(page.getByTestId('project-panel')).toContainText(
      'Order Checkout Flow',
    );
    await expect(page.getByTestId('project-panel')).toContainText('2 diagrams');
  });

  test('E2E-06: toggles Light/Dark mode and customizes Grid settings from TopBar', async ({
    page,
  }) => {
    const toggleBtn = page.getByTestId('color-mode-toggle-btn');
    await expect(toggleBtn).toBeVisible();

    const initialLabel = await toggleBtn.getAttribute('aria-label');
    await toggleBtn.click();
    const toggledLabel = await toggleBtn.getAttribute('aria-label');
    expect(toggledLabel).not.toBe(initialLabel);

    // Open View menu and verify Grid submenu exists
    await page.getByRole('menuitem', { name: 'View', exact: true }).click();
    const gridMenuTrigger = page.getByRole('menuitem', { name: /Grid/i });
    await expect(gridMenuTrigger).toBeVisible();
    await gridMenuTrigger.hover();
    await expect(
      page.getByRole('menuitem', { name: /Show Grid/i }),
    ).toBeVisible();
  });
});
