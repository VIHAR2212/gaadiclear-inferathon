import type { IncomingArtifact } from "@/types/deal";
import {
  mergeArtifactsById,
  parseEvidenceList,
  VerifiedDocsSnapshot,
} from "@/lib/cases/custom-cases";
import type { ClarificationState } from "@/lib/cases/case-persistence";
import type { ChallanSplitOption } from "@/lib/sie/pipeline";
import { sha256Hex, signPayload, verifyPayload } from "@/lib/security/keys";

/**
 * Signed evidence attestations.
 *
 * The server issues an attestation only after a document passed the upload firewall
 * (or a server-generated demo sample was attached). Each attestation binds:
 *   - the evidence kind (RC / FORM_35_NOC / INSURANCE / PUC / ARTIFACT),
 *   - the deal scope (case + registration, plus sandbox for demo cases),
 *   - the exact artifact content via SHA-256.
 * Verification flags are derived ONLY from valid attestations, so a client can echo
 * state back for cross-device / cross-instance sync but can never forge or edit it.
 */
export type EvidenceKind = "RC" | "FORM_35_NOC" | "INSURANCE" | "PUC" | "ARTIFACT";

const VALID_KINDS = new Set<EvidenceKind>(["RC", "FORM_35_NOC", "INSURANCE", "PUC", "ARTIFACT"]);
const VALID_SPLITS = new Set<ChallanSplitOption>(["50_50", "100_seller", "0_buyer"]);
const MAX_TRUSTED_ARTIFACTS = 30;

interface EvidencePayload {
  v: 1;
  p: "evidence";
  k: EvidenceKind;
  s: string;
  a: string;
  d: string;
  t: number;
}

interface ClarificationPayload {
  v: 1;
  p: "clarification";
  s: string;
  split: ChallanSplitOption;
  t: number;
}

export function artifactDigest(artifact: IncomingArtifact): string {
  return sha256Hex(
    JSON.stringify([
      artifact.id,
      artifact.format,
      artifact.sender,
      artifact.label,
      artifact.rawContent,
    ])
  );
}

export function issueEvidence(scope: string, kind: EvidenceKind, artifact: IncomingArtifact): string {
  const payload: EvidencePayload = {
    v: 1,
    p: "evidence",
    k: kind,
    s: scope,
    a: artifact.id,
    d: artifactDigest(artifact),
    t: Date.now(),
  };
  return signPayload("evidence", payload);
}

export function verifyEvidence(token: unknown, scope: string): EvidencePayload | null {
  const payload = verifyPayload<EvidencePayload>("evidence", token, 4096);
  if (
    !payload ||
    payload.v !== 1 ||
    payload.p !== "evidence" ||
    payload.s !== scope ||
    !VALID_KINDS.has(payload.k) ||
    typeof payload.a !== "string" ||
    typeof payload.d !== "string"
  ) {
    return null;
  }
  return payload;
}

export function issueClarificationAttestation(
  scope: string,
  split: ChallanSplitOption
): ClarificationState {
  const t = Date.now();
  const payload: ClarificationPayload = { v: 1, p: "clarification", s: scope, split, t };
  return {
    clarificationResolved: true,
    upiConfirmed: true,
    selectedChallanSplit: split,
    confirmedAt: new Date(t).toISOString(),
    attestation: signPayload("evidence", payload),
  };
}

export function verifyClarificationAttestation(
  state: { attestation?: string } | null | undefined,
  scope: string
): ClarificationState | null {
  if (!state?.attestation) return null;
  const payload = verifyPayload<ClarificationPayload>("evidence", state.attestation, 4096);
  if (
    !payload ||
    payload.v !== 1 ||
    payload.p !== "clarification" ||
    payload.s !== scope ||
    !VALID_SPLITS.has(payload.split)
  ) {
    return null;
  }
  return {
    clarificationResolved: true,
    upiConfirmed: true,
    selectedChallanSplit: payload.split,
    confirmedAt: new Date(payload.t).toISOString(),
    attestation: state.attestation,
  };
}

export interface TrustedStateSource {
  verifiedDocs?: Partial<VerifiedDocsSnapshot> | null;
  uploadedArtifacts?: readonly IncomingArtifact[] | null;
  clarificationState?: { attestation?: string } | null;
}

