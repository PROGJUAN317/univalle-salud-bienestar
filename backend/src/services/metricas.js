const metricasRepo = require('../repositories/metricas');

// por_rol y por_vinculo cuentan cuentas activas. «Próximas» son las que aún no empiezan: una cita
// pasada sigue en estado activa, porque el sistema no registra si la persona asistió.
function crearServicioMetricas({ db, metricas = metricasRepo }) {
  async function obtener() {
    const m = await metricas.contar(db);
    return {
      usuarios: {
        activos: m.activos,
        inactivos: m.inactivos,
        por_rol: { paciente: m.pacientes, profesional: m.profesionales, administrador: m.administradores },
        por_vinculo: { estudiante: m.estudiantes, trabajador: m.trabajadores },
      },
      citas: {
        por_estado: { activa: m.activas, cancelada: m.canceladas },
        proximas: m.proximas,
        proximas_por_especialidad: { psicologia: m.psicologia, odontologia: m.odontologia },
      },
      eventos: { proximos: m.proximos, cupos: m.cupos, cupos_ocupados: m.ocupados },
    };
  }

  return { obtener };
}

module.exports = { crearServicioMetricas };
