// Core data model for a BayouBridge recovery case.
// Everything here is synthetic demo data — never real personal information.

export type DocKind =
  | "photo"
  | "estimate"
  | "fema_letter"
  | "insurance_email"
  | "voice_note"
  | "utility_bill"
  // Kinds that real uploads can be (Claude decides when it reads the file)
  | "bank_statement"
  | "lease"
  | "id_card"
  | "insurance_policy"
  | "medical_letter"
  | "receipt"
  | "deed"
  | "other";

/** Kinds that can prove someone lived at the address before the storm (with a period that ends before the date of loss). */
/** A lease counts too, for its address (FEMA accepts a lease as proof of occupancy). */
export const OCCUPANCY_KINDS: DocKind[] = ["utility_bill", "bank_statement", "lease"];

/** Evidence categories that recovery programs ask for. */
export type EvidenceType =
  | "damage_photo"
  | "repair_estimate"
  | "fema_determination"
  | "insurance_correspondence"
  | "insurance_policy"
  | "proof_of_occupancy"
  | "proof_of_identity"
  | "proof_of_ownership"
  | "loss_statement"
  | "loss_receipts"
  | "medical_need_documentation";

export interface CaseDocument {
  id: string;
  kind: DocKind;
  title: string;
  filename: string;
  mime: string;
  receivedAt: string; // ISO date
  /** OCR text, vision caption, or speech transcript — what the Evidence Agent reads. */
  text: string;
  language: "en" | "es";
  /** Optional illustration shown in the UI (photos). */
  preview?: string;
  /** Where it came from. Uploaded files are read by Claude, which fills in kind, title and text. */
  /** "typed": the household typed out what a document says (any kind), instead of uploading it. */
  source?: "sample" | "upload" | "statement" | "typed";
}

export type FactType =
  | "person"
  | "address"
  | "date_of_loss"
  | "money"
  | "claim_number"
  | "policy_number"
  | "fema_registration"
  | "deadline"
  | "appointment"
  | "damage"
  | "need"
  | "determination"
  | "exclusion"
  | "mentions_evidence"
  | "billing_period"
  /** Whether the household rents or owns the damaged home: normalized "renter" or "owner". */
  | "tenure";

export interface Fact {
  id: string;
  docId: string;
  type: FactType;
  label: string;
  value: string;
  /** Machine-friendly value: ISO date, number, or key. */
  normalized?: string;
  confidence: number; // 0..1
  /** Exact snippet from the document that supports the fact. */
  quote: string;
}

export interface ExtractionResult {
  docId: string;
  evidenceTypes: EvidenceType[];
  facts: Fact[];
  method: "rules" | "claude";
  /** What validation changed in Claude's output: "repaired: ...", "dropped: ...", "filled from rules: ...". */
  issues?: string[];
  /** For uploaded files: what reading the file found out about the document itself. */
  document?: Pick<CaseDocument, "kind" | "title" | "language" | "text">;
}

export type NeedKey =
  | "roof_damage"
  | "interior_water_damage"
  | "food_loss"
  | "medical_power"
  | "fema_denial";

export interface Need {
  key: NeedKey;
  label: string;
  urgency: "critical" | "high" | "medium";
  supportedBy: string[]; // fact ids
}

export interface Person {
  name: string;
  aliases: string[];
  role: string;
  sourceDocs: string[];
}

export interface Conflict {
  id: string;
  field: string;
  values: { value: string; docId: string; quote: string }[];
  impact: string;
  question: { en: string; es: string };
  /** The value the household confirmed (POST /api/resolve). Set by the store, never by the agents. */
  resolved?: string;
}

export interface ProgramMatch {
  programId: string;
  name: string;
  status: "possible_match" | "not_indicated";
  reasons: string[];
  evidence: {
    type: EvidenceType;
    label: string;
    satisfiedBy: string[]; // doc ids
    hint?: string; // a fact suggesting the household has it but hasn't uploaded it
  }[];
  readiness: number; // 0..1
  deadline?: { date: string; basis: string };
  nextAction: string;
  blocked: boolean;
  blockedBy: string[];
  source: { label: string; url: string };
  caveat: string;
}

