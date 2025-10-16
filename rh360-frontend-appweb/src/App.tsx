import "./App.css";
import logoempresa from "./assets/logo.png";
import rh360 from "./assets/rh360.png";
import { useEffect, useState, useRef } from "react";
import { servicioApi } from "./lib/api";
import type { Empleado } from "./lib/api";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
// Importar audios
import sonidoExito from "./assets/correcto.mp3";
import sonidoError from "./assets/falla.mp3";
import sonidoAsistencia from "./assets/asistencia.mp3";
import sonidoIntenteNuevamente from "./assets/intentenuevamente.mp3";
import sonidoSalida from "./assets/salida.mp3";
import sonidoContador from "./assets/contador.mp3";
import { Button } from "@/components/ui/button.tsx";

// Tipos
interface PersonaReconocida {
  nombre: string;
  id: string;
  rut: string;
  departamento: string;
  tipo: "entrada" | "salida";
  confianza?: string;
  esDuplicado?: boolean;
  imagenPerfil?: string;
}

type EstadoSistema = "verificando" | "en_linea" | "desconectado";

// Audios
const audioExito = new Audio(sonidoExito);
const audioContador = new Audio(sonidoContador);
const audioError = new Audio(sonidoError);
const audioAsistencia = new Audio(sonidoAsistencia);
const audioIntenteNuevamente = new Audio(sonidoIntenteNuevamente);
const audioSalida = new Audio(sonidoSalida);

const reproducirSecuenciaAudio = (
  primerAudio: HTMLAudioElement,
  segundoAudio: HTMLAudioElement
) => {
  primerAudio.play().catch((err) => console.error(err));
  primerAudio.onended = () => {
    segundoAudio.play().catch((err) => console.error(err));
  };
};

