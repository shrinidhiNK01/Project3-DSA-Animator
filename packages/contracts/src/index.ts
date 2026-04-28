export type RuntimeEventType =
  | "run.started"
  | "run.step"
  | "run.completed"
  | "run.failed";

export interface RuntimeEventEnvelope<TPayload = unknown> {
  type: RuntimeEventType;
  timestamp: string;
  runId: string;
  step: number;
  payload: TPayload;
}

export interface RunRequestDto {
  projectId: string;
  language: "javascript" | "python";
  code: string;
  stdin?: string;
}

export interface RunStatusEvent {
  runId: string;
  status: "queued" | "running" | "completed" | "failed";
}
