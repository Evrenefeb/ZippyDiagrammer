import {
  parseStateModel,
  type StateNodeItem,
} from '@/components/stateDiagram/stateModel';
import {
  parseFolderAscii,
  type FolderTreeNode,
} from '@/components/folderDiagram/folderModel';
import {
  parseErModel,
  type ErCardinality,
} from '@/components/erDiagram/erModel';
import {
  parseClassModel,
  type ClassRelationKind,
} from '@/components/classDiagram/classModel';
import {
  parseFlowchartModel,
  type FlowchartDirection,
  type FlowchartEdgeItem,
  type FlowchartNodeItem,
  type FlowchartVisualShape,
} from '@/components/flowchart/flowchartModel';
import {
  parseSequenceModel,
  type SequenceFragmentItem,
  type SequenceMessageItem,
  type SequenceNoteItem,
  type SequenceParticipantItem,
  type SequenceTimelineItem,
} from '@/components/sequence/sequenceModel';
import { defaultAdapterRegistry, stripMetadataComments } from '@/core/adapters';
import type { DiagramElement } from '@/core/contracts';
import {
  DiagramDocumentSchema,
  type DiagramDocument,
  type DiagramType,
  type SimulationStep,
} from '@/core/schema';

export type NaiveExportStyle = 'prose' | 'structured';

export interface NaiveLanguageExportOptions {
  /**
   * Output style:
   * - `'prose'`: Pure plain-language paragraphs (`.txt`, no Markdown syntax or bullet markers).
   * - `'structured'`: Hybrid Markdown with a summary paragraph followed by bulleted step-by-step flow (`.md`).
   */
  readonly style?: NaiveExportStyle;
  /**
   * Whether to include natural-language walkthrough highlights when simulation steps exist.
   * Defaults to `true`.
   */
  readonly includeSimulationWalkthrough?: boolean;
}

export interface NaiveNarrativeModel {
  readonly title: string;
  readonly overviewParagraph: string;
  readonly detailParagraphs: readonly string[];
  readonly stepBullets: readonly string[];
  readonly groupBullets: readonly string[];
  readonly walkthroughBullets: readonly string[];
  readonly walkthroughParagraph?: string;
}

export type DiagramNarrator = (
  document: DiagramDocument,
  cleanMermaid: string,
) => NaiveNarrativeModel;

