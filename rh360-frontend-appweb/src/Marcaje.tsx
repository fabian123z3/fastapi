import clsx from "clsx";
import logoempresa from "./assets/logo.png";
import rh360 from "./assets/rh360.png";
import { useAppContext } from './context/AppContext';
import { useEffect, useRef, useState } from "react";
import { Button } from "./components/ui/button";
import { servicioApi, type Empleado } from "./lib/api";
import sonidoExito from "./assets/correcto.mp3";
import sonidoError from "./assets/falla.mp3";
import sonidoAsistencia from "./assets/asistencia.mp3";
import sonidoIntenteNuevamente from "./assets/intentenuevamente.mp3";
import sonidoSalida from "./assets/salida.mp3";
import sonidoContador from "./assets/contador.mp3";
import { Check, X } from "lucide-react";
import { Avatar, AvatarImage } from "./components/ui/avatar";
import { toast, Toaster } from "sonner";

const audioExito = new Audio(sonidoExito);
const audioContador = new Audio(sonidoContador);
const audioError = new Audio(sonidoError);
const audioAsistencia = new Audio(sonidoAsistencia);
const audioIntenteNuevamente = new Audio(sonidoIntenteNuevamente);
const audioSalida = new Audio(sonidoSalida);

type PersonaReconocida = Empleado & {
    type: "entrada" | "salida",
    confidence?: string,
    isDuplicate?: boolean,
    profile_image_url?: string
}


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

const reproducirAudio = async (audio: HTMLAudioElement) => {
    await new Promise((resolve, reject) => {
        audio.play().catch((err) => reject(err));
        audio.onended = () => resolve(null);
    });
};

const iniciarCamara = async (referenciaVideo: React.RefObject<HTMLVideoElement | null>, referenciaStream: React.RefObject<MediaStream | null>) => {
    if (!referenciaVideo.current) return;
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 640, max: 1280 },
                height: { ideal: 480, max: 720 },
                facingMode: "user",
                frameRate: { ideal: 15, max: 30 }
            }
        });
        referenciaVideo.current.srcObject = stream;
        await referenciaVideo.current.play();
        referenciaStream.current = stream;
    } catch (error) {
        console.error("Error al acceder a la cámara:", error);
    }
};

const detenerCamara = async (referenciaVideo: React.RefObject<HTMLVideoElement | null>, referenciaStream: React.RefObject<MediaStream | null>) => {
    if (!referenciaVideo.current || !referenciaStream.current) return;

    referenciaStream.current.getTracks().forEach((track) => track.stop());
    referenciaStream.current = null;
    referenciaVideo.current.srcObject = null;
}


function Layout({ children }: { children: React.ReactNode }) {
    const { estadoSistema } = useAppContext();

    let displayState = ""
    switch (estadoSistema) {
        case "en_linea":
            displayState = "● SISTEMA ACTIVO"
            break;
        case "desconectado":
            displayState = "● DESCONECTADO"
            break;
        case "verificando":
            displayState = "● VERIFICANDO"
            break;
        default:
            displayState = "● DESCONECTADO"
            break;
    }

    return <div className="h-screen w-screen overflow-hidden flex flex-col">
        <header className="flex justify-between gap-4 bg-slate-800 p-5 text-white items-center">
            <img
                src={logoempresa}
                className="w-13 md:w-24 lg:w-25"
                alt="Logo empresa"
            />
            <button
                className={clsx(
                    "p-3 rounded-xl text-xs md:text-2xl text-white font-extrabold",
                    { "bg-green-600": estadoSistema === "en_linea" },
                    { "bg-red-600": estadoSistema === "desconectado" },
                    { "bg-yellow-600": estadoSistema === "verificando" }
                )}
            >
                {displayState}
            </button>
            <img src={rh360} className="w-9 md:w-15 lg:w-15" alt="Logo RH360" />
        </header>
        <main className="grow p-5 bg-slate-700 text-white">{children}</main>
        <Toaster theme="system" position="top-center" />
    </div>
}


