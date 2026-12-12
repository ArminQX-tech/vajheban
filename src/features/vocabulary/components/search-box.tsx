import { Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";

import { IconButton } from "./icon-button";

export function SearchBox({
  query,
  onChange,
  placeholder = "Search words, translations, or context...",
}: {
  query: string;
  onChange: (query: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="search-field">
      <Search size={17} />
      <Input
        aria-label="Search vocabulary"
        value={query}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
      {query && (
        <IconButton label="Clear search" onClick={() => onChange("")}>
          <X />
        </IconButton>
      )}
    </div>
  );
}
