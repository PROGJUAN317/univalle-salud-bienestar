import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, onSesionExpirada, sesion } from "@/lib/api";
import type { Usuario } from "@/lib/types";

export type DatosRegistro = {
  tipo_documento: string;
  numero_documento: string;
  nombre_completo: string;
  correo: string;
  fecha_nacimiento: string;
  vinculo: string;
  contrasena: string;
};

type Estado = "cargando" | "anonimo" | "autenticado";

type AuthValor = {
  estado: Estado;
  sesionTerminada: boolean;
  /** Persona con sesión iniciada. Solo es null cuando estado !== "autenticado". */
  usuario: Usuario | null;
  /** Lanza ApiError si las credenciales son inválidas o hay límite de intentos. */
  iniciarSesion: (tipo_documento: string, numero_documento: string, contrasena: string) => Promise<Usuario>;
  /** Crea la cuenta de paciente. No inicia sesión (así lo define el backend). */
  registrar: (datos: DatosRegistro) => Promise<string>;
  cerrarSesion: () => void;
  /** Vuelve a pedir el perfil (p. ej. tras cambiar la contraseña). */
  refrescarPerfil: () => Promise<void>;
  cambiarContrasena: (contrasena_actual: string, contrasena_nueva: string) => Promise<string>;
};

const AuthContext = createContext<AuthValor | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>(() => (sesion.leer() ? "cargando" : "anonimo"));
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [sesionTerminada, setSesionTerminada] = useState(false);
  const cerrarSesion = useCallback(() => {
    sesion.borrar();
    setUsuario(null);
    setEstado("anonimo");
    setSesionTerminada(false);
  }, []);

  const manejarSesionExpirada = useCallback(() => {
    sesion.borrar();
    setUsuario(null);
    setEstado("anonimo");
    setSesionTerminada(true);
  }, []);

  const cargarPerfil = useCallback(async () => {
    const { usuario } = await api.get<{ usuario: Usuario }>("/auth/yo");
    setUsuario(usuario);
    setEstado("autenticado");
    setSesionTerminada(false);
    return usuario;
  }, []);

  // Al abrir o recargar la página: si hay token guardado, se valida pidiendo el perfil.
  useEffect(() => {
    if (!sesion.leer()) return;

    cargarPerfil().catch(() => {
      if (sesion.leer()) cerrarSesion();
    });
  }, [cargarPerfil, cerrarSesion]);

  // Si cualquier petición protegida recibe 401 de sesión vencida, se vuelve al login.
  useEffect(() => {
    onSesionExpirada(manejarSesionExpirada);
    return () => onSesionExpirada(null);
  }, [manejarSesionExpirada]);

  const iniciarSesion: AuthValor["iniciarSesion"] = useCallback(async (tipo_documento, numero_documento, contrasena) => {
    const { token } = await api.post<{ token: string }>("/auth/login", { tipo_documento, numero_documento, contrasena });
    sesion.guardar(token);
    try {
      return await cargarPerfil();
    } catch (error) {
      if (sesion.leer()) cerrarSesion();
      throw error;
    }
  }, [cargarPerfil, cerrarSesion]);

  const registrar: AuthValor["registrar"] = useCallback(async (datos) => {
    const { mensaje } = await api.post<{ mensaje: string }>("/auth/registro", datos);
    return mensaje;
  }, []);

  const cambiarContrasena: AuthValor["cambiarContrasena"] = useCallback(async (contrasena_actual, contrasena_nueva) => {
    const { mensaje } = await api.patch<{ mensaje: string }>("/auth/contrasena", {
      contrasena_actual,
      contrasena_nueva,
    });
    setUsuario((actual) => actual ? { ...actual, debe_cambiar_contrasena: false } : actual);
    return mensaje;
  }, []);

  const refrescarPerfil = useCallback(async () => { await cargarPerfil(); }, [cargarPerfil]);

  const valor = useMemo(
    () => ({ estado, sesionTerminada, usuario, iniciarSesion, registrar, cerrarSesion, refrescarPerfil, cambiarContrasena }),
    [estado, sesionTerminada, usuario, iniciarSesion, registrar, cerrarSesion, refrescarPerfil, cambiarContrasena],
  );
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValor {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}

/** Atajo para pantallas que solo existen con sesión: garantiza que `usuario` no es null. */
export function useUsuario(): Usuario {
  const { usuario } = useAuth();
  if (!usuario) throw new Error("useUsuario requiere una sesión iniciada");
  return usuario;
}
