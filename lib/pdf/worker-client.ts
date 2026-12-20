"use client";

import { executePdfTask, type ProgressReporter } from "./task-runner";
import type {
  PdfTaskResult,
  PdfWorkerTask,
  PdfWorkerTaskType,
  WorkerRequestMessage,
  WorkerResponseMessage,
} from "./worker-protocol";

type PendingJob = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  onProgress?: ProgressReporter;
};

let worker: Worker | null = null;
let workerFailed = false;
let nextId = 1;
const pending = new Map<number, PendingJob>();

function getAssetBase(): string {
  if (typeof window === "undefined") return "";
  return window.location.origin;
}

function rejectAll(message: string) {
  for (const [, job] of pending) job.reject(new Error(message));
  pending.clear();
}

function getWorker(): Worker | null {
  if (typeof window === "undefined" || typeof Worker === "undefined" || workerFailed) return null;
  if (worker) return worker;
  try {
    const instance = new Worker(new URL("../../workers/pdf-worker.ts", import.meta.url), {
      type: "module",
      name: "pdfcraft-worker",
    });
    instance.onmessage = (event: MessageEvent<WorkerResponseMessage>) => {
      const message = event.data;
      const job = pending.get(message.id);
      if (!job) return;
      if (message.kind === "progress") {
        job.onProgress?.(message.progress, message.stage);
      } else if (message.kind === "result") {
        pending.delete(message.id);
        job.resolve(message.result);
      } else {
        pending.delete(message.id);
        const error = new Error(message.message);
        if (message.code) error.name = message.code;
        job.reject(error);
      }
    };
    instance.onerror = () => {
      // A crashed worker cannot be reused; fail current jobs so callers can retry inline.
      workerFailed = true;
      rejectAll("The PDF processing worker stopped unexpectedly. Please try again.");
      worker = null;
    };
    worker = instance;
    return worker;
  } catch {
    workerFailed = true;
    return null;
  }
}

/**
 * Runs a PDF task in the dedicated Web Worker. Falls back to running the same code on the
 * main thread if workers are unavailable (e.g. very old browsers) or the worker fails to start.
 */
export async function runPdfTask<T extends PdfWorkerTaskType>(
  type: T,
  payload: Extract<PdfWorkerTask, { type: T }>["payload"],
  onProgress?: ProgressReporter,
): Promise<PdfTaskResult<T>> {
  const task = { type, payload } as Extract<PdfWorkerTask, { type: T }>;
  const instance = getWorker();
  if (!instance) {
    return executePdfTask(task, onProgress ?? (() => undefined), getAssetBase());
  }
  const id = nextId;
  nextId += 1;
  const assetBase = getAssetBase();

  try {
    return await new Promise<PdfTaskResult<T>>((resolve, reject) => {
      pending.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
        onProgress,
      });
      const request: WorkerRequestMessage = { id, task, assetBase };
      instance.postMessage(request);
    });
  } catch (error) {
    // If the worker itself is broken, retry once on the main thread.
    if (workerFailed) {
      return executePdfTask(task, onProgress ?? (() => undefined), assetBase);
    }
    throw error;
  }
}
