const { AppError } = require('../middlewares/errors');
const citasRepository = require('../repositories/citas');
const profesionalesRepository = require('../repositories/profesionales');

const ESPECIALIDADES = ['psicologia', 'odontologia'];
const HORAS_INICIO = Array.from({ length: 10 }, (_valor, indice) => indice + 10);
const ZONA_BOGOTA = '-05:00';

function crearServicioConsultaProfesionales({
  db,
  citas = citasRepository,
  profesionales = profesionalesRepository,
}) {
  function listarEspecialidades() {
    return [...ESPECIALIDADES];
  }

  async function listarProfesionales(especialidad) {
    return profesionales.listarActivos(db, especialidad || null);
  }

  async function horariosLibres(profesionalId, fecha) {
    const profesional = await profesionales.buscarPorId(db, profesionalId);
    if (!profesional || profesional.activo !== true) {
      throw new AppError(
        'El profesional indicado no existe o no está activo.',
        404,
        'PROFESIONAL_NO_ENCONTRADO'
      );
    }

    if (new Date(`${fecha}T00:00:00.000Z`).getUTCDay() === 0) {
      return { fecha, horarios: [] };
    }

    const desde = new Date(`${fecha}T10:00:00${ZONA_BOGOTA}`);
    const hasta = new Date(`${fecha}T20:00:00${ZONA_BOGOTA}`);
    const citasActivas = await citas.listarActivasDelProfesional(
      db,
      profesionalId,
      desde,
      hasta
    );
    const horarios = HORAS_INICIO
      .filter((hora) => {
        const inicio = new Date(
          `${fecha}T${String(hora).padStart(2, '0')}:00:00${ZONA_BOGOTA}`
        );
        const fin = new Date(inicio.getTime() + 60 * 60 * 1000);
        return !citasActivas.some((cita) => (
          new Date(cita.inicio) < fin && new Date(cita.fin) > inicio
        ));
      })
      .map((hora) => `${String(hora).padStart(2, '0')}:00`);

    return { fecha, horarios };
  }

  return { listarEspecialidades, listarProfesionales, horariosLibres };
}

module.exports = { ESPECIALIDADES, crearServicioConsultaProfesionales };
