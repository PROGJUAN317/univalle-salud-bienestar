import { useState } from "react";
import AvisoVistaPrevia from "@/components/AvisoVistaPrevia";
import { Icon, Field, PageTitle } from "@/components/ui";
import type { Role } from "@/lib/types";

function Stepper({ step }: { step: number }) {
  return <div className="stepper">{["Especialidad", "Profesional", "Fecha", "Hora"].map((label, i) => <div className={step >= i + 1 ? "done" : ""} key={label}><span>{step > i + 1 ? <Icon name="check" size={16} /> : i + 1}</span><small>{label}</small></div>)}</div>;
}

function Schedule({ role, onDone }: { role: Role; onDone: () => void }) {
  const [step, setStep] = useState(1);
  const [specialty, setSpecialty] = useState("Psicología");
  const [professional, setProfessional] = useState("");
  const [time, setTime] = useState("");
  const [date, setDate] = useState<Date | null>(null);
  const times = ["10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00"];
  return (
    <>
      <AvisoVistaPrevia />
      <PageTitle eyebrow={role === "administrador" ? "Agendamiento administrativo" : "Nueva cita"} title="Agenda tu cita" description="Elige la atención y el horario que mejor se adapte a ti." />
      <Stepper step={step} />
      <div className="surface schedule-card">
        {step === 1 && <><h2>¿Qué atención necesitas?</h2><p className="muted">Selecciona una especialidad para continuar.</p><div className="choice-grid">
          {["Psicología", "Odontología"].map((item) => <button className={`choice ${specialty === item ? "selected" : ""}`} onClick={() => setSpecialty(item)} key={item}><span className="choice-art">{item === "Psicología" ? "PSI" : "ODO"}</span><span><strong>{item}</strong><small>{item === "Psicología" ? "Un espacio seguro para conversar" : "Cuida tu salud oral"}</small></span><span className="radio">{specialty === item && <i />}</span></button>)}
        </div></>}
        {step === 2 && <><h2>Elige al profesional</h2><p className="muted">Profesionales disponibles en {specialty.toLowerCase()}.</p><div className="professional-list">
          {[["Dra. Laura Mendoza", "Psicóloga"], ["Dr. Andrés Cabrera", specialty === "Psicología" ? "Psicólogo" : "Odontólogo"], ["Dra. Valentina Ruiz", specialty === "Psicología" ? "Psicóloga" : "Odontóloga"]].map((p, i) => <button className={`professional-row ${professional === p[0] ? "selected" : ""}`} onClick={() => setProfessional(p[0])} key={p[0]}><span className="avatar pale">{p[0].split(" ").slice(-1)[0][0]}{i + 1}</span><span><strong>{p[0]}</strong><small>{p[1]} · Sede Tuluá</small></span><span className="radio">{professional === p[0] && <i />}</span></button>)}
        </div>{role === "profesional" && <p className="info-note">No puedes agendar una cita contigo mismo como profesional.</p>}</>}
        {step === 3 && <><h2>Selecciona una fecha</h2><p className="muted">La atención es de lunes a sábado, de 10:00 a 20:00.</p><Calendar selected={date} onSelect={setDate} /></>}
        {step === 4 && <><h2>Selecciona una hora</h2><p className="muted">{date?.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" })} · citas de 1 hora.</p><div className="time-grid">{times.map((item, i) => <button disabled={i === 2 || i === 5} className={time === item ? "selected" : ""} onClick={() => setTime(item)} key={item}><strong>{item}</strong>{i === 2 || i === 5 ? <small>No disponible</small> : <small>Disponible</small>}</button>)}</div><Field label="Motivo de la cita (opcional)" help="Solo el profesional que te atenderá podrá ver esta información."><textarea maxLength={180} placeholder="Cuéntale brevemente cómo puede acompañarte" /></Field></>}
        <div className="form-actions"><button className="btn secondary" disabled={step === 1} onClick={() => setStep(step - 1)}><Icon name="back" /> Atrás</button><button className="btn primary" disabled={(step === 2 && !professional) || (step === 3 && !date) || (step === 4 && !time)} onClick={() => step < 4 ? setStep(step + 1) : onDone()}>{step === 4 ? "Confirmar cita" : "Continuar"} <Icon name={step === 4 ? "check" : "arrow"} /></button></div>
      </div>
    </>
  );
}

function Calendar({ selected, onSelect }: { selected: Date | null; onSelect: (date: Date) => void }) {
  const [month, setMonth] = useState(() => new Date(2025, 4, 1));
  const monthName = month.toLocaleDateString("es-CO", { month: "long", year: "numeric" });
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const mondayOffset = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
  const changeMonth = (amount: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + amount, 1));
  const isSelected = (day: number) => selected?.getFullYear() === month.getFullYear() && selected?.getMonth() === month.getMonth() && selected?.getDate() === day;
  return <div className="calendar-card"><div className="calendar-nav"><button type="button" className="icon-button" aria-label="Mes anterior" onClick={() => changeMonth(-1)}><Icon name="back" /></button><strong className="calendar-month">{monthName}</strong><button type="button" className="icon-button" aria-label="Mes siguiente" onClick={() => changeMonth(1)}><Icon name="arrow" /></button></div><div className="calendar-grid">{["L", "M", "M", "J", "V", "S", "D"].map((d, i) => <b key={i}>{d}</b>)}{Array.from({ length: mondayOffset }, (_, index) => <span aria-hidden="true" key={`empty-${index}`} />)}{Array.from({ length: daysInMonth }, (_, index) => index + 1).map((day) => {
    const date = new Date(month.getFullYear(), month.getMonth(), day);
    const unavailable = date.getDay() === 0;
    return <button type="button" aria-label={date.toLocaleDateString("es-CO")} key={day} disabled={unavailable} className={isSelected(day) ? "selected" : ""} onClick={() => onSelect(date)}>{day}</button>;
  })}</div></div>;
}

export default Schedule;