function cleanText(raw: string): string {
  return raw.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function quote(label: string): string {
  return `"${cleanText(label)}"`;
}

function joinNaturalList(items: readonly string[]): string {
  if (items.length === 0) {
    return '';
  }
  if (items.length === 1) {
    return items[0] ?? '';
  }
  if (items.length === 2) {
    return `${items[0]} and ${items[1]}`;
  }
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

function describeDirection(direction: FlowchartDirection): string {
  switch (direction) {
    case 'LR':
      return 'from left to right';
    case 'RL':
      return 'from right to left';
    case 'BT':
      return 'from bottom to top';
    case 'TB':
    case 'TD':
    default:
      return 'from top to bottom';
  }
}

function describeShapeRole(shape: FlowchartVisualShape): string {
  switch (shape) {
    case 'rhombus':
      return 'decision';
    case 'cylinder':
      return 'database';
    case 'parallelogram':
      return 'input/output step';
    case 'subroutine':
      return 'subprocess';
    case 'hexagon':
      return 'preparation step';
    case 'circle':
      return 'connector';
    case 'stadium':
      return 'endpoint';
    case 'rect':
    case 'round':
    default:
      return 'step';
  }
}

function describeNodeWithRole(node: FlowchartNodeItem): string {
  const label = quote(node.label || node.id);
  if (node.shape === 'rhombus') {
    return `the ${label} decision`;
  }
  if (node.shape === 'cylinder') {
    return `the ${label} database`;
  }
  if (node.shape === 'subroutine') {
    return `the ${label} subprocess`;
  }
  if (node.shape === 'parallelogram') {
    return `the ${label} input/output step`;
  }
  return label;
}

function describeEdgeQualifier(edge: FlowchartEdgeItem): string {
  if (edge.lineStyle === 'dotted') {
    return 'via an optional/dotted link';
  }
  if (edge.lineStyle === 'thick') {
    return 'along the primary path';
  }
  return '';
}

function narrateFlowchart(
  document: DiagramDocument,
  cleanMermaid: string,
): NaiveNarrativeModel {
  const title = cleanText(document.title) || 'Untitled Flowchart';
  const model = parseFlowchartModel(cleanMermaid);
  const nodeById = new Map<string, FlowchartNodeItem>();
  for (const node of model.nodes) {
    nodeById.set(node.id, node);
  }

  const visibleEdges = model.edges.filter((e) => e.lineStyle !== 'invisible');
  const outgoing = new Map<string, FlowchartEdgeItem[]>();
  const incomingCount = new Map<string, number>();

  for (const node of model.nodes) {
    outgoing.set(node.id, []);
    incomingCount.set(node.id, 0);
  }

  for (const edge of visibleEdges) {
    outgoing.get(edge.from)?.push(edge);
    incomingCount.set(edge.to, (incomingCount.get(edge.to) ?? 0) + 1);
  }

  if (model.nodes.length === 0) {
    return {
      title,
      overviewParagraph: `This flowchart, titled ${quote(title)}, currently has no steps defined.`,
      detailParagraphs: [],
      stepBullets: [],
      groupBullets: [],
      walkthroughBullets: [],
    };
  }

  const startNodes = model.nodes.filter((n) => (incomingCount.get(n.id) ?? 0) === 0);
  const entryNodes = startNodes.length > 0 ? startNodes : [model.nodes[0]!];
  const endNodes = model.nodes.filter(
    (n) => (outgoing.get(n.id)?.length ?? 0) === 0 && (incomingCount.get(n.id) ?? 0) > 0,
  );
  const isolatedNodes = model.nodes.filter(
    (n) => (outgoing.get(n.id)?.length ?? 0) === 0 && (incomingCount.get(n.id) ?? 0) === 0,
  );

  const overviewParts: string[] = [
    `This flowchart, titled ${quote(title)}, describes a process flowing ${describeDirection(model.direction)} across ${model.nodes.length} ${model.nodes.length === 1 ? 'step' : 'steps'}${visibleEdges.length > 0 ? ` and ${visibleEdges.length} ${visibleEdges.length === 1 ? 'connection' : 'connections'}` : ''}.`,
  ];

  const connectedEntries = entryNodes.filter((n) => (outgoing.get(n.id)?.length ?? 0) > 0);
  if (connectedEntries.length === 1 && connectedEntries[0]) {
    overviewParts.push(`The process begins at ${quote(connectedEntries[0].label)}.`);
  } else if (connectedEntries.length > 1) {
    overviewParts.push(
      `The process has ${connectedEntries.length} entry points: ${joinNaturalList(connectedEntries.map((n) => quote(n.label)))}.`,
    );
  }

  if (endNodes.length === 1 && endNodes[0]) {
    overviewParts.push(`It concludes at ${quote(endNodes[0].label)}.`);
  } else if (endNodes.length > 1) {
    overviewParts.push(
      `It can conclude at ${joinNaturalList(endNodes.map((n) => quote(n.label)))}.`,
    );
  }

  // Traverse in BFS order from entry nodes so the narrative follows natural execution order.
  const visitedOrder: FlowchartNodeItem[] = [];
  const visitedSet = new Set<string>();
  const queue: FlowchartNodeItem[] = [...entryNodes];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || visitedSet.has(current.id)) {
      continue;
    }
    visitedSet.add(current.id);
    visitedOrder.push(current);

    for (const edge of outgoing.get(current.id) ?? []) {
      const target = nodeById.get(edge.to);
      if (target && !visitedSet.has(target.id)) {
        queue.push(target);
      }
    }
  }

  // Append any disconnected cycle nodes not reached from entry points.
  for (const node of model.nodes) {
    if (!visitedSet.has(node.id)) {
      visitedSet.add(node.id);
      visitedOrder.push(node);
    }
  }

  const indexMap = new Map<string, number>();
  visitedOrder.forEach((n, idx) => indexMap.set(n.id, idx));

  const stepBullets: string[] = [];
  const flowSentences: string[] = [];

  for (const node of visitedOrder) {
    const outs = outgoing.get(node.id) ?? [];
    if (outs.length === 0) {
      continue;
    }

    const sourceIndex = indexMap.get(node.id) ?? 0;
    const isStart = connectedEntries.some((e) => e.id === node.id);

    if (outs.length === 1 && outs[0]) {
      const edge = outs[0];
      const target = nodeById.get(edge.to);
      const targetText = target ? describeNodeWithRole(target) : quote(edge.to);
      const isLoopBack = (indexMap.get(edge.to) ?? Infinity) <= sourceIndex;
      const edgeLabel = cleanText(edge.label);
      const qualifier = describeEdgeQualifier(edge);
      const verb = isLoopBack
        ? 'loops back to'
        : isStart
          ? 'proceeds to'
          : 'moves to';
      const labelPart = edgeLabel ? ` when ${quote(edgeLabel)}` : '';
      const qualifierPart = qualifier ? ` ${qualifier}` : '';
      const sentence = `From ${describeNodeWithRole(node)}, the flow ${verb} ${targetText}${labelPart}${qualifierPart}.`;
      stepBullets.push(sentence);
      flowSentences.push(sentence);
    } else {
      const branchClauses = outs.map((edge) => {
        const target = nodeById.get(edge.to);
        const targetText = target ? describeNodeWithRole(target) : quote(edge.to);
        const isLoopBack = (indexMap.get(edge.to) ?? Infinity) <= sourceIndex;
        const edgeLabel = cleanText(edge.label);
        const action = isLoopBack ? `loops back to ${targetText}` : `goes to ${targetText}`;
        if (edgeLabel) {
          return `if ${quote(edgeLabel)}, it ${action}`;
        }
        return `it can go to ${targetText}`;
      });

      const lead =
        node.shape === 'rhombus'
          ? `At the ${quote(node.label)} decision, the flow branches:`
          : `From ${describeNodeWithRole(node)}, the flow splits:`;
      const sentence = `${lead} ${branchClauses.join('; ')}.`;
      stepBullets.push(sentence);
      flowSentences.push(sentence);
    }
  }

  if (isolatedNodes.length > 0) {
    const isolatedList = joinNaturalList(
      isolatedNodes.map((n) => `${quote(n.label)} (${describeShapeRole(n.shape)})`),
    );
    const sentence = `Additionally, ${isolatedList} ${isolatedNodes.length === 1 ? 'appears' : 'appear'} in the diagram without direct connections.`;
    stepBullets.push(sentence);
    flowSentences.push(sentence);
  }

  const groupBullets: string[] = [];
  const groupSentences: string[] = [];
  for (const sg of model.subgraphs) {
    const members = model.nodes.filter((n) => n.parentSubgraphId === sg.id);
    if (members.length === 0) {
      const sentence = `The group ${quote(sg.title)} is defined as an empty container.`;
      groupBullets.push(sentence);
      groupSentences.push(sentence);
    } else {
      const memberList = joinNaturalList(members.map((m) => quote(m.label)));
      const sentence = `The group ${quote(sg.title)} contains ${memberList}.`;
      groupBullets.push(sentence);
      groupSentences.push(sentence);
    }
  }

  const detailParagraphs: string[] = [];
  if (flowSentences.length > 0) {
    detailParagraphs.push(flowSentences.join(' '));
  }
  if (groupSentences.length > 0) {
    detailParagraphs.push(groupSentences.join(' '));
  }

  return {
    title,
    overviewParagraph: overviewParts.join(' '),
    detailParagraphs,
    stepBullets,
    groupBullets,
    walkthroughBullets: [],
  };
}

