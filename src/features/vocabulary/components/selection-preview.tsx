import { useState } from "react";
import {
  Check,
  CheckCheck,
  ExternalLink,
  Globe,
  Leaf,
  MousePointer2,
  Plus,
  Volume2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { priorities, selectedWord, type Priority } from "../vocabulary";
import { toLocalDateString, wordsMatch } from "../storage";
import type { VocabularyVault } from "../use-vocabulary";
import { IconButton } from "./icon-button";

export function SelectionPreview({
  vault,
  tooltipOpen,
  onTooltipOpenChange,
  onSpeak,
}: {
  vault: VocabularyVault;
  tooltipOpen: boolean;
  onTooltipOpenChange: (open: boolean) => void;
  onSpeak: (word: string) => void;
}) {
  const [capturePriority, setCapturePriority] = useState<Priority>("medium");
  const saved = vault.words.some((word) => wordsMatch(word.word, selectedWord.word));

  const saveWord = async () => {
    if (saved) {
      toast("Ubiquitous is already in your vault.");
      return;
    }

    const result = await vault.addWord({
      word: selectedWord.word,
      pronunciation: selectedWord.pronunciation,
      pos: selectedWord.pos,
      translation: selectedWord.translation,
      context: selectedWord.context,
      priority: capturePriority,
      date: toLocalDateString(new Date()),
    });

    if (result.added) {
      toast.success("Ubiquitous saved to your vocabulary");
    } else {
      toast("Ubiquitous is already in your vault.");
    }
  };

  return (
    <div className="view-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow">CURIOSITY, CAPTURED</div>
          <h1>
            A word worth keeping<span className="heading-dot">.</span>
          </h1>
          <p>A small discovery in the middle of a good read.</p>
        </div>
        <span className="preview-label">
          <MousePointer2 size={15} />
          Selection preview
        </span>
      </div>

      <div className="article-stage">
        <div className="browser-bar">
          <div className="browser-dots">
            <span />
            <span />
            <span />
          </div>
          <span>
            <Globe size={13} />
            the-daily-reader.com / a-more-connected-world
          </span>
          <ExternalLink size={14} />
        </div>
        <article className="mock-article">
          <div className="article-category">
            THE DAILY READER <span>·</span> IDEAS &amp; CULTURE
          </div>
          <h2>A more connected world</h2>
          <div className="article-byline">
            By Emma Collins <span>·</span> 5 min read
          </div>
          <div className="article-divider" />
          <p>
            The way we live, work, and connect has changed more in the last two decades than at any
            other point in history. What once felt like science fiction is now simply part of an
            ordinary day.
          </p>
          <div className="selection-area">
            {tooltipOpen && (
              <div className="selection-tooltip">
                <div className="selection-heading">
                  <div>
                    <h3>
                      ubiquitous <span>(adj.)</span>
                    </h3>
                    <div className="phonetic">
                      {selectedWord.pronunciation}
                      <IconButton
                        label="Pronounce ubiquitous"
                        onClick={() => onSpeak("ubiquitous")}
                      >
                        <Volume2 />
                      </IconButton>
                    </div>
                  </div>
                  <IconButton
                    label="Close selection tooltip"
                    onClick={() => onTooltipOpenChange(false)}
                  >
                    <X />
                  </IconButton>
                </div>
                <p className="selection-translation persian" dir="rtl" lang="fa">
                  همه‌جا حاضر، فراگیر
                </p>
                <div className="selection-context">“{selectedWord.context}”</div>
                <div className="selection-priority">
                  <span>Priority</span>
                  <div>
                    {priorities.map((priority) => (
                      <Button
                        key={priority.value}
                        size="sm"
                        variant="ghost"
                        className={`priority-choice priority-${priority.value} ${
                          capturePriority === priority.value ? "chosen" : ""
                        }`}
                        onClick={() => setCapturePriority(priority.value)}
                        aria-pressed={capturePriority === priority.value}
                      >
                        <span className="priority-dot" />
                        <span lang="fa" dir="rtl">
                          {priority.label}
                        </span>
                        {capturePriority === priority.value && <Check size={12} />}
                      </Button>
                    ))}
                  </div>
                </div>
                <div className="selection-bottom">
                  <Button variant="ghost" onClick={() => onTooltipOpenChange(false)}>
                    Close
                  </Button>
                  <Button
                    onClick={saveWord}
                    className={saved ? "save-button saved" : "save-button"}
                  >
                    {saved ? <CheckCheck /> : <Plus />}
                    {saved ? "Saved to list" : "Save to List"}
                  </Button>
                </div>
              </div>
            )}
            <p>
              Technology has become{" "}
              <Button
                variant="ghost"
                className="selected-word"
                onClick={() => onTooltipOpenChange(true)}
              >
                ubiquitous
              </Button>{" "}
              in our everyday lives. From the devices in our pockets to the invisible networks
              connecting our cities, we are surrounded by tools that bring us closer together.
            </p>
          </div>
          <p>
            Yet in a world that moves so quickly, there is something valuable about slowing down.
            Noticing a new idea. Learning a new word. Finding a different way to see something
            familiar.
          </p>
          <div className="article-end">
            <Leaf size={19} />
            <span>The best discoveries often begin with a little curiosity.</span>
          </div>
        </article>
      </div>
    </div>
  );
}
