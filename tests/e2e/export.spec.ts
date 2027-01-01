import { readFileSync } from 'node:fs';
import { expect, test, type Download } from '@playwright/test';

async function readDownloadText(download: Download): Promise<string> {
  const filePath = await download.path();
  expect(filePath).not.toBeNull();
  return readFileSync(filePath!, 'utf-8');
}

test.describe('Zippy Diagrammer — Export & Obsidian Safety E2E', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.clear();
      window.localStorage.setItem('zd:locale', 'en');
    });
    await page.goto('/');
    await expect(page.getByTestId('project-panel')).toBeVisible();

    // Add one simulation step with a caption so exports include simulation narrative & CSS
    await page.getByRole('tab', { name: 'Simulation' }).click();
    await page.getByTestId('add-simulation-step-btn').click();
    const captionInput = page.getByLabel('Step 1 caption');
    await captionInput.fill('Export verification step');
    await captionInput.blur();
  });

  test('exports valid diagram JSON, Markdown with simulation walkthrough, and Obsidian-safe SVG', async ({
    page,
  }) => {
    // Helper to open Diagram > Diagram Type > Flowchart > Export
    const openFlowchartExportMenu = async () => {
      await page.getByRole('menuitem', { name: 'Diagram', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Diagram Type' }).hover();
      await page.getByRole('menuitem', { name: 'Flowchart' }).hover();
      await page.getByRole('menuitem', { name: 'Export' }).hover();
    };

    // 1. Export JSON
    await openFlowchartExportMenu();
    const [jsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: /\.json/i }).click(),
    ]);
    expect(jsonDownload.suggestedFilename()).toMatch(/\.json$/i);
    const jsonText = await readDownloadText(jsonDownload);
    const parsedJson = JSON.parse(jsonText) as Record<string, unknown>;
    expect(parsedJson.schemaVersion).toBe('1.0.0');
    expect(parsedJson.diagramType).toBe('flowchart');
    expect(Array.isArray(parsedJson.simulationSteps)).toBe(true);

    // 2. Export Markdown
    await openFlowchartExportMenu();
    const [mdDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: /\.md/i }).click(),
    ]);
    expect(mdDownload.suggestedFilename()).toMatch(/\.md$/i);
    const mdText = await readDownloadText(mdDownload);
    expect(mdText).toContain('```mermaid');
    expect(mdText).toContain('Simulation Flow');
    expect(mdText).toContain('Export verification step');

    // 3. Export SVG — verify Obsidian safety (zero <script>, zero inline on* events)
    await openFlowchartExportMenu();
    const [svgDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: /\.svg/i }).click(),
    ]);
    expect(svgDownload.suggestedFilename()).toMatch(/\.svg$/i);
    const svgText = await readDownloadText(svgDownload);
    expect(svgText).toContain('<svg');
    expect(svgText).not.toMatch(/<script/i);
    expect(svgText).not.toMatch(/\son[a-z]+=/i);
    expect(svgText).not.toMatch(/javascript:/i);
  });

  test('exports multi-diagram Project Package (.json) and Project Summary (.md) from File menu', async ({
    page,
  }) => {
    // Export Project JSON
    await page.getByRole('menuitem', { name: 'File', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Export Project' }).hover();

    const [projJsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: /Project Package.*\.json/i }).click(),
    ]);
    expect(projJsonDownload.suggestedFilename()).toMatch(/\.json$/i);
    const projJson = JSON.parse(
      await readDownloadText(projJsonDownload),
    ) as Record<string, unknown>;
    expect(projJson.schemaVersion).toBe('1.0.0');
    expect(Array.isArray(projJson.diagrams)).toBe(true);

    // Export Project Markdown
    await page.getByRole('menuitem', { name: 'File', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Export Project' }).hover();

    const [projMdDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: /Project Summary.*\.md/i }).click(),
    ]);
    expect(projMdDownload.suggestedFilename()).toMatch(/\.md$/i);
    const projMdText = await readDownloadText(projMdDownload);
    expect(projMdText).toContain('# Project:');
    expect(projMdText).toContain('Export verification step');
  });
});
