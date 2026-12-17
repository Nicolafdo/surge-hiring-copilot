"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface SkillsInputProps {
  value: string[];
  onChange: (skills: string[]) => void;
  maxSkills?: number;
  suggestions?: string[];
}

const DEFAULT_SUGGESTIONS = [
  "TypeScript",
  "React",
  "Next.js",
  "Node.js",
  "PostgreSQL",
  "Supabase",
  "Tailwind CSS",
  "Docker",
];

export default function SkillsInput({
  value,
  onChange,
  maxSkills = 20,
  suggestions = DEFAULT_SUGGESTIONS,
}: SkillsInputProps) {
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const atLimit = value.length >= maxSkills;

  function addTokens(raw: string) {
    const parts = raw
      .split(",")
      .map((s) => s.trim().replace(/\s+/g, " "))
      .filter(Boolean);

    if (parts.length === 0) return;

    const next = [...value];
    let added = 0;
    let skippedDup = false;
    let hitCap = false;

    for (const part of parts) {
      if (next.length >= maxSkills) {
        hitCap = true;
        break;
      }
      const exists = next.some(
        (existing) => existing.toLowerCase() === part.toLowerCase(),
      );
      if (exists) {
        skippedDup = true;
        continue;
      }
      next.push(part.slice(0, 40));
      added += 1;
    }

    if (added > 0) {
      onChange(next);
    }

    if (hitCap) {
      setNotice(`Maximum of ${maxSkills} skills reached.`);
    } else if (skippedDup && added === 0) {
      setNotice("Duplicate skill ignored.");
    } else {
      setNotice(null);
    }
  }

  function handleAdd() {
    if (!draft.trim()) return;
    addTokens(draft);
    setDraft("");
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      handleAdd();
    } else if (e.key === "Backspace" && !draft && value.length > 0) {
      onChange(value.slice(0, -1));
      setNotice(null);
    }
  }

  function removeSkill(skillToRemove: string) {
    onChange(value.filter((s) => s !== skillToRemove));
    setNotice(null);
  }

  const availableSuggestions = suggestions.filter(
    (s) => !value.some((v) => v.toLowerCase() === s.toLowerCase()),
  );

  return (
    <div className="space-y-3 rounded-lg border border-input bg-card/40 p-3.5">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={draft}
          disabled={atLimit}
          onChange={(e) => {
            setDraft(e.target.value);
            if (notice) setNotice(null);
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            atLimit
              ? `Limit of ${maxSkills} skills reached`
              : "Type a skill and press Enter (or paste comma-separated)"
          }
        />
        <Button
          type="button"
          variant="secondary"
          disabled={atLimit || !draft.trim()}
          onClick={handleAdd}
        >
          <Plus className="mr-1 h-4 w-4" />
          Add
        </Button>
      </div>

      {value.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {value.map((skill) => (
            <Badge
              key={skill}
              variant="secondary"
              className="gap-1 py-1 pl-2.5 pr-1.5 text-xs font-medium"
            >
              <span>{skill}</span>
              <button
                type="button"
                onClick={() => removeSkill(skill)}
                aria-label={`Remove ${skill}`}
                className="rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
          <button
            type="button"
            onClick={() => {
              onChange([]);
              setNotice(null);
            }}
            className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Clear all
          </button>
        </div>
      )}

      {!atLimit && availableSuggestions.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <p className="text-[11px] font-medium text-muted-foreground">
            Quick add
          </p>
          <div className="flex flex-wrap gap-1.5">
            {availableSuggestions.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => addTokens(item)}
                className="rounded-md border border-border/70 bg-background px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
              >
                + {item}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {notice ??
            `${value.length}/${maxSkills} skills. Duplicates are ignored.`}
        </span>
        {notice && (
          <span className="tabular-nums">
            {value.length}/{maxSkills}
          </span>
        )}
      </div>
    </div>
  );
}
