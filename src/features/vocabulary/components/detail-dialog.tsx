import { useEffect, useState } from "react";
import { Check, ExternalLink, Volume2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import { priorities, type Priority, type Vocabulary } from "../vocabulary";
import type { UpdateWordPatch } from "../storage";

type Draft = {
  translation: string;
  pos: string;
  context: string;
  priority: Priority;
};

function draftFrom(word: Vocabulary | null): Draft {
  return {
    translation: word?.translation ?? "",
    pos: word?.pos ?? "",
    context: word?.context ?? "",
    priority: word?.priority ?? "normal",
  };
}

export function DetailDialog({
  word,
  onOpenChange,
  onUpdate,
  onSpeak,
}: {
  word: Vocabulary | null;
  onOpenChange: (open: boolean) => void;
  onUpdate: (id: string, patch: UpdateWordPatch) => void;
  onSpeak: (word: string) => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => draftFrom(word));
  const wordId = word?.id ?? null;

  useEffect(() => {
    setDraft(draftFrom(word));
    // Reset only when switching to a different word so priority toggles don't wipe edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wordId]);

  if (!word) return null;

  const sourceHost = (() => {
    if (!word.sourceUrl) return null;
    try {
      return new URL(word.sourceUrl).hostname;
    } catch {
      return null;
    }
  })();

  const dirty =
    draft.translation.trim() !== word.translation ||
    draft.pos.trim() !== word.pos ||
    draft.context.trim() !== word.context;

  const save = () => {
    const trimmed = {
      translation: draft.translation.trim(),
      pos: draft.pos.trim(),
      context: draft.context.trim(),
      priority: draft.priority,
    };
    setDraft(trimmed);
    onUpdate(word.id, trimmed);
    toast.success(`${word.word} updated`);
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="detail-dialog">
        <DialogHeader>
          <DialogTitle className="detail-word">{word.word}</DialogTitle>
          <DialogDescription>
            {word.pronunciation || "Pronunciation not set"} · {word.pos || "part of speech"}
          </DialogDescription>
        </DialogHeader>

        <div className="detail-edit">
          <label>
            <span>Persian translation</span>
            <Input
              value={draft.translation}
              onChange={(event) =>
                setDraft((current) => ({ ...current, translation: event.target.value }))
              }
              placeholder="ترجمه فارسی"
              lang="fa"
              dir="rtl"
            />
          </label>
          <label>
            <span>Part of speech</span>
            <Input
              value={draft.pos}
              onChange={(event) => setDraft((current) => ({ ...current, pos: event.target.value }))}
              placeholder="noun, adj., verb…"
            />
          </label>
          <label>
            <span>Context sentence</span>
            <Textarea
              value={draft.context}
              onChange={(event) =>
                setDraft((current) => ({ ...current, context: event.target.value }))
              }
              placeholder="Where did you meet this word?"
              rows={2}
            />
          </label>
        </div>

        {!draft.translation.trim() && (
          <p className="missing-hint">Add a translation to complete this word.</p>
        )}

        <div className="detail-priorities">
          <span>Priority</span>
          {priorities.map((priority) => (
            <Button
              key={priority.value}
              variant="ghost"
              size="sm"
              className={`priority-choice priority-${priority.value} ${
                draft.priority === priority.value ? "chosen" : ""
              }`}
              onClick={() => {
                setDraft((current) => ({ ...current, priority: priority.value }));
                onUpdate(word.id, { priority: priority.value });
              }}
            >
              <span lang="fa" dir="rtl">
                {priority.label}
              </span>
              {draft.priority === priority.value && <Check />}
            </Button>
          ))}
        </div>

        {word.sourceUrl && sourceHost && (
          <a className="source-link" href={word.sourceUrl} target="_blank" rel="noreferrer">
            <ExternalLink size={14} />
            Saved from {sourceHost}
          </a>
        )}

        <div className="detail-actions">
          <Button variant="outline" onClick={() => onSpeak(word.word)}>
            <Volume2 />
            Listen
          </Button>
          <Button onClick={save} disabled={!dirty}>
            <Check />
            Save changes
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