export interface FollowUpQuestion {
  evidence: EvidenceType;
  unblocks: string[]; // program ids
  en: string;
  es: string;
  why: string;
}

export interface PlanTask {
  id: string;
  title: string;
  owner: "Navigator" | "Household" | "BayouBridge";
  due?: string;
  priority: number; // lower = sooner
  programId?: string;
  /** "done": the household answered it (a confirmed conflict). */
  status: "ready" | "blocked" | "needs_approval" | "done";
  detail: string;
  /** Stamped by the Safety Agent on every outbound (BayouBridge-owned) task. */
  requiresApproval?: boolean;
  /** Set only by the server's approve route (POST /api/approve). */
  approved?: boolean;
}

/** What the Packet Agent would send for one pathway. Never leaves the sandbox outbox. */
export interface Packet {
  id: string; // "packet:<programId>"
  programId: string;
  title: string;
  /** Who it would go to (the program's agency). */
  to: string;
  summary: string;
  attachments: { docId: string; title: string }[];
  citations: { factId: string; quote: string; docId: string }[];
  /** Cover note in English, plus Spanish so the household can read what is sent for them. */
  bilingualCover: { en: string; es: string };
  /** For a FEMA appeal: the draft letter with what FEMA asks an appeal to contain. */
  letter?: { en: string; es: string };
  /** For a FEMA appeal: a filled-in declarative statement of occupancy, to sign if other proof falls short. */
  form?: { en: string; es: string };
  status: "draft" | "approved" | "queued";
}

/** A packet a navigator approved, held in the sandbox outbox (persisted with the case). */
export interface OutboxItem {
  id: string;
  caseId: string;
  taskId: string;
  packet: Packet;
  approvedBy: string;
  queuedAt: string; // ISO timestamp
}

export type GraphNodeKind = "document" | "need" | "program" | "missing" | "deadline";

export interface GraphNode {
  id: string;
  kind: GraphNodeKind;
  label: string;
  sub?: string;
}

export interface GraphEdge {
  from: string;
  to: string;
  relation: "supports" | "requires" | "blocks" | "due";
}

export type AgentName =
  | "Coordinator"
  | "Evidence Agent"
  | "Recovery-Match Agent"
  | "Packet Agent"
  | "Follow-up Agent"
  | "Safety Agent";

export interface ActivityEvent {
  seq: number;
  agent: AgentName;
  action: string;
  detail: string;
  refs?: string[];
  minutesSaved?: number;
}

/** Which extractor actually read the documents in a run (not just whether a key is set). */
export interface ExtractionSummary {
  claude: number;
  rules: number;
  /** Documents meant for Claude that the rules engine read instead (timeout, refusal, validation, error, breaker). */
  fellBack: number;
  mode: "claude" | "rules" | "mixed";
  /** A sample case: its synthetic documents are always read by the rules engine, never by a model. */
  sample?: boolean;
}

/** Live status of one coordinator task, for showing agents "working" while they run. */
export interface TaskUpdate {
  id: string; // "extract:<docId>", "people", "match", ...
  agent: AgentName;
  label: string;
  status: "started" | "done" | "failed";
  /** Extraction tasks only: who is reading the document. A Claude read that falls back is re-announced as "rules". */
  via?: "claude" | "rules" | "reused";
}

export interface AuditEntry {
  at: string;
  action: "run" | "answer" | "approve";
  ref: string;
}

export interface CaseState {
  audit?: AuditEntry[];
  caseId: string;
  householdName: string;
  address: string;
  disaster: string;
  today: string;
  documents: CaseDocument[];
  extractions: ExtractionResult[];
  people: Person[];
  needs: Need[];
  conflicts: Conflict[];
  matches: ProgramMatch[];
  followUp?: FollowUpQuestion;
  plan: PlanTask[];
  packets: Packet[];
  graph: { nodes: GraphNode[]; edges: GraphEdge[] };
  evidenceScore: number; // 0..100
  events: ActivityEvent[];
  minutesSaved: number;
  extraction: ExtractionSummary;
  /** Steps that failed or were skipped. The run still completes; the dashboard shows these. */
  warnings: string[];
}