export interface TrustedCaseState {
  verifiedDocs: VerifiedDocsSnapshot;
  uploadedArtifacts: IncomingArtifact[];
  clarification: ClarificationState | null;
  /** Evidence kinds attested for each trusted artifact id. */
  kindsByArtifact?: Record<string, EvidenceKind[]>;
}

/**
 * Rebuilds the deal's verification state from untrusted sources (server cache, database
 * row, client echo) keeping only artifacts and flags backed by valid attestations.
 */
export function resolveTrustedCaseState(
  scope: string,
  sources: ReadonlyArray<TrustedStateSource | null | undefined>
): TrustedCaseState {
  const evidenceByArtifact = new Map<string, Array<{ token: string; payload: EvidencePayload }>>();
  for (const source of sources) {
    for (const token of parseEvidenceList(source?.verifiedDocs?.evidence) ?? []) {
      const payload = verifyEvidence(token, scope);
      if (!payload) continue;
      const list = evidenceByArtifact.get(payload.a) ?? [];
      if (!list.some((item) => item.token === token)) list.push({ token, payload });
      evidenceByArtifact.set(payload.a, list);
    }
  }

  const candidates = mergeArtifactsById(
    ...sources.flatMap((source) => [
      source?.verifiedDocs?.uploadedItems as IncomingArtifact[] | undefined,
      source?.uploadedArtifacts,
    ])
  );

  const accepted: IncomingArtifact[] = [];
  const acceptedTokens: string[] = [];
  const kinds = new Set<EvidenceKind>();
  const kindsByArtifact: Record<string, EvidenceKind[]> = {};
  for (const artifact of candidates) {
    const attestations = evidenceByArtifact.get(artifact.id);
    if (!attestations) continue;
    const digest = artifactDigest(artifact);
    const matching = attestations.filter((item) => item.payload.d === digest);
    if (matching.length === 0) continue;
    accepted.push(artifact);
    for (const item of matching) {
      kinds.add(item.payload.k);
      acceptedTokens.push(item.token);
      kindsByArtifact[artifact.id] = Array.from(
        new Set([...(kindsByArtifact[artifact.id] ?? []), item.payload.k])
      );
    }
  }

  let clarification: ClarificationState | null = null;
  for (const source of sources) {
    clarification = verifyClarificationAttestation(source?.clarificationState, scope);
    if (clarification) break;
  }

  const trustedArtifacts = accepted.slice(-MAX_TRUSTED_ARTIFACTS);
  return {
    verifiedDocs: {
      rcVerified: kinds.has("RC"),
      nocVerified: kinds.has("FORM_35_NOC"),
      insuranceVerified: kinds.has("INSURANCE"),
      pucVerified: kinds.has("PUC"),
      uploadedItems: trustedArtifacts,
      updatedAt: new Date().toISOString(),
      ...(parseEvidenceList(acceptedTokens) ? { evidence: parseEvidenceList(acceptedTokens) } : {}),
    },
    uploadedArtifacts: trustedArtifacts,
    clarification,
    kindsByArtifact,
  };
}

/**
 * Artifact ids attested as `kind` (used so only an attested NOC can clear the loan rule,
 * only an attested RC can satisfy the chassis cross-match, and so on).
 */
export function artifactIdsWithKind(state: TrustedCaseState, kind: EvidenceKind): Set<string> {
  const ids = new Set<string>();
  for (const [id, kinds] of Object.entries(state.kindsByArtifact ?? {})) {
    if (kinds.includes(kind)) ids.add(id);
  }
  return ids;
}

/**
 * Adds a freshly attested artifact to a trusted state snapshot.
 */
export function addAttestedArtifact(
  state: TrustedCaseState,
  scope: string,
  kind: EvidenceKind,
  artifact: IncomingArtifact
): TrustedCaseState {
  const token = issueEvidence(scope, kind, artifact);
  return resolveTrustedCaseState(scope, [
    state.verifiedDocs ? { verifiedDocs: state.verifiedDocs, uploadedArtifacts: state.uploadedArtifacts } : null,
    { verifiedDocs: { evidence: [token], uploadedItems: [artifact] } },
    state.clarification ? { clarificationState: state.clarification } : null,
  ]);
}
