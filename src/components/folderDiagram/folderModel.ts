/**
 * Bidirectional AST model, ASCII tree parser/serializer, drag-and-drop tree
 * mutations, and browser folder-upload builder for the UtilityCove-inspired
 * Folder Structure Diagram (`Step 4.4`).
 */

export type FolderNodeKind = 'folder' | 'file';

export interface FolderTreeNode {
  readonly id: string;
  readonly zdId: string;
  readonly name: string;
  readonly kind: FolderNodeKind;
  readonly children: readonly FolderTreeNode[];
}

export interface FolderDocumentModel {
  readonly roots: readonly FolderTreeNode[];
}

export type FolderDropPosition = 'before' | 'after' | 'inside';

export const DEFAULT_IGNORED_FOLDER_NAMES = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.cache',
  'coverage',
  '.turbo',
  '.venv',
  '__pycache__',
]);

const META_COMMENT_RE = /^\s*%%\s*@zd-meta\b/;

export function makeFolderZdId(pathSegments: readonly string[]): string {
  return `folder:node:${pathSegments.join('/')}`;
}

function assignDeterministicIds(
  nodes: readonly FolderTreeNode[],
  parentPath: readonly string[] = [],
): FolderTreeNode[] {
  const siblingCounts = new Map<string, number>();

  return nodes.map((node) => {
    const cleanName = node.name.trim() || (node.kind === 'folder' ? 'folder' : 'file.txt');
    const seen = siblingCounts.get(cleanName) ?? 0;
    siblingCounts.set(cleanName, seen + 1);
    const segment = seen === 0 ? cleanName : `${cleanName}#${seen}`;
    const path = [...parentPath, segment];
    const zdId = makeFolderZdId(path);
    return {
      id: zdId,
      zdId,
      name: cleanName,
      kind: node.kind,
      children:
        node.kind === 'folder'
          ? assignDeterministicIds(node.children, path)
          : [],
    };
  });
}

interface ParsedAsciiLine {
  readonly depth: number;
  readonly name: string;
  readonly explicitFolder: boolean;
}

/**
 * Parses a single ASCII tree line (supporting `├──`, `└──`, `│`, `|--`, `+--`,
 * or plain 2/4-space indentation) into `{ depth, name, explicitFolder }`.
 */
function parseAsciiLine(rawLine: string): ParsedAsciiLine | null {
  const expanded = rawLine.replace(/\t/g, '    ').replace(/\r$/, '');
  if (!expanded.trim()) {
    return null;
  }

  // Strip box-drawing branch prefix (`├── `, `└── `, `|-- `, `+-- `, `\-- `)
  const branchMatch = expanded.match(/^([│|\s]*)(?:├──|└──|\|--|\+--|\\--)\s*(.+)$/);
  if (branchMatch && branchMatch[2]) {
    const prefix = branchMatch[1] ?? '';
    // Standard ASCII tree uses 4 chars per nesting level (`│   ` or `    `),
    // while compact trees may use 2-3 chars. Using Math.floor(len / 4) + 1 handles standard 4-char trees accurately.
    const depth = Math.floor(prefix.length / 4) + 1;
    const rawName = branchMatch[2].trim();
    const explicitFolder = rawName.endsWith('/');
    const name = explicitFolder ? rawName.slice(0, -1).trim() : rawName;
    if (!name) {
      return null;
    }
    return { depth, name, explicitFolder };
  }

  // Plain indented line (or root line at depth 0)
  const indentMatch = expanded.match(/^(\s*)(.+)$/);
  if (!indentMatch || !indentMatch[2]) {
    return null;
  }
  const leadingSpaces = (indentMatch[1] ?? '').length;
  const depth = leadingSpaces === 0 ? 0 : Math.max(1, Math.round(leadingSpaces / 2));
  const rawName = indentMatch[2].trim();
  const explicitFolder = rawName.endsWith('/');
  const name = explicitFolder ? rawName.slice(0, -1).trim() : rawName;
  if (!name) {
    return null;
  }
  return { depth, name, explicitFolder };
}

/**
 * Parses an ASCII folder tree string into a deterministic `FolderDocumentModel`.
 */
export function parseFolderAscii(source: string): FolderDocumentModel {
  const lines = source.replace(/\r\n/g, '\n').split('\n');

  interface MutableNode {
    name: string;
    kind: FolderNodeKind;
    explicitFolder: boolean;
    children: MutableNode[];
  }

  const roots: MutableNode[] = [];
  const stack: Array<{ depth: number; node: MutableNode }> = [];

  for (const rawLine of lines) {
    if (META_COMMENT_RE.test(rawLine)) {
      continue;
    }
    const parsed = parseAsciiLine(rawLine);
    if (!parsed) {
      continue;
    }

    const node: MutableNode = {
      name: parsed.name,
      kind: parsed.explicitFolder ? 'folder' : 'file',
      explicitFolder: parsed.explicitFolder,
      children: [],
    };

    while (stack.length > 0 && stack[stack.length - 1]!.depth >= parsed.depth) {
      stack.pop();
    }

    const parentEntry = stack[stack.length - 1];
    if (parentEntry) {
      parentEntry.node.kind = 'folder';
      parentEntry.node.children.push(node);
    } else {
      // Top-level entries default to folders unless they look like files with extensions
      if (!parsed.explicitFolder && !/\.[A-Za-z0-9]+$/.test(parsed.name)) {
        node.kind = 'folder';
      }
      roots.push(node);
    }

    stack.push({ depth: parsed.depth, node });
  }

  const toReadonly = (nodes: MutableNode[]): FolderTreeNode[] =>
    nodes.map((n) => ({
      id: '',
      zdId: '',
      name: n.name,
      kind: n.children.length > 0 ? 'folder' : n.kind,
      children: toReadonly(n.children),
    }));

  return {
    roots: assignDeterministicIds(toReadonly(roots)),
  };
}

