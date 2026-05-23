import { describe, expect, it } from 'vitest';
import type { RevealBridgePendingRequest, RevealBridgeRequestPayload } from '../../src/reveal/protocol.js';

describe('Reveal Bridge protocol types', () => {
  it('supports current, context, screen, and element requests through the shared core protocol', () => {
    const requests: RevealBridgeRequestPayload[] = [
      { sessionId: 's1', request: { kind: 'current' } },
      { sessionId: 's1', request: { kind: 'context' } },
      { sessionId: 's1', request: { kind: 'screen', screenId: 'dashboard' } },
      { sessionId: 's1', request: { kind: 'element', screenId: 'dashboard', elementId: 'title' } },
    ];
    const pending: RevealBridgePendingRequest = { requestId: 'r1', request: requests[3].request };
    expect(pending.request.kind).toBe('element');
  });
});
