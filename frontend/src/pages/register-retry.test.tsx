// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AuthProvider } from "@/auth/AuthContext";
import Register from "./Register";

const fetchSimulado = vi.fn();
const onDone = vi.fn();

beforeEach(() => {
  fetchSimulado.mockReset();
  onDone.mockReset();
  vi.stubGlobal("fetch", fetchSimulado);
  vi.stubGlobal("sessionStorage", {
    getItem: vi.fn(() => null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function completarFormulario() {
  fireEvent.change(screen.getByPlaceholderText("Ej. 1110456789"), {
    target: { value: "12345678" },
  });
  fireEvent.change(screen.getByPlaceholderText("Nombres y apellidos"), {
    target: { value: "Ana Pérez" },
  });

  const correos = screen.getAllByPlaceholderText(
    "nombre@correounivalle.edu.co",
  );
  fireEvent.change(correos[0], {
    target: { value: "ana@correounivalle.edu.co" },
  });
  fireEvent.change(correos[1], {
    target: { value: "ana@correounivalle.edu.co" },
  });

  fireEvent.change(document.querySelector('input[type="date"]')!, {
    target: { value: "2000-01-01" },
  });
  fireEvent.change(screen.getByPlaceholderText("Crea una contraseña segura"), {
    target: { value: "Clave123" },
  });
  fireEvent.change(screen.getByPlaceholderText("Escríbela de nuevo"), {
    target: { value: "Clave123" },
  });
}

it.each([
  {
    descripcion: "fallo de conexión",
    preparar: () =>
      fetchSimulado.mockRejectedValueOnce(new TypeError("fetch failed")),
    mensaje:
      "No pudimos conectarnos con el servidor. Revisa tu conexión e intenta de nuevo.",
  },
  {
    descripcion: "respuesta 503",
    preparar: () =>
      fetchSimulado.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              codigo: "SERVICIO_NO_DISPONIBLE",
              mensaje: "Servicio temporalmente no disponible.",
            },
          }),
          { status: 503 },
        ),
      ),
    mensaje: "Servicio temporalmente no disponible.",
  },
])("permite reintentar el registro tras $descripcion", async ({ preparar, mensaje }) => {
  preparar();
  fetchSimulado.mockResolvedValueOnce(
    new Response(
      JSON.stringify({ mensaje: "Cuenta creada. Ahora puedes iniciar sesión." }),
      { status: 201 },
    ),
  );

  render(
    <AuthProvider>
      <Register onBack={vi.fn()} onDone={onDone} />
    </AuthProvider>,
  );

  completarFormulario();
  fireEvent.click(screen.getByRole("button", { name: /Crear mi cuenta/ }));

  expect(await screen.findByText(mensaje)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));

  await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
  expect(fetchSimulado).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
});

it.each([
  {
    descripcion: "400 con detalles",
    status: 400,
    respuesta: {
      error: {
        codigo: "DATOS_INVALIDOS",
        mensaje: "Hay datos por corregir.",
        detalles: [{ campo: "correo", mensaje: "Revisa el correo." }],
      },
    },
    mensajeVisible: "Revisa el correo.",
  },
  {
    descripcion: "409 de cuenta existente",
    status: 409,
    respuesta: {
      error: {
        codigo: "CUENTA_EXISTENTE",
        mensaje: "Ya existe una cuenta con esos datos.",
      },
    },
    mensajeVisible: "Ya existe una cuenta con esos datos.",
  },
  {
    descripcion: "429 con límite de intentos",
    status: 429,
    respuesta: {
      error: {
        codigo: "LIMITE_DE_REGISTROS",
        mensaje: "Intenta de nuevo más tarde.",
      },
    },
    mensajeVisible: "Intenta de nuevo más tarde.",
    retryAfter: "30",
  },
])(
  "no muestra Reintentar para $descripcion",
  async ({ status, respuesta, mensajeVisible, retryAfter }) => {
    fetchSimulado.mockResolvedValueOnce(
      new Response(JSON.stringify(respuesta), {
        status,
        headers: retryAfter ? { "Retry-After": retryAfter } : undefined,
      }),
    );

    render(
      <AuthProvider>
        <Register onBack={vi.fn()} onDone={onDone} />
      </AuthProvider>,
    );

    completarFormulario();
    fireEvent.click(screen.getByRole("button", { name: /Crear mi cuenta/ }));

    expect(await screen.findByText(mensajeVisible)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
  },
);