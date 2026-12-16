const auditoriaRepo = require('../repositories/auditoria');

function crearServicioAuditoria({ db, auditoria = auditoriaRepo }) {
  async function listar({ pagina, limite, ...filtros }) {
    const { registros, total } = await auditoria.listar(db, { ...filtros, limite, offset: (pagina - 1) * limite });
    return { registros, pagina, limite, total };
  }

  return { listar };
}

module.exports = { crearServicioAuditoria };
