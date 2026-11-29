import { useState } from "react";
import { CalendarDays, ChevronDown, Flag, Hash, Inbox } from "lucide-react";
import {
  addDays,
  today,
  type Entity,
  type Project,
  type Task,
} from "@pulso/shared";

const priorities = ["Urgente", "Alta", "Media", "Normal"];
const frequencies = [
  ["day", "Día", "Cada día"],
  ["weekday", "Día laborable", "Cada día laborable"],
  ["week", "Semana", "Cada semana"],
  ["month", "Mes", "Cada mes"],
  ["year", "Año", "Cada año"],
] as const;

export function TaskPlanning({
  task,
  projects,
  patch,
  formatDate,
}: {
  task: Task;
  projects: Entity<Project>[];
  patch: (values: Partial<Task>) => void;
  formatDate: (date: string) => string;
}) {
  const [panel, setPanel] = useState<"project" | "priority" | "date" | null>(
    null,
  );
  const [search, setSearch] = useState("");
  const [custom, setCustom] = useState(false);
  const currentProject = projects.find(
    (project) => project.id === task.projectId,
  );
  const rule = task.recurrence;
  const date = today();
  const start = task.scheduledDate;
  const setStart = (scheduledDate: string | null) =>
    patch({
      scheduledDate,
      recurrence:
        scheduledDate && rule
          ? { ...rule, anchorDay: Number(scheduledDate.slice(-2)) }
          : null,
      scheduledTime: scheduledDate ? task.scheduledTime : null,
    });
  const setRepeat = (
    frequency: NonNullable<Task["recurrence"]>["frequency"],
    interval = 1,
  ) => {
    const scheduledDate = start ?? date;
    patch({
      scheduledDate,
      recurrence: {
        frequency,
        interval,
        anchor: rule?.anchor ?? "calendar",
        anchorDay: Number(scheduledDate.slice(-2)),
      },
    });
  };
  const label = start
    ? formatDate(start) + (task.scheduledTime ? " · " + task.scheduledTime : "")
    : "Sin fecha de inicio";
  return (
    <div
      className="task-planning"
      onKeyDown={(event) => {
        if (event.key === "Escape" && panel) {
          event.stopPropagation();
          event.preventDefault();
          setPanel(null);
          event.currentTarget
            .querySelector<HTMLButtonElement>('[aria-expanded="true"]')
            ?.focus();
        }
      }}
    >
      <div>
        <button
          type="button"
          className="planning-trigger"
          aria-expanded={panel === "project"}
          disabled={!!task.parentId}
          onClick={() => {
            setSearch("");
            setPanel(panel === "project" ? null : "project");
          }}
        >
          <Hash size={16} />
          <span>
            <small>Proyecto</small>
            {currentProject?.data.name ?? "Proyecto"}
          </span>
          <ChevronDown size={16} />
        </button>
        {panel === "project" && (
          <div className="planning-panel">
            <input
              type="search"
              aria-label="Buscar proyecto"
              placeholder="Buscar proyecto"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <div className="planning-options">
              {projects
                .filter(
                  (p) =>
                    (!p.data.archived || p.id === task.projectId) &&
                    p.data.name
                      .toLocaleLowerCase()
                      .includes(search.trim().toLocaleLowerCase()),
                )
                .map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    aria-pressed={p.id === task.projectId}
                    onClick={() => {
                      if (p.id !== task.projectId)
                        patch({ projectId: p.id, sectionId: null });
                      setPanel(null);
                    }}
                  >
                    {p.data.isInbox ? (
                      <Inbox size={16} />
                    ) : (
                      <Hash size={16} style={{ color: p.data.color }} />
                    )}
                    {p.data.name}
                  </button>
                ))}
            </div>
          </div>
        )}
      </div>
      <div>
        <button
          type="button"
          className="planning-trigger"
          aria-expanded={panel === "date"}
          onClick={() => setPanel(panel === "date" ? null : "date")}
        >
          <CalendarDays size={16} />
          <span>
            <small>Planificación</small>
            {label}
            {task.deadline && (
              <small>Entrega: {formatDate(task.deadline)}</small>
            )}
            {rule && (
              <small>
                {rule.interval === 1
                  ? frequencies.find(([key]) => key === rule.frequency)?.[2]
                  : `Repetición cada ${rule.interval} · ${frequencies.find(([key]) => key === rule.frequency)?.[1]}`}
              </small>
            )}
          </span>
          <ChevronDown size={16} />
        </button>
        {panel === "date" && (
          <div className="planning-panel">
            <div className="planning-shortcuts">
              <button
                type="button"
                className="text-button"
                onClick={() => setStart(date)}
              >
                Hoy
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => setStart(addDays(date, 1))}
              >
                Mañana
              </button>
              {start && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setStart(null)}
                >
                  Quitar inicio
                </button>
              )}
            </div>
            <label>
              Fecha para hacerla
              <input
                type="date"
                value={start ?? ""}
                onChange={(event) => setStart(event.target.value || null)}
              />
            </label>
            {start && (
              <label>
                Hora de inicio (opcional)
                <input
                  type="time"
                  value={task.scheduledTime ?? ""}
                  onChange={(event) =>
                    patch({ scheduledTime: event.target.value || null })
                  }
                />
              </label>
            )}
            <label>
              Fecha de entrega
              <input
                type="date"
                value={task.deadline ?? ""}
                onChange={(event) =>
                  patch({ deadline: event.target.value || null })
                }
              />
            </label>
            {task.deadline && (
              <button
                type="button"
                className="text-button"
                onClick={() => patch({ deadline: null })}
              >
                Quitar entrega
              </button>
            )}
            <label>
              Repetir
              <select
                value={
                  custom || (rule && rule.interval !== 1)
                    ? "custom"
                    : (rule?.frequency ?? "")
                }
                onChange={(event) => {
                  const value = event.target.value;
                  setCustom(value === "custom");
                  if (!value) patch({ recurrence: null });
                  else if (value === "custom") {
                    if (!rule) setRepeat("day", 2);
                  } else
                    setRepeat(
                      value as NonNullable<Task["recurrence"]>["frequency"],
                    );
                }}
              >
                <option value="">No se repite</option>
                {frequencies.map(([key, , text]) => (
                  <option key={key} value={key}>
                    {text}
                  </option>
                ))}
                <option value="custom">Personalizada</option>
              </select>
            </label>
            {rule && (custom || rule.interval !== 1) && (
              <>
                <label>
                  Frecuencia
                  <select
                    value={rule.frequency}
                    onChange={(event) =>
                      setRepeat(
                        event.target.value as typeof rule.frequency,
                        rule.interval,
                      )
                    }
                  >
                    {frequencies.map(([key, text]) => (
                      <option key={key} value={key}>
                        {text}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Intervalo
                  <input
                    type="number"
                    min={1}
                    max={365}
                    required
                    value={rule.interval || ""}
                    onChange={(event) =>
                      patch({
                        recurrence: {
                          ...rule,
                          interval: Number(event.target.value),
                        },
                      })
                    }
                  />
                </label>
              </>
            )}
            {rule && (
              <label>
                Contar desde
                <select
                  value={rule.anchor}
                  onChange={(event) =>
                    patch({
                      recurrence: {
                        ...rule,
                        anchor: event.target.value as typeof rule.anchor,
                      },
                    })
                  }
                >
                  <option value="calendar">La fecha programada</option>
                  <option value="completion">Cuando la complete</option>
                </select>
              </label>
            )}
          </div>
        )}
      </div>
      <div>
        <button
          type="button"
          className="planning-trigger"
          aria-expanded={panel === "priority"}
          onClick={() => setPanel(panel === "priority" ? null : "priority")}
        >
          <Flag size={16} className={`planning-priority p${task.priority}`} />
          <span>
            <small>Prioridad</small>P{task.priority} ·{" "}
            {priorities[task.priority - 1]}
          </span>
          <ChevronDown size={16} />
        </button>
        {panel === "priority" && (
          <div className="planning-panel planning-options">
            {priorities.map((name, index) => (
              <button
                key={name}
                type="button"
                aria-pressed={task.priority === index + 1}
                onClick={() => {
                  patch({ priority: index + 1 });
                  setPanel(null);
                }}
              >
                <Flag size={16} className={`planning-priority p${index + 1}`} />{" "}
                P{index + 1} · {name}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
