import { useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { EstadoVacio, Field, Icon } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { mensajeDeError, seAtiendeGlobalmente } from "@/lib/errores";
import { iniciales } from "@/lib/nombres";
import type { BuscarUsuariosRespuesta, UsuarioEncontrado } from "@/lib/types";
import { validarNumeroDocumento } from "@/lib/validadores";

/** Búsqueda por documento exacto (solo administradores). Cada pantalla decide qué acciones ofrece. */
function BuscadorPersonas({ titulo, descripcion, acciones, onBuscar }: {
  titulo: string;
  descripcion: string;
  acciones: (persona: UsuarioEncontrado) => ReactNode;
  onBuscar?: () => void;
}) {
  const campo = useRef<HTMLInputElement>(null);
  const enCurso = useRef(false);
  const [documento, setDocumento] = useState("");
  const [errorCampo, setErrorCampo] = useState<string>();
  const [errorGeneral, setErrorGeneral] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [personas, setPersonas] = useState<UsuarioEncontrado[] | null>(null);

  function rechazar(mensaje: string) {
    setErrorCampo(mensaje);
    campo.current?.focus();
  }

  async function buscar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enCurso.current) return;
    const numero = documento.trim();
    setErrorCampo(undefined);
    setErrorGeneral("");
    setPersonas(null);
    onBuscar?.();
    const invalido = validarNumeroDocumento(numero);
    if (invalido) return rechazar(invalido);

    enCurso.current = true;
    setBuscando(true);
    try {
      const { usuarios } = await api.get<BuscarUsuariosRespuesta>(`/usuarios?documento=${encodeURIComponent(numero)}`);
      setPersonas(usuarios);
    } catch (error) {
      if (seAtiendeGlobalmente(error)) return;
      const delCampo = error instanceof ApiError ? error.mensajeDe("documento") : undefined;
      if (delCampo) rechazar(delCampo);
      else setErrorGeneral(mensajeDeError(error, "No se pudo buscar a la persona. Intenta de nuevo."));
    } finally {
      enCurso.current = false;
      setBuscando(false);
    }
  }

  return (
    <section className="surface search-person">
      <h2>{titulo}</h2>
      <p>{descripcion}</p>
      <form onSubmit={(event) => void buscar(event)} noValidate autoComplete="off" role="search">
        <div className="search-line">
          <Field label="Número de documento" error={errorCampo}>
            <input
              ref={campo}
              name="documento"
              required
              placeholder="Número completo, sin puntos"
              value={documento}
              onChange={(event) => setDocumento(event.target.value)}
            />
          </Field>
          <button className="btn primary" type="submit" disabled={buscando}>
            <Icon name="search" /> {buscando ? "Buscando…" : "Buscar"}
          </button>
        </div>
      </form>
      {errorGeneral && <p className="error-note" role="alert">{errorGeneral}</p>}
      <div role="status">
        {personas?.length === 0 && (
          <EstadoVacio compacto mensaje="No hay ninguna cuenta con ese número de documento." />
        )}
        {personas?.map((persona) => (
          <div className="search-result" key={persona.id}>
            <span className="avatar pale" aria-hidden="true">{iniciales(persona.nombre_completo)}</span>
            <div>
              <strong>{persona.nombre_completo}</strong>
              <span>{persona.tipo_documento} · {persona.numero_documento}</span>
            </div>
            <div className="search-actions">{acciones(persona)}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default BuscadorPersonas;
