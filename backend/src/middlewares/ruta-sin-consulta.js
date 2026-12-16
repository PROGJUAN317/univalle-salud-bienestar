// La consulta (?documento=...) puede llevar datos personales: a los registros solo va la ruta.
function rutaSinConsulta(req) {
  return req.originalUrl.split('?')[0];
}

module.exports = { rutaSinConsulta };
