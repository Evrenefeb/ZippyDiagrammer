import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands';
import { bracketMatching } from '@codemirror/language';
import {
  Annotation,
  Compartment,
  RangeSetBuilder,
  type Extension,
} from '@codemirror/state';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';

export type EditorThemeMode = 'dark' | 'light';

/**
 * Marks transactions triggered by external store synchronization (`'canvas'`,
 * `'system'`, Undo/Redo, diagram switch, or metadata visibility toggles) so
 * the editor update listener never echoes them back as `'code'` mutations (`R-02`).
 */
export const externalSyncAnnotation = Annotation.define<boolean>();

const META_SINGLE_REGEX = /^\s*%%\s*@zd-meta\b/i;
const META_BLOCK_START_REGEX = /^\s*%%\s*@zd-meta-start\b/i;
const META_BLOCK_END_REGEX = /^\s*%%\s*@zd-meta-end\b/i;
const HEADER_LINE_REGEX = /^(\s*)(flowchart|graph|sequenceDiagram)\b(?:\s+(TD|TB|BT|RL|LR)\b)?/;
const INLINE_TOKEN_REGEX =
  /"(?:\\.|[^"\\])*"|%%.*$|<<-->>|<<->>|-\.->|<-->|<==>|==>|-->|---|-->>|->>|--x|-x|--\)|-\)|->|\b(?:participant|actor|subgraph|end|alt|else|opt|loop|rect|note|as|activate|deactivate|par|and|critical|break|direction|classDef|class|style|click)\b|\b(?:TD|TB|BT|RL|LR)\b/gi;

const ARROW_TOKENS = new Set([
  '<<-->>',
  '<<->>',
  '-.->',
  '<-->',
  '<==>',
  '==>',
  '-->',
  '---',
  '-->>',
  '->>',
  '--x',
  '-x',
  '--)',
  '-)',
  '->',
]);

const DIRECTION_TOKENS = new Set(['TD', 'TB', 'BT', 'RL', 'LR']);

const KEYWORD_TOKENS = new Set([
  'participant',
  'actor',
  'subgraph',
  'end',
  'alt',
  'else',
  'opt',
  'loop',
  'rect',
  'note',
  'as',
  'activate',
  'deactivate',
  'par',
  'and',
  'critical',
  'break',
  'direction',
  'classdef',
  'class',
  'style',
  'click',
]);

const headerDecoration = Decoration.mark({ class: 'zd-cm-header' });
const directionDecoration = Decoration.mark({ class: 'zd-cm-direction' });
const keywordDecoration = Decoration.mark({ class: 'zd-cm-keyword' });
const arrowDecoration = Decoration.mark({ class: 'zd-cm-arrow' });
const stringDecoration = Decoration.mark({ class: 'zd-cm-string' });
const commentDecoration = Decoration.mark({ class: 'zd-cm-comment' });
const metaCommentDecoration = Decoration.mark({ class: 'zd-cm-meta-comment' });

function isLineInMetaBlock(docLines: number, getLineText: (lineNo: number) => string, targetLineNo: number): boolean {
  let inBlock = false;
  const maxLine = Math.min(docLines, targetLineNo - 1);
  for (let n = 1; n <= maxLine; n += 1) {
    const text = getLineText(n);
    if (inBlock) {
      if (META_BLOCK_END_REGEX.test(text) || !/^\s*%%/.test(text)) {
        inBlock = false;
      }
      continue;
    }
    if (META_BLOCK_START_REGEX.test(text)) {
      inBlock = true;
    }
  }
  return inBlock;
}

