import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { EstadoCarga, EstadoError, EstadoVacio, Field, Icon, Modal, PageTitle } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import type {
  CrearProfesionalRespuesta,
  EspecialidadProfesional,
  ProfesionalConsulta,
  ProfesionalesRespuesta,
} from "@/lib/types";
import { fechaActualBogota, validarProfesional } from "@/lib/validadores";
import type { CampoProfesional, DatosProfesionalParaValidar, ErroresValidacion } from "@/lib/validadores";
import { TIPOS_DOCUMENTO } from "@/pages/Login";

const ESPECIALIDADES: Record<EspecialidadProfesional, string> = {
  psicologia: "Psicología",
  odontologia: "Odontología",
};

const VACIO: DatosProfesionalParaValidar = {
  nombre_completo: "", especialidad: "psicologia", tipo_documento: "CC",
  numero_documento: "", correo: "", fecha_nacimiento: "",
};
// Mismo orden que en pantalla: el foco va al primer campo con error.
const ORDEN_CAMPOS: CampoProfesional[] = [
  "nombre_completo", "especialidad", "tipo_documento", "numero_documento", "correo", "fecha_nacimiento",
];

const normalizar = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

const iniciales = (nombre: string) =>
  nombre.trim().split(/\s+/).slice(0, 2).map((parte) => parte[0]).join("").toUpperCase();

/** Los 401 y el cambio de contraseña obligatorio ya se atienden de forma global. */
const seAtiendeGlobalmente = (error: unknown) =>
  error instanceof ApiError && (error.status === 401 || error.esCambioContrasenaRequerido);

function mensajeDeError(error: unknown, alternativa: string): string {
  if (!(error instanceof ApiError)) return alternativa;
  // El mensaje del servidor está escrito para quien se registra, no para administración.
  if (error.codigo === "CUENTA_EXISTENTE") return "Ya existe una cuenta con el documento o el correo ingresados.";
  return error.reintentarEn === undefined
    ? error.message
    : `${error.message} Puedes intentarlo de nuevo en ${error.reintentarEn} segundos.`;
}

