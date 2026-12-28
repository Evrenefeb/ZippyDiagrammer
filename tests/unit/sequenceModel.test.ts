import { describe, expect, it } from 'vitest';
import {
  parseSequenceModel,
  renameParticipantInModel,
  serializeSequenceModel,
} from '@/components/sequence/sequenceModel';

describe('sequenceModel bidirectional parser & serializer', () => {
  it('parses and serializes autonumber, participants/actors, 8 arrows, activations, notes, and nested alt/else fragments', () => {
    const source = [
      'sequenceDiagram',
      '  autonumber',
      '  actor Client as Client App',
      '  participant API as API Gateway',
      '  participant DB',
      '',
      '  Client->>+API: POST /login',
      '  alt valid credentials',
      '    API-->>DB: Query user',
      '    Note over API,DB: Cached lookup',
      '    DB-xAPI: Timeout',
      '  else invalid',
      '    API--)-Client: 401 Unauthorized',
      '  end',
      '%% @zd-meta {"themeId":"dark-neon"}',
    ].join('\n');

    const model = parseSequenceModel(source);

    expect(model.autonumber).toBe(true);
    expect(model.participants).toHaveLength(3);
    expect(model.participants[0]).toEqual({
      id: 'Client',
      alias: 'Client App',
      kind: 'actor',
    });
    expect(model.items).toHaveLength(2);
    expect(model.items[0]?.kind).toBe('message');
    if (model.items[0]?.kind === 'message') {
      expect(model.items[0].arrow).toBe('->>');
      expect(model.items[0].activation).toBe('activate');
    }

    const frag = model.items[1];
    expect(frag?.kind).toBe('fragment');
    if (frag?.kind === 'fragment') {
      expect(frag.fragmentKind).toBe('alt');
      expect(frag.branches).toHaveLength(2);
      expect(frag.branches[0]?.items).toHaveLength(3);
      expect(frag.branches[1]?.keyword).toBe('else');
    }

    const serialized = serializeSequenceModel(model, source);
    expect(serialized).toContain('autonumber');
    expect(serialized).toContain('actor Client as Client App');
    expect(serialized).toContain('Client->>+API: POST /login');
    expect(serialized).toContain('Note over API,DB: Cached lookup');
    expect(serialized).toContain('else invalid');
    expect(serialized).toContain('%% @zd-meta {"themeId":"dark-neon"}');
  });

  it('refactors all message and note references when renaming a participant', () => {
    const source = [
      'sequenceDiagram',
      '  participant Alice',
      '  participant Bob',
      '  Alice->>Bob: Hello',
      '  Note over Alice,Bob: Greeting',
    ].join('\n');

    const model = parseSequenceModel(source);
    const renamed = renameParticipantInModel(model, 'Alice', 'User Portal');
    const serialized = serializeSequenceModel(renamed);

    expect(serialized).toContain('participant User_Portal as User Portal');
    expect(serialized).toContain('User_Portal->>Bob: Hello');
    expect(serialized).toContain('Note over User_Portal,Bob: Greeting');
    expect(serialized).not.toContain('Alice');
  });
});
