import { useEffect, useState } from "react";
import { addDays, today } from "@pulso/shared";
import { api, type SyncState } from "./store";

export function Avatar({
  name,
  photo,
}: {
  name: string;
  photo: string | null;
}) {
  return (
    <span className="avatar" aria-hidden="true">
      {photo ? <img src={photo} alt="" /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function PhotoSettings({
  photo,
  onChange,
}: {
  photo: string | null;
  onChange: (photo: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function update(file: File | null) {
    setBusy(true);
    setError("");
    try {
      let avatar = null;
      if (file) {
        if (
          !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
          file.size > 4 * 1024 * 1024
        )
          throw new Error("Elige una imagen JPG, PNG o WebP de hasta 4 MB.");
        const bitmap = await createImageBitmap(file);
        try {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 192;
          const context = canvas.getContext("2d");
          if (!context) throw new Error("No se pudo preparar la imagen.");
          const size = Math.min(bitmap.width, bitmap.height);
          context.fillStyle = "#fff";
          context.fillRect(0, 0, 192, 192);
          context.drawImage(
            bitmap,
            (bitmap.width - size) / 2,
            (bitmap.height - size) / 2,
            size,
            size,
            0,
            0,
            192,
            192,
          );
          avatar = canvas.toDataURL("image/jpeg", 0.85);
        } finally {
          bitmap.close();
        }
      }
      const result = await api("/profile/avatar", { avatar });
      onChange(result.avatar);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="settings-actions">
      <label className="secondary file-button">
        {busy ? "Guardando…" : "Cambiar foto"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void update(file);
          }}
        />
      </label>
      {photo && (
        <button
          type="button"
          className="text-button"
          disabled={busy}
          onClick={() => void update(null)}
        >
          Quitar foto
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export function Productivity({
  sync,
  goal,
  onSettings,
  onCompleted,
}: {
  sync: SyncState;
  goal: number;
  onSettings: () => void;
  onCompleted: () => void;
}) {
  const [mode, setMode] = useState<"day" | "week">("day");
  const [counts, setCounts] = useState<Record<string, number>>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (sync.mode !== "online") return;
    let active = true;
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    void api("/activity/history?" + new URLSearchParams({ zone }))
      .then(({ days }) => {
        if (active)
          setCounts(
            Object.fromEntries(
              days.map(({ day, count }: { day: string; count: number }) => [
                day,
                count,
              ]),
            ),
          );
      })
      .catch((error) => {
        if (active) setError(error.message);
      });
    return () => {
      active = false;
    };
  }, [sync]);
  const date = today();
  const weekday = (new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7;
  const week = addDays(date, -weekday);
  const weekly = mode === "week";
  const target = goal * (weekly ? 7 : 1);
  const format = new Intl.DateTimeFormat("es", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const rows = Array.from({ length: weekly ? 8 : 7 }, (_, index) => {
    const start = addDays(weekly ? week : date, -index * (weekly ? 7 : 1));
    const count = Array.from(
      { length: weekly ? 7 : 1 },
      (_, offset) => counts?.[addDays(start, offset)] ?? 0,
    ).reduce((sum, value) => sum + value, 0);
    return {
      start,
      count,
      label:
        index === 0
          ? weekly
            ? "Esta semana"
            : "Hoy"
          : format.format(new Date(start + "T12:00:00Z")),
    };
  });
  const scale = Math.max(target, ...rows.map(({ count }) => count));
  return (
    <section className="productivity">
      <div className="settings-actions" aria-label="Periodo">
        <button
          className={weekly ? "secondary" : "primary"}
          aria-pressed={!weekly}
          onClick={() => setMode("day")}
        >
          Diaria
        </button>
        <button
          className={weekly ? "primary" : "secondary"}
          aria-pressed={weekly}
          onClick={() => setMode("week")}
        >
          Semanal
        </button>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : !counts ? (
        <p role="status">Cargando tareas completadas…</p>
      ) : (
        <>
          <p>
            <strong>
              {rows[0].count} de {target} tareas
            </strong>{" "}
            {weekly ? "esta semana" : "hoy"}
          </p>
          <h3>{weekly ? "Últimas 8 semanas" : "Últimos 7 días"}</h3>
          <ul className="productivity-chart">
            {rows.map(({ start, count, label }) => (
              <li key={start}>
                <span>{label}</span>
                <progress max={scale} value={count} aria-label={label} />
                <strong>{count}</strong>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="settings-actions">
        <button className="text-button" onClick={onSettings}>
          Editar meta diaria
        </button>
        <button className="text-button" onClick={onCompleted}>
          Ver tareas completadas
        </button>
      </div>
    </section>
  );
}
