import { useState } from "react";
import { Icon } from "@/components/ui";
import type { Page } from "@/lib/types";

function WellbeingAssistant({ setPage, onClose, onEscape }: {
  setPage: (page: Page) => void;
  onClose: () => void;
  onEscape: () => void;
}) {
  const [reply, setReply] = useState("Hola, soy Nexo. Puedo ayudarte a encontrar una cita, un evento o una opción dentro de la plataforma.");
  const suggestions = [
    ["Quiero agendar una cita", "agendar" as Page],
    ["Ver eventos disponibles", "eventos" as Page],
    ["¿Cuál es el horario?", null],
  ] as const;
  function choose(label: string, destination: Page | null) {
    if (destination) {
      setReply(`Claro. Te llevaré a ${destination === "agendar" ? "agendar una cita" : "los eventos disponibles"}.`);
      window.setTimeout(() => { setPage(destination); onClose(); }, 450);
    } else {
      setReply("La atención es de lunes a sábado, de 10:00 a 20:00. Las citas empiezan en punto y duran una hora.");
    }
  }
  return (
    <aside
      className="assistant-panel"
      aria-label="Asistente Nexo"
      onKeyDown={(event) => { if (event.key === "Escape") onEscape(); }}
    >
      <div className="assistant-head">
        <span className="assistant-avatar"><img src="/assets/bc385.svg" alt="" /></span>
        <div><strong>Nexo te orienta</strong><small>Asistente de bienestar</small></div>
        <span className="online"><i /> En línea</span>
      </div>
      <div className="assistant-conversation">
        <p role="status">{reply}</p>
        <div className="assistant-suggestions">
          {suggestions.map(([label, destination]) => <button type="button" key={label} onClick={() => choose(label, destination)}>{label}<Icon name="arrow" size={16} /></button>)}
        </div>
      </div>
      <p className="assistant-note">Te ayudo a navegar la plataforma. No reemplazo la atención de un profesional.</p>
    </aside>
  );
}

export default WellbeingAssistant;