function getParticipantDisplayName(
  id: string,
  participantMap: ReadonlyMap<string, SequenceParticipantItem>,
): string {
  const item = participantMap.get(id);
  if (!item) {
    return cleanText(id);
  }
  return cleanText(item.alias || item.id);
}

function describeSequenceMessage(
  msg: SequenceMessageItem,
  participantMap: ReadonlyMap<string, SequenceParticipantItem>,
): string {
  const fromName = getParticipantDisplayName(msg.from, participantMap);
  const toName = getParticipantDisplayName(msg.to, participantMap);
  const text = cleanText(msg.text);
  const msgContent = text ? quote(text) : 'a message';

  if (msg.from === msg.to) {
    return `${fromName} performs an internal action: ${msgContent}.`;
  }

  switch (msg.arrow) {
    case '-->>':
    case '-->':
      return `${fromName} responds to ${toName} with ${msgContent}.`;
    case '-x':
    case '--x':
      return `${fromName} sends a terminated call ${msgContent} to ${toName}.`;
    case '-)':
    case '--)':
      return `${fromName} sends an asynchronous message ${msgContent} to ${toName}.`;
    case '->>':
    case '->':
    default:
      return `${fromName} sends ${msgContent} to ${toName}.`;
  }
}

function describeSequenceNote(
  note: SequenceNoteItem,
  participantMap: ReadonlyMap<string, SequenceParticipantItem>,
): string {
  const nameA = getParticipantDisplayName(note.participantA, participantMap);
  const text = cleanText(note.text);
  if (note.participantB) {
    const nameB = getParticipantDisplayName(note.participantB, participantMap);
    return `Note spanning ${nameA} and ${nameB}: ${text}.`;
  }
  const pos =
    note.placement === 'left of'
      ? `to the left of ${nameA}`
      : note.placement === 'right of'
        ? `to the right of ${nameA}`
        : `for ${nameA}`;
  return `Note ${pos}: ${text}.`;
}

