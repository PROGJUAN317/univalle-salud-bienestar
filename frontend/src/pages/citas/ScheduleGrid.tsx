import { useState } from "react";
import AvisoVistaPrevia from "@/components/AvisoVistaPrevia";
import { Icon, Field, PageTitle, Modal } from "@/components/ui";

function ScheduleGrid() {
  const [selected, setSelected] = useState(true);
  const [cancel, setCancel] = useState(false);
  const days = ["Lun 12", "Mar 13", "Mié 14", "Jue 15", "Vie 16", "Sáb 17"];
  const hours = [
    "10:00", "11:00", "12:00", "13:00", "14:00",
    "15:00", "16:00", "17:00", "18:00", "19:00",
  ];
  return (
    <>
      <AvisoVistaPrevia />
      <PageTitle
        eyebrow="Agenda profesional"
        title="Cronograma semanal"
        description="Consulta y administra las citas asignadas."
      />

      <div className="schedule-toolbar">
        <div>
          <button
            type="button"
            className="icon-button"
            aria-label="Semana anterior"
          >
            <Icon name="back" />
          </button>

          <strong>12–17 de mayo de 2025</strong>

          <button
            type="button"
            className="icon-button"
            aria-label="Semana siguiente"
          >
            <Icon name="arrow" />
          </button>
        </div>

        <button type="button" className="btn secondary">
          Hoy
        </button>
      </div>

      <div className="pro-layout">
        <div className="week-grid">
          <div />

          <div className="day-head">
            {days.map((day, i) => (
              <span
                className={i === 2 ? "today" : ""}
                key={day}
              >
                {day}
              </span>
            ))}
          </div>

          {hours.map((hour, r) => (
            <div className="week-row" key={hour}>
              <span className="hour">{hour}</span>

              {days.map((_, c) => (
                <div className="slot" key={c}>
                  {(r === 0 && c === 2) ||
                  (r === 3 && c === 0) ||
                  (r === 5 && c === 4) ? (
                    <button
                      type="button"
                      className="booking"
                      onClick={() => setSelected(true)}
                    >
                      <strong>
                        {r === 0
                          ? "Ana Sofía"
                          : r === 3
                            ? "Juan Pablo"
                            : "Laura C."}
                      </strong>

                      <small>
                        {r === 0
                          ? "Primera consulta"
                          : "Seguimiento"}
                      </small>
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          ))}
        </div>

        {selected && (
          <aside className="consult-panel">
            <div className="consult-head">
              <span className="tag">Consulta</span>

              <button
                type="button"
                className="icon-button"
                aria-label="Cerrar detalles de la cita"
                onClick={() => setSelected(false)}
              >
                <Icon name="close" />
              </button>
            </div>

            <div className="patient-name">
              <div className="avatar pale">AS</div>

              <div>
                <h3>Ana Sofía Torres</h3>
                <p>21 años</p>
              </div>
            </div>

            <dl>
              <div>
                <dt>Fecha y hora</dt>
                <dd>
                  Miércoles, 14 de mayo
                  <br />
                  10:00 a 11:00
                </dd>
              </div>

              <div>
                <dt>Motivo</dt>
                <dd>
                  Quisiera recibir orientación para manejar el estrés
                  académico.
                </dd>
              </div>
            </dl>

            <button type="button" className="btn secondary full">
              Reprogramar
            </button>

            <button
              type="button"
              className="btn text-danger full"
              onClick={() => setCancel(true)}
            >
              Cancelar cita
            </button>
          </aside>
        )}
      </div>

      {cancel && (
        <Modal
          title="Cancelar cita"
          onClose={() => setCancel(false)}
        >
          <p>
            Cuéntale a la paciente por qué necesitas cancelar.
          </p>

          <Field
            label="Motivo (obligatorio)"
            help="Este mensaje será visible para la paciente."
          >
            <textarea
              required
              placeholder="Escribe un motivo claro y breve"
            />
          </Field>

          <div className="form-actions">
            <button
              type="button"
              className="btn secondary"
              onClick={() => setCancel(false)}
            >
              Volver
            </button>

            <button
              type="button"
              className="btn primary"
              onClick={() => setCancel(false)}
            >
              Cancelar cita
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

export default ScheduleGrid;