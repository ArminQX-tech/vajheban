import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Compact header pill that pauses the page selection chip while leaving the
 * popup and dashboard usable so the user can turn it back on at any time.
 */
export function ExtensionToggle({
  enabled,
  onToggle,
  disabled = false,
}: {
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  disabled?: boolean;
}) {
  const label = enabled ? "خاموش کردن افزونه" : "روشن کردن افزونه";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={label}
          title={label}
          className="extension-toggle"
          disabled={disabled}
          onClick={() => onToggle(!enabled)}
        />
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}
