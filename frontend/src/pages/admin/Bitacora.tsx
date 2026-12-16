import { useState } from "react";
import type { FormEvent } from "react";
import { EstadoCarga, EstadoError, EstadoVacio, Field, PageTitle } from "@/components/ui";
import type { AuditoriaRespuesta, RegistroAuditoria } from "@/lib/types";
import { useConsulta } from "@/lib/useConsulta";

const LIMITE = 20;

const ACCIONES: Record<string, string> = {
  "usuario.crear": "Cuenta creada",
  "usuario.cambiar_rol": "Cambio de rol",
  "usuario.cambiar_estado": "Cuenta activada o desactivada",
  "profesional.crear": "Profesional creado",
  "cita.agendar": "Cita agendada",
  "cita.reprogramar": "Cita reprogramada",
  "cita.cancelar": "Cita cancelada",
  "evento.crear": "Evento creado",
  "evento.editar": "Evento editado",
  "evento.cancelar": "Evento cancelado",
  "inscripcion.crear": "Inscripción creada",
  "inscripcion.cancelar": "Inscripción cancelada",
};

const ORIGENES = { autogestion: "Autogestión", administrativa: "Administrativa" };

const SIN_FILTROS = { accion: "", desde: "", hasta: "" };

const formatoFecha = new Intl.DateTimeFormat("es-CO", {
  day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Bogota",
});

const persona = (id: string | null, nombre: string | null) =>
  nombre ?? (id === null ? "No aplica" : `Cuenta n.º ${id}`);

function Bitacora() {
  const [borrador, setBorrador] = useState(SIN_FILTROS);
  const [consulta, setConsulta] = useState({ ...SIN_FILTROS, pagina: 1 });
  const [errorRango, setErrorRango] = useState<string>();

  const parametros = new URLSearchParams({ pagina: String(consulta.pagina), limite: String(LIMITE) });
  for (const campo of ["accion", "desde", "hasta"] as const) {
    if (consulta[campo]) parametros.set(campo, consulta[campo]);
  }
  const { datos, error, reintentar } = useConsulta<AuditoriaRespuesta>(
    `/auditoria?${parametros}`,
    "No se pudo cargar la bitácora. Intenta de nuevo.",
  );
  const paginas = datos ? Math.max(1, Math.ceil(datos.total / datos.limite)) : 1;

  const cambiar = (campo: keyof typeof SIN_FILTROS, valor: string) => {
    setErrorRango(undefined);
    setBorrador((actual) => ({ ...actual, [campo]: valor }));
  };

  function filtrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (borrador.desde && borrador.hasta && borrador.desde > borrador.hasta) {
      setErrorRango("Debe ser igual o posterior a la fecha inicial.");
      return;
    }
    setConsulta({ ...borrador, pagina: 1 });
  }

  function limpiar() {
    setErrorRango(undefined);
    setBorrador(SIN_FILTROS);
    setConsulta({ ...SIN_FILTROS, pagina: 1 });
  }

  return (
    <>
      <PageTitle
        eyebrow="Administración"
        title="Bitácora"
        description="Quién hizo cada cambio en cuentas, citas, eventos e inscripciones. No incluye el motivo de las citas ni contraseñas."
      />
      <form className="surface bitacora-filtros" onSubmit={filtrar} noValidate>
        <Field label="Acción">
          <select value={borrador.accion} onChange={(event) => cambiar("accion", event.target.value)}>
            <option value="">Todas</option>
            {Object.entries(ACCIONES).map(([id, texto]) => <option key={id} value={id}>{texto}</option>)}
          </select>
        </Field>
        <Field label="Desde">
          <input type="date" value={borrador.desde} onChange={(event) => cambiar("desde", event.target.value)} />
        </Field>
        <Field label="Hasta" error={errorRango}>
          <input type="date" value={borrador.hasta} onChange={(event) => cambiar("hasta", event.target.value)} />
        </Field>
        <div className="bitacora-botones">
          <button className="btn primary" type="submit">Filtrar</button>
          <button className="btn secondary" type="button" onClick={limpiar}>Limpiar</button>
        </div>
      </form>
      {error && <EstadoError mensaje={error} onReintentar={reintentar} />}
      {!error && !datos && <EstadoCarga mensaje="Cargando los registros…" />}
      {datos?.registros.length === 0 && (
        <EstadoVacio titulo="Sin registros" mensaje="No hay registros con estos filtros." />
      )}
      {datos && datos.registros.length > 0 && (
        <>
          <Tabla registros={datos.registros} />
          <nav className="form-actions" aria-label="Paginación de la bitácora">
            <button
              type="button"
              className="btn secondary"
              disabled={consulta.pagina <= 1}
              onClick={() => setConsulta((actual) => ({ ...actual, pagina: actual.pagina - 1 }))}
            >
              Página anterior
            </button>
            <span aria-live="polite">Página {consulta.pagina} de {paginas}</span>
            <button
              type="button"
              className="btn secondary"
              disabled={consulta.pagina >= paginas}
              onClick={() => setConsulta((actual) => ({ ...actual, pagina: actual.pagina + 1 }))}
            >
              Página siguiente
            </button>
          </nav>
        </>
      )}
    </>
  );
}

function Tabla({ registros }: { registros: RegistroAuditoria[] }) {
  return (
    <div className="surface table-wrap bitacora-tabla" role="region" aria-label="Registros de la bitácora" tabIndex={0}>
      <table>
        <caption className="sr-only">Registros de la bitácora, del más reciente al más antiguo</caption>
        <thead>
          <tr>
            <th scope="col">Fecha y hora</th>
            <th scope="col">Acción</th>
            <th scope="col">Realizada por</th>
            <th scope="col">Persona afectada</th>
            <th scope="col">Origen</th>
          </tr>
        </thead>
        <tbody>
          {registros.map((registro) => (
            <tr key={registro.id}>
              <td><time dateTime={registro.ocurrido_en}>{formatoFecha.format(new Date(registro.ocurrido_en))}</time></td>
              <td>{ACCIONES[registro.accion] ?? registro.accion}</td>
              <td>{persona(registro.actor_id, registro.actor_nombre)}</td>
              <td>{persona(registro.titular_id, registro.titular_nombre)}</td>
              <td>{ORIGENES[registro.origen]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default Bitacora;
