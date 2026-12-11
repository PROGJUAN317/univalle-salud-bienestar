import { useState } from "react";
import AvisoVistaPrevia from "@/components/AvisoVistaPrevia";
import { Icon, PageTitle, Modal, EstadoVacio } from "@/components/ui";

type AppointmentStatus = "upcoming" | "history" | "cancelled";

function Appointments({ onReschedule }: { onReschedule: () => void }) {
  const [tab, setTab] = useState<AppointmentStatus>("upcoming");
  const [cancelId, setCancelId] = useState<number | null>(null);
  const [appointments, setAppointments] = useState([
    { id: 1, status: "upcoming" as AppointmentStatus, day: "16", month: "MAY", specialty: "Odontología", professional: "Dra. Valentina Ruiz", detail: "Jueves · 11:00 a 12:00" },
    { id: 2, status: "upcoming" as AppointmentStatus, day: "22", month: "MAY", specialty: "Psicología", professional: "Dra. Laura Mendoza", detail: "Miércoles · 15:00 a 16:00" },
    { id: 3, status: "history" as AppointmentStatus, day: "08", month: "ABR", specialty: "Psicología", professional: "Dr. Andrés Cabrera", detail: "Martes · 10:00 a 11:00" },
  ]);
  const visible = appointments.filter((appointment) => appointment.status === tab);
  const selected = appointments.find((appointment) => appointment.id === cancelId);
  const cancelAppointment = () => {
    setAppointments((current) => current.map((appointment) => appointment.id === cancelId ? { ...appointment, status: "cancelled" } : appointment));
    setCancelId(null);
    setTab("cancelled");
  };
  return (
    <>
      <AvisoVistaPrevia />
      <PageTitle eyebrow="Tu agenda" title="Mis citas" description="Consulta y administra tus citas de bienestar." />
      <div className="filter-tabs">{([["upcoming", "Próximas"], ["history", "Historial"], ["cancelled", "Canceladas"]] as [AppointmentStatus, string][]).map(([id, label]) => <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>{label} <span>{appointments.filter((appointment) => appointment.status === id).length}</span></button>)}</div>
      <div className="list-stack">
        {visible.map((appointment) => <article className="appointment-card" key={appointment.id}><div className={`date-block ${appointment.specialty === "Psicología" ? "blue" : ""}`}><strong>{appointment.day}</strong><span>{appointment.month}</span></div><div className="appointment-info"><div><span className={`tag ${appointment.specialty === "Psicología" ? "blue" : ""}`}>{appointment.specialty}</span><span className={`status ${appointment.status === "upcoming" ? "active" : ""}`}>{appointment.status === "upcoming" ? "Activa" : appointment.status === "history" ? "Atendida" : "Cancelada"}</span></div><h3>{appointment.professional}</h3><p><Icon name="clock" /> {appointment.detail}</p></div>{appointment.status === "upcoming" && <div className="row-actions"><button className="btn secondary" onClick={onReschedule}>Reprogramar</button><button className="btn text-danger" onClick={() => setCancelId(appointment.id)}>Cancelar</button></div>}</article>)}
        {!visible.length && (
          <EstadoVacio
            titulo="No hay citas aquí"
            mensaje={
            tab === "cancelled"
             ? "Las citas que canceles aparecerán en esta sección."
             : "Todavía no tienes citas en esta sección."
            }
          >
            <Icon name="calendar" size={28} />
            </EstadoVacio>
    )}
      </div>
      {selected && <Modal title="¿Cancelar esta cita?" onClose={() => setCancelId(null)}><p>La cita quedará registrada como cancelada. Esta acción no se puede deshacer.</p><div className="modal-summary"><strong>{selected.specialty} · {selected.professional}</strong><span>{selected.detail}</span></div><div className="form-actions"><button className="btn secondary" onClick={() => setCancelId(null)}>Conservar cita</button><button className="btn primary" onClick={cancelAppointment}>Sí, cancelar</button></div></Modal>}
    </>
  );
}

export default Appointments;
