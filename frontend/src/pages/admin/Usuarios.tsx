import { AvisoDependencia, PageTitle } from "@/components/ui";

function Usuarios() {
  return (
    <>
      <PageTitle
        eyebrow="Administración"
        title="Gestión de usuarios"
        description="Consulta y administra el acceso de las personas a la plataforma."
      />
      <AvisoDependencia
        etiqueta="Gestión pendiente de integración"
        titulo="La gestión de usuarios aún no está disponible"
        mensaje="El backend no ofrece rutas para buscar, listar o desactivar cuentas, así que esta pantalla no puede consultar ni modificar usuarios."
        detalle="Las cuentas deben desactivarse, no eliminarse, para conservar el historial asociado. No se muestran usuarios de ejemplo ni acciones que no se guarden."
      />
    </>
  );
}

export default Usuarios;
