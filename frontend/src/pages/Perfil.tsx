import { FormEvent, useRef, useState } from "react";
import { useAuth, useUsuario } from "@/auth/AuthContext";
import { Field, PageTitle } from "@/components/ui";
import { roleNames } from "@/lib/nav";
import type { CampoCambioContrasena } from "@/lib/validadores";
import { validarCambioContrasena } from "@/lib/validadores";
import { ApiError } from "@/lib/api";

type ErroresCambio = Partial<Record<CampoCambioContrasena, string>>;

function Perfil() {
  const usuario = useUsuario();
  const { cambiarContrasena } = useAuth();
  const formulario = useRef<HTMLFormElement>(null);
  const [contrasenaActual, setContrasenaActual] = useState("");
  const [contrasenaNueva, setContrasenaNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [errores, setErrores] = useState<ErroresCambio>({});
  const [errorGeneral, setErrorGeneral] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrores({});
    setErrorGeneral("");
    setAviso("");

    const locales = validarCambioContrasena({
      contrasena_actual: contrasenaActual,
      contrasena_nueva: contrasenaNueva,
      confirmar_contrasena: confirmacion,
    });
    setErrores(locales);

    if (Object.keys(locales).length > 0) {
      const primerCampo = Object.keys(locales)[0];
      const control = formulario.current?.elements.namedItem(primerCampo);
      if (control instanceof HTMLElement) control.focus();
      return;
    }

    setEnviando(true);
    try {
      const mensaje = await cambiarContrasena(contrasenaActual, contrasenaNueva);
      setAviso(mensaje);
      setContrasenaActual("");
      setContrasenaNueva("");
      setConfirmacion("");
    } catch (error) {
      if (error instanceof ApiError) {
        const porCampo: ErroresCambio = {};
        for (const detalle of error.detalles) {
          if (detalle.campo === "contrasena_actual") porCampo.contrasena_actual = detalle.mensaje;
          if (detalle.campo === "contrasena_nueva") porCampo.contrasena_nueva = detalle.mensaje;
        }
        setErrores(porCampo);
        setErrorGeneral(error.message);
      } else {
        setErrorGeneral("Ocurrió un error inesperado. Intenta de nuevo.");
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Tu cuenta"
        title="Perfil"
        description="Consulta tu información y administra tu contraseña."
      />

      {usuario.debe_cambiar_contrasena && (
        <p className="info-note" role="status">
          Para continuar usando la plataforma, cambia tu contraseña temporal.
        </p>
      )}

      <section className="surface" aria-labelledby="perfil-datos">
        <div className="section-head compact">
          <div>
            <h2 id="perfil-datos">Información personal</h2>
            <p>Datos asociados a tu cuenta.</p>
          </div>
        </div>
        <div className="two-col">
          <Field label="ID de cuenta">
            <input readOnly value={usuario.id} />
          </Field>
          <Field label="Cambio de contraseña requerido">
            <input readOnly value={usuario.debe_cambiar_contrasena ? "Sí" : "No"} />
          </Field>
          <Field label="Nombre completo">
            <input readOnly value={usuario.nombre_completo} />
          </Field>
          <Field label="Correo institucional">
            <input readOnly value={usuario.correo} />
          </Field>
          <Field label="Tipo de documento">
            <input readOnly value={usuario.tipo_documento} />
          </Field>
          <Field label="Número de documento">
            <input readOnly value={usuario.numero_documento} />
          </Field>
          <Field label="Rol">
            <input readOnly value={roleNames[usuario.rol]} />
          </Field>
          <Field label="Vínculo con la Universidad">
            <input readOnly value={usuario.vinculo === "estudiante" ? "Estudiante" : "Trabajador"} />
          </Field>
        </div>
      </section>

      <section className="surface" aria-labelledby="perfil-contrasena" style={{ marginTop: 20 }}>
        <div className="section-head compact">
          <div>
            <h2 id="perfil-contrasena">Cambiar contraseña</h2>
            <p>Usa una contraseña nueva que no hayas utilizado en esta cuenta.</p>
          </div>
        </div>
        <form ref={formulario} className="form-grid" onSubmit={submit} noValidate>
          <Field label="Contraseña actual" error={errores.contrasena_actual}>
            <input
              name="contrasena_actual"
              type="password"
              autoComplete="current-password"
              required
              value={contrasenaActual}
              onChange={(event) => setContrasenaActual(event.target.value)}
            />
          </Field>
          <Field
            label="Contraseña nueva"
            help="Mínimo 8 caracteres, con al menos una letra y un número."
            error={errores.contrasena_nueva}
          >
            <input
              name="contrasena_nueva"
              type="password"
              autoComplete="new-password"
              required
              value={contrasenaNueva}
              onChange={(event) => setContrasenaNueva(event.target.value)}
            />
          </Field>
          <Field label="Confirmar contraseña nueva" error={errores.confirmar_contrasena}>
            <input
              name="confirmar_contrasena"
              type="password"
              autoComplete="new-password"
              required
              value={confirmacion}
              onChange={(event) => setConfirmacion(event.target.value)}
            />
          </Field>

          {errorGeneral && <p className="error-note" role="alert">{errorGeneral}</p>}
          {aviso && <p className="feedback-note" role="status">{aviso}</p>}

          <div className="form-actions">
            <button className="btn primary" type="submit" disabled={enviando}>
              {enviando ? "Actualizando…" : "Actualizar contraseña"}
            </button>
          </div>
        </form>
      </section>
    </>
  );
}

export default Perfil;