function App() {
  // Estados existentes
  const [tiempo, setTiempo] = useState(new Date());

  // Estados nuevos
  const [estadoSistema, setEstadoSistema] =
    useState<EstadoSistema>("verificando");
  const [procesoActual, setProcesoActual] = useState<
    "entrada" | "salida" | null
  >(null);
  const [camaraActiva, setCamaraActiva] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [personaReconocida, setPersonaReconocida] =
    useState<PersonaReconocida | null>(null);
  const [cargando, setCargando] = useState(false);
  const [mostrarModalIngresoManual, setMostrarModalIngresoManual] =
    useState(false);
  const [rutManual, setRutManual] = useState("");
  const [contrasenaManual, setContrasenaManual] = useState("");
  const [cuentaRegresiva, setCuentaRegresiva] = useState<number | null>(null);
  const [fotoCapturada, setFotoCapturada] = useState<string | null>(null);
  const [mostrarAvatar, setMostrarAvatar] = useState(false);

  // NUEVO ESTADO: Para mostrar las opciones de marcado
  const [mostrarOpcionesMarcado, setMostrarOpcionesMarcado] = useState(false);

  const referenciaVideo = useRef<HTMLVideoElement>(null);

  // Timer existente
  useEffect(() => {
    const timerId = setInterval(() => {
      setTiempo(new Date());
    }, 1000);
    return () => clearInterval(timerId);
  }, []);

  // Verificar estado del sistema
  useEffect(() => {
    const verificarSistema = async () => {
      const estaEnLinea = await servicioApi.verificarSalud();
      setEstadoSistema(estaEnLinea ? "en_linea" : "desconectado");
    };

    verificarSistema();
    const intervalo = setInterval(verificarSistema, 30000);
    return () => clearInterval(intervalo);
  }, []);

  // Manejo de cámara
  useEffect(() => {
    let stream: MediaStream | null = null;
    let isActive = true;

    const iniciarCamara = async () => {
      if (!camaraActiva || !referenciaVideo.current || !isActive) return;

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1920, max: 1920 },
            height: { ideal: 1080, max: 1080 },
            facingMode: "user",
          },
        });

        // Verificar que el componente sigue montado y activo
        if (referenciaVideo.current && isActive && camaraActiva) {
          referenciaVideo.current.srcObject = stream;

          // Usar setTimeout para evitar el error de AbortError
          setTimeout(async () => {
            if (referenciaVideo.current && isActive && camaraActiva) {
              try {
                await referenciaVideo.current.play();
              } catch (playError) {
                console.error("Error al reproducir video:", playError);
                // No reiniciar el proceso aquí para evitar loops
              }
            }
          }, 100);
        }
      } catch (error) {
        console.error("Error accediendo a la cámara:", error);
        if (isActive && camaraActiva) {
          setMensaje("No se pudo acceder a la cámara");
          reiniciarProceso();
        }
      }
    };

    if (camaraActiva) {
      iniciarCamara();
    }

    return () => {
      isActive = false;
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      if (referenciaVideo.current) {
        referenciaVideo.current.srcObject = null;
      }
    };
  }, [camaraActiva]);

  // Contador
  useEffect(() => {
    let intervaloCuentaRegresiva: NodeJS.Timeout;

    if (cuentaRegresiva !== null && cuentaRegresiva > 0) {
      intervaloCuentaRegresiva = setInterval(() => {
        setCuentaRegresiva((prev) => (prev !== null ? prev - 1 : null));
      }, 1000);
    }

    if (cuentaRegresiva === 0) {
      capturarFoto();
      setCuentaRegresiva(null);
    }

    return () => {
      if (intervaloCuentaRegresiva) {
        clearInterval(intervaloCuentaRegresiva);
      }
    };
  }, [cuentaRegresiva]);

  const detenerTodosLosAudios = () => {
    [
      audioExito,
      audioContador,
      audioError,
      audioAsistencia,
      audioIntenteNuevamente,
      audioSalida,
    ].forEach((audio) => {
      audio.pause();
      audio.currentTime = 0;
    });
  };

  const reiniciarProceso = () => {
    setCamaraActiva(false);
    setProcesando(false);
    setProcesoActual(null);
    setCuentaRegresiva(null);
    setFotoCapturada(null);
    setCargando(false);
    setMostrarOpcionesMarcado(false);
    setPersonaReconocida(null);
    setMostrarAvatar(false);
    setMensaje("");
  };

  // NUEVA FUNCIÓN: Seleccionar tipo de proceso (entrada/salida)
  const seleccionarTipoProceso = (tipo: "entrada" | "salida") => {
    if (estadoSistema !== "en_linea" || procesando || camaraActiva) return;

    detenerTodosLosAudios();
    setProcesoActual(tipo);
    setMostrarOpcionesMarcado(true);
  };

  // NUEVA FUNCIÓN: Iniciar reconocimiento facial
  const iniciarReconocimientoFacial = () => {
    setMostrarOpcionesMarcado(false);
    // Pequeña pausa antes de activar la cámara
    setTimeout(() => {
      setCamaraActiva(true);
      setCuentaRegresiva(4);
      audioContador.play().catch((err) => console.error(err));
    }, 200);
  };

  // NUEVA FUNCIÓN: Iniciar ingreso manual
  const iniciarIngresoManual = () => {
    setMostrarOpcionesMarcado(false);
    setMostrarModalIngresoManual(true);
  };

  const capturarFoto = async () => {
    if (!referenciaVideo.current || procesando) return;

    try {
      setProcesando(true);
      setCargando(true);

      const canvas = document.createElement("canvas");
      const video = referenciaVideo.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const contexto = canvas.getContext("2d");
      if (!contexto) return;

      contexto.drawImage(video, 0, 0, canvas.width, canvas.height);
      const datosImagen = canvas.toDataURL("image/jpeg", 0.85);
      setFotoCapturada(datosImagen);

      const datos = await servicioApi.verificarRostro(
        datosImagen,
        procesoActual!
      );

      if (datos.success || datos.duplicate_found) {
        const empleado: Empleado = datos.employee!;
        setPersonaReconocida({
          nombre: empleado.name,
          id: empleado.employee_id || empleado.id || "",
          rut: empleado.rut,
          departamento: empleado.department,
          tipo: procesoActual!,
          confianza: datos.verification?.confidence || "Alta",
          esDuplicado: datos.duplicate_found,
          imagenPerfil: empleado.profile_image_url,
        });
        setMostrarAvatar(true); // Se activa el nuevo estado para mostrar el avatar
        setCamaraActiva(false);
      } else {
        detenerTodosLosAudios();
        reproducirSecuenciaAudio(audioError, audioIntenteNuevamente);
        setMensaje(datos.message || "Rostro no reconocido");
        setCamaraActiva(false);
        setMostrarModalIngresoManual(true);
      }
    } catch (error) {
      console.error("Error procesando foto:", error);
      setMensaje("Error de conexión");
      reiniciarProceso();
    } finally {
      setProcesando(false);
      setCargando(false);
    }
  };

  const manejarIngresoManual = async () => {
    if (!rutManual || !contrasenaManual || procesando || !procesoActual) return;

    detenerTodosLosAudios();
    setCargando(true);

    try {
      // Primero validamos las credenciales
      const respuesta = await servicioApi.validarCredenciales(
        rutManual,
        contrasenaManual
      );

      if (respuesta.success && respuesta.employee) {
        const empleado = respuesta.employee;

        // Actualizamos el tipo de asistencia basado en procesoActual
        const tipoAsistencia = procesoActual;

        setPersonaReconocida({
          nombre: empleado.name,
          id: empleado.employee_id || empleado.id || "",
          rut: empleado.rut,
          departamento: empleado.department,
          tipo: tipoAsistencia,
          esDuplicado: false,
          imagenPerfil: empleado.profile_image_url,
        });

        setMostrarAvatar(true); // Se activa el nuevo estado para mostrar el avatar
        setMostrarModalIngresoManual(false);

        // Reproducir sonido de éxito
        audioExito.play().catch(console.error);
      } else {
        setMensaje(respuesta.error || "Credenciales incorrectas");
        audioError.play().catch(console.error);
        setContrasenaManual("");
        setMostrarModalIngresoManual(false);
        reiniciarProceso();
      }
    } catch (error) {
      console.error("Error en el ingreso manual:", error);
      setMensaje("Error de conexión");
      reiniciarProceso();
    } finally {
      setCargando(false);
    }
  };

  const manejarCambioRut = (e: React.ChangeEvent<HTMLInputElement>) => {
    const valor = e.target.value;
    const valorFiltrado = valor.replace(/[^0-9kK-]/g, "");
    if (valorFiltrado.length <= 10) {
      setRutManual(valorFiltrado);
    }
  };

  const formatearFecha = (fecha: Date) => {
    return fecha.toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  };

  const formatearHora = (fecha: Date) => {
    return fecha.toLocaleTimeString("es-ES", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  };


  return (
    <div className="bg-slate-700 h-screen flex flex-col">
      {/* Header siempre visible */}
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
        <img src={rh360} className="w-4 md:w-15 lg:w-12 lg:h-8" alt="Logo RH360" />
      </header>

      <main className="text-white text-center grow overflow-hidden">
        {/* PANTALLA PRINCIPAL - Solo se muestra si no hay ningún otro proceso activo */}
        {!camaraActiva &&
          !mostrarModalIngresoManual &&
          !personaReconocida &&
          !mostrarOpcionesMarcado && (
            <div className="p-5 flex flex-col gap-5 h-full">
              <div>
                <h1 className="text-4xl lg:text-6xl font-bold mb-3">
                  Control de Asistencia
                </h1>
                <div className="text-3xl md:text-4xl lg:text-5xl font-light">
                  {formatearHora(tiempo)} 🕰️ {formatearFecha(tiempo)}
                </div>
              </div>
              <div className="grow grid grid-cols-1 gap-5 sm:grid-cols-2">
                {/* <div className="p-6 grow bg-red-500">asd</div>
                <div className="p-6 grow bg-green-500">asd2</div> */}
                <Button
                  onClick={() => seleccionarTipoProceso("entrada")}
                  disabled={estadoSistema !== "en_linea"}
                  className="
        rounded-3xl
        bg-green-500
        hover:bg-green-600
        transition-all
        duration-200
        h-[unset]
        text-wrap!

          py-6
          px-4
          text-3xl

          md:py-20
          md:px-8
          md:text-5xl
          flex flex-col
        "
                >
                  <div className="text-xl">MARCAR</div>
                  <div>ENTRADA</div>
                </Button>

                <Button
                  onClick={() => seleccionarTipoProceso("salida")}
                  disabled={estadoSistema !== "en_linea"}
                  className="
        rounded-3xl
        bg-red-500
        hover:bg-red-600
        transition-all
        duration-200
        h-[unset]
        text-wrap!

          py-6
          px-4
          text-3xl

          md:py-20
          md:px-8
          md:text-5xl
          flex flex-col
        "
                >
                  <div className="text-xl">MARCAR</div>
                  <div>SALIDA</div>
                </Button>
              </div>
            </div>
          )}

        {/*Opciones de marcado */}
        {mostrarOpcionesMarcado && procesoActual && (
          <div className="flex flex-col max-md:landscape:flex-row items-center justify-center gap-4 md:gap-7 h-full">
            <h2 className="text-4xl md:text-4xl font-bold mx-4 max-md:landscape:text-2xl">
              Marcar {procesoActual} con
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-10 px-4 w-full">
              {/* Opción Reconocimiento Facial */}
              <Button
                onClick={iniciarReconocimientoFacial}
                className="bg-neutral-600 hover:bg-blue-700 text-white font-bold rounded-3xl
                text-3xl md:text-4xl p-10 max-md:landscape:py-2 max-md:landscape:text-2xl sm:p-20"
              >
                Rostro
              </Button>

              {/* Opción Ingreso Manual */}
              <Button
                onClick={iniciarIngresoManual}
                className="bg-teal-800 hover:bg-purple-700 text-white font-bold rounded-3xl
                text-3xl md:text-4xl p-10 max-md:landscape:py-2 max-md:landscape:text-2xl sm:p-20"
              >
                Contraseña
              </Button>
            </div>

            {/* Botón de cancelar */}
            <Button
              onClick={reiniciarProceso}
              className="bg-red-700 hover:bg-gray-700 text-white font-bold
                                             text-xl p-6 md:text-3xl md:p-8
                            "
            >
              CANCELAR
            </Button>
          </div>
        )}

        {/* Cámara */}
        {camaraActiva && procesoActual && (
          <div className="items-center justify-center flex flex-col h-full">
            <div className="flex flex-row items-center gap-2">
              <h2>Registrando {procesoActual}</h2>
              <p>Mira a la cámara</p>
              {cuentaRegresiva !== null && <div>{cuentaRegresiva}</div>}
            </div>
            <video
              ref={referenciaVideo}
              autoPlay
              playsInline
              muted
              className="aspect-[16/9] max-h-3/4"
            />
          </div>
        )}

        {/* Avatar y Datos de la Persona - Diseño como la imagen */}
        {personaReconocida && mostrarAvatar && (
          <div className="bg-slate-700 text-white grow">
            {/* Contenido principal centrado */}
            <div className="flex flex-col max-md:landscape:flex-row md:flex-col items-center justify-center px-8 py-8">
              {/* Estado de entrada registrada */}
              <div className="bg-green-600 text-white px-6 py-2 rounded-full text-lg font-bold mb-1">
                ✓ {personaReconocida.tipo.toUpperCase()} REGISTRADA
              </div>

              <div>
                {/* Avatar circular grande usando shadcn */}
                <div className="w-1/2 aspect-square mb-1 mx-auto">
                  <Avatar className="w-full h-full">
                    <AvatarImage
                      src={fotoCapturada || personaReconocida.imagenPerfil}
                      alt="Foto de perfil"
                      className="object-cover w-full h-full rounded-full"
                    />
                  </Avatar>
                </div>

                {/* Nombre del empleado */}
                <h2 className="text-4xl font-bold mb-2 text-center">
                  {personaReconocida.nombre}
                </h2>

                {/* RUT */}
                <p className="text-xl text-gray-300 mb-1">
                  RUT: {personaReconocida.rut}
                </p>

                {/* Departamento */}
                <p className="text-xl text-blue-400 mb-4">
                  Departamento: {personaReconocida.departamento}
                </p>
              </div>

              {/* Botones */}
              <div className="flex gap-6 flex-col md:flex-row">
                <button
                  onClick={() => {
                    // Reproducir sonido de asistencia
                    audioAsistencia.play().catch(console.error);
                    // Ir inmediatamente al inicio
                    reiniciarProceso();
                  }}
                  disabled={cargando}
                  className="bg-green-600 hover:bg-green-700 text-white font-bold text-2xl px-8 py-4 rounded-2xl min-w-[180px]"
                >
                  ✓ CONFIRMAR
                </button>
                <button
                  onClick={() => {
                    setMostrarAvatar(false);
                    reiniciarProceso();
                  }}
                  className="bg-red-600 hover:bg-red-700 text-white font-bold text-2xl px-8 py-4 rounded-2xl min-w-[180px]"
                >
                  ✗ CANCELAR
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Pantalla que se muestra para que la persona ponga su Rut y contraseña */}
        {mostrarModalIngresoManual && (
          <div className="bg-slate-700 text-white h-full p-4 flex flex-col items-center justify-center">
            {/* Contenido principal centrado */}
            {/* Título */}
            <h2 className="text-4xl font-bold text-center">Ingreso Manual</h2>

            {/* Mensaje de error si existe */}
            {mensaje && (
              <div className="bg-red-600 text-white px-6 py-3 rounded-xl mb-8 text-xl font-bold text-center max-w-md">
                {mensaje}
              </div>
            )}

            {/* Formulario */}
            <div className="grid max-md:landscape:grid-cols-2 md:grid-cols-1 gap-3">
              <div className="w-full max-w-md space-y-3">
                {/* Campo RUT */}
                <div>
                  <label className="block text-2xl font-medium mb-1">
                    RUT:
                  </label>
                  <input
                    type="text"
                    value={rutManual}
                    onChange={manejarCambioRut}
                    placeholder="Ej: 12345678-9"
                    className="w-full p-4 text-2xl border-2 border-gray-300 rounded-xl bg-white text-gray-800 focus:ring-4 focus:ring-blue-500 focus:border-transparent"
                    autoFocus
                  />
                </div>

                {/* Campo Contraseña */}
                <div>
                  <label className="block text-2xl font-medium mb-1">
                    Contraseña:
                  </label>
                  <input
                    type="password"
                    value={contrasenaManual}
                    onChange={(e) => setContrasenaManual(e.target.value)}
                    placeholder="Ingrese su contraseña"
                    className="w-full p-4 text-2xl border-2 border-gray-300 rounded-xl bg-white text-gray-800 focus:ring-4 focus:ring-blue-500 focus:border-transparent"
                    onKeyPress={(e) =>
                      e.key === "Enter" && manejarIngresoManual()
                    }
                  />
                </div>
              </div>

              {/* Botones */}
              <div className="flex gap-3 mt-3 flex-col sm:flex-row max-md:landscape:flex-col">
                <button
                  onClick={() => {
                    setMostrarModalIngresoManual(false);
                    setRutManual("");
                    setContrasenaManual("");
                    setMensaje("");
                    reiniciarProceso();
                  }}
                  className="bg-red-600 hover:bg-red-700 text-white font-bold text-2xl px-8 py-4 rounded-2xl min-w-[180px]"
                  disabled={cargando}
                >
                  ✗ CANCELAR
                </button>
                <button
                  onClick={manejarIngresoManual}
                  className="bg-green-600 hover:bg-green-700 text-white font-bold text-2xl px-8 py-4 rounded-2xl min-w-[180px]"
                  disabled={!rutManual || !contrasenaManual || cargando}
                >
                  {cargando ? "Verificando..." : "✓ INGRESAR"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
