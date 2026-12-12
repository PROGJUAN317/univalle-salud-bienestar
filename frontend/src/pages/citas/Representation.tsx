import { AvisoDependencia, PageTitle } from "@/components/ui";

function Representation() {
  return <>
    <PageTitle
      eyebrow="Administración"
      title="Agendar en representación"
      description="La agenda de citas a nombre de otra persona no está disponible."
    />
    <AvisoDependencia
      etiqueta="Función no disponible"
      titulo="El agendamiento en representación no está disponible"
      mensaje="No es posible buscar personas ni agendar citas a nombre de otra persona desde esta pantalla."
      detalle="La función permanecerá deshabilitada hasta que el backend permita buscar al titular y asociarlo a la cita."
    />
  </>;
}

export default Representation;