export interface SerializeFolderAsciiOptions {
  readonly trailingSlashOnFolders?: boolean;
}

/**
 * Serializes a `FolderDocumentModel` into a clean Unicode ASCII tree
 * (`├──`, `└──`, `│`) suitable for READMEs, Markdown, and live bidirectional editing.
 */
export function serializeFolderAscii(
  model: FolderDocumentModel,
  options: SerializeFolderAsciiOptions = {},
  previousRawSource?: string,
): string {
  const trailingSlash = options.trailingSlashOnFolders ?? true;
  const lines: string[] = [];

  const renderChildren = (
    children: readonly FolderTreeNode[],
    prefix: string,
  ): void => {
    children.forEach((child, idx) => {
      const isLast = idx === children.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      const suffix =
        child.kind === 'folder' && trailingSlash ? '/' : '';
      lines.push(`${prefix}${connector}${child.name}${suffix}`);

      if (child.kind === 'folder' && child.children.length > 0) {
        const nextPrefix = `${prefix}${isLast ? '    ' : '│   '}`;
        renderChildren(child.children, nextPrefix);
      }
    });
  };

  model.roots.forEach((root, idx) => {
    if (idx > 0) {
      lines.push('');
    }
    const suffix = root.kind === 'folder' && trailingSlash ? '/' : '';
    lines.push(`${root.name}${suffix}`);
    if (root.kind === 'folder' && root.children.length > 0) {
      renderChildren(root.children, '');
    }
  });

  if (previousRawSource) {
    const metaLines = previousRawSource
      .replace(/\r\n/g, '\n')
      .split('\n')
      .filter((line) => META_COMMENT_RE.test(line));
    if (metaLines.length > 0) {
      lines.push(...metaLines);
    }
  }

  return `${lines.join('\n')}\n`;
}

export function addRootFolder(
  model: FolderDocumentModel,
  name = 'new-folder',
): FolderDocumentModel {
  const existingNames = new Set(model.roots.map((r) => r.name));
  let candidate = name;
  let idx = 1;
  while (existingNames.has(candidate)) {
    candidate = `${name}-${idx}`;
    idx += 1;
  }
  const nextRoots: FolderTreeNode[] = [
    ...model.roots,
    {
      id: '',
      zdId: '',
      name: candidate,
      kind: 'folder',
      children: [],
    },
  ];
  return { roots: assignDeterministicIds(nextRoots) };
}

export function addChildNode(
  model: FolderDocumentModel,
  parentId: string,
  kind: FolderNodeKind,
  defaultName?: string,
): FolderDocumentModel {
  const baseName = defaultName ?? (kind === 'folder' ? 'new-folder' : 'new-file.ts');

  const visit = (nodes: readonly FolderTreeNode[]): FolderTreeNode[] =>
    nodes.map((node) => {
      if (node.id === parentId) {
        const existing = new Set(node.children.map((c) => c.name));
        let candidate = baseName;
        let idx = 1;
        while (existing.has(candidate)) {
          if (kind === 'file' && baseName.includes('.')) {
            const dot = baseName.lastIndexOf('.');
            candidate = `${baseName.slice(0, dot)}-${idx}${baseName.slice(dot)}`;
          } else {
            candidate = `${baseName}-${idx}`;
          }
          idx += 1;
        }
        return {
          ...node,
          kind: 'folder',
          children: [
            ...node.children,
            {
              id: '',
              zdId: '',
              name: candidate,
              kind,
              children: [],
            },
          ],
        };
      }
      if (node.children.length > 0) {
        return { ...node, children: visit(node.children) };
      }
      return node;
    });

  return { roots: assignDeterministicIds(visit(model.roots)) };
}

export function renameTreeNode(
  model: FolderDocumentModel,
  nodeId: string,
  nextName: string,
): FolderDocumentModel {
  const cleaned = nextName.replace(/[\\/]+/g, '').trim();
  if (!cleaned) {
    return model;
  }
  const visit = (nodes: readonly FolderTreeNode[]): FolderTreeNode[] =>
    nodes.map((node) => {
      if (node.id === nodeId) {
        return { ...node, name: cleaned };
      }
      if (node.children.length > 0) {
        return { ...node, children: visit(node.children) };
      }
      return node;
    });

  return { roots: assignDeterministicIds(visit(model.roots)) };
}

