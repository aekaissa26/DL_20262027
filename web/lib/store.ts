"use client";

import { create } from "zustand";
import { DEFAULT_QUESTION, PART_BY_ID } from "./anatomy";
import { streamExplanation } from "./sse";
import { ApiError, SourceRef, UserLevel } from "./types";

export type Status = "idle" | "loading" | "streaming" | "done" | "error";

interface TutorState {
  hoveredId: string | null;
  selectedId: string | null;
  relatedIds: string[];
  level: UserLevel;

  status: Status;
  title: string;
  answer: string;          // raw text incl. [n] citations
  sources: SourceRef[];
  grounded: boolean | null;
  error: string | null;

  setHovered: (id: string | null) => void;
  setLevel: (level: UserLevel) => void;
  select: (id: string) => void;
  ask: (question: string) => void;
}

// One request at a time: a new selection cancels the previous stream.
let inflight: AbortController | null = null;
const sessionId = Math.random().toString(36).slice(2, 14);

function friendly(err: ApiError): string {
  switch (err.kind) {
    case "network": return "Can't reach the tutor server";
    case "timeout": return "The tutor is taking too long";
    case "not_found": return "This part isn't in the knowledge base yet";
    case "bad_request": return "The question couldn't be processed";
    default: return err.message || "Something went wrong on the server";
  }
}

export const useTutor = create<TutorState>((set, get) => ({
  hoveredId: null,
  selectedId: null,
  relatedIds: [],
  level: "medical_student",

  status: "idle",
  title: "Select a part of the heart",
  answer: "",
  sources: [],
  grounded: null,
  error: null,

  setHovered: (id) => set({ hoveredId: id }),
  setLevel: (level) => set({ level }),

  select: (id) => {
    if (!PART_BY_ID[id]?.selectable) return;
    set({ selectedId: id });
    get().ask(DEFAULT_QUESTION);
  },

  ask: (question) => {
    const { selectedId, level } = get();
    const q = question.trim();
    if (!q) return;
    if (!selectedId) {
      set({ status: "error", error: "Select a part of the heart first" });
      return;
    }

    inflight?.abort();
    const ctl = new AbortController();
    inflight = ctl;

    set({
      status: "loading",
      title: PART_BY_ID[selectedId]?.displayName ?? selectedId,
      answer: "",
      sources: [],
      grounded: null,
      error: null,
      relatedIds: [],
    });

    streamExplanation(
      { component_id: selectedId, user_query: q, user_level: level, session_id: sessionId },
      {
        onMeta: (m) => set({
          title: m.display_name || get().title,
          sources: m.sources ?? [],
          grounded: m.grounded,
          relatedIds: m.related_components ?? [],
        }),
        onToken: (t) => set((s) => ({ status: "streaming", answer: s.answer + t })),
      },
      ctl.signal,
    )
      .then(() => {
        if (inflight === ctl) set({ status: "done" });
      })
      .catch((err: unknown) => {
        if (inflight !== ctl) return; // superseded
        const e = err instanceof ApiError ? err : new ApiError("server", String(err));
        console.warn("[tutor]", e.kind, e.message);
        // Keep partial text if the stream broke midway.
        set({ status: "error", error: friendly(e) + (e.retryable ? " — click the part again to retry." : "") });
      });
  },
}));

/** Answer text for display: inline [1][2] citations removed (sources are listed separately). */
export const stripCitations = (s: string) =>
  s
    .replace(/\s?(\[\d+\])+/g, "")              // remove [1][2] citations
    .replace(/[\u2010\u2011\u2012]/g, "-")      // special hyphens -> normal hyphen
    .replace(/[\u2013\u2014]/g, " - ")          // en/em dashes
    .replace(/\u00a0|\u202f/g, " ");            // non-breaking spaces