function decorateLine(
  builder: RangeSetBuilder<Decoration>,
  from: number,
  text: string,
  inMetaBlock: boolean,
): boolean {
  const trimmedStart = text.search(/\S/);
  if (trimmedStart === -1) {
    return inMetaBlock;
  }

  if (inMetaBlock) {
    if (META_BLOCK_END_REGEX.test(text)) {
      builder.add(from + trimmedStart, from + text.length, metaCommentDecoration);
      return false;
    }
    if (/^\s*%%/.test(text)) {
      builder.add(from + trimmedStart, from + text.length, metaCommentDecoration);
      return true;
    }
  }

  if (META_BLOCK_START_REGEX.test(text)) {
    builder.add(from + trimmedStart, from + text.length, metaCommentDecoration);
    return true;
  }

  if (META_SINGLE_REGEX.test(text)) {
    builder.add(from + trimmedStart, from + text.length, metaCommentDecoration);
    return false;
  }

  if (/^\s*%%/.test(text)) {
    builder.add(from + trimmedStart, from + text.length, commentDecoration);
    return false;
  }

  let scanStart = 0;
  const headerMatch = HEADER_LINE_REGEX.exec(text);
  if (headerMatch) {
    const leadingLen = (headerMatch[1] ?? '').length;
    const keyword = headerMatch[2] ?? '';
    const direction = headerMatch[3];
    const headerStart = from + leadingLen;
    const headerEnd = headerStart + keyword.length;
    builder.add(headerStart, headerEnd, headerDecoration);
    scanStart = leadingLen + keyword.length;

    if (direction) {
      const dirRelative = headerMatch[0].length - direction.length;
      builder.add(
        from + dirRelative,
        from + dirRelative + direction.length,
        directionDecoration,
      );
      scanStart = headerMatch[0].length;
    }
  }

  INLINE_TOKEN_REGEX.lastIndex = scanStart;
  let match: RegExpExecArray | null = INLINE_TOKEN_REGEX.exec(text);
  while (match !== null) {
    const token = match[0];
    const tokenStart = from + match.index;
    const tokenEnd = tokenStart + token.length;

    if (token.startsWith('"')) {
      builder.add(tokenStart, tokenEnd, stringDecoration);
    } else if (token.startsWith('%%')) {
      builder.add(
        tokenStart,
        tokenEnd,
        /^%%\s*@zd-meta\b/i.test(token)
          ? metaCommentDecoration
          : commentDecoration,
      );
    } else if (ARROW_TOKENS.has(token)) {
      builder.add(tokenStart, tokenEnd, arrowDecoration);
    } else if (DIRECTION_TOKENS.has(token)) {
      builder.add(tokenStart, tokenEnd, directionDecoration);
    } else if (KEYWORD_TOKENS.has(token.toLowerCase())) {
      builder.add(tokenStart, tokenEnd, keywordDecoration);
    }

    match = INLINE_TOKEN_REGEX.exec(text);
  }

  return false;
}

function buildMermaidDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const { doc } = view.state;
  let lastLineNo = 0;
  let inMetaBlock = false;

  for (const range of view.visibleRanges) {
    const startLine = doc.lineAt(range.from);
    const endLine = doc.lineAt(range.to);

    if (startLine.number > lastLineNo + 1) {
      inMetaBlock = isLineInMetaBlock(
        doc.lines,
        (lineNo) => doc.line(lineNo).text,
        startLine.number,
      );
    }

    for (let lineNo = Math.max(startLine.number, lastLineNo + 1); lineNo <= endLine.number; lineNo += 1) {
      const line = doc.line(lineNo);
      inMetaBlock = decorateLine(builder, line.from, line.text, inMetaBlock);
      lastLineNo = lineNo;
    }
  }

  return builder.finish();
}

const mermaidHighlightPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildMermaidDecorations(view);
    }

    update(update: ViewUpdate): void {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildMermaidDecorations(update.view);
      }
    }
  },
  {
    decorations: (plugin) => plugin.decorations,
  },
);

