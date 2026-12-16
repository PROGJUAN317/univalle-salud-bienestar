import { FormEvent, useEffect, useRef, useState } from "react";
import { useAuth } from "@/auth/AuthContext";
import CampoContrasena from "@/components/CampoContrasena";
import { Modal } from "@/components/ui";
import { sesion } from "@/lib/api";
import { mensajeDeError } from "@/lib/errores";
import { expiracionDe } from "@/lib/token";

const ANTICIPACION = 5 * 60_000;
const REVISAR_CADA = 10_000;

/**
 * Avisa antes de que venza la sesión y permite continuar sin perder lo escrito.
 * Es una franja y no un modal que se abra solo, para no interrumpir a quien está escribiendo.
 */
function AvisoSesion() {
  const { renovarSesion } = useAuth();
  const formulario = useRef<HTMLFormElement>(null);
  const [ahora, setAhora] = useState(Date.now);
  const [descartada, setDescartada] = useState<number | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [contrasena, setContrasena] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [renovada, setRenovada] = useState(false);

  useEffect(() => {
    const reloj = window.setInterval(() => setAhora(Date.now()), REVISAR_CADA);
    return () => window.clearInterval(reloj);
  }, []);

  const expira = expiracionDe(sesion.leer());
  const avisar = expira !== null && expira - ahora <= ANTICIPACION && descartada !== expira;
  const termino = expira !== null && expira <= ahora;

  function cerrar() {
    if (enviando) return;
    setAbierto(false);
    setContrasena("");
    setError("");
  }

  function mostrarError(mensaje: string) {
    setError(mensaje);
    const campo = formulario.current?.elements.namedItem("contrasena_sesion");
    if (campo instanceof HTMLElement) campo.focus();
  }

  async function continuar(evento: FormEvent) {
    evento.preventDefault();
    if (enviando) return;
    if (!contrasena) return mostrarError("Escribe tu contraseña.");
    setEnviando(true);
    setError("");
    try {
      await renovarSesion(contrasena);
      setContrasena("");
      setAbierto(false);
      setRenovada(true);
    } catch (fallo) {
      mostrarError(mensajeDeError(fallo, "No se pudo renovar la sesión. Intenta de nuevo."));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <span className="sr-only" aria-live="polite">{renovada && !avisar ? "Tu sesión continúa activa." : ""}</span>
      {avisar && (
        <div className="aviso-sesion">
          <p role="alert">
            {termino
              ? "Tu sesión terminó. Confirma tu contraseña para seguir sin perder lo que escribiste."
              : "Tu sesión terminará en menos de 5 minutos."}
          </p>
          <div>
            <button type="button" className="btn secondary" onClick={() => setDescartada(expira)}>Ahora no</button>
            <button type="button" className="btn primary" onClick={() => { setRenovada(false); setAbierto(true); }}>Seguir conectado</button>
          </div>
        </div>
      )}
      {abierto && (
        <Modal title="Seguir conectado" onClose={cerrar}>
          <p>Confirma tu contraseña para continuar. La pantalla en la que estás no cambiará.</p>
          <form ref={formulario} className="form-grid" noValidate onSubmit={(evento) => void continuar(evento)}>
            <CampoContrasena
              label="Contraseña"
              name="contrasena_sesion"
              autoComplete="current-password"
              required
              error={error}
              value={contrasena}
              onChange={(evento) => setContrasena(evento.target.value)}
            />
            <div className="form-actions">
              <button type="button" className="btn secondary" disabled={enviando} onClick={cerrar}>Volver</button>
              <button type="submit" className="btn primary" disabled={enviando}>{enviando ? "Confirmando…" : "Confirmar"}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

export default AvisoSesion;
