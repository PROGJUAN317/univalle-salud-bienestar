import { useEffect, useRef, useState } from "react";
import BuscadorPersonas from "@/components/BuscadorPersonas";
import { Icon, PageTitle } from "@/components/ui";
import type { UsuarioEncontrado } from "@/lib/types";
import Schedule from "./Schedule";

function Representation({ onVerCitas }: { onVerCitas: () => void }) {
  const [titular, setTitular] = useState<UsuarioEncontrado | null>(null);
  const [agendada, setAgendada] = useState(false);
  const aviso = useRef<HTMLDivElement>(null);

  // Al elegir a la persona o terminar cambia toda la pantalla: el foco va al aviso que lo explica.
  useEffect(() => { if (titular) aviso.current?.focus(); }, [titular, agendada]);

  const otraPersona = () => { setTitular(null); setAgendada(false); };

  if (!titular) {
    return (
      <>
        <PageTitle
          eyebrow="Administración"
          title="Agendar por alguien"
          description="Agenda una cita a nombre de otra persona."
        />
        <BuscadorPersonas
          titulo="¿Para quién es la cita?"
          descripcion="La persona debe tener una cuenta activa."
          acciones={(persona) => (
            <button
              className="btn primary"
              type="button"
              aria-label={`Agendar para ${persona.nombre_completo}, ${persona.tipo_documento}`}
              onClick={() => setTitular(persona)}
            >
              Agendar <Icon name="arrow" />
            </button>
          )}
        />
      </>
    );
  }

  if (agendada) {
    return (
      <>
        <PageTitle eyebrow="Administración" title="Cita agendada" description="La cita ya aparece en el listado de citas." />
        <div className="surface search-person" ref={aviso} tabIndex={-1} role="status">
          <h2>La cita quedó a nombre de {titular.nombre_completo}</h2>
          <p>{titular.tipo_documento} · {titular.numero_documento}</p>
          <div className="form-actions">
            <button className="btn secondary" type="button" onClick={otraPersona}>Agendar otra cita</button>
            <button className="btn primary" type="button" onClick={onVerCitas}>Ver citas</button>
          </div>
        </div>
      </>
    );
  }

  return (
    <Schedule
      role="administrador"
      titular={titular}
      onDone={() => setAgendada(true)}
      aviso={
        <div className="acting-note" ref={aviso} tabIndex={-1}>
          <Icon name="users" />
          <span>
            Agendas a nombre de <strong>{titular.nombre_completo}</strong> ({titular.tipo_documento} · {titular.numero_documento}).
          </span>
          <button className="btn secondary" type="button" onClick={otraPersona}>Cambiar persona</button>
        </div>
      }
    />
  );
}

export default Representation;
