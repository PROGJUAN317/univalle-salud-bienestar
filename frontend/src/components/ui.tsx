import { Children, cloneElement, isValidElement,useEffect, useId, useRef } from "react";
import type { HTMLAttributes, KeyboardEvent, ReactNode } from "react";
import { devolverFoco } from "@/lib/pantalla";

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4m8-4v4M3 10h18" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    spark: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 16 .7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16Z" /></>,
    plus: <path d="M12 5v14M5 12h14" />,
    grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    users: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-2a6 6 0 0 1 12 0v2M17 4a3 3 0 0 1 0 6m1 4a5 5 0 0 1 3 4v2" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    menu: <path d="M4 7h16M4 12h16M4 17h16" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    arrow: <path d="m9 18 6-6-6-6" />,
    back: <path d="m15 18-6-6 6-6" />,
    check: <path d="m5 12 4 4L19 6" />,
    copy: <><rect x="8" y="8" width="11" height="11" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    logout: <><path d="M10 4H4v16h6M14 8l4 4-4 4m4-4H9" /></>,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></>,
    chat: <><path d="M21 12a8 8 0 0 1-9 8 9 9 0 0 1-4-.9L3 21l1.7-4.2A8 8 0 1 1 21 12Z" /><path d="M8 12h.01M12 12h.01M16 12h.01" /></>,
    code: <><path d="m9 18-6-6 6-6M15 6l6 6-6 6M14 4l-4 16" /></>,
    trash: <><path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6M14 11v6" /></>,
    voz: <><path d="M4 9v6h4l5 4V5L8 9H4Z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></>,
    silencio: <><path d="M4 9v6h4l5 4V5L8 9H4Z" /><path d="m17 9 5 6m0-6-5 6" /></>,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8h.01" /></>,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`logo ${compact ? "logo-compact" : ""}`} role="img" aria-label="nexo UV">
      <img src="/assets/bc385.svg" alt="" />
      {!compact && (
        <div className="logo-copy">
          <div className="logo-name"><span>ne<b>x</b>o</span><small>UV</small></div>
          <small className="logo-slogan">Conecta con quien te cuida</small>
        </div>
      )}
    </div>
  );
}

export function Field({
  label,
  help,
  error,
  children,
}: {
  label: string;
  help?: string;
  error?: string;
  children: ReactNode;
}) {
  const fieldId = useId();
  const messageId = error
    ? `${fieldId}-error`
    : help
      ? `${fieldId}-help`
      : undefined;

  const describedChildren = Children.map(children, (child) => {
    if (!isValidElement<HTMLAttributes<HTMLElement>>(child)) {
      return child;
    }

    const existingDescription = child.props["aria-describedby"];
    const describedBy = [existingDescription, messageId]
      .filter(Boolean)
      .join(" ");

    return cloneElement(child, {
      "aria-describedby": describedBy || undefined,
      "aria-invalid": error ? true : child.props["aria-invalid"],
    });
  });

  return (
    <div className="field">
      {/* La ayuda y el error van fuera de la etiqueta: son descripción, no parte del nombre. */}
      <label>
        <span>{label}</span>
        {describedChildren}
      </label>
      {error ? (
        <small id={messageId} className="error-text" role="alert">
          {error}
        </small>
      ) : help ? (
        <small id={messageId}>{help}</small>
      ) : null}
    </div>
  );
}

export function PageTitle({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-title"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

const SELECTOR_FOCOS =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';


export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLElement | null>(null);
  const tituloId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const focoAnterior =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const primerControl =
      dialog.querySelector<HTMLElement>(SELECTOR_FOCOS);

    (primerControl ?? dialog).focus();

    return () => devolverFoco(focoAnterior);
  }, []);

  function manejarTeclado(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key !== "Tab") return;

    const dialog = dialogRef.current;
    if (!dialog) return;

    const controles = Array.from(
      dialog.querySelectorAll<HTMLElement>(SELECTOR_FOCOS),
    ).filter(
      (control) =>
        control.tabIndex >= 0 &&
        !control.closest('[hidden], [aria-hidden="true"]'),
    );

    if (controles.length === 0) {
      event.preventDefault();
      dialog.focus();
      return;
    }

    const primero = controles[0];
    const ultimo = controles[controles.length - 1];
    const focoActual = document.activeElement;

    if (event.shiftKey && focoActual === primero) {
      event.preventDefault();
      ultimo.focus();
    } else if (!event.shiftKey && focoActual === ultimo) {
      event.preventDefault();
      primero.focus();
    }
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <section
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        tabIndex={-1}
        onKeyDown={manejarTeclado}
      >
        <div className="modal-head">
          <h2 id={tituloId}>{title}</h2>
          <button
            className="icon-button"
            aria-label="Cerrar"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function EstadoCarga({ mensaje = "Cargando…" }: { mensaje?: string }) {
  return (
    <div className="estado-carga" role="status" aria-busy="true">
      {mensaje}
    </div>
  );
}

export function EstadoVacio({
  titulo,
  mensaje,
  compacto = false,
  nivel = 2,
  accion,
  children,
}: {
  titulo?: string;
  mensaje: string;
  compacto?: boolean;
  /** Nivel del encabezado: 2 bajo el título de la pantalla, 3 dentro de una sección con h2. */
  nivel?: 2 | 3;
  /** Botón con el siguiente paso posible. */
  accion?: ReactNode;
  children?: ReactNode;
}) {
  const Titulo = `h${nivel}` as const;
  return (
    <div className={compacto ? "empty-inline" : "empty-state"}>
      {children}
      <div role="status">
        {titulo && <Titulo>{titulo}</Titulo>}
        <p>{mensaje}</p>
      </div>
      {accion}
    </div>
  );
}

export function EstadoError({
  mensaje,
  onReintentar,
  onCerrarSesion,
  reintentarEn,
}: {
  mensaje: string;
  onReintentar: () => void;
  onCerrarSesion?: () => void;
  reintentarEn?: number;
}) {
  return (
    <div className="error-state" role="alert">
      <p>{mensaje}</p>
      {reintentarEn !== undefined && reintentarEn > 0 && (
        // Sin anuncio por segundo: el mensaje de error ya se leyó completo una vez.
        <p role="status" aria-live="off">Podrás reintentar en {reintentarEn} s.</p>
      )}
      <button
        className="btn secondary"
        type="button"
        disabled={reintentarEn !== undefined && reintentarEn > 0}
        onClick={onReintentar}
      >
        Reintentar
      </button>
      {onCerrarSesion && (
        <button className="btn secondary" type="button" onClick={onCerrarSesion}>
          Cerrar sesión
        </button>
      )}
    </div>
  );
}

export function EstadoSesionTerminada() {
  return (
    <div className="session-ended" role="alert">
      <p>Tu sesión terminó. Ingresa de nuevo.</p>
    </div>
  );
}
