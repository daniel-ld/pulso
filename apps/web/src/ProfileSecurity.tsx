import { useEffect, useState, type FormEvent } from "react";
import { api } from "./store";

export function ProfileSecurity() {
  const [status, setStatus] = useState<{
    enabled: boolean;
    hasRecovery: boolean;
  }>();
  const [action, setAction] = useState("password");
  const [secret, setSecret] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api("/profile/security")
      .then(setStatus)
      .catch((error) => setError(error.message));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    if (body.nextPassword !== body.confirmPassword) {
      setError("Las contraseñas nuevas deben coincidir.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await api("/profile/security", {
        action,
        password: body.password,
        nextPassword: body.nextPassword,
        otp: body.otp || undefined,
      });
      form.reset();
      if (result.secret) {
        setSecret(result.secret);
        setAction("enable");
      } else {
        setSecret("");
        setRecoveryCode(result.recoveryCode ?? "");
        setAction("password");
        setMessage(
          action === "password"
            ? "Contraseña actualizada."
            : action === "enable"
              ? "Autenticación de dos factores activada."
              : action === "disable"
                ? "Autenticación de dos factores desactivada."
                : "Código de recuperación generado.",
        );
      }
      setStatus(await api("/profile/security"));
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="profile-security">
      <h3>Seguridad</h3>
      {status && (
        <>
          <p>
            Autenticación de dos factores:{" "}
            {status.enabled ? "activa" : "desactivada"}.
          </p>
          <p>
            Código de recuperación:{" "}
            {status.hasRecovery ? "configurado" : "sin configurar"}.
          </p>
          <form onSubmit={submit}>
            {action === "enable" ? (
              <p>
                Añade esta clave a tu app autenticadora como cuenta basada en
                tiempo y escribe el código de seis dígitos:{" "}
                <code>{secret}</code>
              </p>
            ) : (
              <label>
                Acción de seguridad
                <select
                  value={action}
                  onChange={(event) => setAction(event.target.value)}
                  disabled={busy}
                >
                  <option value="password">Cambiar contraseña</option>
                  <option value="recovery">
                    Generar código de recuperación
                  </option>
                  {status.enabled ? (
                    <option value="disable">Desactivar dos factores</option>
                  ) : (
                    <option value="begin" disabled={!status.hasRecovery}>
                      Configurar dos factores
                    </option>
                  )}
                </select>
              </label>
            )}
            <label>
              Contraseña actual
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                minLength={12}
                maxLength={128}
                required
              />
            </label>
            {action === "password" && (
              <>
                <label>
                  Contraseña nueva
                  <input
                    name="nextPassword"
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
                    maxLength={128}
                    required
                  />
                </label>
                <label>
                  Confirma la contraseña nueva
                  <input
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
                    maxLength={128}
                    required
                  />
                </label>
              </>
            )}
            {(status.enabled || action === "enable") && (
              <label>
                Código de tu app autenticadora
                <input
                  name="otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  required
                />
              </label>
            )}
            {action === "recovery" && (
              <p>
                Guarda el código en tu gestor de contraseñas. Al generar uno
                nuevo, el anterior deja de funcionar.
              </p>
            )}
            <button className="primary" disabled={busy}>
              {busy
                ? "Guardando…"
                : action === "enable"
                  ? "Activar dos factores"
                  : "Continuar"}
            </button>
            {action === "enable" && (
              <button
                className="text-button"
                type="button"
                disabled={busy}
                onClick={() => {
                  setAction("password");
                  setSecret("");
                }}
              >
                Cancelar
              </button>
            )}
          </form>
        </>
      )}
      {message && <p role="status">{message}</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {recoveryCode && (
        <div>
          <p>
            Copia este código. Solo se muestra aquí y se puede usar una vez.
          </p>
          <code>{recoveryCode}</code>
        </div>
      )}
    </section>
  );
}
