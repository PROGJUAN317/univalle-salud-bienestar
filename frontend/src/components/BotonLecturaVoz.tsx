import { Icon } from "@/components/ui";
import { useLecturaVoz } from "@/lib/useLecturaVoz";

/** Activa la lectura en voz alta. No aparece si el navegador no puede hablar. */
function BotonLecturaVoz({ compacto = false }: { compacto?: boolean }) {
  const { disponible, activa, aviso, alternar } = useLecturaVoz();
  if (!disponible) return null;
  return (
    <div className={`lectura-voz ${compacto ? "compacta" : ""}`}>
      <button type="button" className="btn secondary" aria-pressed={activa} onClick={alternar}>
        <Icon name={activa ? "silencio" : "voz"} size={22} />
        <span className="lectura-texto">{activa ? "Detener lectura" : "Leer en voz alta"}</span>
      </button>
      <span className="sr-only" aria-live="polite">{aviso}</span>
    </div>
  );
}

export default BotonLecturaVoz;
