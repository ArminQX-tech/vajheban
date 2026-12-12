import { BookOpen } from "lucide-react";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand">
      <span className="brand-mark">
        <BookOpen strokeWidth={2.1} />
      </span>
      <span className="brand-name">
        VocaVault
        {!compact && (
          <span className="brand-persian" lang="fa" dir="rtl">
            واژه‌بان
          </span>
        )}
      </span>
    </div>
  );
}