function Home({ marcarStart }: { marcarStart: (tipo: "entrada" | "salida") => void }) {
    const { estadoSistema } = useAppContext();
    const [tiempo, setTiempo] = useState(new Date());

    useEffect(() => {
        const timerId = setInterval(() => {
            setTiempo(new Date());
        }, 1000);
        return () => clearInterval(timerId);
    }, []);

    const formatearHora = (fecha: Date) => {
        return fecha.toLocaleTimeString("es-CL", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false,
        });
    };

    const formatearFecha = (fecha: Date) => {
        return fecha.toLocaleDateString("es-CL", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        });
    };



    return <div className="flex flex-col gap-5 h-full">
        <div className="text-center">
            <h1 className="text-4xl lg:text-6xl font-bold mb-3">
                Control de Asistencia
            </h1>
            <div className="text-3xl md:text-4xl lg:text-5xl font-light">
                {formatearHora(tiempo)} 🕰️ {formatearFecha(tiempo)}
            </div>
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 flex-1">
            <Button
                onClick={() => marcarStart("entrada")}
                disabled={estadoSistema !== "en_linea"}
                className="rounded-3xl bg-green-500 hover:bg-green-600 transition-all duration-200 h-[unset] text-wrap!  py-6 px-4 text-3xl flex flex-col"
            >
                <div className="text-xl">MARCAR</div>
                <div>ENTRADA</div>
            </Button>

            <Button
                onClick={() => marcarStart("salida")}
                disabled={estadoSistema !== "en_linea"}
                className="rounded-3xl bg-red-500 hover:bg-red-600 transition-all duration-200 h-[unset] text-wrap!  py-6 px-4 text-3xl flex flex-col"
            >
                <div className="text-xl">MARCAR</div>
                <div>SALIDA</div>
            </Button>
        </div>
    </div>
}

function TipoMarcaje({ tipoProceso, setScreen, reset }: { tipoProceso: "entrada" | "salida" | null, setScreen: (screen: "marcaje_facial" | "marcaje_contraseña" | "resultado_marcaje") => void, reset: () => void }) {
    return <div className="h-full flex flex-col gap-5">
        <h1 className="text-2xl lg:text-4xl font-bold mb-3 text-center">Marcar {tipoProceso} con</h1>
        <div className="flex gap-5 grow">
            <Button
                onClick={() => setScreen("marcaje_facial")}
                className="rounded-3xl bg-green-500 hover:bg-green-600 transition-all duration-200 h-[unset] text-wrap! py-6 px-4 text-3xl flex-1"
            >
                <div className="text-xl">Rostro</div>
            </Button>
            <Button
                onClick={() => setScreen("marcaje_contraseña")}
                className="rounded-3xl bg-red-500 hover:bg-red-600 transition-all duration-200 h-[unset] text-wrap! py-6 px-4 text-3xl flex-1"
            >
                <div className="text-xl">Contraseña</div>
            </Button>
        </div>
        <Button
            onClick={() => reset()}
            className="rounded-3xl bg-red-500 hover:bg-red-600 transition-all duration-200 h-[unset] text-wrap! py-6 px-4 text-3xl"
        >
            <div className="text-xl">Cancelar</div>
        </Button>
    </div>
}


