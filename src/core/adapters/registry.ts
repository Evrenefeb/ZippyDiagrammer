import type { DiagramAdapter, DiagramAdapterRegistry } from '@/core/contracts';
import type { DiagramType } from '@/core/schema';
import { classDiagramAdapter } from './classDiagram';
import { flowchartAdapter } from './flowchart';
import { sequenceAdapter } from './sequence';

/**
 * Pluggable registry managing `DiagramAdapter` implementations (`M1.3`).
 */
export class DefaultDiagramAdapterRegistry implements DiagramAdapterRegistry {
  private readonly adapters = new Map<DiagramType, DiagramAdapter>();

  public constructor(initialAdapters: readonly DiagramAdapter[] = []) {
    for (const adapter of initialAdapters) {
      this.register(adapter);
    }
  }

  public register(adapter: DiagramAdapter): void {
    this.adapters.set(adapter.type, adapter);
  }

  public get(type: DiagramType): DiagramAdapter | undefined {
    return this.adapters.get(type);
  }

  public detect(mermaidSource: string): DiagramAdapter | undefined {
    for (const adapter of this.adapters.values()) {
      if (adapter.detect(mermaidSource)) {
        return adapter;
      }
    }
    return undefined;
  }

  public list(): readonly DiagramAdapter[] {
    return Array.from(this.adapters.values());
  }
}

export function createDefaultAdapterRegistry(): DiagramAdapterRegistry {
  return new DefaultDiagramAdapterRegistry([
    flowchartAdapter,
    sequenceAdapter,
    classDiagramAdapter,
  ]);
}

/**
 * Pre-populated MVP adapter registry containing `FlowchartAdapter` and `SequenceAdapter`.
 */
export const defaultAdapterRegistry: DiagramAdapterRegistry = createDefaultAdapterRegistry();
