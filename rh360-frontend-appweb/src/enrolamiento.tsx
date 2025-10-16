import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import logoempresa from "./assets/logo.png";
import rh360 from "./assets/rh360.png";
import { servicioApi } from "./lib/api";
import type { Empleado } from "./lib/api";
import clsx from "clsx";

type RespuestaCrearEmpleadoOk = {
  success: true;
  message: string;
  employee: Empleado;
  face_registered: boolean;
  next_step: string;
};

type EstadoSistema = "verificando" | "en_linea" | "desconectado";

type EmpleadoConId = Empleado & { id?: string; employee_id?: string };
function getEmployeeId(e: EmpleadoConId | null): string | undefined {
  return e?.id ?? e?.employee_id;
}
const URL_BASE_API = import.meta.env.VITE_API_BASE_URL as string | undefined;

export default function Enrolamiento() {
  const [estadoSistema, setEstadoSistema] =
    useState<EstadoSistema>("verificando");
  const [mostrarformulario, setMostrarformulario] = useState(false);
  const [nombre, setNombre] = useState("");
  const [rut, setRut] = useState("");
  const [correo, setCorreo] = useState("");
  const [telefono, setTelefono] = useState("");
  const [clave, setClave] = useState("");
  const [confirmarClave, setConfirmarClave] = useState("");

  // Estados para la cámara y registro facial
  const [mostrarCamara, setMostrarCamara] = useState(false);
  const [empleadoCreado, setEmpleadoCreado] = useState<Empleado | null>(null);
  const [fotos, setFotos] = useState<
    Array<{
      blob: Blob;
      type: string;
      preview: string;
    }>
  >([]);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [registrando, setRegistrando] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [mostrarCamposAdicionales, setMostrarCamposAdicionales] =
    useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Estado para detección de liveness
  const [livenessStatus, setLivenessStatus] = useState<{
    isReal: boolean | null;
    message: string;
    checking: boolean;
    confidence?: number;
  }>({
    isReal: null,
    message: "🤖 Inicializando modelo de IA",
    checking: false,
    confidence: 0,
  });
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    const verificarSistema = async () => {
      const estaEnLinea = await servicioApi.verificarSalud();
      setEstadoSistema(estaEnLinea ? "en_linea" : "desconectado");
    };
    void verificarSistema();
    const intervalo = window.setInterval(verificarSistema, 30000);
    return () => clearInterval(intervalo);
  }, []);

  const verificarUsuarioExistente = async (
    rut: string
  ): Promise<Empleado | null> => {
    try {
      const rutFormateado = formatearRut(rut.trim());
      const response = await fetch(
        `${URL_BASE_API}/api/check-employee/${encodeURIComponent(
          rutFormateado
        )}`
      );
      if (response.ok) {
        const data = await response.json();
        return data.employee || null;
      }
      return null;
    } catch (error) {
      console.error("Error al verificar usuario existente:", error);
      return null;
    }
  };

  // Función para validar el formato del RUT chileno
  const validarFormatoRut = (rut: string): boolean => {
    // Patrón para validar formato: 12.345.678-9 o 12345678-9 o 123456789
    const rutPattern = /^\d{1,2}(?:\.?\d{3}){2}-?[\dkK]$/;
    return rutPattern.test(rut);
  };

  // Función para validar el dígito verificador del RUT
  const validarDigitoVerificador = (rut: string): boolean => {
    // Limpiar el RUT
    const rutLimpio = rut.replace(/\./g, "").replace(/-/g, "").toUpperCase();

    // Separar número y dígito verificador
    const cuerpo = rutLimpio.slice(0, -1);
    const dv = rutLimpio.slice(-1);

    // Calcular dígito verificador
    let suma = 0;
    let multiplo = 2;

    // Calcular suma ponderada
    for (let i = cuerpo.length - 1; i >= 0; i--) {
      suma += parseInt(cuerpo.charAt(i)) * multiplo;
      multiplo = multiplo === 7 ? 2 : multiplo + 1;
    }

    // Calcular dígito verificador esperado
    const dvEsperado = 11 - (suma % 11);
    const dvCalculado =
      dvEsperado === 11 ? "0" : dvEsperado === 10 ? "K" : dvEsperado.toString();

    return dv === dvCalculado;
  };

  // Función para validar RUT completo
  const validarRut = (rut: string): { valido: boolean; mensaje: string } => {
    if (!rut.trim()) {
      return { valido: false, mensaje: "El RUT no puede estar vacío" };
    }

    if (!validarFormatoRut(rut)) {
      return { valido: false, mensaje: "El formato del RUT no es válido" };
    }

    if (!validarDigitoVerificador(rut)) {
      return { valido: false, mensaje: "El RUT no es válido" };
    }

    return { valido: true, mensaje: "" };
  };

  const formatearRut = (rut: string): string => {
    // Eliminar puntos y guión
    let rutLimpio = rut.replace(/\./g, "").replace(/-/g, "");
    // Si no tiene dígito verificador, agregar -0
    if (!rutLimpio.includes("-") && rutLimpio.length > 0) {
      rutLimpio = rutLimpio.slice(0, -1) + "-" + rutLimpio.slice(-1);
    }
    return rutLimpio.toUpperCase();
  };

  const verificarEmpleado = async () => {
    // Validar que se hayan ingresado nombre y RUT
    if (!nombre.trim() || !rut.trim()) {
      setError("Debes ingresar nombre y RUT");
      return;
    }

    // Validar formato y dígito verificador del RUT
    const validacionRut = validarRut(rut.trim());
    if (!validacionRut.valido) {
      setError(`RUT inválido: ${validacionRut.mensaje}`);
      return;
    }

    try {
      setRegistrando(true);
      setError("");
      setMensaje("Verificando empleado...");

      // Formatear RUT (ej: 12345678-9 o 12.345.678-9 -> 12345678-9)
      const rutFormateado = formatearRut(rut.trim());

      // Verificar si el empleado existe
      const response = await fetch(
        `${URL_BASE_API}/api/check-employee/${encodeURIComponent(
          rutFormateado
        )}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
        }
      );

      // Verificar si la respuesta es JSON
      const contentType = response.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        const text = await response.text();
        console.error("Respuesta no es JSON:", text);
        throw new Error("Error en la respuesta del servidor");
      }

      const data = await response.json();

      // Si hay un error en la respuesta
      if (data.success === false) {
        throw new Error(data.message || "Error al verificar el empleado");
      }

      // Si el empleado no existe
      if (response.status === 404 || data.exists === false) {
        setMostrarCamposAdicionales(true);
        setMensaje("Por favor completa los siguientes datos para registrarte.");
        return;
      }

      // Si el empleado existe
      if (data.face_registered) {
        // Si ya tiene fotos registradas
        setError("El colaborador ya está registrado.");
        setMostrarCamposAdicionales(false);
        setMostrarCamara(false);
      } else {
        // Si existe pero no tiene fotos registradas
        setEmpleadoCreado(data.employee);
        setMostrarCamara(true);
        setMostrarCamposAdicionales(false);
        void iniciarCamara();
      }
    } catch (err) {
      console.error("Error al verificar empleado:", err);
      // Si hay un error, asumimos que el empleado no existe
      setMostrarCamposAdicionales(true);
      setMensaje("Por favor completa los siguientes datos para registrarte.");
    } finally {
      setRegistrando(false);
    }
  };

  const crearEmpleadoBasico = async (omitirFotos: boolean = false) => {
    if (!nombre.trim() || !rut.trim()) {
      setError("Debes ingresar nombre y RUT");
      return;
    }

    // Formatear RUT
    const rutFormateado = formatearRut(rut.trim());

    if (!correo.trim() || !telefono.trim() || !clave || !confirmarClave) {
      setError("Debes completar todos los campos");
      return;
    }

    if (clave !== confirmarClave) {
      setError("Las contraseñas no coinciden");
      return;
    }

    if (!URL_BASE_API) {
      setError("Falta configurar VITE_API_BASE_URL en .env");
      return;
    }
    try {
      setRegistrando(true);
      setError("");
      setMensaje("Verificando datos...");

      // Validar que las contraseñas coincidan
      if (clave !== confirmarClave) {
        setError("Las contraseñas no coinciden");
        setRegistrando(false);
        return;
      }

      // Verificar si el usuario ya existe
      const existe = await verificarUsuarioExistente(rutFormateado);
      if (existe) {
        setError("Ya existe un empleado con este RUT");
        setRegistrando(false);
        return;
      }

      // Crear empleado
      setMensaje("Creando cuenta...");
      const response = await fetch(
        `${URL_BASE_API}/api/create-employee-basic/`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: nombre.trim(),
            rut: rutFormateado,
            email: correo.trim(),
            // Se omite el campo phone ya que no está en el modelo
            password: clave,
            department: "General",
            position: "Empleado",
            skip_face_registration: omitirFotos, // Indicar al backend que se omite el registro facial
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || "Error al crear el empleado");
      }

      const data = (await response.json()) as RespuestaCrearEmpleadoOk;
      setEmpleadoCreado(data.employee);
      setMensaje(data.message);

      // Si el usuario decidió omitir el registro facial o si el backend indica que no es necesario
      if (omitirFotos || data.face_registered !== false) {
        setMensaje("¡Registro completado exitosamente! " + data.message);
        setMostrarformulario(false);
        setMostrarCamara(false);
        // Limpiar el formulario después de un registro exitoso
        reiniciarFormulario();
        // Recargar la página después de 2 segundos
        setTimeout(() => {
          window.location.reload();
        }, 2000);
      } else {
        // Si se requiere registro facial, mostrar la cámara
        setMostrarCamara(true);
        await iniciarCamara();
      }
    } catch (err: unknown) {
      if (err instanceof Error) setError("Error de conexión: " + err.message);
      else setError("Ocurrió un error desconocido");
    } finally {
      setRegistrando(false);
    }
  };

  // Función para verificar liveness en tiempo real
  const verificarLivenessEnTiempoReal = async () => {
    if (!videoRef.current || !stream || livenessStatus.checking) return;

    try {
      setLivenessStatus((prev) => ({ ...prev, checking: true }));

      const canvas = document.createElement("canvas");
      const video = videoRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      // Convertir a blob
      const blob = await new Promise<Blob>((resolve) => {
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
          },
          "image/jpeg",
          0.85
        );
      });

      // Verificar con el backend
      const resultado = await servicioApi.verificarLiveness(blob);

      console.log("📊 Resultado liveness:", resultado);

      if (resultado.success) {
        // Extraer el porcentaje de confianza del mensaje si existe
        const confidence = (resultado as any).details?.confidence || 0;

        setLivenessStatus({
          isReal: resultado.is_real || false,
          message:
            resultado.message ||
            (resultado.is_real
              ? "✅ Rostro detectado con IA"
              : "⚠️ Imagen detectada con IA"),
          checking: false,
          confidence: confidence,
        });
      } else {
        console.error("❌ Error en liveness:", resultado.error);
        setLivenessStatus({
          isReal: null,
          message:
            resultado.error || resultado.message || "⚠️ Error de conexión",
          checking: false,
          confidence: 0,
        });
      }
    } catch (error) {
      console.error("Error en verificación de liveness:", error);
      setLivenessStatus((prev) => ({ ...prev, checking: false }));
    }
  };

  // useEffect para iniciar/detener verificación de liveness
  useEffect(() => {
    if (mostrarCamara && stream) {
      // Iniciar verificación cada 500ms
      intervalRef.current = window.setInterval(() => {
        void verificarLivenessEnTiempoReal();
      }, 500);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mostrarCamara, stream]);

  // --- cámara y registro facial igual que antes ---
  const iniciarCamara = async (): Promise<void> => {
    if (
      !("mediaDevices" in navigator) ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setError("Este dispositivo/navegador no soporta acceso a la cámara.");
      return;
    }
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: "user",
          frameRate: { ideal: 15, max: 30 },
        },
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        void videoRef.current.play();
      }
    } catch (err: unknown) {
      if (err instanceof Error)
        setError("Error al acceder a la cámara: " + err.message);
      else setError("Ocurrió un error desconocido al acceder a la cámara.");
    }
  };

  const detenerCamara = (): void => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
    }
  };
  // Función para capturar imagen como WebP
  const captureAsWebP = async (
    video: HTMLVideoElement,
    quality = 0.8
  ): Promise<{ blob: Blob; preview: string }> => {
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo obtener el contexto 2D");

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Error al capturar imagen"));
            return;
          }
          resolve({
            blob,
            preview: URL.createObjectURL(blob),
          });
        },
        "image/webp",
        quality
      );
    });
  };

  const capturarFoto = async (): Promise<void> => {
    if (registrando || !stream || !videoRef.current || fotos.length >= 3)
      return;

    // Bloquear si se detectó un rostro falso
    if (livenessStatus.isReal === false) {
      setError(
        "⚠️ No se puede registrar con una foto o pantalla. Usa tu rostro real."
      );
      return;
    }

    try {
      setMensaje(`Procesando imagen ${fotos.length + 1} de 3...`);

      // Capturar como WebP
      const { blob, preview } = await captureAsWebP(videoRef.current, 0.8);

      // Agregar la imagen al estado
      const nuevaFoto = {
        blob: blob,
        type: "image/webp",
        preview: preview,
      };

      const nuevasFotos = [...fotos, nuevaFoto];
      setFotos(nuevasFotos);

      // Si ya tenemos 3 fotos, comenzar el registro facial
      if (nuevasFotos.length >= 3) {
        setRegistrando(true);
        setMensaje("Preparando para enviar las imágenes al servidor...");
        void registrarCaracteristicasFaciales(nuevasFotos);
      } else {
        setMensaje(`Foto ${nuevasFotos.length} de 3 capturada.`);
      }
    } catch (error) {
      console.error("Error al procesar la imagen:", error);
      setError("Error al procesar la imagen. Por favor, inténtalo de nuevo.");
      setRegistrando(false);
    }
  };
  const registrarCaracteristicasFaciales = async (
    fotos: Array<{
      blob: Blob;
      type: string;
      preview: string;
    }>
  ): Promise<void> => {
    if (!empleadoCreado) {
      setError("No hay empleado para registrar el rostro.");
      return;
    }

    const employeeId = getEmployeeId(empleadoCreado as EmpleadoConId);
    if (!employeeId) {
      setError(
        "El empleado registrado no contiene un ID válido (id/employee_id)."
      );
      return;
    }

    if (!URL_BASE_API) {
      setError("Falta configurar VITE_API_BASE_URL en .env");
      return;
    }

    // Configuración de reintentos
    const MAX_RETRIES = 2;
    const INITIAL_TIMEOUT = 30000; // 30 segundos
    let retryCount = 0;
    let lastError: Error | null = null;

    // Función para realizar el intento de registro
    const attemptRegistration = async (
      attemptNumber: number
    ): Promise<boolean> => {
      const controller = new AbortController();
      const timeoutId = setTimeout(
        () => controller.abort(),
        INITIAL_TIMEOUT * (attemptNumber + 1)
      );

      try {
        setMensaje(
          `Procesando lote de 3 imágenes... ${
            attemptNumber > 0
              ? `(Intento ${attemptNumber + 1}/${MAX_RETRIES + 1})`
              : ""
          }`
        );

        // Crear FormData
        const formData = new FormData();
        formData.append("employee_id", employeeId);
        formData.append("is_quick_register", "true");
        formData.append("attempt", String(attemptNumber + 1));
        formData.append("batch_size", String(fotos.length));

        // Agregar cada imagen al FormData directamente como Blob WebP
        fotos.forEach((foto, index) => {
          formData.append("photos", foto.blob, `foto_${index + 1}.webp`);
        });

        console.log("Enviando lote de imágenes al servidor (FormData):", {
          employee_id: employeeId,
          photos_count: fotos.length,
          attempt: attemptNumber + 1,
        });

        // Realizar la petición con manejo de tiempo de espera
        const response = await Promise.race([
          fetch(`${URL_BASE_API}/api/register-face/`, {
            method: "POST",
            headers: {
              "X-Retry-Attempt": String(attemptNumber + 1),
              // No establecer 'Content-Type': el navegador lo hará automáticamente con el boundary correcto
            },
            body: formData,
            signal: controller.signal,
            credentials: "include",
          }),
          new Promise<Response>((_, reject) =>
            setTimeout(
              () => reject(new Error("Tiempo de espera agotado")),
              45000
            )
          ),
        ]);

        clearTimeout(timeoutId);

        // Procesar la respuesta
        const responseText = await response.text();
        const responseData = responseText ? JSON.parse(responseText) : {};

        if (!response.ok) {
          throw new Error(
            responseData?.message ||
              response.statusText ||
              `Error en la solicitud: ${response.status}`
          );
        }

        if (!responseData?.success) {
          throw new Error(
            responseData?.message || "Error en el registro facial"
          );
        }

        // Éxito
        setMensaje("¡Registro facial completado exitosamente!");
        detenerCamara();
        setTimeout(() => reiniciarFormulario(), 3000);
        return true;
      } catch (error) {
        clearTimeout(timeoutId);

        // Registrar el error
        const errorMessage =
          error instanceof Error ? error.message : "Error desconocido";
        console.error(`Intento ${attemptNumber + 1} fallido:`, errorMessage);

        // Actualizar el último error
        lastError = error instanceof Error ? error : new Error(String(error));

        // Si hay más intentos, esperar un momento antes de reintentar
        if (attemptNumber < MAX_RETRIES) {
          const delay = Math.min(1000 * Math.pow(2, attemptNumber), 10000);
          await new Promise((resolve) => setTimeout(resolve, delay));
        }

        return false;
      }
    };

    // Iniciar el proceso de registro con reintentos
    try {
      setRegistrando(true);
      setError("");

      // Verificar conexión antes de comenzar
      try {
        await fetch(URL_BASE_API, { method: "HEAD" });
      } catch (e) {
        throw new Error(
          "No se pudo conectar con el servidor. Verifica tu conexión a internet."
        );
      }

      // Realizar intentos secuenciales
      while (retryCount <= MAX_RETRIES) {
        const success = await attemptRegistration(retryCount);
        if (success) return; // Éxito, salir de la función
        retryCount++;
      }

      // Si llegamos aquí, todos los intentos fallaron
      throw lastError || new Error("Error desconocido en el registro facial");
    } catch (error: unknown) {
      console.error("Error en registrarCaracteristicasFaciales:", error);

      // Manejar diferentes tipos de errores
      if (error instanceof Error) {
        if (
          error.name === "AbortError" ||
          error.message.includes("Tiempo de espera agotado")
        ) {
          setError(
            "La solicitud está tomando demasiado tiempo. Verifica tu conexión e inténtalo de nuevo."
          );
        } else if (
          error.message.includes("Failed to fetch") ||
          error.message.includes("NetworkError")
        ) {
          setError(
            "No se pudo conectar con el servidor. Verifica tu conexión a internet."
          );
        } else if (
          error.message.includes("502") ||
          error.message.includes("504")
        ) {
          setError(
            "El servidor no está disponible en este momento. Por favor, inténtalo de nuevo más tarde."
          );
        } else if (error.message.includes("CORS")) {
          setError(
            "Error de CORS. Verifica que la URL del servidor sea correcta."
          );
        } else {
          setError(
            `Error durante el registro facial: ${
              error.message || "Error desconocido"
            }`
          );
        }
      } else {
        setError("Ocurrió un error desconocido durante el registro facial.");
      }

      // Mostrar botón de reintento manual
      setMensaje("");
    } finally {
      setRegistrando(false);
    }
  };

  const reiniciarFormulario = (): void => {
    setMostrarformulario(false);
    setMostrarCamara(false);
    setEmpleadoCreado(null);
    setFotos([]);
    setMensaje("");
    setError("");
    setRut("");
    setNombre("");
    setCorreo("");
    setTelefono("");
    setClave("");
    setConfirmarClave("");
  };

  const cancelarRegistro = (): void => {
    if (stream) {
      detenerCamara();
    }
    reiniciarFormulario();
    setMostrarformulario(false);
  };

  useEffect(() => {
    return () => {
      if (stream) {
        detenerCamara();
      }
    };
  }, [stream]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-700 text-white">
      <header className="flex justify-between gap-4 bg-slate-800 p-5 text-white items-center">
        <img
          src={logoempresa}
          className="w-13 md:w-24 lg:w-25"
          alt="Logo empresa"
        />
        <button
          className={`p-3 rounded-xl text-xs md:text-2xl text-white font-extrabold ${
            estadoSistema === "en_linea"
              ? "bg-green-600"
              : estadoSistema === "desconectado"
              ? "bg-red-600"
              : "bg-yellow-600"
          }`}
        >
          {estadoSistema === "en_linea"
            ? "● SISTEMA ACTIVO"
            : estadoSistema === "desconectado"
            ? "● DESCONECTADO"
            : "● VERIFICANDO"}
        </button>
        <img src={rh360} className="w-9 md:w-15 lg:w-25" alt="Logo RH360" />
      </header>
      <main className="flex flex-col items-center justify-center p-4">
        <h1
          className="font-bold text-center mt-4
                                text-5xl
                "
        >
          Enrolamiento Rápido
        </h1>
        {error && (
          <div
            role="alert"
            className="mt-4 w-full max-w-2xl bg-red-600/20 border border-red-600 text-red-200 px-4 py-2 rounded"
          >
            {error}
          </div>
        )}
        {mensaje && (
          <div className="mt-2 w-full max-w-2xl bg-green-600/20 border border-green-600 text-green-200 px-4 py-2 rounded">
            {mensaje}
          </div>
        )}

        {!mostrarformulario && !mostrarCamara && (
          <Button onClick={() => setMostrarformulario(true)} className="rounded-3xl mt-20 text-6xl px-40 py-30">Iniciar Enrolamiento</Button>

        )}
        {mostrarformulario && !mostrarCamara && !mostrarCamposAdicionales && (
          <div className="flex flex-col gap-4 mt-6 bg-slate-800 p-6 rounded-lg w-full max-w-md">
            <h2 className="text-xl font-semibold text-center mb-2">
              Ingresa tus datos
            </h2>
            <input
              type="text"
              placeholder="NOMBRE COMPLETO"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="p-3 rounded text-white w-full"
              required
            />
            <input
              type="text"
              placeholder="RUT"
              value={rut}
              onChange={(e) => setRut(e.target.value)}
              className="p-3 rounded text-white w-full"
              required
            />
            <Button
              onClick={verificarEmpleado}
              disabled={registrando || !nombre.trim() || !rut.trim()}
              className="mt-4"
            >
              {registrando ? "Verificando..." : "Continuar"}
            </Button>
          </div>
        )}
        {mostrarformulario && !mostrarCamara && mostrarCamposAdicionales && (
          <div className="mt-6 bg-slate-800 p-5 rounded-lg w-full max-w-3xl">
            <h2 className="text-xl font-semibold text-center mb-6">
              Completa tus datos
            </h2>

            {/* Layout para portrait: una columna */}
            <div className="portrait:block landscape:hidden space-y-4">
              <input
                type="email"
                placeholder="Correo electrónico"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                className="p-3 rounded text-white w-full"
                required
              />
              <input
                type="tel"
                placeholder="Teléfono"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                className="p-3 rounded text-white w-full"
                required
              />
              <input
                type="password"
                placeholder="Contraseña"
                value={clave}
                onChange={(e) => setClave(e.target.value)}
                className="p-3 rounded text-white w-full"
                required
              />
              <input
                type="password"
                placeholder="Confirmar contraseña"
                value={confirmarClave}
                onChange={(e) => setConfirmarClave(e.target.value)}
                className="p-3 rounded text-white w-full"
                required
              />
            </div>

            {/* Layout para landscape: dos filas de dos columnas */}
            <div className="portrait:hidden landscape:block space-y-4">
              {/* Primera fila: Correo y Teléfono */}
              <div className="grid grid-cols-2 gap-4">
                <input
                  type="email"
                  placeholder="Correo electronico "
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  className="p-3 rounded text-white w-full"
                  required
                />
                <input
                  type="tel"
                  placeholder="Telefono"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  className="p-3 rounded text-white w-full"
                  required
                />
              </div>

              {/* Segunda fila: Contraseñas */}
              <div className="grid grid-cols-2 gap-4">
                <input
                  type="password"
                  placeholder="Contraseña"
                  value={clave}
                  onChange={(e) => setClave(e.target.value)}
                  className="p-3 rounded text-white w-full"
                  required
                />
                <input
                  type="password"
                  placeholder="Confirmar contraseña"
                  value={confirmarClave}
                  onChange={(e) => setConfirmarClave(e.target.value)}
                  className="p-3 rounded text-white w-full"
                  required
                />
              </div>
            </div>

            {/* Botones - Ocupan el ancho completo */}
            <div className="mt-6 space-y-3">
              <Button
                type="button"
                onClick={() => crearEmpleadoBasico(false)}
                disabled={registrando}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded"
              >
                {registrando
                  ? "Registrando..."
                  : "Registrarme con reconocimiento facial"}
              </Button>

              <div className="relative my-2">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-600"></div>
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-2 bg-slate-800 text-gray-400">O</span>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={() => crearEmpleadoBasico(true)}
                disabled={registrando}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded"
              >
                {registrando
                  ? "Registrando..."
                  : "Registrarme sin reconocimiento facial"}
              </Button>
            </div>
          </div>
        )}
        {mostrarCamara && (
          <div className="flex flex-col items-center gap-4 mt-6 bg-slate-800 p-6 rounded-lg max-w-2xl w-full">
            <h2 className="text-xl font-bold">
              Registro Facial - Foto {Math.min(fotos.length + 1, 3)} de 3
            </h2>
            <div className="relative">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                className="w-full max-w-md rounded-lg border-2 border-blue-500"
                style={{ transform: "scaleX(-1)" }}
              />
              <canvas ref={canvasRef} style={{ display: "none" }} />

              {/* Overlay de detección de liveness - Compacto */}
              <div
                className={clsx(
                  "absolute top-2 left-2 right-2 px-3 py-2 rounded-md font-semibold text-sm text-center shadow-md transition-all duration-300",
                  {
                    "bg-green-500/90 text-white":
                      livenessStatus.isReal === true,
                    "bg-red-500/90 text-white": livenessStatus.isReal === false,
                    "bg-yellow-500/90 text-black":
                      livenessStatus.isReal === null,
                  }
                )}
              >
                {livenessStatus.message}
              </div>

              {/* Indicador de estado compacto */}
              {livenessStatus.isReal === false && (
                <div className="absolute bottom-2 left-2 right-2 bg-red-600/90 text-white px-3 py-2 rounded-md text-center text-xs">
                  ⚠️ Usa tu rostro real, no fotos
                </div>
              )}
            </div>
            <div className="flex gap-4">
              <Button
                onClick={async () => await capturarFoto()}
                disabled={
                  registrando ||
                  !stream ||
                  fotos.length >= 3 ||
                  livenessStatus.isReal === false
                }
                className="bg-green-600 hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {registrando
                  ? "Procesando..."
                  : livenessStatus.isReal === false
                  ? "Imagen Detectada"
                  : `Capturar Foto (${Math.min(fotos.length + 1, 3)}/3)`}
              </Button>
              <Button
                className="bg-red-600"
                onClick={() => cancelarRegistro()}
                disabled={registrando}
                variant="outline"
              >
                Cancelar
              </Button>
            </div>
            {fotos.length > 0 && (
              <div className="flex gap-2 flex-wrap justify-center">
                {fotos.map((foto, index) => (
                  <div key={index} className="relative">
                    <img
                      src={foto.preview}
                      alt={`Foto ${index + 1}`}
                      className="w-16 h-16 object-cover rounded border-2 border-green-500"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        // Liberar la URL de la vista previa
                        URL.revokeObjectURL(foto.preview);
                        // Eliminar la foto del estado
                        const nuevasFotos = [...fotos];
                        nuevasFotos.splice(index, 1);
                        setFotos(nuevasFotos);
                      }}
                      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs hover:bg-red-600"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