function MarcajeFacial(
    {
        tipoProceso,
        setPersonaReconocida,
        setScreen,
        reset
    }: {
        tipoProceso: "entrada" | "salida" | null,
        setPersonaReconocida: (persona: PersonaReconocida | null) => void,
        setScreen: (screen: "marcaje_facial" | "marcaje_contraseña" | "resultado_marcaje") => void,
        reset: () => void
    }) {
    const referenciaVideo = useRef<HTMLVideoElement>(null);
    const referenciaStream = useRef<MediaStream | null>(null);
    const referenciaCanvas = useRef<HTMLCanvasElement>(null);
    const intervalRef = useRef<number | null>(null);
    const [procesando, setProcesando] = useState(false);
    const [livenessStatus, setLivenessStatus] = useState<{
        isReal: boolean | null;
        message: string;
        checking: boolean;
        confidence?: number;
    }>({
        isReal: null,
        message: "🤖 Inicializando modelo de IA",
        checking: false,
        confidence: 0
    });

    useEffect(() => {
        iniciarCamara(referenciaVideo, referenciaStream);
        
        // Iniciar verificación de liveness en tiempo real
        intervalRef.current = window.setInterval(() => {
            verificarLivenessEnTiempoReal();
        }, 500); // Verificar cada 500ms
        
        return () => {
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
            }
            detenerCamara(referenciaVideo, referenciaStream);
        };
    }, []);

    const verificarLivenessEnTiempoReal = async () => {
        if (!referenciaVideo.current || !referenciaCanvas.current || livenessStatus.checking) return;
        
        try {
            setLivenessStatus(prev => ({ ...prev, checking: true }));
            
            const video = referenciaVideo.current;
            const canvas = referenciaCanvas.current;
            
            // Configurar canvas con las dimensiones del video
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            
            const contexto = canvas.getContext("2d");
            if (!contexto) return;
            
            // Capturar frame actual
            contexto.drawImage(video, 0, 0, canvas.width, canvas.height);
            
            // Convertir a blob
            const blob = await new Promise<Blob>((resolve) => {
                canvas.toBlob((blob) => {
                    if (blob) resolve(blob);
                }, 'image/jpeg', 0.85);
            });
            
            // Verificar con el backend
            const resultado = await servicioApi.verificarLiveness(blob);
            
            console.log("📊 Resultado liveness:", resultado);
            
            if (resultado.success) {
                // Extraer el porcentaje de confianza del mensaje si existe
                const confidence = (resultado as any).details?.confidence || 0;
                
                setLivenessStatus({
                    isReal: resultado.is_real || false,
                    message: resultado.message || (resultado.is_real ? "✅ ROSTRO REAL" : "⚠️ ROSTRO FALSO"),
                    checking: false,
                    confidence: confidence
                });
            } else {
                console.error("❌ Error en liveness:", resultado.error);
                setLivenessStatus({
                    isReal: null,
                    message: resultado.error || resultado.message || "⚠️ Error de conexión",
                    checking: false,
                    confidence: 0
                });
            }
        } catch (error) {
            console.error("Error en verificación de liveness:", error);
            setLivenessStatus(prev => ({ ...prev, checking: false }));
        }
    };

    const capturarFoto = async () => {
        if (!referenciaVideo.current) return;
        
        // Bloquear si se detectó un rostro falso
        if (livenessStatus.isReal === false) {
            toast.error("⚠️ No se puede marcar asistencia con una foto o pantalla");
            return;
        }
        
        setProcesando(true);
        try {
            const canvas = document.createElement("canvas");
            const video = referenciaVideo.current;
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const contexto = canvas.getContext("2d");
            if (!contexto) return;

            contexto.drawImage(video, 0, 0, canvas.width, canvas.height);
            const datosImagen = canvas.toDataURL("image/jpeg", 0.85);

            const datos = await servicioApi.verificarRostro(
                datosImagen,
                tipoProceso!
            );

            if (datos.success || datos.duplicate_found) {
                const empleado: Empleado = datos.employee!;
                setPersonaReconocida({
                    name: empleado.name,
                    employee_id: empleado.employee_id || empleado.id || "",
                    rut: empleado.rut,
                    department: empleado.department,
                    type: tipoProceso!,
                    confidence: datos.verification?.confidence || "Alta",
                    isDuplicate: datos.duplicate_found || false,
                    profile_image_url: empleado.profile_image_url || datosImagen,
                });
                setScreen("resultado_marcaje");
            } else {
                detenerTodosLosAudios();
                reproducirAudio(audioError).then(() => reproducirAudio(audioIntenteNuevamente));
                toast(datos.message || "Rostro no reconocido");
                setScreen("marcaje_contraseña");
            }
        } catch (error) {
            console.error("Error procesando foto:", error);
            toast("Error de conexión");
            reset();
        } finally {
            setProcesando(false);
            detenerCamara(referenciaVideo, referenciaStream);
        }
    };

    return <div className="h-full flex flex-col items-center gap-5">
        <div className="text-center">
            <div>Registrando {tipoProceso}</div>
            <div className="text-2xl font-bold">Mira la cámara</div>
            <div>{procesando ? "Procesando..." : ""}</div>
        </div>

        <div className="aspect-[4/3] flex-1 max-w-full max-h-full overflow-hidden relative">
            <video ref={referenciaVideo} autoPlay muted playsInline className="object-cover absolute top-0 left-0 transform-gpu scale-x-[-1] w-full h-full" />
            <canvas ref={referenciaCanvas} className="hidden" />
            
            {/* Overlay de detección de liveness - Compacto */}
            <div className={clsx(
                "absolute top-2 left-2 right-2 px-3 py-2 rounded-md font-semibold text-sm text-center shadow-md transition-all duration-300",
                {
                    "bg-green-500/90 text-white": livenessStatus.isReal === true,
                    "bg-red-500/90 text-white": livenessStatus.isReal === false,
                    "bg-yellow-500/90 text-black": livenessStatus.isReal === null
                }
            )}>
                {livenessStatus.message}
            </div>
            
            {/* Indicador de estado compacto */}
            {livenessStatus.isReal === false && (
                <div className="absolute bottom-2 left-2 right-2 bg-red-600/90 text-white px-3 py-2 rounded-md text-center text-xs">
                    ⚠️ Usa tu rostro real, no fotos
                </div>
            )}
        </div>

        <Button 
            onClick={capturarFoto} 
            disabled={procesando || livenessStatus.isReal === false}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-6 px-6 rounded-lg text-lg disabled:bg-gray-400 disabled:cursor-not-allowed"
        >
            {procesando ? 'Procesando...' : livenessStatus.isReal === false ? 'Rostro Falso Detectado' : 'Tomar Foto'}
        </Button>
    </div>
}


