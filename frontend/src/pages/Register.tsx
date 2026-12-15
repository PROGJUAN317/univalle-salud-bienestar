import { FormEvent, useEffect, useRef, useState } from "react";
import { EstadoError, Field, Icon, Logo } from "@/components/ui";
import AyudaContacto from "@/components/AyudaContacto";
import BotonLecturaVoz from "@/components/BotonLecturaVoz";
import CampoContrasena from "@/components/CampoContrasena";
import { useAuth } from "@/auth/AuthContext";
import { ApiError } from "@/lib/api";
import { fechaActualBogota, validarRegistro } from "@/lib/validadores";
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
const ORDEN_CAMPOS = ["tipo_documento", "numero_documento", "nombre_completo", "vinculo", "correo", "correo2", "fecha_nacimiento", "contrasena", "contrasena2"];

export default function Register({ onBack, onDone }: Props) {
  const { registrar } = useAuth();
  const formulario = useRef<HTMLFormElement>(null);
  const [f, setF] = useState(VACIO);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState("");
  const [generalReintentable, setGeneralReintentable] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [reintentarEn, setReintentarEn] = useState(0);
  const set = (campo: keyof typeof VACIO) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [campo]: e.target.value }));

  useEffect(() => {
    if (reintentarEn <= 0) return;
    const temporizador = window.setTimeout(() => setReintentarEn((actual) => Math.max(0, actual - 1)), 1000);
    return () => window.clearTimeout(temporizador);
  }, [reintentarEn]);

  function enfocarPrimerError(porCampo: Record<string, string>) {
    const primerCampo = ORDEN_CAMPOS.find((campo) => porCampo[campo]);
    if (!primerCampo) return;
    const elemento = formulario.current?.elements.namedItem(primerCampo);
    if (elemento instanceof HTMLElement) elemento.focus();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (enviando || reintentarEn > 0) return;
    setGeneral("");
    setGeneralReintentable(false);
    const locales: Record<string, string> = validarRegistro({
      tipo_documento: f.tipo_documento,
      numero_documento: f.numero_documento,
      nombre_completo: f.nombre_completo,
      correo: f.correo,
      fecha_nacimiento: f.fecha_nacimiento,
      vinculo: f.vinculo,
      contrasena: f.contrasena,
    }, fechaActualBogota(new Date()));
    // Las confirmaciones son controles locales; el backend no recibe esos campos.
    if (f.correo.trim().toLowerCase() !== f.correo2.trim().toLowerCase()) locales.correo2 = "Los correos no coinciden.";
    if (f.contrasena !== f.contrasena2) locales.contrasena2 = "Las contraseñas no coinciden.";
    setErrores(locales);
    if (Object.keys(locales).length) {
      enfocarPrimerError(locales);
      return;
    }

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
        if (err.status === 400 && err.detalles.length) {
          const porCampo: Record<string, string> = {};

          for (const detalle of err.detalles) {
            porCampo[detalle.campo] ??= detalle.mensaje;
          }

          setErrores(porCampo);
          setGeneral("");
          setGeneralReintentable(false);
          enfocarPrimerError(porCampo);
        } else {
          setErrores({});
          setGeneral(err.message);

          const reintentable =
            err.status === 0 || (err.status >= 500 && err.status < 600);

          setGeneralReintentable(reintentable);

          if (err.status === 429) {
            setReintentarEn(err.reintentarEn ?? 0);
         }
        }
      } else {
        setGeneral("Ocurrió un error inesperado. Intenta de nuevo.");
        setGeneralReintentable(false);
      }

      setEnviando(false);
   }
  }

  return (
    <div className="register-page">
      <header className="public-header">
        <Logo />
        <div className="header-actions">
          <BotonLecturaVoz compacto />
          <button className="text-button" type="button" onClick={onBack}><Icon name="back" /> Volver al ingreso</button>
        </div>
      </header>
      <main className="register-wrap">
        <div className="page-intro"><p className="eyebrow">Crea tu cuenta</p><h1>Empecemos a cuidarte</h1><p>El registro está disponible para estudiantes y trabajadores de Univalle.</p></div>
        <form ref={formulario} className="surface register-form" onSubmit={submit} noValidate>
          <p className="nota-obligatorios">Todos los campos son obligatorios.</p>
          <div className="two-col">
            <Field label="Tipo de documento" help="Selecciona el documento con el que te identificas." error={errores.tipo_documento}>
              <select name="tipo_documento" aria-invalid={Boolean(errores.tipo_documento)} value={f.tipo_documento} onChange={set("tipo_documento")}>{TIPOS_DOCUMENTO.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            </Field>
            <Field label="Número de documento" help="Entre 4 y 20 letras o números." error={errores.numero_documento}>
              <input name="numero_documento" aria-invalid={Boolean(errores.numero_documento)} required value={f.numero_documento} onChange={set("numero_documento")} autoComplete="username" placeholder="Ej. 1110456789" />
            </Field>
            <Field label="Nombre completo" help="Escríbelo como aparece en tu documento." error={errores.nombre_completo}>
              <input name="nombre_completo" aria-invalid={Boolean(errores.nombre_completo)} required value={f.nombre_completo} onChange={set("nombre_completo")} autoComplete="name" placeholder="Nombres y apellidos" />
            </Field>
            <Field label="Vínculo con la Universidad" help="Cuéntanos cómo haces parte de Univalle." error={errores.vinculo}>
              <select name="vinculo" aria-invalid={Boolean(errores.vinculo)} value={f.vinculo} onChange={set("vinculo")}><option value="estudiante">Estudiante</option><option value="trabajador">Trabajador</option></select>
            </Field>
            <Field label="Correo institucional" help="Debe terminar en @correounivalle.edu.co" error={errores.correo}>
              <input name="correo" aria-invalid={Boolean(errores.correo)} required type="email" value={f.correo} onChange={set("correo")} autoComplete="email" placeholder="nombre@correounivalle.edu.co" />
            </Field>
            <Field label="Confirmar correo" help="Vuelve a escribir tu correo institucional." error={errores.correo2}>
              <input name="correo2" aria-invalid={Boolean(errores.correo2)} required type="email" value={f.correo2} onChange={set("correo2")} autoComplete="email" placeholder="nombre@correounivalle.edu.co" />
            </Field>
            <Field label="Fecha de nacimiento" help="Usaremos este dato para confirmar tu edad." error={errores.fecha_nacimiento}>
              <input name="fecha_nacimiento" aria-invalid={Boolean(errores.fecha_nacimiento)} required type="date" value={f.fecha_nacimiento} onChange={set("fecha_nacimiento")} autoComplete="bday" max={fechaActualBogota(new Date())} />
            </Field>
            <div />
            <CampoContrasena label="Contraseña" help="Mínimo 8 caracteres, con letras y números." error={errores.contrasena} name="contrasena" aria-invalid={Boolean(errores.contrasena)} required value={f.contrasena} onChange={set("contrasena")} autoComplete="new-password" placeholder="Crea una contraseña segura" />
            <CampoContrasena label="Confirmar contraseña" help="Debe coincidir con la contraseña anterior." error={errores.contrasena2} name="contrasena2" aria-invalid={Boolean(errores.contrasena2)} required value={f.contrasena2} onChange={set("contrasena2")} autoComplete="new-password" placeholder="Escríbela de nuevo" />
          </div>
        
          {general && (
            generalReintentable ? (
              <EstadoError
                mensaje={general}
                onReintentar={() => formulario.current?.requestSubmit()}
              />
            ) : (
              <p className="error-note" role="alert">{general}</p>
            )
          )}
          {reintentarEn > 0 && (
            <div>
              <p role="status">
                Por seguridad, espera antes de intentar de nuevo.
              </p>
              <p aria-hidden="true">
                Podrás intentarlo de nuevo en {reintentarEn} segundos.
              </p>
           </div>
          )}
          <div className="form-actions"><button type="button" className="btn secondary" onClick={onBack}>Cancelar</button><button className="btn primary" disabled={enviando || reintentarEn > 0}>{enviando ? "Creando…" : reintentarEn > 0 ? `Espera ${reintentarEn}s…` : <>Crear mi cuenta <Icon name="arrow" /></>}</button></div>
        </form>
      </main>
      <AyudaContacto />
    </div>
  );
}