function Professionals() {
  const [intento, setIntento] = useState(0);
  const [estado, setEstado] = useState<
    | { tipo: "cargando" }
    | { tipo: "error"; mensaje: string }
    | { tipo: "exito"; profesionales: ProfesionalConsulta[] }
  >({ tipo: "cargando" });
  const [busqueda, setBusqueda] = useState("");
  const [creando, setCreando] = useState(false);
  // La contraseña temporal vive solo aquí y se descarta al cerrar el diálogo.
  const [creado, setCreado] = useState<CrearProfesionalRespuesta | null>(null);

  useEffect(() => {
    let vigente = true;
    setEstado({ tipo: "cargando" });
    api.get<ProfesionalesRespuesta>("/profesionales")
      .then(({ profesionales }) => {
        if (vigente) setEstado({ tipo: "exito", profesionales });
      })
      .catch((error: unknown) => {
        if (!vigente || seAtiendeGlobalmente(error)) return;
        setEstado({
          tipo: "error",
          mensaje: mensajeDeError(error, "No se pudieron cargar los profesionales. Intenta de nuevo."),
        });
      });
    return () => { vigente = false; };
  }, [intento]);

  const visibles = estado.tipo === "exito"
    ? estado.profesionales.filter(({ nombre_completo }) => normalizar(nombre_completo).includes(normalizar(busqueda)))
    : [];

  return (
    <>
      <PageTitle
        eyebrow="Equipo de atención"
        title="Profesionales"
        description="Consulta el equipo activo de psicología y odontología y crea nuevas cuentas."
        action={
          <button className="btn primary" type="button" onClick={() => setCreando(true)}>
            <Icon name="plus" /> Crear profesional
          </button>
        }
      />

      {estado.tipo === "cargando" && <EstadoCarga mensaje="Cargando profesionales…" />}
      {estado.tipo === "error" && (
        <EstadoError mensaje={estado.mensaje} onReintentar={() => setIntento((actual) => actual + 1)} />
      )}
      {estado.tipo === "exito" && estado.profesionales.length === 0 && (
        <EstadoVacio titulo="Sin profesionales" mensaje="Todavía no hay profesionales activos." />
      )}
      {estado.tipo === "exito" && estado.profesionales.length > 0 && (
        <div className="surface table-wrap">
          <div className="table-search">
            <div className="search-box">
              <Icon name="search" />
              <input
                aria-label="Buscar profesional"
                placeholder="Buscar por nombre"
                value={busqueda}
                onChange={(event) => setBusqueda(event.target.value)}
              />
            </div>
          </div>
          {visibles.length === 0 ? (
            <EstadoVacio compacto mensaje="Ningún profesional coincide con la búsqueda." />
          ) : (
            <table>
              <thead><tr><th>Profesional</th><th>Especialidad</th></tr></thead>
              <tbody>
                {visibles.map((profesional) => (
                  <tr key={profesional.id}>
                    <td>
                      <div className="table-person">
                        <span className="avatar pale" aria-hidden="true">{iniciales(profesional.nombre_completo)}</span>
                        <strong>{profesional.nombre_completo}</strong>
                      </div>
                    </td>
                    <td>{ESPECIALIDADES[profesional.especialidad]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {creando && (
        <FormularioProfesional
          onClose={() => setCreando(false)}
          onCreado={(respuesta) => {
            setCreando(false);
            setCreado(respuesta);
            setIntento((actual) => actual + 1);
          }}
        />
      )}
      {creado && <ContrasenaTemporal creado={creado} onClose={() => setCreado(null)} />}
    </>
  );
}

function FormularioProfesional({ onClose, onCreado }: {
  onClose: () => void;
  onCreado: (respuesta: CrearProfesionalRespuesta) => void;
}) {
  const formulario = useRef<HTMLFormElement>(null);
  const enCurso = useRef(false);
  const [datos, setDatos] = useState(VACIO);
  const [errores, setErrores] = useState<ErroresValidacion<CampoProfesional>>({});
  const [general, setGeneral] = useState("");
  const [enviando, setEnviando] = useState(false);

  const control = (campo: CampoProfesional) => ({
    name: campo,
    value: datos[campo],
    onChange: (event: { target: { value: string } }) =>
      setDatos((actual) => ({ ...actual, [campo]: event.target.value })),
  });

  function mostrarErrores(porCampo: ErroresValidacion<CampoProfesional>) {
    setErrores(porCampo);
    const primero = ORDEN_CAMPOS.find((campo) => porCampo[campo]);
    const elemento = primero && formulario.current?.elements.namedItem(primero);
    if (elemento instanceof HTMLElement) elemento.focus();
  }

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enCurso.current) return;
    setGeneral("");
    const limpios = {
      ...datos,
      nombre_completo: datos.nombre_completo.trim(),
      numero_documento: datos.numero_documento.trim(),
      correo: datos.correo.trim(),
    };
    const locales = validarProfesional(limpios, fechaActualBogota(new Date()));
    mostrarErrores(locales);
    if (Object.keys(locales).length) return;

    enCurso.current = true;
    setEnviando(true);
    try {
      onCreado(await api.post<CrearProfesionalRespuesta>("/profesionales", limpios));
    } catch (error) {
      if (seAtiendeGlobalmente(error)) return;
      const porCampo: ErroresValidacion<CampoProfesional> = {};
      if (error instanceof ApiError) {
        for (const campo of ORDEN_CAMPOS) {
          const mensaje = error.mensajeDe(campo);
          if (mensaje) porCampo[campo] = mensaje;
        }
      }
      if (Object.keys(porCampo).length) mostrarErrores(porCampo);
      else setGeneral(mensajeDeError(error, "No se pudo crear el profesional. Intenta de nuevo."));
    } finally {
      enCurso.current = false;
      setEnviando(false);
    }
  }

  return (
    <Modal title="Crear profesional" onClose={() => { if (!enCurso.current) onClose(); }}>
      <form ref={formulario} onSubmit={(event) => void guardar(event)} noValidate autoComplete="off">
        <div className="two-col">
          <Field label="Nombre completo" error={errores.nombre_completo}>
            <input {...control("nombre_completo")} required placeholder="Nombres y apellidos" />
          </Field>
          <Field label="Especialidad" error={errores.especialidad}>
            <select {...control("especialidad")}>
              {Object.entries(ESPECIALIDADES).map(([valor, etiqueta]) => <option key={valor} value={valor}>{etiqueta}</option>)}
            </select>
          </Field>
          <Field label="Tipo de documento" help="El que usará para ingresar." error={errores.tipo_documento}>
            <select {...control("tipo_documento")}>
              {TIPOS_DOCUMENTO.map(([valor, etiqueta]) => <option key={valor} value={valor}>{etiqueta}</option>)}
            </select>
          </Field>
          <Field label="Número de documento" help="Entre 4 y 20 letras o números." error={errores.numero_documento}>
            <input {...control("numero_documento")} required placeholder="Número de identificación" />
          </Field>
          <Field label="Correo institucional" help="Debe terminar en @correounivalle.edu.co" error={errores.correo}>
            <input {...control("correo")} required type="email" placeholder="nombre@correounivalle.edu.co" />
          </Field>
          <Field label="Fecha de nacimiento" help="Como aparece en su documento." error={errores.fecha_nacimiento}>
            <input {...control("fecha_nacimiento")} required type="date" max={fechaActualBogota(new Date())} />
          </Field>
        </div>
        {general && <p className="error-note" role="alert">{general}</p>}
        <div className="form-actions">
          <button className="btn secondary" type="button" disabled={enviando} onClick={onClose}>Cancelar</button>
          <button className="btn primary" type="submit" disabled={enviando}>
            {enviando ? "Guardando…" : "Guardar profesional"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ContrasenaTemporal({ creado, onClose }: { creado: CrearProfesionalRespuesta; onClose: () => void }) {
  const [copia, setCopia] = useState("");
  const [advertido, setAdvertido] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(creado.contrasena_temporal);
      setCopia("Contraseña copiada.");
    } catch {
      setCopia("No se pudo copiar. Selecciona la contraseña y cópiala manualmente.");
    }
  }

  return (
    // Escape o la X avisan la primera vez: cerrar por accidente perdería la contraseña.
    <Modal title="Profesional creado" onClose={() => { if (advertido) onClose(); else setAdvertido(true); }}>
      <div className="password-once">
        <span className="success-mark"><Icon name="check" size={30} /></span>
        <p>
          Entrega esta contraseña temporal a {creado.profesional.nombre_completo} por un canal seguro.
          Deberá cambiarla la primera vez que ingrese.
        </p>
        <div>
          <code>{creado.contrasena_temporal}</code>
          <button className="icon-button" type="button" aria-label="Copiar contraseña" onClick={() => void copiar()}>
            <Icon name="copy" />
          </button>
        </div>
        <p role="status">{copia}</p>
        <strong>Solo se muestra esta vez.</strong>
        {advertido && (
          <p className="error-note" role="alert">
            Guarda la contraseña antes de cerrar: no podrás volver a verla. Cierra otra vez para continuar.
          </p>
        )}
        <button className="btn primary full" type="button" onClick={onClose}>Ya la guardé</button>
      </div>
    </Modal>
  );
}

export default Professionals;