function MarcajeContraseña({ setPersonaReconocida, tipoProceso, reset, setScreen }: { setPersonaReconocida: (persona: PersonaReconocida | null) => void, tipoProceso: "entrada" | "salida" | null, reset: () => void, setScreen: (screen: "marcaje_facial" | "marcaje_contraseña" | "resultado_marcaje") => void, }) {
    const [rutManual, setRutManual] = useState("");
    const [contrasenaManual, setContrasenaManual] = useState("");
    const [procesando, setProcesando] = useState(false);

    const manejarIngresoManual = async () => {
        if (!rutManual || !contrasenaManual || procesando) return;

        detenerTodosLosAudios();

        try {
            // Primero validamos las credenciales
            const respuesta = await servicioApi.validarCredenciales(
                rutManual,
                contrasenaManual
            );

            if (respuesta.success && respuesta.employee) {
                const empleado = respuesta.employee;

                // Actualizamos el tipo de asistencia basado en procesoActual
                const tipoAsistencia = tipoProceso;

                setPersonaReconocida({
                    name: empleado.name,
                    employee_id: empleado.employee_id || empleado.id || "",
                    rut: empleado.rut,
                    department: empleado.department,
                    type: tipoAsistencia!,
                    isDuplicate: false,
                    profile_image_url: empleado.profile_image_url,
                });

                reproducirAudio(audioExito);
                setScreen("resultado_marcaje")
            } else {
                toast(respuesta.error || "Credenciales incorrectas");
                reproducirAudio(audioError).then(() => reproducirAudio(audioIntenteNuevamente));
                setContrasenaManual("");
                setRutManual("");
                reset();
            }
        } catch (error) {
            console.error("Error en el ingreso manual:", error);
            toast("Error de conexión");
            reset();
        } finally {
            setProcesando(false);
        }
    };


    return <div className="h-full flex flex-col items-center gap-5 text-center">
        <div>
            <div>Registrando {tipoProceso}</div>
            <div className="text-2xl font-bold">Ingreso Manual</div>
        </div>
        <div>
            <label className="block text-left" htmlFor="rut">RUT</label>
            <input
                type="text"
                placeholder="RUT"
                name="rut"
                id="rut"
                className="block border border-gray-300 rounded px-2 py-1 mb-2"
                value={rutManual}
                onChange={(e) => setRutManual(e.target.value)}
                pattern="[0-9]{1,2}.[0-9]{3}.[0-9]{3}-[0-9Kk]"
            />

            <label className="block text-left" htmlFor="contrasena">Contraseña</label>
            <input
                type="password"
                placeholder="Contraseña"
                name="contrasena"
                id="contrasena"
                className="block border border-gray-300 rounded px-2 py-1"
                value={contrasenaManual}
                onChange={(e) => setContrasenaManual(e.target.value)}
            />
        </div>
        <button
            className="bg-green-600 hover:bg-green-700 text-white font-bold text-lg px-4 py-2 rounded-2xl"
            onClick={manejarIngresoManual}
        >
            {procesando ? "Procesando..." : "Marcar"}
        </button>
    </div>
}


