import { useState } from "react";
import AvisoVistaPrevia from "@/components/AvisoVistaPrevia";
import { Icon, Field, PageTitle, Modal, EstadoVacio } from "@/components/ui";

function Events({ admin = false }: { admin?: boolean }) {
  const [joined, setJoined] = useState<Set<number>>(() => new Set());
  const [eventMessage, setEventMessage] = useState("");
  const [create, setCreate] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [participantsFor, setParticipantsFor] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [events, setEvents] = useState([
    { name: "Pausa activa: muévete y respira", date: "17 MAY", time: "16:00", capacity: "5 de 20 cupos", fill: "25%", slot: "2025-05-17T16:00", participants: ["Camila Torres", "Juan David Ruiz", "Sara López", "Mateo Arias", "Valeria Gómez"], coding: false, full: false },
    { name: "Taller de manejo del estrés", date: "21 MAY", time: "14:00", capacity: "12 de 25 cupos", fill: "48%", slot: "2025-05-21T14:00", participants: ["Ana Sofía Torres", "Nicolás Díaz", "Laura Cárdenas"], coding: false, full: false },
    { name: "Vibe Coding: crea sin miedo", date: "23 MAY", time: "15:00", capacity: "8 de 20 cupos", fill: "40%", slot: "2025-05-23T15:00", participants: ["Daniela Gómez", "Samuel Rojas", "Juliana Paz"], coding: true, full: false },
    { name: "Club de caminantes", date: "25 MAY", time: "10:00", capacity: "Sin cupos", fill: "100%", slot: "2025-05-25T10:00", participants: ["María Camila", "Andrés López", "Sofía Medina"], coding: false, full: true },
  ]);
  const toggleEnrollment = (eventIndex: number) => {
    setEventMessage("");
    setJoined((current) => {
      const next = new Set(current);
      if (next.has(eventIndex)) {
        next.delete(eventIndex);
        setEventMessage(`Cancelaste tu inscripción a “${events[eventIndex].name}”.`);
        return next;
      }
      const conflict = [...current].some((index) => events[index]?.slot === events[eventIndex].slot);
      if (conflict) {
        setEventMessage("Ya estás inscrito en otro evento en la misma fecha y hora.");
        return current;
      }
      next.add(eventIndex);
      setEventMessage(`Tu inscripción a “${events[eventIndex].name}” fue confirmada.`);
      return next;
    });
  };
  const removeParticipant = (eventIndex: number, participantIndex: number) => {
    setEvents((current) => current.map((event, index) => index === eventIndex ? { ...event, participants: event.participants.filter((_, i) => i !== participantIndex) } : event));
  };
  return (
    <>
      <AvisoVistaPrevia />
      <PageTitle eyebrow="Bienestar Universitario" title={admin ? "Gestión de eventos" : "Eventos para ti"} description={admin ? "Crea, edita y consulta las actividades disponibles." : "Conecta, aprende y comparte con tu comunidad."} action={admin ? <button className="btn primary" onClick={() => setCreate(true)}><Icon name="plus" /> Crear evento</button> : undefined} />
      {!admin && eventMessage && <p className="feedback-note" role="status">{eventMessage}</p>}
      <div className="event-grid">
        {events.map((event, i) => <article className={`event-card ${event.coding ? "coding-event" : ""}`} key={event.name}><div className={`event-art art-${i}`}>{event.coding && <Icon name="code" size={34} />}<span>{event.date}</span></div><div className="event-body"><span className="tag">{event.coding ? "Creatividad digital" : "Bienestar"}</span><h3>{event.name}</h3><p><Icon name="clock" /> {event.time} · Sede Tuluá</p>
          {admin ? <>
            <div className="admin-event-meta"><span><Icon name="users" size={18} />{event.participants.length} participantes</span><span className="status active">Publicado</span></div>
            <div className="admin-event-actions"><button className="btn secondary" onClick={() => setEditing(i)}>Editar</button><button className="btn secondary" onClick={() => setParticipantsFor(i)}>Participantes</button><button className="icon-button delete-action" aria-label={`Eliminar ${event.name}`} onClick={() => setDeleting(i)}><Icon name="trash" /></button></div>
          </> : <>
            <div className="capacity"><span><i style={{ width: event.fill }} /></span><small>{event.capacity}</small></div>
            <button disabled={event.full} className={`btn full ${joined.has(i) ? "secondary enrolled" : "primary"}`} onClick={() => toggleEnrollment(i)}>{event.full ? "Evento sin cupos" : joined.has(i) ? "Cancelar inscripción" : "Inscribirme"}</button>
            {event.full && <small className="error-text">Este evento ya no tiene cupos disponibles.</small>}
          </>}
        </div></article>)}
      </div>
      {create && <Modal title="Crear evento" onClose={() => setCreate(false)}><div className="form-grid"><Field label="Nombre del evento"><input placeholder="Ej. Taller de autocuidado" /></Field><Field label="Descripción"><textarea placeholder="¿En qué consiste la actividad?" /></Field><div className="two-col"><Field label="Fecha"><input type="date" /></Field><Field label="Hora"><input type="time" /></Field></div><Field label="Cupos disponibles"><input type="number" min="1" placeholder="20" /></Field></div><div className="form-actions"><button className="btn secondary" onClick={() => setCreate(false)}>Cancelar</button><button className="btn primary" onClick={() => setCreate(false)}>Crear evento</button></div></Modal>}
      {editing !== null && <Modal title="Editar evento" onClose={() => setEditing(null)}><div className="form-grid"><Field label="Nombre del evento"><input defaultValue={events[editing].name} /></Field><div className="two-col"><Field label="Fecha"><input type="date" /></Field><Field label="Hora"><input type="time" defaultValue={events[editing].time} /></Field></div><Field label="Cupos"><input type="number" min={events[editing].participants.length} defaultValue={20} /></Field><p className="info-note">No puedes establecer menos cupos que participantes inscritos.</p></div><div className="form-actions"><button className="btn secondary" onClick={() => setEditing(null)}>Cancelar</button><button className="btn primary" onClick={() => setEditing(null)}>Guardar cambios</button></div></Modal>}
      {participantsFor !== null && <Modal title="Participantes del evento" onClose={() => setParticipantsFor(null)}><p className="participant-event-name">{events[participantsFor].name}</p><div className="participant-list">{events[participantsFor].participants.length ? events[participantsFor].participants.map((name, index) => <div key={`${name}-${index}`}><span className="avatar pale">{name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span><strong>{name}</strong><button className="btn text-danger" onClick={() => removeParticipant(participantsFor, index)}>Retirar</button></div>) : <EstadoVacio compacto mensaje="Este evento todavía no tiene participantes." />}</div><div className="form-actions"><button className="btn secondary" onClick={() => setParticipantsFor(null)}>Cerrar</button></div></Modal>}
      {deleting !== null && <Modal title="Eliminar evento" onClose={() => setDeleting(null)}><p>Se eliminará <strong>{events[deleting].name}</strong> y se cancelarán las inscripciones de sus {events[deleting].participants.length} participantes.</p><p className="warning-note">Esta acción no se puede deshacer.</p><div className="form-actions"><button className="btn secondary" onClick={() => setDeleting(null)}>Conservar evento</button><button className="btn primary" onClick={() => { setEvents((current) => current.filter((_, index) => index !== deleting)); setDeleting(null); }}>Sí, eliminar</button></div></Modal>}
    </>
  );
}

export default Events;
