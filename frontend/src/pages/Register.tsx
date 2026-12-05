import { FormEvent, useState } from "react";
import { Field, Icon, Logo } from "@/components/ui";
import { useAuth } from "@/auth/AuthContext";
import { ApiError } from "@/lib/api";
import { TIPOS_DOCUMENTO } from "@/pages/Login";

type Props = {
  onBack: () => void;
  /** Se llama cuando el backend crea la cuenta (201). */
  onDone: (mensaje: string, documento: { tipo_documento: string; numero_documento: string }) => void;
};

const VACIO = {
  tipo_documento: "CC", numero_documento: "", nombre_completo: "", vinculo: "estudiante",
  correo: "", correo2: "", fecha_nacimiento: "", contrasena: "", contrasena2: "",
};

export default function Register({ onBack, onDone }: Props) {
  const { registrar } = useAuth();
  const [f, setF] = useState(VACIO);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState("");
  const [enviando, setEnviando] = useState(false);
  const set = (campo: keyof typeof VACIO) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [campo]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setGeneral("");
    // Las confirmaciones solo existen en el front: el backend no las recibe.
    const locales: Record<string, string> = {};
    if (f.correo.trim().toLowerCase() !== f.correo2.trim().toLowerCase()) locales.correo2 = "Los correos no coinciden.";
    if (f.contrasena !== f.contrasena2) locales.contrasena2 = "Las contraseñas no coinciden.";
    setErrores(locales);
    if (Object.keys(locales).length) return;

    setEnviando(true);
    try {
      const mensaje = await registrar({
        tipo_documento: f.tipo_documento,
        numero_documento: f.numero_documento.trim(),
        nombre_completo: f.nombre_completo.trim(),
        correo: f.correo.trim(),
        fecha_nacimiento: f.fecha_nacimiento,
        vinculo: f.vinculo,
        contrasena: f.contrasena,
      });
      onDone(mensaje, { tipo_documento: f.tipo_documento, numero_documento: f.numero_documento.trim() });
    } catch (err) {
      if (err instanceof ApiError) {
        // 400: el backend indica el campo; 409/429/red: mensaje general.
        const porCampo: Record<string, string> = {};
        for (const d of err.detalles) porCampo[d.campo] ??= d.mensaje;
        setErrores(porCampo);
        if (!err.detalles.length) setGeneral(err.message);
      } else {
        setGeneral("Ocurrió un error inesperado. Intenta de nuevo.");
      }
      setEnviando(false);
    }
  }

  return (
    <main className="register-page">
      <header className="public-header"><Logo /><button className="text-button" type="button" onClick={onBack}><Icon name="back" /> Volver al ingreso</button></header>
      <section className="register-wrap">
        <div className="page-intro"><p className="eyebrow">Crea tu cuenta</p><h1>Empecemos a cuidarte</h1><p>El registro está disponible para estudiantes y trabajadores de Univalle.</p></div>
        <form className="surface register-form" onSubmit={submit}>
          <div className="two-col">
            <Field label="Tipo de documento" help="Selecciona el documento con el que te identificas." error={errores.tipo_documento}>
              <select value={f.tipo_documento} onChange={set("tipo_documento")}>{TIPOS_DOCUMENTO.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            </Field>
            <Field label="Número de documento" help="Entre 4 y 20 letras o números." error={errores.numero_documento}>
              <input required minLength={4} maxLength={20} value={f.numero_documento} onChange={set("numero_documento")} placeholder="Ej. 1110456789" />
            </Field>
            <Field label="Nombre completo" help="Escríbelo como aparece en tu documento." error={errores.nombre_completo}>
              <input required value={f.nombre_completo} onChange={set("nombre_completo")} autoComplete="name" placeholder="Nombres y apellidos" />
            </Field>
            <Field label="Vínculo con la Universidad" help="Cuéntanos cómo haces parte de Univalle." error={errores.vinculo}>
              <select value={f.vinculo} onChange={set("vinculo")}><option value="estudiante">Estudiante</option><option value="trabajador">Trabajador</option></select>
            </Field>
            <Field label="Correo institucional" help="Debe terminar en @correounivalle.edu.co" error={errores.correo}>
              <input required type="email" value={f.correo} onChange={set("correo")} autoComplete="email" placeholder="nombre@correounivalle.edu.co" />
            </Field>
            <Field label="Confirmar correo" help="Vuelve a escribir tu correo institucional." error={errores.correo2}>
              <input required type="email" value={f.correo2} onChange={set("correo2")} placeholder="nombre@correounivalle.edu.co" />
            </Field>
            <Field label="Fecha de nacimiento" help="Usaremos este dato para confirmar tu edad." error={errores.fecha_nacimiento}>
              <input required type="date" value={f.fecha_nacimiento} onChange={set("fecha_nacimiento")} max={new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" })} />
            </Field>
            <div />
            <Field label="Contraseña" help="Mínimo 8 caracteres, con letras y números." error={errores.contrasena}>
              <input required minLength={8} type="password" value={f.contrasena} onChange={set("contrasena")} autoComplete="new-password" placeholder="Crea una contraseña segura" />
            </Field>
            <Field label="Confirmar contraseña" help="Debe coincidir con la contraseña anterior." error={errores.contrasena2}>
              <input required type="password" value={f.contrasena2} onChange={set("contrasena2")} autoComplete="new-password" placeholder="Escríbela de nuevo" />
            </Field>
          </div>
          {general && <p className="error-note" role="alert">{general}</p>}
          <div className="form-actions"><button type="button" className="btn secondary" onClick={onBack}>Cancelar</button><button className="btn primary" disabled={enviando}>{enviando ? "Creando…" : <>Crear mi cuenta <Icon name="arrow" /></>}</button></div>
        </form>
      </section>
    </main>
  );
}
