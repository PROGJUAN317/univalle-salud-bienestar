import { AvisoDependencia, PageTitle } from "@/components/ui";

function Bitacora() {
  return (
    <>
      <PageTitle
        eyebrow="Administración"
        title="Bitácora"
        description="Consulta el registro de actividad administrativa y cambios del sistema."
      />
      <AvisoDependencia
        etiqueta="Consulta pendiente de integración"
        titulo="Aún no hay una bitácora disponible para consultar"
        mensaje="Aunque existe un permiso previsto para consultar auditoría, el backend todavía no ofrece una ruta ni un servicio que entregue esos registros al frontend."
        detalle="No presentamos una tabla de actividad ficticia. La bitácora aparecerá aquí cuando el servidor exponga los eventos auditables y sus datos."
      />
    </>
  );
}

export default Bitacora;
