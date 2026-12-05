import {
  HealthInfo,
  LearnerQuestionResponse,
  LessonRecord,
  VideoJobRecord,
} from "./types";

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (typeof err.detail === "string") msg = err.detail;
      else if (Array.isArray(err.detail)) {
        msg = err.detail.map((d: { msg?: string }) => d.msg || "").join("; ") || msg;
      }
    } catch {
      // ignore json parse error
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => apiFetch<HealthInfo>("/api/health"),

  getSession: () =>
    apiFetch<{ authorized: boolean; sid: string | null; access_code_configured: boolean }>(
      "/api/auth/session"
    ),

  unlock: (accessCode: string) =>
    apiFetch<{ authorized: boolean; sid: string }>("/api/auth/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ access_code: accessCode }),
    }),

  logout: () => apiFetch<{ authorized: boolean }>("/api/auth/logout", { method: "POST" }),

  getSampleLesson: () => apiFetch<LessonRecord>("/api/sample-lesson"),

  askSampleLesson: (question: string) =>
    apiFetch<LearnerQuestionResponse>("/api/sample-lesson/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    }),

  listLessons: () => apiFetch<LessonRecord[]>("/api/lessons"),

  getLesson: (id: string) => apiFetch<LessonRecord>(`/api/lessons/${id}`),

  createLesson: (payload: {
    teacher_name: string;
    learner_name: string;
    skill_title: string;
    personal_intro: string;
    consent_given: boolean;
  }) =>
    apiFetch<LessonRecord>("/api/lessons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  uploadMedia: (
    lessonId: string,
    kind: "audio" | "image" | "video",
    file: Blob,
    filename: string,
    durationSec?: number,
    caption?: string
  ) => {
    const fd = new FormData();
    fd.append("kind", kind);
    if (durationSec !== undefined) fd.append("duration_sec", String(durationSec));
    if (caption) fd.append("caption", caption);
    fd.append("file", file, filename);
    return apiFetch<LessonRecord>(`/api/lessons/${lessonId}/media`, {
      method: "POST",
      body: fd,
    });
  },

  deleteMedia: (lessonId: string, assetId: string) =>
    apiFetch<LessonRecord>(`/api/lessons/${lessonId}/media/${assetId}`, {
      method: "DELETE",
    }),

  analyzeLesson: (lessonId: string) =>
    apiFetch<LessonRecord>(`/api/lessons/${lessonId}/analyze`, { method: "POST" }),

  answerClarification: (
    lessonId: string,
    clarId: string,
    answerText: string,
    file?: Blob,
    filename?: string,
    durationSec?: number
  ) => {
    const fd = new FormData();
    fd.append("answer_text", answerText);
    if (durationSec !== undefined) fd.append("duration_sec", String(durationSec));
    if (file && filename) fd.append("file", file, filename);
    return apiFetch<LessonRecord>(
      `/api/lessons/${lessonId}/clarifications/${clarId}/answer`,
      { method: "POST", body: fd }
    );
  },

  reviewLesson: (lessonId: string, payload: Record<string, unknown>) =>
    apiFetch<LessonRecord>(`/api/lessons/${lessonId}/review`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  generateIllustration: (lessonId: string) =>
    apiFetch<LessonRecord>(`/api/lessons/${lessonId}/illustration`, { method: "POST" }),

  startVideoJob: (lessonId: string, idempotencyKey: string, promptOverride?: string) =>
    apiFetch<VideoJobRecord>(`/api/lessons/${lessonId}/video`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotency_key: idempotencyKey,
        prompt_override: promptOverride || null,
      }),
    }),

  pollVideoJob: (lessonId: string, jobId: string) =>
    apiFetch<VideoJobRecord>(`/api/lessons/${lessonId}/video/${jobId}`),

  cancelVideoJob: (lessonId: string, jobId: string) =>
    apiFetch<VideoJobRecord>(`/api/lessons/${lessonId}/video/${jobId}/cancel`, {
      method: "POST",
    }),

  askLesson: (lessonId: string, question: string) =>
    apiFetch<LearnerQuestionResponse>(`/api/lessons/${lessonId}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    }),

  updateShare: (lessonId: string, enabled: boolean, publishConsent: boolean) =>
    apiFetch<LessonRecord>(`/api/lessons/${lessonId}/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled, publish_consent: publishConsent }),
    }),

  deleteLesson: (lessonId: string) =>
    apiFetch<{ deleted: boolean; disclosure: string }>(`/api/lessons/${lessonId}`, {
      method: "DELETE",
    }),

  getSharedLesson: (token: string) =>
    apiFetch<LessonRecord>(`/api/shared/${encodeURIComponent(token)}`),

  mediaUrl: (lessonId: string, assetId: string, shareToken?: string | null) =>
    shareToken
      ? `/api/shared/${encodeURIComponent(shareToken)}/media/${encodeURIComponent(assetId)}`
      : `/api/lessons/${encodeURIComponent(lessonId)}/media/${encodeURIComponent(assetId)}`,
};
