import { expect, test } from '@playwright/test';

function buildLargeFlowchartMermaid(nodeCount: number): string {
  const lines: string[] = ['flowchart TD'];
  for (let i = 1; i <= nodeCount; i += 1) {
    lines.push(`  N${i}[Step ${i}]`);
  }
  for (let i = 1; i < nodeCount; i += 1) {
    lines.push(`  N${i} --> N${i + 1}`);
  }
  return lines.join('\n');
}

test.describe('Zippy Diagrammer — Performance Audit (E2E-07)', () => {
  test('renders and stays interactive with a 55-node flowchart without page errors', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.addInitScript(() => {
      window.localStorage.clear();
      window.localStorage.setItem('zd:locale', 'en');
    });

    await page.goto('/');
    await expect(page.getByTestId('project-panel')).toBeVisible();

    const largeMermaid = buildLargeFlowchartMermaid(55);
    const largePayload = JSON.stringify({
      schemaVersion: '1.0.0',
      title: 'Large 55-Node Benchmark',
      workspaceMode: 'structured',
      diagramType: 'flowchart',
      mermaidSource: largeMermaid,
      themeId: 'clean-modern',
      animation: { autoRun: false, globalSpeed: 1, rules: [] },
      simulationSteps: [],
    });

    const startTime = Date.now();

    // Import the 55-node flowchart cleanly via ImportAIModal (Alt+Shift+I)
    await page.keyboard.press('Alt+Shift+I');
    await expect(page.getByTestId('import-ai-modal')).toBeVisible();
    await page.getByTestId('import-ai-textarea').fill(largePayload);
    await expect(page.getByTestId('import-validation-success')).toBeVisible();
    await page.getByTestId('import-ai-submit-btn').click();
    await expect(page.getByTestId('import-ai-modal')).toBeHidden();

    // Wait for first and last nodes to appear in the live preview panel
    const previewAside = page.getByLabel('Script and Preview panel');
    await expect(previewAside).toContainText('Step 1', { timeout: 10_000 });
    await expect(previewAside).toContainText('Step 55', { timeout: 10_000 });

    const renderElapsedMs = Date.now() - startTime;
    expect(renderElapsedMs).toBeLessThan(12_000);

    // Verify UI remains responsive after rendering 55 nodes
    const interactionStart = Date.now();
    await page.getByTestId('color-mode-toggle-btn').click();
    await page.getByRole('tab', { name: 'Simulation' }).click();
    await page.getByTestId('add-simulation-step-btn').click();
    await expect(page.getByTestId('simulation-step-count-badge')).toHaveText('1');
    const interactionElapsedMs = Date.now() - interactionStart;
    expect(interactionElapsedMs).toBeLessThan(5_000);

    expect(pageErrors).toEqual([]);
  });
});
