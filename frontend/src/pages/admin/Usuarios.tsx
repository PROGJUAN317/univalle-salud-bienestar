import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { useAuth, useUsuario } from "@/auth/AuthContext";
import BuscadorPersonas from "@/components/BuscadorPersonas";
import { Field, Modal, PageTitle } from "@/components/ui";
import { api } from "@/lib/api";
import { mensajeDeError, seAtiendeGlobalmente } from "@/lib/errores";
import { roleNames } from "@/lib/nav";
import type { Role, UsuarioEncontrado, UsuarioModificado, UsuarioModificadoRespuesta } from "@/lib/types";

type Accion = "rol" | "estado";

const OPCIONES: Record<Accion, { titulo: string; etiqueta: string; opciones: [string, string][] }> = {
  rol: {
    titulo: "Cambiar rol",
    etiqueta: "Nuevo rol",
    opciones: (["paciente", "profesional", "administrador"] as Role[]).map((rol) => [rol, roleNames[rol]]),
  },
  estado: {
    titulo: "Activar o desactivar",
    etiqueta: "Nuevo estado",
    opciones: [["activa", "Cuenta activa"], ["inactiva", "Cuenta inactiva"]],
  },
};

const CONSECUENCIAS: Record<string, string> = {
  paciente: "Podrá agendar sus citas e inscribirse a eventos. Si era profesional, dejará de aparecer para agendar.",
  profesional: "Solo es posible si ya tiene una especialidad registrada. Las cuentas nuevas se crean en Profesionales.",
  administrador: "Podrá gestionar usuarios, profesionales, eventos y citas de otras personas.",
  activa: "Podrá volver a ingresar con su documento y contraseña.",
  inactiva: "No podrá ingresar, pero se conserva su historial. Sus citas futuras no se cancelan solas.",
};

function Usuarios() {
  const usuario = useUsuario();
  const { refrescarPerfil } = useAuth();
  const [cambio, setCambio] = useState<{ accion: Accion; persona: UsuarioEncontrado } | null>(null);
  const [modificado, setModificado] = useState<UsuarioModificado | null>(null);

  const esPropia = (persona: UsuarioEncontrado) => String(persona.id) === String(usuario.id);

  function terminar(resultado: UsuarioModificado, propia: boolean) {
    setCambio(null);
    setModificado(resultado);
    // Si cambió su propia cuenta, el menú y los permisos deben actualizarse de inmediato.
    // Un 401 (cuenta desactivada) ya lleva al inicio de sesión de forma global.
    if (propia) refrescarPerfil().catch(() => undefined);
  }

  return (
    <>
      <PageTitle
        eyebrow="Administración"
        title="Gestión de usuarios"
        description="Busca una cuenta para cambiar su rol, activarla o desactivarla."
      />
      <BuscadorPersonas
        titulo="Buscar una cuenta"
        descripcion="Incluye todos los roles y también las cuentas inactivas."
        onBuscar={() => setModificado(null)}
        acciones={(persona) => (Object.keys(OPCIONES) as Accion[]).map((accion) => (
          <button
            key={accion}
            className="btn secondary"
            type="button"
            aria-label={`${OPCIONES[accion].titulo}: ${persona.nombre_completo}, ${persona.tipo_documento}`}
            onClick={() => { setModificado(null); setCambio({ accion, persona }); }}
          >
            {OPCIONES[accion].titulo}
          </button>
        ))}
      />
      <div role="status">
        {modificado && (
          <p className="info-note cambio-guardado">
            Cambio guardado. {modificado.nombre_completo} tiene el rol {roleNames[modificado.rol]} y su cuenta
            está {modificado.activo ? "activa" : "inactiva"}.
          </p>
        )}
      </div>
      {cambio && (
        <FormularioCambio
          {...cambio}
          propia={esPropia(cambio.persona)}
          onClose={() => setCambio(null)}
          onGuardado={(resultado) => terminar(resultado, esPropia(cambio.persona))}
        />
      )}
    </>
  );
}

function FormularioCambio({ accion, persona, propia, onClose, onGuardado }: {
  accion: Accion;
  persona: UsuarioEncontrado;
  propia: boolean;
  onClose: () => void;
  onGuardado: (resultado: UsuarioModificado) => void;
}) {
  const { titulo, etiqueta, opciones } = OPCIONES[accion];
  const enCurso = useRef(false);
  // La búsqueda no trae el rol ni el estado actual: no se preselecciona nada para no sugerir uno falso.
  const [valor, setValor] = useState("");
  const [errorCampo, setErrorCampo] = useState<string>();
  const [errorGeneral, setErrorGeneral] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enCurso.current) return;
    setErrorGeneral("");
    setErrorCampo(valor ? undefined : "Elige una opción.");
    if (!valor) return;

    enCurso.current = true;
    setEnviando(true);
    try {
      const { usuario } = await api.patch<UsuarioModificadoRespuesta>(
        `/usuarios/${encodeURIComponent(persona.id)}/${accion}`,
        accion === "rol" ? { rol: valor } : { activo: valor === "activa" },
      );
      onGuardado(usuario);
    } catch (error) {
      if (seAtiendeGlobalmente(error)) return;
      setErrorGeneral(mensajeDeError(error, "No se pudo guardar el cambio. Intenta de nuevo."));
    } finally {
      enCurso.current = false;
      setEnviando(false);
    }
  }

  return (
    <Modal title={titulo} onClose={() => { if (!enCurso.current) onClose(); }}>
      <form onSubmit={(event) => void guardar(event)} noValidate>
        <div className="modal-summary cambio-persona">
          <strong>{persona.nombre_completo}</strong>
          <span>{persona.tipo_documento} · {persona.numero_documento}</span>
        </div>
        <Field label={etiqueta} help={CONSECUENCIAS[valor]} error={errorCampo}>
          <select
            required
            value={valor}
            onChange={(event) => { setValor(event.target.value); setErrorCampo(undefined); }}
          >
            <option value="">Elige una opción</option>
            {opciones.map(([id, texto]) => <option key={id} value={id}>{texto}</option>)}
          </select>
        </Field>
        {propia && <p className="info-note">Esta es tu propia cuenta: podrías perder el acceso a la administración.</p>}
        {errorGeneral && <p className="error-note" role="alert">{errorGeneral}</p>}
        <div className="form-actions">
          <button className="btn secondary" type="button" disabled={enviando} onClick={onClose}>Cancelar</button>
          <button className="btn primary" type="submit" disabled={enviando}>
            {enviando ? "Guardando…" : "Guardar cambio"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default Usuarios;