function collectSequenceItems(
  items: readonly SequenceTimelineItem[],
  participantMap: ReadonlyMap<string, SequenceParticipantItem>,
  indentLevel: number,
  bullets: string[],
  proseSentences: string[],
): void {
  const prefix = indentLevel > 0 ? '  '.repeat(indentLevel) : '';

  for (const item of items) {
    if (item.kind === 'message') {
      const sentence = describeSequenceMessage(item, participantMap);
      bullets.push(`${prefix}${sentence}`);
      proseSentences.push(sentence);
      continue;
    }

    if (item.kind === 'note') {
      const sentence = describeSequenceNote(item, participantMap);
      bullets.push(`${prefix}${sentence}`);
      proseSentences.push(sentence);
      continue;
    }

    if (item.kind === 'fragment') {
      describeSequenceFragment(item, participantMap, indentLevel, bullets, proseSentences);
    }
  }
}

function describeSequenceFragment(
  fragment: SequenceFragmentItem,
  participantMap: ReadonlyMap<string, SequenceParticipantItem>,
  indentLevel: number,
  bullets: string[],
  proseSentences: string[],
): void {
  const prefix = indentLevel > 0 ? '  '.repeat(indentLevel) : '';

  fragment.branches.forEach((branch, index) => {
    const label = cleanText(branch.label);
    let header: string;

    if (fragment.fragmentKind === 'loop') {
      header = label ? `Repeating while ${quote(label)}:` : 'In a repeating loop:';
    } else if (fragment.fragmentKind === 'opt') {
      header = label ? `Optionally, when ${quote(label)}:` : 'Optionally:';
    } else if (fragment.fragmentKind === 'alt') {
      if (index === 0) {
        header = label ? `If ${quote(label)}:` : 'In the primary condition:';
      } else {
        header = label ? `Otherwise, if ${quote(label)}:` : 'Otherwise:';
      }
    } else if (fragment.fragmentKind === 'par') {
      if (index === 0) {
        header = label ? `In parallel (${quote(label)}):` : 'In parallel:';
      } else {
        header = label ? `Meanwhile (${quote(label)}):` : 'Meanwhile:';
      }
    } else if (fragment.fragmentKind === 'critical') {
      if (index === 0) {
        header = label ? `In a critical section (${quote(label)}):` : 'In a critical section:';
      } else {
        header = label ? `Fallback option (${quote(label)}):` : 'Fallback option:';
      }
    } else {
      header = label ? `When ${quote(label)}, the flow breaks out:` : 'The flow breaks out:';
    }

    bullets.push(`${prefix}${header}`);
    proseSentences.push(header);
    collectSequenceItems(
      branch.items,
      participantMap,
      indentLevel + 1,
      bullets,
      proseSentences,
    );
  });
}

function narrateSequence(
  document: DiagramDocument,
  cleanMermaid: string,
): NaiveNarrativeModel {
  const title = cleanText(document.title) || 'Untitled Sequence Diagram';
  const model = parseSequenceModel(cleanMermaid);
  const participantMap = new Map<string, SequenceParticipantItem>();
  for (const p of model.participants) {
    participantMap.set(p.id, p);
  }

  if (model.participants.length === 0 && model.items.length === 0) {
    return {
      title,
      overviewParagraph: `This sequence diagram, titled ${quote(title)}, currently has no participants or interactions defined.`,
      detailParagraphs: [],
      stepBullets: [],
      groupBullets: [],
      walkthroughBullets: [],
    };
  }

  const participantDescriptions = model.participants.map((p) => {
    const name = cleanText(p.alias || p.id);
    return p.kind === 'actor' ? `${name} (actor)` : name;
  });

  const overviewParts: string[] = [
    `This sequence diagram, titled ${quote(title)}, illustrates the interactions between ${joinNaturalList(participantDescriptions)}.`,
  ];

  if (model.autonumber) {
    overviewParts.push('Messages are numbered sequentially in the diagram.');
  }

  const stepBullets: string[] = [];
  const proseSentences: string[] = [];
  collectSequenceItems(model.items, participantMap, 0, stepBullets, proseSentences);

  return {
    title,
    overviewParagraph: overviewParts.join(' '),
    detailParagraphs: proseSentences.length > 0 ? [proseSentences.join(' ')] : [],
    stepBullets,
    groupBullets: [],
    walkthroughBullets: [],
  };
}

function narrateGenericFallback(
  document: DiagramDocument,
  cleanMermaid: string,
): NaiveNarrativeModel {
  const title = cleanText(document.title) || 'Untitled Diagram';
  const adapter = defaultAdapterRegistry.get(document.diagramType);
  const parsed = adapter?.parse(cleanMermaid);

  if (!parsed || !parsed.ok || parsed.value.elements.length === 0) {
    return {
      title,
      overviewParagraph: `This ${document.diagramType} diagram, titled ${quote(title)}, currently has no parsed elements.`,
      detailParagraphs: [],
      stepBullets: [],
      groupBullets: [],
      walkthroughBullets: [],
    };
  }

  const names = parsed.value.elements
    .map((el) => cleanText(el.label))
    .filter((label) => label.length > 0);

  const overviewParagraph = `This ${document.diagramType} diagram, titled ${quote(title)}, contains ${parsed.value.elements.length} elements including ${joinNaturalList(names.slice(0, 8))}.`;
  return {
    title,
    overviewParagraph,
    detailParagraphs: [],
    stepBullets: names.map((n) => `Element: ${quote(n)}.`),
    groupBullets: [],
    walkthroughBullets: [],
  };
}

