import { FormEvent, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bot,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  Send,
  User,
} from "lucide-react";
import { api } from "../api";
import { queryLessonRag, RagCitation } from "../ragChatbot";
import { LessonRecord } from "../types";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  covered?: boolean;
  citations?: RagCitation[];
}

interface LessonRagChatProps {
  lesson: LessonRecord;
  offlineFallback?: boolean;
  minimized?: boolean;
  onToggleMinimize?: () => void;
  onJumpToStep: (stepIndex: number) => void;
  onAnnounce: (msg: string) => void;
}

export function LessonRagChat({
  lesson,
  offlineFallback = false,
  minimized = false,
  onToggleMinimize,
  onJumpToStep,
  onAnnounce,
}: LessonRagChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages([
      {
        id: "welcome",
        role: "assistant",
        text: `Hi! I'm linked directly to "${lesson.skill_title}". Ask me anything about the steps, tools, or tips—and click any citation to jump straight to that step's video snippet.`,
        covered: true,
      },
    ]);
  }, [lesson.id, lesson.skill_title]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages]);

  const sendQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: q,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);

    try {
      // Always compute local RAG citations over the full lesson index so citations link to exact steps
      const localRag = queryLessonRag(lesson, q);

      // If this is a real backend-persisted lesson (not the local demo), combine with backend Gemini Q&A
      if (!lesson.is_sample && !offlineFallback) {
        try {
          const remote = await api.askLesson(lesson.id, q);
          const sortedSteps = [...lesson.steps].sort((a, b) => a.order - b.order);
          const remoteCitations: RagCitation[] = remote.cited_step_ids
            .map((sid) => {
              const idx = sortedSteps.findIndex((s) => s.id === sid);
              if (idx < 0) return null;
              return {
                chunkId: `step-${sid}`,
                kind: "step" as const,
                label: `Step ${sortedSteps[idx].order}: ${sortedSteps[idx].title}`,
                stepIndex: idx,
                excerpt: sortedSteps[idx].explanation.slice(0, 110),
              };
            })
            .filter((c): c is NonNullable<typeof c> => c !== null);

          setMessages((prev) => [
            ...prev,
            {
              id: `a-${Date.now()}`,
              role: "assistant",
              text: remote.answer,
              covered: remote.covered,
              citations: remoteCitations.length > 0 ? remoteCitations : localRag.citations,
            },
          ]);
          onAnnounce(
            remote.covered ? "Lesson assistant answered with citations." : "Not covered in this lesson."
          );
          return;
        } catch {
          // Fall back cleanly to local lesson RAG index if backend call fails
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: localRag.text,
          covered: localRag.covered,
          citations: localRag.citations,
        },
      ]);
      onAnnounce(
        localRag.covered
          ? "Lesson assistant answered with linked citations."
          : "That wasn't covered in this lesson."
      );
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  const quickPrompts = lesson.is_sample
    ? [
        "How do I stop the cheese from clumping?",
        "How long should I toast the black pepper?",
        "What tools do I need?",
        "Can I add heavy cream or butter?",
      ]
    : ["What tools do I need?", "What is the key practical tip?"];

  if (minimized && onToggleMinimize) {
    return (
      <button
        type="button"
        className="rag-minimized-dock no-print"
        onClick={() => {
          onToggleMinimize();
          onAnnounce("Opened Lesson RAG Assistant.");
        }}
        aria-label="Open Lesson RAG Assistant"
        title="Expand Lesson RAG Assistant"
      >
        <PanelRightOpen size={17} aria-hidden="true" />
        <span>Lesson AI</span>
      </button>
    );
  }

  return (
    <section className="card no-print rag-panel" aria-labelledby="rag-chat-heading">
      <div className="rag-panel-header">
        <div style={{ minWidth: 0 }}>
          <h3 id="rag-chat-heading" style={{ display: "flex", alignItems: "center", gap: 7, margin: 0, fontSize: "1rem" }}>
            <MessageSquare size={17} aria-hidden="true" />
            <span>Lesson RAG Assistant</span>
          </h3>
          <span className="badge badge-ai" style={{ marginTop: 6 }}>
            {lesson.steps.length} steps + transcript
          </span>
        </div>
        {onToggleMinimize && (
          <button
            type="button"
            className="btn btn-secondary rag-minimize-btn"
            onClick={() => {
              onToggleMinimize();
              onAnnounce("Minimized Lesson RAG Assistant to the right side.");
            }}
            aria-label="Minimize Lesson RAG Assistant to right side"
            title="Minimize to right side"
          >
            <PanelRightClose size={16} aria-hidden="true" />
            <span>Minimize</span>
          </button>
        )}
      </div>

      <p className="field-hint" style={{ marginTop: 0, marginBottom: 8, fontSize: "0.79rem" }}>
        Click any citation below an answer to jump straight to that step.
      </p>

      {/* Quick Prompt Chips */}
      <div className="btn-row rag-chips" style={{ marginBottom: 10 }}>
        {quickPrompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            className="chip-btn"
            style={{ minHeight: 30, padding: "4px 10px", fontSize: "0.78rem" }}
            disabled={sending}
            onClick={() => void sendQuestion(prompt)}
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Chat Transcript Log */}
      <div className="rag-log" role="log" aria-live="polite" aria-label="Lesson assistant conversation">
        {messages.map((m) => (
          <div key={m.id} className={`rag-msg rag-msg-${m.role}`}>
            <div className="rag-msg-head">
              {m.role === "assistant" ? (
                <Bot size={14} aria-hidden="true" />
              ) : (
                <User size={14} aria-hidden="true" />
              )}
              <span>{m.role === "assistant" ? "Lesson Assistant" : "You"}</span>
            </div>
            <p className="rag-msg-text">{m.text}</p>

            {m.citations && m.citations.length > 0 && (
              <div className="rag-citations" aria-label="Linked lesson sources">
                {m.citations.map((cit) =>
                  cit.stepIndex !== undefined ? (
                    <button
                      key={cit.chunkId}
                      type="button"
                      className="rag-cite-btn"
                      onClick={() => {
                        onJumpToStep(cit.stepIndex!);
                        onAnnounce(`Jumped to ${cit.label}.`);
                      }}
                    >
                      <span>{cit.label}</span>
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </button>
                  ) : (
                    <span key={cit.chunkId} className="badge">
                      {cit.label}
                    </span>
                  )
                )}
              </div>
            )}
          </div>
        ))}
        <div ref={logEndRef} />
      </div>

      {/* Fixed Compact Input Bar */}
      <form onSubmit={handleSubmit} className="rag-form">
        <label htmlFor="rag-chat-input" className="sr-only">
          Ask a question about this lesson
        </label>
        <input
          id="rag-chat-input"
          className="input rag-input"
          type="text"
          placeholder="Ask about a step, tool, or tip..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button type="submit" className="btn btn-primary rag-send-btn" disabled={sending || !input.trim()}>
          <Send size={14} aria-hidden="true" />
          <span>{sending ? "..." : "Send"}</span>
        </button>
      </form>
    </section>
  );
}
