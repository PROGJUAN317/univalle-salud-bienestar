import { AvisoDependencia, PageTitle } from "@/components/ui";

function MisInscripciones() {
  return (
    <>
      <PageTitle
        eyebrow="Bienestar Universitario"
        title="Mis inscripciones"
        description="Consulta las actividades en las que tienes una inscripción activa."
      />
      <AvisoDependencia
        etiqueta="Consulta pendiente de integración"
        titulo="Aún no podemos mostrar tus inscripciones"
        mensaje="El servidor permite inscribirse a eventos, pero todavía no ofrece una ruta para consultar la lista personal ni para cancelar una inscripción."
        detalle="No mostramos registros de ejemplo como si fueran tus datos. Cuando exista esa integración, esta pantalla podrá presentar el estado real de tus inscripciones."
      />
    </>
  );
}

export default MisInscripciones;
