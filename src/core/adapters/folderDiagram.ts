import {
  addChildNode,
  deleteTreeNode,
  flattenFolderNodes,
  parseFolderAscii,
  renameTreeNode,
  serializeFolderAscii,
} from '@/components/folderDiagram/folderModel';
import type {
  CanvasMutation,
  DiagramAdapter,
  DiagramElement,
  ParsedDiagram,
  Result,
  SyntaxErrorInfo,
} from '@/core/contracts';
import type { ZippyMetadata } from '@/core/schema';
import {
  extractMetadata,
  injectMetadata,
  stripMetadataComments,
} from './metadata';

export const DEFAULT_FOLDER_TEMPLATE = `my-project/
├── src/
│   ├── components/
│   │   ├── App.tsx
│   │   └── Header.tsx
│   ├── utils/
│   │   └── helpers.ts
│   └── index.ts
├── package.json
└── README.md
`;

export class FolderDiagramAdapter implements DiagramAdapter {
  public readonly type = 'folder' as const;
  public readonly displayName = 'Folder Structure';
  public readonly defaultTemplate = DEFAULT_FOLDER_TEMPLATE;

  public detect(mermaidSource: string): boolean {
    const clean = stripMetadataComments(mermaidSource).trim();
    if (!clean) {
      return false;
    }
    if (
      /^(?:flowchart|graph|sequenceDiagram|classDiagram|erDiagram)\b/i.test(
        clean,
      )
    ) {
      return false;
    }
    return /[├└│]/.test(clean) || /^[^\s]+\/\s*$/m.test(clean);
  }

  public parse(mermaidSource: string): Result<ParsedDiagram, SyntaxErrorInfo> {
    const cleanSource = stripMetadataComments(mermaidSource);
    const model = parseFolderAscii(cleanSource);
    const flat = flattenFolderNodes(model.roots);

    const elements: DiagramElement[] = flat.map((node) => ({
      zdId: node.zdId,
      kind: 'node',
      label: node.name,
      mermaidId: node.id,
    }));

    return {
      ok: true,
      value: {
        diagramType: 'folder',
        elements,
        metadata: extractMetadata(mermaidSource),
        cleanSource,
        rawSource: mermaidSource,
      },
    };
  }

  public annotateSvg(): ReadonlyMap<string, SVGElement> {
    return new Map();
  }

  public applyMutation(
    mermaidSource: string,
    mutation: CanvasMutation,
  ): Result<string, SyntaxErrorInfo> {
    const clean = stripMetadataComments(mermaidSource);
    const model = parseFolderAscii(clean);

    if (mutation.type === 'add-connected-node') {
      const next = addChildNode(
        model,
        mutation.fromZdId,
        'file',
        mutation.label || 'new-file.ts',
      );
      return {
        ok: true,
        value: serializeFolderAscii(next, undefined, mermaidSource),
      };
    }

    if (mutation.type === 'update-label') {
      const next = renameTreeNode(model, mutation.zdId, mutation.label);
      return {
        ok: true,
        value: serializeFolderAscii(next, undefined, mermaidSource),
      };
    }

    if (mutation.type === 'delete-element') {
      const next = deleteTreeNode(model, mutation.zdId);
      return {
        ok: true,
        value: serializeFolderAscii(next, undefined, mermaidSource),
      };
    }

    return { ok: true, value: mermaidSource };
  }

  public extractMetadata(mermaidSource: string): ZippyMetadata {
    return extractMetadata(mermaidSource);
  }

  public injectMetadata(mermaidSource: string, metadata: ZippyMetadata): string {
    return injectMetadata(mermaidSource, metadata);
  }

  public stripMetadataComments(mermaidSource: string): string {
    return stripMetadataComments(mermaidSource);
  }
}

export const folderDiagramAdapter = new FolderDiagramAdapter();
