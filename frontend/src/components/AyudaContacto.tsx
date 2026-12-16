import { Icon } from "@/components/ui";

export const CORREO_BIENESTAR = "bienestar.tulua@correounivalle.edu.co";

/** Ayuda en el mismo lugar (pie de página) de todas las pantallas. */
function AyudaContacto() {
  return (
    <footer className="app-footer">
      <p><strong>¿Necesitas ayuda?</strong> La atención es de lunes a sábado, de 10:00 a 20:00.</p>
      <a className="help-contact" href={`mailto:${CORREO_BIENESTAR}`}>
        <span><Icon name="mail" size={18} /></span>
        <span><small>Correo de Bienestar</small>{CORREO_BIENESTAR}</span>
      </a>
    </footer>
  );
}

export default AyudaContacto;