const baseEditorTheme = EditorView.theme({
  '&': {
    height: '100%',
    fontSize: '13px',
    fontFamily:
      "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  },
  '.cm-scroller': {
    overflow: 'auto',
    lineHeight: '1.6',
  },
  '.cm-content': {
    padding: '12px 0',
  },
  '.cm-line': {
    padding: '0 14px',
  },
  '.cm-gutters': {
    borderRight: '1px solid transparent',
    fontSize: '11.5px',
    userSelect: 'none',
  },
  '.cm-activeLineGutter': {
    fontWeight: '600',
  },
  '&.cm-focused': {
    outline: 'none',
  },
  '.zd-cm-header': {
    fontWeight: '700',
  },
  '.zd-cm-direction': {
    fontWeight: '600',
  },
  '.zd-cm-keyword': {
    fontWeight: '600',
  },
  '.zd-cm-arrow': {
    fontWeight: '600',
  },
  '.zd-cm-comment': {
    fontStyle: 'italic',
  },
  '.zd-cm-meta-comment': {
    fontStyle: 'italic',
    fontSize: '12px',
  },
});

const darkThemeOverrides = EditorView.theme(
  {
    '&': {
      backgroundColor: '#0b1120',
      color: '#e2e8f0',
    },
    '.cm-gutters': {
      backgroundColor: '#0f172a',
      color: '#475569',
      borderRightColor: 'rgba(148, 163, 184, 0.14)',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(30, 41, 59, 0.55)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(30, 41, 59, 0.7)',
      color: '#94a3b8',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#22d3ee',
    },
    '&.cm-focused .cm-selectionBackground, ::selection': {
      backgroundColor: 'rgba(34, 211, 238, 0.22)',
    },
    '.zd-cm-header': {
      color: '#38bdf8',
    },
    '.zd-cm-direction': {
      color: '#c084fc',
    },
    '.zd-cm-keyword': {
      color: '#818cf8',
    },
    '.zd-cm-arrow': {
      color: '#22d3ee',
    },
    '.zd-cm-string': {
      color: '#34d399',
    },
    '.zd-cm-comment': {
      color: '#64748b',
    },
    '.zd-cm-meta-comment': {
      color: '#60a5fa',
      opacity: '0.72',
    },
  },
  { dark: true },
);

const lightThemeExtension = EditorView.theme(
  {
    '&': {
      backgroundColor: '#ffffff',
      color: '#0f172a',
    },
    '.cm-gutters': {
      backgroundColor: '#f8fafc',
      color: '#94a3b8',
      borderRightColor: '#e2e8f0',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(37, 99, 235, 0.045)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(37, 99, 235, 0.08)',
      color: '#334155',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#2563eb',
    },
    '&.cm-focused .cm-selectionBackground, ::selection': {
      backgroundColor: 'rgba(37, 99, 235, 0.16)',
    },
    '.cm-placeholder': {
      color: '#94a3b8',
    },
    '.zd-cm-header': {
      color: '#1d4ed8',
    },
    '.zd-cm-direction': {
      color: '#7c3aed',
    },
    '.zd-cm-keyword': {
      color: '#4f46e5',
    },
    '.zd-cm-arrow': {
      color: '#0284c7',
    },
    '.zd-cm-string': {
      color: '#047857',
    },
    '.zd-cm-comment': {
      color: '#64748b',
    },
    '.zd-cm-meta-comment': {
      color: '#64748b',
      opacity: '0.72',
    },
  },
  { dark: false },
);

/**
 * Resolves the default editor appearance based on the active Zippy theme ID.
 */
export function resolveDefaultEditorTheme(activeThemeId: string): EditorThemeMode {
  return activeThemeId === 'dark-neon' ? 'dark' : 'light';
}

/**
 * Returns the CodeMirror theme extension for dark or light mode.
 */
export function getEditorThemeExtension(mode: EditorThemeMode): Extension {
  return mode === 'dark' ? [oneDark, darkThemeOverrides] : lightThemeExtension;
}

export interface MermaidExtensionOptions {
  readonly themeCompartment: Compartment;
  readonly themeMode: EditorThemeMode;
  readonly onUpdate: (update: ViewUpdate) => void;
  readonly placeholderText?: string;
}

/**
 * Builds the lightweight CodeMirror 6 extension bundle for Mermaid editing.
 */
export function createMermaidExtensions(
  options: MermaidExtensionOptions,
): Extension[] {
  const extensions: Extension[] = [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightActiveLine(),
    history(),
    bracketMatching(),
    keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
    mermaidHighlightPlugin,
    baseEditorTheme,
    options.themeCompartment.of(getEditorThemeExtension(options.themeMode)),
    EditorView.updateListener.of(options.onUpdate),
    EditorView.lineWrapping,
  ];

  if (options.placeholderText) {
    extensions.push(placeholder(options.placeholderText));
  }

  return extensions;
}