export function deleteTreeNode(
  model: FolderDocumentModel,
  nodeId: string,
): FolderDocumentModel {
  const visit = (nodes: readonly FolderTreeNode[]): FolderTreeNode[] =>
    nodes
      .filter((n) => n.id !== nodeId)
      .map((n) =>
        n.children.length > 0 ? { ...n, children: visit(n.children) } : n,
      );

  return { roots: assignDeterministicIds(visit(model.roots)) };
}

function containsNodeId(node: FolderTreeNode, targetId: string): boolean {
  if (node.id === targetId) {
    return true;
  }
  return node.children.some((child) => containsNodeId(child, targetId));
}

function findAndRemoveNode(
  nodes: readonly FolderTreeNode[],
  nodeId: string,
): { removed: FolderTreeNode | null; remaining: FolderTreeNode[] } {
  let removed: FolderTreeNode | null = null;
  const remaining: FolderTreeNode[] = [];

  for (const node of nodes) {
    if (node.id === nodeId) {
      removed = node;
      continue;
    }
    if (node.children.length > 0) {
      const sub = findAndRemoveNode(node.children, nodeId);
      if (sub.removed) {
        removed = sub.removed;
        remaining.push({ ...node, children: sub.remaining });
        continue;
      }
    }
    remaining.push(node);
  }

  return { removed, remaining };
}

/**
 * Moves `sourceId` relative to `targetId` (`'before' | 'after' | 'inside'`).
 * Safely prevents dropping a folder inside itself or its descendants.
 */
export function moveTreeNode(
  model: FolderDocumentModel,
  sourceId: string,
  targetId: string,
  position: FolderDropPosition,
): FolderDocumentModel {
  if (sourceId === targetId) {
    return model;
  }

  const { removed, remaining } = findAndRemoveNode(model.roots, sourceId);
  if (!removed) {
    return model;
  }
  if (containsNodeId(removed, targetId)) {
    return model;
  }

  const insertInto = (nodes: readonly FolderTreeNode[]): FolderTreeNode[] => {
    const out: FolderTreeNode[] = [];
    for (const node of nodes) {
      if (node.id === targetId) {
        if (position === 'before') {
          out.push(removed, node);
        } else if (position === 'after') {
          out.push(node, removed);
        } else {
          // inside
          if (node.kind === 'folder') {
            out.push({ ...node, children: [...node.children, removed] });
          } else {
            out.push(node, removed);
          }
        }
        continue;
      }
      if (node.children.length > 0) {
        out.push({ ...node, children: insertInto(node.children) });
      } else {
        out.push(node);
      }
    }
    return out;
  };

  return { roots: assignDeterministicIds(insertInto(remaining)) };
}

/**
 * Builds a `FolderDocumentModel` from browser `FileList` (via `<input webkitdirectory>`),
 * optionally skipping heavy build/dependency folders (`node_modules`, `.git`, `dist`, etc.).
 */
export function buildFolderModelFromFileList(
  files: FileList | readonly File[],
  ignoreHeavyFolders = true,
): FolderDocumentModel {
  interface MutableDir {
    name: string;
    kind: FolderNodeKind;
    childrenMap: Map<string, MutableDir>;
  }

  const rootMap = new Map<string, MutableDir>();

  const list = Array.from(files);
  for (const file of list) {
    const relPath =
      (file as File & { readonly webkitRelativePath?: string })
        .webkitRelativePath || file.name;
    const segments = relPath
      .replace(/\\/g, '/')
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);

    if (segments.length === 0) {
      continue;
    }

    if (
      ignoreHeavyFolders &&
      segments.some((seg) => DEFAULT_IGNORED_FOLDER_NAMES.has(seg))
    ) {
      continue;
    }

    let currentMap = rootMap;
    segments.forEach((seg, idx) => {
      const isFile = idx === segments.length - 1;
      let existing = currentMap.get(seg);
      if (!existing) {
        existing = {
          name: seg,
          kind: isFile ? 'file' : 'folder',
          childrenMap: new Map(),
        };
        currentMap.set(seg, existing);
      } else if (!isFile) {
        existing.kind = 'folder';
      }
      currentMap = existing.childrenMap;
    });
  }

  const sortAndConvert = (map: Map<string, MutableDir>): FolderTreeNode[] => {
    const entries = Array.from(map.values()).sort((a, b) => {
      if (a.kind !== b.kind) {
        return a.kind === 'folder' ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });
    return entries.map((e) => ({
      id: '',
      zdId: '',
      name: e.name,
      kind: e.kind,
      children: sortAndConvert(e.childrenMap),
    }));
  };

  return {
    roots: assignDeterministicIds(sortAndConvert(rootMap)),
  };
}

export function flattenFolderNodes(
  nodes: readonly FolderTreeNode[],
): FolderTreeNode[] {
  const result: FolderTreeNode[] = [];
  const walk = (list: readonly FolderTreeNode[]) => {
    for (const n of list) {
      result.push(n);
      if (n.children.length > 0) {
        walk(n.children);
      }
    }
  };
  walk(nodes);
  return result;
}
