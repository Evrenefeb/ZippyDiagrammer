import mermaid from 'mermaid';
import { defaultAdapterRegistry } from '@/core/adapters';
import {
  DATA_ZD_ID_ATTR,
  DATA_ZD_KIND_ATTR,
  type ParsedDiagram,
  type SyntaxErrorInfo,
} from '@/core/contracts';
import type { DiagramType } from '@/core/schema';

export type RenderMermaidResult =
  | {
      readonly ok: true;
      readonly svgMarkup: string;
      readonly parsed: ParsedDiagram;
      readonly matchedCount: number;
    }
  | {
      readonly ok: false;
      readonly error: SyntaxErrorInfo;
    };

let isMermaidInitialized = false;

/**
 * Configures Mermaid exactly once with strict security and suppressed DOM error dumps.
 */
export function ensureMermaidInitialized(): void {
  if (isMermaidInitialized) {
    return;
  }
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    suppressErrorRendering: true,
    theme: 'base',
  });
  isMermaidInitialized = true;
}

/**
 * Removes any temporary container elements Mermaid may leave attached to `document.body`.
 */
export function cleanupTempMermaidElements(renderId: string): void {
  if (typeof document === 'undefined') {
    return;
  }
  const candidates = [`d${renderId}`, renderId];
  for (const id of candidates) {
    const el = document.getElementById(id);
    if (el && el.parentNode) {
      el.parentNode.removeChild(el);
    }
  }
}

/**
 * Extracts an approximate 1-based line number from a Mermaid error message when available.
 */
function extractLineNumber(message: string): number | undefined {
  const match = message.match(/\bline\s+(\d+)\b/i);
  if (!match?.[1]) {
    return undefined;
  }
  const parsedLine = Number.parseInt(match[1], 10);
  if (!Number.isFinite(parsedLine) || parsedLine < 1) {
    return undefined;
  }
  return parsedLine;
}

/**
 * Defense-in-depth sanitizer removing any `<script>` nodes and inline `on*` event attributes
 * from an SVG element tree (`R-03`, `R-04`).
 */
export function sanitizeSvgElement(svgEl: SVGSVGElement): void {
  const scripts = svgEl.querySelectorAll('script');
  for (const script of Array.from(scripts)) {
    script.remove();
  }

  const allElements: Element[] = [svgEl, ...Array.from(svgEl.querySelectorAll('*'))];
  for (const el of allElements) {
    const attrNames = Array.from(el.attributes).map((attr) => attr.name);
    for (const name of attrNames) {
      const lower = name.toLowerCase();
      if (lower.startsWith('on')) {
        el.removeAttribute(name);
      } else if (
        (lower === 'href' || lower === 'xlink:href') &&
        /^\s*javascript:/i.test(el.getAttribute(name) ?? '')
      ) {
        el.removeAttribute(name);
      }
    }
  }
}

function applyResponsiveSvgStyles(svgEl: SVGSVGElement): void {
  const existingStyle = svgEl.getAttribute('style') ?? '';
  const cleanedStyle = existingStyle
    .replace(/max-width\s*:[^;]+;?/gi, '')
    .trim();
  const nextStyle = cleanedStyle.length > 0
    ? `${cleanedStyle}; display: block; max-width: none;`
    : 'display: block; max-width: none;';

  svgEl.setAttribute('style', nextStyle);
  if (!svgEl.getAttribute('role')) {
    svgEl.setAttribute('role', 'img');
  }
}

/**
 * Parses Mermaid source via the registered `DiagramAdapter`, renders SVG with Mermaid,
 * sanitizes it, and stamps deterministic `data-zd-id` / `data-zd-kind` attributes (`R-01`).
 */
export async function renderMermaidWithAnnotations(
  mermaidSource: string,
  diagramType: DiagramType,
  renderSeq: number,
): Promise<RenderMermaidResult> {
  ensureMermaidInitialized();

  const adapter =
    defaultAdapterRegistry.detect(mermaidSource) ??
    defaultAdapterRegistry.get(diagramType);

  if (!adapter) {
    return {
      ok: false,
      error: {
        message: `Bu diyagram türü için adaptör bulunamadı: "${diagramType}".`,
      },
    };
  }

  const parseResult = adapter.parse(mermaidSource);
  if (!parseResult.ok) {
    return {
      ok: false,
      error: parseResult.error,
    };
  }

  const parsed = parseResult.value;
  const sourceToRender =
    parsed.cleanSource.trim().length > 0
      ? parsed.cleanSource
      : adapter.stripMetadataComments(mermaidSource);

  const renderId = `zd-mermaid-${renderSeq}`;
  let renderedSvg: string;

  try {
    const output = await mermaid.render(renderId, sourceToRender);
    renderedSvg = output.svg;
  } catch (error: unknown) {
    cleanupTempMermaidElements(renderId);
    const rawMessage =
      error instanceof Error ? error.message : String(error ?? 'Mermaid render error');
    const line = extractLineNumber(rawMessage);
    return {
      ok: false,
      error: {
        message: rawMessage.split('\n')[0]?.trim() || 'Mermaid sözdizimi hatası.',
        ...(line !== undefined ? { line } : {}),
        rawError: rawMessage,
      },
    };
  } finally {
    cleanupTempMermaidElements(renderId);
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(renderedSvg, 'image/svg+xml');
  const parseErrorNode = doc.querySelector('parsererror');
  const svgCandidate = doc.documentElement;

  if (
    parseErrorNode ||
    !svgCandidate ||
    svgCandidate.tagName.toLowerCase() !== 'svg'
  ) {
    return {
      ok: false,
      error: {
        message: 'Render edilen SVG çıktısı ayrıştırılamadı.',
        rawError: parseErrorNode?.textContent ?? undefined,
      },
    };
  }

  const svgEl = svgCandidate as unknown as SVGSVGElement;
  sanitizeSvgElement(svgEl);

  const annotatedMap = adapter.annotateSvg(svgEl, parsed);

  // Guarantee attributes remain intact & ensure no script/event leaked after annotation.
  sanitizeSvgElement(svgEl);
  applyResponsiveSvgStyles(svgEl);
  svgEl.setAttribute('data-zd-annotated-count', String(annotatedMap.size));

  // Verify deterministic attribute constants are preserved on the root metadata when present.
  const firstAnnotated = svgEl.querySelector(`[${DATA_ZD_ID_ATTR}]`);
  if (firstAnnotated && !firstAnnotated.getAttribute(DATA_ZD_KIND_ATTR)) {
    firstAnnotated.setAttribute(DATA_ZD_KIND_ATTR, 'node');
  }

  const svgMarkup = new XMLSerializer().serializeToString(svgEl);

  return {
    ok: true,
    svgMarkup,
    parsed,
    matchedCount: annotatedMap.size,
  };
}
