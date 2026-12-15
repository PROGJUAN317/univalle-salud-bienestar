import { FormEvent, useEffect, useRef, useState } from "react";
import { EstadoError, EstadoSesionTerminada, Field, Icon, Logo } from "@/components/ui";
import BotonLecturaVoz from "@/components/BotonLecturaVoz";
import CampoContrasena from "@/components/CampoContrasena";
import { CORREO_BIENESTAR } from "@/components/AyudaContacto";
import { useAuth } from "@/auth/AuthContext";
import { ApiError } from "@/lib/api";
import { validarLogin } from "@/lib/validadores";

export const TIPOS_DOCUMENTO = [
  ["CC", "CC · Cédula de ciudadanía"],
  ["TI", "TI · Tarjeta de identidad"],
  ["CE", "CE · Cédula de extranjería"],
  ["PA", "PA · Pasaporte"],
] as const;

type Props = {
  onRegister: () => void;
  /** Mensaje de éxito (p. ej. tras crear la cuenta). */
  aviso?: string;
  /** Documento sugerido tras el registro. */
  inicial?: { tipo_documento: string; numero_documento: string };
};

export default function Login({ onRegister, aviso, inicial }: Props) {
  const { iniciarSesion, sesionTerminada } = useAuth();
  const formulario = useRef<HTMLFormElement>(null);
  const [tipo, setTipo] = useState(inicial?.tipo_documento ?? "CC");
  const [numero, setNumero] = useState(inicial?.numero_documento ?? "");
  const [contrasena, setContrasena] = useState("");
  const [errorReintentable, setErrorReintentable] = useState(false);
  const [error, setError] = useState("");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [reintentarEn, setReintentarEn] = useState(0);

  useEffect(() => {
    if (reintentarEn <= 0) return;
    const temporizador = window.setTimeout(() => setReintentarEn((actual) => Math.max(0, actual - 1)), 1000);
    return () => window.clearTimeout(temporizador);
  }, [reintentarEn]);

  function enfocarPrimerError(porCampo: Record<string, string>) {
    const primerCampo = ["tipo_documento", "numero_documento", "contrasena"].find((campo) => porCampo[campo]);
    if (!primerCampo) return;
    const elemento = formulario.current?.elements.namedItem(primerCampo);
    if (elemento instanceof HTMLElement) elemento.focus();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setErrorReintentable(false);
    if (enviando || reintentarEn > 0) return;
    const locales = validarLogin({ tipo_documento: tipo, numero_documento: numero, contrasena });
    setErrores(locales);
    if (Object.keys(locales).length) {
      enfocarPrimerError(locales);
      return;
    }
    setEnviando(true);
    try {
      await iniciarSesion(tipo, numero, contrasena);
      // Al quedar autenticado, App muestra la aplicación; no hay que navegar a mano.
        } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 400 && err.detalles.length) {
          const porCampo: Record<string, string> = {};
          for (const detalle of err.detalles) {
            porCampo[detalle.campo] ??= detalle.mensaje;
          }

          setErrores(porCampo);
          setError("");
          setErrorReintentable(false);
          enfocarPrimerError(porCampo);
        } else {
          setErrores({});
          setError(err.message);

          const reintentable =
            err.status === 0 || (err.status >= 500 && err.status < 600);

          setErrorReintentable(reintentable);

          if (err.status === 429) {
            setReintentarEn(err.reintentarEn ?? 0);
          }
        }
      } else {
        setError("Ocurrió un error inesperado. Intenta de nuevo.");
        setErrorReintentable(false);
      }

      setEnviando(false);
    }
  }

  return (
    <div className="auth-page">
      <header className="auth-header">
        <Logo />
        <div>
          <BotonLecturaVoz compacto />
          <span>¿Aún no tienes cuenta?</span>
          <button className="btn secondary" type="button" onClick={onRegister}>Registrarse</button>
        </div>
      </header>
      <main className="auth-stage">
        <div className="auth-decoration decoration-left"><span /><span /><span /></div>
        <div className="auth-decoration decoration-right"><span /><span /></div>
        <form ref={formulario} className="auth-card" onSubmit={submit} noValidate>
          <div className="auth-mark"><img src="/assets/bc385.svg" alt="" /></div>
          <p className="eyebrow">Bienvenido de nuevo</p>
          <h1>Inicia sesión</h1>
          <p className="muted">Ingresa tus datos para continuar. Todos los campos son obligatorios.</p>
          {sesionTerminada && <EstadoSesionTerminada />}
          {aviso && <p className="feedback-note" role="status" style={{ margin: "16px 0 0" }}>{aviso}</p>}
          <div className="form-grid">
            <Field label="Tipo de documento" error={errores.tipo_documento}>
              <select name="tipo_documento" aria-invalid={Boolean(errores.tipo_documento)} value={tipo} onChange={(e) => setTipo(e.target.value)}>
                {TIPOS_DOCUMENTO.map(([valor, etiqueta]) => <option key={valor} value={valor}>{etiqueta}</option>)}
              </select>
            </Field>
            <Field
              label="Número de documento"
              error={errores.numero_documento}
            >
              <input
                name="numero_documento"
                aria-invalid={Boolean(errores.numero_documento)}
                required
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
                autoComplete="username"
                placeholder="Escribe tu número"
              />
            </Field>
            <CampoContrasena label="Contraseña" error={errores.contrasena} name="contrasena" aria-invalid={Boolean(errores.contrasena)} required value={contrasena} onChange={(e) => setContrasena(e.target.value)} autoComplete="current-password" placeholder="Tu contraseña" />
          </div>
          {error && (
            errorReintentable ? (
              <EstadoError
                mensaje={error}
                onReintentar={() => formulario.current?.requestSubmit()}
              />
            ) : (
              <p className="error-note" role="alert">{error}</p>
            )
          )}
          {reintentarEn > 0 && (
            <div>
              <p role="status">
                Por seguridad, espera antes de intentar de nuevo.
              </p>
              <p aria-hidden="true">
                Podrás intentarlo de nuevo en {reintentarEn} segundos.
              </p>
             </div>
          )}
          <button className="btn primary full" type="submit" disabled={enviando || reintentarEn > 0}>{enviando ? "Ingresando…" : reintentarEn > 0 ? `Espera ${reintentarEn}s…` : <>Ingresar <Icon name="arrow" /></>}</button>
          <a className="help-contact" href={`mailto:${CORREO_BIENESTAR}`}>
            <span><Icon name="mail" size={18} /></span>
            <span><small>Correo de Bienestar</small>{CORREO_BIENESTAR}</span>
          </a>
        </form>
      </main>
    </div>
  );
}