function describeClassRelationVerb(kind: ClassRelationKind): string {
  switch (kind) {
    case 'inheritance':
      return 'inherits from';
    case 'composition':
      return 'is composed of';
    case 'aggregation':
      return 'aggregates';
    case 'dependency':
      return 'depends on';
    case 'relationship':
      return 'implements';
    case 'association':
    default:
      return 'is associated with';
  }
}

function narrateClassDiagram(
  document: DiagramDocument,
  cleanMermaid: string,
): NaiveNarrativeModel {
  const title = cleanText(document.title) || 'Untitled Class Diagram';
  const model = parseClassModel(cleanMermaid);

  if (model.classes.length === 0) {
    return {
      title,
      overviewParagraph: `This class diagram, titled ${quote(title)}, currently has no classes, abstract classes, or interfaces defined.`,
      detailParagraphs: [],
      stepBullets: [],
      groupBullets: [],
      walkthroughBullets: [],
    };
  }

  const classDescriptions = model.classes.map((cls) => {
    const kindLabel =
      cls.kind === 'abstract'
        ? 'abstract class'
        : cls.kind === 'interface'
          ? 'interface'
          : 'class';
    return `${quote(cls.name)} (${kindLabel})`;
  });

  const overviewParagraph = `This class diagram, titled ${quote(title)}, defines ${model.classes.length} ${model.classes.length === 1 ? 'type' : 'types'}: ${joinNaturalList(classDescriptions)}${model.relations.length > 0 ? `, connected by ${model.relations.length} ${model.relations.length === 1 ? 'relationship' : 'relationships'}` : ''}.`;

  const stepBullets: string[] = [];
  const memberSentences: string[] = [];

  for (const cls of model.classes) {
    const kindPrefix =
      cls.kind === 'abstract'
        ? 'Abstract class'
        : cls.kind === 'interface'
          ? 'Interface'
          : 'Class';
    const parts: string[] = [];
    if (cls.attributes.length > 0) {
      parts.push(
        `attributes ${joinNaturalList(cls.attributes.map((a) => quote(a)))}`,
      );
    }
    if (cls.methods.length > 0) {
      parts.push(
        `methods ${joinNaturalList(cls.methods.map((m) => quote(m)))}`,
      );
    }
    const sentence =
      parts.length > 0
        ? `${kindPrefix} ${quote(cls.name)} defines ${parts.join(' and ')}.`
        : `${kindPrefix} ${quote(cls.name)} has no members listed.`;
    stepBullets.push(sentence);
    memberSentences.push(sentence);
  }

  const relationSentences: string[] = [];
  for (const rel of model.relations) {
    const verb = describeClassRelationVerb(rel.relationKind);
    const labelSuffix = rel.label ? ` (${quote(rel.label)})` : '';
    const sentence = `${quote(rel.from)} ${verb} ${quote(rel.to)}${labelSuffix}.`;
    stepBullets.push(sentence);
    relationSentences.push(sentence);
  }

  const detailParagraphs: string[] = [];
  if (memberSentences.length > 0) {
    detailParagraphs.push(memberSentences.join(' '));
  }
  if (relationSentences.length > 0) {
    detailParagraphs.push(relationSentences.join(' '));
  }

  return {
    title,
    overviewParagraph,
    detailParagraphs,
    stepBullets,
    groupBullets: [],
    walkthroughBullets: [],
  };
}

function describeErCardinality(card: ErCardinality): string {
  switch (card) {
    case 'zero-or-one':
      return 'zero or one';
    case 'exactly-one':
      return 'exactly one';
    case 'one-or-more':
      return 'one or more';
    case 'zero-or-more':
    default:
      return 'zero or more';
  }
}