function ResultadoMarcaje({ personaReconocida, tipoProceso, reset }: { personaReconocida: PersonaReconocida | null, tipoProceso: "entrada" | "salida" | null, reset: () => void }) {
    if (!personaReconocida) {
        return <div className="h-full flex flex-col items-center gap-5">
            <div className="rounded-full bg-red-500 font-medium px-4 py-2">
                <X className="inline" /> Error al marcar
            </div>
        </div>
    }

    return <div className="h-full flex flex-col items-center gap-5 max-lg:landscape:flex-row">
        <div className="rounded-full bg-green-500 font-medium px-4 py-2 w-content">
            <Check className="inline" /> {tipoProceso === "entrada" ? "Entrada" : "Salida"} registrada
        </div>
        <div className="flex flex-col items-center text-center landscape:flex-1">
            <Avatar className="w-24 h-24">
                <AvatarImage src={personaReconocida.profile_image_url} className="object-cover" />
            </Avatar>
            <div className="text-3xl font-bold">{personaReconocida.name}</div>
            <div>RUT: {personaReconocida.rut}</div>
            <div>Departamento: {personaReconocida.department}</div>
        </div>
        <div className="flex flex-col md:flex-row max-lg:landscape:flex-col gap-5">
            <button
                onClick={() => {
                    // TODO: enrealidad esto debería al confirmar hacer la marcacion
                    reproducirAudio(audioExito);
                    reset();
                }}
                className="bg-green-600 hover:bg-green-700 text-white font-bold text-2xl px-8 py-4 rounded-2xl flex-1"
            >
                ✓ Confirmar
            </button>
            <button
                onClick={() => {
                    reset();
                }}
                className="bg-red-600 hover:bg-red-700 text-white font-bold text-2xl px-8 py-4 rounded-2xl flex-1"
            >
                ✗ Cancelar
            </button>
        </div>
    </div>
}


export default function Marcaje() {
    const [screen, setScreen] = useState<"home" | "tipo_marcaje" | "marcaje_facial" | "marcaje_contraseña" | "resultado_marcaje">("home");
    const [tipoProceso, setTipoProceso] = useState<"entrada" | "salida" | null>(null);
    const [personaReconocida, setPersonaReconocida] = useState<PersonaReconocida | null>(null);

    const marcarChooseType = (tipo: "entrada" | "salida") => {
        setTipoProceso(tipo);
        setScreen("tipo_marcaje");
    };


    const reset = () => {
        setScreen("home");
        setTipoProceso(null);
    };

    return <Layout>
        {screen === "home" && <Home marcarStart={marcarChooseType} />}
        {screen === "tipo_marcaje" && <TipoMarcaje tipoProceso={tipoProceso} setScreen={setScreen} reset={reset} />}
        {screen === "marcaje_facial" && <MarcajeFacial tipoProceso={tipoProceso} setPersonaReconocida={setPersonaReconocida} setScreen={setScreen} reset={reset} />}
        {screen === "marcaje_contraseña" && <MarcajeContraseña setPersonaReconocida={setPersonaReconocida} tipoProceso={tipoProceso} reset={reset} setScreen={setScreen} />}
        {screen === "resultado_marcaje" && <ResultadoMarcaje personaReconocida={personaReconocida} tipoProceso={tipoProceso} reset={reset} />}
    </Layout>;
}