import { formatDateTime, staleHours, useStatus } from "@/lib/status";
import { t } from "@/lib/i18n";

// Shown only when the last check is old: the page must not look live when the radar stopped.
export function StaleBanner() {
  const load = useStatus();
  if (load.status !== "ready") return null;
  const hours = staleHours(load.data);
  if (hours === null) return null;
  const when = formatDateTime(load.data.summary.last_check_at || load.data.generated_at);
  return (
    <div role="status" className="relative z-40 mt-20 border-b border-amber-500/40 bg-amber-500/10 px-6 py-3 text-center text-sm">
      <strong className="font-medium">{t("Datos desactualizados:", "Stale data:")}</strong>{" "}
      {t(
        `el último chequeo fue el ${when} (hace ${hours} h). El radar revisa cada hora; estamos revisando qué pasó. Los estados de abajo pueden no reflejar la situación actual.`,
        `the last check was on ${when} (${hours} h ago). The radar checks every hour; we are looking into it. The statuses below may not reflect the current situation.`,
      )}
    </div>
  );
}
