/// <reference lib="webworker" />

import { executePdfTask } from "@/lib/pdf/task-runner";
import type { WorkerRequestMessage, WorkerResponseMessage } from "@/lib/pdf/worker-protocol";

// Dedicated Web Worker: all heavy pdf-lib work (export, merge, split, compress, encryption…)
// runs here so the editor and tool pages stay responsive.
const ctx = self as unknown as DedicatedWorkerGlobalScope;

function post(message: WorkerResponseMessage) {
  ctx.postMessage(message);
}

ctx.onmessage = async (event: MessageEvent<WorkerRequestMessage>) => {
  const { id, task, assetBase } = event.data;
  try {
    const result = await executePdfTask(task as never, (progress, stage) => {
      post({ id, kind: "progress", progress, stage });
    }, assetBase ?? "");
    post({ id, kind: "result", result });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    const message = error instanceof Error ? error.message : "PDF processing failed.";
    post({ id, kind: "error", message, code: name });
  }
};