function narrateErDiagram(
  document: DiagramDocument,
  cleanMermaid: string,
): NaiveNarrativeModel {
  const title = cleanText(document.title) || 'Untitled ER Diagram';
  const model = parseErModel(cleanMermaid);

  if (model.entities.length === 0) {
    return {
      title,
      overviewParagraph: `This entity-relationship diagram, titled ${quote(title)}, currently has no entities or tables defined.`,
      detailParagraphs: [],
      stepBullets: [],
      groupBullets: [],
      walkthroughBullets: [],
    };
  }

  const entityNames = model.entities.map((e) =>
    e.kind === 'table' ? `${quote(e.name)} (table)` : quote(e.name),
  );
  const overviewParagraph = `This entity-relationship diagram, titled ${quote(title)}, models ${model.entities.length} ${model.entities.length === 1 ? 'entity' : 'entities'}: ${joinNaturalList(entityNames)}${model.relations.length > 0 ? `, connected by ${model.relations.length} ${model.relations.length === 1 ? 'relationship' : 'relationships'}` : ''}.`;

  const stepBullets: string[] = [];
  const entitySentences: string[] = [];
  for (const entity of model.entities) {
    const kindWord = entity.kind === 'table' ? 'Table' : 'Entity';
    if (entity.attributes.length === 0) {
      const sentence = `${kindWord} ${quote(entity.name)} has no attributes listed.`;
      stepBullets.push(sentence);
      entitySentences.push(sentence);
    } else {
      const attrList = joinNaturalList(
        entity.attributes.map((a) =>
          a.key ? `${quote(a.name)} (${a.type}, ${a.key})` : `${quote(a.name)} (${a.type})`,
        ),
      );
      const sentence = `${kindWord} ${quote(entity.name)} has attributes ${attrList}.`;
      stepBullets.push(sentence);
      entitySentences.push(sentence);
    }
  }

  const relationSentences: string[] = [];
  for (const rel of model.relations) {
    const relType = rel.identifying ? 'identifying' : 'non-identifying';
    const labelText = cleanText(rel.label);
    const labelPart = labelText ? ` (${quote(labelText)})` : '';
    const sentence = `${quote(rel.from)} (${describeErCardinality(rel.leftCard)}) has a ${relType} relationship with ${quote(rel.to)} (${describeErCardinality(rel.rightCard)})${labelPart}.`;
    stepBullets.push(sentence);
    relationSentences.push(sentence);
  }

  const detailParagraphs: string[] = [];
  if (entitySentences.length > 0) {
    detailParagraphs.push(entitySentences.join(' '));
  }
  if (relationSentences.length > 0) {
    detailParagraphs.push(relationSentences.join(' '));
  }

  return {
    title,
    overviewParagraph,
    detailParagraphs,
    stepBullets,
    groupBullets: [],
    walkthroughBullets: [],
  };
}

function narrateFolderDiagram(
  document: DiagramDocument,
  cleanSource: string,
): NaiveNarrativeModel {
  const title = cleanText(document.title) || 'Untitled Folder Structure';
  const model = parseFolderAscii(cleanSource);

  if (model.roots.length === 0) {
    return {
      title,
      overviewParagraph: `This folder structure, titled ${quote(title)}, currently has no folders or files defined.`,
      detailParagraphs: [],
      stepBullets: [],
      groupBullets: [],
      walkthroughBullets: [],
    };
  }

  let folderCount = 0;
  let fileCount = 0;
  const countAll = (nodes: readonly FolderTreeNode[]) => {
    for (const n of nodes) {
      if (n.kind === 'folder') {
        folderCount += 1;
        countAll(n.children);
      } else {
        fileCount += 1;
      }
    }
  };
  countAll(model.roots);

  const rootNames = joinNaturalList(model.roots.map((r) => quote(r.name)));
  const overviewParagraph = `This folder structure, titled ${quote(title)}, organizes ${folderCount} ${folderCount === 1 ? 'folder' : 'folders'} and ${fileCount} ${fileCount === 1 ? 'file' : 'files'} under ${rootNames}.`;

  const stepBullets: string[] = [];
  const proseSentences: string[] = [];

  const describeDir = (node: FolderTreeNode, indent: number) => {
    const prefix = indent > 0 ? '  '.repeat(indent) : '';
    if (node.kind === 'file') {
      stepBullets.push(`${prefix}File ${quote(node.name)}.`);
      return;
    }

    const childFolders = node.children.filter((c) => c.kind === 'folder');
    const childFiles = node.children.filter((c) => c.kind === 'file');

    if (node.children.length === 0) {
      const sentence = `Folder ${quote(node.name)} is empty.`;
      stepBullets.push(`${prefix}${sentence}`);
      proseSentences.push(sentence);
      return;
    }

    const parts: string[] = [];
    if (childFolders.length > 0) {
      parts.push(
        `${childFolders.length === 1 ? 'subfolder' : 'subfolders'} ${joinNaturalList(childFolders.map((f) => quote(f.name)))}`,
      );
    }
    if (childFiles.length > 0) {
      parts.push(
        `${childFiles.length === 1 ? 'file' : 'files'} ${joinNaturalList(childFiles.map((f) => quote(f.name)))}`,
      );
    }

    const sentence = `Folder ${quote(node.name)} contains ${parts.join(' and ')}.`;
    stepBullets.push(`${prefix}${sentence}`);
    proseSentences.push(sentence);

    for (const sub of childFolders) {
      describeDir(sub, indent + 1);
    }
  };

  for (const root of model.roots) {
    describeDir(root, 0);
  }

  return {
    title,
    overviewParagraph,
    detailParagraphs: proseSentences.length > 0 ? [proseSentences.join(' ')] : [],
    stepBullets,
    groupBullets: [],
    walkthroughBullets: [],
  };
}

