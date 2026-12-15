import { useState } from "react";
import type { ComponentProps } from "react";
import { Field } from "@/components/ui";

type Props = Omit<ComponentProps<"input">, "type"> & { label: string; help?: string; error?: string };

/** Campo de contraseña que se puede mostrar para revisar lo escrito. */
function CampoContrasena({ label, help, error, ...campo }: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="campo-contrasena">
      <Field label={label} help={help} error={error}>
        <input {...campo} type={visible ? "text" : "password"} autoCapitalize="none" spellCheck={false} />
      </Field>
      {/* Fuera de la etiqueta, para que su texto no forme parte del nombre del campo. */}
      <button type="button" className="ver-contrasena" onClick={() => setVisible((actual) => !actual)}>
        {visible ? "Ocultar" : "Mostrar"}{" "}<span className="sr-only">{label.toLowerCase()}</span>
      </button>
    </div>
  );
}

export default CampoContrasena;
