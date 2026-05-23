import type { RevealContext, RevealContextRequestSummary, RevealEnvironmentSummary, RevealRuntimeSummary } from './types.js';

export interface RevealBridgeAppRegistration {
  clientId?: string;
  appName?: string;
  runtime?: Partial<RevealRuntimeSummary>;
  environment?: Partial<RevealEnvironmentSummary>;
}

export interface RevealBridgeAppSummary {
  sessionId: string;
  appName?: string;
  runtime?: Partial<RevealRuntimeSummary>;
  environment?: Partial<RevealEnvironmentSummary>;
  connectedAt: string;
  lastSeenAt: string;
}

export interface RevealBridgePendingRequest {
  requestId: string;
  request: RevealContextRequestSummary;
}

export interface RevealBridgeRequestPayload {
  sessionId: string;
  request: RevealContextRequestSummary;
  timeoutMs?: number;
}

export interface RevealBridgeContextResponse {
  context: RevealContext;
}
