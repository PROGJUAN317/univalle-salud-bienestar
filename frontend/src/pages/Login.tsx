import { FormEvent, useState } from "react";
import { Field, Icon, Logo } from "@/components/ui";
import { useAuth } from "@/auth/AuthContext";
import { ApiError } from "@/lib/api";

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
  const { iniciarSesion } = useAuth();
  const [tipo, setTipo] = useState(inicial?.tipo_documento ?? "CC");
  const [numero, setNumero] = useState(inicial?.numero_documento ?? "");
  const [contrasena, setContrasena] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setEnviando(true);
    try {
      await iniciarSesion(tipo, numero.trim(), contrasena);
      // Al quedar autenticado, App muestra la aplicación; no hay que navegar a mano.
    } catch (err) {
      if (err instanceof ApiError) {
        // 400 trae el mensaje por campo; 401/429/red traen un mensaje general.
        setError(err.detalles[0]?.mensaje ?? err.message);
      } else {
        setError("Ocurrió un error inesperado. Intenta de nuevo.");
      }
      setEnviando(false);
    }
  }

  return (
    <main className="auth-page">
      <header className="auth-header">
        <Logo />
        <div>
          <span>¿Aún no tienes cuenta?</span>
          <button className="btn secondary" type="button" onClick={onRegister}>Registrarse</button>
        </div>
      </header>
      <section className="auth-stage">
        <div className="auth-decoration decoration-left"><span /><span /><span /></div>
        <div className="auth-decoration decoration-right"><span /><span /></div>
        <form className="auth-card" onSubmit={submit}>
          <div className="auth-mark"><img src="/assets/bc385.svg" alt="" /></div>
          <p className="eyebrow">Bienvenido de nuevo</p>
          <h1>Inicia sesión</h1>
          <p className="muted">Ingresa tus datos para continuar.</p>
          {aviso && <p className="feedback-note" role="status" style={{ margin: "16px 0 0" }}>{aviso}</p>}
          <div className="form-grid">
            <Field label="Tipo de documento">
              <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
                {TIPOS_DOCUMENTO.map(([valor, etiqueta]) => <option key={valor} value={valor}>{etiqueta}</option>)}
              </select>
            </Field>
            <Field label="Número de documento">
              <input required minLength={4} maxLength={20} value={numero} onChange={(e) => setNumero(e.target.value)} autoComplete="username" placeholder="Escribe tu número" />
            </Field>
            <Field label="Contraseña">
              <input required type="password" value={contrasena} onChange={(e) => setContrasena(e.target.value)} autoComplete="current-password" placeholder="Tu contraseña" />
            </Field>
          </div>
          {error && <p className="error-note" role="alert">{error}</p>}
          <button className="btn primary full" type="submit" disabled={enviando}>{enviando ? "Ingresando…" : <>Ingresar <Icon name="arrow" /></>}</button>
          <a className="help-contact" href="mailto:bienestar.tulua@correounivalle.edu.co">
            <span><Icon name="mail" size={18} /></span>
            <span><small>Correo de Bienestar</small>bienestar.tulua@correounivalle.edu.co</span>
          </a>
        </form>
      </section>
    </main>
  );
}
