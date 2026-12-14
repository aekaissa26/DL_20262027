// Mirrors backend/app/schemas.py

export type UserLevel = "high_school" | "undergraduate" | "medical_student" | "clinician";

export const USER_LEVELS: { value: UserLevel; label: string }[] = [
  { value: "high_school", label: "High school" },
  { value: "undergraduate", label: "Undergraduate" },
  { value: "medical_student", label: "Medical student" },
  { value: "clinician", label: "Clinician" },
];

export interface ExplainRequest {
  component_id: string;
  user_query: string;
  user_level: UserLevel;
  session_id?: string;
}

export interface SourceRef {
  chunk_id: string;
  component_id: string;
  section: string;
  reference: string;
  distance: number;
}

/** First SSE event: what the answer will be based on. */
export interface StreamMeta {
  component_id: string;
  display_name: string;
  grounded: boolean;
  related_components: string[];
  sources: SourceRef[];
}

export type ApiErrorKind = "network" | "timeout" | "not_found" | "bad_request" | "server";

export class ApiError extends Error {
  constructor(public kind: ApiErrorKind, message: string, public status?: number) {
    super(message);
    this.name = "ApiError";
  }

  get retryable(): boolean {
    return this.kind === "network" || this.kind === "timeout" || this.kind === "server";
  }
}