function narrateStateDiagram(
  document: DiagramDocument,
  cleanMermaid: string,
): NaiveNarrativeModel {
  const title = cleanText(document.title) || 'Untitled State Machine';
  const model = parseStateModel(cleanMermaid);

  const regularStates = model.states.filter(
    (s) => s.kind !== 'initial' && s.kind !== 'final',
  );
  const stateById = new Map<string, StateNodeItem>();
  for (const s of model.states) {
    stateById.set(s.id, s);
  }

  if (model.states.length === 0) {
    return {
      title,
      overviewParagraph: `This state machine, titled ${quote(title)}, currently has no states or transitions defined.`,
      detailParagraphs: [],
      stepBullets: [],
      groupBullets: [],
      walkthroughBullets: [],
    };
  }

  const stateNames = regularStates.map((s) =>
    s.kind === 'compound'
      ? `${quote(s.label)} (compound workflow)`
      : s.kind === 'choice'
        ? `${quote(s.label)} (choice)`
        : quote(s.label),
  );

  const overviewParagraph = `This state machine, titled ${quote(title)}, models ${regularStates.length} ${regularStates.length === 1 ? 'state' : 'states'}${stateNames.length > 0 ? ` (${joinNaturalList(stateNames)})` : ''} with ${model.transitions.length} ${model.transitions.length === 1 ? 'transition' : 'transitions'}.`;

  const stepBullets: string[] = [];
  const transitionSentences: string[] = [];

  for (const t of model.transitions) {
    const fromState = stateById.get(t.from);
    const toState = stateById.get(t.to);
    const fromName =
      fromState?.kind === 'initial'
        ? 'the initial entry point'
        : quote(fromState?.label ?? t.from);
    const toName =
      toState?.kind === 'final'
        ? 'the final state'
        : quote(toState?.label ?? t.to);

    const clauses: string[] = [];
    if (t.event) {
      clauses.push(`on event ${quote(t.event)}`);
    }
    if (t.guard) {
      clauses.push(`when ${quote(t.guard)}`);
    }
    if (t.action) {
      clauses.push(`executing ${quote(t.action)}`);
    }

    const detail = clauses.length > 0 ? ` ${clauses.join(', ')}` : '';
    const sentence = `From ${fromName}, the machine transitions to ${toName}${detail}.`;
    stepBullets.push(sentence);
    transitionSentences.push(sentence);
  }

  const groupBullets: string[] = [];
  const groupSentences: string[] = [];
  for (const comp of model.states.filter((s) => s.kind === 'compound')) {
    const children = model.states.filter(
      (s) =>
        s.parentCompoundId === comp.id &&
        s.kind !== 'initial' &&
        s.kind !== 'final',
    );
    if (children.length > 0) {
      const sentence = `Compound state ${quote(comp.label)} contains ${joinNaturalList(children.map((c) => quote(c.label)))}.`;
      groupBullets.push(sentence);
      groupSentences.push(sentence);
    }
  }

  const detailParagraphs: string[] = [];
  if (transitionSentences.length > 0) {
    detailParagraphs.push(transitionSentences.join(' '));
  }
  if (groupSentences.length > 0) {
    detailParagraphs.push(groupSentences.join(' '));
  }

  return {
    title,
    overviewParagraph,
    detailParagraphs,
    stepBullets,
    groupBullets,
    walkthroughBullets: [],
  };
}

/**
 * Extensible registry mapping each `DiagramType` to its natural-language narrator.
 * New diagram types (Class, ER, Folder Structure, State) register their narrators here.
 */
const NAIVE_NARRATOR_REGISTRY: Partial<Record<DiagramType, DiagramNarrator>> = {
  flowchart: narrateFlowchart,
  sequence: narrateSequence,
  class: narrateClassDiagram,
  er: narrateErDiagram,
  folder: narrateFolderDiagram,
  state: narrateStateDiagram,
};

export function registerNaiveDiagramNarrator(
  diagramType: DiagramType,
  narrator: DiagramNarrator,
): void {
  NAIVE_NARRATOR_REGISTRY[diagramType] = narrator;
}

function buildElementLookup(
  document: DiagramDocument,
  cleanMermaid: string,
): Map<string, DiagramElement> {
  const map = new Map<string, DiagramElement>();
  const adapter = defaultAdapterRegistry.get(document.diagramType);
  if (!adapter) {
    return map;
  }
  const parsed = adapter.parse(cleanMermaid);
  if (!parsed.ok) {
    return map;
  }
  for (const el of parsed.value.elements) {
    map.set(el.zdId, el);
  }
  return map;
}

function describeSimulationStepNaturally(
  step: SimulationStep,
  elements: ReadonlyMap<string, DiagramElement>,
  index: number,
): string {
  const el = elements.get(step.targetId);
  let targetPhrase = quote(step.targetId);

  if (el) {
    const label = cleanText(el.label);
    if ((el.kind === 'edge' || el.kind === 'message') && el.fromZdId && el.toZdId) {
      const fromEl = elements.get(el.fromZdId);
      const toEl = elements.get(el.toZdId);
      const fromName = cleanText(fromEl?.label ?? el.fromZdId);
      const toName = cleanText(toEl?.label ?? el.toZdId);
      const hasDistinctLabel =
        label.length > 0 && label !== el.zdId && label !== `${fromName} -> ${toName}`;
      targetPhrase = hasDistinctLabel
        ? `the transition from ${quote(fromName)} to ${quote(toName)} (${quote(label)})`
        : `the transition from ${quote(fromName)} to ${quote(toName)}`;
    } else if (label.length > 0) {
      targetPhrase = quote(label);
    }
  }

  const caption = step.caption ? cleanText(step.caption) : '';
  const lead = index === 0 ? 'First' : 'Next';
  if (caption) {
    return `${lead}, focus moves to ${targetPhrase}: ${caption}.`;
  }
  return `${lead}, focus moves to ${targetPhrase}.`;
}

function buildNarrativeModel(
  document: DiagramDocument,
  includeSimulationWalkthrough: boolean,
): NaiveNarrativeModel {
  const validatedDoc = DiagramDocumentSchema.parse(document);
  const cleanMermaid = stripMetadataComments(validatedDoc.mermaidSource).trim();
  const narrator =
    NAIVE_NARRATOR_REGISTRY[validatedDoc.diagramType] ?? narrateGenericFallback;
  const base = narrator(validatedDoc, cleanMermaid);

  if (!includeSimulationWalkthrough || validatedDoc.simulationSteps.length === 0) {
    return base;
  }

  const elements = buildElementLookup(validatedDoc, cleanMermaid);
  const sortedSteps = [...validatedDoc.simulationSteps].sort(
    (a, b) => a.order - b.order,
  );
  const walkthroughBullets = sortedSteps.map((step, idx) =>
    describeSimulationStepNaturally(step, elements, idx),
  );
  const walkthroughParagraph = `In the guided walkthrough: ${walkthroughBullets.join(' ')}`;

  return {
    ...base,
    walkthroughBullets,
    walkthroughParagraph,
  };
}

/**
 * Exports a `DiagramDocument` into clean, human-readable English natural language.
 * - `style: 'prose'` produces pure plain text paragraphs (`.txt`).
 * - `style: 'structured'` produces a Markdown document with an overview paragraph
 *   followed by a bulleted step-by-step flow (`.md`).
 */
export function exportDiagramToNaiveLanguage(
  document: DiagramDocument,
  options: NaiveLanguageExportOptions = {},
): string {
  const style: NaiveExportStyle = options.style ?? 'prose';
  const includeSimulationWalkthrough =
    options.includeSimulationWalkthrough ?? true;

  const narrative = buildNarrativeModel(document, includeSimulationWalkthrough);

  if (style === 'prose') {
    const paragraphs: string[] = [narrative.overviewParagraph];
    for (const para of narrative.detailParagraphs) {
      if (para.trim().length > 0) {
        paragraphs.push(para);
      }
    }
    if (narrative.walkthroughParagraph) {
      paragraphs.push(narrative.walkthroughParagraph);
    }
    return `${paragraphs.join('\n\n')}\n`;
  }

  const lines: string[] = [`# ${narrative.title}`, '', narrative.overviewParagraph, ''];

  if (narrative.stepBullets.length > 0) {
    lines.push('## Step-by-Step Flow', '');
    for (const bullet of narrative.stepBullets) {
      const leadingSpaces = bullet.match(/^(\s*)/)?.[1] ?? '';
      const content = bullet.trimStart();
      lines.push(`${leadingSpaces}- ${content}`);
    }
    lines.push('');
  }

  if (narrative.groupBullets.length > 0) {
    lines.push('## Groups', '');
    for (const bullet of narrative.groupBullets) {
      lines.push(`- ${bullet}`);
    }
    lines.push('');
  }

  if (narrative.walkthroughBullets.length > 0) {
    lines.push('## Walkthrough Highlights', '');
    narrative.walkthroughBullets.forEach((step, idx) => {
      lines.push(`${idx + 1}. ${step}`);
    });
    lines.push('');
  }

  return lines.join('\n');
}
